import { isScaceApiError, type ScaceSdk } from '@scace/sdk';
import {
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import { getApiErrorMessage, mapLocationToBranch } from '@/lib/catalog-api';
import type {
  Branch,
  CatalogItem,
  SupplierContact,
  SupplierDocument,
  SupplierNote,
} from '@/types/erp';

export { getApiErrorMessage };

export type ApiSupplierStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
export type UiSupplierStatusLabel = 'Active' | 'Inactive' | 'Archived';

export type ApiPurchaseOrderStatus =
  'DRAFT' | 'SUBMITTED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';

export type ApiVendorBillStatus = 'DRAFT' | 'OPEN' | 'PARTIALLY_PAID' | 'PAID' | 'VOID';

type ApiSupplierRecord = Awaited<ReturnType<ScaceSdk['suppliers']['getSupplier']>>;
type ApiSupplierItemRecord = Awaited<
  ReturnType<ScaceSdk['suppliers']['listSupplierItems']>
>['items'][number];
type ApiPurchaseOrderRecord = Awaited<
  ReturnType<ScaceSdk['purchaseOrders']['listPurchaseOrders']>
>['items'][number];
type ApiVendorBillRecord = Awaited<
  ReturnType<ScaceSdk['vendorBills']['listVendorBills']>
>['items'][number];
type ApiAuditLogRecord = Awaited<
  ReturnType<ScaceSdk['organizations']['getAuditLogs']>
>['items'][number];
type ApiItemRecord = Awaited<ReturnType<ScaceSdk['items']['listItems']>>['items'][number];
type ApiLocationRecord = Awaited<
  ReturnType<ScaceSdk['locations']['listLocations']>
>['items'][number];
type ApiBalanceRecord = Awaited<ReturnType<ScaceSdk['inventory']['listBalances']>>['items'][number];

export interface ErpSupplierMetadata {
  category?: string;
  contactName?: string;
  discountTerms?: string;
  incoterms?: string;
  contractRenewal?: string;
  primaryBranchId?: string;
  minOrderValue?: number;
  rating?: number;
  onTimeRate?: number;
  fillRatePct?: number;
  defectRatePct?: number;
  contacts?: SupplierContact[];
  documents?: SupplierDocument[];
  vendorNotes?: SupplierNote[];
}

export interface ErpSupplierRecord {
  id: string;
  code: string;
  name: string;
  apiStatus: ApiSupplierStatus;
  status: UiSupplierStatusLabel;
  email: string;
  phone: string;
  website: string;
  taxId: string;
  paymentTermsDays: number;
  paymentTerms: string;
  currency: string;
  leadTimeDays: number;
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  notes: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  category: string;
  contactName: string;
  discountTerms: string;
  incoterms: string;
  contractRenewal: string;
  primaryBranchId: string;
  minOrderValue: number;
  rating: number;
  onTimeRate: number;
  fillRatePct: number;
  defectRatePct: number;
  contacts: SupplierContact[];
  documents: SupplierDocument[];
  vendorNotes: SupplierNote[];
  rawMetadata: Record<string, unknown> | null;
}

export interface SupplierListSummaryRow extends ErpSupplierRecord {
  poCount: number;
  openPoCount: number;
  billCount: number;
  billedSpend: number;
  orderedSpend: number;
  openApBalance: number;
  ytdSpend: number;
}

export interface SuppliersDirectoryData {
  suppliers: SupplierListSummaryRow[];
  branches: Branch[];
  defaultCurrency: string;
  totalOpenPoCount: number;
  totalOpenApBalance: number;
  totalYtdSpend: number;
}

export interface SupplierMappedItemRecord {
  mappingId: string;
  itemId: string;
  sku: string;
  name: string;
  type: ApiItemRecord['type'];
  itemStatus: ApiItemRecord['status'];
  unitOfMeasure: string;
  category: string;
  packId: string | null;
  packCode: string | null;
  packName: string | null;
  unitsPerPack: number | null;
  supplierSku: string;
  unitCost: number;
  unitCostCents: number;
  retailPrice: number;
  currency: string;
  minOrderQty: number;
  leadTimeDays: number;
  isPreferred: boolean;
  isActive: boolean;
  notes: string;
  reorderPoint: number;
  stockByBranch: Record<string, number>;
  totalStock: number;
}

export interface SupplierPurchaseOrderSummary {
  id: string;
  poNumber: string;
  supplierId: string;
  locationId: string;
  locationCode: string;
  locationName: string;
  apiStatus: ApiPurchaseOrderStatus;
  statusLabel: string;
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
  expectedAt: string | null;
  submittedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  notes: string;
}

export interface SupplierVendorBillSummary {
  id: string;
  billNumber: string;
  purchaseOrderId: string | null;
  apiStatus: ApiVendorBillStatus;
  statusLabel: string;
  currency: string;
  total: number;
  paidAmount: number;
  balanceDue: number;
  issuedAt: string;
  dueAt: string | null;
  notes: string;
}

export interface SupplierAuditEntry {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorUserId: string | null;
  ipAddress: string | null;
  createdAt: string;
  summary: string;
}

export interface SupplierDetailData {
  supplier: ErpSupplierRecord;
  defaultCurrency: string;
  branches: Branch[];
  supplierItems: SupplierMappedItemRecord[];
  catalogItems: CatalogItem[];
  unlinkedSuppliedCatalogItems: CatalogItem[];
  purchaseOrders: SupplierPurchaseOrderSummary[];
  vendorBills: SupplierVendorBillSummary[];
  auditLogs: SupplierAuditEntry[];
}

export interface CreateSupplierPayload {
  code?: string;
  name: string;
  status?: 'ACTIVE' | 'INACTIVE';
  category?: string;
  contactName?: string;
  email?: string;
  phone?: string;
  website?: string;
  taxId?: string;
  paymentTermsDays?: number;
  currency?: string;
  leadTimeDays?: number;
  addressLine1?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  incoterms?: string;
  discountTerms?: string;
  contractRenewal?: string;
  primaryBranchId?: string;
  minOrderValue?: number;
  notes?: string;
}

export interface UpdateSupplierPayload {
  code?: string;
  name?: string;
  status?: 'ACTIVE' | 'INACTIVE';
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  taxId?: string | null;
  paymentTermsDays?: number;
  currency?: string;
  leadTimeDays?: number;
  addressLine1?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  notes?: string | null;
  erpPatch?: Partial<ErpSupplierMetadata>;
}

export interface UpsertSupplierItemPayload {
  itemId: string;
  packId?: string | null;
  supplierSku?: string | null;
  unitCost: number;
  currency?: string;
  minOrderQty?: number;
  leadTimeDays?: number | null;
  isPreferred?: boolean;
  notes?: string | null;
}

export interface CreateSupplierPoPayload {
  supplierId: string;
  locationId: string;
  currency?: string;
  expectedDate?: string | null;
  notes?: string | null;
  submitImmediately: boolean;
  lines: Array<{
    itemId: string;
    packId?: string | null;
    orderedQty: number;
    unitCost?: number;
    supplierSku?: string | null;
    description?: string | null;
  }>;
}

export const SUPPLIER_API_STATUS_LABELS: Record<ApiSupplierStatus, UiSupplierStatusLabel> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  ARCHIVED: 'Archived',
};

export const PO_API_STATUS_LABELS: Record<ApiPurchaseOrderStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  PARTIALLY_RECEIVED: 'Partially Received',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled',
};

export const VENDOR_BILL_STATUS_LABELS: Record<ApiVendorBillStatus, string> = {
  DRAFT: 'Draft',
  OPEN: 'Open',
  PARTIALLY_PAID: 'Partially Paid',
  PAID: 'Paid',
  VOID: 'Void',
};

export function centsToDollars(cents: number | null | undefined): number {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return 0;
  return Math.round(cents) / 100;
}

export function dollarsToCents(amount: number | null | undefined): number {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return 0;
  return Math.max(0, Math.round(amount * 100));
}

export function sanitizeSupplierCode(raw: string, fallbackName = 'SUP'): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  if (cleaned) return cleaned;
  const fromName = fallbackName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 4);
  const suffix = Date.now().toString(36).slice(-4).toUpperCase();
  return `${fromName || 'SUP'}-${suffix}`;
}

export function normalizeNullableText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeNullableWebsite(value: string | null | undefined): string | null {
  const trimmed = normalizeNullableText(value);
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractSupplierErpMeta(metadata: unknown): ErpSupplierMetadata {
  if (!isPlainRecord(metadata)) return {};
  const erpRaw = metadata.erp;
  if (!isPlainRecord(erpRaw)) return {};
  return erpRaw as unknown as ErpSupplierMetadata;
}

function cleanUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      out[key] = val;
    }
  }
  return out;
}

function mergeSupplierErpMetadata(
  existingMetadata: unknown,
  patch: Partial<ErpSupplierMetadata>,
): Record<string, unknown> {
  const base = isPlainRecord(existingMetadata) ? { ...existingMetadata } : {};
  const prevErp = extractSupplierErpMeta(existingMetadata);
  return {
    ...base,
    erp: cleanUndefined({
      ...(prevErp as Record<string, unknown>),
      ...(patch as Record<string, unknown>),
    }),
  };
}

function requireClientForOrganization(session: AuthSession | null): {
  sdk: ScaceSdk;
  organizationId: string;
  defaultCurrency: string;
} {
  if (!isSessionAuthenticated(session) || !session) {
    throw new Error('Authentication required. Please sign in to Scace ERP.');
  }
  const organizationId = session.organization?.id;
  if (!organizationId) {
    throw new Error('No active organization selected. Select or join an organization first.');
  }
  return {
    sdk: createAuthenticatedScaceClient(session),
    organizationId,
    defaultCurrency: 'USD',
  };
}

function normalizeContactsList(raw: unknown): SupplierContact[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isPlainRecord).map((entry, idx) => ({
    id: typeof entry.id === 'string' ? entry.id : `CNT-${idx + 1}`,
    name: typeof entry.name === 'string' ? entry.name : 'Unknown Contact',
    role: typeof entry.role === 'string' ? entry.role : 'Representative',
    department:
      entry.department === 'Logistics & Dispatch' ||
      entry.department === 'Billing & AP' ||
      entry.department === 'Quality Assurance'
        ? entry.department
        : 'Account Rep',
    email: typeof entry.email === 'string' ? entry.email : '',
    phone: typeof entry.phone === 'string' ? entry.phone : '',
    isPrimary: Boolean(entry.isPrimary),
  }));
}

function normalizeDocumentsList(raw: unknown): SupplierDocument[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isPlainRecord).map((entry, idx) => ({
    id: typeof entry.id === 'string' ? entry.id : `DOC-${idx + 1}`,
    title: typeof entry.title === 'string' ? entry.title : 'Compliance Record',
    category:
      entry.category === 'Contract / MSA' ||
      entry.category === 'Tax / W-9' ||
      entry.category === 'Insurance (COI)'
        ? entry.category
        : 'Quality & Compliance',
    referenceCode: typeof entry.referenceCode === 'string' ? entry.referenceCode : 'REF',
    expiresAt: typeof entry.expiresAt === 'string' ? entry.expiresAt : '',
    status:
      entry.status === 'Expiring Soon' || entry.status === 'Pending' || entry.status === 'Expired'
        ? entry.status
        : 'Verified',
  }));
}

function normalizeNotesList(raw: unknown): SupplierNote[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isPlainRecord)
    .map(
      (entry, idx): SupplierNote => ({
        id: typeof entry.id === 'string' ? entry.id : `NTE-${idx + 1}`,
        author: typeof entry.author === 'string' ? entry.author : 'Procurement Team',
        category:
          entry.category === 'Pricing' ||
          entry.category === 'Quality / QA' ||
          entry.category === 'Logistics'
            ? entry.category
            : 'QBR Review',
        timestamp: typeof entry.timestamp === 'string' ? entry.timestamp : '',
        text: typeof entry.text === 'string' ? entry.text : '',
      }),
    )
    .filter((n) => n.text.length > 0);
}

export function mapApiSupplierRecord(sup: ApiSupplierRecord): ErpSupplierRecord {
  const erp = extractSupplierErpMeta(sup.metadata);
  const paymentTermsDays =
    typeof sup.paymentTermsDays === 'number' && Number.isFinite(sup.paymentTermsDays)
      ? sup.paymentTermsDays
      : 30;
  const leadTimeDays =
    typeof sup.leadTimeDays === 'number' && Number.isFinite(sup.leadTimeDays)
      ? sup.leadTimeDays
      : 7;

  return {
    id: sup.id,
    code: sup.code,
    name: sup.name,
    apiStatus: sup.status,
    status: SUPPLIER_API_STATUS_LABELS[sup.status],
    email: sup.email ?? '',
    phone: sup.phone ?? '',
    website: sup.website ?? '',
    taxId: sup.taxId ?? '',
    paymentTermsDays,
    paymentTerms: `Net ${paymentTermsDays}`,
    currency: sup.currency || 'USD',
    leadTimeDays,
    addressLine1: sup.addressLine1 ?? '',
    city: sup.city ?? '',
    state: sup.state ?? '',
    postalCode: sup.postalCode ?? '',
    country: sup.country ?? '',
    notes: sup.notes ?? '',
    archivedAt: sup.archivedAt ?? null,
    createdAt: sup.createdAt,
    updatedAt: sup.updatedAt,
    category:
      typeof erp.category === 'string' && erp.category.trim()
        ? erp.category.trim()
        : 'General Supplier',
    contactName:
      typeof erp.contactName === 'string' && erp.contactName.trim()
        ? erp.contactName.trim()
        : sup.name,
    discountTerms: typeof erp.discountTerms === 'string' ? erp.discountTerms : '',
    incoterms: typeof erp.incoterms === 'string' ? erp.incoterms : '',
    contractRenewal: typeof erp.contractRenewal === 'string' ? erp.contractRenewal : '',
    primaryBranchId: typeof erp.primaryBranchId === 'string' ? erp.primaryBranchId : '',
    minOrderValue:
      typeof erp.minOrderValue === 'number' && Number.isFinite(erp.minOrderValue)
        ? erp.minOrderValue
        : 0,
    rating: typeof erp.rating === 'number' && Number.isFinite(erp.rating) ? erp.rating : 5.0,
    onTimeRate:
      typeof erp.onTimeRate === 'number' && Number.isFinite(erp.onTimeRate) ? erp.onTimeRate : 100,
    fillRatePct:
      typeof erp.fillRatePct === 'number' && Number.isFinite(erp.fillRatePct)
        ? erp.fillRatePct
        : 100,
    defectRatePct:
      typeof erp.defectRatePct === 'number' && Number.isFinite(erp.defectRatePct)
        ? erp.defectRatePct
        : 0,
    contacts: normalizeContactsList(erp.contacts),
    documents: normalizeDocumentsList(erp.documents),
    vendorNotes: normalizeNotesList(erp.vendorNotes),
    rawMetadata: isPlainRecord(sup.metadata) ? sup.metadata : null,
  };
}

async function listAllSuppliers(sdk: ScaceSdk): Promise<ApiSupplierRecord[]> {
  const all: ApiSupplierRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.suppliers.listSuppliers({ limit: 100, cursor });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 15);
  return all;
}

async function listAllLocations(sdk: ScaceSdk): Promise<ApiLocationRecord[]> {
  const all: ApiLocationRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.locations.listLocations({ status: 'ACTIVE', limit: 100, cursor });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 10);
  return all;
}

async function listAllPurchaseOrders(
  sdk: ScaceSdk,
  supplierId?: string,
): Promise<ApiPurchaseOrderRecord[]> {
  const all: ApiPurchaseOrderRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.purchaseOrders.listPurchaseOrders({
      supplierId,
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 15);
  return all;
}

async function listAllVendorBills(
  sdk: ScaceSdk,
  supplierId?: string,
): Promise<ApiVendorBillRecord[]> {
  const all: ApiVendorBillRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.vendorBills.listVendorBills({
      supplierId,
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 15);
  return all;
}

async function listAllCatalogItems(sdk: ScaceSdk): Promise<ApiItemRecord[]> {
  const all: ApiItemRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.items.listItems({
      includeTemplates: 'false',
      limit: 100,
      cursor,
    });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 20);
  return all;
}

async function listAllBalances(sdk: ScaceSdk): Promise<ApiBalanceRecord[]> {
  const all: ApiBalanceRecord[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const res = await sdk.inventory.listBalances({ limit: 100, cursor });
    all.push(...res.items);
    cursor = res.nextCursor ?? undefined;
    pages += 1;
  } while (cursor && pages < 20);
  return all;
}

function buildBalancesMap(balances: ApiBalanceRecord[]): Map<string, Record<string, number>> {
  const map = new Map<string, Record<string, number>>();
  for (const bal of balances) {
    const existing = map.get(bal.itemId) ?? {};
    existing[bal.locationId] = (existing[bal.locationId] ?? 0) + bal.onHandQty;
    map.set(bal.itemId, existing);
  }
  return map;
}

function mapApiPurchaseOrder(po: ApiPurchaseOrderRecord): SupplierPurchaseOrderSummary {
  return {
    id: po.id,
    poNumber: po.poNumber,
    supplierId: po.supplierId,
    locationId: po.locationId,
    locationCode: po.location?.code ?? po.locationId,
    locationName: po.location?.name ?? 'Receiving Location',
    apiStatus: po.status,
    statusLabel: PO_API_STATUS_LABELS[po.status],
    currency: po.currency || 'USD',
    subtotal: centsToDollars(po.subtotalCents),
    tax: centsToDollars(po.taxCents),
    total: centsToDollars(po.totalCents),
    expectedAt: po.expectedAt,
    submittedAt: po.submittedAt,
    cancelledAt: po.cancelledAt,
    createdAt: po.createdAt,
    notes: po.notes ?? '',
  };
}

function mapApiVendorBill(bill: ApiVendorBillRecord): SupplierVendorBillSummary {
  return {
    id: bill.id,
    billNumber: bill.billNumber,
    purchaseOrderId: bill.purchaseOrderId,
    apiStatus: bill.status,
    statusLabel: VENDOR_BILL_STATUS_LABELS[bill.status],
    currency: bill.currency || 'USD',
    total: centsToDollars(bill.totalCents),
    paidAmount: centsToDollars(bill.paidAmountCents),
    balanceDue: centsToDollars(bill.balanceDueCents),
    issuedAt: bill.issuedAt,
    dueAt: bill.dueAt,
    notes: bill.notes ?? '',
  };
}

function formatAuditSummary(entry: ApiAuditLogRecord): string {
  const meta = isPlainRecord(entry.metadata) ? entry.metadata : {};
  const parts: string[] = [];
  if (typeof meta.name === 'string') parts.push(meta.name);
  if (typeof meta.code === 'string') parts.push(`Code ${meta.code}`);
  if (typeof meta.poNumber === 'string') parts.push(meta.poNumber);
  if (typeof meta.itemSku === 'string') parts.push(`SKU ${meta.itemSku}`);
  if (typeof meta.targetStatus === 'string') parts.push(`Status → ${meta.targetStatus}`);
  if (typeof meta.previousStatus === 'string') parts.push(`Prev ${meta.previousStatus}`);
  if (typeof meta.reason === 'string' && meta.reason.trim()) parts.push(meta.reason.trim());
  if (typeof meta.totalCents === 'number') {
    parts.push(`Total $${centsToDollars(meta.totalCents).toFixed(2)}`);
  }
  if (typeof meta.unitCostCents === 'number') {
    parts.push(`Cost $${centsToDollars(meta.unitCostCents).toFixed(2)}`);
  }
  return parts.length > 0 ? parts.join(' · ') : `${entry.resourceType} event`;
}

function mapMinimalCatalogItem(
  raw: ApiItemRecord,
  balancesByItem: Map<string, Record<string, number>>,
): CatalogItem {
  const erpMeta =
    isPlainRecord(raw.metadata) && isPlainRecord(raw.metadata.erp) ? raw.metadata.erp : {};
  const stockByBranch = balancesByItem.get(raw.id) ?? {};
  const erpType =
    raw.type === 'SERVICE'
      ? 'service'
      : raw.type === 'RAW_MATERIAL'
        ? 'raw_material'
        : raw.isBundle
          ? 'bundle'
          : 'physical';

  return {
    id: raw.id,
    sku: raw.sku,
    name: raw.name,
    type: erpType,
    variantKind: raw.variantKind,
    parentItemId: raw.parentItemId,
    currency: raw.currency,
    version: raw.version,
    metadata: isPlainRecord(raw.metadata) ? raw.metadata : null,
    category:
      typeof erpMeta.category === 'string' && erpMeta.category.trim()
        ? erpMeta.category.trim()
        : erpType === 'service'
          ? 'Services'
          : erpType === 'raw_material'
            ? 'Raw Materials'
            : 'Merchandise',
    unit: raw.unitOfMeasure || 'unit',
    costBasis: centsToDollars(raw.costPriceCents),
    unitPrice: centsToDollars(raw.salePriceCents),
    reorderPoint: raw.reorderPoint ?? 0,
    leadTimeDays:
      typeof erpMeta.leadTimeDays === 'number' && Number.isFinite(erpMeta.leadTimeDays)
        ? erpMeta.leadTimeDays
        : undefined,
    supplierId: typeof erpMeta.supplierId === 'string' ? erpMeta.supplierId : '',
    status: raw.status === 'DRAFT' ? 'Draft' : raw.status === 'ARCHIVED' ? 'Archived' : 'Active',
    description: raw.description ?? '',
    stockByBranch,
    variants: [],
    pricingTiers: [],
  };
}

export async function fetchSuppliersDirectoryData(
  session: AuthSession | null,
): Promise<SuppliersDirectoryData> {
  const { sdk, defaultCurrency } = requireClientForOrganization(session);

  const [rawSuppliers, rawLocations, rawPOs, rawBills] = await Promise.all([
    listAllSuppliers(sdk),
    listAllLocations(sdk),
    listAllPurchaseOrders(sdk).catch(() => []),
    listAllVendorBills(sdk).catch(() => []),
  ]);

  const branches = rawLocations.map(mapLocationToBranch);

  const posBySupplier = new Map<string, ApiPurchaseOrderRecord[]>();
  for (const po of rawPOs) {
    const list = posBySupplier.get(po.supplierId) ?? [];
    list.push(po);
    posBySupplier.set(po.supplierId, list);
  }

  const billsBySupplier = new Map<string, ApiVendorBillRecord[]>();
  for (const bill of rawBills) {
    const list = billsBySupplier.get(bill.supplierId) ?? [];
    list.push(bill);
    billsBySupplier.set(bill.supplierId, list);
  }

  let totalOpenPoCount = 0;
  let totalOpenApBalance = 0;
  let totalYtdSpend = 0;

  const suppliers: SupplierListSummaryRow[] = rawSuppliers.map((raw) => {
    const base = mapApiSupplierRecord(raw);
    const supPOs = posBySupplier.get(base.id) ?? [];
    const supBills = billsBySupplier.get(base.id) ?? [];

    const openPoCount = supPOs.filter(
      (po) =>
        po.status === 'DRAFT' || po.status === 'SUBMITTED' || po.status === 'PARTIALLY_RECEIVED',
    ).length;

    const orderedSpend = supPOs
      .filter((po) => po.status !== 'CANCELLED')
      .reduce((sum, po) => sum + centsToDollars(po.totalCents), 0);

    const activeBills = supBills.filter((b) => b.status !== 'VOID');
    const billedSpend = activeBills.reduce((sum, b) => sum + centsToDollars(b.totalCents), 0);
    const openApBalance = activeBills.reduce(
      (sum, b) => sum + centsToDollars(b.balanceDueCents),
      0,
    );

    const ytdSpend = billedSpend > 0 ? billedSpend : orderedSpend;

    totalOpenPoCount += openPoCount;
    totalOpenApBalance += openApBalance;
    totalYtdSpend += ytdSpend;

    return {
      ...base,
      poCount: supPOs.length,
      openPoCount,
      billCount: activeBills.length,
      billedSpend,
      orderedSpend,
      openApBalance,
      ytdSpend,
    };
  });

  return {
    suppliers,
    branches,
    defaultCurrency: suppliers[0]?.currency || defaultCurrency,
    totalOpenPoCount,
    totalOpenApBalance,
    totalYtdSpend,
  };
}

export async function fetchSupplierDetailData(
  session: AuthSession | null,
  supplierId: string,
): Promise<SupplierDetailData | null> {
  const { sdk, defaultCurrency } = requireClientForOrganization(session);

  let rawSupplier: ApiSupplierRecord;
  try {
    rawSupplier = await sdk.suppliers.getSupplier(supplierId);
  } catch (err) {
    if (isScaceApiError(err) && err.statusCode === 404) {
      return null;
    }
    throw err;
  }

  const [
    supplierItemsRes,
    rawLocations,
    rawCatalogItems,
    rawBalances,
    rawPOs,
    rawBills,
    rawAuditRes,
  ] = await Promise.all([
    sdk.suppliers.listSupplierItems(supplierId),
    listAllLocations(sdk),
    listAllCatalogItems(sdk).catch(() => []),
    listAllBalances(sdk).catch(() => []),
    listAllPurchaseOrders(sdk, supplierId).catch(() => []),
    listAllVendorBills(sdk, supplierId).catch(() => []),
    sdk.organizations.getAuditLogs({ limit: 100 }).catch(() => ({ items: [], nextCursor: null })),
  ]);

  const supplier = mapApiSupplierRecord(rawSupplier);
  const branches = rawLocations.map(mapLocationToBranch);
  const balancesByItem = buildBalancesMap(rawBalances);

  const catalogById = new Map<string, CatalogItem>();
  const catalogItems: CatalogItem[] = rawCatalogItems.map((raw) => {
    const mapped = mapMinimalCatalogItem(raw, balancesByItem);
    catalogById.set(mapped.id, mapped);
    return mapped;
  });

  const mappedItemIds = new Set<string>();
  const supplierItems: SupplierMappedItemRecord[] = supplierItemsRes.items.map(
    (entry: ApiSupplierItemRecord) => {
      mappedItemIds.add(entry.itemId);
      const catalogItem = catalogById.get(entry.itemId);
      const stockByBranch = catalogItem?.stockByBranch ?? balancesByItem.get(entry.itemId) ?? {};
      const totalStock = Object.values(stockByBranch).reduce((sum, qty) => sum + qty, 0);

      return {
        mappingId: entry.id,
        itemId: entry.itemId,
        sku: entry.item.sku,
        name: entry.item.name,
        type: entry.item.type,
        itemStatus: entry.item.status,
        unitOfMeasure: entry.item.unitOfMeasure,
        category: catalogItem?.category ?? 'Catalog Item',
        packId: entry.packId,
        packCode: entry.pack?.code ?? null,
        packName: entry.pack?.name ?? null,
        unitsPerPack: entry.pack?.unitsPerPack ?? null,
        supplierSku: entry.supplierSku ?? '',
        unitCost: centsToDollars(entry.unitCostCents),
        unitCostCents: entry.unitCostCents,
        retailPrice: catalogItem?.unitPrice ?? 0,
        currency: entry.currency || supplier.currency,
        minOrderQty: entry.minOrderQty,
        leadTimeDays: entry.leadTimeDays ?? supplier.leadTimeDays,
        isPreferred: entry.isPreferred,
        isActive: entry.isActive,
        notes: entry.notes ?? '',
        reorderPoint: catalogItem?.reorderPoint ?? 0,
        stockByBranch,
        totalStock,
      };
    },
  );

  const unlinkedSuppliedCatalogItems = catalogItems.filter(
    (item) =>
      item.supplierId === supplierId && item.status !== 'Archived' && !mappedItemIds.has(item.id),
  );

  const purchaseOrders = rawPOs.map(mapApiPurchaseOrder);
  const vendorBills = rawBills.map(mapApiVendorBill);

  const poIds = new Set(purchaseOrders.map((po) => po.id));
  const billIds = new Set(vendorBills.map((b) => b.id));

  const auditLogs: SupplierAuditEntry[] = rawAuditRes.items
    .filter((entry) => {
      if (entry.resourceType === 'Supplier' && entry.resourceId === supplierId) return true;
      if (
        entry.resourceType === 'PurchaseOrder' &&
        entry.resourceId &&
        poIds.has(entry.resourceId)
      ) {
        return true;
      }
      if (
        entry.resourceType === 'VendorBill' &&
        entry.resourceId &&
        billIds.has(entry.resourceId)
      ) {
        return true;
      }
      if (entry.resourceType === 'SupplierItem' && isPlainRecord(entry.metadata)) {
        return entry.metadata.supplierId === supplierId;
      }
      return false;
    })
    .map((entry) => ({
      id: entry.id,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      actorUserId: entry.actorUserId,
      ipAddress: entry.ipAddress,
      createdAt: entry.createdAt,
      summary: formatAuditSummary(entry),
    }));

  return {
    supplier,
    defaultCurrency: supplier.currency || defaultCurrency,
    branches,
    supplierItems,
    catalogItems: catalogItems.filter((item) => item.status !== 'Archived'),
    unlinkedSuppliedCatalogItems,
    purchaseOrders,
    vendorBills,
    auditLogs,
  };
}

export async function createSupplierRecord(
  session: AuthSession | null,
  input: CreateSupplierPayload,
): Promise<ErpSupplierRecord> {
  const { sdk } = requireClientForOrganization(session);
  const name = input.name.trim();
  if (!name) {
    throw new Error('Supplier name is required.');
  }

  const code = sanitizeSupplierCode(input.code ?? '', name);
  const currency = input.currency?.trim().toUpperCase();

  const metadata = mergeSupplierErpMetadata(null, {
    category: input.category?.trim() || 'General Supplier',
    contactName: input.contactName?.trim() || name,
    incoterms: input.incoterms?.trim() || undefined,
    discountTerms: input.discountTerms?.trim() || undefined,
    contractRenewal: input.contractRenewal?.trim() || undefined,
    primaryBranchId: input.primaryBranchId?.trim() || undefined,
    minOrderValue:
      input.minOrderValue !== undefined && Number.isFinite(input.minOrderValue)
        ? Math.max(0, input.minOrderValue)
        : undefined,
  });

  const created = await sdk.suppliers.createSupplier({
    code,
    name,
    status: input.status ?? 'ACTIVE',
    email: normalizeNullableText(input.email),
    phone: normalizeNullableText(input.phone),
    website: normalizeNullableWebsite(input.website),
    taxId: normalizeNullableText(input.taxId),
    paymentTermsDays:
      input.paymentTermsDays !== undefined && Number.isFinite(input.paymentTermsDays)
        ? Math.min(365, Math.max(0, Math.round(input.paymentTermsDays)))
        : 30,
    ...(currency && /^[A-Z]{3}$/.test(currency) ? { currency } : {}),
    leadTimeDays:
      input.leadTimeDays !== undefined && Number.isFinite(input.leadTimeDays)
        ? Math.min(365, Math.max(0, Math.round(input.leadTimeDays)))
        : 7,
    addressLine1: normalizeNullableText(input.addressLine1),
    city: normalizeNullableText(input.city),
    state: normalizeNullableText(input.state),
    postalCode: normalizeNullableText(input.postalCode),
    country: normalizeNullableText(input.country),
    notes: normalizeNullableText(input.notes),
    metadata,
  });

  return mapApiSupplierRecord(created);
}

export async function updateSupplierRecord(
  session: AuthSession | null,
  supplierId: string,
  currentSupplier: ErpSupplierRecord,
  patch: UpdateSupplierPayload,
): Promise<ErpSupplierRecord> {
  const { sdk } = requireClientForOrganization(session);

  if (currentSupplier.apiStatus === 'ARCHIVED') {
    throw new Error('Archived suppliers cannot be edited. Restore the supplier first.');
  }

  const nextMetadata = patch.erpPatch
    ? mergeSupplierErpMetadata(currentSupplier.rawMetadata, patch.erpPatch)
    : undefined;

  const currency = patch.currency?.trim().toUpperCase();

  const updated = await sdk.suppliers.updateSupplier(supplierId, {
    ...(patch.code !== undefined
      ? { code: sanitizeSupplierCode(patch.code, currentSupplier.name) }
      : {}),
    ...(patch.name !== undefined ? { name: patch.name.trim() || currentSupplier.name } : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.email !== undefined ? { email: normalizeNullableText(patch.email) } : {}),
    ...(patch.phone !== undefined ? { phone: normalizeNullableText(patch.phone) } : {}),
    ...(patch.website !== undefined ? { website: normalizeNullableWebsite(patch.website) } : {}),
    ...(patch.taxId !== undefined ? { taxId: normalizeNullableText(patch.taxId) } : {}),
    ...(patch.paymentTermsDays !== undefined
      ? {
          paymentTermsDays: Math.min(365, Math.max(0, Math.round(patch.paymentTermsDays))),
        }
      : {}),
    ...(currency && /^[A-Z]{3}$/.test(currency) ? { currency } : {}),
    ...(patch.leadTimeDays !== undefined
      ? { leadTimeDays: Math.min(365, Math.max(0, Math.round(patch.leadTimeDays))) }
      : {}),
    ...(patch.addressLine1 !== undefined
      ? { addressLine1: normalizeNullableText(patch.addressLine1) }
      : {}),
    ...(patch.city !== undefined ? { city: normalizeNullableText(patch.city) } : {}),
    ...(patch.state !== undefined ? { state: normalizeNullableText(patch.state) } : {}),
    ...(patch.postalCode !== undefined
      ? { postalCode: normalizeNullableText(patch.postalCode) }
      : {}),
    ...(patch.country !== undefined ? { country: normalizeNullableText(patch.country) } : {}),
    ...(patch.notes !== undefined ? { notes: normalizeNullableText(patch.notes) } : {}),
    ...(nextMetadata !== undefined ? { metadata: nextMetadata } : {}),
  });

  return mapApiSupplierRecord(updated);
}

export async function archiveSupplierRecord(
  session: AuthSession | null,
  supplierId: string,
  reason?: string,
): Promise<ErpSupplierRecord> {
  const { sdk } = requireClientForOrganization(session);
  const archived = await sdk.suppliers.archiveSupplier(supplierId, {
    ...(reason?.trim() ? { reason: reason.trim() } : {}),
  });
  return mapApiSupplierRecord(archived);
}

export async function restoreSupplierRecord(
  session: AuthSession | null,
  supplierId: string,
  status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE',
  reason?: string,
): Promise<ErpSupplierRecord> {
  const { sdk } = requireClientForOrganization(session);
  const restored = await sdk.suppliers.restoreSupplier(supplierId, {
    status,
    ...(reason?.trim() ? { reason: reason.trim() } : {}),
  });
  return mapApiSupplierRecord(restored);
}

export async function upsertSupplierItemMapping(
  session: AuthSession | null,
  supplierId: string,
  input: UpsertSupplierItemPayload,
): Promise<void> {
  const { sdk } = requireClientForOrganization(session);
  await sdk.suppliers.upsertSupplierItem(supplierId, {
    itemId: input.itemId,
    ...(input.packId !== undefined ? { packId: input.packId } : {}),
    ...(input.supplierSku !== undefined
      ? { supplierSku: normalizeNullableText(input.supplierSku) }
      : {}),
    unitCostCents: dollarsToCents(input.unitCost),
    ...(input.currency?.trim() ? { currency: input.currency.trim().toUpperCase() } : {}),
    ...(input.minOrderQty !== undefined
      ? { minOrderQty: Math.max(1, Math.round(input.minOrderQty)) }
      : {}),
    ...(input.leadTimeDays !== undefined
      ? {
          leadTimeDays:
            input.leadTimeDays === null
              ? null
              : Math.min(365, Math.max(0, Math.round(input.leadTimeDays))),
        }
      : {}),
    ...(input.isPreferred !== undefined ? { isPreferred: input.isPreferred } : {}),
    ...(input.notes !== undefined ? { notes: normalizeNullableText(input.notes) } : {}),
  });
}

export async function removeSupplierItemMapping(
  session: AuthSession | null,
  supplierId: string,
  itemId: string,
): Promise<void> {
  const { sdk } = requireClientForOrganization(session);
  await sdk.suppliers.removeSupplierItem(supplierId, itemId);
}

export async function createSupplierPurchaseOrder(
  session: AuthSession | null,
  input: CreateSupplierPoPayload,
): Promise<{ id: string; poNumber: string; status: ApiPurchaseOrderStatus }> {
  const { sdk } = requireClientForOrganization(session);
  if (input.lines.length === 0) {
    throw new Error('Add at least one item line to create a purchase order.');
  }

  let expectedAtIso: string | null = null;
  if (input.expectedDate?.trim()) {
    const raw = input.expectedDate.trim();
    const parsed = raw.includes('T') ? new Date(raw) : new Date(`${raw}T12:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime())) {
      expectedAtIso = parsed.toISOString();
    }
  }

  const created = await sdk.purchaseOrders.createPurchaseOrder({
    supplierId: input.supplierId,
    locationId: input.locationId,
    ...(input.currency?.trim() ? { currency: input.currency.trim().toUpperCase() } : {}),
    expectedAt: expectedAtIso,
    notes: normalizeNullableText(input.notes),
    lines: input.lines.map((line) => ({
      itemId: line.itemId,
      ...(line.packId ? { packId: line.packId } : {}),
      orderedQty: Math.max(1, Math.round(line.orderedQty)),
      ...(line.unitCost !== undefined && Number.isFinite(line.unitCost)
        ? { unitCostCents: dollarsToCents(line.unitCost) }
        : {}),
      ...(line.supplierSku !== undefined
        ? { supplierSku: normalizeNullableText(line.supplierSku) }
        : {}),
      ...(line.description !== undefined
        ? { description: normalizeNullableText(line.description) }
        : {}),
    })),
  });

  if (input.submitImmediately) {
    const submitted = await sdk.purchaseOrders.submitPurchaseOrder(created.id);
    return {
      id: submitted.id,
      poNumber: submitted.poNumber,
      status: submitted.status,
    };
  }

  return {
    id: created.id,
    poNumber: created.poNumber,
    status: created.status,
  };
}

export async function submitSupplierPurchaseOrder(
  session: AuthSession | null,
  poId: string,
): Promise<{ id: string; poNumber: string; status: ApiPurchaseOrderStatus }> {
  const { sdk } = requireClientForOrganization(session);
  const res = await sdk.purchaseOrders.submitPurchaseOrder(poId);
  return {
    id: res.id,
    poNumber: res.poNumber,
    status: res.status,
  };
}

export async function cancelSupplierPurchaseOrder(
  session: AuthSession | null,
  poId: string,
  reason?: string,
): Promise<{ id: string; poNumber: string; status: ApiPurchaseOrderStatus }> {
  const { sdk } = requireClientForOrganization(session);
  const res = await sdk.purchaseOrders.cancelPurchaseOrder(poId, {
    ...(reason?.trim() ? { reason: reason.trim() } : {}),
  });
  return {
    id: res.id,
    poNumber: res.poNumber,
    status: res.status,
  };
}
