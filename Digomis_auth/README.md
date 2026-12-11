# Digomis Auth

Service de comptes commun à toutes les applications Digomis du NAS, avec le portail
(connexion, liste des applis, gestion des comptes). Fonctionnement général dans le
[README racine](../README.md).

## API (`/api/v1`)

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/auth/status` | inscription ouverte ? origines de redirection autorisées |
| POST | `/auth/register` | inscription (1er compte = admin, ensuite selon `REGISTRATION`) |
| POST | `/auth/login` | connexion → cookie de session + jeton d'accès |
| POST | `/auth/refresh` | nouveau jeton d'accès à partir du cookie (appelé par chaque appli) |
| POST | `/auth/logout` | ferme la session de cet appareil |
| GET | `/auth/me` | profil (Bearer) |
| PATCH | `/auth/me/password` | changer son mot de passe |
| GET | `/apps` | applis affichées sur le portail |
| GET/POST/PATCH/DELETE | `/users[/:id]` | gestion des comptes (admin) |
| GET | `/.well-known/jwks.json` | clé publique de vérification des jetons |

## Jeton d'accès

JWT RS256, émetteur `digomis-auth`, audience `digomis`, durée `ACCESS_TOKEN_TTL` (15 min).
Claims : `sub` (id utilisateur), `email`, `name`, `role` (`admin` | `member`).

La session longue durée est un jeton opaque dans le cookie HttpOnly `digomis_session`
(chemin `/api/v1/auth`) ; seule son empreinte SHA-256 est stockée (table `Session`, une par
appareil). Elle expire après `SESSION_DAYS` jours sans utilisation.

```bash
npm run dev     # API :4000 + portail :4010
npm run build
```
