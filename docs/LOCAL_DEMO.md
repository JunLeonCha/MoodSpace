# Démo autonome avec LocalBackend

## Démarrage sans base de données

```bash
npm ci
npm run demo:local
```

Ouvrir **http://localhost:4200**. Aucun Docker, compte, Phoenix, PostgreSQL ou SeaweedFS n'est nécessaire. Le studio s'ouvre directement avec trois projets et un moodboard prérempli. Les photographies sont fournies avec les fichiers statiques ; aucun service de médias externe n'est appelé.

Sous Windows, utiliser `npm.cmd` si PowerShell bloque les scripts npm.

![Version autonome de MoodSpace](screenshots/11-demo-locale.png)

## Ce qui fonctionne

- Créer, renommer et supprimer les projets et boards ; dupliquer une composition.
- Composer avec les mêmes outils Fabric, calques, inspecteur et raccourcis que la version serveur.
- Aligner les bords/centres et retrouver des espacements égaux avec les repères X/Y, les mesures et le magnétisme ; maintenir `Alt` pour déplacer librement.
- Importer des images, les réutiliser dans un projet et exporter la présentation en PNG.
- Sauvegarder automatiquement et retrouver les créations après rechargement ou réouverture du navigateur.
- Ouvrir une présentation en lecture seule dans un autre onglet du **même navigateur**, puis révoquer ce lien local.
- Consulter le budget utilisé et réinitialiser les seuls exemples MoodSpace après confirmation.

Les données résident dans `localStorage`, sous la clé **`moodspace.demo.v1`**, propre à l'origine : protocole, nom d'hôte et port. Changer `localhost` pour `127.0.0.1`, changer de port ou utiliser un autre profil donne un autre espace de données. Les images sont enregistrées sous forme de data URLs ; elles ne disparaissent pas avec des URLs blob temporaires.

## Budget et persistance

La démo utilise un budget conservateur de **3 500 000 octets estimés**, en comptant deux octets par caractère JSON. La limite effective dépend aussi du navigateur. Les PNG/JPEG/WebP importés sont décodés puis optimisés en WebP, avec un côté maximum de 1600 pixels. Les limites d'entrée restent 10 Mio et 20 mégapixels.

Une écriture refusée conserve la dernière version enregistrée. Les modifications non sauvegardées restent dans l'onglet et l'éditeur propose de réessayer ou de télécharger un JSON. Un stockage invalide est signalé, sans effacement automatique. Les paramètres proposent une récupération volontaire.

![Données et réinitialisation de la démonstration](screenshots/12-donnees-locales.png)

Effacer les données du navigateur efface ces créations. `localStorage` est un stockage local contrôlé par l'utilisateur ; la démo ne fournit pas d'authentification ni de confidentialité équivalente au serveur.

## Liens et collaboration

Les liens de présentation ne transportent pas la composition et ne fonctionnent pas sur un autre appareil, en navigation privée ou dans un autre profil. Cette portée est affichée dans le dialogue de partage. Pour partager à distance et inviter des personnes, utiliser la version Phoenix sur le port 8088.

Le backend local conserve les révisions, vérifie les assets du projet et coordonne les écritures via Web Locks. Un autre onglet peut consulter ou reprendre un bail libéré/expiré. Cette coordination ne constitue pas un service de collaboration distante. La démo n'ouvre aucun WebSocket et ne simule pas des utilisateurs connectés.

## Architecture

```text
Composants → Api → port Backend
                    ├── HttpBackend → Phoenix → PostgreSQL / SeaweedFS
                    └── LocalBackend → localStorage + Web Locks
```

La configuration Angular `demo` remplace `environment.ts` par `environment.demo.ts`. Les règles d'édition et `Autosave` restent communes. Le backend local prend en charge les cas d'usage et la sérialisation de son état versionné ; le traitement des images et le jeu initial sont des modules distincts.

Les URLs de médias passent par `Api.assetUrl`, y compris dans Fabric, les vignettes et les présentations. Les notifications locales utilisent les événements de stockage et des abonnements détruits à la sortie des pages.

## Distribution statique

```bash
npm run build:demo
npm run preview:demo
```

Le résultat se trouve dans **`apps/web/dist/demo/browser`**. Le serveur de prévisualisation fourni ne sert que ces fichiers et le fallback SPA ; il refuse `/api` et `/socket`. L'ensemble peut aussi être servi par un hébergeur statique avec une réécriture des routes vers `index.html`. Utiliser localhost ou HTTPS pour Web Locks.

## Vérification et vidéo

```bash
npm test
npm run build:demo
npm run e2e:local
# Avec la prévisualisation déjà démarrée :
npm run video:local
npm run screenshots:guides
```

Les tests vérifient notamment les quotas, les conflits, la persistance des médias, la corruption du stockage, la réinitialisation ciblée et l'absence de requêtes API/WebSocket. Cinq parcours communs aux deux backends vérifient aussi l'alignement, les espacements horizontaux/verticaux, le zoom, `Alt`, les objets tournés, les sélections multiples et l'historique.

[Vidéo de la démo locale avec curseur et clics visibles](demo-local.webm). Le curseur et les cercles de clic sont ajoutés uniquement pendant l'enregistrement. Ils ne sont pas présents dans l'application habituelle.

[Repères d'alignement et d'espacement en vidéo](demo-reperes.webm) et [mode d'emploi illustré](UTILISATION.md#aligner-et-espacer-pendant-le-déplacement). `screenshots:guides` utilise un navigateur isolé et produit deux captures ainsi que cette vidéo sans toucher à vos créations.
