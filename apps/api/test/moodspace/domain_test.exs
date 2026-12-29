defmodule Moodspace.DomainTest do
  use ExUnit.Case, async: true
  alias Moodspace.Domain.{Snapshot, Permissions, Error}
  import Moodspace.Fixtures

  test "snapshot vide et formes sont valides" do
    assert Snapshot.validate!(Snapshot.empty())
    assert Snapshot.validate!(snapshot())
  end

  test "les objets non structurés et les snapshots absents sont refusés proprement" do
    for invalid <- [
          nil,
          %{Snapshot.empty() | "objects" => [nil]},
          %{Snapshot.empty() | "objects" => [42]}
        ] do
      error = assert_raise Error, fn -> Snapshot.validate!(invalid) end
      assert error.status == 422
    end
  end

  for {key, value} <- [
        {"x", "NaN"},
        {"x", 100_001},
        {"width", 0},
        {"height", 10001},
        {"rotation", 361},
        {"opacity", -0.1},
        {"z", -1},
        {"locked", "true"},
        {"type", "svg"},
        {"color", "red"},
        {"id", "bad-id"},
        {"onClick", "alert(1)"}
      ] do
    test "refuse propriété #{key}=#{inspect(value)}" do
      o = Map.put(object(), unquote(key), unquote(value))
      assert_raise Error, fn -> Snapshot.validate!(%{Snapshot.empty() | "objects" => [o]}) end
    end
  end

  test "refuse les IDs dupliqués" do
    o = object()
    assert_raise Error, fn -> Snapshot.validate!(%{Snapshot.empty() | "objects" => [o, o]}) end
  end

  test "refuse une image d’un autre projet" do
    image = object("image") |> Map.delete("color") |> Map.put("assetId", Ecto.UUID.generate())

    assert_raise Error, fn ->
      Snapshot.validate!(%{Snapshot.empty() | "objects" => [image]}, [])
    end

    assert Snapshot.validate!(%{Snapshot.empty() | "objects" => [image]}, [image["assetId"]])
  end

  test "refuse 201 objets" do
    assert_raise Error, fn ->
      Snapshot.validate!(%{
        Snapshot.empty()
        | "objects" => Enum.map(1..201, fn _ -> object() end)
      })
    end
  end

  test "refuse les clés de présentation arbitraires" do
    s = Snapshot.empty() |> put_in(["presentation", "html"], "<script>")
    assert_raise Error, fn -> Snapshot.validate!(s) end
  end

  test "borne les textes et autorise seulement les polices prévues" do
    o =
      Map.merge(object("text"), %{
        "text" => "hello",
        "fontFamily" => "Georgia",
        "fontSize" => 32,
        "fontWeight" => 700
      })

    assert Snapshot.validate!(%{Snapshot.empty() | "objects" => [o]})

    for invalid <- [
          Map.put(o, "text", String.duplicate("x", 5001)),
          Map.put(o, "fontFamily", "url(evil)")
        ] do
      assert_raise Error, fn ->
        Snapshot.validate!(%{Snapshot.empty() | "objects" => [invalid]})
      end
    end
  end

  test "matrice owner editor viewer public" do
    for action <- [:read, :edit, :upload, :export, :manage] do
      assert Permissions.allowed?(:owner, action, false)
    end

    for action <- [:read, :edit, :upload, :export],
        do: assert(Permissions.allowed?(:editor, action, false))

    refute Permissions.allowed?(:editor, :manage, false)
    assert Permissions.allowed?(:viewer, :read, false)
    refute Permissions.allowed?(:viewer, :edit, false)
    refute Permissions.allowed?(:viewer, :upload, false)
    refute Permissions.allowed?(:viewer, :export, false)
    assert Permissions.allowed?(:viewer, :export, true)
    refute Permissions.allowed?(nil, :read, false)
    refute Permissions.allowed?(:public, :edit, true)
  end
end
