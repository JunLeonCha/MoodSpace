defmodule Moodspace.MediaTest do
  use Moodspace.DataCase
  import Moodspace.Fixtures
  alias Moodspace.{Media, Boards, Collaboration, Sharing, Domain.Error}

  setup do
    w = workspace()
    path = Path.join(System.tmp_dir!(), Ecto.UUID.generate() <> ".png")
    {_, 0} = System.cmd("convert", ["-size", "20x20", "xc:#819477", path])
    on_exit(fn -> File.rm(path) end)
    Map.put(w, :path, path)
  end

  test "S3 réel : normalisation, upload, lecture, références et révocation publique", w do
    Media.Storage.init_bucket()

    asset =
      Media.upload(w.owner, w.project.id, w.board.id, %Plug.Upload{
        path: w.path,
        filename: "palette.png",
        content_type: "image/png"
      })

    persisted = Media.content(w.owner, asset.id)

    second =
      Media.upload(w.owner, w.project.id, w.board.id, %Plug.Upload{
        path: w.path,
        filename: "second.png"
      })

    second_persisted = Media.content(w.owner, second.id)
    on_exit(fn -> Media.Storage.delete(second_persisted.object_key) end)
    on_exit(fn -> Media.Storage.delete(persisted.object_key) end)
    assert <<137, 80, 78, 71, _::binary>> = Media.Storage.get(persisted.object_key)
    assert asset.width == 20
    assert length(Media.list(w.owner, w.project.id, w.board.id)) == 2
    lease = Collaboration.acquire(w.owner, w.session, w.board.id)
    image = object("image") |> Map.delete("color") |> Map.put("assetId", asset.id)
    s = %{Moodspace.Domain.Snapshot.empty() | "objects" => [image]}

    Boards.save(w.owner, w.session, w.board.id, %{
      "snapshot" => s,
      "expectedRevision" => 1,
      "leaseId" => lease.leaseId
    })

    share = Sharing.create(w.owner, w.board.id)
    assert Sharing.asset!(share.token, asset.id).id == asset.id
    assert_raise Error, fn -> Sharing.asset!(share.token, Ecto.UUID.generate()) end
    assert_raise Error, fn -> Media.delete(w.owner, asset.id) end
    assert_raise Error, fn -> Media.content(user(), asset.id) end
    Sharing.revoke(w.owner, w.board.id)
    assert_raise Error, fn -> Sharing.asset!(share.token, asset.id) end
    Boards.delete(w.owner, w.board.id)
    Media.delete(w.owner, asset.id)
  end

  test "un éditeur peut consulter son nouvel upload avant la première sauvegarde", w do
    editor = user()
    Collaboration.invite(w.owner, w.board.id, %{"email" => editor.email, "role" => "editor"})
    Media.Storage.init_bucket()

    asset =
      Media.upload(editor, w.project.id, w.board.id, %Plug.Upload{
        path: w.path,
        filename: "palette.png"
      })

    persisted = Media.content(editor, asset.id)
    on_exit(fn -> Media.Storage.delete(persisted.object_key) end)
    Collaboration.remove(w.owner, w.board.id, editor.id)
    assert_raise Error, fn -> Media.content(editor, asset.id) end
  end

  test "faux MIME, fichier corrompu, SVG et image trop grande refusés", w do
    for content <- [
          "<svg><script>alert(1)</script></svg>",
          <<137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0>>
        ] do
      File.write!(w.path, content)
      assert_raise Error, fn -> Media.normalize!(w.path) end
    end

    File.write!(w.path, String.duplicate("x", 10_485_761))
    e = assert_raise Error, fn -> Media.normalize!(w.path) end
    assert e.status == 413
  end
end
