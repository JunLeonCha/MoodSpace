# API MoodSpace

Backend Elixir 1.18 / Phoenix 1.8.16, PostgreSQL et SeaweedFS privé. Les commandes s'exécutent depuis la racine du monorepo.

```bash
node scripts/setup.mjs
docker compose up --build -d --wait
docker compose --profile test run --build --rm test
```

L'API est servie sur `/api/v1` via Nginx, sur `http://localhost:8088`. Les Channels utilisent `/socket`. Le service `migrate` lance automatiquement les migrations Ecto et initialise le bucket S3 ; il se termine normalement avec le code 0.

- [Démarrage et utilisation](../../README.md)
- [Architecture et règles métier](../../docs/ARCHITECTURE.md)
- [Tests, développement et exploitation](../../docs/OPERATIONS.md)

Le target Docker `test` exécute `mix precommit`, avec la base et le bucket de test. Pour un contrôle strict du format : `docker compose --profile test run --rm test mix format --check-formatted`.
