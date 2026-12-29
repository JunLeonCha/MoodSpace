defmodule MoodspaceWeb.Presence do
  use Phoenix.Presence, otp_app: :moodspace, pubsub_server: Moodspace.PubSub
  def init(_), do: {:ok, %{}}

  def handle_metas("public:" <> id, _, presences, state) do
    payload = %{count: map_size(presences)}
    MoodspaceWeb.Endpoint.broadcast("board:#{id}", "public:count", payload)
    MoodspaceWeb.Endpoint.broadcast("public:#{id}", "public:count", payload)
    {:ok, state}
  end

  def handle_metas(_, _, _, state), do: {:ok, state}
end
