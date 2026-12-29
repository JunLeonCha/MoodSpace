# Consignes de développement — MoodSpace

## Sources et périmètre

Lire `FUNCTIONAL_SPEC.md` et `TECHNICAL_SPEC.md` avant de changer un contrat. Les trois fichiers Markdown présents à l'origine ont été lus le 29 octobre 2026. Le README final décrit uniquement les comportements livrés et les vérifications réellement exécutées.

Livrer le MVP P0 : comptes, projets, boards, éditeur Fabric, médias privés, sauvegarde optimiste, baux exclusifs, invitations, présence, partage révocable et export PNG. Respecter les exclusions : pas de CRDT, de paiement, d'IA, ni de backend managé.

## Variante de démonstration locale

À la demande de l'utilisateur, une configuration Angular `demo` sélectionne `LocalBackend` à la place de `HttpBackend`, via le port `Backend`. Elle fonctionne sans Phoenix, PostgreSQL, SeaweedFS ni authentification. Stocker projets, snapshots et images optimisées dans la clé versionnée `moodspace.demo.v1` de `localStorage` ; ne jamais basculer silencieusement vers HTTP.

Ne pas présenter les liens locaux comme accessibles à distance. Les invitations restent propres à la version serveur. Les règles serveur ci-dessous restent obligatoires pour `HttpBackend` ; elles ne constituent pas des garanties de sécurité pour un stockage contrôlé par le navigateur. Préserver les invariants de composition, révision et appartenance des médias dans le backend local.

Conserver les données précédentes si le stockage est plein ou invalide. Une réinitialisation exige une confirmation et ne touche qu'à la clé MoodSpace. La coordination des écritures entre onglets utilise Web Locks. Tester la variante locale avec API bloquée et sans WebSocket.

Les vidéos de démonstration doivent montrer le curseur et matérialiser les clics. La surimpression est réservée aux scripts d'enregistrement et ne doit pas être ajoutée au produit.

## Repères de composition

L'utilisateur a confirmé l'ajout des repères magnétiques au MVP, même si les spécifications initiales les plaçaient en V1.1. Pendant un déplacement, afficher les alignements de bords/centres, les distances en pixels et les espacements égaux sur X/Y. `Alt` désactive temporairement le magnétisme. La tolérance reste constante à l'écran quel que soit le zoom.

Conserver les calculs purs dans `application/smart-guides.ts`, les enveloppes transformées et les événements dans l'adaptateur Fabric, le dessin dans une surimpression éphémère. Aucun repère dans les snapshots, médias, exports PNG ou états d'historique. Un déplacement terminé produit une seule modification. Vérifier les objets tournés, les sélections multiples, le zoom et les versions locale et serveur.

## Architecture et DDD

- Monorepo : `apps/web` (Angular 21), `apps/api` (Phoenix), `infra`, `docs`, `e2e`.
- Contexts délimités côté serveur : Accounts, Projects, Boards, Collaboration, Sharing, Media.
- Domaine pur : snapshot versionné, permissions et invariants. Aucun import HTTP, Ecto, Fabric ou Angular dans les règles pures.
- Cas d'usage dans les contexts ; adapters Ecto et S3 aux frontières. Les controllers ne font que traduire HTTP et les erreurs.
- Angular : domaine et cas d'usage indépendants du rendu, ports API, adapter Fabric isolé, composants standalone, Signals pour l'interface, routes lazy.
- Chaque composant Angular possède trois fichiers voisins de même nom : `.ts` pour la logique, `.html` pour le template et `.css` pour ses styles. Utiliser `templateUrl` et `styleUrl`, y compris pour les petits composants et les icônes ; aucun template ni stylesheet inline dans les décorateurs.
- Garder l'encapsulation Angular des styles propres au composant. `styles.css` importe seulement `styles/base.css` (fondations), `styles/shared.css` (éléments partagés) et `styles/fabric.css` (éléments créés par Fabric hors des templates). Ne pas contourner l'isolation avec `ViewEncapsulation.None` ou `::ng-deep`.
- Les composants héritent des variables CSS du bandeau local pour adapter leurs dimensions. Les valeurs par défaut des schematics Angular doivent conserver les templates et styles externes.
- Préférer des modules cohérents et des types explicites à des abstractions sans usage.

## Invariants obligatoires

- Autoriser chaque lecture et écriture côté serveur. Un UUID inaccessible répond 404 ; un viewer ne peut jamais écrire.
- Verrouiller le board dans la transaction avant bail/sauvegarde ; révision monotone et bail valide attaché à une session, pas seulement à un utilisateur.
- Mettre à jour les références médias dans la transaction du snapshot ; aucun asset hors projet.
- Snapshot propre, version 1, maximum 200 objets/100 images/1 Mio, nombres finis et propriétés autorisées.
- Images PNG/JPEG/WebP : 10 Mio, 20 MP, décodage réel, quota transactionnel de 100 Mio/projet. Aucun SVG importé.
- Cookies HttpOnly, CSRF réel, sessions révocables ; aucun secret ni token brut dans les journaux.
- Token public aléatoire de 256 bits, hashé en base ; accès média limité au board et `no-store`.
- Une révocation coupe les requêtes et les sockets concernés ; aucune fusion silencieuse en cas de 409.

## Qualité

- Tests unitaires des règles et cas limites, ExUnit/PostgreSQL pour transactions et autorisations, Playwright pour les parcours réels.
- Tester les modifications pendant une sauvegarde, les conflits, la concurrence des baux, la révocation et les médias falsifiés.
- Confirmer les suppressions dans l'interface. Clavier, libellés, focus visible, réduction des animations et consultation mobile.
- Détruire canvas, timers et connexions à la sortie des routes.
- Exécuter compilation, tests et contrôles adaptés ; ne pas présenter une vérification non exécutée comme réussie.
- Produire de vraies captures de l'application. Réécrire `README.md` à la toute fin, avec démarrage, usage, captures, commandes de test, architecture et limites.
- Aucun sous-agent requis ; avancer de manière autonome dans le périmètre autorisé.
