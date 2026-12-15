# Scace Docker Compose Deployment Suite

Deploy individual Scace applications or the full platform using pre-built container images from GitHub Container Registry (`ghcr.io`) and the unified root `.env` file.

## Compose Files

- `docker-compose.full.yml` — Full stack (PostgreSQL 18, Redis 7, RustFS, API, Auth, Docs, POS Web, ERP App, plus optional `temporal` and `worker` profiles).
- `docker-compose.infra.yml` — Backing infrastructure only (PostgreSQL 18, Redis 7, RustFS, optional Temporal).
- `docker-compose.api.yml` — Standalone Scace API service (automatically runs `prisma migrate deploy` on boot via `apps/api/docker-entrypoint.sh`).
- `docker-compose.app.yml` — Standalone Scace ERP web application (`scace-app`).
- `docker-compose.auth.yml` — Standalone Scace Auth portal (`@scace/auth`).
- `docker-compose.docs.yml` — Standalone Scace Docs & API Reference portal (`@scace/docs`).
- `docker-compose.pos.yml` — Standalone Scace POS Web terminal (`scace-pos`).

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

With the shared single-instance CustomerMates CRM service enabled (`CRM_ALLOW_PRIVATE_URLS=true` and `CUSTOMERMATES_BASE_URL=http://customermates:4000` in `.env`):
```bash
docker compose -f docker/docker-compose.full.yml --profile customermates up -d
```

### Individual Services (using external DB/API or combined with `docker-compose.infra.yml`)
```bash
# Infrastructure + API only
docker compose -f docker/docker-compose.infra.yml -f docker/docker-compose.api.yml up -d

# Auth portal only (set SCACE_API_URL in root .env)
docker compose -f docker/docker-compose.auth.yml up -d

# Docs portal only (set SCACE_API_URL in root .env)
docker compose -f docker/docker-compose.docs.yml up -d

# ERP web application only (set SCACE_PUBLIC_API_URL / SCACE_AUTH_URL in root .env)
docker compose -f docker/docker-compose.app.yml up -d

# POS web terminal only (set SCACE_PUBLIC_API_URL / SCACE_AUTH_PORTAL_URL in root .env)
docker compose -f docker/docker-compose.pos.yml up -d
```

## Reverse Proxy Routing & Network Architecture

All Compose manifests have host port bindings (`ports:`) omitted to prevent direct host port exposure. All services connect to the shared `scace-network` bridge network for ingress routing via a reverse proxy (such as Nginx, Traefik, Caddy, or Envoy):

| Service | Container Name | Internal Target | Purpose |
| :--- | :--- | :--- | :--- |
| **API** | `scace-api` | `http://api:3000` | REST / Fastify API & Health |
| **ERP App** | `scace-app` | `http://app:3000` | TanStack Start ERP Web App |
| **Auth** | `scace-auth` | `http://auth:3001` | TanStack Start Auth Portal |
| **Docs** | `scace-docs` | `http://docs:3000` | Developer Docs & API Spec |
| **POS Web** | `scace-pos` | `http://pos:3000` | Web Point-of-Sale Terminal |
| **Postgres** | `scace-postgres` | `postgres:5432` | PostgreSQL 18 Database |
| **Redis** | `scace-redis` | `redis:6379` | Redis 7 Cache & Queue |
| **RustFS** | `scace-rustfs` | `http://rustfs:9000` | S3-Compatible Object Store |
| **Temporal** | `scace-temporal` | `temporal:7233` | Temporal Orchestration |
| **Temporal UI** | `scace-temporal-ui` | `http://temporal-ui:8080` | Temporal Web Console |
| **CustomerMates** | `scace-customermates` | `http://customermates:4000` | Single-Instance CRM (`customermates` profile) |

Attach your reverse proxy container to `scace-network` (or run it on the host with container IP routing) to route domain names to these services without binding host ports.

### Traefik Multi-Tenant Wildcard Routing (`[slug].app.scace.io`)

Both `docker-compose.app.yml`, `apps/app/docker-compose.yml`, and `docker-compose.full.yml` include Traefik labels on `scace-app` so both the apex domain (`app.scace.io`) and tenant subdomains (`*.app.scace.io`) route to `scace-app:3000` with a single wildcard TLS certificate (`tls.domains[0].sans=*.app.scace.io`). You can customize the defaults via root `.env`:

- `TENANT_APP_DOMAIN` (default: `app.scace.io`)
- `TRAEFIK_ENABLE` (default: `true`)
- `TRAEFIK_NETWORK` (default: `dokploy-network`)
- `TRAEFIK_ENTRYPOINT` (default: `websecure`)
- `TRAEFIK_CERTRESOLVER` (default: `letsencrypt`; set empty if using a static wildcard TLS certificate)
- `DOKPLOY_NETWORK` (default: `dokploy-network`)
- `SCACE_NETWORK` (default: `scace-network`)

### Deploying to Dokploy (Latest v0.7.0+)

The Scace compose manifests (`docker/docker-compose.app.yml`, `apps/app/docker-compose.yml`, and `docker/docker-compose.full.yml`) deploy cleanly on the latest Dokploy:

1. **Automatic Traefik Integration**:
   - The app service connects to both `scace-network` (for internal communication with `api`) and `dokploy-network` (where Dokploy's Traefik reverse proxy listens).
   - Traefik routing defaults to `dokploy-network` (`TRAEFIK_NETWORK=dokploy-network`).
2. **Wildcard & Tenant Subdomain Routing (`[slug].app.scace.io`)**:
   - The Traefik v3 router rule `Host(`${TENANT_APP_DOMAIN:-app.scace.io}`) || HostRegexp(`^[a-z0-9-]+\\.${TENANT_APP_DOMAIN:-app.scace.io}$$`)` routes both apex (`app.scace.io`) and all tenant subdomains (`*.app.scace.io`) cleanly with no manual router reconfigurations required.
   - Let's Encrypt certificates automatically cover both apex and wildcard SAN (`*.app.scace.io`) using Dokploy's `letsencrypt` certresolver.
3. **Flexible Compose Path**:
   - In Dokploy, create a new service under **Compose** -> **Docker Compose**.
   - Point your **Compose Path** to `docker/docker-compose.app.yml` (for standalone ERP app) or `docker/docker-compose.full.yml` (for the full platform stack).
   - Enter your variables in Dokploy's **Environment** tab; Docker Compose loads them automatically from both `.env` (Dokploy working dir) and repository root.
4. **Clean Health Checks**:
   - Containers expose internal port `3000` (`expose: - "3000"`) without requiring host port bindings.
   - The lightweight `/healthz` endpoint responds immediately with `status: "ok"`, ensuring Dokploy's Traefik marks the container healthy on startup without 502/404 timeouts.

## Runtime Customization on Pre-built GHCR Images

All pre-built images (`scace-api`, `scace-app`, `scace-auth`, `scace-docs`, `scace-pos`) load environment variables at container startup rather than baking them at build time:

- **Direct `docker run` with flags or `--env-file` attached to a network**:
  ```bash
  docker run --rm --network scace-network --env-file .env ghcr.io/cyrilmwanzi/scace-auth:latest
  ```
- **Mounted `.env` file** (`/app/.env` or custom `ENV_FILE=/config/.env`):
  ```bash
  docker run --rm --network scace-network -v "$(pwd)/.env:/app/.env:ro" ghcr.io/cyrilmwanzi/scace-api:latest
  ```
- **Browser & SSR runtime settings** in `scace-app`, `scace-auth`, `scace-docs`, and `scace-pos` (`SCACE_API_URL`, `SCACE_PUBLIC_API_URL`, `SCACE_AUTH_URL`, `SCACE_AUTH_PORTAL_URL`, `SCACE_OAUTH_CLIENT_ID`, `TENANT_APP_DOMAIN`, `CUSTOMER_AUTH_DOMAIN`, `AUTH_ALLOWED_REDIRECT_ORIGINS`) are injected dynamically into HTML and `/runtime-config.json` / `/runtime-config.js` on startup.
- **Production Email (Resend)** in `scace-api` and `scace-worker`: pass `RESEND_API_KEY` and a verified-domain `RESEND_FROM_EMAIL` via root `.env` or Compose `environment:` variables. Both `docker-compose.api.yml` and `docker-compose.full.yml` forward these variables to API and worker containers.
- Explicit `-e` / Compose `environment:` variables take precedence over `.env` files, and blank `KEY=` lines in `.env` fall back cleanly to defaults.
