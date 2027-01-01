# MCP Connection & Tools Catalog

> Scace hosts a production Model Context Protocol (MCP) server directly inside the platform API at https://api.scace.io/mcp. AI assistants and automation agents can inspect schedules, manage work items, coordinate stock transfers, and stage governed actions with full audit trails and rollback support.

- Category: MCP Server & AI Agents
- Track: mcp
- HTML URL: https://docs.scace.io/docs/mcp-overview
- Markdown URL: https://docs.scace.io/docs/mcp-overview.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Connection Architecture & Transport

The Scace MCP server implements JSON-RPC 2.0 over Streamable HTTP (protocol version 2025-03-26, server name scace-erp-mcp). Every connection authenticates via OAuth 2.1 PKCE or a scoped Personal Access Token (scace_pat_*), enforces organization isolation, and evaluates your organization's MCP Security Policy before running or staging any tool.

**MCP REQUEST & GOVERNANCE FLOW**

```text
AI Client (Claude / Cursor / VS Code / Custom Agent)
  │
  ├─ 1. Discovery (optional OAuth): GET https://api.scace.io/.well-known/oauth-protected-resource
  ├─ 2. Browser PKCE Consent:       https://auth.scace.io/oauth/consent
  ├─ 3. POST https://api.scace.io/mcp  (Authorization: Bearer <token> + X-Organization-Id)
  │
  ▼
Scace MCP Server (scace-erp-mcp · streamable-http)
  ├─ Policy Gate: Organization McpSecurityPolicy + Per-Client McpClientRule
  ├─ Mode Check:  READ_ONLY | DRAFT_ONLY | APPROVAL_REQUIRED | DIRECT_ALLOWED
  ├─ Action Log:  Captures input, before/after snapshot, and Mcp-Session-Id
  └─ Execution:   Commits live ERP change OR stages Draft for human approval
```

| Property | Production Value | Notes |
| --- | --- | --- |
| MCP Endpoint | https://api.scace.io/mcp | Supports JSON-RPC POST (initialize, tools/list, tools/call, ping) and GET summary |
| Transport | streamable-http | Stateful session correlation returned via Mcp-Session-Id response header |
| Protocol Version | 2025-03-26 | Negotiated automatically during initialize handshake |
| Organization Header | X-Organization-Id | Required when caller token spans multiple organizations; optional if token is org-pinned |
| REST Governance API | https://api.scace.io/api/v1/mcp/* | Configure policies, client rules, inspect drafts, approve, publish, and undo |

## 2. Quick Connection Verification (cURL)

Verify reachability and inspect the exposed tool schemas against https://api.scace.io/mcp using a Personal Access Token or OAuth 2.1 access token with the mcp:read permission.

**INITIALIZE & LIST MCP TOOLS**

```bash
curl -X POST https://api.scace.io/mcp \
  -H "Authorization: Bearer $SCACE_ACCESS_TOKEN" \
  -H "X-Organization-Id: org_01J9XYZ" \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "initialize",
    "params": {
      "protocolVersion": "2025-03-26",
      "clientInfo": { "name": "scace-cli-check", "version": "1.0.0" }
    }
  }'

curl -X POST https://api.scace.io/mcp \
  -H "Authorization: Bearer $SCACE_ACCESS_TOKEN" \
  -H "X-Organization-Id: org_01J9XYZ" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'
```

## 3. Built-In MCP Tools Reference

Every tool enforces both the caller's role/token scopes and the active MCP execution policy. Reversible mutation tools capture before/after snapshots so managers can inspect or undo AI actions safely.

| Category | Available Tools | Reversible / Governed |
| --- | --- | --- |
| MCP Governance | mcp_list_actions, mcp_get_action, mcp_get_policy, mcp_undo_action | Inspect staged drafts, policy & roll back executed/published actions via mcp:undo |
| Organization & Locations | organization_get_details, organization_update_settings, organization_list_members, location_list_locations, location_get_location, location_create_location | Manage org settings, members, and warehouse/retail locations with undo |
| Catalog, Items & Services | item_list_items, item_get_item, item_create_item, item_update_item, service_list_services, service_create_service | Create/update catalog items and non-inventory services with rollback snapshots |
| Staff, Shifts & Templates | staff_list_staff, staff_get_staff, staff_create_staff, shift_get_policy, shift_get_workspace, shift_list_availability, shift_check_conflicts, shift_list_shifts, shift_get_shift, shift_list_templates, shift_create_template, shift_update_template, shift_attendance_exceptions, shift_list_swaps, shift_create_shift, shift_update_shift, shift_reassign_shift, shift_generate_roster, shift_publish_shifts, shift_cancel_shift, shift_review_swap, shift_review_attendance, shift_acknowledge_handover, timesheet_lock_period | Full staff onboarding, recurring shift templates, rostering, attendance & timesheet locking |
| User Tasks & Approvals | work_item_list_tasks, work_item_get_task, work_item_create_task, work_item_update_task, work_item_assign_task, work_item_update_status, work_item_submit_review, work_item_review, staff_workload_overview, staff_assign_balanced_load, manager_list_approvals, manager_batch_decide_approvals | Schedule, assign, track & review user tasks with rollback and workload balancing |
| Inventory & Procurement | inventory_list_balances, inventory_list_movements, inventory_adjust_stock, inventory_list_transfer_requests, inventory_create_transfer_request, inventory_submit_transfer_request, inventory_review_transfer_request, inventory_list_transfers, inventory_get_transfer, inventory_get_packing_list, inventory_dispatch_transfer, inventory_receive_transfer, procurement_list_suppliers, procurement_list_purchase_orders, procurement_get_purchase_order, procurement_create_purchase_order, procurement_submit_purchase_order, procurement_cancel_purchase_order, procurement_receive_goods | Stock adjustments, inter-branch FEFO transfers, purchase orders, and goods receiving |
