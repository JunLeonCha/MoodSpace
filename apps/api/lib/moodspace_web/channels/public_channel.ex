defmodule MoodspaceWeb.PublicChannel do
  use Phoenix.Channel
  alias Moodspace.{Repo, Persistence.Share}

  def join("public:" <> id, _, socket) do
    if socket.assigns[:public_board_id] == id and valid?(socket) do
      Phoenix.PubSub.subscribe(Moodspace.PubSub, "public-access:#{id}")
      send(self(), :after_join)
      Process.send_after(self(), :authorize, 10_000)
      {:ok, socket}
    else
      {:error, %{reason: "unavailable"}}
    end
  end

  def handle_info(:after_join, socket) do
    MoodspaceWeb.Presence.track(self(), socket.topic, socket.assigns.anonymous_id, %{
      anonymous: true
    })

    {:noreply, socket}
  end

  def handle_info(:revoked, socket) do
    push(socket, "share:revoked", %{})
    {:stop, :normal, socket}
  end

  def handle_info(:authorize, socket) do
    if valid?(socket) do
      Process.send_after(self(), :authorize, 10_000)
      {:noreply, socket}
    else
      handle_info(:revoked, socket)
    end
  end

  def handle_in(_, _, socket), do: {:reply, {:error, %{reason: "read_only"}}, socket}

  defp valid?(socket),
    do:
      Repo.get_by(Share,
        board_id: socket.assigns.public_board_id,
        token_hash: socket.assigns.share_hash,
        enabled: true
      ) != nil
end
