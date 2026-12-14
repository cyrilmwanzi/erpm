import * as React from 'react';
import { SEED_WORKSPACE_STATE } from '@/data/seed';
import { addTelemetryBreadcrumb, captureAppError, setTelemetryContext } from '@/lib/telemetry';
import type {
  AuditEntry,
  Branch,
  BranchZone,
  CalendarEvent,
  CatalogItem,
  ErpTask,
  Order,
  OrderStatus,
  PurchaseOrder,
  ScaceWorkspaceState,
  ShiftAssignment,
  ShiftWindowConfig,
  StaffMember,
  StaffStatus,
  StockTransfer,
  Supplier,
  TaskStatus,
  TaskSubtask,
  TransferStatus,
  WorkspaceSettings,
} from '@/types/erp';

const STORAGE_KEY = 'scace-erp-workspace-v1';

function createTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function appendAudit(
  state: ScaceWorkspaceState,
  entry: Omit<AuditEntry, 'id' | 'timestamp'>,
): AuditEntry[] {
  const securityActions = new Set([
    'UPDATE_PERMISSIONS',
    'SECURITY_ACTION_STAFF',
    'RESET_2FA',
    'SIGN_OUT_SESSIONS',
    'TOGGLE_STAFF_STATUS',
    'STAFF_STATUS',
    'INVITE_STAFF',
    'UPDATE_SETTINGS',
  ]);
  const next: AuditEntry = {
    sourceIp: '10.42.18.9',
    module: entry.entityType,
    severity: securityActions.has(entry.action) ? 'security' : 'operations',
    ...entry,
    id: `AUD-${Math.floor(100 + Math.random() * 900)}`,
    timestamp: createTimestamp(),
  };
  return [next, ...state.auditLog].slice(0, 120);
}

export type WorkspaceAction =
  | { type: 'SET_BRANCH'; branchId: string }
  | { type: 'ADJUST_STOCK'; itemId: string; branchId: string; delta: number; reason: string }
  | { type: 'CREATE_ITEM'; item: CatalogItem }
  | { type: 'UPDATE_ITEM'; itemId: string; patch: Partial<CatalogItem> }
  | { type: 'IMPORT_CATALOG_ITEMS'; items: CatalogItem[] }
  | { type: 'CREATE_ORDER'; order: Order }
  | {
      type: 'UPDATE_ORDER';
      orderId: string;
      patch: Partial<Order>;
      auditSummary?: string;
      timelineNote?: { label: string; actor?: string };
    }
  | { type: 'UPDATE_ORDER_STATUS'; orderId: string; status: OrderStatus }
  | { type: 'CREATE_TRANSFER'; transfer: StockTransfer }
  | {
      type: 'UPDATE_TRANSFER';
      transferId: string;
      patch: Partial<StockTransfer>;
      auditSummary?: string;
    }
  | { type: 'ADVANCE_TRANSFER'; transferId: string; nextStatus: TransferStatus }
  | { type: 'CREATE_PO'; po: PurchaseOrder }
  | { type: 'UPDATE_PO'; poId: string; patch: Partial<PurchaseOrder> }
  | {
      type: 'RECEIVE_PO';
      poId: string;
      quantities: Record<string, number>;
      putawayZone?: string;
      discrepancyNotes?: string;
    }
  | { type: 'FLAG_PO_DISCREPANCY'; poId: string; reason: string }
  | { type: 'CREATE_SUPPLIER'; supplier: Supplier }
  | { type: 'UPDATE_SUPPLIER'; supplierId: string; patch: Partial<Supplier>; auditSummary?: string }
  | { type: 'CREATE_BRANCH'; branch: Branch }
  | { type: 'UPDATE_BRANCH'; branchId: string; patch: Partial<Branch> }
  | { type: 'UPSERT_BRANCH_ZONE'; branchId: string; zone: BranchZone }
  | { type: 'INVITE_STAFF'; member: StaffMember }
  | { type: 'UPDATE_STAFF'; staffId: string; patch: Partial<StaffMember> }
  | { type: 'TOGGLE_STAFF_STATUS'; staffId: string; nextStatus: StaffStatus }
  | {
      type: 'SECURITY_ACTION_STAFF';
      staffId: string;
      securityAction: 'RESET_2FA' | 'SIGN_OUT_SESSIONS';
    }
  | { type: 'UPDATE_STAFF_PERMISSIONS'; staffId: string; permissions: StaffMember['permissions'] }
  | { type: 'ASSIGN_SHIFT'; shift: ShiftAssignment }
  | { type: 'UPDATE_SHIFT'; shiftId: string; patch: Partial<ShiftAssignment> }
  | { type: 'DELETE_SHIFT'; shiftId: string }
  | { type: 'SET_SHIFT_WINDOWS'; shiftWindows: ShiftWindowConfig[] }
  | { type: 'AUTO_FILL_SHIFT_GAPS'; branchId: string }
  | { type: 'PUBLISH_ROSTER'; branchId: string }
  | { type: 'CREATE_TASK'; task: ErpTask }
  | { type: 'UPDATE_TASK'; taskId: string; patch: Partial<ErpTask> }
  | { type: 'DELETE_TASK'; taskId: string }
  | { type: 'BULK_UPDATE_TASKS'; taskIds: string[]; patch: Partial<ErpTask> }
  | { type: 'ADD_SUBTASK'; taskId: string; subtask: TaskSubtask }
  | { type: 'DELETE_SUBTASK'; taskId: string; subtaskId: string }
  | { type: 'TOGGLE_SUBTASK'; taskId: string; subtaskId: string }
  | { type: 'ADD_TASK_COMMENT'; taskId: string; author: string; text: string }
  | { type: 'SCHEDULE_EVENT'; event: CalendarEvent }
  | { type: 'UPDATE_CALENDAR_EVENT'; eventId: string; patch: Partial<CalendarEvent> }
  | { type: 'DELETE_CALENDAR_EVENT'; eventId: string }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<WorkspaceSettings> }
  | { type: 'RUN_VALUATION_SNAPSHOT'; timestamp: string }
  | { type: 'HYDRATE_STATE'; state: ScaceWorkspaceState }
  | { type: 'RESET_WORKSPACE' };

export function workspaceReducer(
  state: ScaceWorkspaceState,
  action: WorkspaceAction,
): ScaceWorkspaceState {
  switch (action.type) {
    case 'HYDRATE_STATE':
      return action.state;
    case 'SET_BRANCH':
      return { ...state, activeBranchId: action.branchId };

    case 'ADJUST_STOCK': {
      if (state.settings.stockMovementsFrozen) {
        return {
          ...state,
          auditLog: appendAudit(state, {
            actor: 'Alex Morgan',
            actorRole: 'Operations Lead',
            action: 'STOCK_FREEZE_BLOCK',
            entityType: 'Inventory',
            entityId: action.itemId,
            branchId: action.branchId,
            severity: 'security',
            summary: `Blocked stock adjustment on ${action.itemId} while workspace freeze is active.`,
          }),
        };
      }
      const items = state.items.map((item) => {
        if (item.id !== action.itemId) return item;
        const current = item.stockByBranch[action.branchId] ?? 0;
        const nextQty = Math.max(0, current + action.delta);
        return {
          ...item,
          stockByBranch: {
            ...item.stockByBranch,
            [action.branchId]: nextQty,
          },
        };
      });
      return {
        ...state,
        items,
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'ADJUST_STOCK',
          entityType: 'Inventory',
          entityId: action.itemId,
          branchId: action.branchId,
          summary: `Adjusted ${action.itemId} by ${action.delta > 0 ? `+${action.delta}` : action.delta} at ${action.branchId} (${action.reason}).`,
        }),
      };
    }

    case 'CREATE_ITEM':
      return {
        ...state,
        items: [action.item, ...state.items],
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'CREATE_ITEM',
          entityType: 'Inventory',
          entityId: action.item.id,
          branchId: state.activeBranchId,
          summary: `Created ${action.item.type} catalog entry ${action.item.id} (${action.item.name}).`,
        }),
      };

    case 'UPDATE_ITEM':
      return {
        ...state,
        items: state.items.map((item) =>
          item.id === action.itemId ? { ...item, ...action.patch } : item,
        ),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_ITEM',
          entityType: 'Inventory',
          entityId: action.itemId,
          branchId: state.activeBranchId,
          summary: `Updated catalog record ${action.itemId}.`,
        }),
      };

    case 'IMPORT_CATALOG_ITEMS':
      return {
        ...state,
        items: [...action.items, ...state.items],
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'IMPORT_CATALOG',
          entityType: 'Inventory',
          entityId: `${action.items.length} SKUs`,
          branchId: state.activeBranchId,
          summary: `Imported ${action.items.length} catalog entries into Scace workspace.`,
        }),
      };

    case 'CREATE_ORDER': {
      const shouldReserve = action.order.reserveInventory !== false;
      const items = shouldReserve
        ? state.items.map((item) => {
            const line = action.order.items.find((l) => l.itemId === item.id);
            if (!line || item.type === 'service') return item;
            const cur = item.stockByBranch[action.order.branchId] ?? 0;
            return {
              ...item,
              stockByBranch: {
                ...item.stockByBranch,
                [action.order.branchId]: Math.max(0, cur - line.quantity),
              },
            };
          })
        : state.items;
      return {
        ...state,
        items,
        orders: [action.order, ...state.orders],
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'CREATE_ORDER',
          entityType: 'Order',
          entityId: action.order.id,
          branchId: action.order.branchId,
          summary: `${shouldReserve ? 'Created' : 'Saved draft'} ${action.order.channel} order ${action.order.id} for ${action.order.customerName}.`,
        }),
      };
    }

    case 'UPDATE_ORDER': {
      const existing = state.orders.find((o) => o.id === action.orderId);
      const shouldReserveNow =
        existing && existing.reserveInventory === false && action.patch.reserveInventory === true;
      const items = shouldReserveNow
        ? state.items.map((item) => {
            const line = existing.items.find((l) => l.itemId === item.id);
            if (!line || item.type === 'service') return item;
            const cur = item.stockByBranch[existing.branchId] ?? 0;
            return {
              ...item,
              stockByBranch: {
                ...item.stockByBranch,
                [existing.branchId]: Math.max(0, cur - line.quantity),
              },
            };
          })
        : state.items;
      const orders = state.orders.map((order) => {
        if (order.id !== action.orderId) return order;
        const nextTimeline = action.timelineNote
          ? [
              {
                id: `TL-${Date.now()}`,
                label: action.timelineNote.label,
                actor: action.timelineNote.actor ?? 'Alex Morgan',
                timestamp: createTimestamp(),
                status: 'done' as const,
              },
              ...order.timeline,
            ]
          : order.timeline;
        return {
          ...order,
          ...action.patch,
          timeline: action.patch.timeline ?? nextTimeline,
        };
      });
      return {
        ...state,
        items,
        orders,
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_ORDER',
          entityType: 'Order',
          entityId: action.orderId,
          branchId: existing?.branchId ?? state.activeBranchId,
          summary:
            action.auditSummary ?? `Updated fulfillment configuration for ${action.orderId}.`,
        }),
      };
    }

    case 'UPDATE_ORDER_STATUS': {
      const targetOrder = state.orders.find((o) => o.id === action.orderId);
      const orders = state.orders.map((order) => {
        if (order.id !== action.orderId) return order;
        const nextTimeline = [
          ...order.timeline.map((step) =>
            step.status === 'current' ? { ...step, status: 'done' as const } : step,
          ),
          {
            id: `TL-${Date.now()}`,
            label: `Status updated to ${action.status}`,
            actor: 'Alex Morgan',
            timestamp: createTimestamp(),
            status:
              action.status === 'Fulfilled' || action.status === 'Cancelled'
                ? ('done' as const)
                : ('current' as const),
          },
        ];
        return { ...order, status: action.status, timeline: nextTimeline };
      });
      return {
        ...state,
        orders,
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_ORDER_STATUS',
          entityType: 'Order',
          entityId: action.orderId,
          branchId: targetOrder?.branchId ?? state.activeBranchId,
          summary: `Moved order ${action.orderId} to ${action.status}.`,
        }),
      };
    }

    case 'CREATE_TRANSFER':
      return {
        ...state,
        transfers: [action.transfer, ...state.transfers],
        auditLog: appendAudit(state, {
          actor: action.transfer.createdBy,
          actorRole: 'Warehouse Manager',
          action: 'CREATE_TRANSFER',
          entityType: 'Transfer',
          entityId: action.transfer.id,
          branchId: action.transfer.fromBranchId,
          summary: `Scheduled transfer ${action.transfer.id} (${action.transfer.fromBranchId} -> ${action.transfer.toBranchId}).`,
        }),
      };

    case 'UPDATE_TRANSFER': {
      const target = state.transfers.find((t) => t.id === action.transferId);
      return {
        ...state,
        transfers: state.transfers.map((t) =>
          t.id === action.transferId ? { ...t, ...action.patch } : t,
        ),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_TRANSFER',
          entityType: 'Transfer',
          entityId: action.transferId,
          branchId: target?.fromBranchId ?? state.activeBranchId,
          summary: action.auditSummary ?? `Updated manifest details for ${action.transferId}.`,
        }),
      };
    }

    case 'ADVANCE_TRANSFER': {
      if (state.settings.stockMovementsFrozen) {
        return {
          ...state,
          auditLog: appendAudit(state, {
            actor: 'Alex Morgan',
            actorRole: 'Operations Lead',
            action: 'STOCK_FREEZE_BLOCK',
            entityType: 'Transfer',
            entityId: action.transferId,
            branchId: state.activeBranchId,
            severity: 'security',
            summary: `Blocked transfer transition on ${action.transferId} while stock freeze is active.`,
          }),
        };
      }
      let updatedItems = state.items;
      const transfer = state.transfers.find((t) => t.id === action.transferId);
      if (transfer) {
        if (transfer.status === 'Draft' && action.nextStatus === 'In Transit') {
          updatedItems = state.items.map((item) => {
            const line = transfer.items.find((l) => l.itemId === item.id);
            if (!line) return item;
            const cur = item.stockByBranch[transfer.fromBranchId] ?? 0;
            return {
              ...item,
              stockByBranch: {
                ...item.stockByBranch,
                [transfer.fromBranchId]: Math.max(0, cur - line.requestedQty),
              },
            };
          });
        } else if (
          (transfer.status === 'In Transit' || transfer.status === 'Discrepancy') &&
          action.nextStatus === 'Completed'
        ) {
          updatedItems = state.items.map((item) => {
            const line = transfer.items.find((l) => l.itemId === item.id);
            if (!line) return item;
            const cur = item.stockByBranch[transfer.toBranchId] ?? 0;
            const remainingToReceive = Math.max(
              0,
              (line.shippedQty || line.requestedQty) - line.receivedQty,
            );
            return {
              ...item,
              stockByBranch: {
                ...item.stockByBranch,
                [transfer.toBranchId]: cur + remainingToReceive,
              },
            };
          });
        }
      }
      const transfers = state.transfers.map((t) => {
        if (t.id !== action.transferId) return t;
        return {
          ...t,
          status: action.nextStatus,
          items: t.items.map((line) => ({
            ...line,
            shippedQty:
              action.nextStatus === 'In Transit' || action.nextStatus === 'Completed'
                ? line.requestedQty
                : line.shippedQty,
            receivedQty: action.nextStatus === 'Completed' ? line.requestedQty : line.receivedQty,
            verified: action.nextStatus === 'Completed' ? true : line.verified,
          })),
        };
      });
      return {
        ...state,
        items: updatedItems,
        transfers,
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'ADVANCE_TRANSFER',
          entityType: 'Transfer',
          entityId: action.transferId,
          branchId: transfer?.toBranchId ?? state.activeBranchId,
          summary: `Transitioned transfer ${action.transferId} to ${action.nextStatus}.`,
        }),
      };
    }

    case 'CREATE_PO':
      return {
        ...state,
        purchaseOrders: [action.po, ...state.purchaseOrders],
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'CREATE_PO',
          entityType: 'Reception',
          entityId: action.po.id,
          branchId: action.po.branchId,
          summary: `Issued purchase order ${action.po.id} to supplier ${action.po.supplierId}.`,
        }),
      };

    case 'UPDATE_PO':
      return {
        ...state,
        purchaseOrders: state.purchaseOrders.map((p) =>
          p.id === action.poId ? { ...p, ...action.patch } : p,
        ),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_PO',
          entityType: 'Reception',
          entityId: action.poId,
          branchId: state.activeBranchId,
          summary: `Updated purchase order ${action.poId}.`,
        }),
      };

    case 'RECEIVE_PO': {
      const po = state.purchaseOrders.find((p) => p.id === action.poId);
      if (!po) return state;
      if (state.settings.stockMovementsFrozen) {
        return {
          ...state,
          auditLog: appendAudit(state, {
            actor: 'Marcus Vance',
            actorRole: 'Warehouse Manager',
            action: 'STOCK_FREEZE_BLOCK',
            entityType: 'Reception',
            entityId: po.id,
            branchId: po.branchId,
            severity: 'security',
            summary: `Blocked putaway for ${po.id} while stock freeze is active.`,
          }),
        };
      }

      let totalDelta = 0;
      const updatedItems = state.items.map((item) => {
        const line = po.items.find((l) => l.itemId === item.id);
        if (!line) return item;
        const incoming = action.quantities[line.itemId] ?? 0;
        if (incoming <= 0) return item;
        totalDelta += incoming;
        const cur = item.stockByBranch[po.branchId] ?? 0;
        return {
          ...item,
          stockByBranch: {
            ...item.stockByBranch,
            [po.branchId]: cur + incoming,
          },
        };
      });

      const grnPrefix = state.settings.prefixes?.grn ?? 'GRN-';
      const newReceipt =
        totalDelta > 0
          ? {
              id: `${grnPrefix}2026-${Math.floor(420 + Math.random() * 500)}`,
              receivedAt: createTimestamp(),
              inspector: 'Marcus Vance',
              putawayZone: action.putawayZone ?? 'ZONE-A1 (Primary Racks)',
              unitsAccepted: totalDelta,
              discrepancyNotes: action.discrepancyNotes,
            }
          : null;

      const purchaseOrders = state.purchaseOrders.map((p) => {
        if (p.id !== action.poId) return p;
        const nextItems = p.items.map((line) => {
          const added = action.quantities[line.itemId] ?? 0;
          return {
            ...line,
            receivedQty: Math.min(line.orderedQty, line.receivedQty + added),
          };
        });
        const allDone = nextItems.every((l) => l.receivedQty >= l.orderedQty);
        const anyDone = nextItems.some((l) => l.receivedQty > 0);
        return {
          ...p,
          items: nextItems,
          status: allDone ? ('Received' as const) : anyDone ? ('Partial' as const) : p.status,
          linkedReceipts: newReceipt ? [newReceipt, ...(p.linkedReceipts ?? [])] : p.linkedReceipts,
        };
      });

      return {
        ...state,
        items: updatedItems,
        purchaseOrders,
        auditLog: appendAudit(state, {
          actor: 'Marcus Vance',
          actorRole: 'Warehouse Manager',
          action: 'RECEIVE_GOODS',
          entityType: 'Reception',
          entityId: po.id,
          branchId: po.branchId,
          summary: `Checked in ${totalDelta} units on ${po.id} into ${po.branchId}${action.putawayZone ? ` (${action.putawayZone})` : ''}.`,
        }),
      };
    }

    case 'FLAG_PO_DISCREPANCY': {
      const targetPo = state.purchaseOrders.find((p) => p.id === action.poId);
      if (!targetPo) return state;
      return {
        ...state,
        purchaseOrders: state.purchaseOrders.map((p) =>
          p.id !== action.poId
            ? p
            : {
                ...p,
                status: 'QA Hold',
                discrepancyReason: action.reason,
              },
        ),
        auditLog: appendAudit(state, {
          actor: 'Marcus Vance',
          actorRole: 'Warehouse Manager',
          action: 'FLAG_DISCREPANCY',
          entityType: 'Reception',
          entityId: action.poId,
          branchId: targetPo.branchId,
          summary: `Placed ${action.poId} on QA Hold: ${action.reason}.`,
        }),
      };
    }

    case 'CREATE_SUPPLIER':
      return {
        ...state,
        suppliers: [action.supplier, ...state.suppliers],
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'CREATE_SUPPLIER',
          entityType: 'Supplier',
          entityId: action.supplier.id,
          branchId: state.activeBranchId,
          summary: `Onboarded supplier ${action.supplier.name} (${action.supplier.id}).`,
        }),
      };

    case 'UPDATE_SUPPLIER':
      return {
        ...state,
        suppliers: state.suppliers.map((s) =>
          s.id === action.supplierId ? { ...s, ...action.patch } : s,
        ),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_SUPPLIER',
          entityType: 'Supplier',
          entityId: action.supplierId,
          branchId: state.activeBranchId,
          summary:
            action.auditSummary ??
            `Updated vendor terms and SLA configuration for ${action.supplierId}.`,
        }),
      };

    case 'CREATE_BRANCH':
      return {
        ...state,
        branches: [...state.branches, action.branch],
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'CREATE_BRANCH',
          entityType: 'Branch',
          entityId: action.branch.id,
          branchId: action.branch.id,
          summary: `Registered branch location ${action.branch.id} — ${action.branch.name}.`,
        }),
      };

    case 'UPDATE_BRANCH':
      return {
        ...state,
        branches: state.branches.map((b) =>
          b.id === action.branchId ? { ...b, ...action.patch } : b,
        ),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_BRANCH',
          entityType: 'Branch',
          entityId: action.branchId,
          branchId: action.branchId,
          summary: `Updated branch settings for ${action.branchId}.`,
        }),
      };

    case 'UPSERT_BRANCH_ZONE': {
      const branches = state.branches.map((b) => {
        if (b.id !== action.branchId) return b;
        const exists = b.zones.some((z) => z.id === action.zone.id);
        const zones = exists
          ? b.zones.map((z) => (z.id === action.zone.id ? action.zone : z))
          : [...b.zones, action.zone];
        return { ...b, zones };
      });
      return {
        ...state,
        branches,
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_ZONE',
          entityType: 'Branch',
          entityId: action.zone.code,
          branchId: action.branchId,
          summary: `Updated storage zone ${action.zone.code} (${action.zone.utilizationPct}% used) at ${action.branchId}.`,
        }),
      };
    }

    case 'INVITE_STAFF':
      return {
        ...state,
        staff: [action.member, ...state.staff],
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'INVITE_STAFF',
          entityType: 'Staff',
          entityId: action.member.id,
          branchId: action.member.branchId,
          summary: `Invited ${action.member.name} as ${action.member.role} (${action.member.branchId}).`,
        }),
      };

    case 'UPDATE_STAFF':
      return {
        ...state,
        staff: state.staff.map((m) => (m.id === action.staffId ? { ...m, ...action.patch } : m)),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_STAFF',
          entityType: 'Staff',
          entityId: action.staffId,
          branchId: action.patch.branchId ?? state.activeBranchId,
          summary: `Updated profile and branch access settings for ${action.staffId}.`,
        }),
      };

    case 'TOGGLE_STAFF_STATUS':
      return {
        ...state,
        staff: state.staff.map((m) =>
          m.id !== action.staffId
            ? m
            : {
                ...m,
                status: action.nextStatus,
                recentActivity: [
                  {
                    id: `ACT-${Date.now()}`,
                    action:
                      action.nextStatus === 'Suspended'
                        ? 'Workspace access suspended'
                        : `Account status changed to ${action.nextStatus}`,
                    targetId: m.id,
                    branchId: m.branchId,
                    timestamp: createTimestamp(),
                    ip: '10.42.18.9',
                  },
                  ...m.recentActivity,
                ],
              },
        ),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'STAFF_STATUS',
          entityType: 'Staff',
          entityId: action.staffId,
          branchId: state.activeBranchId,
          summary: `Set ${action.staffId} status to ${action.nextStatus}.`,
        }),
      };

    case 'SECURITY_ACTION_STAFF':
      return {
        ...state,
        staff: state.staff.map((m) => {
          if (m.id !== action.staffId) return m;
          const isReset = action.securityAction === 'RESET_2FA';
          return {
            ...m,
            twoFactorEnabled: isReset ? false : (m.twoFactorEnabled ?? true),
            activeSessions: isReset ? (m.activeSessions ?? 2) : 0,
            recentActivity: [
              {
                id: `ACT-${Date.now()}`,
                action: isReset
                  ? 'Reset two-factor TOTP enrollment'
                  : 'Terminated all active device sessions',
                targetId: m.id,
                branchId: m.branchId,
                timestamp: createTimestamp(),
                ip: '10.42.18.9',
              },
              ...m.recentActivity,
            ],
          };
        }),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: action.securityAction,
          entityType: 'Staff',
          entityId: action.staffId,
          branchId: state.activeBranchId,
          summary:
            action.securityAction === 'RESET_2FA'
              ? `Reset 2FA TOTP enrollment for ${action.staffId}.`
              : `Signed out all active sessions for ${action.staffId}.`,
        }),
      };

    case 'UPDATE_STAFF_PERMISSIONS':
      return {
        ...state,
        staff: state.staff.map((m) =>
          m.id === action.staffId ? { ...m, permissions: action.permissions } : m,
        ),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_PERMISSIONS',
          entityType: 'Staff',
          entityId: action.staffId,
          branchId: state.activeBranchId,
          summary: `Updated RBAC permissions matrix for ${action.staffId}.`,
        }),
      };

    case 'ASSIGN_SHIFT':
      return {
        ...state,
        shifts: [action.shift, ...state.shifts],
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'ASSIGN_SHIFT',
          entityType: 'Staff',
          entityId: action.shift.staffId,
          branchId: action.shift.branchId,
          summary: `Assigned ${action.shift.dayOfWeek} ${action.shift.shiftWindow} shift at ${action.shift.branchId}.`,
        }),
      };

    case 'UPDATE_SHIFT':
      return {
        ...state,
        shifts: state.shifts.map((s) => (s.id === action.shiftId ? { ...s, ...action.patch } : s)),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_SHIFT',
          entityType: 'Staff',
          entityId: action.patch.staffId ?? action.shiftId,
          branchId: action.patch.branchId ?? state.activeBranchId,
          summary: `Updated shift assignment ${action.shiftId}.`,
        }),
      };

    case 'DELETE_SHIFT': {
      const target = state.shifts.find((s) => s.id === action.shiftId);
      return {
        ...state,
        shifts: state.shifts.filter((s) => s.id !== action.shiftId),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'DELETE_SHIFT',
          entityType: 'Staff',
          entityId: action.shiftId,
          branchId: target?.branchId ?? state.activeBranchId,
          summary: `Removed shift ${action.shiftId} (${target?.dayOfWeek ?? ''} ${target?.shiftWindow ?? ''}).`,
        }),
      };
    }

    case 'SET_SHIFT_WINDOWS':
      return {
        ...state,
        shiftWindows: action.shiftWindows,
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_SHIFT_WINDOWS',
          entityType: 'Settings',
          entityId: `${action.shiftWindows.length} windows`,
          branchId: state.activeBranchId,
          summary: `Customized ${action.shiftWindows.length} shift time periods in roster schedule.`,
        }),
      };

    case 'AUTO_FILL_SHIFT_GAPS': {
      const candidates = state.staff.filter(
        (m) =>
          m.status === 'Active' && (action.branchId === 'ALL' || m.branchId === action.branchId),
      );
      const fallbackPool =
        candidates.length > 0 ? candidates : state.staff.filter((m) => m.status === 'Active');
      let filledCount = 0;
      let cursor = 0;
      const shifts = state.shifts.map((s) => {
        if (s.status !== 'Open') return s;
        if (action.branchId !== 'ALL' && s.branchId !== action.branchId) return s;
        const candidate = fallbackPool[cursor % Math.max(1, fallbackPool.length)];
        cursor += 1;
        if (!candidate) return s;
        filledCount += 1;
        return {
          ...s,
          staffId: candidate.id,
          status: 'Confirmed' as const,
        };
      });
      return {
        ...state,
        shifts,
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'AUTO_FILL_SHIFTS',
          entityType: 'Staff',
          entityId: `${filledCount} shifts`,
          branchId: action.branchId,
          summary: `Auto-filled ${filledCount} open shift gaps for ${action.branchId}.`,
        }),
      };
    }

    case 'PUBLISH_ROSTER': {
      let publishedCount = 0;
      const shifts = state.shifts.map((s) => {
        if (s.status !== 'Pending') return s;
        if (action.branchId !== 'ALL' && s.branchId !== action.branchId) return s;
        publishedCount += 1;
        return { ...s, status: 'Confirmed' as const };
      });
      return {
        ...state,
        shifts,
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'PUBLISH_ROSTER',
          entityType: 'Staff',
          entityId: action.branchId,
          branchId: action.branchId,
          summary: `Published weekly roster (${publishedCount} pending shifts confirmed).`,
        }),
      };
    }

    case 'CREATE_TASK':
      return {
        ...state,
        tasks: [action.task, ...state.tasks],
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'CREATE_TASK',
          entityType: 'Task',
          entityId: action.task.id,
          branchId: action.task.branchId,
          summary: `Assigned task ${action.task.id}: ${action.task.title}.`,
        }),
      };

    case 'UPDATE_TASK': {
      const targetTask = state.tasks.find((t) => t.id === action.taskId);
      return {
        ...state,
        tasks: state.tasks.map((task) => {
          if (task.id !== action.taskId) return task;
          const nextStatus: TaskStatus = action.patch.status ?? task.status;
          const nextProgress =
            nextStatus === 'Completed' ? 100 : (action.patch.progress ?? task.progress);
          return { ...task, ...action.patch, progress: nextProgress };
        }),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_TASK',
          entityType: 'Task',
          entityId: action.taskId,
          branchId: action.patch.branchId ?? targetTask?.branchId ?? state.activeBranchId,
          summary: `Updated task ${action.taskId}${action.patch.status ? ` (${action.patch.status})` : ''}.`,
        }),
      };
    }

    case 'DELETE_TASK': {
      const targetTask = state.tasks.find((t) => t.id === action.taskId);
      return {
        ...state,
        tasks: state.tasks.filter((task) => task.id !== action.taskId),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'DELETE_TASK',
          entityType: 'Task',
          entityId: action.taskId,
          branchId: targetTask?.branchId ?? state.activeBranchId,
          summary: `Deleted task ${action.taskId}${targetTask ? `: ${targetTask.title}` : ''}.`,
        }),
      };
    }

    case 'BULK_UPDATE_TASKS':
      return {
        ...state,
        tasks: state.tasks.map((task) => {
          if (!action.taskIds.includes(task.id)) return task;
          const nextStatus: TaskStatus = action.patch.status ?? task.status;
          const nextProgress =
            nextStatus === 'Completed' ? 100 : (action.patch.progress ?? task.progress);
          return { ...task, ...action.patch, progress: nextProgress };
        }),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'BULK_UPDATE_TASKS',
          entityType: 'Task',
          entityId: `${action.taskIds.length} tasks`,
          branchId: state.activeBranchId,
          summary: `Bulk updated ${action.taskIds.length} operational tasks.`,
        }),
      };

    case 'ADD_SUBTASK':
      return {
        ...state,
        tasks: state.tasks.map((task) => {
          if (task.id !== action.taskId) return task;
          const subtasks = [...task.subtasks, action.subtask];
          const doneCount = subtasks.filter((s) => s.completed).length;
          const progress = Math.round((doneCount / subtasks.length) * 100);
          return {
            ...task,
            subtasks,
            progress,
            status:
              progress === 100
                ? 'Completed'
                : task.status === 'Completed'
                  ? 'In Progress'
                  : task.status,
          };
        }),
      };

    case 'DELETE_SUBTASK':
      return {
        ...state,
        tasks: state.tasks.map((task) => {
          if (task.id !== action.taskId) return task;
          const subtasks = task.subtasks.filter((s) => s.id !== action.subtaskId);
          const doneCount = subtasks.filter((s) => s.completed).length;
          const progress =
            subtasks.length > 0 ? Math.round((doneCount / subtasks.length) * 100) : task.progress;
          return { ...task, subtasks, progress };
        }),
      };

    case 'TOGGLE_SUBTASK':
      return {
        ...state,
        tasks: state.tasks.map((task) => {
          if (task.id !== action.taskId) return task;
          const subtasks = task.subtasks.map((sub) =>
            sub.id === action.subtaskId ? { ...sub, completed: !sub.completed } : sub,
          );
          const doneCount = subtasks.filter((s) => s.completed).length;
          const progress =
            subtasks.length > 0 ? Math.round((doneCount / subtasks.length) * 100) : task.progress;
          return {
            ...task,
            subtasks,
            progress,
            status: progress === 100 ? 'Completed' : task.status,
          };
        }),
      };

    case 'ADD_TASK_COMMENT':
      return {
        ...state,
        tasks: state.tasks.map((task) =>
          task.id !== action.taskId
            ? task
            : {
                ...task,
                comments: [
                  ...task.comments,
                  {
                    id: `CMT-${Date.now()}`,
                    author: action.author,
                    text: action.text,
                    timestamp: 'Just now',
                  },
                ],
              },
        ),
      };

    case 'SCHEDULE_EVENT':
      return {
        ...state,
        events: [action.event, ...state.events],
        auditLog: appendAudit(state, {
          actor: action.event.ownerName,
          actorRole: 'Operations Lead',
          action: 'SCHEDULE_EVENT',
          entityType: 'Task',
          entityId: action.event.id,
          branchId: action.event.branchId,
          summary: `Scheduled calendar event "${action.event.title}" on ${action.event.date}.`,
        }),
      };

    case 'UPDATE_CALENDAR_EVENT': {
      const target = state.events.find((e) => e.id === action.eventId);
      return {
        ...state,
        events: state.events.map((evt) =>
          evt.id === action.eventId ? { ...evt, ...action.patch } : evt,
        ),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_EVENT',
          entityType: 'Task',
          entityId: action.eventId,
          branchId: action.patch.branchId ?? target?.branchId ?? state.activeBranchId,
          summary: `Updated calendar event "${action.patch.title ?? target?.title ?? action.eventId}".`,
        }),
      };
    }

    case 'DELETE_CALENDAR_EVENT': {
      const target = state.events.find((e) => e.id === action.eventId);
      return {
        ...state,
        events: state.events.filter((evt) => evt.id !== action.eventId),
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'DELETE_EVENT',
          entityType: 'Task',
          entityId: action.eventId,
          branchId: target?.branchId ?? state.activeBranchId,
          summary: `Removed calendar event "${target?.title ?? action.eventId}".`,
        }),
      };
    }

    case 'UPDATE_SETTINGS':
      return {
        ...state,
        settings: { ...state.settings, ...action.settings },
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'UPDATE_SETTINGS',
          entityType: 'Settings',
          entityId: state.settings.workspaceCode,
          branchId: 'ALL',
          severity: 'security',
          summary: 'Updated Scace workspace configuration defaults.',
        }),
      };

    case 'RUN_VALUATION_SNAPSHOT':
      return {
        ...state,
        settings: { ...state.settings, lastValuationSnapshotAt: action.timestamp },
        auditLog: appendAudit(state, {
          actor: 'Alex Morgan',
          actorRole: 'Operations Lead',
          action: 'VALUATION_SNAPSHOT',
          entityType: 'Inventory',
          entityId: state.settings.valuationMethod,
          branchId: state.activeBranchId,
          summary: `Captured ${state.settings.valuationMethod} stock valuation snapshot at ${action.timestamp}.`,
        }),
      };

    case 'RESET_WORKSPACE':
      return SEED_WORKSPACE_STATE;
  }
}

function loadInitialState(): ScaceWorkspaceState {
  if (typeof window === 'undefined') {
    return SEED_WORKSPACE_STATE;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED_WORKSPACE_STATE;
    const parsed = JSON.parse(raw) as Partial<ScaceWorkspaceState>;
    if (!parsed || !Array.isArray(parsed.items) || !Array.isArray(parsed.branches)) {
      return SEED_WORKSPACE_STATE;
    }
    return { ...SEED_WORKSPACE_STATE, ...parsed };
  } catch (error) {
    captureAppError(error, { source: 'workspace_storage.read' });
    return SEED_WORKSPACE_STATE;
  }
}

interface WorkspaceContextValue {
  state: ScaceWorkspaceState;
  dispatch: React.Dispatch<WorkspaceAction>;
  hydrated: boolean;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = React.useReducer(workspaceReducer, SEED_WORKSPACE_STATE);
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    const saved = loadInitialState();
    if (saved !== SEED_WORKSPACE_STATE) {
      dispatch({ type: 'HYDRATE_STATE', state: saved });
    }
    setHydrated(true);
  }, []);

  React.useEffect(() => {
    if (typeof window !== 'undefined' && hydrated) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (error) {
        captureAppError(error, { source: 'workspace_storage.write' });
      }
    }
  }, [state, hydrated]);

  React.useEffect(() => {
    setTelemetryContext({
      activeBranchId: state.activeBranchId,
      workspaceCode: state.settings.workspaceCode,
      companyName: state.settings.companyName,
    });
  }, [state.activeBranchId, state.settings.workspaceCode, state.settings.companyName]);

  const trackedDispatch = React.useCallback((action: WorkspaceAction) => {
    if (action.type !== 'HYDRATE_STATE') {
      addTelemetryBreadcrumb(`dispatch:${action.type}`, {
        actionType: action.type,
      });
    }
    dispatch(action);
  }, []);

  const value = React.useMemo(
    () => ({ state, dispatch: trackedDispatch, hydrated }),
    [state, trackedDispatch, hydrated],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within WorkspaceProvider');
  }
  return ctx;
}
