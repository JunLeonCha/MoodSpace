defmodule MoodspaceWeb.ErrorJSON do
  @moduledoc """
  This module is invoked by your endpoint in case of errors on JSON requests.

  See config/config.exs.
  """

  # If you want to customize a particular status code,
  # you may add your own clauses, such as:
  #
  # def render("500.json", _assigns) do
  #   %{errors: %{detail: "Internal Server Error"}}
  # end

  # By default, Phoenix returns the status message from
  # the template name. For example, "404.json" becomes
  # "Not Found".
  def render(template, _assigns) do
    code =
      case template do
        "403.json" -> "CSRF_INVALID"
        "413.json" -> "PAYLOAD_TOO_LARGE"
        "404.json" -> "NOT_FOUND"
        _ -> "HTTP_ERROR"
      end

    %{error: %{code: code, message: Phoenix.Controller.status_message_from_template(template)}}
  end
end
