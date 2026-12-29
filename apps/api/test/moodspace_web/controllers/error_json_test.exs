defmodule MoodspaceWeb.ErrorJSONTest do
  use MoodspaceWeb.ConnCase, async: true

  test "renders 404" do
    assert MoodspaceWeb.ErrorJSON.render("404.json", %{}) == %{
             error: %{code: "NOT_FOUND", message: "Not Found"}
           }
  end

  test "renders 500" do
    assert MoodspaceWeb.ErrorJSON.render("500.json", %{}) ==
             %{error: %{code: "HTTP_ERROR", message: "Internal Server Error"}}
  end
end
