# Digomis Desktop

Application de bureau (Electron) pour les applis Digomis du mini PC : une fenêtre
dédiée au portail et aux applis (Videoclub, Music Station, Cloud, Family), avec une icône dans la barre système.

Elle ne contient **aucun serveur** : les services Digomis (`digomis-auth`,
`digomis-videoclub`, `digomis-music`, `digomis-cloud`, `digomis-family`) tournent en permanence sur le mini PC (systemd), et cette
appli n'est qu'une fenêtre vers eux. Les autres appareils de la maison peuvent
toujours passer par un navigateur.

## Fonctionnement

- Au démarrage : écran de chargement, attente que le serveur réponde, puis ouverture
  du portail (`http://localhost:4000` par défaut).
- Les liens vers les applis Digomis (même machine, autre port) restent dans la fenêtre ;
  les liens externes s'ouvrent dans le navigateur.
- Serveur injoignable : l'écran propose de saisir l'adresse du mini PC (ex. `192.168.1.50`),
  enregistrée dans `~/.config/Digomis/config.json`. La même AppImage fonctionne donc
  sur n'importe quel PC Linux de la maison.
- Sur un portable qui sort de la maison : saisir l'adresse Tailscale (`digomis.xxxx.ts.net`),
  voir [docs/acces-distance.md](../docs/acces-distance.md).
- Fermer la fenêtre la cache dans la barre système ; *Quitter* depuis l'icône.
- `--hidden` : démarre directement réduit (utilisé pour le lancement avec la session).
- Le lecteur intégré lit le H.264/AAC et le MKV (codecs de Chromium inclus).

Raccourcis : `Ctrl+Home` portail, `Ctrl+1` Videoclub, `Ctrl+2` Music Station, `Ctrl+3` Cloud, `Ctrl+4` Family, `Alt+←` précédent, `F11` plein écran,
`Ctrl+R` recharger, `Ctrl+Q` quitter.

## Développement

```bash
npm install
npm start                                   # compile et lance (vise localhost:4000)
DIGOMIS_URL=http://localhost:4010 npm start  # viser le portail Vite en dev
npm run dist:linux                          # AppImage dans release/ (à lancer sous Linux)
```

Sur le mini PC, `scripts/install-zorin.sh` construit l'AppImage, l'installe dans
`/opt/digomis-desktop/` et ajoute « Digomis » au lanceur.
