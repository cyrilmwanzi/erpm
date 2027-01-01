# MCP Streamable HTTP (JSON-RPC 2.0) API Reference

> Scace REST API namespace `sdk.mcpProtocol` (Organization & Governance) — 3 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.mcpProtocol`
- HTML URL: https://docs.scace.io/api/mcpProtocol
- Markdown URL: https://docs.scace.io/api/mcpProtocol.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/` | `sdk.mcpProtocol.getServerSummary` | organization |
| DELETE | `/` | `sdk.mcpProtocol.terminateSession` | organization |
| POST | `/` | `sdk.mcpProtocol.handleJsonRpc` | organization |

## GET /

### Get Server Summary

- SDK Method: `sdk.mcpProtocol.getServerSummary`
- Auth Mode: `organization`
- Required Permissions: `mcp:[read]`
- Controller: `McpProtocolController` (`apps/api/src/mcp/mcp-protocol.controller.ts`)

#### Response Type

```ts
string | { protocol: string; protocolVersion: string; transport: string; endpoints: { streamableHttp: string; rpcAlias: string; }; serverInfo: { name: string; version: string; }; organizationId: string; effectiveExecutionMode: "APPROVAL_REQUIRED" | "DIRECT_ALLOWED" | "DRAFT_ONLY" | "READ_ONLY"; effectiveDraftOnly: boolean; availableToolCount: number; }
```

#### TypeScript SDK Example

```ts
const result = await sdk.mcpProtocol.getServerSummary();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## DELETE /

### Terminate Session

- SDK Method: `sdk.mcpProtocol.terminateSession`
- Auth Mode: `organization`
- Required Permissions: `mcp:[read]`
- Controller: `McpProtocolController` (`apps/api/src/mcp/mcp-protocol.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `terminated` | `boolean` | yes | - |
| `sessionId` | `string` | yes | nullable |
| `organizationId` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcpProtocol.terminateSession();
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /

### Handle Json Rpc

- SDK Method: `sdk.mcpProtocol.handleJsonRpc`
- Auth Mode: `organization`
- Controller: `McpProtocolController` (`apps/api/src/mcp/mcp-protocol.controller.ts`)

#### Request Body

`unknown`

#### Response Type

```ts
undefined | Record<string, unknown>[] | Record<string, unknown>
```

#### TypeScript SDK Example

```ts
const result = await sdk.mcpProtocol.handleJsonRpc();
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```
