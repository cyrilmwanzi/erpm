# Scace Docker Compose Deployment Suite

Deploy individual Scace applications or the full platform using pre-built container images from GitHub Container Registry (`ghcr.io`) and the unified root `.env` file.

## Compose Files

- `docker-compose.full.yml` — Full stack (PostgreSQL 18, Redis 7, RustFS, API, Auth, Docs, POS Web, ERP App, plus optional `temporal` and `worker` profiles).
- `docker-compose.infra.yml` — Backing infrastructure only (PostgreSQL 18, Redis 7, RustFS, optional Temporal, optional CustomerMates).
- `docker-compose.api.yml` — Standalone Scace API service (automatically runs `prisma migrate deploy` on boot via `apps/api/docker-entrypoint.sh`).
- `docker-compose.app.yml` — Standalone Scace ERP web application (`scace-app`).
- `docker-compose.auth.yml` — Standalone Scace Auth portal (`@scace/auth`).
- `docker-compose.docs.yml` — Standalone Scace Docs & API Reference portal (`@scace/docs`).
- `docker-compose.pos.yml` — Standalone Scace POS Web terminal (`scace-pos`).
- `docker-compose.production.yml` — Standalone Scace Production web app (`scace-production`).
- `docker-compose.proxy.yml` — Optional overlay attaching `scace-app` to an existing external host proxy network (e.g., `dokploy-network` or `coolify`).
- `docker-compose.wildcard.yml` — Optional overlay enabling wildcard `*.app.scace.io` routing and DNS-01 Let's Encrypt TLS certificates.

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

# Infrastructure + CustomerMates CRM
docker compose -f docker/docker-compose.infra.yml --profile customermates up -d

# Auth portal only (set SCACE_API_URL in root .env)
docker compose -f docker/docker-compose.auth.yml up -d

# Docs portal only (set SCACE_API_URL in root .env)
docker compose -f docker/docker-compose.docs.yml up -d

# ERP web application only (set SCACE_PUBLIC_API_URL / SCACE_AUTH_URL in root .env)
docker compose -f docker/docker-compose.app.yml up -d

# POS web terminal only (set SCACE_PUBLIC_API_URL / SCACE_AUTH_PORTAL_URL in root .env)
docker compose -f docker/docker-compose.pos.yml up -d

# Production web app only (set SCACE_PUBLIC_API_URL / SCACE_AUTH_PORTAL_URL in root .env)
docker compose -f docker/docker-compose.production.yml up -d
```

## Reverse Proxy Routing & Network Architecture

All Compose manifests avoid binding host ports (`ports:`) to prevent conflicts with existing proxies or services on the host and connect to the shared `scace-network` bridge network. `apps/app/docker-compose.yml`, `docker/docker-compose.app.yml`, and `docker/docker-compose.full.yml` configure standard Traefik container labels and Let's Encrypt SSL (`letsencrypt` certresolver) to work directly with the host server's existing Traefik instance (or PaaS proxies like **Dokploy** / **Coolify**).

| Service | Container Name | Internal Target | Purpose |
| :--- | :--- | :--- | :--- |
| **API** | `scace-api` | `http://api:3000` | REST / Fastify API & Health |
| **ERP App** | `scace-app` | `http://app:3000` | TanStack Start ERP Web App (`app.scace.io` & `[slug].app.scace.io`) |
| **Auth** | `scace-auth` | `http://auth:3001` | TanStack Start Auth Portal |
| **Docs** | `scace-docs` | `http://docs:3000` | Developer Docs & API Spec |
| **POS Web** | `scace-pos` | `http://pos:3000` | Web Point-of-Sale Terminal |
| **Production** | `scace-production` | `http://production:3000` | Production Web Application (`production.scace.io`) |
| **Postgres** | `scace-postgres` | `postgres:5432` | PostgreSQL 18 Database |
| **Redis** | `scace-redis` | `redis:6379` | Redis 7 Cache & Queue |
| **RustFS** | `scace-rustfs` | `http://rustfs:9000` | S3-Compatible Object Store |
| **Temporal** | `scace-temporal` | `temporal:7233` | Temporal Orchestration |
| **Temporal UI** | `scace-temporal-ui` | `http://temporal-ui:8080` | Temporal Web Console |
| **CustomerMates DB** | `scace-customermates-postgres` | `customermates-postgres:5432` | Dedicated PostgreSQL 16 DB (`customermates` profile) |
| **CustomerMates** | `scace-customermates` | `http://customermates:4000` | Single-Instance CRM (`customermates` profile) |

### Dual-Mode Organization Context (`app.scace.io` & `[slug].app.scace.io`)

`scace-app` supports both deployment modes seamlessly using the same container image:

- **Apex mode (`app.scace.io`)** — Default routing uses HTTP-01 Let's Encrypt on `Host(`${TENANT_APP_DOMAIN:-app.scace.io}`)` with no wildcard DNS required. Users stay on `app.scace.io` and switch organizations in-place using their session's active organization context (for both cookie SSO and OAuth2 sessions).
- **Subdomain mode (`[slug].app.scace.io`)** — Add `docker/docker-compose.wildcard.yml` to match tenant subdomains and issue a wildcard certificate via DNS-01. Subdomain requests remain strictly scoped to the subdomain's organization slug.

### Deployment Modes

1. **Host Traefik / PaaS (Dokploy / Coolify / Standalone Traefik)**:
   - Attach `scace-app` to your host Traefik Docker network (e.g., `traefik-public`, `dokploy-network`, or `coolify`) using `docker/docker-compose.proxy.yml`:
     ```bash
     # Attach to host Traefik network
     TRAEFIK_NETWORK=traefik-public docker compose -f docker/docker-compose.app.yml -f docker/docker-compose.proxy.yml up -d

     # Dokploy (default PROXY_NETWORK=dokploy-network)
     PROXY_NETWORK=dokploy-network docker compose -f docker/docker-compose.app.yml -f docker/docker-compose.proxy.yml up -d

     # Coolify (external network named coolify)
     PROXY_NETWORK=coolify docker compose -f docker/docker-compose.app.yml -f docker/docker-compose.proxy.yml up -d
     ```
   - Set `TRAEFIK_CERTRESOLVER` to match the resolver defined in your host Traefik configuration (default: `letsencrypt`).
2. **Optional Wildcard Subdomains (`*.app.scace.io`, DNS-01 SSL)**:
   - Layer `docker/docker-compose.wildcard.yml`:
     ```bash
     docker compose -f docker/docker-compose.app.yml -f docker/docker-compose.proxy.yml -f docker/docker-compose.wildcard.yml up -d
     ```
   - Point both `app.scace.io` and `*.app.scace.io` DNS records to your host IP.
   - Override the wildcard resolver name with `TRAEFIK_WILDCARD_CERTRESOLVER` (defaults to `TRAEFIK_CERTRESOLVER`, then `letsencrypt-dns`).
3. **Routing & Proxy Environment Variables**:
   - `TENANT_APP_DOMAIN` (default: `app.scace.io`)
   - `TRAEFIK_ENABLE` (default: `true`)
   - `TRAEFIK_NETWORK` (default: `PROXY_NETWORK`, then `scace-network`)
   - `TRAEFIK_ENTRYPOINT` (default: `websecure`)
   - `TRAEFIK_CERTRESOLVER` (default: `letsencrypt` — Let's Encrypt certificate resolver)
   - `TRAEFIK_WILDCARD_CERTRESOLVER` (default: `TRAEFIK_CERTRESOLVER`, then `letsencrypt-dns` — DNS-01 wildcard resolver)
   - `PROXY_NETWORK` (default: `dokploy-network`)
   - `SCACE_NETWORK` (default: `scace-network`)

## Runtime Customization on Pre-built GHCR Images

All pre-built images (`scace-api`, `scace-app`, `scace-auth`, `scace-docs`, `scace-pos`, `scace-production`) load environment variables at container startup rather than baking them at build time:

- **Direct `docker run` with flags or `--env-file` attached to a network**:
  ```bash
  docker run --rm --network scace-network --env-file .env ghcr.io/cyrilmwanzi/scace-auth:latest
  ```
- **Mounted `.env` file** (`/app/.env` or custom `ENV_FILE=/config/.env`):
  ```bash
  docker run --rm --network scace-network -v "$(pwd)/.env:/app/.env:ro" ghcr.io/cyrilmwanzi/scace-api:latest
  ```
- **Browser & SSR runtime settings** in `scace-app`, `scace-auth`, `scace-docs`, `scace-pos`, and `scace-production` (`SCACE_API_URL`, `SCACE_PUBLIC_API_URL`, `SCACE_AUTH_URL`, `SCACE_AUTH_PORTAL_URL`, `SCACE_OAUTH_CLIENT_ID`, `TENANT_APP_DOMAIN`, `CUSTOMER_AUTH_DOMAIN`, `AUTH_ALLOWED_REDIRECT_ORIGINS`) are injected dynamically into HTML and `/runtime-config.json` / `/runtime-config.js` on startup.
- **CustomerMates CRM (`--profile customermates` in `docker-compose.infra.yml`)**: starts a dedicated PostgreSQL 16 database (`scace-customermates-postgres`) and sets `APP_MODE=self-hosted`, `DATABASE_URL`, `WORKFLOW_POSTGRES_URL`, `BASE_URL`, `BETTER_AUTH_SECRET`, `SECRET_BOX_KEY`, Resend email settings (`RESEND_API_KEY` / `RESEND_OPERATOR_EMAIL`), and optional S3/RustFS file storage variables. Set `CUSTOMERMATES_BETTER_AUTH_SECRET` (32+ chars), `CUSTOMERMATES_SECRET_BOX_KEY`, `CUSTOMERMATES_POSTGRES_PASSWORD`, `CUSTOMERMATES_PUBLIC_URL`, `CUSTOMERMATES_BASE_URL=http://customermates:4000`, `CUSTOMERMATES_PROVISIONING_API_KEY`, `CUSTOMERMATES_WEBHOOK_SECRET`, and `CRM_ALLOW_PRIVATE_URLS=true` in `.env` before starting.
- **Production Email (Resend)** in `scace-api` and `scace-worker`: pass `RESEND_API_KEY` and a verified-domain `RESEND_FROM_EMAIL` via root `.env` or Compose `environment:` variables. Both `docker-compose.api.yml` and `docker-compose.full.yml` forward these variables to API and worker containers.
- Explicit `-e` / Compose `environment:` variables take precedence over `.env` files, and blank `KEY=` lines in `.env` fall back cleanly to defaults.
