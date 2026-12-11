use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::State;

use crate::pos_client::{PosState, ScaceApiErrorPayload};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InitPosDeviceInput {
    pub api_base_url: Option<String>,
    pub setup_token: Option<String>,
    pub setup_code: Option<String>,
    pub terminal_name: Option<String>,
    pub app_version: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SanitizedInitResult {
    pub device: Value,
    pub branch: Value,
    pub work_center: Option<Value>,
    pub require_user_check_in: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OperatorCheckInInput {
    pub pin: Option<String>,
    pub badge_code: Option<String>,
    pub employee_code: Option<String>,
    pub staff_id: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SanitizedCheckInResult {
    pub check_in_session: Value,
    pub expires_at: String,
    pub device: Value,
    pub branch: Value,
    pub operator: Value,
}

#[tauri::command]
pub async fn pos_is_paired(state: State<'_, PosState>) -> Result<bool, ScaceApiErrorPayload> {
    Ok(state.device_credential.read().await.is_some())
}

#[tauri::command]
pub async fn pos_has_checkin_token(
    state: State<'_, PosState>,
) -> Result<bool, ScaceApiErrorPayload> {
    Ok(state.checkin_token.read().await.is_some())
}

#[tauri::command]
pub async fn pos_get_api_base_url(
    state: State<'_, PosState>,
) -> Result<String, ScaceApiErrorPayload> {
    Ok(state.api_base_url.read().await.clone())
}

#[tauri::command]
pub async fn pos_set_api_base_url(
    state: State<'_, PosState>,
    api_base_url: String,
) -> Result<String, ScaceApiErrorPayload> {
    state.set_api_base_url(&api_base_url).await
}

#[tauri::command]
pub async fn pos_unpair_device(state: State<'_, PosState>) -> Result<(), ScaceApiErrorPayload> {
    state.clear_pairing().await
}

#[tauri::command]
pub async fn pos_health_check(state: State<'_, PosState>) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json::<Value, Value>(Method::GET, "/api/v1/health", None, false)
        .await
}

#[tauri::command]
pub async fn pos_initialize_device(
    state: State<'_, PosState>,
    input: InitPosDeviceInput,
) -> Result<SanitizedInitResult, ScaceApiErrorPayload> {
    let base_url = match input.api_base_url {
        Some(ref u) if !u.trim().is_empty() => u.trim().trim_end_matches('/').to_string(),
        _ => state.api_base_url.read().await.clone(),
    };
    *state.api_base_url.write().await = base_url.clone();

    let hw_id = machine_uid::get().unwrap_or_else(|_| "tauri-pos-host".to_string());
    let os_ver = format!("{} ({})", std::env::consts::OS, std::env::consts::ARCH);

    let payload = json!({
        "setupToken": input.setup_token,
        "setupCode": input.setup_code,
        "deviceIdentifier": format!("tauri:{hw_id}"),
        "name": input.terminal_name,
        "osVersion": os_ver,
        "appVersion": input.app_version,
    });

    let res: Value = state
        .request_json(
            Method::POST,
            "/api/v1/devices/initialize",
            Some(&payload),
            false,
        )
        .await?;

    let credential = res
        .get("credential")
        .and_then(|v| v.as_str())
        .ok_or_else(|| ScaceApiErrorPayload {
            status_code: 500,
            code: "MISSING_CREDENTIAL".into(),
            message: "Server did not return a device credential.".into(),
            request_id: None,
            issues: None,
        })?;

    let branch_id = res
        .pointer("/branch/id")
        .and_then(|v| v.as_str())
        .or_else(|| res.pointer("/device/locationId").and_then(|v| v.as_str()));

    // Store raw credential ONLY in OS keychain + Rust state
    state
        .persist_pairing(&base_url, credential, branch_id)
        .await?;

    Ok(SanitizedInitResult {
        device: res.get("device").cloned().unwrap_or(Value::Null),
        branch: res.get("branch").cloned().unwrap_or(Value::Null),
        work_center: res.get("workCenter").cloned(),
        require_user_check_in: res
            .get("requireUserCheckIn")
            .and_then(|v| v.as_bool())
            .unwrap_or(true),
    })
}

#[tauri::command]
pub async fn pos_get_device_context(
    state: State<'_, PosState>,
) -> Result<Value, ScaceApiErrorPayload> {
    let res: Value = state
        .request_json::<Value, Value>(Method::GET, "/api/v1/devices/current", None, true)
        .await?;
    if let Some(loc) = res
        .pointer("/branch/id")
        .and_then(|v| v.as_str())
        .or_else(|| res.pointer("/device/locationId").and_then(|v| v.as_str()))
    {
        *state.bound_location_id.write().await = Some(loc.to_string());
    }
    Ok(res)
}

#[tauri::command]
pub async fn pos_operator_check_in(
    state: State<'_, PosState>,
    input: OperatorCheckInInput,
) -> Result<SanitizedCheckInResult, ScaceApiErrorPayload> {
    let payload = json!({
        "pin": input.pin,
        "badgeCode": input.badge_code,
        "employeeCode": input.employee_code,
        "staffId": input.staff_id,
    });

    let res: Value = state
        .request_json(
            Method::POST,
            "/api/v1/devices/check-in",
            Some(&payload),
            true,
        )
        .await?;

    let token = res
        .get("checkInToken")
        .and_then(|v| v.as_str())
        .ok_or_else(|| ScaceApiErrorPayload {
            status_code: 500,
            code: "MISSING_CHECKIN_TOKEN".into(),
            message: "Server did not return a check-in token.".into(),
            request_id: None,
            issues: None,
        })?;

    // Hold scace_dchk_* strictly in Rust memory
    *state.checkin_token.write().await = Some(token.to_string());

    Ok(SanitizedCheckInResult {
        check_in_session: res.get("checkInSession").cloned().unwrap_or(Value::Null),
        expires_at: res
            .get("expiresAt")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string(),
        device: res.get("device").cloned().unwrap_or(Value::Null),
        branch: res.get("branch").cloned().unwrap_or(Value::Null),
        operator: res.get("operator").cloned().unwrap_or(Value::Null),
    })
}

#[tauri::command]
pub async fn pos_operator_check_out(
    state: State<'_, PosState>,
    reason: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let payload = json!({ "reason": reason.unwrap_or_else(|| "USER_CHECKOUT".into()) });
    let res: Value = state
        .request_json(
            Method::POST,
            "/api/v1/devices/check-out",
            Some(&payload),
            true,
        )
        .await?;
    *state.checkin_token.write().await = None;
    Ok(res)
}

#[tauri::command]
pub async fn pos_get_location(
    state: State<'_, PosState>,
    location_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/locations/{}", urlencoding::encode(&location_id));
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_list_items(
    state: State<'_, PosState>,
    search: Option<String>,
    cursor: Option<String>,
    limit: Option<u32>,
    include_templates: Option<bool>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut qs = format!(
        "/api/v1/items?status=ACTIVE&includeTemplates={}&limit={}",
        include_templates.unwrap_or(false),
        limit.unwrap_or(50)
    );
    if let Some(s) = search.filter(|s| !s.trim().is_empty()) {
        qs.push_str(&format!("&search={}", urlencoding::encode(s.trim())));
    }
    if let Some(c) = cursor.filter(|c| !c.trim().is_empty()) {
        qs.push_str(&format!("&cursor={}", urlencoding::encode(c.trim())));
    }
    state
        .request_json::<Value, Value>(Method::GET, &qs, None, true)
        .await
}

#[tauri::command]
pub async fn pos_get_item_addons(
    state: State<'_, PosState>,
    item_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/addons/items/{}", urlencoding::encode(&item_id));
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_list_variant_templates(
    state: State<'_, PosState>,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json::<Value, Value>(
            Method::GET,
            "/api/v1/variants/templates?limit=100",
            None,
            true,
        )
        .await
}

#[tauri::command]
pub async fn pos_get_variant_template(
    state: State<'_, PosState>,
    template_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let encoded = urlencoding::encode(&template_id);
    let path = format!("/api/v1/variants/templates/{encoded}");
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_resolve_variant(
    state: State<'_, PosState>,
    template_id: String,
    attributes: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/variants/templates/{}/resolve",
        urlencoding::encode(&template_id)
    );
    let body = json!({ "attributes": attributes });
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_get_branch_balances(
    state: State<'_, PosState>,
    location_id: String,
    item_id: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = format!(
        "/api/v1/inventory/balances?locationId={}&limit=100",
        urlencoding::encode(&location_id)
    );
    if let Some(id) = item_id.filter(|i| !i.trim().is_empty()) {
        path.push_str(&format!("&itemId={}", urlencoding::encode(id.trim())));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_quote_cart(
    state: State<'_, PosState>,
    quote_request: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json(
            Method::POST,
            "/api/v1/pricing/quote",
            Some(&quote_request),
            true,
        )
        .await
}

#[tauri::command]
pub async fn pos_search_customers(
    state: State<'_, PosState>,
    search: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = "/api/v1/customers?status=ACTIVE&limit=50".to_string();
    if let Some(s) = search.filter(|s| !s.trim().is_empty()) {
        path.push_str(&format!("&search={}", urlencoding::encode(s.trim())));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_create_customer(
    state: State<'_, PosState>,
    customer_input: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = "/api/v1/customers";
    state
        .request_json(Method::POST, path, Some(&customer_input), true)
        .await
}

#[tauri::command]
pub async fn pos_checkout(
    state: State<'_, PosState>,
    checkout_input: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json(
            Method::POST,
            "/api/v1/orders/pos/checkout",
            Some(&checkout_input),
            true,
        )
        .await
}

#[tauri::command]
pub async fn pos_list_orders(
    state: State<'_, PosState>,
    search: Option<String>,
    location_id: Option<String>,
    limit: Option<u32>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = format!("/api/v1/orders?channel=POS&limit={}", limit.unwrap_or(50));
    if let Some(s) = search.filter(|s| !s.trim().is_empty()) {
        path.push_str(&format!("&search={}", urlencoding::encode(s.trim())));
    }
    if let Some(loc) = location_id.filter(|l| !l.trim().is_empty()) {
        path.push_str(&format!("&locationId={}", urlencoding::encode(loc.trim())));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_get_order(
    state: State<'_, PosState>,
    order_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/orders/{}", urlencoding::encode(&order_id));
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_initiate_order_mpesa_stk(
    state: State<'_, PosState>,
    order_id: String,
    body: Option<Value>,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/orders/{}/payments/mpesa/stk-push",
        urlencoding::encode(&order_id)
    );
    let payload = body.unwrap_or_else(|| json!({}));
    state
        .request_json(Method::POST, &path, Some(&payload), true)
        .await
}

#[tauri::command]
pub async fn pos_cancel_order(
    state: State<'_, PosState>,
    order_id: String,
    reason: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/orders/{}/cancel", urlencoding::encode(&order_id));
    let body = json!({ "reason": reason.unwrap_or_else(|| "POS_OPERATOR_CANCELLED".into()) });
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_get_mpesa_transaction(
    state: State<'_, PosState>,
    transaction_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/payments/mpesa/transactions/{}",
        urlencoding::encode(&transaction_id)
    );
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_query_mpesa_status(
    state: State<'_, PosState>,
    transaction_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/payments/mpesa/transactions/{}/query-status",
        urlencoding::encode(&transaction_id)
    );
    let body = json!({});
    state
        .request_json::<Value, Value>(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_simulate_mpesa_callback(
    state: State<'_, PosState>,
    transaction_id: String,
    outcome: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let body = json!({
        "transactionId": transaction_id,
        "outcome": outcome,
    });
    state
        .request_json(
            Method::POST,
            "/api/v1/payments/mpesa/simulator/stk-callback",
            Some(&body),
            true,
        )
        .await
}

#[tauri::command]
pub async fn pos_list_receipts(
    state: State<'_, PosState>,
    search: Option<String>,
    limit: Option<u32>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = format!("/api/v1/receipts?limit={}", limit.unwrap_or(50));
    if let Some(s) = search.filter(|s| !s.trim().is_empty()) {
        path.push_str(&format!("&search={}", urlencoding::encode(s.trim())));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_get_receipt(
    state: State<'_, PosState>,
    receipt_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/receipts/{}", urlencoding::encode(&receipt_id));
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_get_receipt_html(
    state: State<'_, PosState>,
    receipt_id: String,
) -> Result<String, ScaceApiErrorPayload> {
    let encoded = urlencoding::encode(&receipt_id);
    let path = format!("/api/v1/receipts/{encoded}/html");
    state.request_text(&path).await
}

#[tauri::command]
pub async fn pos_get_receipt_pdf(
    state: State<'_, PosState>,
    receipt_id: String,
) -> Result<Vec<u8>, ScaceApiErrorPayload> {
    let encoded = urlencoding::encode(&receipt_id);
    let path = format!("/api/v1/receipts/{encoded}/pdf");
    state.request_bytes(&path).await
}

#[tauri::command]
pub async fn pos_get_shift_workspace(
    state: State<'_, PosState>,
    device_id: Option<String>,
    location_id: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = "/api/v1/work-shifts/my-workspace".to_string();
    let mut params = Vec::new();
    if let Some(d) = device_id.filter(|v| !v.trim().is_empty()) {
        params.push(format!("deviceId={}", urlencoding::encode(d.trim())));
    }
    if let Some(l) = location_id.filter(|v| !v.trim().is_empty()) {
        params.push(format!("locationId={}", urlencoding::encode(l.trim())));
    }
    if !params.is_empty() {
        path.push('?');
        path.push_str(&params.join("&"));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_shift_clock_in(
    state: State<'_, PosState>,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json(
            Method::POST,
            "/api/v1/work-shifts/attendance/clock-in",
            Some(&body),
            true,
        )
        .await
}

#[tauri::command]
pub async fn pos_shift_toggle_break(
    state: State<'_, PosState>,
    attendance_id: String,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/work-shifts/attendance/{}/break",
        urlencoding::encode(&attendance_id)
    );
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_shift_clock_out(
    state: State<'_, PosState>,
    attendance_id: String,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/work-shifts/attendance/{}/clock-out",
        urlencoding::encode(&attendance_id)
    );
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_get_sales_mpesa_report(
    state: State<'_, PosState>,
    location_id: Option<String>,
    from: Option<String>,
    to: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = "/api/v1/reports/sales-mpesa?channel=POS".to_string();
    if let Some(loc) = location_id.filter(|l| !l.trim().is_empty()) {
        path.push_str(&format!("&locationId={}", urlencoding::encode(loc.trim())));
    }
    if let Some(f) = from.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&from={}", urlencoding::encode(f.trim())));
    }
    if let Some(t) = to.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&to={}", urlencoding::encode(t.trim())));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}
