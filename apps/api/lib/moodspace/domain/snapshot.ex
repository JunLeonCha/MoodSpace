defmodule Moodspace.Domain.Snapshot do
  alias Moodspace.Domain.Error
  @common ~w(id type x y width height rotation opacity locked z)
  @types ~w(image text rect ellipse swatch)
  @fonts ["Arial", "Georgia", "Verdana", "Courier New"]
  def empty do
    %{
      "schemaVersion" => 1,
      "presentation" => %{"width" => 1600, "height" => 1000, "background" => "#F8F5EF"},
      "objects" => []
    }
  end

  def validate!(snapshot, asset_ids \\ []) do
    valid =
      is_map(snapshot) and
        Map.keys(snapshot) |> Enum.sort() == Enum.sort(~w(schemaVersion presentation objects))

    check(valid)

    Error.ensure(
      byte_size(Jason.encode!(snapshot)) <= 1_048_576,
      413,
      "SNAPSHOT_TOO_LARGE",
      "La composition dépasse 1 Mio."
    )

    check(snapshot["schemaVersion"] == 1)
    presentation = snapshot["presentation"]

    check(
      is_map(presentation) and Enum.sort(Map.keys(presentation)) == ~w(background height width)
    )

    check(
      presentation["width"] == 1600 and presentation["height"] == 1000 and
        color?(presentation["background"])
    )

    objects = snapshot["objects"]
    check(is_list(objects) and length(objects) <= 200)
    check(Enum.all?(objects, &is_map/1))
    check(Enum.count(objects, &(&1["type"] == "image")) <= 100)
    ids = Enum.map(objects, & &1["id"])
    check(length(ids) == MapSet.size(MapSet.new(ids)))
    Enum.each(objects, &validate_object!(&1, asset_ids))
    snapshot
  end

  defp validate_object!(o, asset_ids) do
    check(is_map(o) and o["type"] in @types)

    extras =
      case o["type"] do
        "image" -> ~w(assetId)
        "text" -> ~w(text fontFamily fontSize fontWeight color)
        _ -> ~w(color)
      end

    check(Map.keys(o) -- (@common ++ extras) == [])

    check(
      is_binary(o["id"]) and
        Regex.match?(
          ~r/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
          o["id"]
        )
    )

    Enum.each(~w(x y), &check(number?(o[&1], -100_000, 100_000)))
    Enum.each(~w(width height), &check(number?(o[&1], 8, 10_000)))
    check(number?(o["rotation"], -360, 360) and number?(o["opacity"], 0, 1))
    check(is_boolean(o["locked"]) and is_integer(o["z"]) and o["z"] in 0..199)

    case o["type"] do
      "image" ->
        check(o["assetId"] in asset_ids)

      "text" ->
        check(is_binary(o["text"]) and String.length(o["text"]) <= 5000)
        check(o["fontFamily"] in @fonts and number?(o["fontSize"], 8, 500))
        check(Map.get(o, "fontWeight", 400) in [400, 700] and color?(o["color"]))

      _ ->
        check(color?(o["color"]))
    end
  end

  defp color?(v), do: is_binary(v) and Regex.match?(~r/^#[0-9a-fA-F]{6}$/, v)
  defp number?(v, min, max), do: is_number(v) and v >= min and v <= max

  defp check(v),
    do:
      Error.ensure(
        v,
        422,
        "INVALID_SNAPSHOT",
        "La composition ne respecte pas le schéma autorisé."
      )
end
