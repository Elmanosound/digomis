# Accéder à Digomis hors de la maison

Digomis utilise [Tailscale](https://tailscale.com) : un réseau privé chiffré entre vos appareils
et le mini PC. **Aucun port à ouvrir sur la box, rien n'est visible sur Internet.**
L'offre gratuite (usage personnel) va jusqu'à 6 personnes, sans limite d'appareils personnels.

```
 Téléphone en 4G ──┐
                   ├── réseau Tailscale (chiffré) ── mini PC ── Digomis
 PC portable ──────┘
```

## 1. Sur le mini PC (une seule fois)

```bash
cd /opt/digomis
sudo bash scripts/remote-access.sh on
```

Le script installe Tailscale puis affiche un lien : ouvrez-le pour relier le mini PC à votre
compte (Google, Microsoft, Apple, GitHub…). Si Tailscale demande ensuite d'**activer HTTPS**,
ouvrez le second lien et acceptez. À la fin, le script affiche vos adresses :

| Appli | Adresse à distance |
|---|---|
| **Portail** | `https://digomis.<votre-réseau>.ts.net` |
| Videoclub | même adresse, port `8100` |
| Cloud | même adresse, port `8200` |
| Music Station | même adresse, port `8300` |
| Family | même adresse, port `8400` |

Seule l'adresse du portail est à retenir : il mène aux autres applis.

> **À faire tout de suite : empêcher la déconnexion automatique.** Par défaut, Tailscale demande
> de reconnecter chaque machine au bout de quelques mois. Pour ne pas perdre l'accès en voyage :
> [console Tailscale → Machines](https://login.tailscale.com/admin/machines) → `digomis` →
> menu **⋯** → **Disable key expiry**.

Les certificats HTTPS sont inscrits dans un registre public : le **nom** de la machine et celui
de votre réseau y apparaissent (pas son contenu, et l'adresse reste inaccessible aux autres).
Pour changer `digomis`, modifiez `REMOTE_NAME` dans `digomis.conf` avant le premier lancement.

## 2. Sur chaque téléphone ou ordinateur

1. Installez l'appli Tailscale (App Store, Play Store, ou <https://tailscale.com/download>).
2. Connectez-vous :
   - **vos appareils** : avec le même compte que le mini PC ;
   - **un proche** : invitez-le d'abord dans la
     [console → Users](https://login.tailscale.com/admin/users), puis il se connecte avec son
     propre compte.
3. Ouvrez l'adresse du portail et connectez-vous à Digomis.

Une personne invitée peut joindre le mini PC, pas seulement Digomis : n'invitez que des gens de
confiance. Elle a toujours besoin d'un compte Digomis pour entrer dans les applis.

### Une icône par appli sur l'écran d'accueil

Ouvrez le portail ou une appli à son adresse `https://…ts.net`, puis :

- **iPhone, iPad** : dans Safari, bouton *Partager* → **Sur l'écran d'accueil**. Si iOS propose
  « Ouvrir comme app web », laissez l'option activée.
- **Android** : dans Chrome, menu **⋮** → **Ajouter à l'écran d'accueil** → **Installer**.

L'appli s'ouvre alors en plein écran, sans barre d'adresse. Recommencez dans chaque appli voulue
(Videoclub, Music, Cloud, Family) : ouverte depuis l'icône du portail, une appli qui n'a pas la
sienne peut garder une barre de navigateur.

- Sur iPhone, chaque icône a sa propre session : connectez-vous une fois dans chacune.
- Avec l'adresse de la maison (`http://192.168…`), Android ne crée qu'un raccourci vers le navigateur.
- Si une icône ajoutée avant cette version s'ouvre encore dans le navigateur, supprimez-la et
  ajoutez-la de nouveau.

**Appli de bureau sur un portable :** au premier lancement, saisissez
`digomis.<votre-réseau>.ts.net` comme adresse du mini PC. Elle marche aussi à la maison.

## Notifications sur le téléphone

Nouvel épisode d'une série que vous suivez, message de la famille, invitation à un événement :

1. Mettez le **portail** sur l'écran d'accueil (voir plus haut) et ouvrez-le depuis son icône,
   avec Tailscale activé. Sur iPhone, c'est obligatoire : Safari seul ne reçoit rien (iOS 16.4 ou plus).
2. *Mon compte* → **Activer sur cet appareil**, puis acceptez la demande du téléphone.
3. *Envoyer un essai* vérifie que tout marche. Juste en dessous, cochez ce que vous voulez recevoir
   (réglage valable pour tous vos appareils).

Chaque personne le fait sur son propre téléphone, avec son compte. Toucher une notification ouvre
l'appli concernée. Se déconnecter depuis le portail arrête les notifications sur cet appareil.

Les nouveaux épisodes sont signalés à ceux qui ont la série dans *Ma liste* ou l'ont commencée, à la
fin du scan (toutes les 6 heures par défaut, ou un scan lancé à la main). Les vidéos copiées depuis
plus d'un mois ne sont pas des nouveautés.

## Écouter sa musique sans réseau

Music peut garder des albums, des playlists ou vos favoris sur le téléphone (avion, métro, forfait
limité…) :

1. Ouvrez Music par son icône, avec Tailscale activé (l'adresse doit commencer par `https://`).
2. Dans un album, une playlist ou vos favoris, touchez la flèche vers le bas. Laissez Music ouvert
   à l'écran jusqu'à la coche verte : un téléphone en veille met le téléchargement en pause, il
   reprend quand vous rouvrez Music. Préférez le wifi : les fichiers sont copiés tels quels,
   environ 10 Mo par titre en MP3 et 30 Mo en FLAC.
3. Sans réseau, Music s'ouvre directement sur « Téléchargés ». Les écoutes s'ajoutent à
   l'historique au retour de la connexion.

« Téléchargés » (menu **Plus**) montre la place utilisée et permet de faire le ménage. Sur iPhone,
passez bien par l'icône de l'écran d'accueil : Safari efface les données des simples sites après
quelques jours sans visite.

## Bon à savoir

- L'adresse `https://…ts.net` marche à la maison comme dehors, tant que Tailscale est actif sur
  l'appareil. Les adresses habituelles (`http://192.168…:4000`) continuent de marcher à la maison.
- La **localisation** de Family demande HTTPS : elle fonctionne avec cette adresse sur un
  téléphone, pas avec `http://192.168…`.
- À distance, la vitesse dépend du débit **montant** de votre connexion. Un film très lourd lu
  tel quel peut saccader en 4G.
- Les réglages survivent aux redémarrages et à `update-zorin.sh`.

## Envoyer un lien du Cloud à quelqu'un sans Tailscale (facultatif)

Par défaut, un lien de partage ne s'ouvre qu'à la maison ou sur votre réseau Tailscale. Pour qu'il
marche partout :

```bash
sudo bash scripts/remote-access.sh public-on
```

Seules les pages `/s/…` du Cloud deviennent visibles sur Internet (fonction *Funnel* de Tailscale).
Le portail, vos fichiers et les autres applis restent privés. À savoir avant d'accepter :

- **toute personne ayant un lien** peut télécharger son contenu, y compris les liens déjà créés :
  donnez-leur une date d'expiration et supprimez ceux qui ne servent plus ;
- le débit est limité par Tailscale : pratique pour des photos, lent pour un film ;
- recopiez les liens depuis **Cloud → Partages** : leur adresse a changé.

Pour refermer : `sudo bash scripts/remote-access.sh public-off`.

## Commandes

```bash
sudo bash scripts/remote-access.sh status   # adresses, état, ce qui est public
sudo bash scripts/remote-access.sh off      # couper l'accès à distance (la maison continue)
```

## Dépannage

| Symptôme | Piste |
|---|---|
| « … est injoignable » à l'ouverture d'une icône | Même piste que ci-dessous : Tailscale est coupé, ou le mini PC est éteint |
| L'adresse ne s'ouvre pas sur le téléphone | Tailscale est-il activé (interrupteur) et connecté au même réseau ? |
| Erreur de certificat juste après `on` | Attendez quelques minutes, puis `status` |
| « Pas de nom de machine » | Activez **MagicDNS** dans la [console → DNS](https://login.tailscale.com/admin/dns) |
| Plus d'accès après quelques mois | Connexion expirée : `sudo tailscale up` sur le mini PC, puis *Disable key expiry* |
| Un port HTTPS « sert déjà à autre chose » | `tailscale serve status` montre quoi ; Digomis n'écrase jamais un réglage existant |
