defmodule Moodspace.Persistence.Board do
  use Ecto.Schema
  @primary_key {:id, :binary_id, autogenerate: true}
  schema "boards" do
    field :project_id, :binary_id
    field :title, :string
    field :snapshot, :map
    field :revision, :integer, default: 1
    timestamps(type: :utc_datetime_usec)
  end
end
