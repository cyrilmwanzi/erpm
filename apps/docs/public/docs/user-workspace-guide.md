# Workspace & Daily Operations

> Scace brings multi-branch inventory, point-of-sale checkout, procurement, manufacturing, workforce shifts, and M-Pesa collections into one organization workspace at https://app.scace.io.

- Category: User Guides
- Track: overview
- HTML URL: https://docs.scace.io/docs/user-workspace-guide
- Markdown URL: https://docs.scace.io/docs/user-workspace-guide.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Organizations, Branches & Team Roles

Every company operates inside an isolated Organization workspace. Owners and administrators configure company details, currency (default KES), timezone, tax defaults, and branch warehouses or retail locations before inviting team members.

- **Organization Roles**: Assign owner, admin, manager, member, or viewer roles per user. Sensitive controls like M-Pesa Daraja keys, SSO setup, and MCP governance remain restricted to owners and admins.
- **Multi-Branch Topology**: Create warehouses and retail branches with GPS coordinates and geofence radii. Inventory lots, POS terminals, and staff shifts scope cleanly to each branch.
- **Approval Inbox**: Branch managers review shift attendance exceptions, work-item sign-offs, stock transfer requests, and shift swaps in one unified Manager Approval queue.

## 2. Core Daily Operational Workflows

| Workflow | Who Uses It | What Happens in Scace |
| --- | --- | --- |
| Catalog & FEFO Stock | Inventory & Warehouse | Track perishable batches by expiry date, enforce First-Expired-First-Out picking, and quarantine expired lots automatically. |
| Inter-Branch Transfers | Branch & Warehouse | Request stock replenishment, approve & reserve source inventory, print A4 PDF/CSV packing lists, and receive with variance notes. |
| Procurement & Bills | Purchasing & Finance | Issue purchase orders to suppliers, log goods receipts into branch lots, and reconcile vendor bills. |
| POS & M-Pesa Sales | Cashiers & Supervisors | Pair store registers to https://api.scace.io, accept Cash or M-Pesa STK Push payments, print receipts, and close shift Z-reports. |
| Workforce Shifts | Managers & Operators | Publish weekly rosters, verify geofenced clock-ins, complete shift checklists, and lock approved payroll periods. |

## 3. Free Trials, Plans & M-Pesa Billing

New workspaces start automatically on a free trial with full operational access. If a trial or subscription invoice passes its due date, Scace enters a grace window before restricting mutations until an administrator settles the renewal invoice via M-Pesa.

> **NOTE — Need API Automation or AI Agents?**: Connect external AI assistants via the MCP tab (https://api.scace.io/mcp), pair store hardware via the POS tab, or explore all REST endpoints at docs.scace.io/api.
