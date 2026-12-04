#!/usr/bin/env bash
# InkLucus server update (run from the project folder on the VPS, as root or the deploy user):
#
#   bash scripts/update-server.sh
#
# Follows the README "Updating to a new version" steps, then:
#   1. checks .env for the settings that break logins (APP_URL / DOMAIN),
#   2. rebuilds and restarts the app (database migrations run automatically),
#   3. lists the accounts that exist and lets you create or reset your admin login,
#   4. imports the books in content/books (safe to repeat; existing books are skipped),
#   5. checks the site answers over HTTPS.
set -euo pipefail

cd "$(dirname "$0")/.."
APP_DIR=$(pwd)
bold() { printf '\n\033[1m== %s ==\033[0m\n' "$1"; }
warn() { printf '\033[33m! %s\033[0m\n' "$1"; }
ok() { printf '\033[32m✓ %s\033[0m\n' "$1"; }

[ -f docker-compose.yml ] || { echo "Run this from the InkLucus folder (where docker-compose.yml is)."; exit 1; }
[ -f .env ] || { echo "No .env file here. Follow README step 5 first (cp .env.production.example .env)."; exit 1; }
command -v docker >/dev/null || { echo "Docker is not installed. Follow README step 3."; exit 1; }

envval() { { grep -E "^$1=" .env || true; } | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }

bold "1/5 Checking settings in .env"
DOMAIN=$(envval DOMAIN); APP_URL=$(envval APP_URL)
problems=0
[ -n "$DOMAIN" ] || { warn "DOMAIN is empty (should be e.g. inklucus.com)"; problems=1; }
case "$APP_URL" in https://*) ;; *) warn "APP_URL must start with https:// (now: '$APP_URL')"; problems=1 ;; esac
if [ -n "$DOMAIN" ] && [ "$APP_URL" != "https://$DOMAIN" ]; then
  warn "APP_URL ($APP_URL) should be exactly https://$DOMAIN, or logins and forms will fail."; problems=1
fi
for k in SESSION_SECRET CRON_SECRET POSTGRES_PASSWORD; do
  v=$(envval $k); { [ ${#v} -ge 32 ] && ! echo "$v" | grep -qiE 'change-me|dev-only'; } || { warn "$k is missing, too short or still the example value"; problems=1; }
done
grep -qE '^PAYMENTS_DEV_MODE=true' .env && { warn "PAYMENTS_DEV_MODE=true is not allowed in production"; problems=1; }
if [ "$problems" = 1 ]; then
  echo "Fix the lines above with:  nano $APP_DIR/.env   then run this script again."
  exit 1
fi
ok "Settings look right for https://$DOMAIN"

bold "2/5 Getting the latest code and rebuilding (takes a few minutes)"
OWNER=$(stat -c %U .)
as_owner() { if [ "$(id -un)" != "$OWNER" ] && command -v sudo >/dev/null; then sudo -u "$OWNER" "$@"; else "$@"; fi; }
as_owner git pull --ff-only || warn "git pull failed (see above). Continuing with the code already here."
docker compose up -d --build
printf 'Waiting for the app to start'
for i in $(seq 1 60); do
  cid=$(docker compose ps -q app)
  state=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo starting)
  [ "$state" = healthy ] && break
  printf '.'; sleep 5
done
echo
if [ "$state" != healthy ]; then
  warn "The app did not become healthy. Last log lines:"; docker compose logs --tail 40 app; exit 1
fi
ok "App is running"
docker image prune -f >/dev/null 2>&1 || true

bold "3/5 Accounts"
docker compose exec -T app node scripts/users.cjs list
echo "Production starts empty: the demo logins from the README (reader@example.com etc.) only exist on a development computer."
read -rp "Your admin email (press Enter to skip): " ADMIN_EMAIL </dev/tty
if [ -n "$ADMIN_EMAIL" ]; then
  read -rp "Your name: " ADMIN_NAME </dev/tty
  echo "Choose the password you will log in with (it is not shown while you type)."
  docker compose exec app node scripts/users.cjs create-admin --email "$ADMIN_EMAIL" --name "${ADMIN_NAME:-Admin}" </dev/tty
fi

bold "4/5 Importing books from content/books"
ls content/books/*.json 2>/dev/null | sed 's|content/books/|  - |'
read -rp "Email for the author account that will own these books (press Enter to skip): " AUTHOR_EMAIL </dev/tty
if [ -n "$AUTHOR_EMAIL" ]; then
  EDITOR_ARG=()
  [ -n "${ADMIN_EMAIL:-}" ] && EDITOR_ARG=(--editor-email "$ADMIN_EMAIL")
  docker compose exec -T app node scripts/import-books.cjs --author-email "$AUTHOR_EMAIL" --author-name "Anotida Mandemwa" "${EDITOR_ARG[@]}"
  echo "To let the author log in, set a password:  docker compose exec app node scripts/users.cjs set-password --email $AUTHOR_EMAIL"
fi

bold "5/5 Checking https://$DOMAIN"
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "https://$DOMAIN/") || code=000
if [ "$code" = 200 ]; then ok "https://$DOMAIN answers (HTTP 200)"; else
  warn "https://$DOMAIN answered HTTP $code. Check DNS (nslookup $DOMAIN) and: docker compose logs caddy"
fi
echo
ok "Done. Log in at https://$DOMAIN/login"
echo "Forgot a password later?  docker compose exec app node scripts/users.cjs set-password --email you@example.com"
