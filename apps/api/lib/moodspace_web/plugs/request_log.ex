defmodule MoodspaceWeb.RequestLog do
  import Plug.Conn
  require Logger
  def init(opts), do: opts

  def call(conn, _) do
    start = System.monotonic_time(:microsecond)

    register_before_send(conn, fn conn ->
      route =
        Phoenix.Router.route_info(MoodspaceWeb.Router, conn.method, conn.request_path, conn.host)

      template = if is_map(route), do: route[:route], else: "unmatched"

      Logger.info(
        Jason.encode!(%{
          requestId: List.first(get_resp_header(conn, "x-request-id")),
          method: conn.method,
          route: template,
          status: conn.status,
          durationMs: (System.monotonic_time(:microsecond) - start) / 1000
        })
      )

      conn
    end)
  end
end
