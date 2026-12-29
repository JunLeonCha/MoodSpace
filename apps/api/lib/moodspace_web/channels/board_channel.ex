defmodule MoodspaceWeb.BoardChannel do
  use Phoenix.Channel
  alias Moodspace.{Boards, Accounts}

  def join("board:" <> id, _, socket) do
    {_board, _, role, _} = Boards.access!(socket.assigns.user, id)

    if Accounts.session_valid?(socket.assigns.session.id) do
      Phoenix.PubSub.subscribe(Moodspace.PubSub, "access:#{id}:#{socket.assigns.user.id}")
      send(self(), :after_join)
      Process.send_after(self(), :authorize, 10_000)
      {:ok, assign(socket, :role, role)}
    else
      {:error, %{reason: "unauthorized"}}
    end
  rescue
    _ -> {:error, %{reason: "unauthorized"}}
  end

  def handle_info(:after_join, socket) do
    "board:" <> id = socket.topic
    push(socket, "public:count", %{count: map_size(MoodspaceWeb.Presence.list("public:#{id}"))})

    MoodspaceWeb.Presence.track(self(), socket.topic, socket.assigns.session.id, %{
      email: socket.assigns.user.email,
      role: socket.assigns.role
    })

    push(socket, "presence_state", MoodspaceWeb.Presence.list(socket))
    {:noreply, socket}
  end

  def handle_info(:authorize, socket) do
    "board:" <> id = socket.topic
    Boards.access!(socket.assigns.user, id)

    if Accounts.session_valid?(socket.assigns.session.id) do
      Process.send_after(self(), :authorize, 10_000)
      {:noreply, socket}
    else
      {:stop, :normal, socket}
    end
  rescue
    _ -> {:stop, :normal, socket}
  end

  def handle_info(:revoked, socket), do: {:stop, :normal, socket}
  def handle_in(_, _, socket), do: {:reply, {:error, %{reason: "read_only_transport"}}, socket}
end
