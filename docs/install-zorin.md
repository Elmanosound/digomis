# Installer Digomis sur un mini PC Zorin OS

Ce guide transforme un mini PC sous **Zorin OS 17 ou 18** en serveur Digomis :
les applications tournent en permanence (même sans session ouverte), toute la
maison y accède depuis un téléphone, une tablette ou un navigateur, et
l'application de bureau **Digomis** est ajoutée au lanceur du mini PC.

Comptez **20 à 30 minutes**, surtout de l'attente pendant les builds.

## Ce que l'installation met en place

| Élément | Détail |
|---|---|
| `digomis-auth` | Service systemd, port **4000** : comptes, connexion, portail |
| `digomis-videoclub` | Service systemd, port **4100** : films et séries |
| `digomis-music` | Service systemd, port **4300** : musique |
| `digomis-cloud` | Service systemd, port **4200** : fichiers personnels et partagés |
| `digomis-family` | Service systemd, port **4400** : agenda, listes, messagerie, budget, repas |
| PostgreSQL | Paquet Zorin/Ubuntu, utilisateur `digomis`, une base par appli |
| Sauvegarde | Timer systemd quotidien à 03:00 (bases, clés, configuration, fichiers du Cloud, justificatifs de Family) |
| Application « Digomis » | AppImage + entrée dans le lanceur Zorin, icône dans la barre système |

## 1. Prérequis

- Zorin OS 17 (base Ubuntu 22.04) ou 18 (base Ubuntu 24.04), un compte `sudo`.
- **4 Go de RAM** minimum (le build de l'appli de bureau est gourmand), 5 Go libres.
- Internet pendant l'installation.
- **Recommandé : une adresse IP fixe** pour le mini PC (réservez-la dans l'interface
  de votre box : « bail DHCP statique »). Pour la connaître : `hostname -I`.

## 2. Monter le disque des films (recommandé)

Les services démarrent avec le PC, **avant** toute ouverture de session. Un disque
USB monté automatiquement par Zorin sous `/media/<vous>/…` n'existe qu'une fois la
session ouverte : le Videoclub ne le verrait pas toujours. Montez-le de façon
permanente, par exemple sur `/mnt/media` :

```bash
lsblk -f                                   # repérer le disque (UUID, type ext4/ntfs/exfat)
sudo mkdir -p /mnt/media
sudo nano /etc/fstab
# ajouter une ligne, par exemple pour un disque ext4 :
#   UUID=xxxx-xxxx  /mnt/media  ext4  defaults,nofail  0  2
# pour un disque NTFS (partagé avec Windows) :
#   UUID=xxxx-xxxx  /mnt/media  ntfs3  defaults,nofail,uid=1000,gid=1000  0  0
sudo mount -a && ls /mnt/media
```

`nofail` évite de bloquer le démarrage si le disque est débranché.

## 3. Récupérer Digomis

Ouvrez un terminal (`Ctrl` + `Alt` + `T`) :

```bash
sudo apt update && sudo apt install -y git
sudo git clone <adresse-du-dépôt-digomis> /opt/digomis
cd /opt/digomis
```

## 4. Configurer puis installer

```bash
sudo bash scripts/install-zorin.sh     # crée digomis.conf puis s'arrête
nano digomis.conf                      # clé TMDB, dossiers des médias…
sudo bash scripts/install-zorin.sh     # installe tout
```

Dans `digomis.conf`, tout a une valeur par défaut raisonnable. À regarder :

- `TMDB_API_KEY` : clé gratuite sur [themoviedb.org](https://www.themoviedb.org)
  (*Paramètres → API*). Sans elle, pas d'affiches ni de résumés.
- `MEDIA_ROOTS` : dossiers dans lesquels on pourra choisir les bibliothèques.
- `DESKTOP_AUTOSTART=yes` pour lancer Digomis avec la session.
- `BACKUP_DIR` : de préférence sur un autre disque que le système.
- `CLOUD_STORAGE_DIR` : où ranger les fichiers du Cloud, idéalement sur le gros disque
  (ex. `/mnt/media/digomis-cloud` ; un chemin avec des espaces se met entre guillemets).
- `FILES_BACKUP_DIR` : où copier chaque nuit les fichiers du Cloud, sur un **autre disque**
  que le Cloud. Voir [Sauvegardes](#sauvegardes).

Le mot de passe PostgreSQL est généré automatiquement.

## 5. Premiers pas

1. Ouvrez **Digomis** depuis le lanceur Zorin (ou `http://localhost:4000`).
2. Créez votre compte : le premier compte devient **administrateur**.
3. Ouvrez le **Videoclub** → menu de profil → **Bibliothèques** → *Ajouter* :
   un dossier *Films* (ex. `/mnt/media/Films`), puis un dossier *Séries*.
4. Ouvrez **Music Station** → **Bibliothèques** → *Ajouter* votre dossier de musique
   (ex. `/mnt/media/Musique`). Artistes, albums et pochettes viennent des tags des fichiers.
5. Le **Cloud** est prêt sans réglage : chacun y trouve « Mes fichiers » (privé) et « Partagé ».
   Dans **Family**, créez votre groupe, puis *Paramètres* → *Inviter un membre* : envoyez le lien
   à la personne, qui se connecte avec son compte Digomis (à créer d'abord dans **Comptes**).
6. Créez les comptes de la famille depuis le portail → **Comptes**. Avec le type **Enfant**, le
   Videoclub ne montre que les films et séries que vous avez autorisés (*Films* → *Organiser* → *Enfants*).

Depuis les autres appareils : `http://<ip-du-mini-pc>:4000` (portail) ou
`:4100` (Videoclub), `:4200` (Cloud), `:4300` (Music Station) ou `:4400` (Family). L'appli de bureau peut aussi être copiée sur un
autre PC Linux : au premier lancement, indiquez-lui l'adresse du mini PC.

## Invitations Family par e-mail (facultatif)

Sans réglage, *Inviter un membre* donne un lien à envoyer soi-même. Pour que l'invitation parte
par e-mail depuis votre adresse Gmail :

1. Sur [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) (la validation
   en deux étapes doit être activée sur le compte Google), créez un mot de passe d'application nommé
   « Digomis ». Google affiche 16 lettres : c'est lui qu'il faut, pas votre mot de passe habituel.
2. Dans `/opt/digomis/digomis.conf` (`sudo nano /opt/digomis/digomis.conf`), ajoutez ou complétez :
   ```
   MAIL_USER=votre.adresse@gmail.com
   MAIL_PASSWORD=abcdefghijklmnop
   MAIL_FROM_NAME="Famille Dupont"
   ```
   (le mot de passe d'application collé sans espaces ; le nom de l'expéditeur entre guillemets).
3. `cd /opt/digomis && sudo bash scripts/update-zorin.sh`, puis vérifiez le journal :
   `sudo journalctl -u digomis-family -n 30 | grep -i e-mail` doit afficher « E-mails d'invitation prêts ».

Une fois l'accès à distance activé ([acces-distance.md](acces-distance.md)), le lien des invitations
utilise toujours l'adresse `https://…ts.net`, quelle que soit l'adresse d'où vous invitez : il
s'ouvre à la maison comme dehors, avec Tailscale actif sur l'appareil de la personne invitée. Si
l'accès à distance a été activé avant cette version, relancez `update-zorin.sh` (ou
`remote-access.sh on`) pour que Family le sache.

Les e-mails partent de votre boîte : ils apparaissent dans ses « Messages envoyés ». Pour couper
l'accès plus tard, supprimez ce mot de passe d'application chez Google. Un autre fournisseur marche
aussi : réglez `MAIL_HOST` et `MAIL_PORT` (465 en SSL, 587 en STARTTLS).

## Hors de la maison

`sudo bash scripts/remote-access.sh on` ouvre Digomis à vos appareils par Tailscale, sans toucher
à la box. Guide : [acces-distance.md](acces-distance.md).

## Au quotidien

```bash
systemctl status digomis-auth digomis-videoclub digomis-music digomis-cloud digomis-family   # état des services
sudo journalctl -u digomis-videoclub -f            # logs en direct
sudo systemctl restart digomis-videoclub           # redémarrer un service
cd /opt/digomis && sudo bash scripts/update-zorin.sh   # mettre à jour
sudo bash scripts/backup.sh                        # sauvegarde immédiate, fichiers compris
systemctl list-timers digomis-backup               # prochaine sauvegarde
```

Après avoir modifié `digomis.conf` (nouvelle clé TMDB…), relancez
`sudo bash scripts/update-zorin.sh` : il régénère la configuration des applis.

## Désinstaller

```bash
sudo bash /opt/digomis/scripts/uninstall-zorin.sh           # retire services et appli de bureau
sudo bash /opt/digomis/scripts/uninstall-zorin.sh --purge   # efface aussi comptes, bases et fichiers du Cloud
```

Sans option, comptes, bases, fichiers du Cloud et sauvegardes sont conservés :
relancer `install-zorin.sh` remet tout en place. Avec `--purge`, le script demande
de taper `SUPPRIMER`, propose de garder les sauvegardes (déplacées dans `~/digomis-backups`)
puis efface tout. Les films et la musique de vos disques ne sont jamais touchés ;
Node.js et PostgreSQL restent installés.

## Dépannage

| Symptôme | Piste |
|---|---|
| Le Videoclub ne voit pas un dossier | Dossier hors de `MEDIA_ROOTS`, disque non monté, ou droits de lecture manquants pour l'utilisateur des services |
| Un scan (films ou musique) n'en finit pas | Page **Bibliothèques** : le dossier en cours de lecture est affiché, avec un bouton **Arrêter**. Choisir le dossier de musique ou de films plutôt que tout un disque. Journal : `sudo journalctl -u digomis-music -n 50` (ou `digomis-videoclub`) |
| « Lecture impossible » sur une vidéo | Vérifier que ffmpeg est installé (`ffmpeg -version`, sinon `sudo bash scripts/update-zorin.sh`), puis `sudo journalctl -u digomis-videoclub -n 50` |
| Vidéo convertie saccadée | Processeur trop juste : mettre `TRANSCODE_MAX_HEIGHT=720` dans `digomis.conf` puis relancer `update-zorin.sh`. Le journal du Videoclub indique au démarrage si la puce graphique (VAAPI) est utilisée |
| L'appli de bureau ne démarre pas | `sudo apt install libfuse2t64` (Zorin 18) ou `libfuse2` (Zorin 17) |
| Boucle sur la page de connexion | Ouvrez portail et Videoclub avec la **même** adresse (toutes deux en `localhost`, ou toutes deux en IP) |
| Un appareil n'accède pas au mini PC | Pare-feu : `sudo ufw allow 4000/tcp && sudo ufw allow 4100/tcp` |

## Sauvegardes

Chaque nuit à 03:00 (ou au démarrage suivant si le mini PC était éteint) :

| Quoi | Où |
|---|---|
| Bases, clés, configuration | `BACKUP_DIR/digomis-<date>.tar.gz`, gardées `BACKUP_RETENTION_DAYS` jours |
| Fichiers du Cloud (corbeille comprise), justificatifs de Family | `FILES_BACKUP_DIR`, vide = `BACKUP_DIR/fichiers` |

La première copie des fichiers est longue ; ensuite, seuls les changements sont recopiés.
Un fichier supprimé ou remplacé reste `BACKUP_RETENTION_DAYS` jours (14) dans la copie :

```
FILES_BACKUP_DIR/cloud/actuel/…           le Cloud tel qu'il était cette nuit
FILES_BACKUP_DIR/cloud/anciens/<date>/…   fichiers supprimés ou remplacés ce jour-là
FILES_BACKUP_DIR/family/…                 pareil pour les justificatifs
FILES_BACKUP_DIR/LISEZ-MOI.txt            date et résultat du dernier passage
```

**Mettez cette copie sur un autre disque que le Cloud** : sur le même, elle protège d'une fausse
manœuvre, pas d'une panne. Montez le second disque comme celui des films
([étape 2](#2-monter-le-disque-des-films-recommandé)), par exemple sur `/mnt/sauvegarde`, de
préférence en ext4, puis dans `digomis.conf` :

```
FILES_BACKUP_DIR=/mnt/sauvegarde/digomis
```

Essayez tout de suite, sans attendre la nuit :

```bash
sudo bash /opt/digomis/scripts/backup.sh
```

La copie s'arrête avec un message, sans rien abîmer, si le second disque est débranché, s'il n'y a
pas assez de place (5 Go restent toujours libres) ou si le dossier du Cloud est introuvable. Les
passages de la nuit se lisent avec `sudo journalctl -u digomis-backup -n 50`.

Pour ne pas copier les fichiers : `FILES_BACKUP=no`. Les films et la musique ne sont jamais
copiés, ils sont trop volumineux.

## Restaurer une sauvegarde

### Quelques fichiers du Cloud

Regardez d'abord dans la corbeille du Cloud. Sinon, cherchez le fichier dans la copie :

```bash
sudo find /opt/digomis/backups/fichiers/cloud -iname '*vacances*'     # ou votre FILES_BACKUP_DIR
```

puis copiez-le, par exemple dans l'espace « Partagé » du Cloud, où il apparaît aussitôt :

```bash
sudo cp '<chemin trouvé>' /opt/digomis/cloud-storage/shared/          # ou votre CLOUD_STORAGE_DIR
sudo chown -R --reference=/opt/digomis/cloud-storage /opt/digomis/cloud-storage/shared
```

### Tout (disque en panne, nouveau mini PC)

Installez Digomis normalement, puis remettez les bases, les clés et les fichiers :

```bash
mkdir /tmp/restore && tar xzf /chemin/digomis-AAAA-MM-JJ_….tar.gz -C /tmp/restore
sudo systemctl stop digomis-auth digomis-videoclub digomis-music digomis-cloud digomis-family
sudo -u postgres pg_restore --clean --if-exists -d digomis_auth      /tmp/restore/digomis_auth.dump
sudo -u postgres pg_restore --clean --if-exists -d digomis_videoclub /tmp/restore/digomis_videoclub.dump
sudo -u postgres pg_restore --clean --if-exists -d digomis_music     /tmp/restore/digomis_music.dump
sudo -u postgres pg_restore --clean --if-exists -d digomis_cloud     /tmp/restore/digomis_cloud.dump
sudo -u postgres pg_restore --clean --if-exists -d digomis_family    /tmp/restore/digomis_family.dump
sudo cp -a /tmp/restore/auth-keys/. /opt/digomis/Digomis_auth/server/data/keys/
# Fichiers : adaptez les chemins à FILES_BACKUP_DIR et CLOUD_STORAGE_DIR
sudo cp -r --preserve=timestamps /opt/digomis/backups/fichiers/cloud/actuel/.  /opt/digomis/cloud-storage/
sudo cp -r --preserve=timestamps /opt/digomis/backups/fichiers/family/actuel/. /opt/digomis/Digomis_family/server/uploads/
sudo chown -R --reference=/opt/digomis/Digomis_auth /opt/digomis/cloud-storage /opt/digomis/Digomis_family/server/uploads /opt/digomis/Digomis_auth/server/data/keys
sudo systemctl start digomis-auth digomis-videoclub digomis-music digomis-cloud digomis-family
```
