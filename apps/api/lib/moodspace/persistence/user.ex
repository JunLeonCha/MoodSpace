defmodule Moodspace.Persistence.User do
  use Ecto.Schema
  @primary_key {:id, :binary_id, autogenerate: true}
  schema "users" do
    field :email, :string
    field :password_hash, :string
    timestamps(type: :utc_datetime_usec)
  end
end
