defmodule Moodspace.Persistence.Project do
  use Ecto.Schema
  @primary_key {:id, :binary_id, autogenerate: true}
  schema "projects" do
    field :owner_id, :binary_id
    field :name, :string
    timestamps(type: :utc_datetime_usec)
  end
end
