#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Digomis — sauvegarde (tous les jours à 03:00 via digomis-backup.timer)
#
#    sudo bash scripts/backup.sh                  # tout
#    sudo bash scripts/backup.sh --sans-fichiers  # l'archive seulement (mises à jour)
#
#  1. Archive digomis-AAAA-MM-JJ_HH-MM-SS.tar.gz dans BACKUP_DIR :
#    digomis_auth.dump, digomis_family.dump…    base de chaque appli (pg_dump -Fc)
#    auth-keys/                                 clés de signature des sessions
#    digomis.conf                               configuration (contient des secrets)
#  2. Copie des fichiers du Cloud et des justificatifs de Family dans
#     FILES_BACKUP_DIR (voir scripts/backup-files.mjs)
#
#  Les films, séries et musiques ne sont PAS sauvegardés (trop volumineux) : seul
#  leur index l'est. Les affiches se re-téléchargent toutes seules.
#
#  Restauration : docs/install-zorin.md, « Restaurer une sauvegarde ».
# ═══════════════════════════════════════════════════════════════════════════════
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

WITH_FILES=yes
case "${1:-}" in
  "") ;;
  --sans-fichiers) WITH_FILES=no ;;
  *) error "Option inconnue : $1 (option : --sans-fichiers)" ;;
esac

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

# -maxdepth 1 : ne jamais chercher dans la copie des fichiers de la famille.
find "$BACKUP_DIR" -maxdepth 1 -name 'digomis-*.tar.gz' -mtime +"$BACKUP_RETENTION_DAYS" -delete
log "Sauvegardes de plus de $BACKUP_RETENTION_DAYS jours supprimées"

[[ "$WITH_FILES" == "yes" ]] || exit 0
if [[ "$FILES_BACKUP" != "yes" ]]; then
  warn "Fichiers du Cloud et de Family NON sauvegardés (FILES_BACKUP=$FILES_BACKUP dans digomis.conf)"
  exit 0
fi
# Une seule copie à la fois : la première peut durer des heures. L'archive ci-dessus
# n'attend pas, pour qu'une mise à jour ne parte jamais sans elle.
exec 9>/run/lock/digomis-backup.lock
flock -n 9 || error "Une copie des fichiers est déjà en cours"
log "Copie des fichiers du Cloud et de Family dans $FILES_BACKUP_DIR…"
# Priorité basse : les applis restent réactives pendant la copie.
nice -n 19 ionice -c 3 node "$SCRIPT_DIR/backup-files.mjs" "$FILES_BACKUP_DIR" "$BACKUP_RETENTION_DAYS" \
  "cloud=$CLOUD_STORAGE_DIR" "family=$INSTALL_DIR/Digomis_family/server/uploads" \
  || error "Copie des fichiers incomplète : voir les lignes [!] ci-dessus"
sync
log "Fichiers du Cloud et de Family sauvegardés"
if [[ "$(stat -c %d "$FILES_BACKUP_DIR")" == "$(stat -c %d "$CLOUD_STORAGE_DIR")" ]]; then
  warn "La copie est sur le MÊME disque que le Cloud : elle protège d'une fausse manœuvre, pas d'une panne du disque."
  warn "Pour un autre disque : FILES_BACKUP_DIR dans digomis.conf (docs/install-zorin.md)"
fi
