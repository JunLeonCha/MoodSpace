defmodule Moodspace.Domain.Error do
  defexception status: 422, code: "VALIDATION_ERROR", message: "Données invalides.", details: %{}

  def fail(status, code, message, details \\ %{}) do
    raise __MODULE__, status: status, code: code, message: message, details: details
  end

  def ensure(condition, status, code, message) do
    unless condition, do: fail(status, code, message)
    :ok
  end
end
