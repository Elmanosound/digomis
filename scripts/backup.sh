#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Digomis — sauvegarde (tous les jours à 03:00 via digomis-backup.timer)
#
#    sudo bash scripts/backup.sh
#
#  Archive digomis-AAAA-MM-JJ_HH-MM-SS.tar.gz contenant :
#    digomis_auth.dump, digomis_family.dump…    base de chaque appli (pg_dump -Fc)
#    auth-keys/                                 clés de signature des sessions
#    digomis.conf                               configuration (contient des secrets)
#  Les films et séries ne sont PAS sauvegardés ici (trop volumineux) : seul
#  l'index du Videoclub l'est. Les fichiers du Cloud et les justificatifs de Family
#  (Digomis_family/server/uploads) non plus : copiez ces dossiers à part. Les affiches se re-téléchargent toutes seules.
#
#  Restauration (exemple pour une base) :
#    tar xzf digomis-….tar.gz -C /tmp/restore
#    sudo -u postgres pg_restore --clean --if-exists -d digomis_videoclub /tmp/restore/digomis_videoclub.dump
#    sudo cp -a /tmp/restore/auth-keys/. /opt/digomis/Digomis_auth/server/data/keys/
# ═══════════════════════════════════════════════════════════════════════════════
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

require_root
load_conf

stamp="$(date +%Y-%m-%d_%H-%M-%S)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$BACKUP_DIR"

for entry in "${APPS[@]}"; do
  IFS='|' read -r _ _ _ db <<<"$entry"
  sudo -u postgres pg_dump -Fc "$db" > "$work/$db.dump"
done
if [[ -d "$INSTALL_DIR/Digomis_auth/server/data/keys" ]]; then
  cp -a "$INSTALL_DIR/Digomis_auth/server/data/keys" "$work/auth-keys"
fi
cp "$CONF_FILE" "$work/digomis.conf"
{
  echo "date: $(date -Iseconds)"
  echo "hote: $(hostname)"
  echo "version: $(git -C "$INSTALL_DIR" rev-parse --short HEAD 2>/dev/null || echo inconnue)"
} > "$work/manifest.txt"

archive="$BACKUP_DIR/digomis-$stamp.tar.gz"
tar czf "$archive" -C "$work" .
chmod 600 "$archive"
log "Sauvegarde : $archive ($(du -h "$archive" | cut -f1))"

find "$BACKUP_DIR" -name 'digomis-*.tar.gz' -mtime +"$BACKUP_RETENTION_DAYS" -delete
log "Sauvegardes de plus de $BACKUP_RETENTION_DAYS jours supprimées"
