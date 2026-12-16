#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Digomis — accès hors de la maison, avec Tailscale
#
#    sudo bash scripts/remote-access.sh on          # ouvre Digomis à VOS appareils Tailscale
#    sudo bash scripts/remote-access.sh status      # adresses et état
#    sudo bash scripts/remote-access.sh off         # coupe l'accès à distance
#
#    sudo bash scripts/remote-access.sh public-on   # liens de partage du Cloud visibles sur Internet
#    sudo bash scripts/remote-access.sh public-off  # les referme
#
#  Aucun port à ouvrir sur la box. « on » ne rend rien public : seuls les appareils
#  connectés à votre réseau Tailscale voient Digomis, en HTTPS. Les réglages
#  survivent aux redémarrages et aux mises à jour.
#  Guide : docs/acces-distance.md
# ═══════════════════════════════════════════════════════════════════════════════
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

usage() { sed -n '3,12p' "$0" | sed 's/^#  \{0,1\}//'; }

ACTION="${1:-}"
case "$ACTION" in
  on|off|status|public-on|public-off) ;;
  -h|--help|"") usage; exit 0 ;;
  *) usage; error "Commande inconnue : $ACTION" ;;
esac

require_root
detect_app_user
load_conf

# Enregistre l'adresse publique des liens (vide = aucune) et relance le Cloud.
# Family met l'adresse Tailscale dans ses liens d'invitation dès que l'accès à distance est actif.
refresh_family_links() {
  write_env_files
  systemctl restart digomis-family
  wait_health 4400 digomis-family || true
}

set_public_share_url() {
  set_conf PUBLIC_SHARE_URL "$1"
  load_conf
  write_env_files
  systemctl restart digomis-cloud
  wait_health 4200 digomis-cloud
}

require_connected() {
  command -v tailscale >/dev/null && [[ "$(ts_info state)" == "Running" ]] \
    || error "Tailscale n'est pas connecté. Lancez d'abord : sudo bash scripts/remote-access.sh on"
  TS_NAME="$(ts_info name)"
  [[ -n "$TS_NAME" ]] || error "Pas de nom de machine : activez MagicDNS sur https://login.tailscale.com/admin/dns"
}

# Vérifie une adresse depuis le mini PC. Le 1er appel fait créer le certificat (jusqu'à une minute).
check_https() {
  local port="$1" path="$2" ip
  ip="$(ts_info ip)"
  for _ in 1 2 3; do
    curl -sf --max-time 40 -o /dev/null --resolve "$TS_NAME:$port:$ip" "https://$TS_NAME:$port$path" && return 0
    sleep 3
  done
  return 1
}

print_addresses() {
  local label name port
  echo
  echo -e "  ${BOLD}Adresses, depuis un appareil connecté à Tailscale :${NC}"
  for entry in "${APPS[@]}"; do
    IFS='|' read -r _ name port _ <<<"$entry"
    label="${name#digomis-}"
    if [[ "$port" == 4000 ]]; then
      echo -e "    ${BOLD}Portail    : https://${TS_NAME}${NC}"
    else
      printf '    %-11s: https://%s:%s\n' "${label^}" "$TS_NAME" "$(https_port "$port")"
    fi
  done
  echo
}

case "$ACTION" in
on)
  step "1/4 — Services Digomis"
  for entry in "${APPS[@]}"; do
    IFS='|' read -r _ name port _ <<<"$entry"
    curl -sf --max-time 5 -o /dev/null "http://127.0.0.1:${port}/health" \
      || error "$name ne répond pas sur le port $port : réparez-le avant (sudo journalctl -u $name -n 50)"
  done
  log "Toutes les applis répondent"

  step "2/4 — Tailscale"
  if ! command -v tailscale >/dev/null; then
    warn "Installation depuis tailscale.com…"
    curl -fsSL https://tailscale.com/install.sh | sh
  fi
  systemctl enable --now tailscaled >/dev/null 2>&1 || true
  log "Tailscale $(tailscale version | head -1)"

  step "3/4 — Connexion du mini PC"
  if [[ "$(ts_info state)" != "Running" ]]; then
    [[ "$REMOTE_NAME" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ]] || error "REMOTE_NAME : lettres minuscules, chiffres et tirets seulement"
    warn "Ouvrez le lien ci-dessous pour relier le mini PC à votre compte Tailscale (gratuit) :"
    tailscale up --hostname="$REMOTE_NAME"
  fi
  require_connected
  log "Connecté : $TS_NAME"

  step "4/4 — Publication en HTTPS sur votre réseau Tailscale"
  # On vérifie tous les ports avant d'en modifier un seul.
  for entry in "${APPS[@]}"; do
    IFS='|' read -r _ name port _ <<<"$entry"
    [[ "$(serve_owner "$(https_port "$port")")" != "other" ]] \
      || error "Le port HTTPS $(https_port "$port") sert déjà à autre chose dans Tailscale (tailscale serve status). Rien n'a été modifié."
  done
  # Sortie de Tailscale laissée visible : c'est là qu'il affiche le lien d'activation.
  warn "Si Tailscale demande d'activer HTTPS, ouvrez le lien affiché et acceptez."
  for entry in "${APPS[@]}"; do
    IFS='|' read -r _ name port _ <<<"$entry"
    tailscale serve --bg --yes --https="$(https_port "$port")" "http://127.0.0.1:${port}"
    log "$name publié"
  done
  refresh_family_links
  if check_https 443 /health; then
    log "https://$TS_NAME répond"
  else
    warn "https://$TS_NAME ne répond pas encore : le certificat peut prendre quelques minutes."
    warn "Vérifiez ensuite avec : sudo bash scripts/remote-access.sh status"
  fi
  print_addresses
  echo    "  Sur chaque téléphone ou ordinateur : installez Tailscale, connectez-vous au même"
  echo    "  réseau, puis ouvrez l'adresse du portail. Détails : docs/acces-distance.md"
  if [[ -n "$(ts_info expiry)" ]]; then
    echo
    warn "IMPORTANT : la connexion du mini PC expire le $(ts_info expiry)."
    warn "Pour ne pas perdre l'accès en voyage : https://login.tailscale.com/admin/machines"
    warn "→ « $REMOTE_NAME » → menu ⋯ → « Disable key expiry »."
  fi
  echo
  ;;

status)
  if ! command -v tailscale >/dev/null; then
    warn "Accès à distance non configuré (Tailscale n'est pas installé)"
    exit 0
  fi
  require_connected
  published=0
  for entry in "${APPS[@]}"; do
    IFS='|' read -r _ name port _ <<<"$entry"
    if [[ "$(serve_owner "$(https_port "$port")")" != "ours" ]]; then
      warn "$name : non publié"
    elif check_https "$(https_port "$port")" /health; then
      log "$name : en ligne"; published=1
    else
      warn "$name : publié mais ne répond pas"; published=1
    fi
  done
  [[ $published -eq 0 ]] || print_addresses
  if [[ "$(serve_owner "$PUBLIC_SHARES_PORT")" == "ours" ]]; then
    warn "Liens de partage du Cloud ouverts à Internet : https://${TS_NAME}:${PUBLIC_SHARES_PORT}/s/…"
  else
    log "Rien n'est visible sur Internet"
  fi
  [[ -z "$(ts_info expiry)" ]] || warn "La connexion du mini PC expire le $(ts_info expiry) (à désactiver : voir docs/acces-distance.md)"
  ;;

off)
  remote_off
  [[ -z "$PUBLIC_SHARE_URL" ]] || set_public_share_url ""
  refresh_family_links
  log "Accès à distance coupé. Digomis reste accessible à la maison."
  echo "  Tailscale reste installé et connecté. Pour le déconnecter aussi : sudo tailscale down"
  ;;

public-on)
  require_connected
  [[ "$(serve_owner "$PUBLIC_SHARES_PORT")" != "other" ]] || error "Le port $PUBLIC_SHARES_PORT sert déjà à autre chose dans Tailscale."
  echo
  echo -e "  ${BOLD}Ce qui sera visible sur Internet :${NC} uniquement les pages des liens de partage du"
  echo    "  Cloud (/s/…). Toute personne ayant un lien pourra télécharger son contenu, y compris"
  echo    "  avec les liens déjà créés. Le portail, vos fichiers et les autres applis restent privés."
  echo
  read -r -p "  Ouvrir les liens de partage à Internet ? [o/N] " answer
  [[ "$answer" =~ ^[oOyY] ]] || { warn "Abandon, rien n'a été modifié."; exit 0; }
  warn "Si Tailscale demande d'activer Funnel, ouvrez le lien affiché et acceptez."
  # Seulement ces chemins : tout le reste répond « introuvable ».
  for path in "${PUBLIC_SHARES_PATHS[@]}"; do
    tailscale funnel --bg --yes --https="$PUBLIC_SHARES_PORT" --set-path="$path" "http://127.0.0.1:4200${path}"
  done
  set_public_share_url "https://${TS_NAME}:${PUBLIC_SHARES_PORT}"
  log "Les liens de partage du Cloud s'ouvrent maintenant de partout :"
  echo "    ${PUBLIC_SHARE_URL}/s/…"
  echo "  L'adresse peut mettre jusqu'à 10 minutes à être connue d'Internet."
  echo "  Recopiez les liens depuis le Cloud → Partages : leur adresse a changé."
  ;;

public-off)
  if command -v tailscale >/dev/null && [[ "$(serve_owner "$PUBLIC_SHARES_PORT")" == "ours" ]]; then
    tailscale funnel --yes --https="$PUBLIC_SHARES_PORT" off >/dev/null
  fi
  set_public_share_url ""
  log "Plus rien n'est visible sur Internet"
  ;;
esac
