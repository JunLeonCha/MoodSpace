# Utiliser MoodSpace — guide illustré

Pour essayer sans compte, sans Docker et sans base de données : **`npm run demo:local`**, puis **http://localhost:4200**. Cette variante emploie `LocalBackend` et conserve les créations dans le navigateur. Ses liens restent locaux et ses invitations ne sont pas disponibles. Voir le [guide de la démo autonome](LOCAL_DEMO.md).

Les captures montrent le jeu de démonstration « Maison Sauvage », avec des comptes factices. Il peut être créé avec `npm run demo` une fois la stack démarrée. Le mot de passe généré se trouve dans `.env.demo` ; il n'est pas versionné.

## 1. Ouvrir votre studio

Ouvrez [http://localhost:8088](http://localhost:8088). Cliquez sur **Créer mon espace**, entrez votre email et un mot de passe d'au moins 12 caractères contenant lettres et chiffres. Si vous avez déjà un compte, utilisez **Entrer dans mon studio**.

![Connexion au studio MoodSpace](screenshots/01-connexion.png)

## 2. Créer un projet

Dans **Mes projets**, cliquez sur **Nouveau projet**, donnez-lui un nom de 2 à 80 caractères et validez. Les projets regroupent plusieurs directions artistiques. La recherche filtre par nom ; le menu `…` permet de renommer ou supprimer un projet, avec confirmation pour la suppression.

![Galerie des projets](screenshots/02-projets.png)

## 3. Créer une direction artistique

Ouvrez un projet, puis cliquez sur **Nouveau board**. Donnez-lui un titre de 2 à 100 caractères. Le menu de chaque board permet aussi de le renommer, de le dupliquer ou de le supprimer. Une duplication conserve la composition et réutilise les images, sans copier les membres ni le lien public.

![Boards du projet Maison Sauvage](screenshots/03-boards.png)

## 4. Composer votre moodboard

La barre de gauche propose la sélection, la main, l'import d'image, le texte, le rectangle, l'ellipse et les couleurs. Commencez sur un board vide avec **Ma première idée**, ou importez une image avec l'icône dédiée.

- **Image** : PNG, JPEG ou WebP, 10 Mio maximum ; vous pouvez aussi déposer les fichiers sur la surface centrale.
- **Texte** : ajoute un bloc dont le contenu se modifie dans l'inspecteur ou par double-clic sur le canvas.
- **Formes et couleurs** : ajoutez une forme, puis appliquez la couleur et l'opacité souhaitées.
- **Bibliothèque** : réutilise les images déjà importées dans le projet ; une réutilisation ne recopie pas le fichier.

Déplacez les objets au pointeur et utilisez leurs poignées pour les transformer. `Maj + clic` sélectionne plusieurs objets. Les objets peuvent dépasser de la présentation ; seule la zone de 1600 × 1000 sera exportée.

![Éditeur Fabric avec images, textes et couleurs](screenshots/04-editeur.png)

### Aligner et espacer pendant le déplacement

1. Saisissez une image, un texte ou une forme et rapprochez-le d'un autre élément. Les traits roses montrent les bords et centres alignés, horizontalement et verticalement. Le bord et le centre de la présentation servent aussi de repères.
2. Les mesures affichent les écarts en **pixels de composition**, indépendamment du zoom. Deux mesures vertes précédées de `=` signalent des espacements égaux : placez un objet entre deux voisins, ou prolongez une rangée/colonne avec le même écart.
3. Le magnétisme corrige doucement la position à proximité du repère. Relâchez pour valider ; maintenez **Alt pendant le glissement** pour placer librement l'objet.

![Trois images alignées avec deux espacements égaux de 180 pixels](screenshots/13-reperes-horizontaux.png)

![Colonne d'images avec deux espacements verticaux égaux de 120 pixels](screenshots/14-reperes-verticaux.png)

Le petit encart sur la surface rappelle les alignements et les distances détectés. Les objets tournés utilisent leur enveloppe visible ; une sélection multiple se déplace comme un ensemble en conservant ses écarts internes. Les objets verrouillés restent des références possibles. Ces aides apparaissent pendant le déplacement, dans les versions locale et serveur ; elles disparaissent au relâchement et ne figurent ni dans le PNG, ni dans les données sauvegardées.

[Voir les repères en vidéo, avec le curseur visible](demo-reperes.webm).

## 5. Régler les détails

Sélectionnez un objet dans le canvas ou dans la liste **Calques**. L'inspecteur permet de modifier les coordonnées X/Y, largeur, hauteur, rotation, opacité et propriétés propres au type sélectionné.

Pour un texte, modifiez le contenu, la police, la taille, la graisse et la couleur. Pour une image, **Conserver les proportions** rétablit son ratio d'origine. **Avancer**, **Reculer**, **Premier plan** et **Arrière-plan** modifient la superposition. Les boutons du bas du panneau dupliquent, verrouillent ou suppriment la sélection.

![Inspecteur et sélection d'un texte](screenshots/05-inspecteur.png)

| Action | Raccourci |
| --- | --- |
| Annuler / rétablir | Ctrl/⌘ + Z / Ctrl/⌘ + Maj + Z |
| Dupliquer | Ctrl/⌘ + D |
| Copier / coller des objets de cette session | Ctrl/⌘ + C / V |
| Supprimer la sélection | Suppr ou Retour arrière, hors champ texte |
| Déplacer la vue | Espace + glisser, ou outil Main |
| Déplacer sans magnétisme | Alt + glisser |
| Zoomer | Molette ou boutons `−` / `+` |
| Revenir à la présentation | Bouton Ajuster, à côté du zoom |

Les commandes essentielles sont aussi accessibles par boutons et champs. L'historique garde 50 annulations locales et se réinitialise lors d'une nouvelle prise d'édition ou d'un rechargement serveur.

## 6. Vérifier la sauvegarde

Après une modification, l'en-tête affiche **Non sauvegardé**, puis **Sauvegarde…**, et enfin **Sauvegardé** après environ 1,5 seconde d'inactivité et la réponse du serveur. Attendez ce dernier état avant de recharger la page.

En cas de coupure réseau, conservez l'onglet ouvert et cliquez sur **Réessayer**. **Copier en JSON** télécharge une copie locale de secours ; ce fichier n'est pas un import automatique dans le MVP. Un conflit `409` suspend les envois : copiez vos modifications, puis choisissez explicitement **Recharger la version serveur** si vous acceptez de remplacer le contenu local.

## 7. Inviter un collaborateur

Cliquez sur **Inviter**, saisissez l'adresse d'une personne déjà inscrite et choisissez son rôle.

- **Observateur** : consultation ; export PNG seulement si vous activez cette permission.
- **Éditeur** : composition lorsqu'il possède le bail exclusif.

Le board apparaît pour cette personne dans **Partagés avec moi**. L'invitation ne lui donne pas accès aux autres boards ni à la galerie du projet. Aucun email transactionnel n'est envoyé.

![Gestion des membres et rôles](screenshots/08-membres.png)

Un seul éditeur peut avoir la main. **Libérer l'édition** laisse un autre éditeur utiliser **Prendre l'édition**. Un bail non renouvelé expire après 45 secondes. Les autres sessions restent en lecture seule et reçoivent les nouvelles révisions après sauvegarde. Les participants connectés apparaissent dans l'en-tête et les visiteurs publics dans le compteur anonyme.

## 8. Partager une présentation publique

Cliquez sur **Partager**, puis **Créer un lien public**. Copiez le lien ou ouvrez la présentation dans un autre navigateur. Les visiteurs n'ont besoin d'aucun compte et ne disposent pas de commandes d'édition ni d'export confidentiel.

![Dialogue de partage en lecture seule](screenshots/06-partage.png)

![Présentation publique du moodboard](screenshots/07-presentation-publique.png)

**Révoquer l'accès public** bloque les prochaines requêtes de composition et d'images et ferme la présence publique. **Régénérer** invalide le lien précédent. Le lien visible dans la capture est un exemple de démonstration, révoqué après la prise des captures.

## 9. Exporter le résultat

Cliquez sur **Exporter PNG**. Le téléchargement produit un fichier au nom du board, en **1600 × 1000 pixels**, indépendamment du zoom ou du déplacement de la vue. Une confirmation indique si le rendu inclut des modifications non sauvegardées. Une image manquante empêche un export incomplet.

![PNG exporté depuis l'application](screenshots/10-export-presentation.png)

## 10. Consulter sur mobile

La galerie et la présentation sont adaptées aux écrans étroits. L'éditeur mobile privilégie la consultation et indique qu'un ordinateur est préférable pour composer. Il ne promet pas la même palette d'outils que la version desktop.

<img src="screenshots/09-galerie-mobile.png" width="390" alt="Galerie de projets sur un écran mobile de 390 pixels">

## Démonstration vidéo

[Voir la démonstration serveur avec curseur et clics visibles](demo.webm) · [Voir la démonstration locale avec curseur et clics visibles](demo-local.webm).

[Voir les alignements et espacements magnétiques en action](demo-reperes.webm).

Pour les commandes de démarrage, de tests et d'exploitation : [README](../README.md) et [Opérations](OPERATIONS.md).
