#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Digomis — désinstallation sur Zorin OS
#
#    sudo bash scripts/uninstall-zorin.sh           # retire services + appli de bureau,
#                                                   # GARDE comptes, bases et fichiers
#    sudo bash scripts/uninstall-zorin.sh --purge   # efface aussi tout (après confirmation)
#
#  Ne touche jamais aux films et à la musique du disque (Digomis ne fait que les lire),
#  ni à Node.js et PostgreSQL, qui peuvent servir à d'autres logiciels.
# ═══════════════════════════════════════════════════════════════════════════════
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

PURGE=no
for arg in "$@"; do
  case "$arg" in
    --purge) PURGE=yes ;;
    -h|--help) sed -n '3,10p' "$0" | sed 's/^#  \{0,1\}//'; exit 0 ;;
    *) error "Option inconnue : $arg (options : --purge)" ;;
  esac
done

banner "═══════════════════════════════════════════"
banner "   Digomis — désinstallation"
banner "═══════════════════════════════════════════"

require_root
detect_app_user

# digomis.conf peut manquer (installation interrompue) : on prend alors les valeurs par défaut.
if [[ -f "$CONF_FILE" ]]; then
  load_conf
else
  CLOUD_STORAGE_DIR="$INSTALL_DIR/cloud-storage"
  BACKUP_DIR="$INSTALL_DIR/backups"
  FILES_BACKUP_DIR="$BACKUP_DIR/fichiers"
fi

# Garde-fou : un chemin à effacer ne doit jamais être un dossier système ou une racine de médias.
safe_to_delete() {
  local p
  p="$(realpath -m "$1")"
  case "$p" in
    /|/bin|/boot|/dev|/etc|/home|/lib|/lib64|/media|/mnt|/opt|/proc|/root|/run|/sbin|/srv|/sys|/tmp|/usr|/var) return 1 ;;
  esac
  [[ "$p" != "$(realpath -m "$APP_HOME")" ]] || return 1
  # Une racine de médias (MEDIA_ROOTS) ne doit pas être effacée.
  local root
  IFS=',' read -ra roots <<<"${MEDIA_ROOTS:-}"
  for root in "${roots[@]}"; do
    [[ -n "$root" && "$p" == "$(realpath -m "$root")" ]] && return 1
  done
  return 0
}

inside_install_dir() {
  local p
  p="$(realpath -m "$1")"
  [[ "$p" == "$(realpath -m "$INSTALL_DIR")"/* ]]
}

if [[ "$PURGE" == "yes" ]]; then
  [[ -d "$INSTALL_DIR/Digomis_auth" ]] || error "$INSTALL_DIR ne ressemble pas à une installation Digomis, arrêt."
  safe_to_delete "$INSTALL_DIR" || error "Refus d'effacer $INSTALL_DIR (dossier système)."

  echo
  echo -e "${RED}${BOLD}  ATTENTION : suppression DÉFINITIVE de :${NC}"
  echo    "    - les comptes, l'historique, les playlists, la corbeille et les liens de partage"
  echo    "      (bases PostgreSQL digomis_auth, digomis_videoclub, digomis_music, digomis_cloud, digomis_family)"
  echo    "    - TOUS les fichiers du Cloud : $CLOUD_STORAGE_DIR"
  echo    "    - les justificatifs (et anciennes photos) de Digomis Family"
  echo    "    - le dossier d'installation : $INSTALL_DIR"
  echo    "  Les films et la musique de vos disques ne sont PAS touchés."
  echo
  read -r -p "  Tapez SUPPRIMER pour confirmer : " answer
  [[ "$answer" == "SUPPRIMER" ]] || { warn "Abandon, rien n'a été modifié."; exit 0; }

  KEEP_BACKUPS=yes
  if [[ -d "$BACKUP_DIR" ]] && [[ -n "$(ls -A "$BACKUP_DIR" 2>/dev/null)" ]]; then
    read -r -p "  Garder les sauvegardes ($BACKUP_DIR) ? [O/n] " answer
    [[ "$answer" =~ ^[nN] ]] && KEEP_BACKUPS=no
  fi
fi

# ── 1. Services ──────────────────────────────────────────────────────────────
step "Arrêt et suppression des services"
units=(digomis-backup.timer digomis-backup.service)
for entry in "${APPS[@]}"; do
  IFS='|' read -r _ name _ _ <<<"$entry"
  units+=("$name.service")
done
for unit in "${units[@]}"; do
  systemctl disable --now "$unit" >/dev/null 2>&1 || true
  rm -f "/etc/systemd/system/$unit"
done
systemctl daemon-reload
systemctl reset-failed >/dev/null 2>&1 || true
log "Services Digomis arrêtés et retirés"

# ── Accès à distance ─────────────────────────────────────────────────────────
if command -v tailscale >/dev/null; then
  remote_off
  log "Accès à distance retiré (Tailscale lui-même reste installé)"
fi

# ── 2. Pare-feu ──────────────────────────────────────────────────────────────
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  for entry in "${APPS[@]}"; do
    IFS='|' read -r _ _ port _ <<<"$entry"
    ufw delete allow "$port/tcp" >/dev/null 2>&1 || true
  done
  log "Pare-feu : ports Digomis refermés"
fi

# ── 3. Application de bureau ─────────────────────────────────────────────────
step "Suppression de l'application de bureau"
pkill -f /opt/digomis-desktop/Digomis.AppImage 2>/dev/null || true
rm -rf /opt/digomis-desktop
rm -f /usr/share/applications/digomis.desktop \
      /usr/share/icons/hicolor/512x512/apps/digomis.png \
      "$APP_HOME/.config/autostart/digomis.desktop"
update-desktop-database -q /usr/share/applications 2>/dev/null || true
gtk-update-icon-cache -q /usr/share/icons/hicolor 2>/dev/null || true
# Réglages de l'appli (adresse du serveur, taille de fenêtre…)
rm -rf "$APP_HOME/.config/Digomis" "$APP_HOME/.config/digomis-desktop"
log "Application « Digomis » retirée du lanceur"

if [[ "$PURGE" != "yes" ]]; then
  echo
  echo -e "${GREEN}${BOLD}  Digomis est désinstallé.${NC}"
  echo    "  Conservés : comptes et bases PostgreSQL, fichiers du Cloud ($CLOUD_STORAGE_DIR),"
  echo    "  sauvegardes ($BACKUP_DIR) et dossier $INSTALL_DIR."
  echo    "  Pour tout réinstaller : sudo bash $INSTALL_DIR/scripts/install-zorin.sh"
  echo    "  Pour tout effacer     : sudo bash $INSTALL_DIR/scripts/uninstall-zorin.sh --purge"
  echo
  exit 0
fi

# ── 4. Bases de données ──────────────────────────────────────────────────────
step "Suppression des bases de données"
if command -v psql >/dev/null && systemctl is-active --quiet postgresql; then
  for entry in "${APPS[@]}"; do
    IFS='|' read -r _ _ _ db <<<"$entry"
    sudo -u postgres dropdb --if-exists "$db" >/dev/null
  done
  sudo -u postgres psql -qc "DROP ROLE IF EXISTS digomis" >/dev/null
  log "Bases Digomis et utilisateur PostgreSQL « digomis » supprimés"
else
  warn "PostgreSQL ne tourne pas : bases non supprimées"
fi

# ── 5. Sauvegardes ───────────────────────────────────────────────────────────
cd /
if [[ "${KEEP_BACKUPS:-yes}" == "yes" ]] && [[ -d "$BACKUP_DIR" ]] && inside_install_dir "$BACKUP_DIR"; then
  # Déplacement et non copie : avec les fichiers du Cloud, la place pourrait manquer.
  dest="$APP_HOME/digomis-backups"
  [[ ! -e "$dest" ]] || dest="$dest-$(date +%Y-%m-%d_%H-%M-%S)"
  mv "$BACKUP_DIR" "$dest"
  chown -R "$APP_USER:$APP_USER" "$dest"
  log "Sauvegardes mises de côté dans $dest"
elif [[ "${KEEP_BACKUPS:-yes}" == "no" ]] && [[ -d "$BACKUP_DIR" ]]; then
  if safe_to_delete "$BACKUP_DIR"; then
    rm -rf "$BACKUP_DIR"
    log "Sauvegardes supprimées"
  else
    warn "Refus d'effacer $BACKUP_DIR (dossier système) : à supprimer à la main"
  fi
fi

# Copie des fichiers rangée ailleurs que les archives : jamais effacée par ce script.
if [[ -d "$FILES_BACKUP_DIR" ]] && ! inside_install_dir "$FILES_BACKUP_DIR"; then
  warn "Copie des fichiers du Cloud laissée en place : $FILES_BACKUP_DIR (à effacer à la main si vous n'en voulez plus)"
fi

# ── 6. Fichiers ──────────────────────────────────────────────────────────────
step "Suppression des fichiers"
if [[ -d "$CLOUD_STORAGE_DIR" ]] && ! inside_install_dir "$CLOUD_STORAGE_DIR"; then
  if safe_to_delete "$CLOUD_STORAGE_DIR"; then
    rm -rf "$CLOUD_STORAGE_DIR"
    log "Fichiers du Cloud supprimés"
  else
    warn "Refus d'effacer $CLOUD_STORAGE_DIR (dossier système) : à supprimer à la main"
  fi
fi
rm -rf "$INSTALL_DIR"
log "Dossier $INSTALL_DIR supprimé"

echo
echo -e "${GREEN}${BOLD}  Digomis est entièrement effacé.${NC}"
echo    "  Node.js et PostgreSQL sont restés installés. Pour les retirer aussi :"
echo    "    sudo apt purge nodejs 'postgresql*' && sudo apt autoremove"
echo
