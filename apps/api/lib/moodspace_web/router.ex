defmodule MoodspaceWeb.Router do
  use MoodspaceWeb, :router

  pipeline :api do
    plug :accepts, ["json"]
    plug MoodspaceWeb.Security
    plug :rate_limit
  end

  pipeline :private do
    plug MoodspaceWeb.RequireAuth
  end

  defp rate_limit(conn, _), do: MoodspaceWeb.RateLimit.call(conn, limit: 600)

  scope "/api/v1", MoodspaceWeb do
    pipe_through :api
    get "/health", ApiController, :health
    get "/auth/csrf", ApiController, :csrf
    post "/auth/register", ApiController, :register
    post "/auth/login", ApiController, :login
    get "/public/boards/:token", ApiController, :public_board
    get "/public/boards/:token/assets/:asset_id", ApiController, :public_asset
  end

  scope "/api/v1", MoodspaceWeb do
    pipe_through [:api, :private]
    get "/auth/me", ApiController, :me
    get "/auth/socket", ApiController, :socket_token
    post "/auth/logout", ApiController, :logout
    patch "/auth/password", ApiController, :password
    get "/projects", ApiController, :projects
    post "/projects", ApiController, :create_project
    patch "/projects/:id", ApiController, :rename_project
    delete "/projects/:id", ApiController, :delete_project
    get "/projects/:id/boards", ApiController, :boards
    post "/projects/:id/boards", ApiController, :create_board
    post "/projects/:id/assets", ApiController, :upload
    get "/projects/:id/assets", ApiController, :assets
    get "/boards/shared-with-me", ApiController, :shared
    get "/boards/:id", ApiController, :board
    patch "/boards/:id", ApiController, :rename_board
    delete "/boards/:id", ApiController, :delete_board
    post "/boards/:id/duplicate", ApiController, :duplicate
    put "/boards/:id/snapshot", ApiController, :save
    post "/boards/:id/lease", ApiController, :lease
    post "/boards/:id/lease/renew", ApiController, :renew
    delete "/boards/:id/lease", ApiController, :release
    get "/boards/:id/members", ApiController, :members
    post "/boards/:id/members", ApiController, :invite
    patch "/boards/:id/members/:user_id", ApiController, :update_member
    delete "/boards/:id/members/:user_id", ApiController, :remove_member
    post "/boards/:id/share", ApiController, :share
    delete "/boards/:id/share", ApiController, :revoke
    get "/assets/:id/content", ApiController, :asset
    delete "/assets/:id", ApiController, :delete_asset
  end
end
