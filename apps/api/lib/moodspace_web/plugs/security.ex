defmodule MoodspaceWeb.Security do
  import Plug.Conn
  def init(opts), do: opts

  def call(conn, _) do
    conn = fetch_session(conn)

    conn =
      case get_req_header(conn, "x-xsrf-token") do
        [token] -> put_req_header(conn, "x-csrf-token", token)
        _ -> conn
      end

    conn = Plug.CSRFProtection.call(conn, Plug.CSRFProtection.init(with: :exception))
    conn = put_csrf_cookie(conn)

    conn =
      conn
      |> put_resp_header("cache-control", "private, no-store")
      |> put_resp_header("x-content-type-options", "nosniff")

    case Moodspace.Accounts.session(get_session(conn, :session_token)) do
      {user, session} -> conn |> assign(:current_user, user) |> assign(:current_session, session)
      nil -> conn |> assign(:current_user, nil) |> assign(:current_session, nil)
    end
  end

  def put_csrf_cookie(conn) do
    put_resp_cookie(conn, "XSRF-TOKEN", Plug.CSRFProtection.get_csrf_token(),
      http_only: false,
      same_site: "Lax",
      secure: MoodspaceWeb.Endpoint.secure_cookie?()
    )
  end
end
