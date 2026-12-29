defmodule MoodspaceWeb.RateLimit do
  use GenServer
  import Plug.Conn
  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  def init(_) do
    :ets.new(__MODULE__, [:set, :named_table, :public, write_concurrency: true])
    Process.send_after(self(), :clean, 60_000)
    {:ok, nil}
  end

  def handle_info(:clean, state) do
    threshold = System.system_time(:second) - 120
    :ets.select_delete(__MODULE__, [{{{:_, :"$1"}, :_}, [{:<, :"$1", threshold}], [true]}])
    Process.send_after(self(), :clean, 60_000)
    {:noreply, state}
  end

  def call(conn, opts) do
    limit = Keyword.get(opts, :limit, 120)
    ip = List.first(get_req_header(conn, "x-real-ip")) || to_string(:inet.ntoa(conn.remote_ip))
    key = {{ip, Keyword.get(opts, :bucket, :api)}, div(System.system_time(:second), 60) * 60}
    count = :ets.update_counter(__MODULE__, key, {2, 1}, {key, 0})

    if count > limit do
      conn
      |> put_resp_header("retry-after", "60")
      |> put_resp_content_type("application/json")
      |> send_resp(
        429,
        Jason.encode!(%{
          error: %{code: "RATE_LIMIT", message: "Trop de requêtes. Réessayez dans une minute."}
        })
      )
      |> halt()
    else
      conn
    end
  end
end
