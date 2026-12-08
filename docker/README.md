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

### Individual Services (same machine, shared `scace-network`)
`docker-compose.api.yml`, `docker-compose.auth.yml`, and `docker-compose.docs.yml` attach to the shared `${DOCKER_NETWORK:-scace-network}` external network so independently deployed services can communicate by container/service alias (`postgres`, `redis`, `rustfs`, `temporal`, `api`, `auth`, `docs`).

```bash
# 1. Start backing infrastructure first (creates scace-network and initializes RustFS permissions)
docker compose -f docker/docker-compose.infra.yml up -d

# 2. Deploy API, Auth, and Docs stacks separately on the same machine in any order
docker compose -f docker/docker-compose.api.yml up -d
docker compose -f docker/docker-compose.auth.yml up -d
docker compose -f docker/docker-compose.docs.yml up -d
```

If deploying `api`, `auth`, or `docs` against an existing external Docker network (without `docker-compose.infra.yml`), create the network once or set `DOCKER_NETWORK` in `.env`:

```bash
docker network create scace-network
```

