# MCP Authentication & Client Setup

> Scace supports both interactive OAuth 2.1 PKCE discovery (for modern MCP hosts that sign users in through https://auth.scace.io) and Personal Access Tokens (for headless scripts, CI copilots, or clients using custom Bearer headers).

- Category: MCP Server & AI Agents
- Track: mcp
- HTML URL: https://docs.scace.io/docs/mcp-authentication
- Markdown URL: https://docs.scace.io/docs/mcp-authentication.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. OAuth 2.1 PKCE Discovery Endpoints

MCP-compatible OAuth 2.1 clients automatically discover Scace's authorization server metadata when connecting to https://api.scace.io/mcp. When unauthenticated, https://api.scace.io/mcp responds with HTTP 401 and a WWW-Authenticate header pointing to RFC 9728 protected-resource metadata.

- **Recommended MCP OAuth Scopes**: Grant only the permissions the assistant needs: mcp:read mcp:stageDraft (safe read + draft staging), adding mcp:execute mcp:publish mcp:undo or domain scopes such as workShift:read, workShift:write, inventory:read, inventory:transfer only when authorized.
- **Personal Access Tokens (scace_pat_*)**: Generate a PAT under Settings -> Developer Tokens in https://app.scace.io, bind it to a single organizationId, and assign minimal MCP & domain scopes. Rotate or revoke tokens immediately if compromised.

| Discovery Endpoint | Specification | Purpose |
| --- | --- | --- |
| GET https://api.scace.io/.well-known/oauth-protected-resource | RFC 9728 | Advertises authorization_servers and required scopes for api.scace.io/mcp |
| GET https://api.scace.io/.well-known/oauth-authorization-server | RFC 8414 | Returns authorization_endpoint (auth.scace.io/oauth/consent), token_endpoint, and PKCE S256 support |
| POST https://api.scace.io/api/v1/oauth/register | RFC 7591 | Dynamic client registration or manage organization OAuth clients in https://app.scace.io |

## 2. Client Configurations (Claude, Cursor & VS Code)

Add Scace's Streamable HTTP MCP server URL directly in Cursor, VS Code, or Claude Desktop. Replace org_01J9XYZ with your target Organization ID when using multi-organization credentials.

**CURSOR (.cursor/mcp.json)**

```json
{
  "mcpServers": {
    "scace-erp": {
      "url": "https://api.scace.io/mcp",
      "headers": {
        "Authorization": "Bearer ${env:SCACE_PAT}",
        "X-Organization-Id": "org_01J9XYZ"
      }
    }
  }
}
```

**VS CODE (.vscode/mcp.json)**

```json
{
  "inputs": [
    {
      "id": "scace-pat",
      "type": "promptString",
      "description": "Scace Personal Access Token (scace_pat_...)",
      "password": true
    }
  ],
  "servers": {
    "scace-erp": {
      "type": "http",
      "url": "https://api.scace.io/mcp",
      "headers": {
        "Authorization": "Bearer ${input:scace-pat}",
        "X-Organization-Id": "org_01J9XYZ"
      }
    }
  }
}
```

**CLAUDE DESKTOP (claude_desktop_config.json via mcp-remote)**

```json
{
  "mcpServers": {
    "scace-erp": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://api.scace.io/mcp",
        "--header",
        "Authorization: Bearer ${SCACE_PAT}",
        "--header",
        "X-Organization-Id: org_01J9XYZ"
      ]
    }
  }
}
```

## 3. Common Authentication Checks

- If /mcp returns 403 Organization context required, include the X-Organization-Id header or pin the PAT to a single organization.
- If /mcp returns 403 Missing mcp:read permission, ensure your member role and token grantedScopes include mcp:read.
- If tools/list returns an empty or restricted set, check whether an admin has disabled MCP or configured a per-client allowlist under /api/v1/mcp/client-rules.
