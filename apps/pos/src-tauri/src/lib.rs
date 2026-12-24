mod commands;
mod db;
mod escpos;
mod mobile_upload;
mod models;
mod pos_client;
mod pos_engine;
mod scanner;
mod sentry_telemetry;

use chrono::Utc;
use mobile_upload::MobileUploadManager;
use models::*;
use pos_client::PosState;
use rusqlite::Connection;
use std::path::PathBuf;
use std::sync::{atomic::AtomicBool, Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};

pub struct AppState {
    pub db: Mutex<Connection>,
    pub db_path: PathBuf,
    pub scanner_running: Arc<AtomicBool>,
    pub mobile_upload: Arc<MobileUploadManager>,
}

#[tauri::command]
fn get_shift_session(state: State<'_, AppState>) -> Result<ShiftSession, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::get_shift(&conn)
}

#[tauri::command]
fn sign_in_terminal(state: State<'_, AppState>, req: AuthRequest) -> Result<AuthResponse, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::sign_in(&conn, &req)
}

#[tauri::command]
fn lock_terminal(state: State<'_, AppState>) -> Result<ShiftSession, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::lock_terminal(&conn)
}

#[tauri::command]
fn list_products(state: State<'_, AppState>) -> Result<Vec<Product>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::list_products(&conn)
}

#[tauri::command]
fn get_cart(state: State<'_, AppState>) -> Result<CartState, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::get_cart(&conn)
}

#[tauri::command]
fn add_to_cart(
    state: State<'_, AppState>,
    product_id: String,
    selection: Option<AddToCartSelection>,
) -> Result<CartState, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::add_to_cart(&conn, &product_id, selection.as_ref())
}

#[tauri::command]
fn scan_barcode(state: State<'_, AppState>, code: String) -> Result<CartState, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    let (_, cart) = pos_engine::scan_barcode_and_add(&conn, &code)?;
    Ok(cart)
}

#[tauri::command]
fn update_cart_qty(
    state: State<'_, AppState>,
    product_id: String,
    quantity: i32,
) -> Result<CartState, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::update_cart_qty(&conn, &product_id, quantity)
}

#[tauri::command]
fn set_cart_customer(
    state: State<'_, AppState>,
    customer_name: String,
) -> Result<CartState, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::set_cart_customer(&conn, &customer_name)
}

#[tauri::command]
fn clear_cart(state: State<'_, AppState>) -> Result<CartState, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::clear_cart(&conn)
}

#[tauri::command]
fn list_held_orders(state: State<'_, AppState>) -> Result<Vec<HeldOrder>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::list_held_orders(&conn)
}

#[tauri::command]
fn hold_current_sale(state: State<'_, AppState>) -> Result<CartState, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    let (_, cart) = pos_engine::hold_current_sale(&conn)?;
    Ok(cart)
}

#[tauri::command]
fn resume_held_order(state: State<'_, AppState>, held_id: String) -> Result<CartState, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::resume_held_order(&conn, &held_id)
}

#[tauri::command]
fn discard_held_order(
    state: State<'_, AppState>,
    held_id: String,
) -> Result<Vec<HeldOrder>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::discard_held_order(&conn, &held_id)
}

#[tauri::command]
fn process_checkout(
    state: State<'_, AppState>,
    req: CheckoutRequest,
) -> Result<CheckoutResult, String> {
    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::process_checkout(&mut conn, &req)
        .map_err(|e| sentry_telemetry::capture_command_error("process_checkout", e))
}

#[tauri::command]
fn list_receipts(state: State<'_, AppState>) -> Result<Vec<Receipt>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::list_receipts(&conn)
}

#[tauri::command]
fn reprint_receipt(
    state: State<'_, AppState>,
    receipt_id: String,
) -> Result<HardwareActionResult, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::reprint_receipt(&conn, &receipt_id)
}

#[tauri::command]
fn refund_receipt(
    state: State<'_, AppState>,
    receipt_id: String,
    manager_pin: Option<String>,
) -> Result<Receipt, String> {
    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::refund_receipt(&mut conn, &receipt_id, manager_pin.as_deref())
}

#[tauri::command]
fn get_z_report(state: State<'_, AppState>) -> Result<ZReportSummary, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::generate_z_report(&conn)
}

#[tauri::command]
fn print_receipt_payload(
    state: State<'_, AppState>,
    receipt: Receipt,
    draft_settings: Option<TerminalSettings>,
    kick_drawer: Option<bool>,
) -> Result<HardwareActionResult, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::print_receipt_payload(
        &conn,
        &receipt,
        draft_settings.as_ref(),
        kick_drawer.unwrap_or(false),
    )
}

#[tauri::command]
fn print_z_report(state: State<'_, AppState>) -> Result<HardwareActionResult, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::print_z_report(&conn)
}

#[tauri::command]
fn print_z_report_payload(
    state: State<'_, AppState>,
    report: ZReportSummary,
    draft_settings: Option<TerminalSettings>,
) -> Result<HardwareActionResult, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::print_z_report_payload(&conn, &report, draft_settings.as_ref())
}

#[tauri::command]
fn list_print_jobs(state: State<'_, AppState>) -> Result<Vec<PrintJob>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::list_print_jobs(&conn)
}

#[tauri::command]
fn retry_print_job(
    state: State<'_, AppState>,
    job_id: String,
) -> Result<HardwareActionResult, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::retry_print_job(&conn, &job_id)
}

#[tauri::command]
fn dismiss_print_job(state: State<'_, AppState>, job_id: String) -> Result<Vec<PrintJob>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::dismiss_print_job(&conn, &job_id)
}

#[tauri::command]
fn clear_completed_print_jobs(state: State<'_, AppState>) -> Result<Vec<PrintJob>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::clear_completed_print_jobs(&conn)
}

#[tauri::command]
fn run_printer_diagnostics(
    state: State<'_, AppState>,
    draft_settings: Option<TerminalSettings>,
) -> Result<HardwareActionResult, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::run_printer_diagnostics(&conn, draft_settings.as_ref())
}

#[tauri::command]
fn list_customers(state: State<'_, AppState>) -> Result<Vec<Customer>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::list_customers(&conn)
}

#[tauri::command]
fn add_customer(state: State<'_, AppState>, req: NewCustomerRequest) -> Result<Customer, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::add_customer(&conn, &req)
}

#[tauri::command]
fn list_stock_requests(state: State<'_, AppState>) -> Result<Vec<StockRequest>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::list_stock_requests(&conn)
}

#[tauri::command]
fn submit_stock_request(
    state: State<'_, AppState>,
    req: NewStockRequest,
) -> Result<StockRequest, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::submit_stock_request(&conn, &req)
}

#[tauri::command]
fn list_deliveries(state: State<'_, AppState>) -> Result<Vec<DeliveryOrder>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::list_deliveries(&conn)
}

#[tauri::command]
fn get_delivery_order(
    state: State<'_, AppState>,
    delivery_id: Option<String>,
) -> Result<DeliveryOrder, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::get_delivery_order(&conn, delivery_id.as_deref())
}

#[tauri::command]
fn accept_delivery_qc(
    state: State<'_, AppState>,
    order: DeliveryOrder,
) -> Result<DeliveryOrder, String> {
    let mut conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::accept_delivery_qc(&mut conn, &order)
}

#[tauri::command]
fn flag_delivery_discrepancy(
    state: State<'_, AppState>,
    order: DeliveryOrder,
) -> Result<DeliveryOrder, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::flag_delivery_discrepancy(&conn, &order)
}

#[tauri::command]
fn list_delivery_attachments(
    state: State<'_, AppState>,
    delivery_id: String,
) -> Result<Vec<DeliveryAttachment>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::list_delivery_attachments(&conn, &delivery_id)
}

#[tauri::command]
fn add_delivery_attachment(
    state: State<'_, AppState>,
    req: NewDeliveryAttachmentRequest,
) -> Result<DeliveryAttachment, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::add_delivery_attachment(&conn, &req)
}

#[tauri::command]
fn delete_delivery_attachment(
    state: State<'_, AppState>,
    attachment_id: String,
) -> Result<(), String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::delete_delivery_attachment(&conn, &attachment_id)
}

#[tauri::command]
fn start_mobile_upload_session(
    app: AppHandle,
    state: State<'_, AppState>,
    delivery_id: String,
) -> Result<MobileUploadSession, String> {
    state
        .mobile_upload
        .start_session(app, state.db_path.clone(), &delivery_id)
}

#[tauri::command]
fn stop_mobile_upload_session(state: State<'_, AppState>) -> Result<(), String> {
    state.mobile_upload.stop_session();
    Ok(())
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> Result<TerminalSettings, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::get_settings(&conn)
}

#[tauri::command]
fn update_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: TerminalSettings,
) -> Result<TerminalSettings, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    let updated = pos_engine::update_settings(&conn, &settings)?;
    if updated.scanner_mode == "serial" && !updated.scanner_port.trim().is_empty() {
        scanner::spawn_serial_scanner_listener(
            app,
            updated.scanner_port.clone(),
            updated.scanner_baud,
            state.scanner_running.clone(),
        );
    }
    Ok(updated)
}

#[tauri::command]
fn open_cash_drawer(state: State<'_, AppState>) -> Result<HardwareActionResult, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    let settings = pos_engine::get_settings(&conn)?;
    let kick = escpos::build_drawer_kick_bytes();
    Ok(escpos::dispatch_escpos_bytes(&kick, &settings))
}

#[tauri::command]
fn list_serial_ports() -> Vec<SerialPortInfoDto> {
    scanner::list_available_ports()
}

#[tauri::command]
fn emit_test_barcode(app: AppHandle, code: String) -> Result<HardwareActionResult, String> {
    let event = BarcodeScanEvent {
        code: code.clone(),
        source: "rust-scanner-test".to_string(),
        timestamp: Utc::now().to_rfc3339(),
    };
    app.emit("barcode-scanned", event)
        .map_err(|e| e.to_string())?;
    Ok(HardwareActionResult {
        ok: true,
        message: format!("Emitted hardware scan event for {}", code),
        fallback_to_browser: false,
        job_id: None,
    })
}

#[tauri::command]
fn list_preorders(state: State<'_, AppState>) -> Result<Vec<Preorder>, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::list_preorders(&conn)
        .map_err(|e| sentry_telemetry::capture_command_error("list_preorders", e))
}

#[tauri::command]
fn create_preorder(
    state: State<'_, AppState>,
    req: NewPreorderRequest,
) -> Result<Preorder, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::create_preorder(&conn, &req)
        .map_err(|e| sentry_telemetry::capture_command_error("create_preorder", e))
}

#[tauri::command]
fn update_preorder(
    state: State<'_, AppState>,
    req: UpdatePreorderRequest,
) -> Result<Preorder, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::update_preorder(&conn, &req)
        .map_err(|e| sentry_telemetry::capture_command_error("update_preorder", e))
}

#[tauri::command]
fn record_preorder_payment(
    state: State<'_, AppState>,
    req: RecordPreorderPaymentRequest,
) -> Result<Preorder, String> {
    let conn = state
        .db
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;
    pos_engine::record_preorder_payment(&conn, &req)
        .map_err(|e| sentry_telemetry::capture_command_error("record_preorder_payment", e))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let _sentry_guard = sentry_telemetry::init_rust_sentry();

    let default_api_url = option_env!("SCACE_API_URL").unwrap_or("https://api.scace.io");

    tauri::Builder::default()
        .manage(PosState::new(default_api_url))
        .setup(|app| {
            let app_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve Tauri app data directory");
            std::fs::create_dir_all(&app_dir).expect("failed to create app data directory");
            let db_path = app_dir.join("scace_pos.db");

            let conn = Connection::open(&db_path).expect("failed to open SQLite database");
            db::init_database(&conn).expect("failed to initialize POS database schema");

            let scanner_running = Arc::new(AtomicBool::new(true));
            if let Ok(settings) = pos_engine::get_settings(&conn) {
                if settings.scanner_mode == "serial" && !settings.scanner_port.trim().is_empty() {
                    scanner::spawn_serial_scanner_listener(
                        app.handle().clone(),
                        settings.scanner_port,
                        settings.scanner_baud,
                        scanner_running.clone(),
                    );
                }
            }

            app.manage(AppState {
                db: Mutex::new(conn),
                db_path,
                scanner_running,
                mobile_upload: Arc::new(MobileUploadManager::default()),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::pos_is_paired,
            commands::pos_get_auth_status,
            commands::pos_has_checkin_token,
            commands::pos_get_api_base_url,
            commands::pos_set_api_base_url,
            commands::pos_set_bound_location,
            commands::pos_unpair_device,
            commands::pos_user_sign_in_email,
            commands::pos_user_get_me,
            commands::pos_user_set_organization,
            commands::pos_user_sign_out,
            commands::pos_health_check,
            commands::pos_initialize_device,
            commands::pos_start_device_code_flow,
            commands::pos_poll_device_code_token,
            commands::pos_get_device_context,
            commands::pos_operator_check_in,
            commands::pos_operator_check_out,
            commands::pos_list_locations,
            commands::pos_get_location,
            commands::pos_list_items,
            commands::pos_get_item_addons,
            commands::pos_list_variant_templates,
            commands::pos_get_variant_template,
            commands::pos_resolve_variant,
            commands::pos_get_branch_balances,
            commands::pos_list_transfer_requests,
            commands::pos_create_transfer_request,
            commands::pos_submit_transfer_request,
            commands::pos_cancel_transfer_request,
            commands::pos_list_transfers,
            commands::pos_receive_transfer,
            commands::pos_list_deliveries,
            commands::pos_get_delivery,
            commands::pos_record_delivery_qc,
            commands::pos_accept_delivery,
            commands::pos_list_delivery_files,
            commands::pos_upload_delivery_file,
            commands::pos_delete_delivery_file,
            commands::pos_get_storage_object_content,
            commands::pos_start_delivery_mobile_upload,
            commands::pos_quote_cart,
            commands::pos_search_customers,
            commands::pos_create_customer,
            commands::pos_checkout,
            commands::pos_hold_order,
            commands::pos_update_held_order,
            commands::pos_list_held_orders,
            commands::pos_list_orders,
            commands::pos_get_order,
            commands::pos_create_planned_order,
            commands::pos_get_available_slots,
            commands::pos_get_order_tracking,
            commands::pos_reschedule_order_slot,
            commands::pos_schedule_order_production,
            commands::pos_get_preorder_workflow,
            commands::pos_complete_order_production,
            commands::pos_restock_resume_preorder,
            commands::pos_record_fulfillment_payment,
            commands::pos_confirm_pickup_handoff,
            commands::pos_get_fulfillment_settings,
            commands::pos_update_fulfillment_settings,
            commands::pos_initiate_fulfillment_mpesa_stk,
            commands::pos_create_order_invoice,
            commands::pos_record_invoice_payment,
            commands::pos_initiate_order_mpesa_stk,
            commands::pos_cancel_order,
            commands::pos_get_mpesa_transaction,
            commands::pos_query_mpesa_status,
            commands::pos_simulate_mpesa_callback,
            commands::pos_list_receipts,
            commands::pos_get_receipt,
            commands::pos_get_receipt_html,
            commands::pos_get_receipt_pdf,
            commands::pos_refund_receipt,
            commands::pos_get_shift_workspace,
            commands::pos_shift_clock_in,
            commands::pos_shift_toggle_break,
            commands::pos_shift_clock_out,
            commands::pos_get_sales_mpesa_report,
            get_shift_session,
            sign_in_terminal,
            lock_terminal,
            list_products,
            get_cart,
            add_to_cart,
            scan_barcode,
            update_cart_qty,
            set_cart_customer,
            clear_cart,
            list_held_orders,
            hold_current_sale,
            resume_held_order,
            discard_held_order,
            process_checkout,
            list_receipts,
            reprint_receipt,
            print_receipt_payload,
            refund_receipt,
            get_z_report,
            print_z_report,
            print_z_report_payload,
            list_print_jobs,
            retry_print_job,
            dismiss_print_job,
            clear_completed_print_jobs,
            run_printer_diagnostics,
            list_customers,
            add_customer,
            list_stock_requests,
            submit_stock_request,
            list_deliveries,
            get_delivery_order,
            accept_delivery_qc,
            flag_delivery_discrepancy,
            list_delivery_attachments,
            add_delivery_attachment,
            delete_delivery_attachment,
            start_mobile_upload_session,
            stop_mobile_upload_session,
            get_settings,
            update_settings,
            open_cash_drawer,
            list_serial_ports,
            emit_test_barcode,
            list_preorders,
            create_preorder,
            update_preorder,
            record_preorder_payment,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Scace POS Tauri application");
}
