defmodule Moodspace.Media.Storage do
  @moduledoc "Port de stockage : seule cette frontière connaît S3/SeaweedFS."
  alias Moodspace.Domain.Error

  def put(key, bytes, mime),
    do: request(:put, key, body: bytes, headers: [{"content-type", mime}])

  def get(key), do: request(:get, key).body
  def delete(key), do: request(:delete, key)
  def init_bucket, do: request(:put, "")

  defp request(method, key, options \\ []) do
    config = Application.fetch_env!(:moodspace, :s3)
    url = config[:endpoint] <> "/" <> config[:bucket] <> if(key == "", do: "", else: "/" <> key)

    result =
      Req.request(
        Keyword.merge(
          [
            method: method,
            url: url,
            decode_body: false,
            retry: false,
            receive_timeout: 20_000,
            aws_sigv4: [
              access_key_id: config[:access_key_id],
              secret_access_key: config[:secret_access_key],
              service: :s3,
              region: "us-east-1"
            ]
          ],
          options
        )
      )

    case result do
      {:ok, %{status: status} = response} when status in 200..299 ->
        response

      {:ok, %{status: 409} = response} when key == "" ->
        response

      _ ->
        Error.fail(
          503,
          "STORAGE_UNAVAILABLE",
          "Le stockage des médias est indisponible. Réessayez."
        )
    end
  end
end
