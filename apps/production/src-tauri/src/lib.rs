use keyring::Entry;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue, AUTHORIZATION, CONTENT_TYPE};
use reqwest::Method;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::IpAddr;
use std::str::FromStr;
use std::sync::Mutex;
use std::time::Duration;
use tauri::State;
use url::Url;

const DEFAULT_API_BASE_URL: &str = "https://api.scace.io";
const KEYRING_SERVICE: &str = "io.scace.production.vault";
const SESSION_TOKEN_KEY: &str = "scace_session_token";
const LEGACY_API_TOKEN_KEY: &str = "scace_api_token";
const API_BASE_URL_KEY: &str = "scace_api_base_url";
const DEFAULT_TIMEOUT_MS: u64 = 30_000;
const MIN_TIMEOUT_MS: u64 = 1_000;
const MAX_TIMEOUT_MS: u64 = 120_000;
const PASSWORD_OTP_VERIFY_PATH: &str = "/api/v1/auth/erp/sign-in/password-otp/verify";
const SIGN_OUT_PATH: &str = "/api/auth/sign-out";

pub struct AppRuntimeState {
    api_base_url: Mutex<String>,
}

impl Default for AppRuntimeState {
    fn default() -> Self {
        let initial = Entry::new(KEYRING_SERVICE, API_BASE_URL_KEY)
            .ok()
            .and_then(|entry| entry.get_password().ok())
            .and_then(|raw| validate_api_base_url(&raw).ok())
            .map(|u| normalize_origin(&u))
            .unwrap_or_else(|| DEFAULT_API_BASE_URL.to_string());
        Self {
            api_base_url: Mutex::new(initial),
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct ProxyRequest {
    pub method: String,
    pub path: String,
    pub headers: Option<HashMap<String, String>>,
    pub body: Option<String>,
    pub org_id: Option<String>,
    pub org_slug: Option<String>,
    pub location_id: Option<String>,
    pub skip_auth: Option<bool>,
    pub timeout_ms: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct ProxyResponse {
    pub ok: bool,
    pub status: u16,
    pub status_text: String,
    pub headers: HashMap<String, String>,
    pub body: String,
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct DesktopInfo {
    pub version: String,
    pub os: String,
    pub arch: String,
    pub api_base_url: String,
    pub has_session: bool,
}

fn validate_secret_key(key: &str) -> Result<(), String> {
    if key.is_empty() || key.len() > 64 {
        return Err("Invalid vault key length".into());
    }
    if !key
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        return Err(
            "Vault key may only contain alphanumeric, underscore, or hyphen characters".into(),
        );
    }
    Ok(())
}

fn is_loopback_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    if lower == "localhost" || lower == "::1" || lower == "[::1]" {
        return true;
    }
    if let Ok(ip) = lower.parse::<IpAddr>() {
        return ip.is_loopback();
    }
    false
}

fn is_link_local_or_metadata_ip(host: &str) -> bool {
    let stripped = host.trim().trim_matches(|c| c == '[' || c == ']');
    if let Ok(ip) = stripped.parse::<IpAddr>() {
        return match ip {
            IpAddr::V4(v4) => v4.is_link_local() || v4.is_unspecified() || v4.is_broadcast(),
            IpAddr::V6(v6) => v6.is_unspecified(),
        };
    }
    false
}

fn normalize_origin(url: &Url) -> String {
    let host = url.host_str().unwrap_or("api.scace.io");
    match url.port() {
        Some(port) => format!("{}://{}:{}", url.scheme(), host, port),
        None => format!("{}://{}", url.scheme(), host),
    }
}

pub fn validate_api_base_url(raw: &str) -> Result<Url, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("API base URL cannot be empty".into());
    }
    if trimmed.chars().any(char::is_control) {
        return Err("API base URL contains invalid control characters".into());
    }
    let parsed = Url::parse(trimmed).map_err(|e| format!("Invalid API base URL: {e}"))?;

    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Embedded credentials in API base URL are not permitted".into());
    }
    if parsed.query().is_some() || parsed.fragment().is_some() {
        return Err("API base URL must not contain query parameters or fragments".into());
    }

    let host = parsed
        .host_str()
        .ok_or_else(|| "API base URL must include a valid host".to_string())?;

    if is_link_local_or_metadata_ip(host) {
        return Err("Link-local and unspecified IP addresses are not permitted".into());
    }

    match parsed.scheme() {
        "https" => Ok(parsed),
        "http" => {
            if is_loopback_host(host) {
                Ok(parsed)
            } else {
                Err("HTTP is only allowed for localhost / 127.0.0.1 development hosts; use HTTPS for remote APIs".into())
            }
        }
        _ => Err("API base URL must use https:// (or http:// for localhost dev)".into()),
    }
}

pub fn build_target_url(base_url: &str, path: &str) -> Result<Url, String> {
    let allowed_base = validate_api_base_url(base_url)?;
    let trimmed = path.trim();
    if !trimmed.starts_with('/') {
        return Err("Proxy paths must be relative and start with '/'".into());
    }
    if trimmed.contains("..") || trimmed.starts_with("//") || trimmed.contains('\\') {
        return Err("Invalid path segments rejected by proxy policy".into());
    }
    if trimmed.chars().any(char::is_control) {
        return Err("Control characters rejected by proxy policy".into());
    }

    let origin = normalize_origin(&allowed_base);
    let full = format!("{origin}{trimmed}");
    let parsed = Url::parse(&full).map_err(|e| format!("Invalid proxy URL: {e}"))?;

    if parsed.scheme() != allowed_base.scheme()
        || parsed.host_str() != allowed_base.host_str()
        || parsed.port() != allowed_base.port()
    {
        return Err("Resolved proxy URL escaped the configured API origin".into());
    }
    Ok(parsed)
}

fn is_allowed_request_header(name_lower: &str) -> bool {
    matches!(
        name_lower,
        "accept"
            | "content-type"
            | "x-organization-id"
            | "x-organization-slug"
            | "x-location-id"
            | "x-request-id"
            | "x-requested-with"
            | "x-device-checkin-token"
            | "if-none-match"
            | "if-match"
    )
}

fn is_allowed_response_header(name_lower: &str) -> bool {
    matches!(
        name_lower,
        "content-type"
            | "content-disposition"
            | "etag"
            | "x-request-id"
            | "retry-after"
            | "cache-control"
    )
}

fn read_session_token() -> Option<String> {
    for key in [SESSION_TOKEN_KEY, LEGACY_API_TOKEN_KEY] {
        if let Ok(entry) = Entry::new(KEYRING_SERVICE, key) {
            if let Ok(token) = entry.get_password() {
                let cleaned = token.trim();
                if !cleaned.is_empty() && !cleaned.chars().any(char::is_control) {
                    return Some(cleaned.to_string());
                }
            }
        }
    }
    None
}

fn write_session_token(token: &str) -> Result<(), String> {
    let trimmed = token.trim();
    if trimmed.is_empty() {
        return Err("Session token cannot be empty".into());
    }
    if trimmed.chars().any(char::is_control) {
        return Err("Session token contains invalid control characters".into());
    }
    let entry = Entry::new(KEYRING_SERVICE, SESSION_TOKEN_KEY).map_err(|e| e.to_string())?;
    entry.set_password(trimmed).map_err(|e| e.to_string())?;
    Ok(())
}

fn delete_session_tokens() {
    for key in [SESSION_TOKEN_KEY, LEGACY_API_TOKEN_KEY] {
        if let Ok(entry) = Entry::new(KEYRING_SERVICE, key) {
            let _ = entry.delete_credential();
        }
    }
}

/// Captures the session token from the Password+OTP verification response inside Rust,
/// stores it directly in the OS keyring, and replaces the raw secret with a marker so the
/// token never persists in browser JavaScript memory.
fn extract_and_strip_session_token(body: &str) -> (Option<String>, String) {
    let Ok(mut json) = serde_json::from_str::<serde_json::Value>(body) else {
        return (None, body.to_string());
    };
    let Some(obj) = json.as_object_mut() else {
        return (None, body.to_string());
    };
    let extracted = obj
        .get("token")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    if extracted.is_some() {
        obj.insert(
            "token".to_string(),
            serde_json::Value::String("[stored-in-os-keyring]".to_string()),
        );
        let redacted = serde_json::to_string(&json).unwrap_or_else(|_| body.to_string());
        (extracted, redacted)
    } else {
        (None, body.to_string())
    }
}

#[tauri::command]
fn desktop_info(state: State<'_, AppRuntimeState>) -> Result<DesktopInfo, String> {
    let base_url = state
        .api_base_url
        .lock()
        .map_err(|_| "Failed to access runtime API configuration".to_string())?
        .clone();
    Ok(DesktopInfo {
        version: env!("CARGO_PKG_VERSION").to_string(),
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        api_base_url: base_url,
        has_session: read_session_token().is_some(),
    })
}

#[tauri::command]
fn config_get_api_base_url(state: State<'_, AppRuntimeState>) -> Result<String, String> {
    let base_url = state
        .api_base_url
        .lock()
        .map_err(|_| "Failed to access runtime API configuration".to_string())?
        .clone();
    Ok(base_url)
}

#[tauri::command]
fn config_set_api_base_url(
    url: String,
    state: State<'_, AppRuntimeState>,
) -> Result<String, String> {
    let parsed = validate_api_base_url(&url)?;
    let normalized = normalize_origin(&parsed);
    if let Ok(entry) = Entry::new(KEYRING_SERVICE, API_BASE_URL_KEY) {
        entry.set_password(&normalized).map_err(|e| e.to_string())?;
    }
    let mut guard = state
        .api_base_url
        .lock()
        .map_err(|_| "Failed to update runtime API configuration".to_string())?;
    *guard = normalized.clone();
    Ok(normalized)
}

#[tauri::command]
fn auth_has_session() -> Result<bool, String> {
    Ok(read_session_token().is_some())
}

#[tauri::command]
fn auth_set_session_token(token: String) -> Result<bool, String> {
    write_session_token(&token)?;
    Ok(true)
}

#[tauri::command]
fn auth_clear_session() -> Result<bool, String> {
    delete_session_tokens();
    Ok(true)
}

#[tauri::command]
fn vault_set_secret(key: String, value: String) -> Result<bool, String> {
    validate_secret_key(&key)?;
    let entry = Entry::new(KEYRING_SERVICE, &key).map_err(|e| e.to_string())?;
    entry.set_password(&value).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
fn vault_has_secret(key: String) -> Result<bool, String> {
    validate_secret_key(&key)?;
    let entry = Entry::new(KEYRING_SERVICE, &key).map_err(|e| e.to_string())?;
    Ok(entry.get_password().is_ok())
}

#[tauri::command]
fn vault_delete_secret(key: String) -> Result<bool, String> {
    validate_secret_key(&key)?;
    let entry = Entry::new(KEYRING_SERVICE, &key).map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(_) => Ok(true),
        Err(keyring::Error::NoEntry) => Ok(false),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
async fn api_proxy(
    request: ProxyRequest,
    state: State<'_, AppRuntimeState>,
) -> Result<ProxyResponse, String> {
    let base_url = state
        .api_base_url
        .lock()
        .map_err(|_| "Failed to read runtime API configuration".to_string())?
        .clone();
    let url = build_target_url(&base_url, &request.path)?;
    let method = match request.method.to_uppercase().as_str() {
        "GET" => Method::GET,
        "POST" => Method::POST,
        "PUT" => Method::PUT,
        "PATCH" => Method::PATCH,
        "DELETE" => Method::DELETE,
        "HEAD" => Method::HEAD,
        "OPTIONS" => Method::OPTIONS,
        _ => return Err("Unsupported HTTP method".into()),
    };

    let mut headers = HeaderMap::new();
    headers.insert(
        HeaderName::from_static("accept"),
        HeaderValue::from_static("application/json"),
    );

    if let Some(raw_headers) = request.headers {
        for (name, value) in raw_headers {
            let lower = name.trim().to_ascii_lowercase();
            if !is_allowed_request_header(&lower) {
                continue;
            }
            if value.chars().any(char::is_control) {
                continue;
            }
            if let (Ok(hn), Ok(hv)) = (HeaderName::from_str(&lower), HeaderValue::from_str(&value))
            {
                headers.insert(hn, hv);
            }
        }
    }

    if let Some(org_id) = request.org_id {
        if !org_id.trim().is_empty() && !org_id.chars().any(char::is_control) {
            if let Ok(val) = HeaderValue::from_str(org_id.trim()) {
                headers.insert("x-organization-id", val);
            }
        }
    }
    if let Some(org_slug) = request.org_slug {
        if !org_slug.trim().is_empty() && !org_slug.chars().any(char::is_control) {
            if let Ok(val) = HeaderValue::from_str(org_slug.trim()) {
                headers.insert("x-organization-slug", val);
            }
        }
    }
    if let Some(location_id) = request.location_id {
        if !location_id.trim().is_empty() && !location_id.chars().any(char::is_control) {
            if let Ok(val) = HeaderValue::from_str(location_id.trim()) {
                headers.insert("x-location-id", val);
            }
        }
    }

    // Inject bearer session token exclusively inside Rust from the OS encrypted keyring.
    if !request.skip_auth.unwrap_or(false) {
        if let Some(token) = read_session_token() {
            if let Ok(val) = HeaderValue::from_str(&format!("Bearer {token}")) {
                headers.insert(AUTHORIZATION, val);
            }
        }
    }

    let timeout_ms = request
        .timeout_ms
        .unwrap_or(DEFAULT_TIMEOUT_MS)
        .clamp(MIN_TIMEOUT_MS, MAX_TIMEOUT_MS);

    // Disable automatic redirects so upstream cannot redirect credentials off the allowlisted origin.
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_millis(timeout_ms))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;

    let has_content_type = headers.contains_key(CONTENT_TYPE);
    let mut builder = client.request(method.clone(), url.clone()).headers(headers);
    if let Some(body) = request.body {
        if !body.is_empty() {
            if !has_content_type {
                builder = builder.header(CONTENT_TYPE, "application/json");
            }
            builder = builder.body(body);
        }
    }

    let response = builder
        .send()
        .await
        .map_err(|e| format!("Proxy network error: {e}"))?;

    let status_code = response.status();
    let status = status_code.as_u16();
    let ok = status_code.is_success();
    let status_text = status_code.canonical_reason().unwrap_or("").to_string();

    let mut resp_headers = HashMap::new();
    for (name, value) in response.headers().iter() {
        let lower = name.as_str().to_ascii_lowercase();
        if is_allowed_response_header(&lower) {
            if let Ok(val_str) = value.to_str() {
                resp_headers.insert(lower, val_str.to_string());
            }
        }
    }

    let raw_body = response.text().await.unwrap_or_default();
    let path_only = url.path();

    let final_body = if ok && method == Method::POST && path_only == PASSWORD_OTP_VERIFY_PATH {
        let (maybe_token, redacted) = extract_and_strip_session_token(&raw_body);
        if let Some(token) = maybe_token {
            write_session_token(&token)?;
            redacted
        } else {
            raw_body
        }
    } else if method == Method::POST && path_only == SIGN_OUT_PATH {
        delete_session_tokens();
        raw_body
    } else {
        raw_body
    };

    Ok(ProxyResponse {
        ok,
        status,
        status_text,
        headers: resp_headers,
        body: final_body,
        error: if ok {
            None
        } else {
            Some(format!("Upstream returned HTTP {status}"))
        },
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let result = tauri::Builder::default()
        .manage(AppRuntimeState::default())
        .invoke_handler(tauri::generate_handler![
            desktop_info,
            config_get_api_base_url,
            config_set_api_base_url,
            auth_has_session,
            auth_set_session_token,
            auth_clear_session,
            api_proxy,
            vault_set_secret,
            vault_has_secret,
            vault_delete_secret
        ])
        .run(tauri::generate_context!());
    if let Err(err) = result {
        eprintln!("Error while running Scace Production desktop application: {err}");
    }
}

#[cfg(test)]
mod tests {
    use super::{
        build_target_url, extract_and_strip_session_token, is_allowed_request_header,
        validate_api_base_url, validate_secret_key,
    };

    #[test]
    fn validates_safe_vault_keys() {
        assert!(validate_secret_key("scace_session_token").is_ok());
        assert!(validate_secret_key("prod-key-01").is_ok());
        assert!(validate_secret_key("").is_err());
        assert!(validate_secret_key(&"a".repeat(65)).is_err());
        assert!(validate_secret_key("bad/key").is_err());
        assert!(validate_secret_key("has space").is_err());
    }

    #[test]
    fn validates_api_base_url_allowlist() {
        assert!(validate_api_base_url("https://api.scace.io").is_ok());
        assert!(validate_api_base_url("https://staging-api.scace.io").is_ok());
        assert!(validate_api_base_url("http://localhost:3000").is_ok());
        assert!(validate_api_base_url("http://127.0.0.1:4000").is_ok());

        assert!(validate_api_base_url("http://api.scace.io").is_err());
        assert!(validate_api_base_url("http://evil.example.com").is_err());
        assert!(validate_api_base_url("https://169.254.169.254").is_err());
        assert!(validate_api_base_url("https://user:pass@api.scace.io").is_err());
        assert!(validate_api_base_url("ftp://api.scace.io").is_err());
        assert!(validate_api_base_url("https://api.scace.io?redirect=evil").is_err());
    }

    #[test]
    fn allows_only_relative_paths_within_configured_origin() -> Result<(), String> {
        let ok = build_target_url(
            "https://api.scace.io",
            "/api/v1/production/batches?limit=25",
        )?;
        assert_eq!(ok.scheme(), "https");
        assert_eq!(ok.host_str(), Some("api.scace.io"));
        assert_eq!(ok.path(), "/api/v1/production/batches");
        assert_eq!(ok.query(), Some("limit=25"));

        let local = build_target_url("http://localhost:3000", "/api/v1/health")?;
        assert_eq!(local.scheme(), "http");
        assert_eq!(local.host_str(), Some("localhost"));
        assert_eq!(local.port(), Some(3000));
        Ok(())
    }

    #[test]
    fn rejects_invalid_or_traversal_proxy_paths() {
        assert!(build_target_url("https://api.scace.io", "https://evil.com/steal").is_err());
        assert!(build_target_url("https://api.scace.io", "//evil.com/steal").is_err());
        assert!(build_target_url("https://api.scace.io", "/api/v1/../admin").is_err());
        assert!(build_target_url("https://api.scace.io", "/api\\admin").is_err());
        assert!(build_target_url("https://api.scace.io", "/api/v1\r\nX-Injected: 1").is_err());
        assert!(build_target_url("https://api.scace.io", "health").is_err());
    }

    #[test]
    fn filters_request_headers_safely() {
        assert!(is_allowed_request_header("x-organization-id"));
        assert!(is_allowed_request_header("x-location-id"));
        assert!(is_allowed_request_header("x-request-id"));
        assert!(is_allowed_request_header("content-type"));
        assert!(!is_allowed_request_header("authorization"));
        assert!(!is_allowed_request_header("cookie"));
        assert!(!is_allowed_request_header("host"));
        assert!(!is_allowed_request_header("origin"));
    }

    #[test]
    fn extracts_and_redacts_password_otp_token() {
        let raw = r#"{"token":"secret-session-123","expiresAt":"2026-12-24T00:00:00Z","user":{"id":"u1"}}"#;
        let (tok, redacted) = extract_and_strip_session_token(raw);
        assert_eq!(tok.as_deref(), Some("secret-session-123"));
        assert!(!redacted.contains("secret-session-123"));
        assert!(redacted.contains("[stored-in-os-keyring]"));
    }
}
