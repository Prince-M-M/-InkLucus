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

bold "1/5 Checking settings"
# Ask Docker Compose for the values it actually passes to the containers (handles any .env formatting).
# Only lengths are printed, never the secrets themselves.
CONFIG_ERR=$(mktemp)
if ! CONFIG_JSON=$(docker compose config --format json 2>"$CONFIG_ERR"); then
  warn "Docker Compose can't read the configuration:"; cat "$CONFIG_ERR"; rm -f "$CONFIG_ERR"
  echo "Fix .env with:  nano $APP_DIR/.env   then run this script again."; exit 1
fi
rm -f "$CONFIG_ERR"
CHECK=$(printf '%s' "$CONFIG_JSON" | python3 -c '
import json, re, sys
c = json.load(sys.stdin)["services"]
env = lambda svc: {k: (v or "") for k, v in (c.get(svc, {}).get("environment") or {}).items()}
app, db, caddy = env("app"), env("db"), env("caddy")
problems = []
domain, url = caddy.get("DOMAIN", "").strip(), app.get("APP_URL", "").strip()
if not domain: problems.append("DOMAIN is empty (should be e.g. inklucus.com)")
if not url.startswith("https://"): problems.append(f"APP_URL must start with https:// (now: {url!r})")
elif domain and url.rstrip("/") != "https://" + domain: problems.append(f"APP_URL ({url}) should be exactly https://{domain}, or logins and forms will fail")
for name, value, minimum in (("SESSION_SECRET", app.get("SESSION_SECRET", ""), 32), ("CRON_SECRET", app.get("CRON_SECRET", ""), 16), ("POSTGRES_PASSWORD", db.get("POSTGRES_PASSWORD", ""), 12)):
    v = value.strip()
    if re.search(r"change-me|dev-only", v, re.I): problems.append(f"{name} is still the example value")
    elif len(v) < minimum: problems.append(f"{name} is {len(v)} characters; it needs at least {minimum}")
    else: print(f"ok {name}: {len(v)} characters")
if app.get("PAYMENTS_DEV_MODE", "").strip().lower() == "true": problems.append("PAYMENTS_DEV_MODE=true is not allowed in production")
if not app.get("SMTP_HOST", "").strip(): print("note Email (SMTP_HOST) is not set, so password-reset emails cannot be sent. See README > Email. Meanwhile admins can use Admin > Users > Create reset link.")
for p in problems: print("problem " + p)
print("domain " + domain)
')
DOMAIN=$(printf '%s\n' "$CHECK" | sed -n 's/^domain //p')
printf '%s\n' "$CHECK" | sed -n 's/^ok /  ✓ /p'
problems=0
while IFS= read -r line; do warn "$line"; problems=1; done < <(printf '%s\n' "$CHECK" | sed -n 's/^problem //p')
if [ "$problems" = 1 ]; then
  echo "Fix the lines above with:  nano $APP_DIR/.env   then run this script again."
  echo "To create a new secret:    openssl rand -base64 48"
  exit 1
fi
ok "Settings look right for https://$DOMAIN"
printf '%s\n' "$CHECK" | sed -n 's/^note //p' | while IFS= read -r line; do warn "$line"; done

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
  docker compose exec app node scripts/users.cjs create-admin --email "$ADMIN_EMAIL" --name "${ADMIN_NAME:-Admin}" </dev/tty \
    || warn "Admin not created. Run later:  docker compose exec app node scripts/users.cjs create-admin --email $ADMIN_EMAIL --name \"${ADMIN_NAME:-Admin}\""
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
