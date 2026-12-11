import { invoke } from '@tauri-apps/api/core';
import {
  AddToCartSelection,
  AuthRequest,
  AuthResponse,
  CartState,
  CheckoutRequest,
  CheckoutResult,
  Customer,
  DeliveryAttachment,
  DeliveryOrder,
  HardwareActionResult,
  HeldOrder,
  MobileUploadSession,
  NewCustomerRequest,
  NewDeliveryAttachmentRequest,
  NewPreorderRequest,
  NewStockRequest,
  Preorder,
  PrintJob,
  Product,
  Receipt,
  RecordPreorderPaymentRequest,
  SerialPortInfoDto,
  ShiftSession,
  StockRequest,
  TerminalSettings,
  UpdatePreorderRequest,
  ZReportSummary,
} from '@/src/types/pos';

export const tauriBackend = {
  getShiftSession: (): Promise<ShiftSession> => invoke('get_shift_session'),
  signInTerminal: (req: AuthRequest): Promise<AuthResponse> => invoke('sign_in_terminal', { req }),
  lockTerminal: (): Promise<ShiftSession> => invoke('lock_terminal'),
  listProducts: (): Promise<Product[]> => invoke('list_products'),
  getCart: (): Promise<CartState> => invoke('get_cart'),
  addToCart: (productId: string, selection?: AddToCartSelection): Promise<CartState> =>
    invoke('add_to_cart', { productId, selection: selection ?? null }),
  scanBarcode: (code: string): Promise<CartState> => invoke('scan_barcode', { code }),
  updateCartQty: (lineKeyOrProductId: string, quantity: number): Promise<CartState> =>
    invoke('update_cart_qty', { productId: lineKeyOrProductId, quantity }),
  setCartCustomer: (customerName: string): Promise<CartState> =>
    invoke('set_cart_customer', { customerName }),
  clearCart: (): Promise<CartState> => invoke('clear_cart'),
  listHeldOrders: (): Promise<HeldOrder[]> => invoke('list_held_orders'),
  holdCurrentSale: (): Promise<CartState> => invoke('hold_current_sale'),
  resumeHeldOrder: (heldId: string): Promise<CartState> => invoke('resume_held_order', { heldId }),
  discardHeldOrder: (heldId: string): Promise<HeldOrder[]> => invoke('discard_held_order', { heldId }),
  processCheckout: (req: CheckoutRequest): Promise<CheckoutResult> => invoke('process_checkout', { req }),
  listReceipts: (): Promise<Receipt[]> => invoke('list_receipts'),
  reprintReceipt: (receiptId: string): Promise<HardwareActionResult> =>
    invoke('reprint_receipt', { receiptId }),
  refundReceipt: (receiptId: string, managerPin?: string): Promise<Receipt> =>
    invoke('refund_receipt', { receiptId, managerPin: managerPin ?? null }),
  getZReport: (): Promise<ZReportSummary> => invoke('get_z_report'),
  printZReport: (): Promise<HardwareActionResult> => invoke('print_z_report'),
  listPrintJobs: (): Promise<PrintJob[]> => invoke('list_print_jobs'),
  retryPrintJob: (jobId: string): Promise<HardwareActionResult> =>
    invoke('retry_print_job', { jobId }),
  dismissPrintJob: (jobId: string): Promise<PrintJob[]> => invoke('dismiss_print_job', { jobId }),
  clearCompletedPrintJobs: (): Promise<PrintJob[]> => invoke('clear_completed_print_jobs'),
  runPrinterDiagnostics: (draftSettings?: TerminalSettings): Promise<HardwareActionResult> =>
    invoke('run_printer_diagnostics', { draftSettings: draftSettings ?? null }),
  getSettings: (): Promise<TerminalSettings> => invoke('get_settings'),
  updateSettings: (settings: TerminalSettings): Promise<TerminalSettings> =>
    invoke('update_settings', { settings }),
  openCashDrawer: (): Promise<HardwareActionResult> => invoke('open_cash_drawer'),
  listSerialPorts: (): Promise<SerialPortInfoDto[]> => invoke('list_serial_ports'),
  emitTestBarcode: (code: string): Promise<HardwareActionResult> => invoke('emit_test_barcode', { code }),
  listCustomers: (): Promise<Customer[]> => invoke('list_customers'),
  addCustomer: (req: NewCustomerRequest): Promise<Customer> => invoke('add_customer', { req }),
  listStockRequests: (): Promise<StockRequest[]> => invoke('list_stock_requests'),
  submitStockRequest: (req: NewStockRequest): Promise<StockRequest> =>
    invoke('submit_stock_request', { req }),
  listDeliveries: (): Promise<DeliveryOrder[]> => invoke('list_deliveries'),
  getDeliveryOrder: (deliveryId = 'del-1'): Promise<DeliveryOrder> =>
    invoke('get_delivery_order', { deliveryId }),
  acceptDeliveryQc: (order: DeliveryOrder): Promise<DeliveryOrder> =>
    invoke('accept_delivery_qc', { order }),
  flagDeliveryDiscrepancy: (order: DeliveryOrder): Promise<DeliveryOrder> =>
    invoke('flag_delivery_discrepancy', { order }),
  listDeliveryAttachments: (deliveryId: string): Promise<DeliveryAttachment[]> =>
    invoke('list_delivery_attachments', { deliveryId }),
  addDeliveryAttachment: (req: NewDeliveryAttachmentRequest): Promise<DeliveryAttachment> =>
    invoke('add_delivery_attachment', { req }),
  deleteDeliveryAttachment: (attachmentId: string): Promise<void> =>
    invoke('delete_delivery_attachment', { attachmentId }),
  startMobileUploadSession: (deliveryId: string): Promise<MobileUploadSession> =>
    invoke('start_mobile_upload_session', { deliveryId }),
  stopMobileUploadSession: (_token: string): Promise<void> => invoke('stop_mobile_upload_session'),
  listPreorders: (): Promise<Preorder[]> => invoke('list_preorders'),
  createPreorder: (req: NewPreorderRequest): Promise<Preorder> => invoke('create_preorder', { req }),
  updatePreorder: (req: UpdatePreorderRequest): Promise<Preorder> => invoke('update_preorder', { req }),
  recordPreorderPayment: (req: RecordPreorderPaymentRequest): Promise<Preorder> =>
    invoke('record_preorder_payment', { req }),

  // Scace Cloud POS Commands (Rust Keychain + reqwest)
  posIsPaired: (): Promise<boolean> => invoke('pos_is_paired'),
  posHasCheckinToken: (): Promise<boolean> => invoke('pos_has_checkin_token'),
  posGetApiBaseUrl: (): Promise<string> => invoke('pos_get_api_base_url'),
  posSetApiBaseUrl: (apiBaseUrl: string): Promise<string> =>
    invoke('pos_set_api_base_url', { apiBaseUrl }),
  posUnpairDevice: (): Promise<void> => invoke('pos_unpair_device'),
  posHealthCheck: (): Promise<Record<string, unknown>> => invoke('pos_health_check'),
  posInitializeDevice: (input: {
    apiBaseUrl?: string;
    setupToken?: string;
    setupCode?: string;
    terminalName?: string;
    appVersion?: string;
  }): Promise<Record<string, unknown>> => invoke('pos_initialize_device', { input }),
  posGetDeviceContext: (): Promise<Record<string, unknown>> => invoke('pos_get_device_context'),
  posOperatorCheckIn: (input: {
    pin?: string;
    badgeCode?: string;
    employeeCode?: string;
    staffId?: string;
  }): Promise<Record<string, unknown>> => invoke('pos_operator_check_in', { input }),
  posOperatorCheckOut: (reason?: string): Promise<Record<string, unknown>> =>
    invoke('pos_operator_check_out', { reason: reason ?? 'END_OF_SHIFT' }),
  posGetLocation: (locationId: string): Promise<Record<string, unknown>> =>
    invoke('pos_get_location', { locationId }),
  posListItems: (params?: {
    search?: string;
    cursor?: string;
    limit?: number;
    includeTemplates?: boolean;
  }): Promise<Record<string, unknown>> =>
    invoke('pos_list_items', {
      search: params?.search ?? null,
      cursor: params?.cursor ?? null,
      limit: params?.limit ?? 100,
      includeTemplates: params?.includeTemplates ?? false,
    }),
  posGetItemAddons: (itemId: string): Promise<Record<string, unknown>> =>
    invoke('pos_get_item_addons', { itemId }),
  posListVariantTemplates: (): Promise<Record<string, unknown>> =>
    invoke('pos_list_variant_templates'),
  posGetVariantTemplate: (templateId: string): Promise<Record<string, unknown>> =>
    invoke('pos_get_variant_template', { templateId }),
  posResolveVariant: (
    templateId: string,
    attributes: Array<{ optionCode: string; valueCode: string }>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_resolve_variant', { templateId, attributes }),
  posGetBranchBalances: (locationId: string, itemId?: string): Promise<Record<string, unknown>> =>
    invoke('pos_get_branch_balances', { locationId, itemId: itemId ?? null }),
  posQuoteCart: (quoteRequest: Record<string, unknown>): Promise<Record<string, unknown>> =>
    invoke('pos_quote_cart', { quoteRequest }),
  posSearchCustomers: (search?: string): Promise<Record<string, unknown>> =>
    invoke('pos_search_customers', { search: search ?? null }),
  posCreateCustomer: (customerInput: Record<string, unknown>): Promise<Record<string, unknown>> =>
    invoke('pos_create_customer', { customerInput }),
  posCheckout: (checkoutInput: Record<string, unknown>): Promise<Record<string, unknown>> =>
    invoke('pos_checkout', { checkoutInput }),
  posListOrders: (params?: {
    search?: string;
    locationId?: string;
    limit?: number;
  }): Promise<Record<string, unknown>> =>
    invoke('pos_list_orders', {
      search: params?.search ?? null,
      locationId: params?.locationId ?? null,
      limit: params?.limit ?? 50,
    }),
  posGetOrder: (orderId: string): Promise<Record<string, unknown>> =>
    invoke('pos_get_order', { orderId }),
  posInitiateOrderMpesaStk: (
    orderId: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_initiate_order_mpesa_stk', { orderId, body: body ?? null }),
  posCancelOrder: (orderId: string, reason?: string): Promise<Record<string, unknown>> =>
    invoke('pos_cancel_order', { orderId, reason: reason ?? null }),
  posGetMpesaTransaction: (transactionId: string): Promise<Record<string, unknown>> =>
    invoke('pos_get_mpesa_transaction', { transactionId }),
  posQueryMpesaStatus: (transactionId: string): Promise<Record<string, unknown>> =>
    invoke('pos_query_mpesa_status', { transactionId }),
  posSimulateMpesaCallback: (
    transactionId: string,
    outcome: string,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_simulate_mpesa_callback', { transactionId, outcome }),
  posListReceipts: (params?: { search?: string; limit?: number }): Promise<Record<string, unknown>> =>
    invoke('pos_list_receipts', {
      search: params?.search ?? null,
      limit: params?.limit ?? 50,
    }),
  posGetReceipt: (receiptId: string): Promise<Record<string, unknown>> =>
    invoke('pos_get_receipt', { receiptId }),
  posGetReceiptHtml: (receiptId: string): Promise<string> =>
    invoke('pos_get_receipt_html', { receiptId }),
  posGetReceiptPdf: (receiptId: string): Promise<number[]> =>
    invoke('pos_get_receipt_pdf', { receiptId }),
  posGetShiftWorkspace: (params?: {
    deviceId?: string;
    locationId?: string;
  }): Promise<Record<string, unknown>> =>
    invoke('pos_get_shift_workspace', {
      deviceId: params?.deviceId ?? null,
      locationId: params?.locationId ?? null,
    }),
  posShiftClockIn: (body: Record<string, unknown>): Promise<Record<string, unknown>> =>
    invoke('pos_shift_clock_in', { body }),
  posShiftToggleBreak: (
    attendanceId: string,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_shift_toggle_break', { attendanceId, body }),
  posShiftClockOut: (
    attendanceId: string,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_shift_clock_out', { attendanceId, body }),
  posGetSalesMpesaReport: (params?: {
    locationId?: string;
    from?: string;
    to?: string;
  }): Promise<Record<string, unknown>> =>
    invoke('pos_get_sales_mpesa_report', {
      locationId: params?.locationId ?? null,
      from: params?.from ?? null,
      to: params?.to ?? null,
    }),
};

