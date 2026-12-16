# Digomis Family

Organisation de la famille : agenda, listes, inventaire, messagerie, localisation,
budget, repas et recettes. Copie de [familyapp](https://github.com/Elmanosound/familyapp)
(commit `115155c`) branchée sur le compte commun [Digomis Auth](../Digomis_auth). Les deux
versions évoluent séparément.

## Ce qui change par rapport à familyapp

- **Plus de comptes ici** : pas d'inscription, de connexion, ni de mot de passe. Sans session,
  l'appli envoie vers la page de connexion Digomis, qui ramène à la page demandée.
- **Profil créé à la première visite** (`services/profile.service.ts`), avec le même identifiant
  que le compte Digomis. Nom et email sont recopiés du jeton à chaque changement ; seul le
  téléphone se modifie ici. Deux comptes ne sont jamais rapprochés par leur email.
- **Invitations** : le lien `/invite/…` passe par la connexion Digomis. L'invité doit avoir un
  compte, créé par l'administrateur dans le portail. Avec une boîte e-mail configurée (`MAIL_*`,
  Gmail par défaut), l'invitation part aussi par e-mail, depuis cette adresse ; sinon on copie le
  lien. Le lien de l'e-mail reprend l'adresse utilisée par l'invitant (maison ou Tailscale).
- **Temps réel** : le serveur vérifie que l'auteur d'un événement (message, position, liste)
  est membre du groupe visé.
- **Pas de photos ici** : elles vont dans [Digomis Cloud](../Digomis_cloud). Celles envoyées avant
  le retrait de la page restent dans `server/uploads` et en base, mais ne s'affichent plus.
- Retirés : appli Electron (remplacée par [Digomis Desktop](../Digomis_desktop)), emails de
  réinitialisation, scripts NAS (remplacés par `scripts/` à la racine).

Le rôle *admin* d'un groupe familial est indépendant du rôle *admin* de Digomis.

## À savoir

- Supprimer un compte dans le portail bloque la connexion, mais garde ici son profil et ce qu'il
  a créé. Un compte recréé ensuite, même avec la même adresse, repart d'un profil neuf.
- Les justificatifs du budget sont dans `server/uploads`, copiés chaque nuit par la sauvegarde.
- La localisation du navigateur demande HTTPS ou `localhost` : elle ne marche pas par
  `http://<ip>:4400`, mais marche par l'[accès à distance](../docs/acces-distance.md) (HTTPS).

## Développement

```bash
npm install
npm run dev     # API :4400 + client :4410
npm test
npm run build   # le serveur sert ensuite le client
```

Configuration : voir [`.env.example`](.env.example).
