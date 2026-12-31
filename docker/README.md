# Scace Docker Compose Deployment Suite

Deploy individual Scace applications or the full platform using pre-built container images from GitHub Container Registry (`ghcr.io`) and the unified root `.env` file.

## Compose Files

- `docker-compose.full.yml` — Full stack (PostgreSQL 18, Redis 7, RustFS, API, Auth, Docs, POS Web, Production Web, ERP App, plus optional `temporal`, `worker`, and `customermates` profiles with dedicated `customermates-postgres`).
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

### Generating Secrets

Generate strong, unique random values for every secret and encryption key before starting production containers. Pick whichever runtime you already have installed:

#### Using `openssl` (Linux / macOS)

```bash
# 32-byte base64 secret (recommended for BETTER_AUTH_SECRET, *_ENCRYPTION_KEY, CUSTOMERMATES_SECRET_BOX_KEY)
openssl rand -base64 32

# 64-character hex secret (recommended for JWTs, webhook secrets, provisioning API keys)
openssl rand -hex 32

# Strong database or object storage password
openssl rand -base64 24 | tr -d '/+='
```

#### Using Node.js

```bash
# 32-byte base64 secret
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"

# 64-character hex secret
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

#### Using Bun

```bash
# 32-byte base64 secret
bun -e "console.log(Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'))"

# 64-character hex secret
bun -e "console.log(Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex'))"
```

#### One-Shot Script (Populate Empty Secrets in `.env`)

This script generates cryptographically secure values for Scace and CustomerMates secrets in `.env` **without overwriting** keys that already have a value:

```bash
set_if_empty() {
  key="$1"
  val="$2"
  if grep -qE "^${key}=$" .env; then
    sed -i.bak "s|^${key}=.*|${key}=${val}|" .env && rm -f .env.bak
  elif ! grep -qE "^${key}=" .env; then
    printf '\n%s=%s\n' "$key" "$val" >> .env
  fi
}

# Core infrastructure & authentication
set_if_empty POSTGRES_PASSWORD "$(openssl rand -base64 24 | tr -d '/+=')"
set_if_empty RUSTFS_SECRET_KEY "$(openssl rand -base64 24 | tr -d '/+=')"
set_if_empty BETTER_AUTH_SECRET "$(openssl rand -base64 32)"
set_if_empty CUSTOMER_AUTH_JWT_SECRET "$(openssl rand -hex 32)"

# Dedicated domain-separated AES-256-GCM encryption keys
set_if_empty AUTH_TOKEN_ENCRYPTION_KEY "$(openssl rand -base64 32)"
set_if_empty BILLING_ENCRYPTION_KEY "$(openssl rand -base64 32)"
set_if_empty CRM_ENCRYPTION_KEY "$(openssl rand -base64 32)"
set_if_empty PAYMENTS_ENCRYPTION_KEY "$(openssl rand -base64 32)"
set_if_empty COMMUNICATION_WEBHOOK_ENCRYPTION_KEY "$(openssl rand -base64 32)"

# CustomerMates CRM (optional --profile customermates)
set_if_empty CUSTOMERMATES_POSTGRES_PASSWORD "$(openssl rand -base64 24 | tr -d '/+=')"
set_if_empty CUSTOMERMATES_BETTER_AUTH_SECRET "$(openssl rand -base64 32)"
set_if_empty CUSTOMERMATES_SECRET_BOX_KEY "$(openssl rand -base64 32)"
set_if_empty CUSTOMERMATES_PROVISIONING_API_KEY "$(openssl rand -hex 32)"
set_if_empty CUSTOMERMATES_WEBHOOK_SECRET "$(openssl rand -hex 32)"
```

| Secret Variable | Recommended Format | Purpose |
| :--- | :--- | :--- |
| `BETTER_AUTH_SECRET` | 32+ bytes base64 | Better Auth session signing & fallback key derivation |
| `CUSTOMER_AUTH_JWT_SECRET` | 64-char hex | Customer portal JWT signing secret |
| `AUTH_TOKEN_ENCRYPTION_KEY` | 32 bytes base64 | Encrypts stored OAuth/SSO tokens (AES-256-GCM) |
| `BILLING_ENCRYPTION_KEY` | 32 bytes base64 | Encrypts platform billing provider credentials |
| `CRM_ENCRYPTION_KEY` | 32 bytes base64 | Encrypts CustomerMates API keys & webhook secrets |
| `PAYMENTS_ENCRYPTION_KEY` | 32 bytes base64 | Encrypts M-Pesa Daraja credentials |
| `COMMUNICATION_WEBHOOK_ENCRYPTION_KEY` | 32 bytes base64 | Encrypts outbound webhook signing secrets |
| `CUSTOMERMATES_BETTER_AUTH_SECRET` | 32+ bytes base64 | CustomerMates session signing secret |
| `CUSTOMERMATES_SECRET_BOX_KEY` | 32 bytes base64 | CustomerMates encrypted secret box key |
| `CUSTOMERMATES_PROVISIONING_API_KEY` | 64-char hex | Shared master key between Scace API & CustomerMates provisioning |
| `CUSTOMERMATES_WEBHOOK_SECRET` | 64-char hex | HMAC-SHA256 secret verifying inbound CRM webhooks |

> **Note:** Keep `*_ENCRYPTION_KEY` values backed up securely. Rotating or losing an encryption key makes previously stored encrypted credentials unreadable until re-entered.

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

With the shared single-instance CustomerMates CRM service and its dedicated PostgreSQL 16 database enabled (set `CRM_ALLOW_PRIVATE_URLS=true`, `CUSTOMERMATES_BASE_URL=http://customermates:4000`, and the `CUSTOMERMATES_*` secrets in `.env`):
```bash
# Single full-stack command (includes customermates-postgres & full env wiring)
docker compose -f docker/docker-compose.full.yml --profile customermates up -d

# Or layered infra + API only
docker compose -f docker/docker-compose.infra.yml -f docker/docker-compose.api.yml --profile customermates up -d
```

For full walkthroughs (platform auto-provisioning, custom overrides, webhooks, and SDK examples), see the **CustomerMates CRM** guide in the Docs portal (`/docs/customermates-crm`).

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

### Same-Host Checklist (Split Compose Files)

When deploying apps as separate Compose projects on a **single machine**, pre-create the shared bridge network once so Docker does not warn about project-label conflicts:

```bash
docker network create scace-network
```

Inside the same host, services discover each other via Docker DNS aliases (`http://api:3000`, `http://auth:3001`, `http://postgres:5432`, `http://redis:6379`, `http://rustfs:9000`, `http://customermates:4000`). Leave `SCACE_API_URL=http://api:3000` for SSR/server-side proxying and set `SCACE_PUBLIC_API_URL=https://api.yourdomain.com` for browsers. When `SCACE_PUBLIC_API_URL` is unset and `SCACE_API_URL` resolves to an internal Docker hostname, every frontend server (`app`, `auth`, `docs`, `pos`, `production`) keeps `http://api:3000` strictly server-side and returns the public request origin (honoring `X-Forwarded-Proto` and `X-Forwarded-Host`) to browsers so internal hostnames are never leaked.

### Multi-Server Scaling (Traefik / Dokploy / Coolify)

When spreading Scace across multiple VPS hosts or scaling horizontally behind Traefik, Dokploy, or Coolify:

1. **Separate internal vs. public URLs**
   - `SCACE_API_URL` — Server-side / SSR target (private VPC URL such as `http://10.0.1.10:3000`, or `https://api.yourdomain.com` if hosts only communicate over public TLS).
   - `SCACE_PUBLIC_API_URL` — Public HTTPS API origin returned to browsers (e.g. `https://api.yourdomain.com`).
   - `RUSTFS_PUBLIC_ENDPOINT` — Public S3/presigned URL origin for browser uploads/downloads when `RUSTFS_ENDPOINT` points at a private address.
   - `SCACE_WEBHOOK_BASE_URL` — Reachable API webhook URL for remote CustomerMates instances (e.g. `https://api.yourdomain.com/api/v1/crm/webhooks`).
2. **Scale API replicas & Temporal workers safely**
   - Run `prisma migrate deploy` from a single primary API instance (default `SKIP_DB_MIGRATIONS=false`).
   - Set `SKIP_DB_MIGRATIONS=true` on extra API replicas and dedicated worker nodes so they do not race on startup migrations.
   - Set `TEMPORAL_EMBEDDED_WORKER_ENABLED=false` on API replicas when running dedicated worker containers:
     ```bash
     # Remote worker host (points at shared Postgres, Redis, RustFS, and Temporal via .env)
     SKIP_DB_MIGRATIONS=true docker compose -f docker/docker-compose.api.yml --profile worker up -d --no-deps worker
     ```
3. **Configure cross-origin & SSO settings across custom domains**
   - `CORS_ALLOWED_ORIGINS` — Include every deployed frontend origin (`https://app.yourdomain.com,https://auth.yourdomain.com,https://docs.yourdomain.com,https://pos.yourdomain.com,https://production.yourdomain.com`).
   - `AUTH_ALLOWED_REDIRECT_ORIGINS` — Match the same list of allowed OAuth/SSO callback origins.
   - `POS_APP_URL` and `PRODUCTION_APP_URL` — Explicit origins for POS Web and Production Web when not using default `*.scace.io` domains.
   - `AUTH_COOKIE_DOMAIN` — Optional shared parent domain (e.g. `.yourdomain.com`) when all apps share a custom apex domain.
4. **Verify proxy forwarded headers**
   - Ensure Traefik / Dokploy / Coolify forwards `Host`, `X-Forwarded-Host`, `X-Forwarded-Proto`, and `X-Forwarded-For`. The Fastify API runs with `trustProxy: true`, and all frontend `server.mjs` proxies forward `x-forwarded-host` / `x-forwarded-proto` and strip upstream `content-length`.

### Smoke Test Script

Run `scripts/verify-docker-network.sh` to validate Compose manifests, same-host container DNS connectivity, `/runtime-config.json` hostname safety, and CORS preflight headers:

```bash
# Validate all Compose files only
./scripts/verify-docker-network.sh --mode compose

# Check same-host containers on scace-network (add --customermates if enabled)
./scripts/verify-docker-network.sh --mode same-host

# Check live multi-server / reverse-proxy deployment
./scripts/verify-docker-network.sh --mode multi-server \
  --api https://api.yourdomain.com \
  --app https://app.yourdomain.com \
  --auth https://auth.yourdomain.com \
  --docs https://docs.yourdomain.com \
  --pos https://pos.yourdomain.com \
  --production https://production.yourdomain.com
```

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
- **CustomerMates CRM (`--profile customermates` in `docker-compose.infra.yml`)**: starts a dedicated PostgreSQL 16 database (`scace-customermates-postgres`) and sets `APP_MODE=self-hosted`, `DATABASE_URL`, `WORKFLOW_POSTGRES_URL`, `BASE_URL`, `BETTER_AUTH_SECRET`, `SECRET_BOX_KEY`, Resend email settings (`RESEND_API_KEY` / `RESEND_OPERATOR_EMAIL`), and optional S3/RustFS file storage variables. Set `CUSTOMERMATES_BETTER_AUTH_SECRET` (32+ chars), `CUSTOMERMATES_SECRET_BOX_KEY`, `CUSTOMERMATES_POSTGRES_PASSWORD`, `CUSTOMERMATES_PUBLIC_URL`, `CUSTOMERMATES_BASE_URL=http://customermates:4000`, `CUSTOMERMATES_PROVISIONING_API_KEY`, `CUSTOMERMATES_WEBHOOK_SECRET`, and `CRM_ALLOW_PRIVATE_URLS=true` in `.env` before starting. For transactional sign-in magic links, ensure `CUSTOMERMATES_RESEND_OPERATOR_EMAIL` (or `RESEND_FROM_EMAIL`) is a bare email address (e.g. `crm@yourdomain.com` or `noreply@yourdomain.com`) without a display name or `<>` brackets, as CustomerMates automatically wraps it in `Customermates <email>`.
- **Production Email (Resend)** in `scace-api` and `scace-worker`: pass `RESEND_API_KEY` and a verified-domain `RESEND_FROM_EMAIL` via root `.env` or Compose `environment:` variables. Both `docker-compose.api.yml` and `docker-compose.full.yml` forward these variables to API and worker containers.
- Explicit `-e` / Compose `environment:` variables take precedence over `.env` files, and blank `KEY=` lines in `.env` fall back cleanly to defaults.
