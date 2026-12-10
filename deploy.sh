#!/usr/bin/env bash

set -Eeuo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BRANCH="${DEPLOY_BRANCH:-main}"
DEPLOY_PULL="${DEPLOY_PULL:-false}"
RELOAD_NGINX="${RELOAD_NGINX:-false}"

cd "$PROJECT_DIR"

COMPOSE=(docker compose)
if [ -f "$PROJECT_DIR/.env.postgres" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$PROJECT_DIR/.env.postgres"
  set +a
  COMPOSE+=(--env-file "$PROJECT_DIR/.env.postgres")
fi

POSTGRES_USER="${POSTGRES_USER:-postgres}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-postgres}"
POSTGRES_DB="${POSTGRES_DB:-restaurant_pos}"

ensure_server_env() {
  if [ ! -f "$PROJECT_DIR/server/.env" ] && [ -f "$PROJECT_DIR/server/.env.example" ]; then
    echo "==> Creating server/.env from server/.env.example"
    cp "$PROJECT_DIR/server/.env.example" "$PROJECT_DIR/server/.env"
    if command -v openssl >/dev/null 2>&1; then
      SECRET="$(openssl rand -hex 32)"
      sed -i.bak "s|replace-with-a-strong-random-secret|${SECRET}|g" "$PROJECT_DIR/server/.env" && rm -f "$PROJECT_DIR/server/.env.bak"
    fi
  fi
}

wait_for_postgres() {
  echo "==> Waiting for PostgreSQL"
  for _ in {1..30}; do
    if docker exec digit-pos-postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done

  echo "PostgreSQL did not become healthy in time."
  exit 1
}

sync_postgres_password() {
  echo "==> Synchronizing PostgreSQL credentials"
  docker exec -i \
    -e DB_USER="$POSTGRES_USER" \
    -e DB_PASS="$POSTGRES_PASSWORD" \
    -e DB_NAME="$POSTGRES_DB" \
    digit-pos-postgres \
    sh -lc 'psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 -v db_user="$DB_USER" -v db_pass="$DB_PASS" <<SQL
SELECT format('\''ALTER USER %I WITH PASSWORD %L'\'', :'\''db_user'\'', :'\''db_pass'\'') \gexec
SQL'
}

if [ "$DEPLOY_PULL" = "true" ]; then
  echo "==> Pulling latest changes from origin/$BRANCH"
  git fetch origin "+${BRANCH}:refs/remotes/origin/${BRANCH}"
  git reset --hard "origin/$BRANCH"
fi

ensure_server_env

echo "==> Starting PostgreSQL"
"${COMPOSE[@]}" up -d postgres
wait_for_postgres
sync_postgres_password

echo "==> Backing up PostgreSQL"
mkdir -p "$PROJECT_DIR/backups"
BACKUP_FILE="$PROJECT_DIR/backups/restaurant_pos_$(date +%Y%m%d_%H%M%S).sql"
docker exec digit-pos-postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" > "$BACKUP_FILE"

if [ ! -s "$BACKUP_FILE" ]; then
  echo "Database backup failed or produced an empty file."
  exit 1
fi

echo "==> Building backend & frontend containers"
"${COMPOSE[@]}" build backend frontend

echo "==> Running database migrations & sync"
"${COMPOSE[@]}" run --rm backend npm run db:migrate
"${COMPOSE[@]}" run --rm backend npm run production:db:sync

echo "==> Starting application containers"
"${COMPOSE[@]}" up -d --no-deps backend frontend

echo "==> Waiting for health checks"
for _ in {1..20}; do
  if curl --fail --silent http://127.0.0.1:5500/api/health >/dev/null && curl --fail --silent http://127.0.0.1:3005 >/dev/null; then
    break
  fi
  sleep 2
done

curl --fail --silent --show-error http://127.0.0.1:5500/api/health >/dev/null
curl --fail --silent --show-error http://127.0.0.1:3005 >/dev/null

if [ "$RELOAD_NGINX" = "true" ] && command -v nginx >/dev/null 2>&1; then
  echo "==> Reloading Nginx"
  sudo nginx -t
  sudo systemctl reload nginx
fi

echo "Deployment completed successfully."
echo "Frontend: http://127.0.0.1:3005"
echo "Backend:  http://127.0.0.1:5500/api/health"
echo "Backup:   $BACKUP_FILE"
