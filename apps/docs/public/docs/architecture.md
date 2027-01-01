# Monorepo Architecture

> Scace is structured as a Bun + Turborepo monorepo separating NestJS API services, Prisma database isolation, typed SDK distribution, and this TanStack Start developer portal.

- Category: Getting Started
- Track: overview
- HTML URL: https://docs.scace.io/docs/architecture
- Markdown URL: https://docs.scace.io/docs/architecture.md
- Full Docs Index: https://docs.scace.io/llms.txt

## System Topology

All packages share TypeScript 7 compiler presets and coordinate builds via Turborepo.

**ARCHITECTURE**

```text
┌────────────────────┐      ┌──────────────────────────┐
│  @scace/docs       │      │  @scace/sdk              │
│  TanStack Start    │      │  Typed ESM + CJS Client  │
│  Guides + Try-It   │      │  723 AST Endpoints       │
└─────────┬──────────┘      └────────────┬─────────────┘
          │ /api/* & /.well-known/*       │ HTTPS / Bearer
          └──────────────┬───────────────┘
                         ▼
          ┌──────────────────────────────┐
          │  @scace/api (NestJS/Fastify) │
          │  Auth · RBAC · Billing Guard │
          │  M-Pesa · Expiry · Reports   │
          └──────┬───────────────┬───────┘
                 │               │
                 ▼               ▼
       ┌─────────────────┐  ┌──────────┐
       │  @scace/db      │  │ Redis 7  │
       │  Prisma 7 + PG  │  │ + RustFS │
       └─────────────────┘  └──────────┘
```

## Workspace Packages

| Package | Role | Key Export / Runtime |
| --- | --- | --- |
| @scace/api | Core NestJS + Fastify REST server | 63 controllers, Better Auth, MCP server, billing enforcement, schedulers |
| @scace/db | Prisma 7 schema, migrations, and isolation client | OrganizationContext, withOrganizationIsolation, organizationPrisma |
| @scace/sdk | Zero-dependency typed client library | createScaceClient, PAT/OAuth2/Bearer auth, sdk.safe() |
| @scace/docs | TanStack Start documentation & Try-It portal | SSR guides, AST API catalog, interactive schema & request runner |

## Docker & Release Containers

Both @scace/api (apps/api/Dockerfile) and @scace/docs (apps/docs/Dockerfile) ship multi-stage Node 22 container builds and are published to GHCR during tagged releases. Use apps/docs/docker-compose.yml to launch the documentation portal alongside the API, PostgreSQL 18, Redis 7, and RustFS.

**BASH**

```bash
docker compose -f apps/docs/docker-compose.yml up --build
```
