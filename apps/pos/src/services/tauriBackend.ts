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
  ScaceDeviceCodePoll,
  ScaceDeviceCodeStart,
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
  printReceiptPayload: (
    receipt: Receipt,
    draftSettings?: TerminalSettings,
    kickDrawer?: boolean,
  ): Promise<HardwareActionResult> =>
    invoke('print_receipt_payload', {
      receipt,
      draftSettings: draftSettings ?? null,
      kickDrawer: kickDrawer ?? false,
    }),
  refundReceipt: (receiptId: string, managerPin?: string): Promise<Receipt> =>
    invoke('refund_receipt', { receiptId, managerPin: managerPin ?? null }),
  getZReport: (): Promise<ZReportSummary> => invoke('get_z_report'),
  printZReport: (): Promise<HardwareActionResult> => invoke('print_z_report'),
  printZReportPayload: (
    report: ZReportSummary,
    draftSettings?: TerminalSettings,
  ): Promise<HardwareActionResult> =>
    invoke('print_z_report_payload', {
      report,
      draftSettings: draftSettings ?? null,
    }),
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

  // Scace Machine Auth & Cloud API Commands (Rust Keychain + reqwest)
  posIsPaired: (): Promise<boolean> => invoke('pos_is_paired'),
  posGetAuthStatus: (): Promise<{
    paired: boolean;
    authMethod?: string | null;
    hasCheckinToken: boolean;
    hasUserSession?: boolean;
    apiBaseUrl: string;
    boundLocationId?: string | null;
    boundOrganizationId?: string | null;
  }> => invoke('pos_get_auth_status'),
  posUserSignInEmail: (input: {
    apiBaseUrl?: string;
    email: string;
    password: string;
  }): Promise<{
    user: Record<string, unknown>;
    activeOrganizationId?: string | null;
    organizations: unknown[];
  }> => invoke('pos_user_sign_in_email', { input }),
  posUserGetMe: (): Promise<{
    user: Record<string, unknown>;
    activeOrganizationId?: string | null;
    organizations: unknown[];
  }> => invoke('pos_user_get_me'),
  posUserSetOrganization: (organizationId: string): Promise<void> =>
    invoke('pos_user_set_organization', { organizationId }),
  posUserSignOut: (): Promise<void> => invoke('pos_user_sign_out'),
  posHasCheckinToken: (): Promise<boolean> => invoke('pos_has_checkin_token'),
  posGetApiBaseUrl: (): Promise<string> => invoke('pos_get_api_base_url'),
  posSetApiBaseUrl: (apiBaseUrl: string): Promise<string> =>
    invoke('pos_set_api_base_url', { apiBaseUrl }),
  posSetBoundLocation: (locationId?: string | null): Promise<void> =>
    invoke('pos_set_bound_location', { locationId: locationId ?? null }),
  posUnpairDevice: (): Promise<void> => invoke('pos_unpair_device'),
  posHealthCheck: (): Promise<Record<string, unknown>> => invoke('pos_health_check'),
  posInitializeDevice: (input: {
    apiBaseUrl?: string;
    setupToken?: string;
    setupCode?: string;
    terminalName?: string;
    appVersion?: string;
  }): Promise<Record<string, unknown>> => invoke('pos_initialize_device', { input }),
  posStartDeviceCodeFlow: (input: {
    apiBaseUrl?: string;
    organizationSlug?: string;
    organizationId?: string;
    terminalName?: string;
  }): Promise<ScaceDeviceCodeStart> => invoke('pos_start_device_code_flow', { input }),
  posPollDeviceCodeToken: (deviceCode: string): Promise<ScaceDeviceCodePoll> =>
    invoke('pos_poll_device_code_token', { deviceCode }),
  posGetDeviceContext: (): Promise<Record<string, unknown>> => invoke('pos_get_device_context'),
  posOperatorCheckIn: (input: {
    pin?: string;
    badgeCode?: string;
    employeeCode?: string;
    staffId?: string;
  }): Promise<Record<string, unknown>> => invoke('pos_operator_check_in', { input }),
  posOperatorCheckOut: (reason?: string): Promise<Record<string, unknown>> =>
    invoke('pos_operator_check_out', { reason: reason ?? 'END_OF_SHIFT' }),
  posListLocations: (): Promise<Record<string, unknown>> => invoke('pos_list_locations'),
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
  posGetBranchBalances: (
    locationId?: string,
    itemId?: string,
    search?: string,
    cursor?: string,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_get_branch_balances', {
      locationId: locationId ?? null,
      itemId: itemId ?? null,
      search: search ?? null,
      cursor: cursor ?? null,
    }),
  posListTransferRequests: (params?: {
    status?: string;
    toLocationId?: string;
  }): Promise<Record<string, unknown>> =>
    invoke('pos_list_transfer_requests', {
      status: params?.status ?? null,
      toLocationId: params?.toLocationId ?? null,
    }),
  posCreateTransferRequest: (body: Record<string, unknown>): Promise<Record<string, unknown>> =>
    invoke('pos_create_transfer_request', { body }),
  posSubmitTransferRequest: (requestId: string): Promise<Record<string, unknown>> =>
    invoke('pos_submit_transfer_request', { requestId }),
  posCancelTransferRequest: (requestId: string, reason?: string): Promise<Record<string, unknown>> =>
    invoke('pos_cancel_transfer_request', { requestId, reason: reason ?? null }),
  posListTransfers: (params?: {
    status?: string;
    toLocationId?: string;
  }): Promise<Record<string, unknown>> =>
    invoke('pos_list_transfers', {
      status: params?.status ?? null,
      toLocationId: params?.toLocationId ?? null,
    }),
  posReceiveTransfer: (
    transferId: string,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_receive_transfer', { transferId, body }),
  posListDeliveries: (params?: {
    status?: string;
    locationId?: string;
    search?: string;
  }): Promise<Record<string, unknown>> =>
    invoke('pos_list_deliveries', {
      status: params?.status ?? null,
      locationId: params?.locationId ?? null,
      search: params?.search ?? null,
    }),
  posGetDelivery: (deliveryId: string): Promise<Record<string, unknown>> =>
    invoke('pos_get_delivery', { deliveryId }),
  posRecordDeliveryQc: (
    deliveryId: string,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_record_delivery_qc', { deliveryId, body }),
  posAcceptDelivery: (
    deliveryId: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_accept_delivery', { deliveryId, body: body ?? {} }),
  posListDeliveryFiles: (deliveryId: string): Promise<Record<string, unknown>> =>
    invoke('pos_list_delivery_files', { deliveryId }),
  posUploadDeliveryFile: (params: {
    deliveryId: string;
    fileName: string;
    mimeType: string;
    base64Data: string;
    notes?: string;
  }): Promise<Record<string, unknown>> =>
    invoke('pos_upload_delivery_file', {
      deliveryId: params.deliveryId,
      fileName: params.fileName,
      mimeType: params.mimeType,
      base64Data: params.base64Data,
      notes: params.notes ?? null,
    }),
  posDeleteDeliveryFile: (
    deliveryId: string,
    attachmentId: string,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_delete_delivery_file', { deliveryId, attachmentId }),
  posGetStorageObjectContent: (objectId: string): Promise<number[]> =>
    invoke('pos_get_storage_object_content', { objectId }),
  posStartDeliveryMobileUpload: (params: {
    deliveryId: string;
    poNumber: string;
    supplierName: string;
  }): Promise<MobileUploadSession> =>
    invoke('pos_start_delivery_mobile_upload', {
      deliveryId: params.deliveryId,
      poNumber: params.poNumber,
      supplierName: params.supplierName,
    }),
  posQuoteCart: (quoteRequest: Record<string, unknown>): Promise<Record<string, unknown>> =>
    invoke('pos_quote_cart', { quoteRequest }),
  posSearchCustomers: (
    search?: string,
    cursor?: string,
    limit?: number,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_search_customers', {
      search: search ?? null,
      cursor: cursor ?? null,
      limit: limit ?? 100,
    }),
  posCreateCustomer: (customerInput: Record<string, unknown>): Promise<Record<string, unknown>> =>
    invoke('pos_create_customer', { customerInput }),
  posCheckout: (checkoutInput: Record<string, unknown>): Promise<Record<string, unknown>> =>
    invoke('pos_checkout', { checkoutInput }),
  posHoldOrder: (holdInput: Record<string, unknown>): Promise<Record<string, unknown>> =>
    invoke('pos_hold_order', { holdInput }),
  posUpdateHeldOrder: (
    orderId: string,
    holdInput: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_update_held_order', { orderId, holdInput }),
  posListHeldOrders: (locationId?: string): Promise<Record<string, unknown>> =>
    invoke('pos_list_held_orders', { locationId: locationId ?? null }),
  posListOrders: (params?: {
    search?: string;
    locationId?: string;
    orderType?: string;
    status?: string;
    channel?: string;
    limit?: number;
  }): Promise<Record<string, unknown>> =>
    invoke('pos_list_orders', {
      search: params?.search ?? null,
      locationId: params?.locationId ?? null,
      orderType: params?.orderType ?? null,
      status: params?.status ?? null,
      channel: params?.channel ?? null,
      limit: params?.limit ?? 50,
    }),
  posGetOrder: (orderId: string): Promise<Record<string, unknown>> =>
    invoke('pos_get_order', { orderId }),
  posCreatePlannedOrder: (body: Record<string, unknown>): Promise<Record<string, unknown>> =>
    invoke('pos_create_planned_order', { body }),
  posGetAvailableSlots: (params: {
    locationId: string;
    orderType?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<Record<string, unknown>> =>
    invoke('pos_get_available_slots', {
      locationId: params.locationId,
      orderType: params.orderType ?? null,
      fromDate: params.fromDate ?? null,
      toDate: params.toDate ?? null,
    }),
  posGetOrderTracking: (orderId: string): Promise<Record<string, unknown>> =>
    invoke('pos_get_order_tracking', { orderId }),
  posRescheduleOrderSlot: (
    orderId: string,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_reschedule_order_slot', { orderId, body }),
  posScheduleOrderProduction: (
    orderId: string,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_schedule_order_production', { orderId, body }),
  posGetPreorderWorkflow: (orderId: string): Promise<Record<string, unknown>> =>
    invoke('pos_get_preorder_workflow', { orderId }),
  posCompleteOrderProduction: (
    orderId: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_complete_order_production', { orderId, body: body ?? null }),
  posRestockResumePreorder: (
    orderId: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_restock_resume_preorder', { orderId, body: body ?? null }),
  posRecordFulfillmentPayment: (
    fulfillmentId: string,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_record_fulfillment_payment', { fulfillmentId, body }),
  posConfirmPickupHandoff: (
    fulfillmentId: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_confirm_pickup_handoff', { fulfillmentId, body: body ?? null }),
  posGetFulfillmentSettings: (): Promise<Record<string, unknown>> =>
    invoke('pos_get_fulfillment_settings'),
  posUpdateFulfillmentSettings: (
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_update_fulfillment_settings', { body }),
  posInitiateFulfillmentMpesaStk: (
    fulfillmentId: string,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_initiate_fulfillment_mpesa_stk', { fulfillmentId, body }),
  posCreateOrderInvoice: (
    orderId: string,
    body?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_create_order_invoice', { orderId, body: body ?? null }),
  posRecordInvoicePayment: (
    invoiceId: string,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> =>
    invoke('pos_record_invoice_payment', { invoiceId, body }),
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
  posRefundReceipt: (
    receiptId: string,
    body?: { reason?: string; managerPin?: string },
  ): Promise<Record<string, unknown>> =>
    invoke('pos_refund_receipt', { receiptId, body: body ?? null }),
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
