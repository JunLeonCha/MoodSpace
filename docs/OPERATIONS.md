# Démarrage et exploitation

## Démonstration sans services

Pour essayer uniquement l'application dans le navigateur : `npm ci`, puis `npm run demo:local`, sur **http://localhost:4200**. Pour une version statique : `npm run build:demo`, puis `npm run preview:demo`. Les données sont propres à ce navigateur et cette origine. Voir [LocalBackend](LOCAL_DEMO.md).

La commande historique `npm run demo` conserve son rôle : créer les données de démonstration dans la stack Phoenix déjà démarrée. Elle ne lance pas le mode local.

Le README racine donne le démarrage recommandé. Les commandes suivantes s'exécutent à la racine du projet. Sous Windows avec exécution PowerShell des scripts désactivée, utilisez `npm.cmd` et `npx.cmd`.

## Configuration

`node scripts/setup.mjs` génère `.env` avec des secrets aléatoires et conserve un fichier déjà présent. Ne le versionnez pas. `APP_PORT=8088` et `PHX_HOST=localhost` conviennent à la démonstration locale. Une modification de port nécessite `docker compose up -d` pour recréer les conteneurs concernés.

Les migrations sont exécutées par le service one-shot `migrate`, avant l'API. Le bucket est créé avec une requête S3 signée. DB et SeaweedFS ne publient aucun port hôte. La release tourne avec l'utilisateur `nobody`.

```bash
docker compose ps -a
docker compose logs --tail=100 api
docker compose logs --tail=100 migrate
docker compose config --quiet
```

L'état `Exited (0)` de `migrate` est normal. `db`, `seaweedfs` et `api` doivent être healthy. `GET /api/v1/health` répond `{"status":"ok"}`.

## Développement Angular

```bash
docker compose -f compose.yaml -f compose.dev.yaml up --build -d
npm ci
npm start
```

Ouvrir `http://localhost:4200`. Le proxy Angular relaie `/api` et `/socket` vers Phoenix sur le port local 4000. L'override de développement adapte l'origine WebSocket ; revenir à `docker compose up -d` pour l'usage sur 8088.

## Tests

```bash
npm test
npm run typecheck
npm run build
docker compose --profile test run --build --rm test
npx playwright install chromium
npm run e2e
```

ExUnit emploie `moodspace_test` et le bucket `moodspace-test`. Les tests navigateur créent des comptes et projets factices sur l'instance visée. Ne lancez pas cette suite contre une instance contenant des utilisateurs de production. La CI est déclarée dans `.github/workflows/ci.yml` ; son exécution distante dépendra du dépôt Git qui hébergera le projet.

## Captures, vidéo et mesures

```bash
npm run demo
npm run screenshots
node scripts/benchmark.mjs
node scripts/verify-storage.mjs before
docker compose restart seaweedfs
# Attendre que SeaweedFS soit healthy : docker compose ps
node scripts/verify-storage.mjs after
```

Les identifiants de démonstration sont enregistrés dans `.env.demo`, ignoré par Git. Le script de captures produit les PNG et une vidéo réelle dans `docs/` et révoque le lien public utilisé à la fin. Les pauses de la vidéo servent uniquement à rendre la démonstration lisible.

Après `npm run build:demo` et avec `npm run preview:demo` actif, **`npm run screenshots:guides`** enregistre les repères horizontaux/verticaux dans `docs/screenshots/13-reperes-horizontaux.png`, `14-reperes-verticaux.png` et `docs/demo-reperes.webm`. Son contexte navigateur isolé ne modifie pas les créations locales existantes. Les vidéos montrent le curseur ; les captures fixes retirent uniquement cette surimpression d'enregistrement.

Le benchmark crée un projet temporaire à 200 rectangles, mesure 10 sauvegardes et 20 lectures puis supprime le projet. Les résultats sont indicatifs et ne mesurent pas la fluidité graphique sur toutes les machines.

## Sauvegarder PostgreSQL et les médias ensemble

Les volumes conservent les données lors d'un arrêt ; ils ne remplacent pas une sauvegarde externe. Les commandes de cette section sont une procédure d'exploitation Bash à adapter et à tester sur l'hébergement choisi, pas un scénario de restauration déjà exécuté ici.

1. Mettre l'application en maintenance : `docker compose stop web api`.
2. Arrêter SeaweedFS pour figer ses fichiers : `docker compose stop seaweedfs`.
3. En Bash/Git Bash/WSL, produire le dump PostgreSQL :

   ```bash
   mkdir -p artifacts/backup
   docker compose exec -T db pg_dump -U moodspace -Fc moodspace > artifacts/backup/postgres.dump
   ```

4. Archiver le volume du conteneur SeaweedFS arrêté, en lecture seule :

   ```bash
   storage_container=$(docker compose ps -aq seaweedfs)
   docker run --rm --volumes-from "$storage_container":ro --entrypoint tar \
     chrislusf/seaweedfs:4.51 -czf - -C /data . > artifacts/backup/seaweedfs.tar.gz
   ```

5. Conserver ensemble les deux fichiers, les versions d'images et la configuration secrète dans un emplacement chiffré extérieur à la machine.
6. Relancer : `docker compose up -d`.

La redirection des fichiers binaires ci-dessus est destinée à Bash ; ne l'utilisez pas directement dans Windows PowerShell 5.

Pour restaurer, utiliser une stack isolée et des volumes vides. Démarrer PostgreSQL, importer le dump avec `pg_restore -U moodspace -d moodspace`, extraire l'archive dans le volume SeaweedFS arrêté avec un conteneur temporaire, puis démarrer l'ensemble. Vérifier connexion, lecture de boards et médias avant remise en service. Ne fusionnez pas une archive ancienne dans un volume contenant des données actives.

## Hébergement HTTPS

Le Compose fourni écoute seulement sur la boucle locale. Pour un hébergement distant : terminer TLS avec un reverse proxy, adapter `PHX_HOST`, `APP_PORT` et `APP_SCHEME=https`, transmettre les en-têtes Upgrade WebSocket et protéger les réseaux internes. Vérifier les cookies Secure et l'origine WebSocket effective. Les secrets doivent provenir de l'environnement de déploiement et les sauvegardes doivent être vérifiées régulièrement.

## Diagnostic

| Symptôme | Vérification |
| --- | --- |
| Port déjà utilisé | Changer `APP_PORT` dans `.env`, puis recréer la stack |
| API indisponible | Logs de `migrate`, santé PostgreSQL et SeaweedFS |
| Connexion WebSocket refusée | URL/port réels, `PHX_HOST`, origine configurée et proxy `/socket` |
| CSRF_INVALID | Recharger la page pour renouveler le cookie XSRF ; vérifier la même origine |
| 423 / bail expiré | Libérer le bail dans l'autre session ou attendre 45 s, puis prendre l'édition |
| 409 | Copier le JSON local ou recharger explicitement la version serveur |
| Upload refusé | PNG/JPEG/WebP, 10 Mio après normalisation, 20 MP et quota du projet |
| Export refusé | Image manquante ou composition non chargée ; recharger le board |

Pour arrêter sans perdre les données : `docker compose down`. La commande `down -v` efface les volumes ; elle ne fait pas partie de la procédure normale.
