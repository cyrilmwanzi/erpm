export type BranchType = 'Hub' | 'Flagship' | 'Retail';
export type BranchStatus = 'Operational' | 'Maintenance';

export type ZoneStatus = 'Operational' | 'Near Full' | 'Receiving' | 'QA Hold';

export interface BranchZone {
  id: string;
  code: string;
  name: string;
  temperature: string;
  racks: number;
  utilizationPct: number;
  binRange?: string;
  skuCount?: number;
  status?: ZoneStatus;
}

export interface Branch {
  id: string;
  code?: string;
  name: string;
  type: BranchType;
  city: string;
  state: string;
  address: string;
  managerId: string;
  capacityUsed: number;
  capacityTotal: number;
  status: BranchStatus;
  zones: BranchZone[];
  operatingHours?: string;
  defaultReceivingZone?: string;
  capacityAlertThreshold?: number;
  allowInterBranchTransfers?: boolean;
  autoLowStockAlerts?: boolean;
}

export type SupplierStatus = 'Active' | 'Pending Review' | 'Blocked';

export interface SupplierContact {
  id: string;
  name: string;
  role: string;
  department: 'Account Rep' | 'Logistics & Dispatch' | 'Billing & AP' | 'Quality Assurance';
  email: string;
  phone: string;
  isPrimary?: boolean;
}

export type SupplierDocumentStatus = 'Verified' | 'Expiring Soon' | 'Pending' | 'Expired';

export interface SupplierDocument {
  id: string;
  title: string;
  category: 'Contract / MSA' | 'Tax / W-9' | 'Insurance (COI)' | 'Quality & Compliance';
  referenceCode: string;
  expiresAt: string;
  status: SupplierDocumentStatus;
}

export interface SupplierNote {
  id: string;
  author: string;
  category: 'QBR Review' | 'Pricing' | 'Quality / QA' | 'Logistics';
  timestamp: string;
  text: string;
}

export interface Supplier {
  id: string;
  code?: string;
  name: string;
  category: string;
  contactName: string;
  email: string;
  phone: string;
  leadTimeDays: number;
  rating: number;
  onTimeRate: number;
  status: SupplierStatus;
  city: string;
  address?: string;
  website?: string;
  paymentTerms?: string;
  discountTerms?: string;
  incoterms?: string;
  contractRenewal?: string;
  taxId?: string;
  primaryBranchId?: string;
  minOrderValue?: number;
  fillRatePct?: number;
  defectRatePct?: number;
  ytdSpend?: number;
  contacts?: SupplierContact[];
  documents?: SupplierDocument[];
  notes?: SupplierNote[];
}

export type ItemType = 'physical' | 'service' | 'bundle' | 'raw_material';
export type ItemStatus = 'Active' | 'Draft' | 'Archived';
export type ItemUsage = 'sellable' | 'raw-material' | 'non-stocked';

export interface ItemVariant {
  id: string;
  skuSuffix: string;
  name: string;
  size: string;
  color: string;
  stockQty: number;
  priceDelta: number;
}

export interface PricingTier {
  id: string;
  tierName: string;
  minQty: number;
  unitPrice: number;
  marginPct: number;
  ruleId?: string;
  priceBookId?: string;
  source?: 'base' | 'rule' | 'plan' | 'wholesale';
}

export interface ItemChannelFlags {
  posCheckout: boolean;
  b2bPortal: boolean;
  trackSerialLot: boolean;
  allowBackorder: boolean;
}

export interface ItemFulfillmentRules {
  requireWorkOrderNotes: boolean;
  allowBundleInclusion: boolean;
  autoDeductBom: boolean;
  hideFromPos: boolean;
  lowStockPoAlert: boolean;
}

export interface CatalogItem {
  id: string;
  sku: string;
  barcode?: string;
  brand?: string;
  name: string;
  type: ItemType;
  itemUsage?: ItemUsage;
  variantKind?: 'STANDARD' | 'TEMPLATE' | 'VARIANT';
  parentItemId?: string | null;
  currency?: string;
  version?: number;
  metadata?: Record<string, unknown> | null;
  category: string;
  unit: string;
  costBasis: number;
  unitPrice: number;
  wholesalePrice?: number;
  reorderPoint: number;
  targetStockQty?: number | null;
  trackExpiry?: boolean;
  shelfLifeDays?: number | null;
  expiryWarningDays?: number | null;
  expiryCriticalDays?: number | null;
  lotAllocationStrategy?: 'FEFO' | 'FIFO';
  leadTimeDays?: number;
  supplierId: string;
  status: ItemStatus;
  description: string;
  taxClass?: string;
  kraTaxCode?: 'A' | 'B' | 'C' | 'D' | 'E';
  kraItemClassCode?: string | null;
  kraItemTypeCode?: string | null;
  kraPackagingUnitCode?: string | null;
  kraQuantityUnitCode?: string | null;
  kraOriginNationCode?: string | null;
  kraRegisteredItemCode?: string | null;
  kraLastSyncedAt?: string | null;
  kraLastSyncError?: string | null;
  glRevenueAccount?: string;
  glCogsAccount?: string;
  glAssetAccount?: string;
  billingModel?: string;
  stockByBranch: Record<string, number>;
  variants: ItemVariant[];
  pricingTiers: PricingTier[];
  bundleComponents?: { itemId: string; quantity: number }[];
  bundleAssembly?: 'virtual' | 'physical';
  serviceDurationMins?: number;
  slaTier?: string;
  serviceConfig?: {
    requiredRole: string;
    hubBranchId: string;
    surchargeWeekendPct?: number;
  };
  linkedServiceIds?: string[];
  channelFlags?: ItemChannelFlags;
  fulfillmentRules?: ItemFulfillmentRules;
  recentUpdates?: {
    id: string;
    summary: string;
    actor: string;
    timestamp: string;
  }[];
}

export type OrderStatus = 'Pending' | 'Processing' | 'Shipped' | 'Fulfilled' | 'Cancelled';
export type OrderChannel = 'Wholesale B2B' | 'Retail POS' | 'Online';

export interface OrderLineItem {
  itemId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface OrderTimelineStep {
  id: string;
  label: string;
  actor: string;
  timestamp: string;
  status: 'done' | 'current' | 'pending';
}

export interface OrderCarton {
  id: string;
  contents: string;
  dimensions: string;
  weightKg: number;
  labelPrinted: boolean;
}

export interface Order {
  id: string;
  customerName: string;
  customerEmail: string;
  channel: OrderChannel;
  branchId: string;
  status: OrderStatus;
  createdAt: string;
  dueDate: string;
  carrier: string;
  trackingCode: string;
  items: OrderLineItem[];
  shippingFee: number;
  taxRate: number;
  timeline: OrderTimelineStep[];
  customerPoRef?: string;
  fulfillmentMethod?: string;
  dispatchDock?: string;
  signatureInsurance?: string;
  destinationAddress?: string;
  receivingContact?: string;
  deliveryNotes?: string;
  liftgateRequired?: boolean;
  paymentTerms?: string;
  discountAmount?: number;
  taxExemptLabel?: string;
  palletSpec?: string;
  reserveInventory?: boolean;
  packedQtyByItemId?: Record<string, number>;
  pickBinByItemId?: Record<string, string>;
  cartons?: OrderCarton[];
}

export type TransferStatus = 'Draft' | 'In Transit' | 'Discrepancy' | 'Completed';

export interface TransferLineItem {
  itemId: string;
  sku: string;
  name: string;
  requestedQty: number;
  shippedQty: number;
  receivedQty: number;
  lotNumber?: string;
  binLocation?: string;
  verified?: boolean;
}

export interface StockTransfer {
  id: string;
  manifestId: string;
  fromBranchId: string;
  toBranchId: string;
  status: TransferStatus;
  priority: 'Standard' | 'Urgent';
  carrier: string;
  scheduledDate: string;
  createdBy: string;
  items: TransferLineItem[];
  notes: string;
  sealNumber?: string;
  cartons?: number;
  pallets?: number;
  weightKg?: number;
  pickedBy?: string;
  qaVerifiedBy?: string;
  carrierHandoverBy?: string;
}

export type POStatus = 'Draft' | 'Ordered' | 'Partial' | 'Received' | 'QA Hold';

export interface POLineItem {
  itemId: string;
  sku: string;
  name: string;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
}

export interface GoodsReceiptRecord {
  id: string;
  receivedAt: string;
  inspector: string;
  putawayZone: string;
  unitsAccepted: number;
  discrepancyNotes?: string;
}

export interface PurchaseOrder {
  id: string;
  supplierId: string;
  branchId: string;
  status: POStatus;
  expectedDate: string;
  createdAt: string;
  dockBay: string;
  items: POLineItem[];
  notes: string;
  paymentTerms?: string;
  incoterms?: string;
  freightCost?: number;
  importDuties?: number;
  approvedBy?: string;
  discrepancyReason?: string;
  linkedReceipts?: GoodsReceiptRecord[];
}

export type StaffStatus = 'Active' | 'On Leave' | 'Invited' | 'Suspended';

export interface StaffPermission {
  module: string;
  view: boolean;
  edit: boolean;
  approve: boolean;
  exportDelete?: boolean;
}

export interface StaffActivity {
  id: string;
  action: string;
  targetId?: string;
  branchId?: string;
  timestamp: string;
  ip: string;
}

export interface StaffBranchAssignment {
  branchId: string;
  zones: string;
  scope: 'Primary' | 'Secondary';
}

export interface StaffMember {
  id: string;
  name: string;
  initials: string;
  email: string;
  role: string;
  branchId: string;
  department: string;
  status: StaffStatus;
  avatarColor: string;
  phone: string;
  reportingManager?: string;
  defaultShift?: string;
  rolePreset?: string;
  twoFactorEnabled?: boolean;
  activeSessions?: number;
  assignedBranches?: StaffBranchAssignment[];
  permissions: StaffPermission[];
  recentActivity: StaffActivity[];
}

export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface ShiftWindowConfig {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
}

export interface ShiftAssignment {
  id: string;
  staffId: string;
  branchId: string;
  dayOfWeek: DayOfWeek;
  shiftWindow: string;
  startTime?: string;
  endTime?: string;
  zone: string;
  status: 'Confirmed' | 'Pending' | 'Open' | 'Leave';
  notes?: string;
  date?: string;
  overtimeHours?: number;
}

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type TaskStatus = 'To Do' | 'In Progress' | 'Overdue' | 'Completed';

export interface TaskSubtask {
  id: string;
  title: string;
  completed: boolean;
  assigneeName: string;
  dueDate: string;
}

export interface TaskAttachment {
  id: string;
  name: string;
  size: string;
  type: 'PDF' | 'CSV' | 'IMG';
}

export interface TaskComment {
  id: string;
  author: string;
  text: string;
  timestamp: string;
}

export interface ErpTask {
  id: string;
  title: string;
  description: string;
  project: string;
  sectionLabel: string;
  priority: TaskPriority;
  status: TaskStatus;
  startDate?: string;
  dueDate: string;
  estimatedHours?: number;
  createdAt: string;
  progress: number;
  assigneeIds: string[];
  branchId: string;
  linkedEntity?: string;
  attachments: TaskAttachment[];
  subtasks: TaskSubtask[];
  comments: TaskComment[];
}

export type CalendarCategory = 'reception' | 'transfer' | 'shift' | 'audit';

export interface CalendarEvent {
  id: string;
  title: string;
  category: CalendarCategory;
  date: string;
  timeRange: string;
  branchId: string;
  ownerName: string;
  linkedRoute: string;
  linkedLabel: string;
  notes: string;
}

export type AuditEntityType =
  | 'Inventory'
  | 'Order'
  | 'Transfer'
  | 'Reception'
  | 'Supplier'
  | 'Branch'
  | 'Staff'
  | 'Task'
  | 'Settings';

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: string;
  action: string;
  entityType: AuditEntityType;
  entityId: string;
  branchId: string;
  summary: string;
  module?: string;
  sourceIp?: string;
  severity?: 'operations' | 'security';
}

export type SupportedCurrency = 'USD' | 'EUR' | 'GBP' | 'KES';

export interface WorkspaceSettings {
  companyName: string;
  workspaceCode: string;
  taxId?: string;
  timezone?: string;
  fiscalYearStart?: string;
  currency: SupportedCurrency;
  taxRatePct: number;
  defaultTaxClass?: string;
  defaultPaymentTerms?: string;
  valuationMethod: 'FIFO' | 'LIFO' | 'Weighted Average';
  negativeStockPolicy?: 'Block' | 'Warn' | 'Allow';
  lowStockThreshold: number;
  autoApproveTransfersUnder: number;
  digestNotifications: boolean;
  strictDockVerification: boolean;
  stockMovementsFrozen?: boolean;
  lastValuationSnapshotAt?: string;
  prefixes?: {
    order: string;
    transfer: string;
    grn: string;
    po: string;
  };
  integrations?: {
    posWebhook: boolean;
    carrierTrackingApi: boolean;
    erpRestApi: boolean;
  };
}

export interface ScaceWorkspaceState {
  activeBranchId: string;
  branches: Branch[];
  suppliers: Supplier[];
  items: CatalogItem[];
  orders: Order[];
  transfers: StockTransfer[];
  purchaseOrders: PurchaseOrder[];
  staff: StaffMember[];
  shifts: ShiftAssignment[];
  shiftWindows?: ShiftWindowConfig[];
  tasks: ErpTask[];
  events: CalendarEvent[];
  auditLog: AuditEntry[];
  settings: WorkspaceSettings;
}
