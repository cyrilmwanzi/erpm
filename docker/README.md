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

All Compose manifests avoid binding host ports (`ports:`) to prevent conflicts with existing proxies or services on the host and connect to the shared `scace-network` bridge network. For `scace-app`, `apps/app/docker-compose.yml`, `docker/docker-compose.app.yml`, and `docker/docker-compose.full.yml` include a standalone **Traefik v3** reverse proxy (`scace-traefik`) configured with **Let's Encrypt** automatic SSL (with ports `80` and `443` exposed internally on `scace-network` only):

| Service | Container Name | Internal Target | Purpose |
| :--- | :--- | :--- | :--- |
| **Proxy (SSL)** | `scace-traefik` | `http://traefik:80` / `https://traefik:443` | Standalone Reverse Proxy & Let's Encrypt TLS |
| **API** | `scace-api` | `http://api:3000` | REST / Fastify API & Health |
| **ERP App** | `scace-app` | `http://app:3000` | TanStack Start ERP Web App (`[org-slug].app.scace.io`) |
| **Auth** | `scace-auth` | `http://auth:3001` | TanStack Start Auth Portal |
| **Docs** | `scace-docs` | `http://docs:3000` | Developer Docs & API Spec |
| **POS Web** | `scace-pos` | `http://pos:3000` | Web Point-of-Sale Terminal |
| **Postgres** | `scace-postgres` | `postgres:5432` | PostgreSQL 18 Database |
| **Redis** | `scace-redis` | `redis:6379` | Redis 7 Cache & Queue |
| **RustFS** | `scace-rustfs` | `http://rustfs:9000` | S3-Compatible Object Store |
| **Temporal** | `scace-temporal` | `temporal:7233` | Temporal Orchestration |
| **Temporal UI** | `scace-temporal-ui` | `http://temporal-ui:8080` | Temporal Web Console |
| **CustomerMates** | `scace-customermates` | `http://customermates:4000` | Single-Instance CRM (`customermates` profile) |

### Standalone Let's Encrypt SSL & Wildcard Subdomain Routing (`[org-slug].app.scace.io`)

`apps/app/docker-compose.yml`, `docker/docker-compose.app.yml`, and `docker/docker-compose.full.yml` are fully self-contained and deploy cleanly on any Docker host—whether or not another Traefik/proxy instance is already running:

1. **DNS Records**:
   - Point both `app.scace.io` (apex) and `*.app.scace.io` (wildcard) A/AAAA records to your host IP.
2. **Automatic Let's Encrypt Wildcard Certificates**:
   - Because Let's Encrypt requires **DNS-01** validation for wildcard certificates (`*.app.scace.io`), set these variables in root `.env`:
     - `ACME_EMAIL` — your Let's Encrypt registration email.
     - `ACME_DNS_PROVIDER` — Traefik DNS provider code (default: `cloudflare`).
     - Provider credentials in `.env` (for example, `CF_DNS_API_TOKEN=...` for Cloudflare DNS).
     - Optional: set `ACME_CA_SERVER=https://acme-staging-v02.api.letsencrypt.org/directory` while testing.
   - Traefik requests a single wildcard certificate covering `app.scace.io` and `*.app.scace.io`, stores it in the persistent `scace_letsencrypt_data` volume, and redirects HTTP (`:80`) to HTTPS (`:443`).
3. **Zero Host Port Conflicts**:
   - `scace-traefik` uses `expose:` (`80` and `443`) rather than host `ports:`, so deploying alongside an existing host Traefik/reverse proxy will not trigger port allocation errors.
   - If the host already runs Traefik, attach it to `scace-network` to pick up `scace-app`'s Traefik labels directly, or publish ports `80`/`443` for `scace-traefik` in a local compose override if no host proxy exists.
4. **Customizing Routing & Proxy Settings**:
   - `TENANT_APP_DOMAIN` (default: `app.scace.io`)
   - `TRAEFIK_ENABLE` (default: `true`)
   - `TRAEFIK_NETWORK` (default: `scace-network`)
   - `TRAEFIK_ENTRYPOINT` (default: `websecure`)
   - `TRAEFIK_CERTRESOLVER` (default: `letsencrypt`; set to `letsencrypt-http` for single-host HTTP-01 without wildcard DNS, or leave empty behind an external TLS terminator)
   - `SCACE_NETWORK` (default: `scace-network`)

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
