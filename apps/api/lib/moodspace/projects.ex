defmodule Moodspace.Projects do
  import Ecto.Query
  alias Moodspace.{Repo, Domain.Error}
  alias Moodspace.Persistence.{Project, Board}

  def name!(value, max \\ 80) do
    value = if is_binary(value), do: String.trim(value), else: ""

    Error.ensure(
      String.length(value) in 2..max,
      422,
      "INVALID_NAME",
      "Le nom doit contenir entre 2 et #{max} caractères."
    )

    value
  end

  def list(user, offset \\ 0, limit \\ 100) do
    Repo.all(
      from p in Project,
        where: p.owner_id == ^user.id,
        order_by: [desc: p.updated_at],
        offset: ^offset,
        limit: ^limit
    )
    |> Enum.map(&present/1)
  end

  def get!(user, id, lock \\ false) do
    id = uuid!(id)
    query = from p in Project, where: p.id == ^id and p.owner_id == ^user.id

    if(lock, do: Repo.one(from p in query, lock: "FOR UPDATE"), else: Repo.one(query)) ||
      Error.fail(404, "NOT_FOUND", "Projet introuvable.")
  end

  def create(user, name) do
    Repo.transaction(fn ->
      Repo.one!(from u in Moodspace.Persistence.User, where: u.id == ^user.id, lock: "FOR UPDATE")

      Error.ensure(
        Repo.aggregate(from(p in Project, where: p.owner_id == ^user.id), :count) < 20,
        422,
        "QUOTA",
        "20 projets maximum par compte."
      )

      Repo.insert!(%Project{owner_id: user.id, name: name!(name)}) |> present()
    end)
    |> elem(1)
  end

  def rename(user, id, name),
    do: get!(user, id) |> Ecto.Changeset.change(name: name!(name)) |> Repo.update!() |> present()

  def delete(user, id) do
    # Le stockage objet est nettoyé avant la suppression ; un échec est réessayable.
    Repo.transaction(fn ->
      project = get!(user, id, true)
      assets = Repo.all(from a in Moodspace.Persistence.Asset, where: a.project_id == ^project.id)
      Enum.each(assets, &Moodspace.Media.Storage.delete(&1.object_key))
      Repo.delete!(project)
    end)

    :ok
  end

  def present(p),
    do: %{
      id: p.id,
      name: p.name,
      updatedAt: p.updated_at,
      boardCount: Repo.aggregate(from(b in Board, where: b.project_id == ^p.id), :count)
    }

  def uuid!(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> uuid
      _ -> Error.fail(404, "NOT_FOUND", "Ressource introuvable.")
    end
  end
end
