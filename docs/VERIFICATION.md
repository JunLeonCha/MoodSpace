# Vérifications de livraison

Vérifications exécutées localement le **29 octobre 2026**, avec Node 24.19, Docker Desktop, PostgreSQL 17.6 et SeaweedFS 4.51. Les tests navigateur utilisent Chromium.

| Contrôle | Résultat |
| --- | --- |
| `npm test` | **62 tests Vitest réussis**, dont 22 pour les repères et 16 pour `LocalBackend` |
| `npm run typecheck` | Réussi, TypeScript strict avec détection du code inutilisé |
| Builds Angular serveur et démo | Réussis ; bundle initial d'environ 261 Ko, éditeur et styles des pages chargés à la demande |
| Compilation de release Phoenix | Réussie avec `--warnings-as-errors` |
| `mix precommit` via le target Docker test | **41 tests ExUnit réussis** |
| `mix format --check-formatted` | Réussi |
| `npm run e2e` | **17 parcours Playwright réussis** |
| `npm run e2e:local` | **10 parcours Playwright réussis**, avec API bloquée et vérification de l'absence de WebSocket |
| Audit axe WCAG A/AA et 2.1 AA | Aucune violation détectée sur connexion, galerie et éditeur vierge |
| `docker compose config --quiet` | Réussi |
| Médias après redémarrage SeaweedFS | SHA-256 identique avant/après |
| Captures et vidéos | 14 PNG réels et trois vidéos WebM avec curseur visible et cercles de clic |

L'audit automatisé porte sur les écrans visités, pas sur une certification globale d'accessibilité. Safari, Firefox, une restauration de sauvegarde et un hébergement HTTPS distant n'ont pas été testés dans cette livraison. Le workflow CI est fourni ; il n'a pas été exécuté sur un dépôt distant.

La séparation HTML/CSS/TypeScript a revalidé les 62 tests Vitest, les deux builds et les 27 parcours navigateur. Les 41 tests Phoenix et la persistance S3 ont été vérifiés lors de la livraison serveur précédente ; le backend Elixir n'a pas été modifié par les changements de l'éditeur ou de l'organisation frontend.

## Séparation HTML / CSS / TypeScript

Les neuf composants possèdent un template et une feuille de styles externes, avec des références vérifiées. Aucun décorateur ne contient de `template` ou `styles` inline. Une génération Angular en `--dry-run` confirme la création de fichiers `.ts`, `.html` et `.css` séparés.

Quinze vues ont été capturées avant/après : connexion, inscription, membres, projets, boards, éditeur, inspecteur, bibliothèque, partage, paramètres et présentation, avec quatre vues mobiles. La comparaison conserve la mise en page ; les différences concernent le lien local généré et un pixel de rendu du canvas mobile. Les captures et résultats de ce contrôle ponctuel sont dans `artifacts/component-layout/`.

## LocalBackend

Les tests unitaires vérifient l'initialisation unique, les CRUD, la persistance entre instances, les quotas, les baux, deux sauvegardes concurrentes sur la même révision, les références médias, les liens hashés/régénérés/révoqués et le nettoyage des abonnements. Une écriture refusée préserve le contenu précédent ; un stockage corrompu n'est effacé qu'après réinitialisation explicite.

Les cinq parcours propres au mode local couvrent le studio prérempli avec images et export, la création avec import puis rechargement/réouverture, la portée des liens limitée au même navigateur et leur révocation, la confirmation de réinitialisation et la récupération après corruption. Cinq autres scénarios de repères s'exécutent avec les deux backends. Tous les appels `/api` des parcours locaux sont bloqués et leur absence est vérifiée, ainsi que celle des WebSockets.

## Repères de composition

Les 22 tests unitaires vérifient les bords, centres, limites de présentation, priorité à la correction la plus proche, seuil constant à cinq niveaux de zoom, espacements égaux entre voisins et en prolongement dans les deux sens, distances X/Y, chevauchements, obstacles, déplacement libre, immutabilité et géométries invalides.

Les cinq scénarios navigateur communs couvrent les espacements horizontaux avec annulation/rétablissement et PNG, le même glissement après zoom, les espacements verticaux et `Alt`, les objets tournés et une sélection multiple. Ils contrôlent les coordonnées réellement sauvegardées, la disparition des repères au relâchement, les références verrouillées et l'absence de propriétés de repères dans le snapshot.

Les [captures horizontales](screenshots/13-reperes-horizontaux.png), [verticales](screenshots/14-reperes-verticaux.png) et la [vidéo dédiée](demo-reperes.webm) proviennent de déplacements réels. `npm run screenshots:guides` les reproduit dans un navigateur isolé.

## Règles et cas d'usage unitaires

Débounce, modifications pendant une sauvegarde, coalescence des requêtes, arrêt sur 409, nouvelle tentative réseau, destruction des timers, historique immuable, branches redo, limites et nombres non finis.

## Serveur et intégration réelle

Schéma strict, objets malformés, polices et textes, permissions owner/editor/viewer/public, isolation des projets et boards, baux attachés aux sessions, renouvellement/expiration/libération, révocation des membres et sessions, liens hashés, régénération et révocation.

Deux connexions PostgreSQL concurrentes vérifient le gagnant unique du bail et de la révision. Les tests de médias utilisent le vrai stockage S3 : décodage, uploads successifs, lecture privée, références transactionnelles, suppression d'un média référencé refusée et révocation publique des médias. Des SVG, fichiers corrompus et images trop volumineuses sont rejetés.

## Parcours navigateur

Inscription, navigation des formulaires, création projet/board, texte/forme/image, sauvegarde/rechargement, export PNG 1600 × 1000, manipulation au pointeur, verrouillage, zoom, réutilisation des images sans duplication de fichier, rôle viewer vérifié par appel API direct, deux sessions exclusives, transfert d'édition, panne réseau, 409, téléchargement JSON, raccourcis, calques et focus des dialogues.

Le parcours de partage ouvre un navigateur anonyme, vérifie le compteur de présence publique, l'absence d'email privé dans les messages WebSocket et la révocation immédiate du lien et de sa connexion.

## Mesures indicatives

Le [résultat du benchmark](benchmark.json) porte sur 200 rectangles : **p95 lecture 12 ms**, **p95 sauvegarde 80 ms**, avec 20 lectures et 10 sauvegardes HTTP locales. Il n'inclut pas une mesure de fluidité graphique universelle et ne constitue pas un engagement de production.

La [vérification de persistance](storage-verification.json) compare les octets d'un média privé après redémarrage du stockage. La procédure de sauvegarde/restauration complète est documentée séparément dans [Opérations](OPERATIONS.md).
