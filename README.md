# MoodSpace

**Un studio visuel pour rassembler des images, des mots et des couleurs, composer un moodboard et partager une direction artistique.**

Deux versions de la même application **Angular 21 + Fabric.js** : une **démo autonome avec LocalBackend/localStorage**, sans compte ni base de données, et une version **Elixir/Phoenix + PostgreSQL + SeaweedFS** pour les comptes et la collaboration distante.

L'éditeur comprend les **repères magnétiques X/Y** : alignement des bords et centres, distances en pixels et espacements égaux pendant le déplacement. Ils fonctionnent dans les deux versions, avec les objets tournés et les sélections multiples.

![Éditeur MoodSpace avec une composition réelle](docs/screenshots/04-editeur.png)

[Démo locale](docs/LOCAL_DEMO.md) · [Guide illustré](docs/UTILISATION.md) · [Vidéo des repères avec curseur](docs/demo-reperes.webm) · [Vidéo serveur](docs/demo.webm) · [Vidéo locale](docs/demo-local.webm) · [Architecture](docs/ARCHITECTURE.md) · [Vérifications](docs/VERIFICATION.md)

## Essayer sans backend : LocalBackend

Depuis la racine, avec **Node.js 24** :

```bash
npm ci
npm run demo:local
```

Ouvrez **[http://localhost:4200](http://localhost:4200)**. Le studio est prérempli et utilisable immédiatement, sans Docker, sans inscription et sans API. Projets, boards, textes, formes et images sont conservés dans **`localStorage`** après rechargement. Les outils de composition, les repères magnétiques, la bibliothèque, l'historique et l'export PNG restent disponibles.

![Studio autonome avec stockage dans le navigateur](docs/screenshots/11-demo-locale.png)

Le bandeau indique le mode local et donne accès aux données et à leur réinitialisation. Le budget conservateur est d'environ **3,3 Mio**, avec optimisation des images en WebP jusqu'à 1600 pixels sur le grand côté. Un stockage plein ou invalide produit une erreur explicite et ne déclenche aucun effacement automatique ni appel à un serveur.

Les liens de présentation fonctionnent uniquement sur la **même origine, dans le même navigateur**. Les invitations et le partage entre appareils nécessitent la version Phoenix. Effacer les données du navigateur efface aussi les créations locales. [Fonctionnement et limites du mode local](docs/LOCAL_DEMO.md).

Pour produire une version statique autonome :

```bash
npm run build:demo
npm run preview:demo
```

Les fichiers se trouvent dans **`apps/web/dist/demo/browser`**. Le serveur de prévisualisation sert uniquement ces fichiers et le fallback SPA ; il refuse les routes API et WebSocket. Le build `demo` choisit `LocalBackend` via le port `Backend`, tandis que le build normal choisit `HttpBackend`.

Sous Windows, utilisez **`npm.cmd`** si PowerShell bloque les scripts npm.

## Démarrer la version serveur

Prérequis : **Docker Desktop en mode conteneurs Linux**, Docker Compose et **Node.js 24**. Internet est nécessaire pour installer les dépendances et télécharger les images au premier démarrage. Aucun compte cloud, service managé ou fournisseur IA n'est requis.

Depuis la racine du projet :

```bash
node scripts/setup.mjs
docker compose up --build -d --wait
```

Ouvrez **[http://localhost:8088](http://localhost:8088)**, puis créez un compte. Le port est configurable avec `APP_PORT` dans `.env` ; 8088 a été retenu parce que 8080 était déjà occupé sur la machine de réalisation.

`setup.mjs` crée des secrets aléatoires dans `.env` et conserve un fichier existant. Les migrations et la création du bucket S3 sont automatiques, via le service `migrate`. Son état `Exited (0)` est normal. PostgreSQL et SeaweedFS restent sur le réseau Docker privé.

```bash
docker compose ps -a
docker compose logs --tail=100 api
```

Pour arrêter en conservant les données :

```bash
docker compose down
```

## Jeu de démonstration de la version serveur

```bash
npm ci
npm run demo
```

Le script crée le compte factice `studio@example.test`, trois projets et une composition « L'essentiel, naturellement » avec trois photographies importées dans SeaweedFS. Son mot de passe est généré et enregistré dans **`.env.demo`**, ignoré par Git. Connectez-vous avec ces identifiants pour retrouver les écrans présentés ici. Relancer le script conserve une démonstration déjà créée.

Cette commande historique **`npm run demo`** prépare les données de la stack serveur déjà démarrée. **`npm run demo:local`** lance la variante autonome sans base de données.

Sous Windows, si PowerShell bloque `npm.ps1`, utilisez **`npm.cmd`** et **`npx.cmd`** à la place de `npm` et `npx`.

![Galerie de projets](docs/screenshots/02-projets.png)

## Utilisation, étape par étape — version serveur

### 1. Créer votre espace

Dans l'écran de connexion, choisissez **Créer mon espace**. Utilisez un email valide et un mot de passe de 12 à 256 caractères contenant lettres et chiffres. Une session privée est ouverte après l'inscription.

![Connexion et création de compte](docs/screenshots/01-connexion.png)

### 2. Créer un projet et un board

Cliquez sur **Nouveau projet**, donnez-lui un nom, puis ouvrez sa carte. Cliquez sur **Nouveau board** pour commencer une direction artistique. Les menus `…` permettent de renommer et supprimer ; un board peut aussi être dupliqué avec sa composition et ses références d'images.

![Boards du projet](docs/screenshots/03-boards.png)

### 3. Ajouter vos inspirations

Dans l'éditeur, utilisez la barre de gauche pour importer une image, ajouter un texte, un rectangle ou une ellipse. L'onglet **Bibliothèque** propose des couleurs et les médias réutilisables du projet. Les images peuvent aussi être déposées sur la surface de création.

Déplacez les objets, transformez-les avec les poignées ou sélectionnez-les dans **Calques**. `Maj + clic` permet la sélection multiple. La présentation exportable mesure **1600 × 1000** ; l'espace autour reste navigable.

Pour composer avec les repères :

1. **Glissez un élément** près du bord ou du centre d'un autre objet. Les traits roses montrent les alignements horizontaux et verticaux. Les bords et centres de la présentation servent aussi de références.
2. **Observez les mesures** : elles indiquent les écarts en pixels de composition. Deux mesures vertes avec `=` indiquent un espacement identique, entre deux voisins ou dans le prolongement d'une rangée/colonne.
3. **Relâchez pour valider**. Le magnétisme agit dans une zone de six pixels écran, quel que soit le zoom. Maintenez **Alt pendant le glissement** pour déplacer librement.

![Alignement horizontal de trois images et deux espacements égaux de 180 pixels](docs/screenshots/13-reperes-horizontaux.png)

![Alignement vertical et deux espacements égaux de 120 pixels](docs/screenshots/14-reperes-verticaux.png)

Une sélection multiple garde ses écarts internes ; les objets tournés utilisent leur enveloppe et les objets verrouillés peuvent servir de référence. L'encart sur la surface récapitule les repères détectés. Les aides disparaissent au relâchement : elles ne sont enregistrées ni dans le snapshot, ni dans le PNG. Un déplacement compte pour une seule action **Annuler**.

[Voir cette manipulation en vidéo, avec curseur visible — 22,6 s](docs/demo-reperes.webm).

### 4. Affiner avec l'inspecteur

L'inspecteur permet de régler X/Y, dimensions, rotation, opacité, couleur et typographie. Les actions **Avancer**, **Reculer**, **Premier plan** et **Arrière-plan** organisent les calques. Des boutons permettent aussi de dupliquer, verrouiller et supprimer la sélection.

![Inspecteur d'un texte](docs/screenshots/05-inspecteur.png)

### 5. Attendre « Sauvegardé »

La sauvegarde démarre après environ **1,5 seconde d'inactivité**. L'en-tête indique successivement **Non sauvegardé**, **Sauvegarde…**, puis **Sauvegardé**. Une fois ce dernier état affiché, rechargez la page : la composition est conservée.

En cas d'erreur réseau, gardez l'onglet ouvert et utilisez **Réessayer** ou téléchargez une copie JSON. Un conflit de révision suspend les envois ; choisissez explicitement entre copie locale et rechargement de la version serveur. Aucun écrasement ou rapprochement automatique n'est effectué.

### 6. Inviter et céder l'édition

**Inviter** ajoute une personne déjà inscrite comme **Éditeur** ou **Observateur**. Elle retrouve le board dans **Partagés avec moi**, sans accéder aux autres boards du projet. Le propriétaire peut modifier le rôle, autoriser l'export d'un observateur ou retirer l'accès.

**Une seule session édite à la fois.** Le détenteur utilise **Libérer l'édition**, puis un autre éditeur clique sur **Prendre l'édition**. Le bail dure 45 secondes et se renouvelle toutes les 15 secondes. Le rôle reste contrôlé à chaque requête.

![Gestion des membres](docs/screenshots/08-membres.png)

### 7. Partager et exporter

Dans **Partager**, cliquez sur **Créer un lien public** et copiez le lien. Il ouvre une présentation en lecture seule, sans compte. **Révoquer l'accès public** coupe les prochains accès au board et à ses images et interrompt la présence publique ; régénérer le lien invalide le précédent.

![Partage en lecture seule](docs/screenshots/06-partage.png)

![Présentation publique](docs/screenshots/07-presentation-publique.png)

**Exporter PNG** télécharge la zone de présentation en **1600 × 1000 pixels**, indépendamment du zoom et du pan. Le propriétaire et les éditeurs peuvent exporter ; les observateurs ont besoin de la permission correspondante. Un message indique si l'export contient des modifications non sauvegardées.

Les liens visibles dans les captures sont des exemples de démonstration, révoqués après l'enregistrement. Les captures et la vidéo proviennent de l'application exécutée, pas de maquettes.

Pour le détail de chaque commande, voir le [guide illustré complet](docs/UTILISATION.md), qui comprend aussi le PNG exporté et la vue mobile.

## Raccourcis

| Action | Raccourci |
| --- | --- |
| Annuler | Ctrl/⌘ + Z |
| Rétablir | Ctrl/⌘ + Maj + Z |
| Dupliquer | Ctrl/⌘ + D |
| Copier / coller des objets de la session | Ctrl/⌘ + C / V |
| Supprimer | Suppr / Retour arrière, hors champ de saisie |
| Sélection multiple | Maj + clic |
| Déplacer la vue | Espace + glisser, ou outil Main |
| Déplacer sans magnétisme | Alt + glisser |
| Zoom | Molette ou boutons `−` / `+` |

Les actions essentielles disposent aussi de boutons et de champs numériques. Les dialogues gèrent le focus clavier et Échap ; les animations respectent la préférence de réduction des mouvements.

## Architecture et DDD

```text
apps/
  web/src/app/
    domain/                 Types, modèle de composition et invariants
    application/            Autosave, History, calcul des repères, port Backend
    core/                   Façade Api, HttpBackend et Phoenix Channels
      local/                LocalBackend, état versionné, images et exemples
    features/               Auth, projets, éditeur, membres, présentation
    shared/                 Icônes et gestion du focus
  api/
    lib/moodspace/
      domain/               Validation du snapshot et matrice de permissions
      persistence/          Schémas Ecto
      accounts.ex           Comptes et sessions
      projects.ex           Projets du propriétaire
      boards.ex             Compositions, révisions et références médias
      collaboration.ex      Invitations et baux d'édition
      sharing.ex            Liens publics hashés
      media.ex, media/      Validation et adaptateur S3
    lib/moodspace_web/      Controllers, plugs, sockets et Channels
    priv/repo/migrations/   Modèle relationnel et contraintes
e2e/                       Parcours réels Playwright
infra/                     Reverse proxy Nginx
scripts/                   Secrets, démo, captures et vérifications
docs/                      Guide, architecture, exploitation et preuves
CLAUDE.md                  Consignes tirées des spécifications
```

Les contexts sont les frontières métier. Les controllers traduisent HTTP ; les règles pures de permissions et de snapshot ne dépendent pas de Phoenix ou d'Ecto. Les contexts orchestrent Ecto pour les transactions et un adaptateur dédié pour S3. Côté navigateur, Fabric est isolé dans `CanvasAdapter` et l'autosave dépend d'un port de sauvegarde testable. La façade `Api` délègue au port `Backend` : `HttpBackend` pour Phoenix ou `LocalBackend` pour le stockage du navigateur. Les médias passent par ce port dans l'éditeur, les vignettes et les présentations.

Les **neuf composants Angular** séparent systématiquement leurs fichiers :

```text
editor.page.ts      Logique TypeScript
editor.page.html    Template Angular
editor.page.css     Styles et adaptations responsive du composant
```

Chaque décorateur référence ses fichiers avec `templateUrl` et `styleUrl`, y compris pour la racine et les icônes. Les styles des pages gardent l'encapsulation Angular. `src/styles.css` importe seulement `styles/base.css` pour les fondations, `styles/shared.css` pour les éléments communs et `styles/fabric.css` pour le conteneur créé par Fabric. La configuration Angular génère aussi les futurs composants avec leurs fichiers HTML et CSS séparés ; cette convention figure dans `CLAUDE.md`.

Les calculs des repères sont purs et indépendants d'Angular, de Fabric et du backend. L'adaptateur fournit les enveloppes transformées et dessine une surimpression temporaire après le rendu, sans ajouter d'objets à la composition. Le modèle et les contrats de persistance restent communs aux deux versions.

Le backend local sérialise les écritures avec Web Locks, conserve les révisions et vérifie les références médias du projet. Les événements de stockage actualisent les autres onglets. Il n'ouvre ni API ni WebSocket et ne simule pas l'authentification ou la présence distante.

Le serveur verrouille le board dans la transaction, vérifie le rôle, la **session détentrice du bail** et la révision attendue, puis écrit snapshot et références d'assets ensemble. Deux sessions d'un même utilisateur ne partagent pas implicitement l'édition.

Voir [l'architecture détaillée et les arbitrages](docs/ARCHITECTURE.md). Les documents [fonctionnel](FUNCTIONAL_SPEC.md) et [technique](TECHNICAL_SPEC.md) d'origine sont conservés comme documents de conception ; ce README décrit la livraison effective.

## Stack et sécurité — version serveur

| Couche | Implémentation |
| --- | --- |
| Frontend | Angular 21.2.25, TypeScript strict, standalone components, Signals, routes lazy |
| Canvas | Fabric.js 7.4, serializer métier versionné, historique local et export dédié |
| Interface | CSS personnalisé, polices système, aucune ressource distante au fonctionnement |
| Serveur | Elixir 1.18.4, Phoenix 1.8.16, Ecto |
| Données | PostgreSQL 17.6, snapshots JSONB, contraintes et transactions |
| Médias | SeaweedFS 4.51, API S3 privée signée via Req |
| Réseau | Nginx same-origin pour `/api/v1` et `/socket` |
| Livraison | Releases Phoenix, builds Docker, migrations automatiques, CI GitHub Actions |

- Sessions révocables ; cookies HttpOnly, chiffrés/signés et SameSite=Lax. Secure en HTTPS.
- CSRF réel avec rotation du token à l'authentification ; contrôle d'accès dans chaque cas d'usage.
- Tokens publics de 256 bits, stockés en SHA-256 ; vérification de l'appartenance de chaque média au board partagé.
- Import contrôlé par signature binaire, décodage et réencodage PNG, suppression des métadonnées ; SVG et HTML refusés.
- Quota média sérialisé sous verrou du projet ; images et octets accessibles via l'API, sans accès S3 direct depuis le navigateur.
- Présence authentifiée séparée du compteur public anonyme ; pas d'email privé transmis sur le canal public.
- Réponses révocables en `no-store`, CSP restrictive, limitation de fréquence et journaux de requêtes sans tokens bruts.

## Tests et vérifications

Pour le mode local, sans aucun service Docker :

```bash
npm ci
npm test
npm run typecheck
npm run build:demo
npx playwright install chromium
npm run e2e:local
```

**62 tests Vitest et 10 parcours Playwright locaux réussis.** Les tests bloquent tous les appels `/api` et vérifient l'absence de WebSocket. Ils couvrent la persistance, les images, l'export, les liens locaux, les quotas, les conflits, la réinitialisation ciblée et les manipulations avec repères.

Pour la version serveur :

```bash
npm ci
npm test
npm run typecheck
npm run build
docker compose --profile test run --build --rm test
npx playwright install chromium
npm run e2e
```

**Les 17 parcours Playwright serveur ont également été revalidés après ajout des repères.** Les **41 tests ExUnit**, la compilation de release Phoenix et `mix format --check-formatted` ont été vérifiés lors de la livraison serveur précédente ; le code Elixir n'a pas été modifié par l'ajout du mode local ou des repères. Les builds Angular serveur et démo, le contrôle TypeScript strict et le formatage du code passent.

La séparation des fichiers HTML/CSS/TypeScript a revalidé ces **62 tests unitaires et 27 parcours navigateur**, ainsi que les deux builds. Quinze vues desktop/mobile ont été comparées avant/après pour vérifier la mise en page. Les styles propres aux pages sont désormais chargés avec leurs composants ; le bundle initial mesure environ **261 Ko**.

Les repères disposent de **22 tests unitaires** : bords, centres, présentation, cinq niveaux de zoom, distances, espacements égaux, obstacles, chevauchements et déplacement libre. Les mêmes **cinq scénarios de manipulation** s'exécutent avec chaque backend : horizontal avec historique/PNG, zoom, vertical avec `Alt`, objet tourné et sélection multiple. Ils vérifient les positions réellement sauvegardées et l'absence de données de repères dans le snapshot.

Les tests couvrent les sauvegardes en vol, les erreurs réseau et 409, l'historique, les limites du schéma, les droits, les révocations, l'isolation des médias, les imports successifs et les faux fichiers. Deux connexions PostgreSQL réelles vérifient les courses de bail et de révision. Les parcours navigateur testent aussi le déplacement au pointeur, les verrous, les dimensions du PNG, la réutilisation d'un média, le clavier, les invitations et la consultation anonyme.

L'audit axe ne détecte aucune violation WCAG A/AA et 2.1 AA sur les écrans de connexion, galerie et éditeur vierge visités. La persistance des octets médias a été vérifiée après redémarrage de SeaweedFS. La [preuve de vérification](docs/VERIFICATION.md) précise la portée et les contrôles non exécutés.

Mesure locale indicative sur **200 rectangles** : p95 lecture **12 ms**, sauvegarde **80 ms**, pour 20 lectures et 10 sauvegardes. Ce résultat ne promet ni une performance de production ni une fluidité graphique identique sur toutes les machines. [Résultat du benchmark](docs/benchmark.json).

## Limites du MVP serveur

| Ressource | Limite |
| --- | --- |
| Projets par compte / boards par projet | 20 / 30 |
| Objets / images par board | 200 / 100 |
| Image importée | 10 Mio, 20 mégapixels maximum |
| Médias du projet | 100 Mio |
| Snapshot JSON | 1 Mio |
| Présentation / zoom | 1600 × 1000 / 25 %–400 % |
| Membres | 10, propriétaire inclus |
| Historique | 50 annulations, en mémoire dans la session |

L'édition simultanée avec fusion, les commentaires, l'historique distant, l'IA, les paiements et les exports PDF/SVG ne font pas partie du MVP. Les invitations ciblent des comptes existants, sans envoi d'email. L'éditeur mobile privilégie la consultation. Le travail non synchronisé reste dans l'onglet ; fermer celui-ci peut le perdre. La copie JSON est un téléchargement de secours, sans commande d'import dans cette version.

Les améliorations d'exploitation, notamment réconciliation durable S3/DB et nettoyage automatique des médias orphelins, sont décrites dans l'architecture. Les procédures de sauvegarde/restauration et d'hébergement HTTPS sont documentées mais ne constituent pas une restauration ou un déploiement distant déjà validés.

## Documentation et reproduction

- [Guide d'utilisation illustré, dont les nouveaux repères](docs/UTILISATION.md)
- [Mode autonome LocalBackend et ses deux captures](docs/LOCAL_DEMO.md)
- [Vidéo serveur avec curseur et clics visibles, 45,8 s](docs/demo.webm)
- [Vidéo locale avec curseur et clics visibles, 36,9 s](docs/demo-local.webm)
- [Vidéo des repères avec curseur et clics visibles, 22,6 s](docs/demo-reperes.webm)
- [Architecture, DDD et décisions](docs/ARCHITECTURE.md)
- [Développement, tests, sauvegardes et exploitation](docs/OPERATIONS.md)
- [Vérifications de livraison](docs/VERIFICATION.md)
- [Consignes du projet](CLAUDE.md)
- [Crédits des photographies de démonstration](docs/demo-assets/CREDITS.md)

Pour régénérer les illustrations après installation du navigateur Playwright :

```bash
npm run screenshots
```

Le script utilise le jeu de démonstration local, produit les fichiers dans `docs/screenshots/` et `docs/demo.webm`, puis révoque le lien public employé pendant l'enregistrement.

Pour enregistrer la démo autonome, démarrez `npm run preview:demo` après son build, puis lancez **`npm run video:local`**. Le curseur visible et les cercles de clic appartiennent uniquement à l'enregistrement ; les captures fixes et l'interface habituelle restent sans cette surimpression.

Pour reproduire les deux captures de repères et leur vidéo dédiée :

```bash
npm run build:demo
npm run preview:demo
# Dans un autre terminal :
npm run screenshots:guides
```

Ce dernier script utilise des données de démonstration dans un contexte navigateur isolé et préserve vos créations. La documentation contient désormais **14 captures réelles et trois vidéos**.
