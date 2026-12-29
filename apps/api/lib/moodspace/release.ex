defmodule Moodspace.Release do
  def migrate do
    Application.load(:moodspace)

    for repo <- Application.fetch_env!(:moodspace, :ecto_repos) do
      {:ok, _, _} = Ecto.Migrator.with_repo(repo, &Ecto.Migrator.run(&1, :up, all: true))
    end
  end

  def storage do
    {:ok, _} = Application.ensure_all_started(:moodspace)
    Moodspace.Media.Storage.init_bucket()
  end
end
