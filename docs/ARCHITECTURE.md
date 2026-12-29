# Architecture de MoodSpace

## Variante autonome

La [démo locale](LOCAL_DEMO.md) ajoute le port `application/backend.ts`, un `HttpBackend` et un `LocalBackend`. La configuration de build choisit l'adaptateur ; aucun basculement implicite n'a lieu en cas de panne serveur. `Api` reste la façade commune des composants.

`LocalBackend` persiste un état versionné dans `localStorage`, y compris les images optimisées. Les écritures sont coordonnées par Web Locks et les changements inter-onglets par les événements de stockage. Cette variante n'utilise ni API, ni WebSocket, ni base de données, et ne prétend pas fournir l'authentification ou le partage distant du serveur.

## Périmètre livré

Monolithe modulaire Phoenix et SPA Angular 21. Les médias restent dans SeaweedFS ; PostgreSQL conserve les métadonnées et la composition JSONB. Le navigateur ne reçoit aucun identifiant S3.

```mermaid
flowchart LR
  UI[Angular · composants et Signals] --> Cases[Cas d’usage · Autosave et History]
  UI --> Fabric[Adaptateur Fabric.js]
  Cases --> API[Port HTTP · Api]
  API --> Nginx[Nginx · même origine]
  Nginx --> Controllers[Controllers Phoenix]
  Controllers --> Contexts[Accounts · Projects · Boards · Collaboration · Sharing · Media]
  Contexts --> Domain[Snapshot et Permissions · règles pures]
  Contexts --> Repo[Ecto · PostgreSQL]
  Contexts --> Storage[Adaptateur Storage · Req et signature AWS V4]
  Storage --> S3[SeaweedFS privé]
  Nginx --> Channels[Channels et Presence]
  Channels --> Contexts
```

## DDD et dépendances

| Context | Responsabilité | Invariants principaux |
| --- | --- | --- |
| Accounts | Comptes et sessions révocables | Email normalisé et unique ; mot de passe PBKDF2-HMAC-SHA256, 600 000 itérations, sel aléatoire ; tokens de session hachés |
| Projects | Espace du propriétaire | 20 projets maximum ; nom 2–80 caractères ; aucun droit projet implicite pour un invité de board |
| Boards | Composition et révision | Snapshot v1 ; 200 objets ; médias du même projet ; révision monotone ; références médias transactionnelles |
| Collaboration | Rôles, membres et baux | 10 membres dont owner ; bail exclusif de 45 secondes lié à une session ; renouvellement toutes les 15 secondes |
| Sharing | Présentation publique | Token aléatoire 256 bits, SHA-256 en base ; régénération et révocation immédiates ; médias limités au board |
| Media | Import et stockage | Signatures binaires, décodage et réencodage PNG ; 10 Mio/image, 20 MP, 100 Mio/projet ; suppression refusée si référencée |

`lib/moodspace/domain` ne dépend ni de Phoenix ni d'Ecto. Les contexts orchestrent les transactions et les schémas de `persistence`. Cette architecture utilise directement Ecto comme adaptateur de persistance ; elle n'ajoute pas un repository abstrait par table. `Media.Storage` expose la frontière `put/get/delete` et concentre les détails S3.

Dans Angular, `domain` contient les types et invariants, `application` les cas d'usage testables sans navigateur, `core` les adaptateurs HTTP et Channels, et `features` les interfaces. Fabric est isolé dans `CanvasAdapter` ; les déplacements ne reconstruisent pas le canvas via des Signals.

## Organisation des composants Angular

Les neuf composants utilisent des fichiers voisins de même nom : logique dans `.ts`, vue dans `.html`, styles propres dans `.css`, reliés par `templateUrl` et `styleUrl`. Cela concerne aussi la racine et le composant d'icône. Les styles des pages conservent l'encapsulation Angular par défaut et sont chargés avec leur composant.

```text
features/editor/
  editor.page.ts       Logique et interactions de l'écran
  editor.page.html     Template Angular
  editor.page.css      Styles de l'éditeur et règles responsive
  canvas-adapter.ts    Frontière avec Fabric
  smart-guide-overlay.ts
```

Le point d'entrée `src/styles.css` ne contient que les imports des fondations (`styles/base.css`), des éléments communs tels que boutons/dialogues (`styles/shared.css`) et du conteneur créé par Fabric hors des templates Angular (`styles/fabric.css`). Les dimensions du mode local passent par des variables CSS héritées du composant racine, sans désactiver l'encapsulation. La configuration des schematics génère également des fichiers HTML et CSS externes pour les prochains composants.

## Repères magnétiques

`application/smart-guides.ts` reçoit des rectangles en coordonnées de composition et renvoie une correction X/Y, des lignes d'alignement et des mesures d'écart. Il ne dépend ni d'Angular, ni de Fabric, ni du backend. La tolérance de six pixels écran est convertie selon le zoom. Les bords, centres et limites de la présentation servent de références ; l'espacement égal fonctionne entre deux voisins ou en répétant leur écart, dans une même rangée ou colonne.

`CanvasAdapter` fournit les enveloppes transformées des objets, exclut la sélection déplacée des références et applique la correction au groupe entier. Les objets verrouillés peuvent servir de référence. `smart-guide-overlay.ts` dessine après le rendu Fabric, sans ajouter d'objet au canvas. Les repères disparaissent au relâchement, au changement de vue/sélection, à la perte de focus et en mode lecture seule. `Alt` permet un déplacement libre.

Le snapshot et le contrat Backend restent identiques. L'historique et l'autosave reçoivent une seule modification au relâchement ; le PNG utilise son `StaticCanvas` séparé. Les mêmes scénarios Playwright de manipulation s'exécutent contre Phoenix et LocalBackend.

## Sauvegarde et concurrence

1. Une modification complète produit un snapshot autorisé et un état local `dirty`.
2. `Autosave` attend 1 500 ms et n'autorise qu'une requête en vol. Une modification pendant l'envoi reste à sauvegarder.
3. Le serveur verrouille la ligne `boards FOR UPDATE`, contrôle rôle, révision, bail, session, schéma et assets.
4. La nouvelle composition, la révision et les références médias sont écrites dans la même transaction.
5. Après commit, Channels annonce la révision. Les lecteurs rechargent par une requête HTTP autorisée.
6. Un `409` suspend les envois. L'utilisateur choisit entre copie JSON locale et rechargement ; aucune fusion implicite.

Les tests de concurrence utilisent deux connexions PostgreSQL réelles et une barrière de départ, sans temporisation arbitraire. Ils vérifient un seul gagnant pour le bail (`200/423`) et pour une révision (`200/409`).

## Frontières de confiance

- Cookies de session chiffrés/signés, HttpOnly, SameSite=Lax ; Secure quand `APP_SCHEME=https`.
- Protection CSRF Plug réelle, adaptée au cookie `XSRF-TOKEN` et au header `X-XSRF-TOKEN`. Le token tourne à l'authentification.
- Contrôles dans les contexts, indépendants d'Angular. Une ressource invisible répond 404 ; un viewer connu reçoit 403 sur une écriture.
- Présence authentifiée et présence publique sur des topics distincts. Un visiteur public expose seulement une identité de connexion aléatoire ; aucun email privé ne lui est diffusé.
- Les sockets réautorisent périodiquement ; retrait d'un membre, logout et révocation du partage interrompent les connexions concernées.
- URLs publiques et médias révocables en `no-store`. Nginx ne journalise pas les URLs de partage ; les paramètres sensibles sont filtrés dans Phoenix. Les logs de requête utilisent le patron de route, le request ID, le statut et la durée.
- ImageMagick dispose de limites de durée/mémoire et ne reçoit que des fichiers à signature PNG/JPEG/WebP. Les images sont réencodées et leurs métadonnées retirées.

## Décisions complémentaires

- CSS personnalisé et polices système : aucune requête externe au fonctionnement de l'application, ni dépendance UI supplémentaire nécessaire.
- `inlineCritical: false` : le bundle CSS fonctionne sous une CSP qui interdit les gestionnaires JavaScript inline.
- Le port local est 8088 : 8080 était déjà occupé lors de la réalisation. `APP_PORT` reste configurable.
- Historique limité à 50 annulations en mémoire ; perte de réseau conservée dans l'onglet, sans promesse de mode hors ligne durable.
- Les snapshots sont indépendants du JSON interne de Fabric. L'export utilise un `StaticCanvas` dédié en 1600 × 1000, indépendamment du zoom et du pan.

## Limites

Pas de CRDT, restauration d'historique distant, email transactionnel, réinitialisation par email, paiement ou IA. L'édition est conçue pour ordinateur ; le mobile privilégie la consultation. L'accessibilité du canvas repose aussi sur les calques et champs numériques et n'équivaut pas à une description complète des images pour lecteur d'écran.

La suppression d'un média/projet appelle S3 avant la suppression DB ; une panne entre les deux reste un cas d'exploitation à réconcilier. Un upload annulé avant ajout au canvas peut laisser un média privé réutilisable dans la bibliothèque. Un collecteur automatique de médias orphelins et une file de compensation durable restent des améliorations d'exploitation.
