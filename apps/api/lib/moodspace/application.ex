defmodule Moodspace.Application do
  # See https://elixir.hexdocs.pm/Application.html
  # for more information on OTP Applications
  @moduledoc false

  use Application

  @impl true
  def start(_type, _args) do
    children = [
      MoodspaceWeb.Telemetry,
      Moodspace.Repo,
      {DNSCluster, query: Application.get_env(:moodspace, :dns_cluster_query) || :ignore},
      {Phoenix.PubSub, name: Moodspace.PubSub},
      MoodspaceWeb.Presence,
      MoodspaceWeb.RateLimit,
      # Start a worker by calling: Moodspace.Worker.start_link(arg)
      # {Moodspace.Worker, arg},
      # Start to serve requests, typically the last entry
      MoodspaceWeb.Endpoint
    ]

    # See https://elixir.hexdocs.pm/Supervisor.html
    # for other strategies and supported options
    opts = [strategy: :one_for_one, name: Moodspace.Supervisor]
    Supervisor.start_link(children, opts)
  end

  # Tell Phoenix to update the endpoint configuration
  # whenever the application is updated.
  @impl true
  def config_change(changed, _new, removed) do
    MoodspaceWeb.Endpoint.config_change(changed, removed)
    :ok
  end
end
