#!/usr/bin/env bash
# Fonctions communes aux scripts Digomis (installation, mise à jour, sauvegarde).
# shellcheck disable=SC2034

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; BLUE='\033[0;34m'; BOLD='\033[1m'; NC='\033[0m'
log()    { echo -e "${GREEN}  [✓]${NC} $*"; }
warn()   { echo -e "${YELLOW}  [!]${NC} $*"; }
error()  { echo -e "${RED}  [✗]${NC} $*" >&2; exit 1; }
step()   { echo -e "\n${BLUE}${BOLD}──▶${NC}${BOLD} $*${NC}"; }
banner() { echo -e "\n${BLUE}${BOLD}$*${NC}"; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALL_DIR="$(dirname "$SCRIPT_DIR")"
CONF_FILE="$INSTALL_DIR/digomis.conf"

# Applications serveur : dossier | service systemd | port | base de données
APPS=(
  "Digomis_auth|digomis-auth|4000|digomis_auth"
  "Digomis_videoclub|digomis-videoclub|4100|digomis_videoclub"
  "Digomis_music_station|digomis-music|4300|digomis_music"
  "Digomis_cloud|digomis-cloud|4200|digomis_cloud"
  "Digomis_family|digomis-family|4400|digomis_family"
)

# ── Accès à distance (Tailscale, scripts/remote-access.sh) ───────────────────
# Tailscale ne peut pas réutiliser un port déjà occupé par une appli : chacune a
# donc un second port, en HTTPS. Mêmes valeurs dans Digomis_auth (config/env.ts).
https_port() { if [[ "$1" == 4000 ]]; then echo 443; else echo $(( $1 + 4000 )); fi; }
# Seuls chemins du Cloud ouverts à Internet par « public-on ».
PUBLIC_SHARES_PORT=8443
PUBLIC_SHARES_PATHS=(/s /assets /favicon.svg /api/v1/public)

# ts_info state|name|ip|expiry : lit l'état de Tailscale.
ts_info() {
  { tailscale status --json 2>/dev/null || true; } | node -e '
    let s = {}; try { s = JSON.parse(require("fs").readFileSync(0, "utf8")); } catch {}
    const self = s.Self ?? {};
    console.log({
      state: s.BackendState ?? "",
      name: (self.DNSName ?? "").replace(/\.$/, ""),
      ip: self.TailscaleIPs?.[0] ?? "",
      expiry: self.KeyExpiry ? new Date(self.KeyExpiry).toLocaleDateString("fr-FR") : "",
    }[process.argv[1]]);' "$1"
}

# serve_owner PORT : free (libre), ours (Digomis) ou other (autre usage, ne pas toucher).
serve_owner() {
  local ports=() port
  for entry in "${APPS[@]}"; do IFS='|' read -r _ _ port _ <<<"$entry"; ports+=("$port"); done
  { tailscale serve status --json 2>/dev/null || true; } | node -e '
    const [port, ...ours] = process.argv.slice(1);
    let s = {}; try { s = JSON.parse(require("fs").readFileSync(0, "utf8")) ?? {}; } catch {}
    const web = Object.entries(s.Web ?? {}).filter(([host]) => host.endsWith(":" + port));
    const targets = web.flatMap(([, w]) => Object.values(w.Handlers ?? {}).map((h) => h.Proxy ?? ""));
    const mine = (t) => ours.some((p) => new RegExp("^http://127\\.0\\.0\\.1:" + p + "(/|$)").test(t));
    console.log(targets.length ? (targets.every(mine) ? "ours" : "other") : s.TCP?.[port] ? "other" : "free");' "$1" "${ports[@]}"
}

# Retire de Tailscale ce que Digomis y a publié, et rien d'autre.
remote_off() {
  local port
  command -v tailscale >/dev/null && command -v node >/dev/null || return 0
  if [[ "$(serve_owner "$PUBLIC_SHARES_PORT")" == "ours" ]]; then
    tailscale funnel --yes --https="$PUBLIC_SHARES_PORT" off >/dev/null || warn "Port $PUBLIC_SHARES_PORT non retiré de Tailscale"
  fi
  for entry in "${APPS[@]}"; do
    IFS='|' read -r _ _ port _ <<<"$entry"
    port="$(https_port "$port")"
    if [[ "$(serve_owner "$port")" == "ours" ]]; then
      tailscale serve --yes --https="$port" off >/dev/null || warn "Port $port non retiré de Tailscale"
    fi
  done
}

require_root() {
  [[ $EUID -eq 0 ]] || error "Lancez ce script avec sudo : sudo bash $0"
}

# Utilisateur propriétaire des fichiers et qui fait tourner les services.
detect_app_user() {
  APP_USER="${SUDO_USER:-$(stat -c '%U' "$INSTALL_DIR")}"
  [[ "$APP_USER" == "root" ]] && APP_USER="$(stat -c '%U' "$INSTALL_DIR")"
  APP_HOME="$(getent passwd "$APP_USER" | cut -d: -f6)"
}

load_conf() {
  [[ -f "$CONF_FILE" ]] || error "Configuration introuvable : $CONF_FILE"
  set -a
  # shellcheck disable=SC1090
  source <(grep -vE '^\s*#|^\s*$' "$CONF_FILE" | sed 's/\r$//')
  set +a
  MEDIA_ROOTS="${MEDIA_ROOTS:-/mnt,/media,/srv,/home}"
  TMDB_LANGUAGE="${TMDB_LANGUAGE:-fr-FR}"
  SCAN_INTERVAL_HOURS="${SCAN_INTERVAL_HOURS:-6}"
  TRANSCODE_HWACCEL="${TRANSCODE_HWACCEL:-auto}"
  TRANSCODE_MAX_HEIGHT="${TRANSCODE_MAX_HEIGHT:-1080}"
  TRANSCODE_MAX_JOBS="${TRANSCODE_MAX_JOBS:-3}"
  REGISTRATION="${REGISTRATION:-first-user}"
  INSTALL_DESKTOP="${INSTALL_DESKTOP:-yes}"
  DESKTOP_AUTOSTART="${DESKTOP_AUTOSTART:-no}"
  BACKUP_DIR="${BACKUP_DIR:-$INSTALL_DIR/backups}"
  BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
  FILES_BACKUP="${FILES_BACKUP:-yes}"
  FILES_BACKUP_DIR="${FILES_BACKUP_DIR:-$BACKUP_DIR/fichiers}"
  OPEN_FIREWALL="${OPEN_FIREWALL:-yes}"
  CLOUD_STORAGE_DIR="${CLOUD_STORAGE_DIR:-$INSTALL_DIR/cloud-storage}"
  CLOUD_MAX_UPLOAD_MB="${CLOUD_MAX_UPLOAD_MB:-0}"
  CLOUD_TRASH_DAYS="${CLOUD_TRASH_DAYS:-30}"
  REMOTE_NAME="${REMOTE_NAME:-digomis}"
  PUBLIC_SHARE_URL="${PUBLIC_SHARE_URL:-}"
}

# Remplace (ou ajoute) KEY=valeur dans digomis.conf.
set_conf() {
  local key="$1" value="$2"
  if grep -qE "^${key}=" "$CONF_FILE"; then
    sed -i "s|^${key}=.*|${key}=${value}|" "$CONF_FILE"
  else
    echo "${key}=${value}" >> "$CONF_FILE"
  fi
}

# Lit une variable d'un fichier .env existant (pour conserver un secret).
env_get() {
  [[ -f "$1" ]] && grep -E "^$2=" "$1" | tail -1 | cut -d= -f2- || true
}

# Lance une commande en tant qu'utilisateur applicatif, hors mode production
# (le build a besoin des devDependencies).
as_user() {
  sudo -u "$APP_USER" -H env -u NODE_ENV PATH="$PATH" "$@"
}

wait_health() {
  local port="$1" name="$2"
  for _ in $(seq 1 30); do
    if curl -sf "http://localhost:${port}/health" >/dev/null; then
      log "$name répond sur le port $port"
      return 0
    fi
    sleep 1
  done
  warn "$name ne répond pas sur le port $port — voir : sudo journalctl -u ${name} -n 50"
  return 1
}

# Génère server/.env de chaque application à partir de digomis.conf.
write_env_files() {
  local auth_env="$INSTALL_DIR/Digomis_auth/server/.env"
  local vc_env="$INSTALL_DIR/Digomis_videoclub/server/.env"
  local music_env="$INSTALL_DIR/Digomis_music_station/server/.env"
  local cloud_env="$INSTALL_DIR/Digomis_cloud/server/.env"
  local family_env="$INSTALL_DIR/Digomis_family/server/.env"
  local stream_secret music_secret cloud_secret notify_secret
  stream_secret="$(env_get "$vc_env" STREAM_SECRET)"
  [[ -n "$stream_secret" ]] || stream_secret="$(openssl rand -hex 32)"
  music_secret="$(env_get "$music_env" STREAM_SECRET)"
  [[ -n "$music_secret" ]] || music_secret="$(openssl rand -hex 32)"
  cloud_secret="$(env_get "$cloud_env" FILE_SECRET)"
  [[ -n "$cloud_secret" ]] || cloud_secret="$(openssl rand -hex 32)"
  # Partagé par l'auth, le Videoclub et Family pour envoyer des notifications.
  notify_secret="$(env_get "$auth_env" NOTIFY_SECRET)"
  # Accès à distance actif : les liens envoyés (invitations Family) prennent l'adresse
  # Tailscale, qui marche à la maison comme dehors. L'adresse de la maison, elle, ne répond
  # pas par Tailscale.
  local family_remote=""
  if command -v tailscale >/dev/null && command -v node >/dev/null && [[ "$(serve_owner "$(https_port 4400)")" == "ours" ]]; then
    local ts_name
    ts_name="$(ts_info name)"
    [[ -z "$ts_name" ]] || family_remote="https://${ts_name}:$(https_port 4400)"
  fi
  [[ -n "$notify_secret" ]] || notify_secret="$(openssl rand -hex 32)"
  mkdir -p "$CLOUD_STORAGE_DIR"
  chown "$APP_USER:$APP_USER" "$CLOUD_STORAGE_DIR"

  cat > "$auth_env" <<EOF
# Généré par scripts/install-zorin.sh à partir de digomis.conf — ne pas éditer.
NODE_ENV=production
PORT=4000
DATABASE_URL=postgresql://digomis:${DB_PASSWORD}@localhost:5432/digomis_auth
REGISTRATION=${REGISTRATION}
KEYS_DIR=${INSTALL_DIR}/Digomis_auth/server/data/keys
APPS_ENABLED=videoclub,music,cloud,family
COOKIE_SECURE=false
NOTIFY_SECRET=${notify_secret}
EOF

  cat > "$vc_env" <<EOF
# Généré par scripts/install-zorin.sh à partir de digomis.conf — ne pas éditer.
NODE_ENV=production
PORT=4100
DATABASE_URL=postgresql://digomis:${DB_PASSWORD}@localhost:5432/digomis_videoclub
AUTH_PORT=4000
AUTH_INTERNAL_URL=http://localhost:4000
TMDB_API_KEY=${TMDB_API_KEY:-}
TMDB_LANGUAGE=${TMDB_LANGUAGE}
MEDIA_ROOTS=${MEDIA_ROOTS}
SCAN_INTERVAL_HOURS=${SCAN_INTERVAL_HOURS}
DATA_DIR=${INSTALL_DIR}/Digomis_videoclub/server/data
STREAM_SECRET=${stream_secret}
NOTIFY_SECRET=${notify_secret}
FFMPEG_PATH=/usr/bin/ffmpeg
FFPROBE_PATH=/usr/bin/ffprobe
TRANSCODE_HWACCEL=${TRANSCODE_HWACCEL}
TRANSCODE_MAX_HEIGHT=${TRANSCODE_MAX_HEIGHT}
TRANSCODE_MAX_JOBS=${TRANSCODE_MAX_JOBS}
EOF

  cat > "$music_env" <<EOF
# Généré par scripts/install-zorin.sh à partir de digomis.conf — ne pas éditer.
NODE_ENV=production
PORT=4300
DATABASE_URL=postgresql://digomis:${DB_PASSWORD}@localhost:5432/digomis_music
AUTH_PORT=4000
AUTH_INTERNAL_URL=http://localhost:4000
MEDIA_ROOTS=${MEDIA_ROOTS}
SCAN_INTERVAL_HOURS=${SCAN_INTERVAL_HOURS}
DATA_DIR=${INSTALL_DIR}/Digomis_music_station/server/data
STREAM_SECRET=${music_secret}
EOF

  cat > "$cloud_env" <<EOF
# Généré par scripts/install-zorin.sh à partir de digomis.conf — ne pas éditer.
NODE_ENV=production
PORT=4200
DATABASE_URL=postgresql://digomis:${DB_PASSWORD}@localhost:5432/digomis_cloud
AUTH_PORT=4000
AUTH_INTERNAL_URL=http://localhost:4000
STORAGE_DIR=${CLOUD_STORAGE_DIR}
CACHE_DIR=${INSTALL_DIR}/Digomis_cloud/server/data/cache
MAX_UPLOAD_MB=${CLOUD_MAX_UPLOAD_MB}
TRASH_DAYS=${CLOUD_TRASH_DAYS}
FILE_SECRET=${cloud_secret}
PUBLIC_SHARE_URL=${PUBLIC_SHARE_URL}
PUBLIC_HOST=${PUBLIC_HOST:-}
EOF

  cat > "$family_env" <<EOF
# Généré par scripts/install-zorin.sh à partir de digomis.conf — ne pas éditer.
NODE_ENV=production
PORT=4400
DATABASE_URL=postgresql://digomis:${DB_PASSWORD}@localhost:5432/digomis_family
AUTH_PORT=4000
AUTH_INTERNAL_URL=http://localhost:4000
PUBLIC_HOST=${PUBLIC_HOST:-}
REMOTE_URL=${family_remote}
NOTIFY_SECRET=${notify_secret}
LM_STUDIO_URL=${LM_STUDIO_URL:-}
LM_STUDIO_MODEL=${LM_STUDIO_MODEL:-}
GOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID:-}
GOOGLE_CLIENT_SECRET=${GOOGLE_CLIENT_SECRET:-}
GOOGLE_REDIRECT_URI=${GOOGLE_REDIRECT_URI:-}
MAIL_USER=${MAIL_USER:-}
MAIL_PASSWORD=${MAIL_PASSWORD:-}
MAIL_HOST=${MAIL_HOST:-smtp.gmail.com}
MAIL_PORT=${MAIL_PORT:-465}
MAIL_FROM_NAME="${MAIL_FROM_NAME:-Digomis Family}"
EOF

  chown "$APP_USER:$APP_USER" "$auth_env" "$vc_env" "$music_env" "$cloud_env" "$family_env"
  chmod 600 "$auth_env" "$vc_env" "$music_env" "$cloud_env" "$family_env"
}

# Rôle PostgreSQL et base de chaque application (celles qui existent sont gardées).
ensure_databases() {
  local db
  psql_su() { sudo -u postgres psql -v ON_ERROR_STOP=1 -qtAc "$1"; }
  if [[ "$(psql_su "SELECT 1 FROM pg_roles WHERE rolname='digomis'")" == "1" ]]; then
    psql_su "ALTER ROLE digomis WITH LOGIN PASSWORD '$DB_PASSWORD'"
  else
    psql_su "CREATE ROLE digomis WITH LOGIN PASSWORD '$DB_PASSWORD'"
  fi
  for entry in "${APPS[@]}"; do
    IFS='|' read -r _ _ _ db <<<"$entry"
    if [[ "$(psql_su "SELECT 1 FROM pg_database WHERE datname='$db'")" != "1" ]]; then
      psql_su "CREATE DATABASE $db OWNER digomis ENCODING 'UTF8' TEMPLATE template0"
      log "Base $db créée"
    fi
    sudo -u postgres psql -qd "$db" -c "GRANT ALL ON SCHEMA public TO digomis" >/dev/null
  done
}

# Ouvre les ports des applications si ufw est actif.
open_firewall() {
  local port
  if [[ "$OPEN_FIREWALL" == "yes" ]] && command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
    for entry in "${APPS[@]}"; do
      IFS='|' read -r _ _ port _ <<<"$entry"
      ufw allow "$port/tcp" comment "Digomis" >/dev/null
    done
    log "Pare-feu : ports Digomis ouverts"
  fi
}

# ffmpeg (conversion des vidéos) et, si possible, l'accélération par la puce graphique.
install_media_tools() {
  if ! command -v ffmpeg >/dev/null || ! command -v ffprobe >/dev/null; then
    apt-get update -qq
    apt-get install -y -qq ffmpeg >/dev/null
  fi
  log "ffmpeg $(ffmpeg -version 2>/dev/null | head -1 | awk '{print $3}')"
  if [[ "$TRANSCODE_HWACCEL" != "none" ]] && ls /dev/dri/renderD* >/dev/null 2>&1; then
    # Pilotes VAAPI : Intel récent (iHD) et AMD (mesa). Absents des dépôts ? Tant pis : le processeur prend le relais.
    apt-get install -y -qq intel-media-va-driver mesa-va-drivers vainfo >/dev/null 2>&1 || true
    # Accès à la puce graphique pour l'utilisateur des services.
    for g in video render; do
      getent group "$g" >/dev/null && usermod -aG "$g" "$APP_USER"
    done
    log "Puce graphique détectée : conversion accélérée si le pilote la prend en charge"
  fi
}

# npm ci + build + migrations pour une application.
build_app() {
  local dir="$INSTALL_DIR/$1"
  log "Build de $1…"
  ( cd "$dir" && as_user npm ci --no-audit --no-fund --loglevel=error && as_user npm run build >/dev/null )
  ( cd "$dir/server" && as_user npx --no prisma migrate deploy >/dev/null )
  log "$1 compilé, base de données à jour"
}

install_service() {
  local name="$1" dir="$2"
  sed -e "s|@INSTALL_DIR@|$INSTALL_DIR|g" -e "s|@APP_USER@|$APP_USER|g" -e "s|@APP_DIR@|$dir|g" \
    "$SCRIPT_DIR/systemd/digomis-app.service" > "/etc/systemd/system/${name}.service"
  sed -i "s|@NAME@|$name|g" "/etc/systemd/system/${name}.service"
}

# Construit l'AppImage et l'ajoute au lanceur (et éventuellement au démarrage).
install_desktop() {
  local dir="$INSTALL_DIR/Digomis_desktop"
  log "Build de l'application de bureau (quelques minutes)…"
  ( cd "$dir" && as_user npm ci --no-audit --no-fund --loglevel=error && as_user npm run dist:linux >/dev/null )
  local appimage
  appimage="$(ls -t "$dir"/release/*.AppImage 2>/dev/null | head -1 || true)"
  [[ -n "$appimage" ]] || { warn "AppImage introuvable dans $dir/release"; return 1; }

  # Les AppImage ont besoin de FUSE 2 (libfuse2t64 sur Zorin 18, libfuse2 sur Zorin 17).
  if ! ldconfig -p | grep -q 'libfuse.so.2'; then
    apt-get install -y -qq libfuse2t64 >/dev/null 2>&1 || apt-get install -y -qq libfuse2 >/dev/null
  fi

  local target="/opt/digomis-desktop/Digomis.AppImage"
  mkdir -p /opt/digomis-desktop
  install -m 755 "$appimage" "$target"
  install -m 644 "$dir/build/icons/512x512.png" /usr/share/icons/hicolor/512x512/apps/digomis.png
  gtk-update-icon-cache -q /usr/share/icons/hicolor 2>/dev/null || true

  # --no-sandbox : Zorin 18 / Ubuntu 24.04 interdisent par défaut le bac à sable
  # de Chromium pour les AppImage (restriction AppArmor). L'appli n'affiche que
  # les pages du serveur Digomis local.
  cat > /usr/share/applications/digomis.desktop <<EOF
[Desktop Entry]
Name=Digomis
GenericName=Portail Digomis
Comment=Videoclub et applications Digomis du mini PC
Exec=$target --no-sandbox %U
Icon=digomis
Terminal=false
Type=Application
Categories=AudioVideo;Video;Network;
StartupWMClass=Digomis
EOF
  update-desktop-database -q /usr/share/applications 2>/dev/null || true

  local autostart="$APP_HOME/.config/autostart/digomis.desktop"
  if [[ "$DESKTOP_AUTOSTART" == "yes" ]]; then
    mkdir -p "$(dirname "$autostart")"
    sed "s|^Exec=.*|Exec=$target --no-sandbox --hidden|" /usr/share/applications/digomis.desktop > "$autostart"
    chown -R "$APP_USER:$APP_USER" "$APP_HOME/.config/autostart"
    log "Digomis démarrera avec la session (réduit dans la barre système)"
  else
    rm -f "$autostart"
  fi
  log "Application « Digomis » ajoutée au lanceur Zorin"
}
