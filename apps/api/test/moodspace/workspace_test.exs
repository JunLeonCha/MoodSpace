defmodule Moodspace.WorkspaceTest do
  use Moodspace.DataCase
  import Moodspace.Fixtures
  alias Moodspace.{Accounts, Boards, Collaboration, Projects, Sharing, Domain.Error}
  alias Moodspace.Persistence.{Lease, Share}

  setup do
    workspace()
  end

  test "projets et boards sont isolés par propriétaire", w do
    stranger = user()
    assert Projects.list(stranger) == []
    assert_raise Error, fn -> Boards.get(stranger, w.board.id) end
    assert_raise Error, fn -> Projects.get!(stranger, w.project.id) end
    assert_raise Error, fn -> Boards.get(w.owner, "invalid") end
  end

  test "bail attaché à la session, même pour le même utilisateur", w do
    first = Collaboration.acquire(w.owner, w.session, w.board.id)
    {_token, other_session} = Accounts.create_session(w.owner)

    assert_raise Error, ~r/autre session/, fn ->
      Collaboration.acquire(w.owner, other_session, w.board.id)
    end

    assert Collaboration.acquire(w.owner, w.session, w.board.id).leaseId == first.leaseId
  end

  test "renouvellement, libération et expiration", w do
    lease = Collaboration.acquire(w.owner, w.session, w.board.id)
    assert Collaboration.renew(w.owner, w.session, w.board.id, lease.leaseId).expiresAt
    Collaboration.release(w.owner, w.session, w.board.id, lease.leaseId)

    assert_raise Error, fn ->
      Collaboration.renew(w.owner, w.session, w.board.id, lease.leaseId)
    end

    next = Collaboration.acquire(w.owner, w.session, w.board.id)

    Repo.get!(Lease, w.board.id)
    |> Ecto.Changeset.change(expires_at: DateTime.add(DateTime.utc_now(), -1))
    |> Repo.update!()

    assert_raise Error, fn ->
      Collaboration.renew(w.owner, w.session, w.board.id, next.leaseId)
    end

    assert Collaboration.acquire(w.owner, w.session, w.board.id).leaseId != next.leaseId
  end

  test "sauvegarde monotone et 409 pour une révision obsolète", w do
    lease = Collaboration.acquire(w.owner, w.session, w.board.id)
    params = %{"snapshot" => snapshot(), "expectedRevision" => 1, "leaseId" => lease.leaseId}
    assert Boards.save(w.owner, w.session, w.board.id, params).revision == 2
    e = assert_raise Error, fn -> Boards.save(w.owner, w.session, w.board.id, params) end
    assert e.status == 409
    assert Boards.get(w.owner, w.board.id).snapshot == params["snapshot"]
  end

  test "viewer ne peut ni prendre un bail ni sauvegarder ni uploader", w do
    viewer = user()
    {_t, s} = Accounts.create_session(viewer)
    Collaboration.invite(w.owner, w.board.id, %{"email" => viewer.email, "role" => "viewer"})
    assert Boards.get(viewer, w.board.id).role == :viewer
    refute Boards.get(viewer, w.board.id).canExport

    for action <- [:edit, :upload, :manage] do
      e = assert_raise Error, fn -> Boards.access!(viewer, w.board.id, action) end
      assert e.status == 403
    end

    assert_raise Error, fn -> Collaboration.acquire(viewer, s, w.board.id) end
    assert_raise Error, fn -> Boards.save(viewer, s, w.board.id, %{}) end
  end

  test "invitation board-spécifique et révocation invalide le bail", w do
    editor = user()
    {_t, s} = Accounts.create_session(editor)
    other = Boards.create(w.owner, w.project.id, "Board confidentiel")
    Collaboration.invite(w.owner, w.board.id, %{"email" => editor.email, "role" => "editor"})
    assert length(Boards.shared(editor)) == 1
    assert_raise Error, fn -> Boards.get(editor, other.id) end
    assert_raise Error, fn -> Projects.get!(editor, w.project.id) end
    Collaboration.acquire(editor, s, w.board.id)
    Collaboration.remove(w.owner, w.board.id, editor.id)
    assert Repo.get(Lease, w.board.id) == nil
    assert_raise Error, fn -> Boards.get(editor, w.board.id) end
    assert_raise Error, fn -> Collaboration.acquire(editor, s, w.board.id) end
  end

  test "le passage editor vers viewer révoque le bail", w do
    editor = user()
    {_t, s} = Accounts.create_session(editor)
    Collaboration.invite(w.owner, w.board.id, %{"email" => editor.email, "role" => "editor"})
    Collaboration.acquire(editor, s, w.board.id)

    Collaboration.update_member(w.owner, w.board.id, editor.id, %{
      "role" => "viewer",
      "canExport" => true
    })

    assert Repo.get(Lease, w.board.id) == nil
    assert Boards.get(editor, w.board.id).canExport
  end

  test "lien hashé, régénération et révocation", w do
    share = Sharing.create(w.owner, w.board.id)
    assert byte_size(share.token) == 43
    refute Repo.get!(Share, w.board.id).token_hash == share.token
    assert Sharing.get(share.token).id == w.board.id
    next = Sharing.create(w.owner, w.board.id)
    assert_raise Error, fn -> Sharing.get(share.token) end
    Sharing.revoke(w.owner, w.board.id)
    assert_raise Error, fn -> Sharing.get(next.token) end
  end

  test "duplication ne copie ni membre, ni partage, ni bail", w do
    viewer = user()
    Collaboration.invite(w.owner, w.board.id, %{"email" => viewer.email, "role" => "viewer"})
    Sharing.create(w.owner, w.board.id)
    copy = Boards.duplicate(w.owner, w.board.id)
    assert copy.revision == 1
    assert Collaboration.members(w.owner, copy.id) == []
    assert Repo.get(Share, copy.id) == nil
    assert Repo.get(Lease, copy.id) == nil
  end

  test "déconnexion révoque immédiatement la session et son bail", w do
    {token, s} = Accounts.create_session(w.owner)
    Collaboration.acquire(w.owner, s, w.board.id)
    assert Accounts.session(token)
    Accounts.logout(s)
    assert Accounts.session(token) == nil
    assert Repo.get(Lease, w.board.id) == nil
  end

  test "email normalisé et mots de passe faibles refusés" do
    assert_raise Error, fn -> Accounts.register("abc@example.test", "weak") end
    u = Accounts.register("  ABC@example.test ", "Long-password-1234")
    assert u.email == "abc@example.test"
    assert Accounts.login("ABC@example.test", "Long-password-1234").id == u.id
    assert_raise Error, fn -> Accounts.login(u.email, "wrong") end
  end
end
