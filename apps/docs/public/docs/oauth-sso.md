# OAuth2, Devices & SSO

> In addition to browser sessions and PATs, Scace operates a built-in OAuth2 & OIDC authorization server alongside organization-level Enterprise SSO.

- Category: Security & Authentication
- Track: api
- HTML URL: https://docs.scace.io/docs/oauth-sso
- Markdown URL: https://docs.scace.io/docs/oauth-sso.md
- Full Docs Index: https://docs.scace.io/llms.txt

## OAuth2 & Device Grants

- Client Credentials (M2M) with client_secret or asymmetric private_key_jwt assertions
- Authorization Code + PKCE (S256) for native mobile or external web apps
- RFC 8628 Device Authorization Grant with admin approval for POS terminals and warehouse scanners
- Token Introspection (/api/v1/oauth/introspect) and Revocation (/api/v1/oauth/revoke)

## Organization Enterprise SSO

Owners and admins can configure per-organization Google Workspace, Microsoft Entra ID, Okta, or generic OIDC providers under /api/v1/auth/sso/config with email domain restrictions and automatic role provisioning.
