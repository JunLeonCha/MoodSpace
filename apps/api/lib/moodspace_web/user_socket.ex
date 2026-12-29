defmodule MoodspaceWeb.UserSocket do
  use Phoenix.Socket
  channel "board:*", MoodspaceWeb.BoardChannel
  channel "public:*", MoodspaceWeb.PublicChannel

  def connect(%{"shareToken" => token}, socket, _) do
    board = Moodspace.Sharing.lookup!(token)

    {:ok,
     socket
     |> assign(:public_board_id, board.id)
     |> assign(:share_hash, Moodspace.Accounts.hash(token))
     |> assign(:anonymous_id, Ecto.UUID.generate())}
  rescue
    _ -> :error
  end

  def connect(%{"token" => token}, socket, _) do
    with {:ok, id} <- Phoenix.Token.verify(MoodspaceWeb.Endpoint, "socket", token, max_age: 60),
         %{} = session <- Moodspace.Repo.get(Moodspace.Persistence.Session, id),
         true <- Moodspace.Accounts.session_valid?(id) do
      {:ok,
       socket
       |> assign(:session, session)
       |> assign(:user, Moodspace.Repo.get!(Moodspace.Persistence.User, session.user_id))}
    else
      _ -> :error
    end
  end

  def connect(_, _, _), do: :error
  def id(%{assigns: %{anonymous_id: id}}), do: "public-sessions:#{id}"
  def id(socket), do: "sessions:#{socket.assigns.session.id}"
end
