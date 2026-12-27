use base64::Engine;
use reqwest::Method;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, State};

use crate::models::MobileUploadSession;
use crate::pos_client::{
    MachineAuthStatusDto, OAuthDevicePairingParams, PosState, ScaceApiErrorPayload,
    DESKTOP_OAUTH_CLIENT_ID,
};
use crate::AppState;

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
pub struct StartDeviceCodeFlowInput {
    pub api_base_url: Option<String>,
    pub organization_slug: Option<String>,
    pub organization_id: Option<String>,
    pub terminal_name: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceCodeStartDto {
    pub device_code: String,
    pub user_code: String,
    pub verification_uri: String,
    pub verification_uri_complete: String,
    pub expires_in: i64,
    pub interval: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceCodePollDto {
    pub status: String,
    pub message: Option<String>,
    pub context: Option<Value>,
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

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserSignInEmailInput {
    pub api_base_url: Option<String>,
    pub email: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SanitizedUserProfileResult {
    pub user: Value,
    pub active_organization_id: Option<String>,
    pub organizations: Value,
}

async fn resolve_and_sync_user_profile(
    state: &PosState,
    me: Value,
) -> Result<SanitizedUserProfileResult, ScaceApiErrorPayload> {
    let orgs = me
        .get("organizations")
        .cloned()
        .unwrap_or_else(|| Value::Array(Vec::new()));
    let org_ids: Vec<String> = orgs
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|o| o.get("id").and_then(|v| v.as_str()).map(String::from))
                .collect()
        })
        .unwrap_or_default();

    let current_bound_org = state.bound_organization_id.read().await.clone();
    let valid_bound_org = current_bound_org.filter(|id| org_ids.contains(id));
    let me_active_org = me
        .get("activeOrganizationId")
        .and_then(|v| v.as_str())
        .map(String::from)
        .filter(|id| org_ids.contains(id));
    let resolved_org = valid_bound_org
        .or(me_active_org)
        .or_else(|| org_ids.into_iter().next());

    if let Some(ref org_id) = resolved_org {
        let _ = state.set_bound_context(None, Some(org_id)).await;
    }

    Ok(SanitizedUserProfileResult {
        user: me.get("user").cloned().unwrap_or(Value::Null),
        active_organization_id: resolved_org,
        organizations: orgs,
    })
}

#[tauri::command]
pub async fn pos_is_paired(state: State<'_, PosState>) -> Result<bool, ScaceApiErrorPayload> {
    Ok(state.is_paired().await)
}

#[tauri::command]
pub async fn pos_get_auth_status(
    state: State<'_, PosState>,
) -> Result<MachineAuthStatusDto, ScaceApiErrorPayload> {
    Ok(state.auth_status().await)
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
pub async fn pos_set_bound_location(
    state: State<'_, PosState>,
    location_id: Option<String>,
) -> Result<(), ScaceApiErrorPayload> {
    state
        .set_bound_context(Some(location_id.as_deref().unwrap_or("")), None)
        .await
}

#[tauri::command]
pub async fn pos_unpair_device(state: State<'_, PosState>) -> Result<(), ScaceApiErrorPayload> {
    state.clear_pairing().await
}

#[tauri::command]
pub async fn pos_user_sign_in_email(
    state: State<'_, PosState>,
    input: UserSignInEmailInput,
) -> Result<SanitizedUserProfileResult, ScaceApiErrorPayload> {
    let base_url = match input.api_base_url {
        Some(ref u) if !u.trim().is_empty() => state.set_api_base_url(u).await?,
        _ => state.api_base_url.read().await.clone(),
    };

    let url = format!("{base_url}/api/auth/sign-in/email");
    let res = state
        .http
        .post(&url)
        .json(&json!({
            "email": input.email.trim(),
            "password": input.password,
        }))
        .send()
        .await
        .map_err(|e| ScaceApiErrorPayload {
            status_code: 0,
            code: "NETWORK_ERROR".into(),
            message: format!("Sign-in request failed: {e}"),
            request_id: None,
            issues: None,
        })?;

    if !res.status().is_success() {
        return Err(state.handle_error_response(res).await);
    }

    let header_token = res
        .headers()
        .get("set-auth-token")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let auth_json: Value = res.json().await.map_err(|e| ScaceApiErrorPayload {
        status_code: 500,
        code: "PARSE_ERROR".into(),
        message: format!("Invalid authentication response: {e}"),
        request_id: None,
        issues: None,
    })?;

    let token = auth_json
        .get("token")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or(header_token)
        .ok_or_else(|| ScaceApiErrorPayload {
            status_code: 500,
            code: "MISSING_SESSION_TOKEN".into(),
            message: "Authentication succeeded without a session bearer token.".into(),
            request_id: None,
            issues: None,
        })?;

    state.persist_user_session(&base_url, &token, None).await?;

    let me: Value = state
        .request_json::<Value, Value>(Method::GET, "/api/v1/me", None, true)
        .await?;

    resolve_and_sync_user_profile(&state, me).await
}

#[tauri::command]
pub async fn pos_user_get_me(
    state: State<'_, PosState>,
) -> Result<SanitizedUserProfileResult, ScaceApiErrorPayload> {
    let me: Value = state
        .request_json::<Value, Value>(Method::GET, "/api/v1/me", None, true)
        .await?;
    resolve_and_sync_user_profile(&state, me).await
}

#[tauri::command]
pub async fn pos_user_set_organization(
    state: State<'_, PosState>,
    organization_id: String,
) -> Result<(), ScaceApiErrorPayload> {
    let org_id = organization_id.trim();
    if org_id.is_empty() {
        return Err(ScaceApiErrorPayload {
            status_code: 400,
            code: "INVALID_ORGANIZATION_ID".into(),
            message: "Organization ID cannot be empty.".into(),
            request_id: None,
            issues: None,
        });
    }
    let payload = json!({ "organizationId": org_id });
    let _: Value = state
        .request_json(
            Method::POST,
            "/api/auth/organization/set-active",
            Some(&payload),
            true,
        )
        .await?;
    state.set_bound_context(Some(""), Some(org_id)).await
}

#[tauri::command]
pub async fn pos_user_sign_out(state: State<'_, PosState>) -> Result<(), ScaceApiErrorPayload> {
    if state.has_user_session().await {
        let payload = json!({});
        let _ = state
            .request_json::<Value, Value>(Method::POST, "/api/auth/sign-out", Some(&payload), true)
            .await;
    }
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

    let mut payload = serde_json::Map::new();
    payload.insert(
        "deviceIdentifier".to_string(),
        json!(format!("tauri:{hw_id}")),
    );
    payload.insert("osVersion".to_string(), json!(os_ver));

    if let Some(token) = input.setup_token {
        let trimmed = token.trim();
        if !trimmed.is_empty() {
            payload.insert("setupToken".to_string(), json!(trimmed));
        }
    }
    if let Some(code) = input.setup_code {
        let trimmed = code.trim();
        if !trimmed.is_empty() {
            if trimmed.starts_with("scace_dsetup_") && !payload.contains_key("setupToken") {
                payload.insert("setupToken".to_string(), json!(trimmed));
            } else {
                payload.insert("setupCode".to_string(), json!(trimmed.to_ascii_uppercase()));
            }
        }
    }
    if let Some(name) = input.terminal_name {
        let trimmed = name.trim();
        if !trimmed.is_empty() {
            payload.insert("name".to_string(), json!(trimmed));
        }
    }
    if let Some(app_ver) = input.app_version {
        let trimmed = app_ver.trim();
        if !trimmed.is_empty() {
            payload.insert("appVersion".to_string(), json!(trimmed));
        }
    }

    let payload_val = Value::Object(payload);
    let res: Value = state
        .request_json(
            Method::POST,
            "/api/v1/devices/initialize",
            Some(&payload_val),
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
    let org_id = res
        .pointer("/device/organizationId")
        .and_then(|v| v.as_str())
        .or_else(|| res.pointer("/organization/id").and_then(|v| v.as_str()));

    state
        .persist_pairing(&base_url, credential, branch_id, org_id)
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
pub async fn pos_start_device_code_flow(
    state: State<'_, PosState>,
    input: StartDeviceCodeFlowInput,
) -> Result<DeviceCodeStartDto, ScaceApiErrorPayload> {
    let base_url = match input.api_base_url {
        Some(ref u) if !u.trim().is_empty() => {
            state.set_api_base_url(u).await?;
            u.trim().trim_end_matches('/').to_string()
        }
        _ => state.api_base_url.read().await.clone(),
    };
    *state.api_base_url.write().await = base_url;

    let hw_id = machine_uid::get().unwrap_or_else(|_| "tauri-pos-host".to_string());
    let payload = json!({
        "client_id": DESKTOP_OAUTH_CLIENT_ID,
        "organization_slug": input.organization_slug.filter(|s| !s.trim().is_empty()),
        "organization_id": input.organization_id.filter(|s| !s.trim().is_empty()),
        "device_identifier": format!("tauri:{hw_id}"),
        "device_name": input.terminal_name.filter(|s| !s.trim().is_empty()),
    });

    let res: Value = state
        .request_json(
            Method::POST,
            "/api/v1/oauth/device/code",
            Some(&payload),
            false,
        )
        .await?;

    Ok(DeviceCodeStartDto {
        device_code: res
            .get("device_code")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string(),
        user_code: res
            .get("user_code")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string(),
        verification_uri: res
            .get("verification_uri")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string(),
        verification_uri_complete: res
            .get("verification_uri_complete")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string(),
        expires_in: res
            .get("expires_in")
            .and_then(|v| v.as_i64())
            .unwrap_or(600),
        interval: res.get("interval").and_then(|v| v.as_i64()).unwrap_or(5),
    })
}

#[tauri::command]
pub async fn pos_poll_device_code_token(
    state: State<'_, PosState>,
    device_code: String,
) -> Result<DeviceCodePollDto, ScaceApiErrorPayload> {
    let payload = json!({
        "grant_type": "urn:ietf:params:oauth:grant-type:device_code",
        "client_id": DESKTOP_OAUTH_CLIENT_ID,
        "device_code": device_code,
    });

    let base_url = state.api_base_url.read().await.clone();
    let res = state
        .http
        .post(format!("{base_url}/api/v1/oauth/token"))
        .json(&payload)
        .send()
        .await
        .map_err(|e| ScaceApiErrorPayload {
            status_code: 0,
            code: "NETWORK_ERROR".into(),
            message: format!("Device code poll request failed: {e}"),
            request_id: None,
            issues: None,
        })?;

    if !res.status().is_success() {
        let err_json: Value = res.json().await.unwrap_or(Value::Null);
        let code = err_json
            .get("error")
            .or_else(|| err_json.get("code"))
            .and_then(|v| v.as_str())
            .unwrap_or("oauth_error");
        let desc = err_json
            .get("error_description")
            .or_else(|| err_json.get("message"))
            .and_then(|v| v.as_str())
            .unwrap_or("Authorization failed.")
            .to_string();
        return match code {
            "authorization_pending" => Ok(DeviceCodePollDto {
                status: "PENDING".to_string(),
                message: Some(desc),
                context: None,
            }),
            "slow_down" => Ok(DeviceCodePollDto {
                status: "SLOW_DOWN".to_string(),
                message: Some(desc),
                context: None,
            }),
            "access_denied" => Ok(DeviceCodePollDto {
                status: "DENIED".to_string(),
                message: Some(desc),
                context: None,
            }),
            "expired_token" => Ok(DeviceCodePollDto {
                status: "EXPIRED".to_string(),
                message: Some(desc),
                context: None,
            }),
            _ => Err(ScaceApiErrorPayload {
                status_code: 400,
                code: code.to_uppercase(),
                message: desc,
                request_id: None,
                issues: None,
            }),
        };
    }

    let token_json: Value = res.json().await.map_err(|e| ScaceApiErrorPayload {
        status_code: 500,
        code: "PARSE_ERROR".into(),
        message: format!("Invalid device token response: {e}"),
        request_id: None,
        issues: None,
    })?;

    let access_token = token_json
        .get("access_token")
        .and_then(|v| v.as_str())
        .ok_or_else(|| ScaceApiErrorPayload {
            status_code: 500,
            code: "MISSING_ACCESS_TOKEN".into(),
            message: "Token response did not include access_token.".into(),
            request_id: None,
            issues: None,
        })?;
    let refresh_token = token_json.get("refresh_token").and_then(|v| v.as_str());
    let expires_in = token_json.get("expires_in").and_then(|v| v.as_i64());

    state
        .persist_oauth_device_pairing(OAuthDevicePairingParams {
            base_url: &base_url,
            client_id: DESKTOP_OAUTH_CLIENT_ID,
            access_token,
            refresh_token,
            expires_in_secs: expires_in,
            location_id: None,
            organization_id: None,
        })
        .await?;

    let ctx: Value = state
        .request_json::<Value, Value>(Method::GET, "/api/v1/devices/current", None, true)
        .await?;

    let branch_id = ctx
        .pointer("/branch/id")
        .and_then(|v| v.as_str())
        .or_else(|| ctx.pointer("/device/locationId").and_then(|v| v.as_str()));
    let org_id = ctx
        .pointer("/device/organizationId")
        .and_then(|v| v.as_str())
        .or_else(|| ctx.pointer("/organization/id").and_then(|v| v.as_str()));

    if branch_id.is_some() || org_id.is_some() {
        state.set_bound_context(branch_id, org_id).await?;
    }

    Ok(DeviceCodePollDto {
        status: "APPROVED".to_string(),
        message: None,
        context: Some(ctx),
    })
}

#[tauri::command]
pub async fn pos_get_device_context(
    state: State<'_, PosState>,
) -> Result<Value, ScaceApiErrorPayload> {
    let res: Value = state
        .request_json::<Value, Value>(Method::GET, "/api/v1/devices/current", None, true)
        .await?;
    let branch_id = res
        .pointer("/branch/id")
        .and_then(|v| v.as_str())
        .or_else(|| res.pointer("/device/locationId").and_then(|v| v.as_str()));
    let org_id = res
        .pointer("/device/organizationId")
        .and_then(|v| v.as_str())
        .or_else(|| res.pointer("/organization/id").and_then(|v| v.as_str()));
    if branch_id.is_some() || org_id.is_some() {
        let _ = state.set_bound_context(branch_id, org_id).await;
    }
    Ok(res)
}

#[tauri::command]
pub async fn pos_operator_check_in(
    state: State<'_, PosState>,
    input: OperatorCheckInInput,
) -> Result<SanitizedCheckInResult, ScaceApiErrorPayload> {
    let mut payload = serde_json::Map::new();
    if let Some(pin) = input.pin {
        let trimmed = pin.trim();
        if !trimmed.is_empty() {
            payload.insert("pin".to_string(), json!(trimmed));
        }
    }
    if let Some(badge) = input.badge_code {
        let trimmed = badge.trim();
        if !trimmed.is_empty() {
            payload.insert("badgeCode".to_string(), json!(trimmed));
        }
    }
    if let Some(emp) = input.employee_code {
        let trimmed = emp.trim();
        if !trimmed.is_empty() {
            payload.insert("employeeCode".to_string(), json!(trimmed));
        }
    }
    if let Some(staff) = input.staff_id {
        let trimmed = staff.trim();
        if !trimmed.is_empty() {
            payload.insert("staffId".to_string(), json!(trimmed));
        }
    }

    let payload_val = Value::Object(payload);
    let res: Value = state
        .request_json(
            Method::POST,
            "/api/v1/devices/check-in",
            Some(&payload_val),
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
pub async fn pos_list_locations(state: State<'_, PosState>) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json::<Value, Value>(
            Method::GET,
            "/api/v1/locations?status=ACTIVE&limit=100",
            None,
            true,
        )
        .await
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
    location_id: Option<String>,
    item_id: Option<String>,
    search: Option<String>,
    cursor: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = "/api/v1/inventory/balances?limit=100".to_string();
    if let Some(loc) = location_id.filter(|l| !l.trim().is_empty()) {
        path.push_str(&format!("&locationId={}", urlencoding::encode(loc.trim())));
    }
    if let Some(id) = item_id.filter(|i| !i.trim().is_empty()) {
        path.push_str(&format!("&itemId={}", urlencoding::encode(id.trim())));
    }
    if let Some(s) = search.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&search={}", urlencoding::encode(s.trim())));
    }
    if let Some(c) = cursor.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&cursor={}", urlencoding::encode(c.trim())));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_list_transfer_requests(
    state: State<'_, PosState>,
    status: Option<String>,
    to_location_id: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = "/api/v1/inventory/transfer-requests?limit=50".to_string();
    if let Some(st) = status.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&status={}", urlencoding::encode(st.trim())));
    }
    if let Some(loc) = to_location_id.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!(
            "&toLocationId={}",
            urlencoding::encode(loc.trim())
        ));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_create_transfer_request(
    state: State<'_, PosState>,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json(
            Method::POST,
            "/api/v1/inventory/transfer-requests",
            Some(&body),
            true,
        )
        .await
}

#[tauri::command]
pub async fn pos_submit_transfer_request(
    state: State<'_, PosState>,
    request_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/inventory/transfer-requests/{}/submit",
        urlencoding::encode(&request_id)
    );
    let body = json!({});
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_cancel_transfer_request(
    state: State<'_, PosState>,
    request_id: String,
    reason: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/inventory/transfer-requests/{}/cancel",
        urlencoding::encode(&request_id)
    );
    let body = json!({ "reason": reason.unwrap_or_else(|| "POS_OPERATOR_CANCELLED".into()) });
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_list_transfers(
    state: State<'_, PosState>,
    status: Option<String>,
    to_location_id: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = "/api/v1/inventory/transfers?limit=50".to_string();
    if let Some(st) = status.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&status={}", urlencoding::encode(st.trim())));
    }
    if let Some(loc) = to_location_id.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!(
            "&toLocationId={}",
            urlencoding::encode(loc.trim())
        ));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_receive_transfer(
    state: State<'_, PosState>,
    transfer_id: String,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/inventory/transfers/{}/receive",
        urlencoding::encode(&transfer_id)
    );
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_list_deliveries(
    state: State<'_, PosState>,
    status: Option<String>,
    location_id: Option<String>,
    search: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = "/api/v1/deliveries?limit=50".to_string();
    if let Some(st) = status.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&status={}", urlencoding::encode(st.trim())));
    }
    if let Some(loc) = location_id.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&locationId={}", urlencoding::encode(loc.trim())));
    }
    if let Some(s) = search.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&search={}", urlencoding::encode(s.trim())));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_get_delivery(
    state: State<'_, PosState>,
    delivery_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/deliveries/{}", urlencoding::encode(&delivery_id));
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_record_delivery_qc(
    state: State<'_, PosState>,
    delivery_id: String,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/deliveries/{}/qc",
        urlencoding::encode(&delivery_id)
    );
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_accept_delivery(
    state: State<'_, PosState>,
    delivery_id: String,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/deliveries/{}/accept",
        urlencoding::encode(&delivery_id)
    );
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_list_delivery_files(
    state: State<'_, PosState>,
    delivery_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/deliveries/{}/files",
        urlencoding::encode(&delivery_id)
    );
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_upload_delivery_file(
    state: State<'_, PosState>,
    delivery_id: String,
    file_name: String,
    mime_type: String,
    base64_data: String,
    notes: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let raw_b64 = base64_data
        .split(',')
        .next_back()
        .unwrap_or(&base64_data)
        .trim();
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(raw_b64)
        .map_err(|e| ScaceApiErrorPayload {
            status_code: 400,
            code: "INVALID_FILE_ENCODING".into(),
            message: format!("Unable to decode attachment bytes: {e}"),
            request_id: None,
            issues: None,
        })?;
    let path = format!(
        "/api/v1/deliveries/{}/files",
        urlencoding::encode(&delivery_id)
    );
    let mut fields = Vec::new();
    if let Some(n) = notes.filter(|v| !v.trim().is_empty()) {
        fields.push(("caption".to_string(), n));
    }
    state
        .request_multipart(&path, bytes, file_name, mime_type, fields)
        .await
}

#[tauri::command]
pub async fn pos_delete_delivery_file(
    state: State<'_, PosState>,
    delivery_id: String,
    attachment_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/deliveries/{}/files/{}",
        urlencoding::encode(&delivery_id),
        urlencoding::encode(&attachment_id)
    );
    state
        .request_json::<Value, Value>(Method::DELETE, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_get_storage_object_content(
    state: State<'_, PosState>,
    object_id: String,
) -> Result<Vec<u8>, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/storage/objects/{}/content",
        urlencoding::encode(&object_id)
    );
    state.request_bytes(&path).await
}

#[tauri::command]
pub fn pos_start_delivery_mobile_upload(
    app: AppHandle,
    app_state: State<'_, AppState>,
    delivery_id: String,
    po_number: String,
    supplier_name: String,
) -> Result<MobileUploadSession, String> {
    app_state
        .mobile_upload
        .start_live_session(app, &delivery_id, &po_number, &supplier_name)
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
    cursor: Option<String>,
    limit: Option<u32>,
) -> Result<Value, ScaceApiErrorPayload> {
    let take = limit.unwrap_or(100).clamp(1, 100);
    let mut path = format!("/api/v1/customers?status=ACTIVE&limit={take}");
    if let Some(s) = search.filter(|s| !s.trim().is_empty()) {
        path.push_str(&format!("&search={}", urlencoding::encode(s.trim())));
    }
    if let Some(c) = cursor.filter(|c| !c.trim().is_empty()) {
        path.push_str(&format!("&cursor={}", urlencoding::encode(c.trim())));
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
pub async fn pos_hold_order(
    state: State<'_, PosState>,
    hold_input: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json(
            Method::POST,
            "/api/v1/orders/pos/hold",
            Some(&hold_input),
            true,
        )
        .await
}

#[tauri::command]
pub async fn pos_update_held_order(
    state: State<'_, PosState>,
    order_id: String,
    hold_input: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/orders/pos/hold/{}", urlencoding::encode(&order_id));
    state
        .request_json(Method::PATCH, &path, Some(&hold_input), true)
        .await
}

#[tauri::command]
pub async fn pos_list_held_orders(
    state: State<'_, PosState>,
    location_id: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = "/api/v1/orders?channel=POS&status=DRAFT&limit=50".to_string();
    if let Some(loc) = location_id.filter(|l| !l.trim().is_empty()) {
        path.push_str(&format!("&locationId={}", urlencoding::encode(loc.trim())));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_list_orders(
    state: State<'_, PosState>,
    search: Option<String>,
    location_id: Option<String>,
    order_type: Option<String>,
    status: Option<String>,
    channel: Option<String>,
    limit: Option<u32>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = format!("/api/v1/orders?limit={}", limit.unwrap_or(50));
    if let Some(ch) = channel.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&channel={}", urlencoding::encode(ch.trim())));
    } else if order_type.as_deref().unwrap_or("").is_empty() {
        path.push_str("&channel=POS");
    }
    if let Some(ot) = order_type.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&orderType={}", urlencoding::encode(ot.trim())));
    }
    if let Some(st) = status.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&status={}", urlencoding::encode(st.trim())));
    }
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
pub async fn pos_create_planned_order(
    state: State<'_, PosState>,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json(
            Method::POST,
            "/api/v1/order-planning/orders",
            Some(&body),
            true,
        )
        .await
}

#[tauri::command]
pub async fn pos_get_available_slots(
    state: State<'_, PosState>,
    location_id: String,
    order_type: Option<String>,
    from_date: Option<String>,
    to_date: Option<String>,
) -> Result<Value, ScaceApiErrorPayload> {
    let mut path = format!(
        "/api/v1/order-planning/slots?locationId={}",
        urlencoding::encode(&location_id)
    );
    if let Some(ot) = order_type.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&orderType={}", urlencoding::encode(ot.trim())));
    }
    if let Some(fd) = from_date.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&from={}", urlencoding::encode(fd.trim())));
    }
    if let Some(td) = to_date.filter(|v| !v.trim().is_empty()) {
        path.push_str(&format!("&to={}", urlencoding::encode(td.trim())));
    }
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_get_order_tracking(
    state: State<'_, PosState>,
    order_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/order-planning/orders/{}/tracking",
        urlencoding::encode(&order_id)
    );
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_reschedule_order_slot(
    state: State<'_, PosState>,
    order_id: String,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/order-planning/orders/{}/reschedule",
        urlencoding::encode(&order_id)
    );
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_schedule_order_production(
    state: State<'_, PosState>,
    order_id: String,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/order-planning/orders/{}/schedule-production",
        urlencoding::encode(&order_id)
    );
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_get_preorder_workflow(
    state: State<'_, PosState>,
    order_id: String,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/order-planning/orders/{}/preorder-workflow",
        urlencoding::encode(&order_id)
    );
    state
        .request_json::<Value, Value>(Method::GET, &path, None, true)
        .await
}

#[tauri::command]
pub async fn pos_complete_order_production(
    state: State<'_, PosState>,
    order_id: String,
    body: Option<Value>,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/order-planning/orders/{}/complete-production",
        urlencoding::encode(&order_id)
    );
    let payload = body.unwrap_or_else(|| json!({}));
    state
        .request_json(Method::POST, &path, Some(&payload), true)
        .await
}

#[tauri::command]
pub async fn pos_restock_resume_preorder(
    state: State<'_, PosState>,
    order_id: String,
    body: Option<Value>,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/order-planning/orders/{}/restock-resume",
        urlencoding::encode(&order_id)
    );
    let payload = body.unwrap_or_else(|| json!({}));
    state
        .request_json(Method::POST, &path, Some(&payload), true)
        .await
}

#[tauri::command]
pub async fn pos_record_fulfillment_payment(
    state: State<'_, PosState>,
    fulfillment_id: String,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/fulfillments/{}/payments",
        urlencoding::encode(&fulfillment_id)
    );
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_confirm_pickup_handoff(
    state: State<'_, PosState>,
    fulfillment_id: String,
    body: Option<Value>,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/fulfillments/{}/pickup/handoff",
        urlencoding::encode(&fulfillment_id)
    );
    let payload = body.unwrap_or_else(|| json!({}));
    state
        .request_json(Method::POST, &path, Some(&payload), true)
        .await
}

#[tauri::command]
pub async fn pos_get_fulfillment_settings(
    state: State<'_, PosState>,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json::<Value, Value>(Method::GET, "/api/v1/fulfillments/settings", None, true)
        .await
}

#[tauri::command]
pub async fn pos_update_fulfillment_settings(
    state: State<'_, PosState>,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    state
        .request_json(
            Method::PUT,
            "/api/v1/fulfillments/settings",
            Some(&body),
            true,
        )
        .await
}

#[tauri::command]
pub async fn pos_initiate_fulfillment_mpesa_stk(
    state: State<'_, PosState>,
    fulfillment_id: String,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/fulfillments/{}/payments/mpesa/stk-push",
        urlencoding::encode(&fulfillment_id)
    );
    state
        .request_json(Method::POST, &path, Some(&body), true)
        .await
}

#[tauri::command]
pub async fn pos_create_order_invoice(
    state: State<'_, PosState>,
    order_id: String,
    body: Option<Value>,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!("/api/v1/orders/{}/invoices", urlencoding::encode(&order_id));
    let payload = body.unwrap_or_else(|| json!({}));
    state
        .request_json(Method::POST, &path, Some(&payload), true)
        .await
}

#[tauri::command]
pub async fn pos_record_invoice_payment(
    state: State<'_, PosState>,
    invoice_id: String,
    body: Value,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/invoices/{}/payments",
        urlencoding::encode(&invoice_id)
    );
    state
        .request_json(Method::POST, &path, Some(&body), true)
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
pub async fn pos_refund_receipt(
    state: State<'_, PosState>,
    receipt_id: String,
    body: Option<Value>,
) -> Result<Value, ScaceApiErrorPayload> {
    let path = format!(
        "/api/v1/receipts/{}/refund",
        urlencoding::encode(&receipt_id)
    );
    let payload = body.unwrap_or_else(|| json!({}));
    state
        .request_json(Method::POST, &path, Some(&payload), true)
        .await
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
