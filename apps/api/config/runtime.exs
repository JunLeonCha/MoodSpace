import Config
if System.get_env("PHX_SERVER"), do: config(:moodspace, MoodspaceWeb.Endpoint, server: true)

if url = System.get_env("DATABASE_URL"),
  do: config(:moodspace, Moodspace.Repo, url: url, pool_size: 12)

config :moodspace, :s3,
  endpoint: System.get_env("S3_ENDPOINT", "http://seaweedfs:8333"),
  bucket: System.get_env("S3_BUCKET", "moodspace-assets"),
  access_key_id: System.get_env("S3_ACCESS_KEY_ID"),
  secret_access_key: System.get_env("S3_SECRET_ACCESS_KEY")

if config_env() == :prod do
  config :moodspace, MoodspaceWeb.Endpoint,
    url: [
      host: System.get_env("PHX_HOST", "localhost"),
      port: String.to_integer(System.get_env("APP_PORT", "8080")),
      scheme: System.get_env("APP_SCHEME", "http")
    ],
    http: [ip: {0, 0, 0, 0}, port: 4000],
    check_origin: [
      "//localhost:8080",
      "//127.0.0.1:#{System.get_env("APP_PORT", "8088")}",
      "//#{System.get_env("PHX_HOST", "localhost")}:#{System.get_env("APP_PORT", "8080")}"
    ],
    secret_key_base: System.fetch_env!("SECRET_KEY_BASE")
end
