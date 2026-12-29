defmodule MoodspaceWeb.RequireAuth do
  import Plug.Conn
  def init(opts), do: opts

  def call(conn, _) do
    if conn.assigns.current_user do
      conn
    else
      conn
      |> put_resp_content_type("application/json")
      |> send_resp(
        401,
        Jason.encode!(%{
          error: %{code: "UNAUTHENTICATED", message: "Connectez-vous pour continuer."}
        })
      )
      |> halt()
    end
  end
end
