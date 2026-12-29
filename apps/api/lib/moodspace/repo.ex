defmodule Moodspace.Repo do
  use Ecto.Repo,
    otp_app: :moodspace,
    adapter: Ecto.Adapters.Postgres
end
