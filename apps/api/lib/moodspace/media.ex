defmodule Moodspace.Media do
  import Ecto.Query
  alias Moodspace.{Repo, Boards, Projects, Domain.Error}
  alias Moodspace.Persistence.{Project, Asset, AssetRef, Member, Board}
  alias Moodspace.Media.Storage

  def list(user, project_id, board_id) do
    {board, _, role, _} = Boards.access!(user, board_id)
    Error.ensure(board.project_id == project_id, 404, "NOT_FOUND", "Projet introuvable.")

    query =
      from a in Asset,
        where: a.project_id == ^project_id,
        order_by: [desc: a.inserted_at],
        limit: 100

    query =
      if role == :owner do
        query
      else
        from a in query,
          where:
            a.id in subquery(
              from r in AssetRef, where: r.board_id == ^board.id, select: r.asset_id
            ) or
              (a.uploaded_by == ^user.id and ^(role == :editor))
      end

    Repo.all(query) |> Enum.map(&present/1)
  end

  def upload(user, project_id, board_id, %Plug.Upload{} = file) do
    {board, _, _, _} = Boards.access!(user, board_id, :upload)
    Error.ensure(board.project_id == project_id, 404, "NOT_FOUND", "Projet introuvable.")
    {bytes, width, height} = normalize!(file.path)
    id = Ecto.UUID.generate()
    key = "projects/#{project_id}/assets/#{id}.png"

    try do
      Repo.transaction(fn ->
        project = Repo.one!(from p in Project, where: p.id == ^project_id, lock: "FOR UPDATE")
        Boards.access!(user, board_id, :upload)

        total =
          Repo.one(
            from a in Asset,
              where: a.project_id == ^project.id,
              select: fragment("COALESCE(SUM(?), 0)::bigint", a.size_bytes)
          )

        Error.ensure(
          total + byte_size(bytes) <= 104_857_600,
          422,
          "PROJECT_QUOTA",
          "Le quota de 100 Mio du projet est atteint."
        )

        Storage.put(key, bytes, "image/png")

        Repo.insert!(%Asset{
          id: id,
          project_id: project.id,
          uploaded_by: user.id,
          object_key: key,
          original_filename: String.slice(file.filename, 0, 255),
          mime_type: "image/png",
          size_bytes: byte_size(bytes),
          width: width,
          height: height
        })
        |> present()
      end)
      |> elem(1)
    rescue
      error ->
        try do
          Storage.delete(key)
        rescue
          _ -> :ok
        end

        reraise error, __STACKTRACE__
    end
  end

  def upload(_, _, _, _),
    do: Error.fail(422, "INVALID_IMAGE", "Choisissez une image PNG, JPEG ou WebP.")

  def content(user, id) do
    asset =
      Repo.get(Asset, Projects.uuid!(id)) || Error.fail(404, "NOT_FOUND", "Média introuvable.")

    project = Repo.get!(Project, asset.project_id)

    invited =
      Repo.exists?(
        from r in AssetRef,
          join: m in Member,
          on: m.board_id == r.board_id,
          where: r.asset_id == ^asset.id and m.user_id == ^user.id
      )

    own_upload =
      asset.uploaded_by == user.id and
        Repo.exists?(
          from m in Member,
            join: b in Board,
            on: b.id == m.board_id,
            where: b.project_id == ^project.id and m.user_id == ^user.id and m.role == "editor"
        )

    Error.ensure(
      project.owner_id == user.id or invited or own_upload,
      404,
      "NOT_FOUND",
      "Média introuvable."
    )

    asset
  end

  def delete(user, id) do
    asset = content(user, id)

    Repo.transaction(fn ->
      Projects.get!(user, asset.project_id, true)

      Error.ensure(
        not Repo.exists?(from r in AssetRef, where: r.asset_id == ^asset.id),
        409,
        "ASSET_IN_USE",
        "Ce média est encore utilisé dans un board."
      )

      Storage.delete(asset.object_key)
      Repo.delete!(asset)
    end)

    :ok
  end

  def present(asset),
    do: %{
      id: asset.id,
      width: asset.width,
      height: asset.height,
      sizeBytes: asset.size_bytes,
      mimeType: asset.mime_type,
      contentUrl: "/api/v1/assets/#{asset.id}/content"
    }

  def normalize!(path) do
    size = File.stat!(path).size

    Error.ensure(
      size > 0 and size <= 10_485_760,
      413,
      "IMAGE_TOO_LARGE",
      "Une image doit peser au maximum 10 Mio."
    )

    {:ok, io} = File.open(path, [:read, :binary])
    signature = IO.binread(io, 12)
    File.close(io)

    valid =
      match?(<<137, 80, 78, 71, 13, 10, 26, 10, _::binary>>, signature) or
        match?(<<255, 216, 255, _::binary>>, signature) or
        match?(<<"RIFF", _::binary-size(4), "WEBP">>, signature)

    Error.ensure(
      valid,
      422,
      "INVALID_IMAGE",
      "Le contenu doit être une vraie image PNG, JPEG ou WebP."
    )

    {info, code} =
      System.cmd("timeout", ["10s", "identify", "-ping", "-format", "%m %w %h", path <> "[0]"],
        stderr_to_stdout: true
      )

    parts = String.split(info)

    Error.ensure(
      code == 0 and length(parts) == 3,
      422,
      "INVALID_IMAGE",
      "Impossible de décoder cette image."
    )

    [format, w, h] = parts
    {width, ""} = Integer.parse(w)
    {height, ""} = Integer.parse(h)

    Error.ensure(
      format in ~w(PNG JPEG WEBP) and width > 0 and height > 0 and width * height <= 20_000_000,
      422,
      "IMAGE_DIMENSIONS",
      "Image invalide ou supérieure à 20 mégapixels."
    )

    target = Path.join(System.tmp_dir!(), Ecto.UUID.generate() <> ".png")

    try do
      {_, status} =
        System.cmd(
          "timeout",
          [
            "15s",
            "convert",
            "-limit",
            "memory",
            "128MiB",
            "-limit",
            "map",
            "256MiB",
            path <> "[0]",
            "-auto-orient",
            "-strip",
            "PNG:" <> target
          ],
          stderr_to_stdout: true
        )

      Error.ensure(status == 0, 422, "INVALID_IMAGE", "Cette image est corrompue.")
      bytes = File.read!(target)

      Error.ensure(
        byte_size(bytes) <= 10_485_760,
        413,
        "IMAGE_TOO_LARGE",
        "L’image normalisée dépasse 10 Mio."
      )

      {bytes, width, height}
    after
      File.rm(target)
    end
  end
end
