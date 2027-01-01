# System Overview

> Scace is a modular, multi-organization ERP platform built on NestJS (Fastify), Prisma 7, PostgreSQL 18, Redis 7, and Better Auth Organizations. Every endpoint enforces strict organization data isolation, role- and scope-based access control, and subscription entitlements.

- Category: Getting Started
- Track: overview
- HTML URL: https://docs.scace.io/docs/overview
- Markdown URL: https://docs.scace.io/docs/overview.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Core Platform Capabilities

The Scace API exposes 723 typed endpoints across 63 NestJS controllers covering catalog management, multi-location inventory with automated FEFO expiry tracking, procurement and vendor bills, manufacturing batches, POS and B2B order fulfillment, M-Pesa Daraja payments, MCP agent governance, scheduled reporting, communication webhooks, and organization billing.

- **Organization Isolation**: Every organization-scoped route binds AsyncLocalStorage OrganizationContext and filters all Prisma queries automatically by the verified active organizationId.
- **Unified Auth & Tokens**: Supports Better Auth browser sessions, Personal Access Tokens (scace_pat_*), OAuth2 client credentials, PKCE, RFC 8628 Device Flow, and Enterprise SAML/OIDC SSO.
- **Automated SDK & Docs**: Both @scace/sdk and this documentation portal extract route signatures, Zod schemas, and permissions directly from controller TypeScript ASTs so reference docs never drift.

## Service Entry Points

| Surface | Base Path / Port | Purpose |
| --- | --- | --- |
| API Root & Discovery | GET /api/v1/health | PostgreSQL, Redis, and RustFS storage readiness checks |
| Better Auth | /api/auth/* | Email sign-up/sign-in, email verification, and organization switching |
| Domain REST API | /api/v1/* | Organization-scoped ERP, billing, M-Pesa, reporting, and storage APIs |
| OIDC / OAuth2 | /.well-known/openid-configuration | OpenID discovery, JWKS public keys, authorize, token, and device endpoints |
