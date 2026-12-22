use keyring::Entry;
use reqwest::header::{HeaderMap, HeaderValue, AUTHORIZATION, CONTENT_TYPE};
use reqwest::Method;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use url::Url;

const ALLOWED_API_HOST: &str = "api.scace.io";
const KEYRING_SERVICE: &str = "io.scace.production.vault";

#[derive(Debug, Deserialize)]
pub struct ProxyRequest {
    pub method: String,
    pub path: String,
    pub body: Option<serde_json::Value>,
    pub org_id: Option<String>,
    pub branch_id: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ProxyResponse {
    pub ok: bool,
    pub status: u16,
    pub data: serde_json::Value,
    pub error: Option<String>,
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

fn build_target_url(path: &str) -> Result<Url, String> {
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
    let full = format!("https://{ALLOWED_API_HOST}{trimmed}");
    let parsed = Url::parse(&full).map_err(|e| format!("Invalid URL: {e}"))?;
    if parsed.scheme() != "https" || parsed.host_str() != Some(ALLOWED_API_HOST) {
        return Err("Proxy only permits HTTPS requests to api.scace.io".into());
    }
    if parsed.port().is_some() {
        return Err("Custom ports rejected by proxy policy".into());
    }
    Ok(parsed)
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
async fn api_proxy(request: ProxyRequest) -> Result<ProxyResponse, String> {
    let url = build_target_url(&request.path)?;
    let method = match request.method.to_uppercase().as_str() {
        "GET" => Method::GET,
        "POST" => Method::POST,
        "PUT" => Method::PUT,
        "PATCH" => Method::PATCH,
        "DELETE" => Method::DELETE,
        _ => return Err("Unsupported HTTP method".into()),
    };

    let mut headers = HeaderMap::new();
    headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));

    if let Some(org_id) = request.org_id {
        if let Ok(val) = HeaderValue::from_str(&org_id) {
            headers.insert("X-Organization-Id", val);
        }
    }
    if let Some(branch_id) = request.branch_id {
        if let Ok(val) = HeaderValue::from_str(&branch_id) {
            headers.insert("X-Branch-Id", val);
        }
    }

    // Inject API token directly inside Rust from the OS encrypted keyring so tokens
    // never enter browser JavaScript memory or localStorage.
    if let Ok(entry) = Entry::new(KEYRING_SERVICE, "scace_api_token") {
        if let Ok(token) = entry.get_password() {
            if let Ok(val) = HeaderValue::from_str(&format!("Bearer {token}")) {
                headers.insert(AUTHORIZATION, val);
            }
        }
    }

    // Disable automatic redirects so an upstream response cannot redirect off api.scace.io.
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(30))
        .default_headers(headers)
        .build()
        .map_err(|e| format!("Failed to initialize TLS client: {e}"))?;

    let mut builder = client.request(method, url);
    if let Some(body) = request.body {
        builder = builder.json(&body);
    }

    let response = builder
        .send()
        .await
        .map_err(|e| format!("Proxy network error: {e}"))?;

    let status = response.status().as_u16();
    let ok = response.status().is_success();
    let text = response.text().await.unwrap_or_default();
    let data = serde_json::from_str(&text).unwrap_or_else(|_| serde_json::json!({ "raw": text }));

    Ok(ProxyResponse {
        ok,
        status,
        data,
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
        .invoke_handler(tauri::generate_handler![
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
    use super::{build_target_url, validate_secret_key};

    #[test]
    fn validates_safe_vault_keys() {
        assert!(validate_secret_key("scace_api_token").is_ok());
        assert!(validate_secret_key("prod-key-01").is_ok());
        assert!(validate_secret_key("").is_err());
        assert!(validate_secret_key(&"a".repeat(65)).is_err());
        assert!(validate_secret_key("bad/key").is_err());
        assert!(validate_secret_key("has space").is_err());
    }

    #[test]
    fn allows_only_relative_api_scace_paths() -> Result<(), String> {
        let ok = build_target_url("/v4/bakery/orders?limit=25")?;
        assert_eq!(ok.scheme(), "https");
        assert_eq!(ok.host_str(), Some("api.scace.io"));
        assert_eq!(ok.path(), "/v4/bakery/orders");
        assert_eq!(ok.query(), Some("limit=25"));

        assert!(build_target_url("/health").is_ok());
        Ok(())
    }

    #[test]
    fn rejects_invalid_or_traversal_proxy_paths() {
        assert!(build_target_url("https://evil.com/steal").is_err());
        assert!(build_target_url("//evil.com/steal").is_err());
        assert!(build_target_url("/v4/../admin").is_err());
        assert!(build_target_url("/v4\\admin").is_err());
        assert!(build_target_url("/v4/orders\r\nX-Injected: 1").is_err());
        assert!(build_target_url("health").is_err());
    }
}
