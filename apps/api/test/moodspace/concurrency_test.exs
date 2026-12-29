defmodule Moodspace.ConcurrencyTest do
  use ExUnit.Case, async: false
  alias Ecto.Adapters.SQL.Sandbox
  alias Moodspace.{Repo, Accounts, Boards, Collaboration, Domain.Error}
  import Moodspace.Fixtures

  setup do
    w = Sandbox.unboxed_run(Repo, fn -> workspace() end)
    on_exit(fn -> Sandbox.unboxed_run(Repo, fn -> Repo.delete!(w.owner) end) end)
    w
  end

  defp concurrently(functions) do
    parent = self()

    tasks =
      Enum.map(functions, fn fun ->
        Task.async(fn ->
          send(parent, {:ready, self()})

          receive do
            :go -> Sandbox.unboxed_run(Repo, fun)
          end
        end)
      end)

    Enum.each(tasks, fn _ -> assert_receive {:ready, _}, 5000 end)
    Enum.each(tasks, &send(&1.pid, :go))
    Enum.map(tasks, &Task.await(&1, 10_000))
  end

  test "deux connexions DB : un seul bail gagne, l’autre reçoit 423", w do
    other_session = Sandbox.unboxed_run(Repo, fn -> elem(Accounts.create_session(w.owner), 1) end)

    actions =
      Enum.map([w.session, other_session], fn session ->
        fn ->
          try do
            Collaboration.acquire(w.owner, session, w.board.id)
            200
          rescue
            e in Error -> e.status
          end
        end
      end)

    assert Enum.sort(concurrently(actions)) == [200, 423]
  end

  test "deux sauvegardes concurrentes sur revision 1 : 200 puis 409", w do
    lease =
      Sandbox.unboxed_run(Repo, fn -> Collaboration.acquire(w.owner, w.session, w.board.id) end)

    action = fn ->
      try do
        Boards.save(w.owner, w.session, w.board.id, %{
          "snapshot" => snapshot(),
          "expectedRevision" => 1,
          "leaseId" => lease.leaseId
        })

        200
      rescue
        e in Error -> e.status
      end
    end

    assert Enum.sort(concurrently([action, action])) == [200, 409]
    assert Sandbox.unboxed_run(Repo, fn -> Boards.get(w.owner, w.board.id).revision end) == 2
  end
end
