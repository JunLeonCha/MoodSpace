defmodule Moodspace.Persistence.Share do
  use Ecto.Schema
  @primary_key {:board_id, :binary_id, autogenerate: false}
  schema "board_share_links" do
    field :token_hash, :string
    field :enabled, :boolean, default: true
  end
end
