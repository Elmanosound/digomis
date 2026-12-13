#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Digomis — mise à jour sur le mini PC
#
#    cd /opt/digomis && sudo bash scripts/update-zorin.sh
#
#  Récupère la dernière version (git pull), sauvegarde, recompile chaque
#  application, applique les migrations et redémarre les services. Reprend
#  aussi les changements de digomis.conf (clé TMDB, dossiers…).
# ═══════════════════════════════════════════════════════════════════════════════
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

require_root
detect_app_user
load_conf
cd "$INSTALL_DIR"

step "Récupération de la dernière version"
if [[ -d .git ]] && git remote get-url origin >/dev/null 2>&1; then
  before="$(as_user git rev-parse --short HEAD)"
  as_user git pull --ff-only
  after="$(as_user git rev-parse --short HEAD)"
  log "Version : $before → $after"
  # Les scripts eux-mêmes ont pu changer (nouvelle appli…) : on repart avec les nouveaux.
  [[ "$before" == "$after" ]] || exec bash "$SCRIPT_DIR/update-zorin.sh"
else
  warn "Pas de dépôt git distant : on recompile les fichiers présents"
fi

# Avant la sauvegarde, qui exporte la base de chaque application.
ensure_databases

step "Sauvegarde avant mise à jour"
# Sans les fichiers : une mise à jour n'y touche pas, et les copier peut être long.
bash "$SCRIPT_DIR/backup.sh" --sans-fichiers || warn "Sauvegarde impossible, on continue"

step "Build et migrations"
install_media_tools
write_env_files
for entry in "${APPS[@]}"; do
  IFS='|' read -r dir _ _ _ <<<"$entry"
  build_app "$dir"
done

step "Redémarrage des services"
for entry in "${APPS[@]}"; do
  IFS='|' read -r dir name port _ <<<"$entry"
  install_service "$name" "$dir"
done
systemctl daemon-reload
open_firewall
ok=1
for entry in "${APPS[@]}"; do
  IFS='|' read -r _ name port _ <<<"$entry"
  systemctl enable "$name" >/dev/null 2>&1
  systemctl restart "$name"
  wait_health "$port" "$name" || ok=0
done

if [[ "$INSTALL_DESKTOP" == "yes" ]]; then
  step "Application de bureau"
  install_desktop || warn "Application de bureau non mise à jour"
fi

[[ $ok -eq 1 ]] && log "Mise à jour terminée" || error "Un service ne répond pas : voir journalctl"
