# MCP Governance, Drafts & Undo

> Scace never forces an all-or-nothing choice between blocking AI assistants or giving them unrestricted write access. Organization admins enforce granular execution policies, stage AI proposals as reviewable drafts, and undo executed changes cleanly.

- Category: MCP Server & AI Agents
- Track: mcp
- HTML URL: https://docs.scace.io/docs/mcp-governance
- Markdown URL: https://docs.scace.io/docs/mcp-governance.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Organization Execution Modes

Configure your organization's default MCP policy via Settings -> Integrations -> MCP Policy in https://app.scace.io or PUT https://api.scace.io/api/v1/mcp/policy (requires mcp:configure).

| Execution Mode | Read Tools | Mutation Tools Behavior |
| --- | --- | --- |
| READ_ONLY | Allowed | All mutation tools blocked; agents can only query live operational state. |
| DRAFT_ONLY | Allowed | All mutations are staged as DRAFT records and never modify ERP data until reviewed and published. |
| APPROVAL_REQUIRED | Allowed | Mutations enter PENDING_APPROVAL and require an authorized human reviewer before execution. |
| DIRECT_ALLOWED | Allowed | Permitted mutations execute immediately unless listed in highRiskTools or blocked by client rules. |

**CONFIGURE MCP ORGANIZATION POLICY (@scace/sdk)**

```typescript
await sdk.mcp.upsertPolicy({
  mcpEnabled: true,
  defaultExecutionMode: "DRAFT_ONLY",
  requireHumanApprovalForPublish: true,
  requireHumanApprovalForUndo: false,
  allowServicePrincipalDirectExecute: false,
  allowDraftStagedActions: true,
  highRiskTools: ["timesheet_lock_period", "inventory_dispatch_transfer"],
  deniedTools: [],
  maxBatchSize: 25,
  draftTtlHours: 72,
  logReadTools: true,
});
```

## 2. Per-Client Rules & Tool Allowlists

Override the organization default for specific OAuth2 clients or Personal Access Tokens via PUT https://api.scace.io/api/v1/mcp/client-rules. For example, allow a rostering copilot direct shift edits while keeping billing or inventory dispatches draft-only.

**PER-CLIENT RULE PAYLOAD**

```json
{
  "principalType": "PAT",
  "patId": "pat_01J9ROSTER",
  "isActive": true,
  "executionMode": "APPROVAL_REQUIRED",
  "allowedTools": [
    "shift_list_availability",
    "shift_check_conflicts",
    "shift_generate_roster",
    "shift_create_shift",
    "mcp_list_actions"
  ],
  "requireApprovalForTools": ["shift_publish_shifts"],
  "maxBatchSize": 20,
  "notes": "Scheduling assistant scoped strictly to shift planning"
}
```

## 3. Draft Review, Publishing & Undo Lifecycle

When an AI client proposes changes under DRAFT_ONLY or APPROVAL_REQUIRED, Scace validates inputs, previews the operational impact, and stores a draft record expiring after draftTtlHours. Managers inspect staged payloads via mcp_list_actions or GET /api/v1/mcp/actions, approve and publish them, or undo previously committed actions using captured before/after snapshots.

**MCP ACTION & ROLLBACK STATE MACHINE**

```text
tools/call (mutation)
  ├── DIRECT_ALLOWED ──► EXECUTED ────────────────────────┐
  │                                                       ├──► mcp_undo_action ──► UNDONE
  └── DRAFT_ONLY / APPROVAL_REQUIRED                      │
        └── DRAFT ──► PENDING_APPROVAL ──► APPROVED ──► PUBLISHED
```

| Permission Scope | Allowed Operation |
| --- | --- |
| mcp:read | Connect to /mcp, list tools, read policy & client rules, view staged/executed action logs |
| mcp:stageDraft | Stage proposed tool mutations as reviewable DRAFT actions |
| mcp:execute | Run tool calls directly when permitted by organization policy and client rules |
| mcp:publish | Review and publish approved DRAFT / PENDING_APPROVAL actions to live ERP records |
| mcp:undo | Roll back reversible EXECUTED or PUBLISHED actions cleanly |
| mcp:configure | Modify organization MCP policy and per-client OAuth/PAT tool rules |
