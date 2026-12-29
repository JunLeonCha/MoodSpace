defmodule MoodspaceWeb.SecurityTest do
  use MoodspaceWeb.ConnCase

  test "une API privée refuse l’accès sans session", %{conn: conn} do
    conn = get(conn, "/api/v1/projects")
    assert json_response(conn, 401)["error"]["code"] == "UNAUTHENTICATED"
  end

  test "les mutations refusent les requêtes sans CSRF", %{conn: conn} do
    assert_error_sent 403, fn ->
      post(put_private(conn, :plug_skip_csrf_protection, false), "/api/v1/auth/register", %{
        email: "person@example.test",
        password: "password-12345"
      })
    end
  end

  test "CSRF réel, session HttpOnly et invalidation au logout", %{conn: conn} do
    conn = get(conn, "/api/v1/auth/csrf")
    csrf = conn.resp_cookies["XSRF-TOKEN"].value

    conn =
      conn
      |> recycle()
      |> put_private(:plug_skip_csrf_protection, false)
      |> put_req_header("x-xsrf-token", csrf)
      |> post("/api/v1/auth/register", %{
        email: "session@example.test",
        password: "Long-password-12345"
      })

    assert json_response(conn, 201)["email"] == "session@example.test"
    assert conn.resp_cookies["_moodspace_key"].http_only
    assert conn |> recycle() |> get("/api/v1/auth/me") |> json_response(200)
    csrf = conn.resp_cookies["XSRF-TOKEN"].value

    conn =
      conn
      |> recycle()
      |> put_private(:plug_skip_csrf_protection, false)
      |> put_req_header("x-xsrf-token", csrf)
      |> post("/api/v1/auth/logout", %{})

    assert response(conn, 204)
    assert conn |> recycle() |> get("/api/v1/projects") |> json_response(401)
  end
end
