# Digomis — applications du NAS

Suite d'applications auto-hébergées pour le NAS familial, avec **un seul compte
pour toutes les applis**.

| Dossier | Rôle | Port | État |
|---|---|---|---|
| [`Digomis_auth`](Digomis_auth) | Comptes communs, connexion, portail des applis | 4000 | ✅ v0.1 |
| [`Digomis_videoclub`](Digomis_videoclub) | Films et séries du NAS (style Plex/Jellyfin) | 4100 | ✅ v0.1 |
| `Digomis_music_station` | Bibliothèque musicale | 4300 | à venir |
| `Digomis_cloud` | Fichiers personnels | 4200 | à venir |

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
- Le **premier compte créé devient administrateur**. Ensuite, les comptes se créent
  depuis le portail (menu *Comptes*), sauf si `REGISTRATION=open`.
- Le rôle `admin` du jeton donne accès à l'administration de chaque appli
  (ex. bibliothèques du Videoclub).
- **Ajouter une future appli** : l'inscrire dans `ALLOWED_ORIGINS` de l'auth, et vérifier les
  jetons comme dans `Digomis_videoclub/server/src/middleware/auth.ts` (une quinzaine de lignes avec `jose`).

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

## Déploiement sur le NAS (Docker)

```bash
cp .env.example .env    # NAS_HOST, POSTGRES_PASSWORD, MEDIA_DIR, TMDB_API_KEY
docker compose up -d --build
```

- Portail / connexion : `http://<NAS_HOST>:4000`, Videoclub : `http://<NAS_HOST>:4100`
- Le dossier `MEDIA_DIR` est monté **en lecture seule** sous `/media` : dans le Videoclub,
  créez vos bibliothèques sous `/media/...`.
- Les migrations de base s'appliquent automatiquement au démarrage des conteneurs.
- **À sauvegarder** : le volume `postgres_data` et le volume `auth_keys`
  (perdre les clés déconnecte tout le monde, sans perte de données).
- Utilisez toujours la **même adresse** (`NAS_HOST`) sur tous les appareils : le cookie de
  session est lié au nom d'hôte.
