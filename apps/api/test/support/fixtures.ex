defmodule Moodspace.Fixtures do
  alias Moodspace.{Accounts, Projects, Boards}

  def user do
    Accounts.register("test-#{Ecto.UUID.generate()}@example.test", "Test-password-12345")
  end

  def workspace do
    owner = user()
    {_token, session} = Accounts.create_session(owner)
    project = Projects.create(owner, "Studio de test")
    board = Boards.create(owner, project.id, "Direction naturelle")
    %{owner: owner, session: session, project: project, board: board}
  end

  def object(type \\ "rect") do
    %{
      "id" => Ecto.UUID.generate(),
      "type" => type,
      "x" => 120,
      "y" => 100,
      "width" => 200,
      "height" => 160,
      "rotation" => 0,
      "opacity" => 1,
      "locked" => false,
      "z" => 0,
      "color" => "#34644E"
    }
  end

  def snapshot, do: %{Moodspace.Domain.Snapshot.empty() | "objects" => [object()]}
end
