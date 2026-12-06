#!/bin/sh
set -e

echo "Starting Scace application container..."

if [ "${SKIP_DB_MIGRATIONS:-false}" = "true" ]; then
  echo "SKIP_DB_MIGRATIONS=true; skipping Prisma database migrations."
elif [ -n "$DATABASE_URL" ]; then
  MAX_ATTEMPTS="${DB_MIGRATION_MAX_ATTEMPTS:-5}"
  RETRY_DELAY="${DB_MIGRATION_RETRY_DELAY_SECONDS:-3}"
  ATTEMPT=1

  echo "Running Prisma database migrations (migrate deploy)..."
  until ./packages/db/node_modules/.bin/prisma migrate deploy --config packages/db/prisma.config.ts; do
    if [ "$ATTEMPT" -ge "$MAX_ATTEMPTS" ]; then
      echo "ERROR: Database migration failed after ${ATTEMPT} attempt(s)."
      exit 1
    fi
    echo "Migration attempt ${ATTEMPT}/${MAX_ATTEMPTS} failed; retrying in ${RETRY_DELAY}s..."
    ATTEMPT=$((ATTEMPT + 1))
    sleep "$RETRY_DELAY"
  done
  echo "Database migrations completed successfully."
else
  echo "WARNING: DATABASE_URL is not set. Skipping database migrations."
fi

echo "Starting API server..."
exec "$@"
