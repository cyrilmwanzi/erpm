# Authentication

> Scace unifies interactive browser authentication, developer tokens, machine-to-machine OAuth2 clients, and hardware POS/kiosk devices under a single authorization pipeline.

- Category: API
- Track: api
- HTML URL: https://docs.scace.io/docs/authentication
- Markdown URL: https://docs.scace.io/docs/authentication.md
- Full Docs Index: https://docs.scace.io/llms.txt

## Supported Authentication Channels

- **Better Auth Sessions (Cookie or Bearer)**: Interactive user sign-in via email/password or social SSO. Requires emailVerified === true before accessing any organization resource.
- **Personal Access Tokens (scace_pat_*)**: User-owned developer credentials hashed with SHA-256 at rest and optionally bound to an explicit organizationId and grantedScopes list.
- **OAuth2 Access Tokens**: Issued via client_credentials, Authorization Code + PKCE, or Device Authorization Grant (RFC 8628) using RS256/HS256 JWTs verifiable against /.well-known/jwks.json.
- **System Admin Governance**: Routes under /api/v1/system/billing require a verified human user with PlatformRole.SYSTEM_ADMIN (seeded via SYSTEM_ADMIN_EMAILS); service principals are blocked.

## Effective Permission Resolution

When authenticating with a PAT or OAuth2 token, effective permissions equal the intersection of the caller's organization role (owner, admin, manager, member, viewer) and the token's grantedScopes.

**TYPESCRIPT SDK**

```typescript
const permissions = await sdk.organizations.getPermissions();
console.log(permissions.role, permissions.permissions);
```
