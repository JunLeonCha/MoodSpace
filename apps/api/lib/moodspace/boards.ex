defmodule Moodspace.Boards do
  import Ecto.Query
  alias Moodspace.{Repo, Projects, Domain.Error, Domain.Snapshot, Domain.Permissions}
  alias Moodspace.Persistence.{Board, Project, Member, Asset, AssetRef, Share}

  def access!(user, id, action \\ :read, lock \\ false) do
    id = Projects.uuid!(id)
    query = from b in Board, where: b.id == ^id

    board =
      if(lock, do: Repo.one(from b in query, lock: "FOR UPDATE"), else: Repo.one(query)) ||
        Error.fail(404, "NOT_FOUND", "Board introuvable.")

    project = Repo.get!(Project, board.project_id)
    member = Repo.get_by(Member, board_id: id, user_id: user.id)

    role =
      cond do
        project.owner_id == user.id -> :owner
        member && member.role == "editor" -> :editor
        member -> :viewer
        true -> nil
      end

    Error.ensure(role != nil, 404, "NOT_FOUND", "Board introuvable.")
    can_export = role in [:owner, :editor] or (member && member.can_export) == true

    Error.ensure(
      Permissions.allowed?(role, action, can_export),
      403,
      "FORBIDDEN",
      "Vous n’avez pas les droits nécessaires."
    )

    {board, project, role, can_export}
  end

  def get(user, id), do: user |> access!(id) |> present()

  def present({board, project, role, can_export}) do
    share = Repo.get(Share, board.id)

    %{
      id: board.id,
      projectId: board.project_id,
      projectName: project.name,
      title: board.title,
      snapshot: board.snapshot,
      revision: board.revision,
      role: role,
      canExport: can_export,
      updatedAt: board.updated_at,
      shareEnabled: !!(share && share.enabled)
    }
  end

  def list(user, project_id, offset \\ 0, limit \\ 100) do
    project = Projects.get!(user, project_id)

    Repo.all(
      from b in Board,
        where: b.project_id == ^project.id,
        order_by: [desc: b.updated_at],
        offset: ^offset,
        limit: ^limit
    )
    |> Enum.map(&present({&1, project, :owner, true}))
  end

  def shared(user, offset \\ 0, limit \\ 100) do
    Repo.all(
      from b in Board,
        join: m in Member,
        on: m.board_id == b.id,
        where: m.user_id == ^user.id,
        order_by: [desc: b.updated_at],
        offset: ^offset,
        limit: ^limit
    )
    |> Enum.map(&get(user, &1.id))
  end

  def create(user, project_id, title) do
    Repo.transaction(fn ->
      project = Projects.get!(user, project_id, true)
      quota!(project.id)

      board =
        Repo.insert!(%Board{
          project_id: project.id,
          title: Projects.name!(title, 100),
          snapshot: Snapshot.empty()
        })

      present({board, project, :owner, true})
    end)
    |> elem(1)
  end

  def rename(user, id, title) do
    {board, p, role, export} = access!(user, id, :manage)
    board = Repo.update!(Ecto.Changeset.change(board, title: Projects.name!(title, 100)))
    present({board, p, role, export})
  end

  def delete(user, id) do
    Repo.transaction(fn ->
      {board, _, _, _} = access!(user, id, :manage, true)
      Repo.delete!(board)
    end)

    MoodspaceWeb.Endpoint.broadcast("board:#{id}", "board:deleted", %{})
    :ok
  end

  def duplicate(user, id) do
    Repo.transaction(fn ->
      {board, project, _, _} = access!(user, id, :manage)
      Projects.get!(user, project.id, true)
      quota!(project.id)

      copy =
        Repo.insert!(%Board{
          project_id: project.id,
          title: String.slice(board.title, 0, 92) <> " (copie)",
          snapshot: board.snapshot
        })

      replace_refs(copy, board.snapshot)
      present({copy, project, :owner, true})
    end)
    |> elem(1)
  end

  def save(user, session, id, params) do
    result =
      Repo.transaction(fn ->
        {board, _, _, _} = access!(user, id, :edit, true)

        if board.revision != params["expectedRevision"],
          do:
            Error.fail(
              409,
              "REVISION_CONFLICT",
              "La composition a changé. Rechargez la dernière version.",
              %{serverRevision: board.revision}
            )

        Moodspace.Collaboration.valid_lease!(board.id, user, session, params["leaseId"])

        asset_ids =
          Repo.all(from a in Asset, where: a.project_id == ^board.project_id, select: a.id)

        snapshot = Snapshot.validate!(params["snapshot"], asset_ids)

        board =
          Repo.update!(
            Ecto.Changeset.change(board, snapshot: snapshot, revision: board.revision + 1)
          )

        replace_refs(board, snapshot)
        %{boardId: board.id, revision: board.revision, savedAt: board.updated_at}
      end)
      |> elem(1)

    MoodspaceWeb.Endpoint.broadcast("board:#{id}", "board:saved", %{revision: result.revision})
    MoodspaceWeb.Endpoint.broadcast("public:#{id}", "board:saved", %{revision: result.revision})
    result
  end

  def replace_refs(board, snapshot) do
    Repo.delete_all(from r in AssetRef, where: r.board_id == ^board.id)

    snapshot["objects"]
    |> Enum.filter(&(&1["type"] == "image"))
    |> Enum.map(& &1["assetId"])
    |> Enum.uniq()
    |> Enum.each(
      &Repo.insert!(%AssetRef{board_id: board.id, project_id: board.project_id, asset_id: &1})
    )
  end

  defp quota!(project_id),
    do:
      Error.ensure(
        Repo.aggregate(from(b in Board, where: b.project_id == ^project_id), :count) < 30,
        422,
        "QUOTA",
        "30 boards maximum par projet."
      )
end
