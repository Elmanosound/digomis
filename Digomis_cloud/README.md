# Digomis Cloud

Fichiers personnels et partagés du mini PC, accessibles depuis tous les appareils
de la maison. Port **4200**. Les comptes viennent de [Digomis Auth](../Digomis_auth)
(voir le [README général](../README.md)).

## Fonctionnalités (v0.1)

- **Deux espaces** : « Mes fichiers », privé à chaque compte (même un admin ne voit pas
  ceux des autres), et « Partagé », commun à toute la famille.
- **De vrais fichiers sur le disque**, dans une arborescence normale :
  ```
  STORAGE_DIR/users/<id-du-compte>/…   espaces privés
  STORAGE_DIR/shared/…                 espace partagé
  STORAGE_DIR/.trash/…                 corbeille
  ```
  Ils restent lisibles, copiables et sauvegardables sans passer par l'appli.
- **Envoi** de fichiers et de dossiers entiers (glisser-déposer ou bouton), 3 en parallèle,
  avec progression ; un fichier par requête, écrit dans un fichier temporaire puis renommé
  (jamais de fichier à moitié écrit) ; pas de limite de durée pour les gros fichiers.
- Nouveau dossier, renommer, **déplacer / copier** (y compris d'un espace à l'autre),
  sélection multiple (Ctrl / Maj), menu clic droit, vue grille ou liste.
- **Téléchargement** d'un fichier, ou d'une sélection / d'un dossier en `.zip` à la volée.
- **Aperçu** : images (miniatures WebP mises en cache), vidéos, sons, PDF, textes ;
  flèches ← → pour passer d'un fichier à l'autre.
- **Corbeille** par utilisateur : restauration (renommée si la place est prise), vidage,
  suppression automatique après `TRASH_DAYS` jours.
- **Recherche** par nom dans les deux espaces, sans tenir compte des accents.
- **Liens de partage publics** (fichier ou dossier) avec expiration (1, 7, 30 jours ou jamais),
  compteur de téléchargements, révocation ; page publique sans compte Digomis.

## Sécurité

- Chaque chemin envoyé par le navigateur est vérifié (`server/src/utils/paths.ts`) :
  pas de `..`, pas de caractères interdits, résolution forcée à l'intérieur de l'espace ;
  les liens symboliques sont ignorés.
- Contenus servis avec `Content-Security-Policy: sandbox` et `nosniff` : un fichier HTML ou
  SVG envoyé ne peut pas s'exécuter dans l'appli.
- Liens publics : jeton aléatoire de 144 bits, limite de requêtes par minute.

## Configuration

Voir [`.env.example`](.env.example). Sur le mini PC, `server/.env` est généré par
`scripts/install-zorin.sh` à partir de `digomis.conf` (`CLOUD_STORAGE_DIR`, `CLOUD_MAX_UPLOAD_MB`,
`CLOUD_TRASH_DAYS`).

> **Sauvegarde** : la sauvegarde quotidienne Digomis copie la base (corbeille, liens) et les
> fichiers (corbeille comprise) dans `FILES_BACKUP_DIR`, à mettre sur un autre disque. Voir
> [le guide d'installation](../docs/install-zorin.md#sauvegardes).

## Structure

```
server/src/
  utils/paths.ts           chemins virtuels ↔ disque, validation des noms (+ paths.test.ts)
  services/storage.ts      lister, envoyer, renommer, déplacer, corbeille, recherche, espace
  services/media.ts        miniatures (sharp) et zip à la volée (archiver)
  routes/files.routes.ts   API des fichiers (connecté)
  routes/raw.routes.ts     contenu, miniatures, zip (jeton dans l'URL)
  routes/trash.routes.ts   corbeille
  routes/shares.routes.ts  liens de partage + accès public
client/src/
  lib/upload.tsx           file d'envoi avec progression, dossiers glissés
  pages/FilesPage.tsx      explorateur
  pages/PublicSharePage.tsx page d'un lien public
```

```bash
npm run dev     # API :4200 + client :4210
npm test
npm run build
```
