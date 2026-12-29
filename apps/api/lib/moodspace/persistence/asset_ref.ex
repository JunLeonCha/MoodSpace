defmodule Moodspace.Persistence.AssetRef do
  use Ecto.Schema
  @primary_key false
  schema "board_asset_refs" do
    field :board_id, :binary_id, primary_key: true
    field :asset_id, :binary_id, primary_key: true
    field :project_id, :binary_id
  end
end
