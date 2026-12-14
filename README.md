# Digomis — applications du mini PC familial

Suite d'applications auto-hébergées sur un **mini PC Zorin OS**, avec **un seul compte
pour toutes les applis** et une application de bureau « Digomis ».

| Dossier | Rôle | Port | État |
|---|---|---|---|
| [`Digomis_auth`](Digomis_auth) | Comptes communs, connexion, portail des applis | 4000 | ✅ v0.1 |
| [`Digomis_videoclub`](Digomis_videoclub) | Films et séries du NAS (style Plex/Jellyfin) | 4100 | ✅ v0.2 |
| [`Digomis_desktop`](Digomis_desktop) | Application de bureau Electron (portail + applis) | — | ✅ v0.1 |
| [`Digomis_music_station`](Digomis_music_station) | Bibliothèque musicale, lecteur, playlists | 4300 | ✅ v0.1 |
| [`Digomis_cloud`](Digomis_cloud) | Fichiers personnels et partagés, liens publics | 4200 | ✅ v0.1 |
| [`Digomis_family`](Digomis_family) | Agenda, listes, messagerie, budget et repas de la famille | 4400 | ✅ v0.1 |

Stack reprise de [familyapp](https://github.com/Elmanosound/familyapp) : monorepo npm par appli
(`server` Express 5 + Prisma 7 + PostgreSQL, `client` React 19 + Vite + Tailwind 4), Node 24.

## Comment marche le compte commun

```
 Navigateur ──(1) ouvre le Videoclub──────────────────────▶ Videoclub :4100
     │  pas de session → redirection vers  :4000/login?redirect=…
     ├──(2) se connecte ─────────────▶ Digomis Auth :4000
     │      ◀── cookie HttpOnly « digomis_session » (même hôte = toutes les applis)
     ├──(3) POST :4000/api/v1/auth/refresh (avec le cookie) ──▶ jeton d'accès 15 min (JWT RS256)
     └──(4) appels API Videoclub avec  Authorization: Bearer <jeton>
                                        Videoclub vérifie la signature avec la clé
                                        publique de l'auth (/.well-known/jwks.json)
```

- **Aucun secret partagé** : seule l'auth possède la clé privée (créée au 1er démarrage
  dans `data/keys`) ; les applis vérifient avec la clé publique.
- Trois types de compte : **administrateur**, **membre** et **enfant** (dans le Videoclub, un enfant ne
  voit que les films et séries autorisés ; ailleurs, il a les droits d'un membre).
- Le **premier compte créé devient administrateur**. Ensuite, les comptes se créent
  depuis le portail (menu *Comptes*), sauf si `REGISTRATION=open`.
- Le rôle `admin` du jeton donne accès à l'administration de chaque appli
  (ex. bibliothèques du Videoclub).
- **Adresses automatiques** : chaque appli cherche l'auth sur la même machine que celle
  utilisée par le navigateur (port 4000). On peut donc passer par `localhost` (appli de
  bureau), par l'IP du mini PC ou par son nom réseau, sans rien configurer.
- **Ajouter une future appli** : la servir sur son port (ex. 4500), l'activer
  dans `APPS_ENABLED` de l'auth, et vérifier les jetons comme dans `Digomis_videoclub/server/src/middleware/auth.ts` (une quinzaine de lignes avec `jose`).

## Développement (Windows / Linux)

Prérequis : Node 24, un PostgreSQL accessible.

```bash
# Une fois par appli
cd Digomis_auth      && npm install && cp .env.example server/.env
cd Digomis_videoclub && npm install && cp .env.example server/.env
# Éditer DATABASE_URL dans chaque server/.env, puis :
cd Digomis_auth/server      && npx prisma migrate deploy
cd Digomis_videoclub/server && npx prisma migrate deploy

# Lancer (un terminal par appli)
cd Digomis_auth      && npm run dev   # API :4000 + portail :4010
cd Digomis_videoclub && npm run dev   # API :4100 + client :4110
```

Ouvrir http://localhost:4110 → redirection vers la connexion → créer le compte admin
→ retour au Videoclub → menu de profil → **Bibliothèques**.

Les quatre serveurs de dev sont aussi déclarés dans `.claude/launch.json`.

## Installation sur le mini PC Zorin OS (recommandé)

```bash
sudo git clone <dépôt> /opt/digomis && cd /opt/digomis
sudo bash scripts/install-zorin.sh   # crée digomis.conf (clé TMDB, dossiers…)
sudo bash scripts/install-zorin.sh   # installe tout
```

Services systemd `digomis-auth` (4000), `digomis-videoclub` (4100), `digomis-cloud` (4200), `digomis-music` (4300) et `digomis-family` (4400) démarrés avec le PC,
PostgreSQL, sauvegarde quotidienne, et appli « Digomis » dans le lanceur.
Guide pas à pas : **[docs/install-zorin.md](docs/install-zorin.md)**.

| Script | Rôle |
|---|---|
| `scripts/install-zorin.sh` | Installation complète (relançable sans risque) |
| `scripts/update-zorin.sh` | git pull, sauvegarde, rebuild, migrations, redémarrage |
| `scripts/backup.sh` | Sauvegarde des bases, des clés, de la configuration, des fichiers du Cloud et des justificatifs de Family |
| `scripts/remote-access.sh` | Accès hors de la maison par Tailscale ([guide](docs/acces-distance.md)) |
| `scripts/uninstall-zorin.sh` | Retire services et appli de bureau (`--purge` : efface aussi données et fichiers) |

## Alternative : Docker

`docker-compose.yml` lance PostgreSQL, l'auth, le Videoclub, Music Station, le Cloud et Family en conteneurs
(`cp .env.example .env` puis `docker compose up -d --build`). L'appli de bureau
fonctionne de la même façon (elle vise le port 4000).
