export type PosScreen =
  | 'sign-in'
  | 'sales'
  | 'held-orders'
  | 'receipts'
  | 'branch-stock'
  | 'deliveries'
  | 'customers'
  | 'stock-receiving'
  | 'receipt-customization'
  | 'settings';

export type ProductCategory =
  | 'All Items'
  | 'Hardware'
  | 'RFID & Sensors'
  | 'Consumables'
  | 'Services';

export type TenderMethod = 'Cash' | 'M-Pesa STK' | 'Airtel Money' | 'Card' | 'Split';

export type PosPaymentChannel =
  | 'CASH'
  | 'MPESA_STK'
  | 'MPESA_MANUAL'
  | 'AIRTEL_MONEY'
  | 'CARD';

export interface ManualDiscount {
  type: 'PERCENT' | 'FIXED';
  /** Percent (0-100) when type === 'PERCENT', or currency units (KES) when type === 'FIXED'. */
  value: number;
  reason?: string;
}

export interface PosSplitTenderInput {
  channel: PosPaymentChannel;
  /** Amount applied in currency units (KES). */
  amount: number;
  /** Cash handed over by customer (currency units). Defaults to amount for Cash. */
  cashTendered?: number;
  reference?: string;
  phoneNumber?: string;
}

export interface ReceiptTender {
  channel: PosPaymentChannel;
  label: string;
  amount: number;
  cashTendered: number;
  changeGiven: number;
  reference?: string | null;
  phoneNumber?: string | null;
  paymentNumber?: string | null;
  status?: string;
}

export interface ReceiptRefundLineInput {
  orderLineId?: string;
  sku?: string;
  quantity: number;
  disposition: 'RESTOCK' | 'DAMAGED';
}

export interface ReceiptRefundRecord {
  id: string;
  refundedAt: string;
  amount: number;
  refundMethod: string;
  reason: string;
  isPartial: boolean;
  lines: Array<{
    orderLineId: string;
    sku: string;
    name: string;
    quantity: number;
    amount: number;
    disposition: 'RESTOCK' | 'DAMAGED';
  }>;
}

export interface ProductVariantAttribute {
  optionId: string;
  optionCode: string;
  optionName: string;
  displayType: 'SELECT' | 'COLOR' | 'SIZE' | 'TEXT';
  optionValueId: string;
  valueCode: string;
  valueLabel: string;
  swatchHex: string | null;
}

export interface ProductVariant {
  id: string;
  label: string;
  sku: string;
  barcode: string;
  unitPrice: number;
  stockCount: number;
  hqStock: number;
  whStock: number;
  attributes?: ProductVariantAttribute[];
  imageUrl?: string | null;
  visibleInPos?: boolean;
  priceSource?: string;
  priceDeltaLabel?: string | null;
}

export interface ProductAddon {
  id: string;
  name: string;
  sku?: string;
  price: number;
  addonGroupId?: string;
}

export interface ScaceAddonOption {
  addonOptionId: string;
  name: string;
  sku?: string;
  extraPriceCents: number;
  price: number;
}

export interface ScaceAddonGroup {
  addonGroupId: string;
  name: string;
  required: boolean;
  minSelections: number;
  maxSelections: number;
  options: ScaceAddonOption[];
}

export interface ScaceAddonSelection {
  addonGroupId: string;
  addonOptionId: string;
  quantity: number;
}

export interface SelectedAddon {
  addonId: string;
  addonGroupId?: string;
  name: string;
  price: number;
}

export interface AddToCartSelection {
  variantId?: string;
  addonIds?: string[];
  addonSelections?: ScaceAddonSelection[];
  quantity?: number;
}

export interface ProductLocationStock {
  locationId: string;
  locationName: string;
  availableQty: number;
  onHandQty: number;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unitPrice: number;
  stockCount: number;
  hqStock: number;
  whStock: number;
  isService: boolean;
  variants?: ProductVariant[];
  addons?: ProductAddon[];
  addonGroups?: ScaceAddonGroup[];
  hasAddons?: boolean;
  imageUrl?: string | null;
  variantKind?: 'STANDARD' | 'TEMPLATE' | 'VARIANT' | string;
  scaceTemplateId?: string;
  locationStocks?: ProductLocationStock[];
}

export interface Customer {
  id: string;
  accountId: string;
  name: string;
  phone: string;
  email: string;
  accountType: 'Corporate' | 'Retail' | string;
  priceTier: 'Corporate' | 'Enterprise' | 'Standard' | 'Retail' | string;
  creditLimit: number;
  lifetimeSpend: number;
  balanceDue: number;
  taxId: string;
}

export interface NewCustomerRequest {
  accountId: string;
  name: string;
  phone: string;
  email: string;
  accountType: string;
  priceTier: string;
  creditLimit: number;
  taxId: string;
}

export interface StockRequest {
  id: string;
  requestId: string;
  priority: 'Standard' | 'Urgent' | 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT' | string;
  sourceWarehouse: string;
  fromLocationId?: string;
  toLocationId?: string;
  fromLocationName?: string;
  sku: string;
  productName: string;
  quantity: number;
  neededBy: string;
  requestedBy: string;
  notes: string;
  status: string;
  rawStatus?: string;
  createdAt: string;
}

export interface NewStockRequest {
  requestId: string;
  priority: string;
  sourceWarehouse: string;
  fromLocationId?: string;
  itemId?: string;
  sku: string;
  quantity: number;
  neededBy: string;
  requestedBy: string;
  notes: string;
}

export interface ScaceStockTransferLine {
  itemId: string;
  sku: string;
  name: string;
  quantity: number;
  dispatchedQty?: number;
  receivedGoodQty?: number;
  damagedQty?: number;
}

export interface ScaceStockTransfer {
  id: string;
  transferNumber: string;
  status: string;
  fromLocationId: string;
  fromLocationName: string;
  toLocationId: string;
  toLocationName: string;
  priority: string;
  notes?: string;
  createdAt: string;
  lines: ScaceStockTransferLine[];
}

export interface DeliveryQcLine {
  deliveryLineId?: string;
  itemId?: string;
  productId: string;
  sku: string;
  name: string;
  unitPrice: number;
  orderedQty: number;
  deliveredQty: number;
  passedQty: number;
  damagedQty: number;
  lotNumber?: string;
  expiresAt?: string;
}

export interface DeliveryOrder {
  id: string;
  poNumber: string;
  grnNumber: string;
  supplierName: string;
  deliveredAt: string;
  status: 'Pending QC Sign-Off' | 'Posted to Branch' | 'Discrepancy Flagged' | string;
  inspectorName: string;
  batchRef: string;
  qcNotes: string;
  checklistPackaging: boolean;
  checklistBatch: boolean;
  checklistQuantities: boolean;
  checklistNoDamage: boolean;
  lines: DeliveryQcLine[];
  attachmentsCount?: number;
}

export interface DeliveryAttachment {
  id: string;
  attachmentId?: string;
  objectId?: string;
  deliveryId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  notes?: string;
  source: 'desktop' | 'web' | 'android-qr' | string;
  uploadedAt: string;
}

export interface NewDeliveryAttachmentRequest {
  deliveryId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  file?: File;
  notes?: string;
  source: 'desktop' | 'web' | 'android-qr' | string;
}

export interface MobileUploadSession {
  token: string;
  deliveryId: string;
  poNumber: string;
  supplierName: string;
  uploadUrl: string;
  expiresAt: string;
}

export interface CartItem {
  lineKey?: string;
  productId: string;
  sku: string;
  name: string;
  variantId?: string | null;
  variantLabel?: string | null;
  baseUnitPrice?: number;
  addons?: SelectedAddon[];
  addonSelections?: ScaceAddonSelection[];
  unitPrice: number;
  overrideUnitPrice?: number | null;
  manualDiscount?: ManualDiscount | null;
  quantity: number;
  lineTotal: number;
}

export interface CartState {
  orderNumber: string;
  heldOrderId?: string | null;
  customerName: string;
  customerId?: string | null;
  customerSegment?: string | null;
  promoCodes?: string[];
  cartDiscount?: ManualDiscount | null;
  manualDiscountAmount?: number;
  hasManualAdjustment?: boolean;
  quoteCurrency?: string;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  discountRate: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  totalDue: number;
}

export interface HeldOrderItem {
  lineKey?: string;
  productId: string;
  sku: string;
  name: string;
  variantId?: string | null;
  variantLabel?: string | null;
  baseUnitPrice?: number;
  addons?: SelectedAddon[];
  unitPrice: number;
  quantity: number;
}

export interface HeldOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerId?: string | null;
  locationId?: string | null;
  promoCodes?: string[];
  parkedAt: string;
  items: HeldOrderItem[];
  totalAmount: number;
}

export interface ReceiptItem {
  orderLineId?: string | null;
  lineKey?: string;
  productId: string;
  sku: string;
  name: string;
  variantId?: string | null;
  variantLabel?: string | null;
  baseUnitPrice?: number;
  addons?: SelectedAddon[];
  addonSelections?: ScaceAddonSelection[];
  unitPrice: number;
  discountAmount?: number;
  quantity: number;
  lineTotal: number;
}

export interface KraReceiptFiscalInfo {
  status: string;
  provider?: string | null;
  environment?: string | null;
  cuInvoiceNumber?: string | null;
  sdcId?: string | null;
  mrcNo?: string | null;
  internalData?: string | null;
  receiptSignature?: string | null;
  qrCodePayload?: string | null;
  verificationUrl?: string | null;
  originalCuInvoiceNo?: string | null;
  fiscalizedAt?: string | null;
  submissionId?: string | null;
  lastErrorMessage?: string | null;
}

export interface Receipt {
  id: string;
  receiptNumber: string;
  createdAt: string;
  timeLabel: string;
  customerName: string;
  itemCount: number;
  items: ReceiptItem[];
  tenderMethod: string;
  tenders?: ReceiptTender[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  amountTendered: number;
  changeDue: number;
  mpesaPhone?: string | null;
  paymentCode?: string | null;
  status: 'Paid' | 'Partially Refunded' | 'Refunded' | string;
  refundStatus?: 'NONE' | 'PARTIALLY_REFUNDED' | 'REFUNDED';
  refundedAmount?: number;
  refunds?: ReceiptRefundRecord[];
  cashierName: string;
  cloudReceiptId?: string | null;
  cloudOrderId?: string | null;
  kraFiscal?: KraReceiptFiscalInfo | null;
}

export interface ShiftSession {
  shiftId: string;
  branchName: string;
  registerName: string;
  cashierName: string;
  cashierEmail: string;
  openedAt: string;
  openingFloat: number;
  status: 'Open' | 'Locked' | 'Closed' | string;
}

export interface TerminalSettings {
  branchLocation: string;
  registerNumber: string;
  priceList: string;
  taxRate: number;
  mpesaEnabled: boolean;
  mpesaTill: string;
  emvCardEnabled: boolean;
  autoOpenDrawer: boolean;
  printerType: 'tcp' | 'serial' | 'browser' | string;
  printerName: string;
  printerTarget: string;
  printerBaud: number;
  scannerMode: 'hid' | 'serial' | 'camera' | string;
  scannerName: string;
  scannerPort: string;
  scannerBaud: number;
  autoPrintReceipt: boolean;
  emailDigitalReceipt: boolean;
  requireManagerPinForRefunds: boolean;
  managerPin: string;
  blindCashCount: boolean;
  receiptBusinessName: string;
  receiptHeaderSubtitle: string;
  receiptAddressLine: string;
  receiptPhone: string;
  receiptTaxPin: string;
  receiptFooterMessage: string;
  receiptPromoLine: string;
  receiptPaperWidth: '80mm' | '58mm' | string;
  receiptShowLogo: boolean;
  receiptShowCashier: boolean;
  receiptShowCustomer: boolean;
  receiptShowTaxBreakdown: boolean;
  receiptShowBarcode: boolean;
  receiptShowQrCode: boolean;
}

export interface AuthRequest {
  branchRegister: string;
  email: string;
  passwordOrPin: string;
  keepBound: boolean;
}

export interface AuthResponse {
  authenticated: boolean;
  shift: ShiftSession;
  message: string;
}

export interface CheckoutRequest {
  tenderMethod: TenderMethod;
  amountTendered?: number;
  mpesaPhone?: string;
  paymentCode?: string;
}

export interface CheckoutResult {
  receipt: Receipt;
  cart: CartState;
  printed: boolean;
  drawerOpened: boolean;
  hardwareMessage: string;
  fallbackToBrowser?: boolean;
  failedPrintJobId?: string;
}

export interface ZReportSummary {
  shiftId: string;
  branchName: string;
  registerName: string;
  cashierName: string;
  openedAt: string;
  generatedAt: string;
  totalSalesCount: number;
  refundedCount: number;
  grossSales: number;
  cardTotal: number;
  mpesaTotal: number;
  cashTotal: number;
  openingFloat: number;
  expectedDrawerBalance: number;
}

export interface SerialPortInfoDto {
  portName: string;
  description: string;
}

export interface HardwareActionResult {
  ok: boolean;
  message: string;
  fallbackToBrowser?: boolean;
  jobId?: string;
}

export type PrintJobType = 'receipt' | 'z-report' | 'diagnostics';
export type PrintJobStatus = 'failed' | 'completed';

export interface PrintJob {
  id: string;
  jobType: PrintJobType | string;
  targetId: string;
  referenceNumber: string;
  paperWidth: '80mm' | '58mm' | string;
  printerType: 'tcp' | 'serial' | 'browser' | string;
  printerTarget: string;
  status: PrintJobStatus | string;
  attempts: number;
  lastError: string;
  createdAt: string;
  updatedAt: string;
}

export interface BarcodeScanEvent {
  code: string;
  source: string;
  timestamp: string;
}

export type PreorderType = 'Preorder' | 'Custom Order';

export type PreorderStatus =
  | 'Pending'
  | 'In Production'
  | 'Ready for Pickup'
  | 'Completed'
  | 'Cancelled';

export type PreorderProductionRouting =
  | 'AUTO_ON_SUBMIT'
  | 'AUTO_AFTER_DEPOSIT'
  | 'MANUAL_PUSH';

export interface FulfillmentPolicySettings {
  preorderProductionRouting: PreorderProductionRouting;
  requireFullPaymentForPickup: boolean;
}

export interface PreorderItemAddon {
  id?: string;
  addonGroupId?: string;
  addonOptionId?: string;
  groupName?: string;
  optionName: string;
  quantity: number;
  unitPriceDelta: number;
  totalPriceDelta: number;
  productionInstructions?: string | null;
}

export interface PreorderBatchSummary {
  id: string;
  batchNumber: string;
  orderLineId?: string | null;
  status: string;
  plannedOutputQty: number;
  actualOutputQty?: number | null;
  completedAt?: string | null;
}

export interface PreorderItem {
  id: string;
  productId?: string | null;
  variantId?: string | null;
  variantName?: string | null;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  customDetails: string;
  addons?: PreorderItemAddon[];
  addonsTotal?: number;
  lineTotal: number;
}

export interface PreorderPayment {
  id: string;
  amount: number;
  tenderMethod: TenderMethod | string;
  paymentCode?: string | null;
  paidAt: string;
  cashierName: string;
  note: string;
}

export interface Preorder {
  id: string;
  orderNumber: string;
  orderType: PreorderType | string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  status: PreorderStatus | string;
  planningStatus?: string | null;
  workflowStatus?: string | null;
  depositStatus?: string | null;
  depositRequired?: number;
  readyAt?: string | null;
  fulfillmentId?: string | null;
  invoiceId?: string | null;
  slotAt?: string | null;
  dueDate: string;
  dimensions: string;
  specifications: string;
  notes: string;
  items: PreorderItem[];
  batches?: PreorderBatchSummary[];
  totalAmount: number;
  depositPaid: number;
  balanceDue: number;
  payments: PreorderPayment[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface NewPreorderItemInput {
  productId?: string | null;
  variantId?: string | null;
  variantName?: string | null;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  customDetails: string;
  addonSelections?: ScaceAddonSelection[];
  addons?: PreorderItemAddon[];
}

export interface NewPreorderRequest {
  orderType: PreorderType | string;
  customerId: string;
  customerName: string;
  dueDate: string;
  dimensions: string;
  specifications: string;
  notes: string;
  items: NewPreorderItemInput[];
  initialDeposit: number;
  depositTenderMethod: TenderMethod | string;
  depositPaymentCode?: string;
}

export interface UpdatePreorderRequest {
  id: string;
  orderType: PreorderType | string;
  status: PreorderStatus | string;
  dueDate: string;
  dimensions: string;
  specifications: string;
  notes: string;
  items: NewPreorderItemInput[];
}

export interface RecordPreorderPaymentRequest {
  preorderId: string;
  amount: number;
  tenderMethod: TenderMethod | string;
  paymentCode?: string;
  note: string;
}

export type PosConnectionMode = 'cloud' | 'demo';

export interface ScaceApiErrorPayload {
  statusCode: number;
  code: string;
  message: string;
  requestId?: string | null;
  issues?: unknown;
}

export interface ScaceBranchInfo {
  id: string;
  code?: string;
  name: string;
  type?: string;
  address?: string | null;
  phone?: string | null;
  timezone?: string | null;
}

export interface ScaceDeviceInfo {
  id: string;
  deviceCode: string;
  name?: string | null;
  deviceType: string;
  status: string;
  locationId?: string | null;
  allowedScopes?: string[];
  requireUserCheckIn?: boolean;
  restrictToBranchStaff?: boolean;
  checkInTtlMinutes?: number;
  idleTimeoutMinutes?: number;
}

export interface ScaceOperatorInfo {
  userId?: string;
  email?: string;
  name?: string;
  memberId?: string;
  role?: string;
  staffId?: string;
  employeeCode?: string;
  displayName?: string;
  jobTitle?: string;
  permissions?: Record<string, string[]>;
}

export interface ScaceCheckInSession {
  id: string;
  deviceId: string;
  staffId?: string;
  locationId?: string;
  checkInMethod?: string;
  status: string;
  checkedInAt?: string;
  expiresAt?: string;
}

export interface ScaceDeviceContext {
  device: ScaceDeviceInfo;
  branch?: ScaceBranchInfo | null;
  workCenter?: { id: string; name?: string; code?: string } | null;
  requireUserCheckIn: boolean;
  isUserCheckedIn?: boolean;
  operator?: ScaceOperatorInfo | null;
  checkInSession?: ScaceCheckInSession | null;
  expiresAt?: string | null;
}

export interface ScacePairingInput {
  apiBaseUrl?: string;
  setupCode?: string;
  setupToken?: string;
  terminalName?: string;
  appVersion?: string;
}

export interface ScaceCheckInInput {
  pin?: string;
  badgeCode?: string;
  employeeCode?: string;
  staffId?: string;
}

export interface ScaceMpesaTransaction {
  id: string;
  transactionNumber?: string;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'EXPIRED' | string;
  checkoutRequestId?: string;
  amountCents: number;
  phoneNumber: string;
  expiresAt?: string;
  failureReason?: string | null;
  mpesaReceiptNumber?: string | null;
  customerPayment?: {
    id?: string;
    receipt?: {
      id: string;
      receiptNumber?: string;
    } | null;
  } | null;
}

export interface ScacePendingMpesaCheckout {
  orderId: string;
  orderNumber: string;
  totalDue: number;
  transaction: ScaceMpesaTransaction;
  customerMessage?: string;
  simulated?: boolean;
}

export type ScaceMpesaSimulatorOutcome = 'SUCCESS' | 'CANCELLED' | 'FAILED' | 'TIMEOUT';

export interface ScaceShiftWorkspace {
  attendanceId?: string | null;
  shiftId?: string | null;
  shiftNumber?: string | null;
  shiftName?: string | null;
  shiftStatus?: string | null;
  shiftLocationName?: string | null;
  workCenterName?: string | null;
  status: 'OFF_SHIFT' | 'CLOCKED_IN' | 'ON_BREAK' | 'CLOCKED_OUT' | string;
  clockedInAt?: string | null;
  breakStartedAt?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  locationId?: string | null;
  staffId?: string | null;
  staffName?: string | null;
  employeeCode?: string | null;
  hasStaffProfile?: boolean;
  hasAvailableShift?: boolean;
  canClockIn?: boolean;
  readinessReasons?: string[];
  windowOpensAt?: string | null;
  windowClosesAt?: string | null;
  requireScheduledShiftForClockIn?: boolean;
  geofenceRequired?: boolean;
  geofenceEnforcementMode?: 'OFF' | 'WARN' | 'STRICT' | string;
  geofenceConfigured?: boolean;
  effectiveGeofenceRadiusMeters?: number | null;
  targetLocation?: {
    id: string;
    code?: string | null;
    name: string;
    latitude?: number | null;
    longitude?: number | null;
    geofenceRadiusMeters?: number | null;
  } | null;
  activeAttendanceGeofenceStatus?: string | null;
  activeAttendanceApprovalStatus?: string | null;
  activeAttendanceDistanceMeters?: number | null;
  deviceCheckInRequired?: boolean;
}

export interface ScaceCloudStatusSummary {
  mode: PosConnectionMode;
  apiBaseUrl: string;
  isPaired: boolean;
  isCheckedIn: boolean;
  online: boolean;
  lastError?: string | null;
  context?: ScaceDeviceContext | null;
  shiftWorkspace?: ScaceShiftWorkspace | null;
}

export interface ScaceAuthUser {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

export interface ScaceOrganizationSummary {
  id: string;
  name: string;
  slug?: string | null;
  logo?: string | null;
  role?: string;
  memberId?: string;
}

export interface ScaceWebProfile {
  user: ScaceAuthUser;
  activeOrganizationId: string | null;
  organizations: ScaceOrganizationSummary[];
}

export interface ScaceUserSignInInput {
  apiBaseUrl?: string;
  email: string;
  password: string;
}

export interface ScaceWebOAuthSession {
  authKind?: 'oauth2' | 'bearer';
  accessToken: string;
  refreshToken?: string;
  expiresAtMs?: number;
  tokenOrganizationId?: string | null;
  organizationId?: string | null;
  locationId?: string | null;
  apiBaseUrl?: string;
  authPortalUrl?: string;
  user?: ScaceAuthUser | null;
}

export interface ScaceDeviceCodeStart {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete: string;
  expiresIn: number;
  interval: number;
}

export interface ScaceDeviceCodePoll {
  status: 'PENDING' | 'SLOW_DOWN' | 'DENIED' | 'EXPIRED' | 'APPROVED' | string;
  message?: string;
  context?: ScaceDeviceContext | null;
}

export interface ScaceMachineAuthStatus {
  isPaired: boolean;
  authKind: 'NONE' | 'DEVICE_CREDENTIAL' | 'OAUTH_BEARER' | 'USER_SESSION' | string;
  hasCheckinToken: boolean;
  hasUserSession?: boolean;
  apiBaseUrl: string;
  boundLocationId?: string | null;
  boundOrganizationId?: string | null;
}
