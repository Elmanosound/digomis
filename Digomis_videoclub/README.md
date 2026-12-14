# Digomis Videoclub

Médiathèque films et séries du NAS : scan des dossiers, fiches et affiches TMDB,
lecture dans le navigateur avec reprise, sous-titres, « épisode suivant ».
Les comptes viennent de [Digomis Auth](../Digomis_auth) (voir le [README général](../README.md)).

## Fonctionnalités (v0.2)

- **Bibliothèques** (admin) : dossiers du NAS de type *Films* ou *Séries*, choisis avec un
  explorateur de dossiers ; rescan manuel ou automatique (`SCAN_INTERVAL_HOURS`).
  Les fichiers du NAS ne sont **jamais modifiés ni supprimés**.
- **Identification TMDB** automatique (titre, résumé, affiche, genres, note, épisodes),
  avec correction manuelle depuis la fiche (« Corriger la fiche »). Affiches mises en cache
  sur le NAS (`DATA_DIR/images`).
- **Lecture directe** (requêtes HTTP Range) via des liens signés valables 8 h, limités à un média.
- **Conversion à la volée** (ffmpeg) des fichiers que le navigateur ne lit pas, avec avance rapide,
  choix de la **langue audio** (VF / VO) et **sous-titres intégrés** au MKV (texte affiché,
  image incrustée).
- **Reprise de lecture** par utilisateur, « Reprendre la lecture » sur l'accueil,
  marquer vu / non vu, prochain épisode d'une série.
- **Sous-titres** intégrés au fichier, ou externes `.srt` / `.vtt` posés à côté de la vidéo
  (`Film.fr.srt`, `Film.en.forced.srt`), convertis en WebVTT, encodage Windows-1252 géré.
- Recherche, filtres par genre, tris (ajout, titre, année, note).
- **Ma liste** : films et séries à voir, propre à chaque utilisateur (bouton *Ma liste* des fiches,
  rangée sur l'accueil). Un film vu en sort tout seul.
- **Comptes enfants** : voir ci-dessous.
- **Classement à la main** (admin) : voir ci-dessous.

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

## Classer à la main (admin)

Rien n'est déplacé ni renommé sur le disque : le classement tient dans la base du Videoclub,
et les scans le respectent tant que le fichier garde son nom et son emplacement.

- **Films → série** : page *Films* → *Organiser* → choisir les fichiers → *En série*. Saison et
  épisode sont proposés d'après les noms, et modifiables. Depuis une fiche : *Ranger dans une série*.
- **Épisodes → films, renumérotation, autre série** : fiche de la série → *Organiser les épisodes*.
- **Collections** (films d'un même univers) : *Films* → *Organiser* → *Collection*. L'ordre des
  films se règle sur la page de la collection ; un film peut être dans plusieurs collections.
- **Vidéos à classer** : dans une bibliothèque de séries, les fichiers sans numéro d'épisode
  lisible sont listés depuis la page *Bibliothèques*.
- Un épisode numéroté (`S01E04`) ajouté plus tard dans le dossier d'une série faite à la main la
  rejoint tout seul.
- **Retirer** des films, séries, épisodes ou vidéos à classer : bouton *Retirer* de la sélection
  ou de la fiche. Les fichiers restent sur le disque et les scans les ignorent ; on les remet
  depuis *Bibliothèques* → *retirés*. Un nouveau fichier (nouvel épisode, fichier renommé ou
  déplacé) est ajouté normalement.

- **Exclure un dossier** : *Bibliothèques* → *Exclure*. Les scans ne le parcourent plus et ses
  vidéos quittent le Videoclub (avec leurs positions de lecture) ; *Remettre* relance un scan.
- **Doublons** : *Bibliothèques* → *Doublons* liste les fichiers de même taille à l'octet près, et les
  films ou épisodes présents en plusieurs versions (même fiche TMDB, sinon même titre et même
  année). On choisit les copies à retirer, ou *Ce ne sont pas des doublons* pour masquer un groupe.
  Les morceaux d'un même film (`CD1`, `CD2`, `Partie 2`…) ne sont pas signalés.

## Comptes enfants

Dans le portail → *Comptes*, choisissez le type **Enfant**. Ce compte ne voit que les films et séries
autorisés par un administrateur, et rien tant que rien n'est autorisé :

- *Films* ou *Séries* → *Organiser* → choisir → *Enfants* → *Autoriser*. Le filtre *Enfants* montre ce
  qui est autorisé ou non ; avec un genre (*Animation*, *Familial*…) et *Tout*, c'est rapide.
- Depuis une fiche : *Enfants : non autorisé*.
- Une série autorisée l'est pour tous ses épisodes, y compris ceux ajoutés plus tard.

La règle est appliquée par le serveur (accueil, recherche, collections, fiches, lecture), pas
seulement par l'affichage : toute requête de films ou de séries passe par `visibleTo` / `viaMovie` /
`viaSeries` (`middleware/auth.ts`). Les autres applis Digomis traitent un compte enfant comme un membre.

## Formats lus

Le navigateur indique au serveur ce qu'il sait lire ; le serveur analyse le fichier
(`ffprobe`) et choisit le mode le moins coûteux :

| Mode | Quand | Coût pour le mini PC |
|---|---|---|
| **Direct** | MP4/WebM, ou MKV lu par le navigateur, en H.264/VP9/AV1 + AAC/MP3/Opus | aucun |
| **Conversion légère** (remux) | image lisible mais son DTS/AC3/TrueHD, format MKV/AVI non lu, autre piste audio choisie | très faible : l'image est recopiée, seul le son passe en AAC stéréo |
| **Conversion complète** | HEVC (si le navigateur ne le lit pas), H.264 10 bits, MPEG-4/DivX, VC-1, MPEG-2, sous-titre image incrusté | l'image est recalculée en H.264 (1080p max), par la puce graphique (VAAPI) si possible |

Si une lecture directe échoue quand même, le lecteur bascule tout seul en conversion.
Le flux converti ne se rembobine pas : un saut relance ffmpeg au point voulu (sur une
image clé en remux, d'où l'adresse `/seek`), et le lecteur affiche le temps réel du film.
Sans ffmpeg installé, seule la lecture directe fonctionne (message explicatif sinon).

## Configuration

Voir [`.env.example`](.env.example). Points importants :

- L'auth est trouvée automatiquement sur la même machine (port `AUTH_PORT`, 4000).
  `AUTH_URL` / `AUTH_LOGIN_URL` / `PORTAL_URL` ne servent qu'à forcer une adresse (dev).
- `AUTH_INTERNAL_URL` : adresse de l'auth **vue par ce serveur** (Docker : `http://auth:4000`).
- `TMDB_API_KEY` : clé gratuite sur themoviedb.org. Sans clé, les titres viennent des noms de fichiers.
- `MEDIA_ROOTS` : limite les dossiers que l'admin peut indexer ou parcourir (Docker : `/media`).
- `TRANSCODE_HWACCEL` (`auto`), `TRANSCODE_MAX_HEIGHT` (1080), `TRANSCODE_MAX_JOBS` (3) : conversion.
  Au démarrage, le journal indique si la conversion passe par la puce graphique ou le processeur.

## Structure

```
server/src/
  routes/catalog.routes.ts   accueil, films, séries, genres
  routes/playback.routes.ts  liens signés, flux direct ou converti, sous-titres, progression
  services/playback-plan.ts  choix direct / remux / conversion, commande ffmpeg (+ tests)
  services/ffmpeg.ts         détection, ffprobe, processus ffmpeg, sous-titres intégrés
  routes/admin.routes.ts     bibliothèques, scans, explorateur, identification TMDB
  services/scanner.ts        parcours des dossiers, création/suppression des entrées
  services/metadata.ts       application des fiches TMDB
  services/exclusions.ts     dossiers exclus des scans
  services/duplicates.ts     repérage des doublons (+ tests)
  utils/parse.ts             titre/année/SxxEyy depuis les noms (+ parse.test.ts)
  middleware/auth.ts         vérification des jetons Digomis (JWKS)
client/src/pages/            Accueil, Films/Séries, fiches, lecteur, recherche, bibliothèques
shared/src/index.ts          types de l'API partagés client/serveur
```

```bash
npm run dev     # API :4100 + client :4110
npm test        # tests du parseur de noms et du choix de lecture
npm run build   # build de production (le serveur sert ensuite le client)
```
