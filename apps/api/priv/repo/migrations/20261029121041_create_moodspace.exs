defmodule Moodspace.Repo.Migrations.CreateMoodspace do
  use Ecto.Migration

  def change do
    create table(:users, primary_key: false) do
      add :id, :binary_id, primary_key: true
      add :email, :string, null: false
      add :password_hash, :text, null: false
      timestamps(type: :utc_datetime_usec)
    end

    create unique_index(:users, [:email])

    create table(:sessions, primary_key: false) do
      add :id, :binary_id, primary_key: true
      add :user_id, references(:users, type: :binary_id, on_delete: :delete_all), null: false
      add :token_hash, :string, null: false
      add :expires_at, :utc_datetime_usec, null: false
      timestamps(type: :utc_datetime_usec)
    end

    create unique_index(:sessions, [:token_hash])

    create table(:projects, primary_key: false) do
      add :id, :binary_id, primary_key: true
      add :owner_id, references(:users, type: :binary_id, on_delete: :delete_all), null: false
      add :name, :string, size: 80, null: false
      timestamps(type: :utc_datetime_usec)
    end

    create index(:projects, [:owner_id])

    create table(:boards, primary_key: false) do
      add :id, :binary_id, primary_key: true

      add :project_id, references(:projects, type: :binary_id, on_delete: :delete_all),
        null: false

      add :title, :string, size: 100, null: false
      add :snapshot, :map, null: false
      add :revision, :bigint, null: false, default: 1
      timestamps(type: :utc_datetime_usec)
    end

    create index(:boards, [:project_id])
    create unique_index(:boards, [:id, :project_id])
    create constraint(:boards, :positive_revision, check: "revision >= 1")

    create table(:board_members, primary_key: false) do
      add :board_id, references(:boards, type: :binary_id, on_delete: :delete_all),
        primary_key: true

      add :user_id, references(:users, type: :binary_id, on_delete: :delete_all),
        primary_key: true

      add :role, :string, null: false
      add :can_export, :boolean, null: false, default: false
    end

    create constraint(:board_members, :valid_role, check: "role IN ('editor','viewer')")
    create index(:board_members, [:user_id])

    create table(:board_edit_leases, primary_key: false) do
      add :board_id, references(:boards, type: :binary_id, on_delete: :delete_all),
        primary_key: true

      add :holder_user_id, references(:users, type: :binary_id, on_delete: :delete_all),
        null: false

      add :session_id, references(:sessions, type: :binary_id, on_delete: :delete_all),
        null: false

      add :lease_id, :binary_id, null: false
      add :expires_at, :utc_datetime_usec, null: false
    end

    create table(:board_share_links, primary_key: false) do
      add :board_id, references(:boards, type: :binary_id, on_delete: :delete_all),
        primary_key: true

      add :token_hash, :string, null: false
      add :enabled, :boolean, null: false, default: true
    end

    create unique_index(:board_share_links, [:token_hash])

    create table(:assets, primary_key: false) do
      add :id, :binary_id, primary_key: true

      add :project_id, references(:projects, type: :binary_id, on_delete: :delete_all),
        null: false

      add :uploaded_by, references(:users, type: :binary_id), null: false
      add :object_key, :text, null: false
      add :original_filename, :string, null: false
      add :mime_type, :string, null: false
      add :size_bytes, :bigint, null: false
      add :width, :integer, null: false
      add :height, :integer, null: false
      timestamps(type: :utc_datetime_usec)
    end

    create unique_index(:assets, [:object_key])
    create unique_index(:assets, [:id, :project_id])
    create index(:assets, [:project_id])
    create constraint(:assets, :valid_size, check: "size_bytes > 0 AND size_bytes <= 10485760")

    create constraint(:assets, :valid_dimensions,
             check: "width > 0 AND height > 0 AND width::bigint * height <= 20000000"
           )

    create table(:board_asset_refs, primary_key: false) do
      add :board_id, :binary_id, primary_key: true
      add :project_id, :binary_id, null: false
      add :asset_id, :binary_id, primary_key: true
    end

    create index(:board_asset_refs, [:asset_id])

    execute "ALTER TABLE board_asset_refs ADD CONSTRAINT board_refs_project FOREIGN KEY (board_id, project_id) REFERENCES boards(id, project_id) ON DELETE CASCADE",
            "ALTER TABLE board_asset_refs DROP CONSTRAINT board_refs_project"

    execute "ALTER TABLE board_asset_refs ADD CONSTRAINT asset_refs_project FOREIGN KEY (asset_id, project_id) REFERENCES assets(id, project_id) ON DELETE CASCADE",
            "ALTER TABLE board_asset_refs DROP CONSTRAINT asset_refs_project"
  end
end
