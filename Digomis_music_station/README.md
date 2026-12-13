# Digomis Music Station

Bibliothèque musicale du mini PC : scan des dossiers, artistes / albums / titres lus
dans les tags des fichiers, pochettes, lecteur permanent avec file d'attente,
favoris, playlists et historique par utilisateur. Port **4300**.
Les comptes viennent de [Digomis Auth](../Digomis_auth) (voir le [README général](../README.md)).

## Fonctionnalités (v0.1)

- **Bibliothèques** (admin) : dossiers du mini PC, rescan manuel ou automatique
  (`SCAN_INTERVAL_HOURS`). Les fichiers inchangés ne sont pas relus ; les fichiers
  du disque ne sont jamais modifiés.
- **Métadonnées depuis les tags** (ID3, FLAC/Vorbis, MP4, RIFF…), sans service
  externe : titre, artiste, artiste de l'album, album, n° de piste et de disque,
  année, genre, durée. Repli sur les dossiers (« Artiste/Album/07 - Titre.flac »)
  quand les tags manquent ; compilations rangées sous « Artistes variés » ;
  tags UTF-8 mal encodés réparés automatiquement.
- **Pochettes** : image intégrée au fichier, sinon `cover.jpg`, `folder.jpg`,
  `front.jpg`… (ou l'unique image) du dossier de l'album. Mises en cache dans `DATA_DIR/covers`.
- **Lecteur permanent** : lecture, pause, précédent / suivant, position, volume,
  aléatoire, répétition (file / titre), file d'attente (« lire ensuite », « ajouter à la file »).
  Intégré aux **touches multimédia** et aux contrôles du système (Media Session) ;
  `Espace` = lecture / pause. La file est conservée d'une visite à l'autre.
- **Corriger** (admin) : menu « … » d'un titre, bouton « Modifier » d'un album (pochette comprise)
  ou d'un artiste. Donner à un album ou à un artiste le nom d'un autre les réunit. Les fichiers
  gardent leurs tags : les corrections sont dans la base, et les scans traduisent les anciens
  noms, même pour les fichiers ajoutés plus tard. « Reprendre les infos du fichier » annule les
  corrections d'un titre.
- **Retirer du catalogue** (admin) : un titre, un album, ou plusieurs avec « Choisir » (Albums, Tous
  les titres). Les fichiers restent sur le disque et les scans les ignorent ; on les remet depuis
  Bibliothèques → « retirés ».
- **Écoute hors connexion** : la flèche vers le bas d'un album, d'une playlist ou des favoris (ou
  « Télécharger » dans le menu d'un titre) garde les fichiers d'origine sur l'appareil. Sans réseau,
  l'appli s'ouvre sur « Téléchargés ». Demande l'adresse en HTTPS (ou `localhost`).
- **Pour chaque utilisateur** : favoris, historique « récemment écoutés » (titre compté
  après 30 s ou la moitié), playlists privées (création, ajout, réorganisation, renommage).
- Accueil (écoutés récemment, ajouts récents, à redécouvrir), albums, artistes
  (titres populaires de la maison + discographie), tous les titres, recherche.

## Formats lus

Lecture directe par le navigateur (ou l'appli de bureau Digomis) :
MP3, AAC/M4A, FLAC, OGG Vorbis, Opus, WAV ✅ — ALAC, WMA, AIFF : selon le navigateur
(indexés, mais souvent non lus).

## Configuration

Voir [`.env.example`](.env.example). Sur le mini PC, `server/.env` est généré par
`scripts/install-zorin.sh` à partir de `digomis.conf`.

## Structure

```
server/src/
  services/scanner.ts      parcours des dossiers, lecture des tags, artistes/albums/titres
  services/covers.ts       pochettes intégrées, du dossier ou envoyées
  services/corrections.ts  anciens noms → noms corrigés, appliqués par les scans
  services/edit.ts         corriger, réunir, retirer du catalogue
  routes/catalog.routes.ts accueil, albums, artistes, titres, recherche
  routes/me.routes.ts      favoris, historique, playlists
  routes/playback.routes.ts jeton d'écoute, flux audio (Range), pochettes
  routes/admin.routes.ts   bibliothèques, scans, explorateur
  routes/edit.routes.ts    corrections, retraits et remises (admin)
  utils/text.ts            normalisation des tags (+ text.test.ts)
client/src/lib/player.tsx  lecteur global (file, aléatoire, répétition, Media Session)
client/src/lib/offline.ts  titres téléchargés ; l'appli elle-même est gardée par public/sw.js
                           (généré par scripts/make-pwa.mjs)
client/src/pages/          accueil, albums, artistes, titres, recherche, favoris, playlists…
```

```bash
npm run dev     # API :4300 + client :4310
npm test
npm run build
```
