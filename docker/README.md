# Scace Docker Compose Deployment Suite

Deploy individual Scace applications or the full platform using pre-built container images from GitHub Container Registry (`ghcr.io`) and the unified root `.env` file.

## Compose Files

- `docker-compose.full.yml` — Full stack (PostgreSQL 18, Redis 7, RustFS, API, Auth, Docs, plus optional `temporal` and `worker` profiles).
- `docker-compose.infra.yml` — Backing infrastructure only (PostgreSQL 18, Redis 7, RustFS, optional Temporal).
- `docker-compose.api.yml` — Standalone Scace API service (automatically runs `prisma migrate deploy` on boot via `docker-entrypoint.sh`).
- `docker-compose.auth.yml` — Standalone Scace Auth portal (`@scace/auth`).
- `docker-compose.docs.yml` — Standalone Scace Docs & API Reference portal (`@scace/docs`).

## Configuration

All applications and Compose files share the single `.env` file at the repository root:

```bash
cp .env.example .env
```

Pin a specific release version or override the GHCR namespace:

```bash
SCACE_VERSION=1.1.0 docker compose -f docker/docker-compose.full.yml up -d
```

## Usage Examples

Run commands from the repository root so Docker Compose automatically picks up `.env` (or pass `--env-file .env`):

### Full System
```bash
docker compose -f docker/docker-compose.full.yml up -d
```

With Temporal workflow server and worker enabled:
```bash
TEMPORAL_ENABLED=true docker compose -f docker/docker-compose.full.yml --profile temporal --profile worker up -d
```

### Individual Services (using external DB/API or combined with `docker-compose.infra.yml`)
```bash
# Infrastructure + API only
docker compose -f docker/docker-compose.infra.yml -f docker/docker-compose.api.yml up -d

# Auth portal only (set SCACE_API_URL in root .env)
docker compose -f docker/docker-compose.auth.yml up -d

# Docs portal only (set SCACE_API_URL in root .env)
docker compose -f docker/docker-compose.docs.yml up -d
```

## Runtime Customization on Pre-built GHCR Images

All pre-built images (`scace-api`, `scace-auth`, `scace-docs`) load environment variables at container startup rather than baking them at build time:

- **Direct `docker run` with flags or `--env-file`**:
  ```bash
  docker run --rm --env-file .env -p 3001:3001 ghcr.io/cyrilmwanzi/scace-auth:latest
  ```
- **Mounted `.env` file** (`/app/.env` or custom `ENV_FILE=/config/.env`):
  ```bash
  docker run --rm -v "$(pwd)/.env:/app/.env:ro" -p 3002:3000 ghcr.io/cyrilmwanzi/scace-api:latest
  ```
- **Browser & SSR runtime settings** in `scace-auth` and `scace-docs` (`SCACE_API_URL`, `SCACE_PUBLIC_API_URL`, `TENANT_APP_DOMAIN`, `CUSTOMER_AUTH_DOMAIN`, `AUTH_ALLOWED_REDIRECT_ORIGINS`) are injected dynamically into SSR HTML and `/runtime-config.json` / `/runtime-config.js` on startup.
- Explicit `-e` / Compose `environment:` variables take precedence over `.env` files, and blank `KEY=` lines in `.env` fall back cleanly to defaults.
