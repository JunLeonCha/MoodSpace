defmodule Moodspace.Accounts do
  import Ecto.Query
  alias Moodspace.{Repo, Domain.Error}
  alias Moodspace.Persistence.{User, Session}

  def hash(value), do: :crypto.hash(:sha256, value) |> Base.encode16(case: :lower)
  def random_token, do: :crypto.strong_rand_bytes(32) |> Base.url_encode64(padding: false)

  def register(email, password) do
    email = normalize(email)

    Error.ensure(
      Regex.match?(~r/^[^\s@]+@[^\s@]+\.[^\s@]+$/, email) and byte_size(email) <= 254,
      422,
      "INVALID_EMAIL",
      "Adresse email invalide."
    )

    validate_password!(password)

    changeset =
      Ecto.Changeset.change(%User{}, email: email, password_hash: password_hash(password))
      |> Ecto.Changeset.unique_constraint(:email)

    case Repo.insert(changeset) do
      {:ok, user} ->
        user

      {:error, _} ->
        Error.fail(
          422,
          "REGISTRATION_FAILED",
          "Impossible de créer ce compte avec ces informations."
        )
    end
  end

  def login(email, password) do
    user = Repo.get_by(User, email: normalize(email))
    encoded = if user, do: user.password_hash, else: password_hash("dummy-password-123")
    valid = verify_password(password, encoded)
    Error.ensure(user && valid, 401, "INVALID_CREDENTIALS", "Email ou mot de passe incorrect.")
    user
  end

  def create_session(user) do
    token = random_token()

    session =
      Repo.insert!(%Session{
        user_id: user.id,
        token_hash: hash(token),
        expires_at: DateTime.add(DateTime.utc_now(), 7, :day)
      })

    {token, session}
  end

  def session(token) when is_binary(token) do
    Repo.one(
      from s in Session,
        join: u in User,
        on: u.id == s.user_id,
        where: s.token_hash == ^hash(token) and s.expires_at > ^DateTime.utc_now(),
        select: {u, s}
    )
  end

  def session(_), do: nil

  def session_valid?(id),
    do: Repo.exists?(from s in Session, where: s.id == ^id and s.expires_at > ^DateTime.utc_now())

  def logout(session) do
    Repo.delete!(session)
    MoodspaceWeb.Endpoint.broadcast("sessions:#{session.id}", "disconnect", %{})
    :ok
  end

  def change_password(user, current, password) do
    Error.ensure(
      verify_password(current, user.password_hash),
      403,
      "INVALID_CREDENTIALS",
      "Mot de passe actuel incorrect."
    )

    validate_password!(password)

    Repo.transaction(fn ->
      Repo.update!(Ecto.Changeset.change(user, password_hash: password_hash(password)))
      sessions = Repo.all(from s in Session, where: s.user_id == ^user.id)
      Repo.delete_all(from s in Session, where: s.user_id == ^user.id)
      sessions
    end)
    |> then(fn {:ok, sessions} ->
      Enum.each(
        sessions,
        &MoodspaceWeb.Endpoint.broadcast("sessions:#{&1.id}", "disconnect", %{})
      )
    end)
  end

  defp normalize(email) when is_binary(email), do: email |> String.trim() |> String.downcase()
  defp normalize(_), do: ""

  defp validate_password!(password) do
    Error.ensure(
      is_binary(password) and byte_size(password) in 12..256 and
        Regex.match?(~r/[a-zA-Z]/, password) and Regex.match?(~r/[0-9]/, password),
      422,
      "WEAK_PASSWORD",
      "Utilisez 12 à 256 caractères, avec lettres et chiffres."
    )
  end

  defp password_hash(password) do
    salt = :crypto.strong_rand_bytes(16)
    digest = :crypto.pbkdf2_hmac(:sha256, password, salt, 600_000, 32)
    Base.encode64(salt) <> ":" <> Base.encode64(digest)
  end

  defp verify_password(password, encoded)
       when is_binary(password) and byte_size(password) <= 256 do
    [salt, expected] = String.split(encoded, ":")
    actual = :crypto.pbkdf2_hmac(:sha256, password, Base.decode64!(salt), 600_000, 32)
    Plug.Crypto.secure_compare(actual, Base.decode64!(expected))
  end

  defp verify_password(_, _), do: false
end
