#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Digomis — installation native sur un mini PC Zorin OS 17 / 18
#
#    sudo apt update && sudo apt install -y git
#    sudo git clone <dépôt Digomis> /opt/digomis
#    cd /opt/digomis
#    sudo bash scripts/install-zorin.sh     # 1er lancement : crée digomis.conf
#    nano digomis.conf                      # (facultatif) clé TMDB, dossiers…
#    sudo bash scripts/install-zorin.sh     # 2e lancement : installe tout
#
#  Met en place : Node.js 24, PostgreSQL, les services systemd digomis-auth,
#  digomis-videoclub, digomis-music et digomis-cloud (démarrés avec le PC), la sauvegarde quotidienne et
#  l'application de bureau « Digomis ». Peut être relancé sans risque.
#  Guide détaillé : docs/install-zorin.md
# ═══════════════════════════════════════════════════════════════════════════════
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

banner "═══════════════════════════════════════════"
banner "   Digomis — installation sur Zorin OS"
banner "═══════════════════════════════════════════"

require_root
detect_app_user
log "Utilisateur des services : $APP_USER"
log "Dossier d'installation  : $INSTALL_DIR"

# ── 1. Configuration ─────────────────────────────────────────────────────────
step "1/8 — Configuration (digomis.conf)"
if [[ ! -f "$CONF_FILE" ]]; then
  cp "$INSTALL_DIR/digomis.conf.example" "$CONF_FILE"
  chown "$APP_USER:$APP_USER" "$CONF_FILE"
  chmod 600 "$CONF_FILE"
  warn "Fichier créé : $CONF_FILE"
  warn "Ajoutez-y au moins votre clé TMDB si vous en avez une (nano digomis.conf),"
  warn "puis relancez : sudo bash scripts/install-zorin.sh"
  exit 0
fi
load_conf
if [[ -z "${DB_PASSWORD:-}" ]]; then
  DB_PASSWORD="$(openssl rand -hex 24)"
  set_conf DB_PASSWORD "$DB_PASSWORD"
  log "Mot de passe PostgreSQL généré et enregistré dans digomis.conf"
fi
[[ "$DB_PASSWORD" =~ ^[A-Za-z0-9_-]+$ ]] || error "DB_PASSWORD ne doit contenir que lettres, chiffres, - et _"
[[ -n "${TMDB_API_KEY:-}" ]] || warn "Pas de clé TMDB : pas d'affiches (ajoutable plus tard dans digomis.conf)"
chown -R "$APP_USER:$APP_USER" "$INSTALL_DIR"

# ── 2. Paquets système ───────────────────────────────────────────────────────
step "2/8 — Paquets système"
apt-get update -qq
apt-get install -y -qq curl ca-certificates git openssl build-essential >/dev/null
log "Paquets de base installés"
install_media_tools

# ── 3. Node.js 24 ────────────────────────────────────────────────────────────
step "3/8 — Node.js 24 LTS"
if ! command -v node >/dev/null || [[ "$(node -p 'process.versions.node.split(".")[0]')" -lt 24 ]]; then
  warn "Installation de Node.js 24 depuis NodeSource…"
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
log "Node.js $(node --version)"

# ── 4. PostgreSQL ────────────────────────────────────────────────────────────
step "4/8 — PostgreSQL"
command -v psql >/dev/null || apt-get install -y -qq postgresql postgresql-contrib >/dev/null
systemctl enable --now postgresql >/dev/null 2>&1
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
log "PostgreSQL $(psql --version | awk '{print $3}') prêt"

# ── 5. Build des applications ────────────────────────────────────────────────
step "5/8 — Build des applications (5 à 10 minutes)"
write_env_files
for entry in "${APPS[@]}"; do
  IFS='|' read -r dir _ _ _ <<<"$entry"
  build_app "$dir"
done

# ── 6. Services systemd ──────────────────────────────────────────────────────
step "6/8 — Services systemd"
for entry in "${APPS[@]}"; do
  IFS='|' read -r dir name _ _ <<<"$entry"
  install_service "$name" "$dir"
done
systemctl daemon-reload
for entry in "${APPS[@]}"; do
  IFS='|' read -r _ name port _ <<<"$entry"
  systemctl enable "$name" >/dev/null 2>&1
  systemctl restart "$name"
  wait_health "$port" "$name" || true
done

if [[ "$OPEN_FIREWALL" == "yes" ]] && command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  for entry in "${APPS[@]}"; do
    IFS='|' read -r _ _ port _ <<<"$entry"
    ufw allow "$port/tcp" comment "Digomis" >/dev/null
  done
  log "Pare-feu : ports Digomis ouverts"
fi

# ── 7. Sauvegardes ───────────────────────────────────────────────────────────
step "7/8 — Sauvegarde quotidienne"
command -v pg_dump >/dev/null || apt-get install -y -qq postgresql-client >/dev/null
sed "s|@INSTALL_DIR@|$INSTALL_DIR|g" "$SCRIPT_DIR/systemd/digomis-backup.service" > /etc/systemd/system/digomis-backup.service
cp "$SCRIPT_DIR/systemd/digomis-backup.timer" /etc/systemd/system/digomis-backup.timer
systemctl daemon-reload
systemctl enable --now digomis-backup.timer >/dev/null 2>&1
log "Sauvegarde tous les jours à 03:00 dans $BACKUP_DIR"

# ── 8. Application de bureau ─────────────────────────────────────────────────
step "8/8 — Application de bureau « Digomis »"
if [[ "$INSTALL_DESKTOP" == "yes" ]]; then
  install_desktop || warn "Application de bureau non installée (les services fonctionnent quand même)"
else
  log "Ignorée (INSTALL_DESKTOP=no)"
fi

# ── Résumé ───────────────────────────────────────────────────────────────────
IP="$(hostname -I | awk '{print $1}')"
echo
echo -e "${GREEN}${BOLD}═══════════════════════════════════════════════${NC}"
echo -e "${GREEN}${BOLD}   Digomis est installé 🎬${NC}"
echo -e "${GREEN}${BOLD}═══════════════════════════════════════════════${NC}"
echo
echo -e "  ${BOLD}Sur ce mini PC :${NC}  lanceur Zorin → « Digomis »  (ou http://localhost:4000)"
echo -e "  ${BOLD}Depuis la maison :${NC}"
echo -e "    Portail   : http://${IP}:4000"
echo -e "    Videoclub : http://${IP}:4100"
echo -e "    Musique   : http://${IP}:4300"
echo -e "    Cloud     : http://${IP}:4200"
echo -e "  ${BOLD}Premier pas :${NC} créez votre compte (il devient administrateur),"
echo -e "    puis, dans chaque appli, menu → Bibliothèques."
echo
echo -e "  ${BOLD}Commandes utiles :${NC}"
echo -e "    systemctl status digomis-auth digomis-videoclub digomis-music digomis-cloud"
echo -e "    sudo journalctl -u digomis-videoclub -f        # logs en direct"
echo -e "    sudo bash scripts/update-zorin.sh              # mise à jour"
echo -e "    sudo bash scripts/backup.sh                    # sauvegarde immédiate"
echo
