# Digomis Videoclub

Médiathèque films et séries du NAS : scan des dossiers, fiches et affiches TMDB,
lecture dans le navigateur avec reprise, sous-titres, « épisode suivant ».
Les comptes viennent de [Digomis Auth](../Digomis_auth) (voir le [README général](../README.md)).

## Fonctionnalités (v0.1)

- **Bibliothèques** (admin) : dossiers du NAS de type *Films* ou *Séries*, choisis avec un
  explorateur de dossiers ; rescan manuel ou automatique (`SCAN_INTERVAL_HOURS`).
  Les fichiers du NAS ne sont **jamais modifiés ni supprimés**.
- **Identification TMDB** automatique (titre, résumé, affiche, genres, note, épisodes),
  avec correction manuelle depuis la fiche (« Corriger la fiche »). Affiches mises en cache
  sur le NAS (`DATA_DIR/images`).
- **Lecture directe** (requêtes HTTP Range) via des liens signés valables 8 h, limités à un média.
- **Reprise de lecture** par utilisateur, « Reprendre la lecture » sur l'accueil,
  marquer vu / non vu, prochain épisode d'une série.
- **Sous-titres** externes `.srt` / `.vtt` posés à côté de la vidéo
  (`Film.fr.srt`, `Film.en.forced.srt`), convertis en WebVTT, encodage Windows-1252 géré.
- Recherche, filtres par genre, tris (ajout, titre, année, note).

## Nommer ses fichiers

```
Films/
  Le Prénom (2012).mkv
  Intouchables (2011)/Intouchables.1080p.mkv     ← le nom du dossier est utilisé
  The.Matrix.1999.1080p.BluRay.x264.mp4          ← les tags de release sont ignorés
  The.Matrix.1999.1080p.BluRay.x264.fr.srt       ← sous-titre français
Séries/
  Dark/Saison 1/Dark.S01E01.mkv                   ← un dossier par série
  Dark/Saison 2/E01.mkv                           ← saison lue dans le dossier
  Friends/Friends - 3x05.avi                      ← 1x02 accepté aussi
```

Les « samples » de moins de 300 Mo sont ignorés. Les fichiers de série sans numéro
d'épisode lisible sont signalés en avertissement à la fin du scan.

## Formats lus

La v0.1 ne transcode pas : le navigateur lit le fichier tel quel.

| Fichier | Résultat |
|---|---|
| MP4 / M4V (H.264 + AAC) | ✅ partout |
| WebM (VP9/AV1 + Opus) | ✅ partout |
| MKV (H.264 + AAC) | ✅ Chrome / Edge, ❌ Safari |
| MKV avec son AC3/DTS ou vidéo HEVC | ❌ message explicatif → transcodage prévu |
| AVI, WMV, MPEG-TS | ❌ en général |

## Configuration

Voir [`.env.example`](.env.example). Points importants :

- L'auth est trouvée automatiquement sur la même machine (port `AUTH_PORT`, 4000).
  `AUTH_URL` / `AUTH_LOGIN_URL` / `PORTAL_URL` ne servent qu'à forcer une adresse (dev).
- `AUTH_INTERNAL_URL` : adresse de l'auth **vue par ce serveur** (Docker : `http://auth:4000`).
- `TMDB_API_KEY` : clé gratuite sur themoviedb.org. Sans clé, les titres viennent des noms de fichiers.
- `MEDIA_ROOTS` : limite les dossiers que l'admin peut indexer ou parcourir (Docker : `/media`).

## Structure

```
server/src/
  routes/catalog.routes.ts   accueil, films, séries, genres
  routes/playback.routes.ts  liens signés, flux vidéo, sous-titres, progression
  routes/admin.routes.ts     bibliothèques, scans, explorateur, identification TMDB
  services/scanner.ts        parcours des dossiers, création/suppression des entrées
  services/metadata.ts       application des fiches TMDB
  utils/parse.ts             titre/année/SxxEyy depuis les noms (+ parse.test.ts)
  middleware/auth.ts         vérification des jetons Digomis (JWKS)
client/src/pages/            Accueil, Films/Séries, fiches, lecteur, recherche, bibliothèques
shared/src/index.ts          types de l'API partagés client/serveur
```

```bash
npm run dev     # API :4100 + client :4110
npm test        # tests du parseur de noms de fichiers
npm run build   # build de production (le serveur sert ensuite le client)
```
