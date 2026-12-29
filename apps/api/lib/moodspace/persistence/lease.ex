defmodule Moodspace.Persistence.Lease do
  use Ecto.Schema
  @primary_key {:board_id, :binary_id, autogenerate: false}
  schema "board_edit_leases" do
    field :holder_user_id, :binary_id
    field :session_id, :binary_id
    field :lease_id, :binary_id
    field :expires_at, :utc_datetime_usec
  end
end
