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
  services/covers.ts       pochettes intégrées ou du dossier
  routes/catalog.routes.ts accueil, albums, artistes, titres, recherche
  routes/me.routes.ts      favoris, historique, playlists
  routes/playback.routes.ts jeton d'écoute, flux audio (Range), pochettes
  routes/admin.routes.ts   bibliothèques, scans, explorateur
  utils/text.ts            normalisation des tags (+ text.test.ts)
client/src/lib/player.tsx  lecteur global (file, aléatoire, répétition, Media Session)
client/src/pages/          accueil, albums, artistes, titres, recherche, favoris, playlists…
```

```bash
npm run dev     # API :4300 + client :4310
npm test
npm run build
```
