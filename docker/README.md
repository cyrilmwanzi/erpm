# Scace Docker Compose Deployment Suite

Deploy individual Scace applications or the full platform using pre-built container images from GitHub Container Registry (`ghcr.io`).

## Compose Files

- `docker-compose.full.yml` — Full stack (PostgreSQL 18, Redis 7, RustFS, API, Auth, Docs, plus optional `temporal` and `worker` profiles).
- `docker-compose.infra.yml` — Backing infrastructure only (PostgreSQL 18, Redis 7, RustFS, optional Temporal).
- `docker-compose.api.yml` — Standalone Scace API service (automatically runs `prisma migrate deploy` on boot via `docker-entrypoint.sh`).
- `docker-compose.auth.yml` — Standalone Scace Auth portal (`@scace/auth`).
- `docker-compose.docs.yml` — Standalone Scace Docs & API Reference portal (`@scace/docs`).

## Configuration

Copy `docker/.env.example` to `docker/.env` (or pass `--env-file`) and adjust values as needed:

```bash
cp docker/.env.example docker/.env
```

Pin a specific release version or override the GHCR namespace:

```bash
SCACE_VERSION=1.1.0 docker compose --env-file docker/.env -f docker/docker-compose.full.yml up -d
```

## Usage Examples

### Full System
```bash
docker compose --env-file docker/.env -f docker/docker-compose.full.yml up -d
```

With Temporal workflow server and worker enabled:
```bash
TEMPORAL_ENABLED=true docker compose --env-file docker/.env -f docker/docker-compose.full.yml --profile temporal --profile worker up -d
```

### Individual Services (using external DB/API or combined with `docker-compose.infra.yml`)
```bash
# Infrastructure + API only
docker compose --env-file docker/.env -f docker/docker-compose.infra.yml -f docker/docker-compose.api.yml up -d

# Auth portal only (set SCACE_API_URL in .env)
docker compose --env-file docker/.env -f docker/docker-compose.auth.yml up -d

# Docs portal only (set SCACE_API_URL in .env)
docker compose --env-file docker/.env -f docker/docker-compose.docs.yml up -d
```
