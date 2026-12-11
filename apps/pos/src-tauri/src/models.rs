use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductVariant {
    pub id: String,
    pub label: String,
    pub sku: String,
    pub barcode: String,
    pub unit_price: f64,
    pub stock_count: i32,
    pub hq_stock: i32,
    pub wh_stock: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductAddon {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub sku: Option<String>,
    pub price: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectedAddon {
    pub addon_id: String,
    pub name: String,
    pub price: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AddToCartSelection {
    #[serde(default)]
    pub variant_id: Option<String>,
    #[serde(default)]
    pub addon_ids: Vec<String>,
    #[serde(default)]
    pub quantity: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Product {
    pub id: String,
    pub sku: String,
    pub barcode: String,
    pub name: String,
    pub category: String,
    pub unit_price: f64,
    pub stock_count: i32,
    pub hq_stock: i32,
    pub wh_stock: i32,
    pub is_service: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub variants: Vec<ProductVariant>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub addons: Vec<ProductAddon>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CartItem {
    #[serde(default)]
    pub line_key: Option<String>,
    pub product_id: String,
    pub sku: String,
    pub name: String,
    #[serde(default)]
    pub variant_id: Option<String>,
    #[serde(default)]
    pub variant_label: Option<String>,
    #[serde(default)]
    pub base_unit_price: Option<f64>,
    #[serde(default)]
    pub addons: Vec<SelectedAddon>,
    pub unit_price: f64,
    pub quantity: i32,
    pub line_total: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CartState {
    pub order_number: String,
    pub customer_name: String,
    pub items: Vec<CartItem>,
    pub item_count: i32,
    pub subtotal: f64,
    pub discount_rate: f64,
    pub discount_amount: f64,
    pub tax_rate: f64,
    pub tax_amount: f64,
    pub total_due: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HeldOrderItem {
    #[serde(default)]
    pub line_key: Option<String>,
    pub product_id: String,
    pub sku: String,
    pub name: String,
    #[serde(default)]
    pub variant_id: Option<String>,
    #[serde(default)]
    pub variant_label: Option<String>,
    #[serde(default)]
    pub base_unit_price: Option<f64>,
    #[serde(default)]
    pub addons: Vec<SelectedAddon>,
    pub unit_price: f64,
    pub quantity: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HeldOrder {
    pub id: String,
    pub order_number: String,
    pub customer_name: String,
    pub parked_at: String,
    pub items: Vec<HeldOrderItem>,
    pub total_amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReceiptItem {
    #[serde(default)]
    pub line_key: Option<String>,
    pub product_id: String,
    pub sku: String,
    pub name: String,
    #[serde(default)]
    pub variant_id: Option<String>,
    #[serde(default)]
    pub variant_label: Option<String>,
    #[serde(default)]
    pub base_unit_price: Option<f64>,
    #[serde(default)]
    pub addons: Vec<SelectedAddon>,
    pub unit_price: f64,
    pub quantity: i32,
    pub line_total: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Receipt {
    pub id: String,
    pub receipt_number: String,
    pub created_at: String,
    pub time_label: String,
    pub customer_name: String,
    pub item_count: i32,
    pub items: Vec<ReceiptItem>,
    pub tender_method: String,
    pub subtotal: f64,
    pub discount_amount: f64,
    pub tax_amount: f64,
    pub total_amount: f64,
    pub amount_tendered: f64,
    pub change_due: f64,
    pub mpesa_phone: Option<String>,
    pub payment_code: Option<String>,
    pub status: String,
    pub cashier_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Customer {
    pub id: String,
    pub account_id: String,
    pub name: String,
    pub phone: String,
    pub email: String,
    pub account_type: String,
    pub price_tier: String,
    pub credit_limit: f64,
    pub lifetime_spend: f64,
    pub balance_due: f64,
    pub tax_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewCustomerRequest {
    pub account_id: String,
    pub name: String,
    pub phone: String,
    pub email: String,
    pub account_type: String,
    pub price_tier: String,
    pub credit_limit: f64,
    pub tax_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StockRequest {
    pub id: String,
    pub request_id: String,
    pub priority: String,
    pub source_warehouse: String,
    pub sku: String,
    pub product_name: String,
    pub quantity: i32,
    pub needed_by: String,
    pub requested_by: String,
    pub notes: String,
    pub status: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewStockRequest {
    pub request_id: String,
    pub priority: String,
    pub source_warehouse: String,
    pub sku: String,
    pub quantity: i32,
    pub needed_by: String,
    pub requested_by: String,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeliveryQcLine {
    pub product_id: String,
    pub sku: String,
    pub name: String,
    pub unit_price: f64,
    pub ordered_qty: i32,
    pub delivered_qty: i32,
    pub passed_qty: i32,
    pub damaged_qty: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeliveryOrder {
    pub id: String,
    pub po_number: String,
    pub grn_number: String,
    pub supplier_name: String,
    pub delivered_at: String,
    pub status: String,
    pub inspector_name: String,
    pub batch_ref: String,
    pub qc_notes: String,
    pub checklist_packaging: bool,
    pub checklist_batch: bool,
    pub checklist_quantities: bool,
    pub checklist_no_damage: bool,
    pub lines: Vec<DeliveryQcLine>,
    #[serde(default)]
    pub attachments_count: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeliveryAttachment {
    pub id: String,
    pub delivery_id: String,
    pub file_name: String,
    pub mime_type: String,
    pub size_bytes: i64,
    pub data_url: String,
    pub source: String,
    pub uploaded_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewDeliveryAttachmentRequest {
    pub delivery_id: String,
    pub file_name: String,
    pub mime_type: String,
    pub size_bytes: i64,
    pub data_url: String,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileUploadSession {
    pub token: String,
    pub delivery_id: String,
    pub po_number: String,
    pub supplier_name: String,
    pub upload_url: String,
    pub expires_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileUploadReceivedEvent {
    pub token: String,
    pub attachment: DeliveryAttachment,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShiftSession {
    pub shift_id: String,
    pub branch_name: String,
    pub register_name: String,
    pub cashier_name: String,
    pub cashier_email: String,
    pub opened_at: String,
    pub opening_float: f64,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TerminalSettings {
    pub branch_location: String,
    pub register_number: String,
    pub price_list: String,
    pub tax_rate: f64,
    pub mpesa_enabled: bool,
    pub mpesa_till: String,
    pub emv_card_enabled: bool,
    pub auto_open_drawer: bool,
    pub printer_type: String,
    pub printer_name: String,
    pub printer_target: String,
    pub printer_baud: u32,
    pub scanner_mode: String,
    pub scanner_name: String,
    pub scanner_port: String,
    pub scanner_baud: u32,
    pub auto_print_receipt: bool,
    pub email_digital_receipt: bool,
    pub require_manager_pin_for_refunds: bool,
    pub manager_pin: String,
    pub blind_cash_count: bool,
    #[serde(default = "default_receipt_business_name")]
    pub receipt_business_name: String,
    #[serde(default = "default_receipt_header_subtitle")]
    pub receipt_header_subtitle: String,
    #[serde(default = "default_receipt_address_line")]
    pub receipt_address_line: String,
    #[serde(default = "default_receipt_phone")]
    pub receipt_phone: String,
    #[serde(default = "default_receipt_tax_pin")]
    pub receipt_tax_pin: String,
    #[serde(default = "default_receipt_footer_message")]
    pub receipt_footer_message: String,
    #[serde(default = "default_receipt_promo_line")]
    pub receipt_promo_line: String,
    #[serde(default = "default_receipt_paper_width")]
    pub receipt_paper_width: String,
    #[serde(default = "default_true")]
    pub receipt_show_logo: bool,
    #[serde(default = "default_true")]
    pub receipt_show_cashier: bool,
    #[serde(default = "default_true")]
    pub receipt_show_customer: bool,
    #[serde(default = "default_true")]
    pub receipt_show_tax_breakdown: bool,
    #[serde(default = "default_true")]
    pub receipt_show_barcode: bool,
    #[serde(default)]
    pub receipt_show_qr_code: bool,
}

fn default_true() -> bool {
    true
}

fn default_receipt_business_name() -> String {
    "SCACE POS".to_string()
}

fn default_receipt_header_subtitle() -> String {
    "Retail & Industrial Supply".to_string()
}

fn default_receipt_address_line() -> String {
    "420 West Fulton Market, Chicago".to_string()
}

fn default_receipt_phone() -> String {
    "+254 700 409 281".to_string()
}

fn default_receipt_tax_pin() -> String {
    "PIN: P051224811A".to_string()
}

fn default_receipt_footer_message() -> String {
    "Thank you for your business".to_string()
}

fn default_receipt_promo_line() -> String {
    "Returns accepted within 14 days with original receipt.".to_string()
}

fn default_receipt_paper_width() -> String {
    "80mm".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthRequest {
    pub branch_register: String,
    pub email: String,
    pub password_or_pin: String,
    pub keep_bound: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthResponse {
    pub authenticated: bool,
    pub shift: ShiftSession,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckoutRequest {
    pub tender_method: String,
    pub amount_tendered: Option<f64>,
    pub mpesa_phone: Option<String>,
    pub payment_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckoutResult {
    pub receipt: Receipt,
    pub cart: CartState,
    pub printed: bool,
    pub drawer_opened: bool,
    pub hardware_message: String,
    #[serde(default)]
    pub fallback_to_browser: bool,
    #[serde(default)]
    pub failed_print_job_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ZReportSummary {
    pub shift_id: String,
    pub branch_name: String,
    pub register_name: String,
    pub cashier_name: String,
    pub opened_at: String,
    pub generated_at: String,
    pub total_sales_count: i32,
    pub refunded_count: i32,
    pub gross_sales: f64,
    pub card_total: f64,
    pub mpesa_total: f64,
    pub cash_total: f64,
    pub opening_float: f64,
    pub expected_drawer_balance: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerialPortInfoDto {
    pub port_name: String,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HardwareActionResult {
    pub ok: bool,
    pub message: String,
    #[serde(default)]
    pub fallback_to_browser: bool,
    #[serde(default)]
    pub job_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintJob {
    pub id: String,
    pub job_type: String,
    pub target_id: String,
    pub reference_number: String,
    pub paper_width: String,
    pub printer_type: String,
    pub printer_target: String,
    pub status: String,
    pub attempts: i32,
    pub last_error: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BarcodeScanEvent {
    pub code: String,
    pub source: String,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreorderItem {
    pub id: String,
    pub product_id: Option<String>,
    pub sku: String,
    pub name: String,
    pub quantity: i32,
    pub unit_price: f64,
    pub custom_details: String,
    pub line_total: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreorderPayment {
    pub id: String,
    pub amount: f64,
    pub tender_method: String,
    #[serde(default)]
    pub payment_code: Option<String>,
    pub paid_at: String,
    pub cashier_name: String,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Preorder {
    pub id: String,
    pub order_number: String,
    pub order_type: String,
    pub customer_id: String,
    pub customer_name: String,
    pub customer_phone: String,
    pub status: String,
    pub due_date: String,
    pub dimensions: String,
    pub specifications: String,
    pub notes: String,
    pub items: Vec<PreorderItem>,
    pub total_amount: f64,
    pub deposit_paid: f64,
    pub balance_due: f64,
    pub payments: Vec<PreorderPayment>,
    pub created_at: String,
    pub updated_at: String,
    pub created_by: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewPreorderItemInput {
    pub product_id: Option<String>,
    pub sku: String,
    pub name: String,
    pub quantity: i32,
    pub unit_price: f64,
    pub custom_details: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewPreorderRequest {
    pub order_type: String,
    pub customer_id: String,
    pub customer_name: String,
    pub due_date: String,
    pub dimensions: String,
    pub specifications: String,
    pub notes: String,
    pub items: Vec<NewPreorderItemInput>,
    pub initial_deposit: f64,
    pub deposit_tender_method: String,
    #[serde(default)]
    pub deposit_payment_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdatePreorderRequest {
    pub id: String,
    pub order_type: String,
    pub status: String,
    pub due_date: String,
    pub dimensions: String,
    pub specifications: String,
    pub notes: String,
    pub items: Vec<NewPreorderItemInput>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordPreorderPaymentRequest {
    pub preorder_id: String,
    pub amount: f64,
    pub tender_method: String,
    #[serde(default)]
    pub payment_code: Option<String>,
    pub note: String,
}
