#!/bin/sh
set -e

echo "Starting Scace application container..."

read_runtime_env() {
  node -e '
    const fs = require("node:fs");
    const path = require("node:path");
    const key = process.argv[1];
    const fallback = process.argv[2] ?? "";
    const direct = process.env[key];
    if (typeof direct === "string" && direct.trim() !== "") {
      process.stdout.write(direct.trim());
      process.exit(0);
    }
    const candidates = [
      process.env.ENV_FILE,
      process.env.SCACE_ENV_FILE,
      path.resolve(process.cwd(), ".env"),
      "/app/.env",
    ].filter((v) => typeof v === "string" && v.trim() !== "");
    for (const filePath of candidates) {
      if (!fs.existsSync(filePath)) continue;
      const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const idx = line.indexOf("=");
        if (idx <= 0) continue;
        const k = line.slice(0, idx).trim();
        if (k !== key) continue;
        let v = line.slice(idx + 1).trim();
        if ((v.startsWith("\"") && v.endsWith("\"")) || (v.startsWith("\x27") && v.endsWith("\x27"))) {
          v = v.slice(1, -1);
        }
        if (v.trim() !== "") {
          process.stdout.write(v.trim());
          process.exit(0);
        }
      }
    }
    process.stdout.write(fallback);
  ' "$1" "$2"
}

SKIP_MIGRATIONS="$(read_runtime_env SKIP_DB_MIGRATIONS false)"
EFFECTIVE_DATABASE_URL="$(read_runtime_env DATABASE_URL "")"

if [ "$SKIP_MIGRATIONS" = "true" ]; then
  echo "SKIP_DB_MIGRATIONS=true; skipping Prisma database migrations."
elif [ -n "$EFFECTIVE_DATABASE_URL" ]; then
  MAX_ATTEMPTS="$(read_runtime_env DB_MIGRATION_MAX_ATTEMPTS 5)"
  RETRY_DELAY="$(read_runtime_env DB_MIGRATION_RETRY_DELAY_SECONDS 3)"
  ATTEMPT=1

  echo "Running Prisma database migrations (migrate deploy)..."
  until DATABASE_URL="$EFFECTIVE_DATABASE_URL" ./packages/db/node_modules/.bin/prisma migrate deploy --config packages/db/prisma.config.ts; do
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
