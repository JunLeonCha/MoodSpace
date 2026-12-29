defmodule Moodspace.Sharing do
  alias Moodspace.{Repo, Boards, Accounts, Domain.Error}
  alias Moodspace.Persistence.{Share, Board, AssetRef}

  def create(user, id) do
    token = Accounts.random_token()

    Repo.transaction(fn ->
      Boards.access!(user, id, :manage, true)
      share = Repo.get(Share, id) || %Share{board_id: id}

      Repo.insert_or_update!(
        Ecto.Changeset.change(share, token_hash: Accounts.hash(token), enabled: true)
      )
    end)

    Phoenix.PubSub.broadcast(Moodspace.PubSub, "public-access:#{id}", :revoked)
    %{token: token, url: "/s/" <> token}
  end

  def revoke(user, id) do
    Repo.transaction(fn ->
      Boards.access!(user, id, :manage, true)

      if share = Repo.get(Share, id),
        do: Repo.update!(Ecto.Changeset.change(share, enabled: false))
    end)

    Phoenix.PubSub.broadcast(Moodspace.PubSub, "public-access:#{id}", :revoked)
    :ok
  end

  def lookup!(token) do
    Error.ensure(
      is_binary(token) and byte_size(token) == 43,
      404,
      "NOT_FOUND",
      "Ce board n’est plus disponible."
    )

    share =
      Repo.get_by(Share, token_hash: Accounts.hash(token), enabled: true) ||
        Error.fail(404, "NOT_FOUND", "Ce board n’est plus disponible.")

    Repo.get!(Board, share.board_id)
  end

  def get(token) do
    board = lookup!(token)

    %{
      id: board.id,
      title: board.title,
      snapshot: board.snapshot,
      revision: board.revision,
      updatedAt: board.updated_at
    }
  end

  def asset!(token, asset_id) do
    board = lookup!(token)
    asset_id = Moodspace.Projects.uuid!(asset_id)

    Error.ensure(
      Repo.get_by(AssetRef, board_id: board.id, asset_id: asset_id) != nil,
      404,
      "NOT_FOUND",
      "Média introuvable."
    )

    Repo.get!(Moodspace.Persistence.Asset, asset_id)
  end
end
