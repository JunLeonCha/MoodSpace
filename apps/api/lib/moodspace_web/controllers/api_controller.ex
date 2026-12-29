defmodule MoodspaceWeb.ApiController do
  use MoodspaceWeb, :controller
  alias Moodspace.{Accounts, Projects, Boards, Collaboration, Sharing, Media, Domain.Error}
  plug :restrict_sensitive

  def action(conn, _) do
    apply(__MODULE__, action_name(conn), [conn, conn.params])
  rescue
    e in Error ->
      conn
      |> put_status(e.status)
      |> json(%{error: %{code: e.code, message: e.message, details: e.details}})

    _e in [Ecto.CastError, Ecto.NoResultsError] ->
      conn
      |> put_status(404)
      |> json(%{error: %{code: "NOT_FOUND", message: "Ressource introuvable."}})
  end

  defp restrict_sensitive(conn, _) do
    if action_name(conn) in [:login, :register, :share, :upload, :public_board, :public_asset] do
      MoodspaceWeb.RateLimit.call(conn, limit: 60, bucket: action_name(conn))
    else
      conn
    end
  end

  def health(conn, _), do: json(conn, %{status: "ok"})
  def csrf(conn, _), do: json(conn, %{ok: true})

  def register(conn, p),
    do: conn |> put_status(201) |> authenticate(Accounts.register(p["email"], p["password"]))

  def login(conn, p), do: authenticate(conn, Accounts.login(p["email"], p["password"]))

  defp authenticate(conn, user) do
    if old = conn.assigns.current_session, do: Accounts.logout(old)
    {token, _} = Accounts.create_session(user)
    Plug.CSRFProtection.delete_csrf_token()

    conn
    |> configure_session(renew: true)
    |> clear_session()
    |> put_session(:session_token, token)
    |> MoodspaceWeb.Security.put_csrf_cookie()
    |> json(%{id: user.id, email: user.email})
  end

  def me(conn, _),
    do: json(conn, %{id: conn.assigns.current_user.id, email: conn.assigns.current_user.email})

  def socket_token(conn, _),
    do:
      json(conn, %{
        token:
          Phoenix.Token.sign(MoodspaceWeb.Endpoint, "socket", conn.assigns.current_session.id)
      })

  def logout(conn, _) do
    Accounts.logout(conn.assigns.current_session)
    conn |> configure_session(drop: true) |> send_resp(204, "")
  end

  def password(conn, p) do
    Accounts.change_password(conn.assigns.current_user, p["currentPassword"], p["password"])
    conn |> configure_session(drop: true) |> send_resp(204, "")
  end

  def projects(conn, p),
    do: json(conn, Projects.list(conn.assigns.current_user, offset(p), limit(p)))

  def create_project(conn, p),
    do: conn |> put_status(201) |> json(Projects.create(conn.assigns.current_user, p["name"]))

  def rename_project(conn, p),
    do: json(conn, Projects.rename(conn.assigns.current_user, p["id"], p["name"]))

  def delete_project(conn, p),
    do: empty(conn, Projects.delete(conn.assigns.current_user, p["id"]))

  def boards(conn, p),
    do: json(conn, Boards.list(conn.assigns.current_user, p["id"], offset(p), limit(p)))

  def create_board(conn, p),
    do:
      conn
      |> put_status(201)
      |> json(Boards.create(conn.assigns.current_user, p["id"], p["title"]))

  def board(conn, p), do: json(conn, Boards.get(conn.assigns.current_user, p["id"]))

  def shared(conn, p),
    do: json(conn, Boards.shared(conn.assigns.current_user, offset(p), limit(p)))

  def rename_board(conn, p),
    do: json(conn, Boards.rename(conn.assigns.current_user, p["id"], p["title"]))

  def delete_board(conn, p), do: empty(conn, Boards.delete(conn.assigns.current_user, p["id"]))

  def duplicate(conn, p),
    do: conn |> put_status(201) |> json(Boards.duplicate(conn.assigns.current_user, p["id"]))

  def save(conn, p),
    do:
      json(conn, Boards.save(conn.assigns.current_user, conn.assigns.current_session, p["id"], p))

  def lease(conn, p),
    do:
      json(
        conn,
        Collaboration.acquire(conn.assigns.current_user, conn.assigns.current_session, p["id"])
      )

  def renew(conn, p),
    do:
      json(
        conn,
        Collaboration.renew(
          conn.assigns.current_user,
          conn.assigns.current_session,
          p["id"],
          p["leaseId"]
        )
      )

  def release(conn, p),
    do:
      empty(
        conn,
        Collaboration.release(
          conn.assigns.current_user,
          conn.assigns.current_session,
          p["id"],
          p["leaseId"]
        )
      )

  def members(conn, p), do: json(conn, Collaboration.members(conn.assigns.current_user, p["id"]))
  def invite(conn, p), do: json(conn, Collaboration.invite(conn.assigns.current_user, p["id"], p))

  def update_member(conn, p),
    do:
      json(conn, Collaboration.update_member(conn.assigns.current_user, p["id"], p["user_id"], p))

  def remove_member(conn, p),
    do: empty(conn, Collaboration.remove(conn.assigns.current_user, p["id"], p["user_id"]))

  def share(conn, p), do: json(conn, Sharing.create(conn.assigns.current_user, p["id"]))
  def revoke(conn, p), do: empty(conn, Sharing.revoke(conn.assigns.current_user, p["id"]))
  def public_board(conn, p), do: json(conn, Sharing.get(p["token"]))

  def upload(conn, p),
    do:
      conn
      |> put_status(201)
      |> json(Media.upload(conn.assigns.current_user, p["id"], p["boardId"], p["file"]))

  def assets(conn, p),
    do: json(conn, Media.list(conn.assigns.current_user, p["id"], p["boardId"]))

  def asset(conn, p), do: bytes(conn, Media.content(conn.assigns.current_user, p["id"]))
  def public_asset(conn, p), do: bytes(conn, Sharing.asset!(p["token"], p["asset_id"]))
  def delete_asset(conn, p), do: empty(conn, Media.delete(conn.assigns.current_user, p["id"]))

  defp bytes(conn, asset),
    do:
      conn
      |> put_resp_content_type(asset.mime_type)
      |> send_resp(200, Media.Storage.get(asset.object_key))

  defp empty(conn, _), do: send_resp(conn, 204, "")
  defp limit(p), do: parse_int(p["limit"], 100) |> max(1) |> min(100)
  defp offset(p), do: parse_int(p["offset"], 0) |> max(0)

  defp parse_int(v, fallback) do
    case Integer.parse(to_string(v || "")) do
      {n, ""} -> n
      _ -> fallback
    end
  end
end
