defmodule Moodspace.Collaboration do
  import Ecto.Query
  alias Moodspace.{Repo, Boards, Projects, Domain.Error}
  alias Moodspace.Persistence.{Lease, Member, User}

  def acquire(user, session, id) do
    result =
      Repo.transaction(fn ->
        {board, _, _, _} = Boards.access!(user, id, :edit, true)
        current = Repo.get(Lease, board.id)

        if active?(current) and current.session_id != session.id,
          do:
            Error.fail(
              423,
              "BOARD_LOCKED",
              "Une autre session édite ce board. Demandez la libération du bail."
            )

        lease =
          if active?(current),
            do: current,
            else: %Lease{
              board_id: board.id,
              holder_user_id: user.id,
              session_id: session.id,
              lease_id: Ecto.UUID.generate()
            }

        lease =
          Ecto.Changeset.change(lease, expires_at: DateTime.add(DateTime.utc_now(), 45, :second))

        lease =
          Repo.insert_or_update!(lease,
            on_conflict: {:replace, [:holder_user_id, :session_id, :lease_id, :expires_at]},
            conflict_target: :board_id
          )

        present(lease)
      end)
      |> elem(1)

    broadcast(id)
    result
  end

  def renew(user, session, id, lease_id) do
    Repo.transaction(fn ->
      Boards.access!(user, id, :edit, true)
      lease = valid_lease!(id, user, session, lease_id)

      Repo.update!(
        Ecto.Changeset.change(lease, expires_at: DateTime.add(DateTime.utc_now(), 45, :second))
      )
      |> present()
    end)
    |> elem(1)
  end

  def release(user, session, id, lease_id) do
    Repo.transaction(fn ->
      Boards.access!(user, id, :edit, true)
      lease = valid_lease!(id, user, session, lease_id)
      Repo.delete!(lease)
    end)

    broadcast(id)
    :ok
  end

  def valid_lease!(id, user, session, lease_id) do
    lease = Repo.get(Lease, id)

    Error.ensure(
      active?(lease) and lease.holder_user_id == user.id and lease.session_id == session.id and
        lease.lease_id == lease_id,
      423,
      "LEASE_EXPIRED",
      "Le bail d’édition a expiré ou appartient à une autre session."
    )

    lease
  end

  def active?(nil), do: false
  def active?(lease), do: DateTime.compare(lease.expires_at, DateTime.utc_now()) == :gt
  defp present(lease), do: %{leaseId: lease.lease_id, expiresAt: lease.expires_at}
  defp broadcast(id), do: MoodspaceWeb.Endpoint.broadcast("board:#{id}", "lease:changed", %{})

  def members(user, id) do
    Boards.access!(user, id, :manage)

    Repo.all(
      from m in Member,
        join: u in User,
        on: u.id == m.user_id,
        where: m.board_id == ^id,
        select: %{userId: u.id, email: u.email, role: m.role, canExport: m.can_export}
    )
  end

  def invite(user, id, params) do
    Repo.transaction(fn ->
      Boards.access!(user, id, :manage, true)
      email = String.downcase(String.trim(params["email"] || ""))

      target =
        Repo.get_by(User, email: email) ||
          Error.fail(
            422,
            "USER_NOT_FOUND",
            "Cette personne doit d’abord créer un compte MoodSpace."
          )

      Error.ensure(
        target.id != user.id,
        422,
        "SELF_INVITE",
        "Le propriétaire possède déjà tous les droits."
      )

      member = Repo.get_by(Member, board_id: id, user_id: target.id)

      Error.ensure(
        member || Repo.aggregate(from(m in Member, where: m.board_id == ^id), :count) < 9,
        422,
        "QUOTA",
        "10 membres maximum, propriétaire inclus."
      )

      write_member(member || %Member{board_id: id, user_id: target.id}, params)
    end)

    members(user, id)
  end

  def update_member(user, id, user_id, params) do
    Repo.transaction(fn ->
      Boards.access!(user, id, :manage, true)

      member =
        Repo.get_by(Member, board_id: id, user_id: Projects.uuid!(user_id)) ||
          Error.fail(404, "NOT_FOUND", "Membre introuvable.")

      write_member(member, params)

      if params["role"] == "viewer",
        do:
          Repo.delete_all(
            from l in Lease, where: l.board_id == ^id and l.holder_user_id == ^user_id
          )
    end)

    MoodspaceWeb.Endpoint.broadcast("board:#{id}", "member:changed", %{userId: user_id})
    broadcast(id)
    members(user, id)
  end

  def remove(user, id, user_id) do
    Repo.transaction(fn ->
      Boards.access!(user, id, :manage, true)
      user_id = Projects.uuid!(user_id)
      Repo.delete_all(from m in Member, where: m.board_id == ^id and m.user_id == ^user_id)
      Repo.delete_all(from l in Lease, where: l.board_id == ^id and l.holder_user_id == ^user_id)
    end)

    Phoenix.PubSub.broadcast(Moodspace.PubSub, "access:#{id}:#{user_id}", :revoked)
    MoodspaceWeb.Endpoint.broadcast("board:#{id}", "member:revoked", %{userId: user_id})
    broadcast(id)
    :ok
  end

  defp write_member(member, params) do
    Error.ensure(
      params["role"] in ["editor", "viewer"] and is_boolean(Map.get(params, "canExport", false)),
      422,
      "INVALID_ROLE",
      "Rôle invalide."
    )

    member
    |> Ecto.Changeset.change(
      role: params["role"],
      can_export: Map.get(params, "canExport", false)
    )
    |> Repo.insert_or_update!()
  end
end
