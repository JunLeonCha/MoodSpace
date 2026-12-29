defmodule Moodspace.Persistence.Member do
  use Ecto.Schema
  @primary_key false
  schema "board_members" do
    field :board_id, :binary_id, primary_key: true
    field :user_id, :binary_id, primary_key: true
    field :role, :string
    field :can_export, :boolean, default: false
  end
end
