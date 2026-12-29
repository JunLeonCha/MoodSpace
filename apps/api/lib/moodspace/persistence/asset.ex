defmodule Moodspace.Persistence.Asset do
  use Ecto.Schema
  @primary_key {:id, :binary_id, autogenerate: true}
  schema "assets" do
    field :project_id, :binary_id
    field :uploaded_by, :binary_id
    field :object_key, :string
    field :original_filename, :string
    field :mime_type, :string
    field :size_bytes, :integer
    field :width, :integer
    field :height, :integer
    timestamps(type: :utc_datetime_usec)
  end
end
