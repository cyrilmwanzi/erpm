# Scace Enterprise ERP & Workforce Platform - Deployment Guide

This guide covers production deployment architectures, Docker Compose suites, automated database migrations, and unified root environment configuration for the Scace platform.

---

## 1. Architecture Overview

Scace is composed of the following decoupled services:
- **`scace-api`**: NestJS enterprise backend API handling core ERP logic, inventory, multi-organization tenants, billing, M-Pesa payments, and Temporal orchestration workflows. Includes automatic Prisma migration execution on startup.
- **`scace-auth`**: TanStack Start authentication portal (`@scace/auth`) for sign-in, passkeys, multi-factor auth, and organization workspace management.
- **`scace-docs`**: TanStack Start API reference & developer portal (`@scace/docs`).
- **`postgres`**: PostgreSQL 18 relational database.
- **`redis`**: Redis 7 caching and queue engine.
- **`rustfs`**: S3-compatible object storage for organization document and photo attachments.
- **`temporal`** (Optional): Temporal workflow engine and UI for long-running automated enterprise processes.

---

## 2. Unified Root Environment Configuration

Every application (`apps/api`, `apps/auth`, `apps/docs`, `apps/android`, `packages/db`) and every Docker Compose manifest reads directly from the **single `.env` file at the repository root**.

```bash
cp .env.example .env
```

Edit `.env` at the repository root to configure database credentials, secrets (`BETTER_AUTH_SECRET`), domain URLs (`APP_URL`, `AUTH_PORTAL_URL`), `SCACE_VERSION`, and optional third-party integrations.

For production email verification, 6-digit OTPs, password resets, and invitations, set `RESEND_API_KEY` and set `RESEND_FROM_EMAIL` to an address on a domain verified in Resend (for example, `Scace <no-reply@mail.yourdomain.com>`). In `NODE_ENV=production`, missing `RESEND_API_KEY` values fail email delivery rather than silently logging to console, and `onboarding@resend.dev` is restricted by Resend to sandbox testing.

All pre-built GHCR images (`scace-api`, `scace-auth`, `scace-docs`) resolve environment variables dynamically at container boot (via `-e`, `--env-file`, `/app/.env`, or `ENV_FILE=/path/to/.env`), and blank `KEY=` lines automatically fall back to defaults. Browser-facing settings for `scace-auth` and `scace-docs` (`SCACE_API_URL`, `SCACE_PUBLIC_API_URL`, `TENANT_APP_DOMAIN`, `CUSTOMER_AUTH_DOMAIN`) are injected at runtime during SSR and exposed via `/runtime-config.json` and `/runtime-config.js` with no image rebuild required.

---

## 3. Quick Start with Docker Compose (GHCR Images)

Operators can deploy the complete stack or individual components using pre-built container images published to GitHub Container Registry (`ghcr.io/cyrilmwanzi`). Run all commands from the repository root so Docker Compose loads `.env` automatically (or pass `--env-file .env`).

### Step 1: Deploy Full Stack
To launch PostgreSQL, Redis, RustFS, Scace API, Scace Auth, and Scace Docs with healthchecks and automatic database migrations:

```bash
docker compose -f docker/docker-compose.full.yml up -d
```

To deploy a specific pinned release version:

```bash
SCACE_VERSION=1.1.0 docker compose -f docker/docker-compose.full.yml up -d
```

### Step 2: Verify Deployment
Check service health and container logs:

```bash
docker compose -f docker/docker-compose.full.yml ps
docker compose -f docker/docker-compose.full.yml logs -f api
```

All services connect to `scace-network` without exposing host ports directly. Incoming requests are routed via your reverse proxy (e.g., `https://api.yourdomain.com/api/v1/health` forwarding to `http://api:3000/api/v1/health`).

Internal container health endpoint: `http://api:3000/api/v1/health`

---

## 4. Modular Deployment Options

The `docker/` folder contains dedicated compose files for granular deployments, all wired to the root `.env`:

- **Infrastructure Only**:
  ```bash
  docker compose -f docker/docker-compose.infra.yml up -d
  ```
- **API Service**:
  ```bash
  docker compose -f docker/docker-compose.api.yml up -d
  ```
- **Auth Portal**:
  ```bash
  docker compose -f docker/docker-compose.auth.yml up -d
  ```
- **Docs Portal**:
  ```bash
  docker compose -f docker/docker-compose.docs.yml up -d
  ```
- **ERP Web Application**:
  ```bash
  docker compose -f docker/docker-compose.app.yml up -d
  ```
- **POS Web Terminal**:
  ```bash
  docker compose -f docker/docker-compose.pos.yml up -d
  ```

### Reverse Proxy & Let's Encrypt SSL (`app.scace.io` & `[slug].app.scace.io`)

`apps/app/docker-compose.yml`, `docker/docker-compose.app.yml`, and `docker/docker-compose.full.yml` default to host-managed Traefik/Let's Encrypt (such as **Dokploy** or **Coolify**) and keep the bundled `scace-traefik` service opt-in via `--profile traefik`:

- **Apex Mode (Default, HTTP-01 SSL)**: Base labels match `Host(\`${TENANT_APP_DOMAIN:-app.scace.io}\`)` using the `letsencrypt` HTTP-01 resolver with no wildcard DNS required. Users stay on `app.scace.io` and switch organizations in-place via their session context.
- **Dokploy / Coolify External Network**: Layer `docker/docker-compose.proxy.yml` with `PROXY_NETWORK=dokploy-network` or `PROXY_NETWORK=coolify` to attach `scace-app` to the existing proxy network.
- **Wildcard Subdomains (Opt-In, DNS-01 SSL)**: Layer `docker/docker-compose.wildcard.yml` to enable `[slug].app.scace.io` routing and wildcard TLS (`*.app.scace.io`) via `TRAEFIK_WILDCARD_CERTRESOLVER` (default `letsencrypt-dns`), `ACME_EMAIL`, `ACME_DNS_PROVIDER`, and your DNS API token in root `.env`.
- **Standalone Bundled Traefik**: Pass `--profile traefik` to run `scace-traefik`. It uses `expose:` (`80` and `443`) rather than host `ports:` to avoid port conflicts; publish ports in a local override only when no host proxy exists.

## 5. Automated Database Migrations

- The `scace-api` container includes an entrypoint script (`apps/api/docker-entrypoint.sh`) that automatically checks PostgreSQL connectivity and runs `prisma migrate deploy` prior to starting the NestJS process.
- **Retry Logic**: If the database is starting up concurrently, the entrypoint automatically retries up to 5 times with backoff before failing safely.
- **Manual Migration Command**: Operators can also execute migrations manually via Bun:
  ```bash
  bun run db:migrate:deploy
  bun run db:migrate:status
  ```

---

## 6. CI/CD & Version Tagging

- **Changeset Versioning**: All monorepo packages and apps (`@scace/api`, `@scace/auth`, `@scace/docs`, `@scace/db`, `@scace/sdk`, and `apps/android`) share a unified version configured in `.changeset/config.json` (`"fixed"`).
- **Docker Image Tagging**: GitHub Actions workflows (`.github/workflows/release.yml` for Changesets releases and `.github/workflows/cd.yml` for `v*` release tags) build and push multi-arch images to `ghcr.io` tagged with `:<version>`, `:v<version>`, `:<major>.<minor>`, and `:latest` only on releases. Regular PRs and `main` branch commits only run local smoke builds without pushing.
- **Android APK Releases**: Release workflows automatically compile the Android application (`apps/android`) with matching version numbers and attach the APK to the GitHub Release.
