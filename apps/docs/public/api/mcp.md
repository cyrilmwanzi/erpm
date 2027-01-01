# MCP Security, Drafts & Undo API Reference

> Scace REST API namespace `sdk.mcp` (Organization & Governance) — 12 endpoints.

- Base URL: https://api.scace.io
- SDK Namespace: `sdk.mcp`
- HTML URL: https://docs.scace.io/api/mcp
- Markdown URL: https://docs.scace.io/api/mcp.md
- OpenAPI 3.1 Spec: https://docs.scace.io/openapi.json
- Full Docs Index: https://docs.scace.io/llms.txt

## Endpoints Summary

| Method | Path | SDK Method | Auth |
| --- | --- | --- | --- |
| GET | `/api/v1/mcp/policy` | `sdk.mcp.getPolicy` | organization |
| PUT | `/api/v1/mcp/policy` | `sdk.mcp.upsertPolicy` | organization |
| GET | `/api/v1/mcp/client-rules` | `sdk.mcp.listClientRules` | organization |
| PUT | `/api/v1/mcp/client-rules` | `sdk.mcp.upsertClientRule` | organization |
| DELETE | `/api/v1/mcp/client-rules/:ruleId` | `sdk.mcp.deleteClientRule` | organization |
| GET | `/api/v1/mcp/tools` | `sdk.mcp.listTools` | organization |
| GET | `/api/v1/mcp/actions` | `sdk.mcp.listActions` | organization |
| GET | `/api/v1/mcp/actions/:actionId` | `sdk.mcp.getAction` | organization |
| POST | `/api/v1/mcp/tools/:toolName/call` | `sdk.mcp.callTool` | organization |
| POST | `/api/v1/mcp/actions/:actionId/review` | `sdk.mcp.reviewDraftAction` | organization |
| POST | `/api/v1/mcp/actions/:actionId/publish` | `sdk.mcp.publishDraftAction` | organization |
| POST | `/api/v1/mcp/actions/:actionId/undo` | `sdk.mcp.undoAction` | organization |

## GET /api/v1/mcp/policy

### Get Policy

- SDK Method: `sdk.mcp.getPolicy`
- Auth Mode: `organization`
- Required Permissions: `mcp:[read]`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `mcpEnabled` | `boolean` | yes | - |
| `defaultExecutionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `requireHumanApprovalForPublish` | `boolean` | yes | - |
| `requireHumanApprovalForUndo` | `boolean` | yes | - |
| `allowServicePrincipalDirectExecute` | `boolean` | yes | - |
| `allowDraftStagedActions` | `boolean` | yes | - |
| `deniedTools` | `string[]` | yes | - |
| `highRiskTools` | `string[]` | yes | - |
| `maxBatchSize` | `number` | yes | - |
| `draftTtlHours` | `number` | yes | - |
| `logReadTools` | `boolean` | yes | - |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |
| `} \| { id` | `null` | yes | nullable |
| `organizationId` | `string` | yes | - |
| `mcpEnabled` | `boolean` | yes | - |
| `defaultExecutionMode` | `"APPROVAL_REQUIRED"` | yes | - |
| `requireHumanApprovalForPublish` | `boolean` | yes | - |
| `requireHumanApprovalForUndo` | `boolean` | yes | - |
| `allowServicePrincipalDirectExecute` | `boolean` | yes | - |
| `allowDraftStagedActions` | `boolean` | yes | - |
| `deniedTools` | `string[]` | yes | - |
| `highRiskTools` | `string[]` | yes | - |
| `maxBatchSize` | `number` | yes | - |
| `draftTtlHours` | `number` | yes | - |
| `logReadTools` | `boolean` | yes | - |
| `updatedByUserId` | `null` | yes | nullable |
| `createdAt` | `null` | yes | nullable |
| `updatedAt` | `null` | yes | nullable |
| `isDefaultFallback` | `boolean` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.getPolicy();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/mcp/policy" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/mcp/policy

### Upsert Policy

- SDK Method: `sdk.mcp.upsertPolicy`
- Auth Mode: `organization`
- Required Permissions: `mcp:[configure]`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `mcpEnabled` | `boolean` | no | - |
| `defaultExecutionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | no | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `requireHumanApprovalForPublish` | `boolean` | no | - |
| `requireHumanApprovalForUndo` | `boolean` | no | - |
| `allowServicePrincipalDirectExecute` | `boolean` | no | - |
| `allowDraftStagedActions` | `boolean` | no | - |
| `deniedTools` | `string[]` | no | - |
| `highRiskTools` | `string[]` | no | - |
| `maxBatchSize` | `number` | no | - |
| `draftTtlHours` | `number` | no | - |
| `logReadTools` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `mcpEnabled` | `boolean` | yes | - |
| `defaultExecutionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `requireHumanApprovalForPublish` | `boolean` | yes | - |
| `requireHumanApprovalForUndo` | `boolean` | yes | - |
| `allowServicePrincipalDirectExecute` | `boolean` | yes | - |
| `allowDraftStagedActions` | `boolean` | yes | - |
| `deniedTools` | `string[]` | yes | - |
| `highRiskTools` | `string[]` | yes | - |
| `maxBatchSize` | `number` | yes | - |
| `draftTtlHours` | `number` | yes | - |
| `logReadTools` | `boolean` | yes | - |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.upsertPolicy({
  "mcpEnabled": true,
  "defaultExecutionMode": "APPROVAL_REQUIRED",
  "requireHumanApprovalForPublish": true,
  "requireHumanApprovalForUndo": true,
  "allowServicePrincipalDirectExecute": true
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/mcp/policy" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "mcpEnabled": true,
  "defaultExecutionMode": "APPROVAL_REQUIRED",
  "requireHumanApprovalForPublish": true,
  "requireHumanApprovalForUndo": true,
  "allowServicePrincipalDirectExecute": true
}'
```

## GET /api/v1/mcp/client-rules

### List Client Rules

- SDK Method: `sdk.mcp.listClientRules`
- Auth Mode: `organization`
- Required Permissions: `mcp:[read]`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `principalType` | `"OAUTH_CLIENT" \| "PAT"` | no | enum: OAUTH_CLIENT, PAT |
| `isActive` | `"false" \| "true"` | no | enum: false, true |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `(({ oauthClient: null \| { clientId: string; clientType: JsonValue; id: string; name: string; status: JsonValue; }; pat: null \| { id: stri...` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.listClientRules({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/mcp/client-rules" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## PUT /api/v1/mcp/client-rules

### Upsert Client Rule

- SDK Method: `sdk.mcp.upsertClientRule`
- Auth Mode: `organization`
- Required Permissions: `mcp:[configure]`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `principalType` | `"OAUTH_CLIENT" \| "PAT"` | yes | enum: OAUTH_CLIENT, PAT |
| `oauthClientId` | `string` | no | nullable |
| `patId` | `string` | no | nullable |
| `isActive` | `boolean` | no | - |
| `executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | no | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `draftOnly` | `boolean` | no | - |
| `allowedTools` | `string[]` | no | - |
| `deniedTools` | `string[]` | no | - |
| `requireApprovalForTools` | `string[]` | no | - |
| `maxBatchSize` | `number` | no | nullable |
| `notes` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `principalType` | `"OAUTH_CLIENT" \| "PAT"` | yes | enum: OAUTH_CLIENT, PAT |
| `oauthClientId` | `string` | yes | nullable |
| `patId` | `string` | yes | nullable |
| `isActive` | `boolean` | yes | - |
| `executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `draftOnly` | `boolean` | yes | - |
| `allowedTools` | `string[]` | yes | - |
| `deniedTools` | `string[]` | yes | - |
| `requireApprovalForTools` | `string[]` | yes | - |
| `maxBatchSize` | `number` | yes | nullable |
| `notes` | `string` | yes | nullable |
| `createdByUserId` | `string` | yes | nullable |
| `updatedByUserId` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.upsertClientRule({
  "principalType": "OAUTH_CLIENT",
  "oauthClientId": "oauthclient_01J9XYZ",
  "patId": "pat_01J9XYZ",
  "isActive": true,
  "executionMode": "APPROVAL_REQUIRED"
});
```

#### cURL Example

```bash
curl -X PUT "https://api.scace.io/api/v1/mcp/client-rules" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "principalType": "OAUTH_CLIENT",
  "oauthClientId": "oauthclient_01J9XYZ",
  "patId": "pat_01J9XYZ",
  "isActive": true,
  "executionMode": "APPROVAL_REQUIRED"
}'
```

## DELETE /api/v1/mcp/client-rules/:ruleId

### Delete Client Rule

- SDK Method: `sdk.mcp.deleteClientRule`
- Auth Mode: `organization`
- Required Permissions: `mcp:[configure]`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `ruleId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `deleted` | `boolean` | yes | - |
| `id` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.deleteClientRule("ruleId");
```

#### cURL Example

```bash
curl -X DELETE "https://api.scace.io/api/v1/mcp/client-rules/{ruleId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/mcp/tools

### List Tools

- SDK Method: `sdk.mcp.listTools`
- Auth Mode: `organization`
- Required Permissions: `mcp:[read]`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `organizationId` | `string` | yes | - |
| `effectiveExecutionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `effectiveDraftOnly` | `boolean` | yes | - |
| `maxBatchSize` | `number` | yes | - |
| `tools` | `({ name: string; title: string; description: string; category: "ATTENDANCE_SWAPS" \| "CATALOG_ITEMS" \| "INVENTORY_TRANSFERS" \| "MANAGER_AP...` | yes | - |
| `tools.name` | `string` | yes | - |
| `tools.title` | `string` | yes | - |
| `tools.description` | `string` | yes | - |
| `tools.category` | `"ATTENDANCE_SWAPS" \| "CATALOG_ITEMS" \| "INVENTORY_TRANSFERS" \| "MANAGER_APPROVALS" \| "MCP_GOVERNANCE" \| "ORGANIZATION" \| "PROCUREMENT" \| ...` | yes | enum: ATTENDANCE_SWAPS, CATALOG_ITEMS, INVENTORY_TRANSFERS, MANAGER_APPROVALS, MCP_GOVERNANCE, ORGANIZATION, PROCUREMENT, SHIFT_SCHEDULING, WORKFORCE, WORKFORCE_LOAD |
| `tools.isMutation` | `boolean` | yes | - |
| `tools.reversible` | `boolean` | yes | - |
| `tools.inputSchema` | `Record<string, unknown>` | yes | - |
| `tools.policyBehavior` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.listTools();
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/mcp/tools" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/mcp/actions

### List Actions

- SDK Method: `sdk.mcp.listActions`
- Auth Mode: `organization`
- Required Permissions: `mcp:[read]`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Query Parameters

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | no | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `toolName` | `string` | no | - |
| `oauthClientId` | `string` | no | - |
| `patId` | `string` | no | - |
| `onlyUndoable` | `"false" \| "true"` | no | enum: false, true |
| `limit` | `number` | no | - |
| `cursor` | `string` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `items` | `({ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" ...` | yes | - |
| `items.id` | `string` | yes | - |
| `items.organizationId` | `string` | yes | - |
| `items.actionNumber` | `string` | yes | - |
| `items.toolName` | `string` | yes | - |
| `items.category` | `string` | yes | - |
| `items.isMutation` | `boolean` | yes | - |
| `items.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `items.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `items.authMethod` | `string` | yes | - |
| `items.actorUserId` | `string` | yes | nullable |
| `items.oauthClientId` | `string` | yes | nullable |
| `items.clientId` | `string` | yes | nullable |
| `items.patId` | `string` | yes | nullable |
| `items.isServicePrincipal` | `boolean` | yes | - |
| `items.inputArgs` | `JsonValue` | yes | - |
| `items.previewSummary` | `JsonValue` | yes | - |
| `items.resultSummary` | `JsonValue` | yes | - |
| `items.targetEntityType` | `string` | yes | nullable |
| `items.targetEntityId` | `string` | yes | nullable |
| `items.targetEntityIds` | `string[]` | yes | - |
| `items.beforeSnapshot` | `JsonValue` | yes | - |
| `items.afterSnapshot` | `JsonValue` | yes | - |
| `items.rollbackStrategy` | `string` | yes | nullable |
| `items.errorMessage` | `string` | yes | nullable |
| `items.parentActionId` | `string` | yes | nullable |
| `items.undoneByActionId` | `string` | yes | nullable |
| `items.reviewedByUserId` | `string` | yes | nullable |
| `items.reviewedAt` | `string` | yes | nullable |
| `items.reviewNote` | `string` | yes | nullable |
| `items.publishedByUserId` | `string` | yes | nullable |
| `items.publishedAt` | `string` | yes | nullable |
| `items.undoneByUserId` | `string` | yes | nullable |
| `items.undoneAt` | `string` | yes | nullable |
| `items.undoReason` | `string` | yes | nullable |
| `items.expiresAt` | `string` | yes | nullable |
| `items.ipAddress` | `string` | yes | nullable |
| `items.createdAt` | `string` | yes | - |
| `items.updatedAt` | `string` | yes | - |
| `nextCursor` | `string` | yes | nullable |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.listActions({});
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/mcp/actions" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## GET /api/v1/mcp/actions/:actionId

### Get Action

- SDK Method: `sdk.mcp.getAction`
- Auth Mode: `organization`
- Required Permissions: `mcp:[read]`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `actionId` | `string` |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | yes | - |
| `organizationId` | `string` | yes | - |
| `actionNumber` | `string` | yes | - |
| `toolName` | `string` | yes | - |
| `category` | `string` | yes | - |
| `isMutation` | `boolean` | yes | - |
| `status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `authMethod` | `string` | yes | - |
| `actorUserId` | `string` | yes | nullable |
| `oauthClientId` | `string` | yes | nullable |
| `clientId` | `string` | yes | nullable |
| `patId` | `string` | yes | nullable |
| `isServicePrincipal` | `boolean` | yes | - |
| `inputArgs` | `JsonValue` | yes | - |
| `previewSummary` | `JsonValue` | yes | - |
| `resultSummary` | `JsonValue` | yes | - |
| `targetEntityType` | `string` | yes | nullable |
| `targetEntityId` | `string` | yes | nullable |
| `targetEntityIds` | `string[]` | yes | - |
| `beforeSnapshot` | `JsonValue` | yes | - |
| `afterSnapshot` | `JsonValue` | yes | - |
| `rollbackStrategy` | `string` | yes | nullable |
| `errorMessage` | `string` | yes | nullable |
| `parentActionId` | `string` | yes | nullable |
| `undoneByActionId` | `string` | yes | nullable |
| `reviewedByUserId` | `string` | yes | nullable |
| `reviewedAt` | `string` | yes | nullable |
| `reviewNote` | `string` | yes | nullable |
| `publishedByUserId` | `string` | yes | nullable |
| `publishedAt` | `string` | yes | nullable |
| `undoneByUserId` | `string` | yes | nullable |
| `undoneAt` | `string` | yes | nullable |
| `undoReason` | `string` | yes | nullable |
| `expiresAt` | `string` | yes | nullable |
| `ipAddress` | `string` | yes | nullable |
| `createdAt` | `string` | yes | - |
| `updatedAt` | `string` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.getAction("actionId");
```

#### cURL Example

```bash
curl -X GET "https://api.scace.io/api/v1/mcp/actions/{actionId}" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID"
```

## POST /api/v1/mcp/tools/:toolName/call

### Call Tool

- SDK Method: `sdk.mcp.callTool`
- Auth Mode: `organization`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `toolName` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `arguments` | `Record<string, unknown>` | no | - |
| `mode` | `"AUTO" \| "DIRECT" \| "DRAFT"` | no | enum: AUTO, DIRECT, DRAFT |
| `note` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `outcome` | `string` | yes | - |
| `toolName` | `string` | yes | - |
| `result` | `{ organizationId: string; principal: { userId: string; role: string; authMethod: "BEARER_SESSION" \| "COOKIE_SESSION" \| "DEVICE_CREDENTIAL...` | yes | - |
| `result.organizationId` | `string` | yes | - |
| `result.principal` | `{ userId: string; role: string; authMethod: "BEARER_SESSION" \| "COOKIE_SESSION" \| "DEVICE_CREDENTIAL" \| "OAUTH2_ACCESS_TOKEN" \| "PAT"; cl...` | yes | - |
| `result.principal.userId` | `string` | yes | - |
| `result.principal.role` | `string` | yes | - |
| `result.principal.authMethod` | `"BEARER_SESSION" \| "COOKIE_SESSION" \| "DEVICE_CREDENTIAL" \| "OAUTH2_ACCESS_TOKEN" \| "PAT"` | yes | enum: BEARER_SESSION, COOKIE_SESSION, DEVICE_CREDENTIAL, OAUTH2_ACCESS_TOKEN, PAT |
| `result.principal.clientId` | `string` | yes | nullable |
| `result.principal.oauthClientId` | `string` | yes | nullable |
| `result.principal.patId` | `string` | yes | nullable |
| `result.principal.isServicePrincipal` | `boolean` | yes | - |
| `result.principal.grantedScopes` | `string[]` | yes | nullable |
| `result.organizationPolicy` | `{ id: string; organizationId: string; mcpEnabled: boolean; defaultExecutionMode: "APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| ...` | yes | - |
| `result.organizationPolicy.id` | `string` | yes | - |
| `result.organizationPolicy.organizationId` | `string` | yes | - |
| `result.organizationPolicy.mcpEnabled` | `boolean` | yes | - |
| `result.organizationPolicy.defaultExecutionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `result.organizationPolicy.requireHumanApprovalForPublish` | `boolean` | yes | - |
| `result.organizationPolicy.requireHumanApprovalForUndo` | `boolean` | yes | - |
| `result.organizationPolicy.allowServicePrincipalDirectExecute` | `boolean` | yes | - |
| `result.organizationPolicy.allowDraftStagedActions` | `boolean` | yes | - |
| `result.organizationPolicy.deniedTools` | `string[]` | yes | - |
| `result.organizationPolicy.highRiskTools` | `string[]` | yes | - |
| `result.organizationPolicy.maxBatchSize` | `number` | yes | - |
| `result.organizationPolicy.draftTtlHours` | `number` | yes | - |
| `result.organizationPolicy.logReadTools` | `boolean` | yes | - |
| `result.organizationPolicy.updatedByUserId` | `string` | yes | nullable |
| `result.organizationPolicy.createdAt` | `string` | yes | - |
| `result.organizationPolicy.updatedAt` | `string` | yes | - |
| `result.organizationPolicy.} \| { id` | `null` | yes | nullable |
| `result.organizationPolicy.organizationId` | `string` | yes | - |
| `result.organizationPolicy.mcpEnabled` | `boolean` | yes | - |
| `result.organizationPolicy.defaultExecutionMode` | `"APPROVAL_REQUIRED"` | yes | - |
| `result.organizationPolicy.requireHumanApprovalForPublish` | `boolean` | yes | - |
| `result.organizationPolicy.requireHumanApprovalForUndo` | `boolean` | yes | - |
| `result.organizationPolicy.allowServicePrincipalDirectExecute` | `boolean` | yes | - |
| `result.organizationPolicy.allowDraftStagedActions` | `boolean` | yes | - |
| `result.organizationPolicy.deniedTools` | `string[]` | yes | - |
| `result.organizationPolicy.highRiskTools` | `string[]` | yes | - |
| `result.organizationPolicy.maxBatchSize` | `number` | yes | - |
| `result.organizationPolicy.draftTtlHours` | `number` | yes | - |
| `result.organizationPolicy.logReadTools` | `boolean` | yes | - |
| `result.organizationPolicy.updatedByUserId` | `null` | yes | nullable |
| `result.organizationPolicy.createdAt` | `null` | yes | nullable |
| `result.organizationPolicy.updatedAt` | `null` | yes | nullable |
| `result.organizationPolicy.isDefaultFallback` | `boolean` | yes | - |
| `result.effectivePolicy` | `{ mcpEnabled: boolean; executionMode: "APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"; effectiveDraftOnly: boolean; r...` | yes | - |
| `result.effectivePolicy.mcpEnabled` | `boolean` | yes | - |
| `result.effectivePolicy.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `result.effectivePolicy.effectiveDraftOnly` | `boolean` | yes | - |
| `result.effectivePolicy.requireHumanApprovalForPublish` | `boolean` | yes | - |
| `result.effectivePolicy.requireHumanApprovalForUndo` | `boolean` | yes | - |
| `result.effectivePolicy.allowServicePrincipalDirectExecute` | `boolean` | yes | - |
| `result.effectivePolicy.allowDraftStagedActions` | `boolean` | yes | - |
| `result.effectivePolicy.maxBatchSize` | `number` | yes | - |
| `result.effectivePolicy.draftTtlHours` | `number` | yes | - |
| `result.effectivePolicy.logReadTools` | `boolean` | yes | - |
| `result.effectivePolicy.orgDeniedTools` | `string[]` | yes | - |
| `result.effectivePolicy.highRiskTools` | `string[]` | yes | - |
| `result.effectivePolicy.matchedRule` | `{ id: string; principalType: JsonValue; oauthClientId: JsonValue; patId: JsonValue; isActive: boolean; executionMode: JsonValue; draftOnl...` | yes | nullable |
| `result.effectivePolicy.matchedRule.id` | `string` | yes | - |
| `result.effectivePolicy.matchedRule.principalType` | `JsonValue` | yes | - |
| `result.effectivePolicy.matchedRule.oauthClientId` | `JsonValue` | yes | - |
| `result.effectivePolicy.matchedRule.patId` | `JsonValue` | yes | - |
| `result.effectivePolicy.matchedRule.isActive` | `boolean` | yes | - |
| `result.effectivePolicy.matchedRule.executionMode` | `JsonValue` | yes | - |
| `result.effectivePolicy.matchedRule.draftOnly` | `boolean` | yes | - |
| `result.effectivePolicy.matchedRule.allowedTools` | `JsonValue[]` | yes | - |
| `result.effectivePolicy.matchedRule.deniedTools` | `JsonValue[]` | yes | - |
| `result.effectivePolicy.matchedRule.requireApprovalForTools` | `JsonValue[]` | yes | - |
| `result.effectivePolicy.matchedRule.maxBatchSize` | `JsonValue` | yes | - |
| `preview` | `undefined` | no | - |
| `action` | `undefined` | no | - |
| `} \| { outcome` | `string` | yes | - |
| `toolName` | `string` | yes | - |
| `result` | `{ items: ({ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "A...` | yes | - |
| `result.items` | `({ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" ...` | yes | - |
| `result.items.id` | `string` | yes | - |
| `result.items.organizationId` | `string` | yes | - |
| `result.items.actionNumber` | `string` | yes | - |
| `result.items.toolName` | `string` | yes | - |
| `result.items.category` | `string` | yes | - |
| `result.items.isMutation` | `boolean` | yes | - |
| `result.items.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `result.items.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `result.items.authMethod` | `string` | yes | - |
| `result.items.actorUserId` | `string` | yes | nullable |
| `result.items.oauthClientId` | `string` | yes | nullable |
| `result.items.clientId` | `string` | yes | nullable |
| `result.items.patId` | `string` | yes | nullable |
| `result.items.isServicePrincipal` | `boolean` | yes | - |
| `result.items.inputArgs` | `JsonValue` | yes | - |
| `result.items.previewSummary` | `JsonValue` | yes | - |
| `result.items.resultSummary` | `JsonValue` | yes | - |
| `result.items.targetEntityType` | `string` | yes | nullable |
| `result.items.targetEntityId` | `string` | yes | nullable |
| `result.items.targetEntityIds` | `string[]` | yes | - |
| `result.items.beforeSnapshot` | `JsonValue` | yes | - |
| `result.items.afterSnapshot` | `JsonValue` | yes | - |
| `result.items.rollbackStrategy` | `string` | yes | nullable |
| `result.items.errorMessage` | `string` | yes | nullable |
| `result.items.parentActionId` | `string` | yes | nullable |
| `result.items.undoneByActionId` | `string` | yes | nullable |
| `result.items.reviewedByUserId` | `string` | yes | nullable |
| `result.items.reviewedAt` | `string` | yes | nullable |
| `result.items.reviewNote` | `string` | yes | nullable |
| `result.items.publishedByUserId` | `string` | yes | nullable |
| `result.items.publishedAt` | `string` | yes | nullable |
| `result.items.undoneByUserId` | `string` | yes | nullable |
| `result.items.undoneAt` | `string` | yes | nullable |
| `result.items.undoReason` | `string` | yes | nullable |
| `result.items.expiresAt` | `string` | yes | nullable |
| `result.items.ipAddress` | `string` | yes | nullable |
| `result.items.createdAt` | `string` | yes | - |
| `result.items.updatedAt` | `string` | yes | - |
| `result.nextCursor` | `string` | yes | nullable |
| `preview` | `undefined` | no | - |
| `action` | `undefined` | no | - |
| `} \| { outcome` | `string` | yes | - |
| `toolName` | `string` | yes | - |
| `result` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `result.id` | `string` | yes | - |
| `result.organizationId` | `string` | yes | - |
| `result.actionNumber` | `string` | yes | - |
| `result.toolName` | `string` | yes | - |
| `result.category` | `string` | yes | - |
| `result.isMutation` | `boolean` | yes | - |
| `result.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `result.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `result.authMethod` | `string` | yes | - |
| `result.actorUserId` | `string` | yes | nullable |
| `result.oauthClientId` | `string` | yes | nullable |
| `result.clientId` | `string` | yes | nullable |
| `result.patId` | `string` | yes | nullable |
| `result.isServicePrincipal` | `boolean` | yes | - |
| `result.inputArgs` | `JsonValue` | yes | - |
| `result.previewSummary` | `JsonValue` | yes | - |
| `result.resultSummary` | `JsonValue` | yes | - |
| `result.targetEntityType` | `string` | yes | nullable |
| `result.targetEntityId` | `string` | yes | nullable |
| `result.targetEntityIds` | `string[]` | yes | - |
| `result.beforeSnapshot` | `JsonValue` | yes | - |
| `result.afterSnapshot` | `JsonValue` | yes | - |
| `result.rollbackStrategy` | `string` | yes | nullable |
| `result.errorMessage` | `string` | yes | nullable |
| `result.parentActionId` | `string` | yes | nullable |
| `result.undoneByActionId` | `string` | yes | nullable |
| `result.reviewedByUserId` | `string` | yes | nullable |
| `result.reviewedAt` | `string` | yes | nullable |
| `result.reviewNote` | `string` | yes | nullable |
| `result.publishedByUserId` | `string` | yes | nullable |
| `result.publishedAt` | `string` | yes | nullable |
| `result.undoneByUserId` | `string` | yes | nullable |
| `result.undoneAt` | `string` | yes | nullable |
| `result.undoReason` | `string` | yes | nullable |
| `result.expiresAt` | `string` | yes | nullable |
| `result.ipAddress` | `string` | yes | nullable |
| `result.createdAt` | `string` | yes | - |
| `result.updatedAt` | `string` | yes | - |
| `preview` | `undefined` | no | - |
| `action` | `undefined` | no | - |
| `} \| { outcome` | `string` | yes | - |
| `toolName` | `string` | yes | - |
| `result` | `Record<string, unknown>` | yes | - |
| `preview` | `undefined` | no | - |
| `action` | `undefined` | no | - |
| `} \| { toolName` | `undefined` | no | - |
| `outcome` | `string` | yes | - |
| `action` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `action.id` | `string` | yes | - |
| `action.organizationId` | `string` | yes | - |
| `action.actionNumber` | `string` | yes | - |
| `action.toolName` | `string` | yes | - |
| `action.category` | `string` | yes | - |
| `action.isMutation` | `boolean` | yes | - |
| `action.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `action.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `action.authMethod` | `string` | yes | - |
| `action.actorUserId` | `string` | yes | nullable |
| `action.oauthClientId` | `string` | yes | nullable |
| `action.clientId` | `string` | yes | nullable |
| `action.patId` | `string` | yes | nullable |
| `action.isServicePrincipal` | `boolean` | yes | - |
| `action.inputArgs` | `JsonValue` | yes | - |
| `action.previewSummary` | `JsonValue` | yes | - |
| `action.resultSummary` | `JsonValue` | yes | - |
| `action.targetEntityType` | `string` | yes | nullable |
| `action.targetEntityId` | `string` | yes | nullable |
| `action.targetEntityIds` | `string[]` | yes | - |
| `action.beforeSnapshot` | `JsonValue` | yes | - |
| `action.afterSnapshot` | `JsonValue` | yes | - |
| `action.rollbackStrategy` | `string` | yes | nullable |
| `action.errorMessage` | `string` | yes | nullable |
| `action.parentActionId` | `string` | yes | nullable |
| `action.undoneByActionId` | `string` | yes | nullable |
| `action.reviewedByUserId` | `string` | yes | nullable |
| `action.reviewedAt` | `string` | yes | nullable |
| `action.reviewNote` | `string` | yes | nullable |
| `action.publishedByUserId` | `string` | yes | nullable |
| `action.publishedAt` | `string` | yes | nullable |
| `action.undoneByUserId` | `string` | yes | nullable |
| `action.undoneAt` | `string` | yes | nullable |
| `action.undoReason` | `string` | yes | nullable |
| `action.expiresAt` | `string` | yes | nullable |
| `action.ipAddress` | `string` | yes | nullable |
| `action.createdAt` | `string` | yes | - |
| `action.updatedAt` | `string` | yes | - |
| `preview` | `Record<string, unknown>` | yes | - |
| `result` | `undefined` | no | - |
| `} \| { preview` | `undefined` | no | - |
| `outcome` | `string` | yes | - |
| `toolName` | `string` | yes | - |
| `action` | `undefined` | no | - |
| `result` | `undefined` | no | - |
| `undoneAction` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `undoneAction.id` | `string` | yes | - |
| `undoneAction.organizationId` | `string` | yes | - |
| `undoneAction.actionNumber` | `string` | yes | - |
| `undoneAction.toolName` | `string` | yes | - |
| `undoneAction.category` | `string` | yes | - |
| `undoneAction.isMutation` | `boolean` | yes | - |
| `undoneAction.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `undoneAction.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `undoneAction.authMethod` | `string` | yes | - |
| `undoneAction.actorUserId` | `string` | yes | nullable |
| `undoneAction.oauthClientId` | `string` | yes | nullable |
| `undoneAction.clientId` | `string` | yes | nullable |
| `undoneAction.patId` | `string` | yes | nullable |
| `undoneAction.isServicePrincipal` | `boolean` | yes | - |
| `undoneAction.inputArgs` | `JsonValue` | yes | - |
| `undoneAction.previewSummary` | `JsonValue` | yes | - |
| `undoneAction.resultSummary` | `JsonValue` | yes | - |
| `undoneAction.targetEntityType` | `string` | yes | nullable |
| `undoneAction.targetEntityId` | `string` | yes | nullable |
| `undoneAction.targetEntityIds` | `string[]` | yes | - |
| `undoneAction.beforeSnapshot` | `JsonValue` | yes | - |
| `undoneAction.afterSnapshot` | `JsonValue` | yes | - |
| `undoneAction.rollbackStrategy` | `string` | yes | nullable |
| `undoneAction.errorMessage` | `string` | yes | nullable |
| `undoneAction.parentActionId` | `string` | yes | nullable |
| `undoneAction.undoneByActionId` | `string` | yes | nullable |
| `undoneAction.reviewedByUserId` | `string` | yes | nullable |
| `undoneAction.reviewedAt` | `string` | yes | nullable |
| `undoneAction.reviewNote` | `string` | yes | nullable |
| `undoneAction.publishedByUserId` | `string` | yes | nullable |
| `undoneAction.publishedAt` | `string` | yes | nullable |
| `undoneAction.undoneByUserId` | `string` | yes | nullable |
| `undoneAction.undoneAt` | `string` | yes | nullable |
| `undoneAction.undoReason` | `string` | yes | nullable |
| `undoneAction.expiresAt` | `string` | yes | nullable |
| `undoneAction.ipAddress` | `string` | yes | nullable |
| `undoneAction.createdAt` | `string` | yes | - |
| `undoneAction.updatedAt` | `string` | yes | - |
| `undoAction` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `undoAction.id` | `string` | yes | - |
| `undoAction.organizationId` | `string` | yes | - |
| `undoAction.actionNumber` | `string` | yes | - |
| `undoAction.toolName` | `string` | yes | - |
| `undoAction.category` | `string` | yes | - |
| `undoAction.isMutation` | `boolean` | yes | - |
| `undoAction.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `undoAction.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `undoAction.authMethod` | `string` | yes | - |
| `undoAction.actorUserId` | `string` | yes | nullable |
| `undoAction.oauthClientId` | `string` | yes | nullable |
| `undoAction.clientId` | `string` | yes | nullable |
| `undoAction.patId` | `string` | yes | nullable |
| `undoAction.isServicePrincipal` | `boolean` | yes | - |
| `undoAction.inputArgs` | `JsonValue` | yes | - |
| `undoAction.previewSummary` | `JsonValue` | yes | - |
| `undoAction.resultSummary` | `JsonValue` | yes | - |
| `undoAction.targetEntityType` | `string` | yes | nullable |
| `undoAction.targetEntityId` | `string` | yes | nullable |
| `undoAction.targetEntityIds` | `string[]` | yes | - |
| `undoAction.beforeSnapshot` | `JsonValue` | yes | - |
| `undoAction.afterSnapshot` | `JsonValue` | yes | - |
| `undoAction.rollbackStrategy` | `string` | yes | nullable |
| `undoAction.errorMessage` | `string` | yes | nullable |
| `undoAction.parentActionId` | `string` | yes | nullable |
| `undoAction.undoneByActionId` | `string` | yes | nullable |
| `undoAction.reviewedByUserId` | `string` | yes | nullable |
| `undoAction.reviewedAt` | `string` | yes | nullable |
| `undoAction.reviewNote` | `string` | yes | nullable |
| `undoAction.publishedByUserId` | `string` | yes | nullable |
| `undoAction.publishedAt` | `string` | yes | nullable |
| `undoAction.undoneByUserId` | `string` | yes | nullable |
| `undoAction.undoneAt` | `string` | yes | nullable |
| `undoAction.undoReason` | `string` | yes | nullable |
| `undoAction.expiresAt` | `string` | yes | nullable |
| `undoAction.ipAddress` | `string` | yes | nullable |
| `undoAction.createdAt` | `string` | yes | - |
| `undoAction.updatedAt` | `string` | yes | - |
| `rollbackResult` | `Record<string, unknown>` | yes | - |
| `} \| { toolName` | `undefined` | no | - |
| `preview` | `undefined` | no | - |
| `outcome` | `string` | yes | - |
| `action` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `action.id` | `string` | yes | - |
| `action.organizationId` | `string` | yes | - |
| `action.actionNumber` | `string` | yes | - |
| `action.toolName` | `string` | yes | - |
| `action.category` | `string` | yes | - |
| `action.isMutation` | `boolean` | yes | - |
| `action.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `action.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `action.authMethod` | `string` | yes | - |
| `action.actorUserId` | `string` | yes | nullable |
| `action.oauthClientId` | `string` | yes | nullable |
| `action.clientId` | `string` | yes | nullable |
| `action.patId` | `string` | yes | nullable |
| `action.isServicePrincipal` | `boolean` | yes | - |
| `action.inputArgs` | `JsonValue` | yes | - |
| `action.previewSummary` | `JsonValue` | yes | - |
| `action.resultSummary` | `JsonValue` | yes | - |
| `action.targetEntityType` | `string` | yes | nullable |
| `action.targetEntityId` | `string` | yes | nullable |
| `action.targetEntityIds` | `string[]` | yes | - |
| `action.beforeSnapshot` | `JsonValue` | yes | - |
| `action.afterSnapshot` | `JsonValue` | yes | - |
| `action.rollbackStrategy` | `string` | yes | nullable |
| `action.errorMessage` | `string` | yes | nullable |
| `action.parentActionId` | `string` | yes | nullable |
| `action.undoneByActionId` | `string` | yes | nullable |
| `action.reviewedByUserId` | `string` | yes | nullable |
| `action.reviewedAt` | `string` | yes | nullable |
| `action.reviewNote` | `string` | yes | nullable |
| `action.publishedByUserId` | `string` | yes | nullable |
| `action.publishedAt` | `string` | yes | nullable |
| `action.undoneByUserId` | `string` | yes | nullable |
| `action.undoneAt` | `string` | yes | nullable |
| `action.undoReason` | `string` | yes | nullable |
| `action.expiresAt` | `string` | yes | nullable |
| `action.ipAddress` | `string` | yes | nullable |
| `action.createdAt` | `string` | yes | - |
| `action.updatedAt` | `string` | yes | - |
| `result` | `Record<string, unknown>` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.callTool("toolName", {
  "arguments": {},
  "mode": "AUTO",
  "note": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/mcp/tools/{toolName}/call" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "arguments": {},
  "mode": "AUTO",
  "note": "string"
}'
```

## POST /api/v1/mcp/actions/:actionId/review

### Review Draft Action

- SDK Method: `sdk.mcp.reviewDraftAction`
- Auth Mode: `organization`
- Required Permissions: `mcp:[publish]`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `actionId` | `string` |

#### Request Body

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `approve` | `boolean` | yes | - |
| `publishNow` | `boolean` | no | - |
| `note` | `string` | no | nullable |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `action` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `action.id` | `string` | yes | - |
| `action.organizationId` | `string` | yes | - |
| `action.actionNumber` | `string` | yes | - |
| `action.toolName` | `string` | yes | - |
| `action.category` | `string` | yes | - |
| `action.isMutation` | `boolean` | yes | - |
| `action.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `action.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `action.authMethod` | `string` | yes | - |
| `action.actorUserId` | `string` | yes | nullable |
| `action.oauthClientId` | `string` | yes | nullable |
| `action.clientId` | `string` | yes | nullable |
| `action.patId` | `string` | yes | nullable |
| `action.isServicePrincipal` | `boolean` | yes | - |
| `action.inputArgs` | `JsonValue` | yes | - |
| `action.previewSummary` | `JsonValue` | yes | - |
| `action.resultSummary` | `JsonValue` | yes | - |
| `action.targetEntityType` | `string` | yes | nullable |
| `action.targetEntityId` | `string` | yes | nullable |
| `action.targetEntityIds` | `string[]` | yes | - |
| `action.beforeSnapshot` | `JsonValue` | yes | - |
| `action.afterSnapshot` | `JsonValue` | yes | - |
| `action.rollbackStrategy` | `string` | yes | nullable |
| `action.errorMessage` | `string` | yes | nullable |
| `action.parentActionId` | `string` | yes | nullable |
| `action.undoneByActionId` | `string` | yes | nullable |
| `action.reviewedByUserId` | `string` | yes | nullable |
| `action.reviewedAt` | `string` | yes | nullable |
| `action.reviewNote` | `string` | yes | nullable |
| `action.publishedByUserId` | `string` | yes | nullable |
| `action.publishedAt` | `string` | yes | nullable |
| `action.undoneByUserId` | `string` | yes | nullable |
| `action.undoneAt` | `string` | yes | nullable |
| `action.undoReason` | `string` | yes | nullable |
| `action.expiresAt` | `string` | yes | nullable |
| `action.ipAddress` | `string` | yes | nullable |
| `action.createdAt` | `string` | yes | - |
| `action.updatedAt` | `string` | yes | - |
| `} \| { action` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `} \| { action.id` | `string` | yes | - |
| `} \| { action.organizationId` | `string` | yes | - |
| `} \| { action.actionNumber` | `string` | yes | - |
| `} \| { action.toolName` | `string` | yes | - |
| `} \| { action.category` | `string` | yes | - |
| `} \| { action.isMutation` | `boolean` | yes | - |
| `} \| { action.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `} \| { action.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `} \| { action.authMethod` | `string` | yes | - |
| `} \| { action.actorUserId` | `string` | yes | nullable |
| `} \| { action.oauthClientId` | `string` | yes | nullable |
| `} \| { action.clientId` | `string` | yes | nullable |
| `} \| { action.patId` | `string` | yes | nullable |
| `} \| { action.isServicePrincipal` | `boolean` | yes | - |
| `} \| { action.inputArgs` | `JsonValue` | yes | - |
| `} \| { action.previewSummary` | `JsonValue` | yes | - |
| `} \| { action.resultSummary` | `JsonValue` | yes | - |
| `} \| { action.targetEntityType` | `string` | yes | nullable |
| `} \| { action.targetEntityId` | `string` | yes | nullable |
| `} \| { action.targetEntityIds` | `string[]` | yes | - |
| `} \| { action.beforeSnapshot` | `JsonValue` | yes | - |
| `} \| { action.afterSnapshot` | `JsonValue` | yes | - |
| `} \| { action.rollbackStrategy` | `string` | yes | nullable |
| `} \| { action.errorMessage` | `string` | yes | nullable |
| `} \| { action.parentActionId` | `string` | yes | nullable |
| `} \| { action.undoneByActionId` | `string` | yes | nullable |
| `} \| { action.reviewedByUserId` | `string` | yes | nullable |
| `} \| { action.reviewedAt` | `string` | yes | nullable |
| `} \| { action.reviewNote` | `string` | yes | nullable |
| `} \| { action.publishedByUserId` | `string` | yes | nullable |
| `} \| { action.publishedAt` | `string` | yes | nullable |
| `} \| { action.undoneByUserId` | `string` | yes | nullable |
| `} \| { action.undoneAt` | `string` | yes | nullable |
| `} \| { action.undoReason` | `string` | yes | nullable |
| `} \| { action.expiresAt` | `string` | yes | nullable |
| `} \| { action.ipAddress` | `string` | yes | nullable |
| `} \| { action.createdAt` | `string` | yes | - |
| `} \| { action.updatedAt` | `string` | yes | - |
| `result` | `{ undoneAction: { id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; stat...` | yes | - |
| `result.undoneAction` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `result.undoneAction.id` | `string` | yes | - |
| `result.undoneAction.organizationId` | `string` | yes | - |
| `result.undoneAction.actionNumber` | `string` | yes | - |
| `result.undoneAction.toolName` | `string` | yes | - |
| `result.undoneAction.category` | `string` | yes | - |
| `result.undoneAction.isMutation` | `boolean` | yes | - |
| `result.undoneAction.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `result.undoneAction.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `result.undoneAction.authMethod` | `string` | yes | - |
| `result.undoneAction.actorUserId` | `string` | yes | nullable |
| `result.undoneAction.oauthClientId` | `string` | yes | nullable |
| `result.undoneAction.clientId` | `string` | yes | nullable |
| `result.undoneAction.patId` | `string` | yes | nullable |
| `result.undoneAction.isServicePrincipal` | `boolean` | yes | - |
| `result.undoneAction.inputArgs` | `JsonValue` | yes | - |
| `result.undoneAction.previewSummary` | `JsonValue` | yes | - |
| `result.undoneAction.resultSummary` | `JsonValue` | yes | - |
| `result.undoneAction.targetEntityType` | `string` | yes | nullable |
| `result.undoneAction.targetEntityId` | `string` | yes | nullable |
| `result.undoneAction.targetEntityIds` | `string[]` | yes | - |
| `result.undoneAction.beforeSnapshot` | `JsonValue` | yes | - |
| `result.undoneAction.afterSnapshot` | `JsonValue` | yes | - |
| `result.undoneAction.rollbackStrategy` | `string` | yes | nullable |
| `result.undoneAction.errorMessage` | `string` | yes | nullable |
| `result.undoneAction.parentActionId` | `string` | yes | nullable |
| `result.undoneAction.undoneByActionId` | `string` | yes | nullable |
| `result.undoneAction.reviewedByUserId` | `string` | yes | nullable |
| `result.undoneAction.reviewedAt` | `string` | yes | nullable |
| `result.undoneAction.reviewNote` | `string` | yes | nullable |
| `result.undoneAction.publishedByUserId` | `string` | yes | nullable |
| `result.undoneAction.publishedAt` | `string` | yes | nullable |
| `result.undoneAction.undoneByUserId` | `string` | yes | nullable |
| `result.undoneAction.undoneAt` | `string` | yes | nullable |
| `result.undoneAction.undoReason` | `string` | yes | nullable |
| `result.undoneAction.expiresAt` | `string` | yes | nullable |
| `result.undoneAction.ipAddress` | `string` | yes | nullable |
| `result.undoneAction.createdAt` | `string` | yes | - |
| `result.undoneAction.updatedAt` | `string` | yes | - |
| `result.undoAction` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `result.undoAction.id` | `string` | yes | - |
| `result.undoAction.organizationId` | `string` | yes | - |
| `result.undoAction.actionNumber` | `string` | yes | - |
| `result.undoAction.toolName` | `string` | yes | - |
| `result.undoAction.category` | `string` | yes | - |
| `result.undoAction.isMutation` | `boolean` | yes | - |
| `result.undoAction.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `result.undoAction.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `result.undoAction.authMethod` | `string` | yes | - |
| `result.undoAction.actorUserId` | `string` | yes | nullable |
| `result.undoAction.oauthClientId` | `string` | yes | nullable |
| `result.undoAction.clientId` | `string` | yes | nullable |
| `result.undoAction.patId` | `string` | yes | nullable |
| `result.undoAction.isServicePrincipal` | `boolean` | yes | - |
| `result.undoAction.inputArgs` | `JsonValue` | yes | - |
| `result.undoAction.previewSummary` | `JsonValue` | yes | - |
| `result.undoAction.resultSummary` | `JsonValue` | yes | - |
| `result.undoAction.targetEntityType` | `string` | yes | nullable |
| `result.undoAction.targetEntityId` | `string` | yes | nullable |
| `result.undoAction.targetEntityIds` | `string[]` | yes | - |
| `result.undoAction.beforeSnapshot` | `JsonValue` | yes | - |
| `result.undoAction.afterSnapshot` | `JsonValue` | yes | - |
| `result.undoAction.rollbackStrategy` | `string` | yes | nullable |
| `result.undoAction.errorMessage` | `string` | yes | nullable |
| `result.undoAction.parentActionId` | `string` | yes | nullable |
| `result.undoAction.undoneByActionId` | `string` | yes | nullable |
| `result.undoAction.reviewedByUserId` | `string` | yes | nullable |
| `result.undoAction.reviewedAt` | `string` | yes | nullable |
| `result.undoAction.reviewNote` | `string` | yes | nullable |
| `result.undoAction.publishedByUserId` | `string` | yes | nullable |
| `result.undoAction.publishedAt` | `string` | yes | nullable |
| `result.undoAction.undoneByUserId` | `string` | yes | nullable |
| `result.undoAction.undoneAt` | `string` | yes | nullable |
| `result.undoAction.undoReason` | `string` | yes | nullable |
| `result.undoAction.expiresAt` | `string` | yes | nullable |
| `result.undoAction.ipAddress` | `string` | yes | nullable |
| `result.undoAction.createdAt` | `string` | yes | - |
| `result.undoAction.updatedAt` | `string` | yes | - |
| `result.rollbackResult` | `Record<string, unknown>` | yes | - |
| `} \| { action` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `} \| { action.id` | `string` | yes | - |
| `} \| { action.organizationId` | `string` | yes | - |
| `} \| { action.actionNumber` | `string` | yes | - |
| `} \| { action.toolName` | `string` | yes | - |
| `} \| { action.category` | `string` | yes | - |
| `} \| { action.isMutation` | `boolean` | yes | - |
| `} \| { action.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `} \| { action.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `} \| { action.authMethod` | `string` | yes | - |
| `} \| { action.actorUserId` | `string` | yes | nullable |
| `} \| { action.oauthClientId` | `string` | yes | nullable |
| `} \| { action.clientId` | `string` | yes | nullable |
| `} \| { action.patId` | `string` | yes | nullable |
| `} \| { action.isServicePrincipal` | `boolean` | yes | - |
| `} \| { action.inputArgs` | `JsonValue` | yes | - |
| `} \| { action.previewSummary` | `JsonValue` | yes | - |
| `} \| { action.resultSummary` | `JsonValue` | yes | - |
| `} \| { action.targetEntityType` | `string` | yes | nullable |
| `} \| { action.targetEntityId` | `string` | yes | nullable |
| `} \| { action.targetEntityIds` | `string[]` | yes | - |
| `} \| { action.beforeSnapshot` | `JsonValue` | yes | - |
| `} \| { action.afterSnapshot` | `JsonValue` | yes | - |
| `} \| { action.rollbackStrategy` | `string` | yes | nullable |
| `} \| { action.errorMessage` | `string` | yes | nullable |
| `} \| { action.parentActionId` | `string` | yes | nullable |
| `} \| { action.undoneByActionId` | `string` | yes | nullable |
| `} \| { action.reviewedByUserId` | `string` | yes | nullable |
| `} \| { action.reviewedAt` | `string` | yes | nullable |
| `} \| { action.reviewNote` | `string` | yes | nullable |
| `} \| { action.publishedByUserId` | `string` | yes | nullable |
| `} \| { action.publishedAt` | `string` | yes | nullable |
| `} \| { action.undoneByUserId` | `string` | yes | nullable |
| `} \| { action.undoneAt` | `string` | yes | nullable |
| `} \| { action.undoReason` | `string` | yes | nullable |
| `} \| { action.expiresAt` | `string` | yes | nullable |
| `} \| { action.ipAddress` | `string` | yes | nullable |
| `} \| { action.createdAt` | `string` | yes | - |
| `} \| { action.updatedAt` | `string` | yes | - |
| `result` | `Record<string, unknown>` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.reviewDraftAction("actionId", {
  "approve": true,
  "publishNow": true,
  "note": "string"
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/mcp/actions/{actionId}/review" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "approve": true,
  "publishNow": true,
  "note": "string"
}'
```

## POST /api/v1/mcp/actions/:actionId/publish

### Publish Draft Action

- SDK Method: `sdk.mcp.publishDraftAction`
- Auth Mode: `organization`
- Required Permissions: `mcp:[publish]`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `actionId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `note` | `string` | no | nullable |
| `overrideConflicts` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `action` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `action.id` | `string` | yes | - |
| `action.organizationId` | `string` | yes | - |
| `action.actionNumber` | `string` | yes | - |
| `action.toolName` | `string` | yes | - |
| `action.category` | `string` | yes | - |
| `action.isMutation` | `boolean` | yes | - |
| `action.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `action.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `action.authMethod` | `string` | yes | - |
| `action.actorUserId` | `string` | yes | nullable |
| `action.oauthClientId` | `string` | yes | nullable |
| `action.clientId` | `string` | yes | nullable |
| `action.patId` | `string` | yes | nullable |
| `action.isServicePrincipal` | `boolean` | yes | - |
| `action.inputArgs` | `JsonValue` | yes | - |
| `action.previewSummary` | `JsonValue` | yes | - |
| `action.resultSummary` | `JsonValue` | yes | - |
| `action.targetEntityType` | `string` | yes | nullable |
| `action.targetEntityId` | `string` | yes | nullable |
| `action.targetEntityIds` | `string[]` | yes | - |
| `action.beforeSnapshot` | `JsonValue` | yes | - |
| `action.afterSnapshot` | `JsonValue` | yes | - |
| `action.rollbackStrategy` | `string` | yes | nullable |
| `action.errorMessage` | `string` | yes | nullable |
| `action.parentActionId` | `string` | yes | nullable |
| `action.undoneByActionId` | `string` | yes | nullable |
| `action.reviewedByUserId` | `string` | yes | nullable |
| `action.reviewedAt` | `string` | yes | nullable |
| `action.reviewNote` | `string` | yes | nullable |
| `action.publishedByUserId` | `string` | yes | nullable |
| `action.publishedAt` | `string` | yes | nullable |
| `action.undoneByUserId` | `string` | yes | nullable |
| `action.undoneAt` | `string` | yes | nullable |
| `action.undoReason` | `string` | yes | nullable |
| `action.expiresAt` | `string` | yes | nullable |
| `action.ipAddress` | `string` | yes | nullable |
| `action.createdAt` | `string` | yes | - |
| `action.updatedAt` | `string` | yes | - |
| `result` | `{ undoneAction: { id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; stat...` | yes | - |
| `result.undoneAction` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `result.undoneAction.id` | `string` | yes | - |
| `result.undoneAction.organizationId` | `string` | yes | - |
| `result.undoneAction.actionNumber` | `string` | yes | - |
| `result.undoneAction.toolName` | `string` | yes | - |
| `result.undoneAction.category` | `string` | yes | - |
| `result.undoneAction.isMutation` | `boolean` | yes | - |
| `result.undoneAction.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `result.undoneAction.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `result.undoneAction.authMethod` | `string` | yes | - |
| `result.undoneAction.actorUserId` | `string` | yes | nullable |
| `result.undoneAction.oauthClientId` | `string` | yes | nullable |
| `result.undoneAction.clientId` | `string` | yes | nullable |
| `result.undoneAction.patId` | `string` | yes | nullable |
| `result.undoneAction.isServicePrincipal` | `boolean` | yes | - |
| `result.undoneAction.inputArgs` | `JsonValue` | yes | - |
| `result.undoneAction.previewSummary` | `JsonValue` | yes | - |
| `result.undoneAction.resultSummary` | `JsonValue` | yes | - |
| `result.undoneAction.targetEntityType` | `string` | yes | nullable |
| `result.undoneAction.targetEntityId` | `string` | yes | nullable |
| `result.undoneAction.targetEntityIds` | `string[]` | yes | - |
| `result.undoneAction.beforeSnapshot` | `JsonValue` | yes | - |
| `result.undoneAction.afterSnapshot` | `JsonValue` | yes | - |
| `result.undoneAction.rollbackStrategy` | `string` | yes | nullable |
| `result.undoneAction.errorMessage` | `string` | yes | nullable |
| `result.undoneAction.parentActionId` | `string` | yes | nullable |
| `result.undoneAction.undoneByActionId` | `string` | yes | nullable |
| `result.undoneAction.reviewedByUserId` | `string` | yes | nullable |
| `result.undoneAction.reviewedAt` | `string` | yes | nullable |
| `result.undoneAction.reviewNote` | `string` | yes | nullable |
| `result.undoneAction.publishedByUserId` | `string` | yes | nullable |
| `result.undoneAction.publishedAt` | `string` | yes | nullable |
| `result.undoneAction.undoneByUserId` | `string` | yes | nullable |
| `result.undoneAction.undoneAt` | `string` | yes | nullable |
| `result.undoneAction.undoReason` | `string` | yes | nullable |
| `result.undoneAction.expiresAt` | `string` | yes | nullable |
| `result.undoneAction.ipAddress` | `string` | yes | nullable |
| `result.undoneAction.createdAt` | `string` | yes | - |
| `result.undoneAction.updatedAt` | `string` | yes | - |
| `result.undoAction` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `result.undoAction.id` | `string` | yes | - |
| `result.undoAction.organizationId` | `string` | yes | - |
| `result.undoAction.actionNumber` | `string` | yes | - |
| `result.undoAction.toolName` | `string` | yes | - |
| `result.undoAction.category` | `string` | yes | - |
| `result.undoAction.isMutation` | `boolean` | yes | - |
| `result.undoAction.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `result.undoAction.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `result.undoAction.authMethod` | `string` | yes | - |
| `result.undoAction.actorUserId` | `string` | yes | nullable |
| `result.undoAction.oauthClientId` | `string` | yes | nullable |
| `result.undoAction.clientId` | `string` | yes | nullable |
| `result.undoAction.patId` | `string` | yes | nullable |
| `result.undoAction.isServicePrincipal` | `boolean` | yes | - |
| `result.undoAction.inputArgs` | `JsonValue` | yes | - |
| `result.undoAction.previewSummary` | `JsonValue` | yes | - |
| `result.undoAction.resultSummary` | `JsonValue` | yes | - |
| `result.undoAction.targetEntityType` | `string` | yes | nullable |
| `result.undoAction.targetEntityId` | `string` | yes | nullable |
| `result.undoAction.targetEntityIds` | `string[]` | yes | - |
| `result.undoAction.beforeSnapshot` | `JsonValue` | yes | - |
| `result.undoAction.afterSnapshot` | `JsonValue` | yes | - |
| `result.undoAction.rollbackStrategy` | `string` | yes | nullable |
| `result.undoAction.errorMessage` | `string` | yes | nullable |
| `result.undoAction.parentActionId` | `string` | yes | nullable |
| `result.undoAction.undoneByActionId` | `string` | yes | nullable |
| `result.undoAction.reviewedByUserId` | `string` | yes | nullable |
| `result.undoAction.reviewedAt` | `string` | yes | nullable |
| `result.undoAction.reviewNote` | `string` | yes | nullable |
| `result.undoAction.publishedByUserId` | `string` | yes | nullable |
| `result.undoAction.publishedAt` | `string` | yes | nullable |
| `result.undoAction.undoneByUserId` | `string` | yes | nullable |
| `result.undoAction.undoneAt` | `string` | yes | nullable |
| `result.undoAction.undoReason` | `string` | yes | nullable |
| `result.undoAction.expiresAt` | `string` | yes | nullable |
| `result.undoAction.ipAddress` | `string` | yes | nullable |
| `result.undoAction.createdAt` | `string` | yes | - |
| `result.undoAction.updatedAt` | `string` | yes | - |
| `result.rollbackResult` | `Record<string, unknown>` | yes | - |
| `} \| { action` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `} \| { action.id` | `string` | yes | - |
| `} \| { action.organizationId` | `string` | yes | - |
| `} \| { action.actionNumber` | `string` | yes | - |
| `} \| { action.toolName` | `string` | yes | - |
| `} \| { action.category` | `string` | yes | - |
| `} \| { action.isMutation` | `boolean` | yes | - |
| `} \| { action.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `} \| { action.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `} \| { action.authMethod` | `string` | yes | - |
| `} \| { action.actorUserId` | `string` | yes | nullable |
| `} \| { action.oauthClientId` | `string` | yes | nullable |
| `} \| { action.clientId` | `string` | yes | nullable |
| `} \| { action.patId` | `string` | yes | nullable |
| `} \| { action.isServicePrincipal` | `boolean` | yes | - |
| `} \| { action.inputArgs` | `JsonValue` | yes | - |
| `} \| { action.previewSummary` | `JsonValue` | yes | - |
| `} \| { action.resultSummary` | `JsonValue` | yes | - |
| `} \| { action.targetEntityType` | `string` | yes | nullable |
| `} \| { action.targetEntityId` | `string` | yes | nullable |
| `} \| { action.targetEntityIds` | `string[]` | yes | - |
| `} \| { action.beforeSnapshot` | `JsonValue` | yes | - |
| `} \| { action.afterSnapshot` | `JsonValue` | yes | - |
| `} \| { action.rollbackStrategy` | `string` | yes | nullable |
| `} \| { action.errorMessage` | `string` | yes | nullable |
| `} \| { action.parentActionId` | `string` | yes | nullable |
| `} \| { action.undoneByActionId` | `string` | yes | nullable |
| `} \| { action.reviewedByUserId` | `string` | yes | nullable |
| `} \| { action.reviewedAt` | `string` | yes | nullable |
| `} \| { action.reviewNote` | `string` | yes | nullable |
| `} \| { action.publishedByUserId` | `string` | yes | nullable |
| `} \| { action.publishedAt` | `string` | yes | nullable |
| `} \| { action.undoneByUserId` | `string` | yes | nullable |
| `} \| { action.undoneAt` | `string` | yes | nullable |
| `} \| { action.undoReason` | `string` | yes | nullable |
| `} \| { action.expiresAt` | `string` | yes | nullable |
| `} \| { action.ipAddress` | `string` | yes | nullable |
| `} \| { action.createdAt` | `string` | yes | - |
| `} \| { action.updatedAt` | `string` | yes | - |
| `result` | `Record<string, unknown>` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.publishDraftAction("actionId", {
  "note": "string",
  "overrideConflicts": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/mcp/actions/{actionId}/publish" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "note": "string",
  "overrideConflicts": true
}'
```

## POST /api/v1/mcp/actions/:actionId/undo

### Undo Action

- SDK Method: `sdk.mcp.undoAction`
- Auth Mode: `organization`
- Required Permissions: `mcp:[undo]`
- Controller: `McpController` (`apps/api/src/mcp/mcp.controller.ts`)

#### Path Parameters

| Parameter | Type |
| --- | --- |
| `actionId` | `string` |

#### Request Body (optional)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `reason` | `string` | no | nullable |
| `force` | `boolean` | no | - |

#### Response Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `undoneAction` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `undoneAction.id` | `string` | yes | - |
| `undoneAction.organizationId` | `string` | yes | - |
| `undoneAction.actionNumber` | `string` | yes | - |
| `undoneAction.toolName` | `string` | yes | - |
| `undoneAction.category` | `string` | yes | - |
| `undoneAction.isMutation` | `boolean` | yes | - |
| `undoneAction.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `undoneAction.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `undoneAction.authMethod` | `string` | yes | - |
| `undoneAction.actorUserId` | `string` | yes | nullable |
| `undoneAction.oauthClientId` | `string` | yes | nullable |
| `undoneAction.clientId` | `string` | yes | nullable |
| `undoneAction.patId` | `string` | yes | nullable |
| `undoneAction.isServicePrincipal` | `boolean` | yes | - |
| `undoneAction.inputArgs` | `JsonValue` | yes | - |
| `undoneAction.previewSummary` | `JsonValue` | yes | - |
| `undoneAction.resultSummary` | `JsonValue` | yes | - |
| `undoneAction.targetEntityType` | `string` | yes | nullable |
| `undoneAction.targetEntityId` | `string` | yes | nullable |
| `undoneAction.targetEntityIds` | `string[]` | yes | - |
| `undoneAction.beforeSnapshot` | `JsonValue` | yes | - |
| `undoneAction.afterSnapshot` | `JsonValue` | yes | - |
| `undoneAction.rollbackStrategy` | `string` | yes | nullable |
| `undoneAction.errorMessage` | `string` | yes | nullable |
| `undoneAction.parentActionId` | `string` | yes | nullable |
| `undoneAction.undoneByActionId` | `string` | yes | nullable |
| `undoneAction.reviewedByUserId` | `string` | yes | nullable |
| `undoneAction.reviewedAt` | `string` | yes | nullable |
| `undoneAction.reviewNote` | `string` | yes | nullable |
| `undoneAction.publishedByUserId` | `string` | yes | nullable |
| `undoneAction.publishedAt` | `string` | yes | nullable |
| `undoneAction.undoneByUserId` | `string` | yes | nullable |
| `undoneAction.undoneAt` | `string` | yes | nullable |
| `undoneAction.undoReason` | `string` | yes | nullable |
| `undoneAction.expiresAt` | `string` | yes | nullable |
| `undoneAction.ipAddress` | `string` | yes | nullable |
| `undoneAction.createdAt` | `string` | yes | - |
| `undoneAction.updatedAt` | `string` | yes | - |
| `undoAction` | `{ id: string; organizationId: string; actionNumber: string; toolName: string; category: string; isMutation: boolean; status: "APPROVED" \|...` | yes | - |
| `undoAction.id` | `string` | yes | - |
| `undoAction.organizationId` | `string` | yes | - |
| `undoAction.actionNumber` | `string` | yes | - |
| `undoAction.toolName` | `string` | yes | - |
| `undoAction.category` | `string` | yes | - |
| `undoAction.isMutation` | `boolean` | yes | - |
| `undoAction.status` | `"APPROVED" \| "DRAFT" \| "EXECUTED" \| "FAILED" \| "PENDING_APPROVAL" \| "PUBLISHED" \| "REJECTED" \| "UNDONE"` | yes | enum: APPROVED, DRAFT, EXECUTED, FAILED, PENDING_APPROVAL, PUBLISHED, REJECTED, UNDONE |
| `undoAction.executionMode` | `"APPROVAL_REQUIRED" \| "DIRECT_ALLOWED" \| "DRAFT_ONLY" \| "READ_ONLY"` | yes | enum: APPROVAL_REQUIRED, DIRECT_ALLOWED, DRAFT_ONLY, READ_ONLY |
| `undoAction.authMethod` | `string` | yes | - |
| `undoAction.actorUserId` | `string` | yes | nullable |
| `undoAction.oauthClientId` | `string` | yes | nullable |
| `undoAction.clientId` | `string` | yes | nullable |
| `undoAction.patId` | `string` | yes | nullable |
| `undoAction.isServicePrincipal` | `boolean` | yes | - |
| `undoAction.inputArgs` | `JsonValue` | yes | - |
| `undoAction.previewSummary` | `JsonValue` | yes | - |
| `undoAction.resultSummary` | `JsonValue` | yes | - |
| `undoAction.targetEntityType` | `string` | yes | nullable |
| `undoAction.targetEntityId` | `string` | yes | nullable |
| `undoAction.targetEntityIds` | `string[]` | yes | - |
| `undoAction.beforeSnapshot` | `JsonValue` | yes | - |
| `undoAction.afterSnapshot` | `JsonValue` | yes | - |
| `undoAction.rollbackStrategy` | `string` | yes | nullable |
| `undoAction.errorMessage` | `string` | yes | nullable |
| `undoAction.parentActionId` | `string` | yes | nullable |
| `undoAction.undoneByActionId` | `string` | yes | nullable |
| `undoAction.reviewedByUserId` | `string` | yes | nullable |
| `undoAction.reviewedAt` | `string` | yes | nullable |
| `undoAction.reviewNote` | `string` | yes | nullable |
| `undoAction.publishedByUserId` | `string` | yes | nullable |
| `undoAction.publishedAt` | `string` | yes | nullable |
| `undoAction.undoneByUserId` | `string` | yes | nullable |
| `undoAction.undoneAt` | `string` | yes | nullable |
| `undoAction.undoReason` | `string` | yes | nullable |
| `undoAction.expiresAt` | `string` | yes | nullable |
| `undoAction.ipAddress` | `string` | yes | nullable |
| `undoAction.createdAt` | `string` | yes | - |
| `undoAction.updatedAt` | `string` | yes | - |
| `rollbackResult` | `Record<string, unknown>` | yes | - |

#### TypeScript SDK Example

```ts
const result = await sdk.mcp.undoAction("actionId", {
  "reason": "string",
  "force": true
});
```

#### cURL Example

```bash
curl -X POST "https://api.scace.io/api/v1/mcp/actions/{actionId}/undo" \
  -H "Authorization: Bearer $SCACE_TOKEN" \
  -H "X-Organization-Id: $SCACE_ORG_ID" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "string",
  "force": true
}'
```
