use keyring::Entry;
use reqwest::{header, Client, Method, Response, StatusCode};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::RwLock;

const KEYRING_SERVICE: &str = "io.scace.pos.terminal";
const KEYRING_CREDENTIAL_KEY: &str = "device_credential";
const KEYRING_BASE_URL_KEY: &str = "api_base_url";
const KEYRING_LOCATION_KEY: &str = "bound_location_id";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScaceApiErrorPayload {
    pub status_code: u16,
    pub code: String,
    pub message: String,
    pub request_id: Option<String>,
    pub issues: Option<Value>,
}

pub struct PosState {
    pub http: Client,
    /// Configured Scace API origin, e.g. "https://api.scace.io"
    pub api_base_url: RwLock<String>,
    /// Long-lived terminal token ("scace_dev_..."), mirrored from OS keychain
    pub device_credential: RwLock<Option<String>>,
    /// Bound branch ID ("loc_..."), sent via X-Location-Id when present
    pub bound_location_id: RwLock<Option<String>>,
    /// Short-lived staff check-in token ("scace_dchk_..."), memory-only!
    pub checkin_token: RwLock<Option<String>>,
}

impl PosState {
    pub fn new(default_base_url: &str) -> Self {
        let saved_url = read_keyring(KEYRING_BASE_URL_KEY)
            .filter(|u| !u.trim().is_empty())
            .unwrap_or_else(|| default_base_url.trim_end_matches('/').to_string());
        let saved_cred = read_keyring(KEYRING_CREDENTIAL_KEY);
        let saved_loc = read_keyring(KEYRING_LOCATION_KEY);

        let http = Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .user_agent(concat!("ScacePOS-Tauri/", env!("CARGO_PKG_VERSION")))
            .build()
            .expect("failed to build reqwest client");

        Self {
            http,
            api_base_url: RwLock::new(saved_url),
            device_credential: RwLock::new(saved_cred),
            bound_location_id: RwLock::new(saved_loc),
            checkin_token: RwLock::new(None),
        }
    }

    pub async fn set_api_base_url(&self, base_url: &str) -> Result<String, ScaceApiErrorPayload> {
        let normalized_url = base_url.trim().trim_end_matches('/').to_string();
        if normalized_url.is_empty() {
            return Err(ScaceApiErrorPayload {
                status_code: 400,
                code: "INVALID_API_URL".into(),
                message: "API base URL cannot be empty.".into(),
                request_id: None,
                issues: None,
            });
        }
        write_keyring(KEYRING_BASE_URL_KEY, &normalized_url)?;
        *self.api_base_url.write().await = normalized_url.clone();
        Ok(normalized_url)
    }

    pub async fn persist_pairing(
        &self,
        base_url: &str,
        credential: &str,
        location_id: Option<&str>,
    ) -> Result<(), ScaceApiErrorPayload> {
        let normalized_url = base_url.trim().trim_end_matches('/').to_string();
        write_keyring(KEYRING_BASE_URL_KEY, &normalized_url)?;
        write_keyring(KEYRING_CREDENTIAL_KEY, credential)?;

        if let Some(loc) = location_id.filter(|l| !l.trim().is_empty()) {
            write_keyring(KEYRING_LOCATION_KEY, loc)?;
            *self.bound_location_id.write().await = Some(loc.to_string());
        } else {
            delete_keyring(KEYRING_LOCATION_KEY);
            *self.bound_location_id.write().await = None;
        }

        *self.api_base_url.write().await = normalized_url;
        *self.device_credential.write().await = Some(credential.to_string());
        *self.checkin_token.write().await = None;
        Ok(())
    }

    pub async fn clear_pairing(&self) -> Result<(), ScaceApiErrorPayload> {
        delete_keyring(KEYRING_CREDENTIAL_KEY);
        delete_keyring(KEYRING_LOCATION_KEY);
        *self.device_credential.write().await = None;
        *self.bound_location_id.write().await = None;
        *self.checkin_token.write().await = None;
        Ok(())
    }

    pub async fn request_json<B: Serialize, T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
        body: Option<&B>,
        require_device_auth: bool,
    ) -> Result<T, ScaceApiErrorPayload> {
        let response = self
            .send_raw(method, path, body, require_device_auth)
            .await?;
        let status = response.status();

        if status.is_success() {
            let parsed = response.json::<T>().await;
            return parsed.map_err(|e| ScaceApiErrorPayload {
                status_code: status.as_u16(),
                code: "PARSE_ERROR".into(),
                message: format!("Failed to parse API response: {e}"),
                request_id: None,
                issues: None,
            });
        }

        Err(self.handle_error_response(response).await)
    }

    pub async fn request_bytes(&self, path: &str) -> Result<Vec<u8>, ScaceApiErrorPayload> {
        let response = self
            .send_raw::<Value>(Method::GET, path, None, true)
            .await?;
        let status = response.status();
        if status.is_success() {
            let res = response.bytes().await;
            let bytes = res.map_err(|e| ScaceApiErrorPayload {
                status_code: status.as_u16(),
                code: "STREAM_ERROR".into(),
                message: format!("Failed to read binary response: {e}"),
                request_id: None,
                issues: None,
            })?;
            return Ok(bytes.to_vec());
        }
        Err(self.handle_error_response(response).await)
    }

    pub async fn request_text(&self, path: &str) -> Result<String, ScaceApiErrorPayload> {
        let response = self
            .send_raw::<Value>(Method::GET, path, None, true)
            .await?;
        let status = response.status();
        if status.is_success() {
            let res = response.text().await;
            return res.map_err(|e| ScaceApiErrorPayload {
                status_code: status.as_u16(),
                code: "STREAM_ERROR".into(),
                message: format!("Failed to read text response: {e}"),
                request_id: None,
                issues: None,
            });
        }
        Err(self.handle_error_response(response).await)
    }

    async fn send_raw<B: Serialize>(
        &self,
        method: Method,
        path: &str,
        body: Option<&B>,
        require_device_auth: bool,
    ) -> Result<Response, ScaceApiErrorPayload> {
        let base_url = self.api_base_url.read().await.clone();
        let url = format!("{base_url}{path}");
        let mut req = self.http.request(method, &url);

        if require_device_auth {
            let cred = self.device_credential.read().await.clone().ok_or_else(|| {
                ScaceApiErrorPayload {
                    status_code: 401,
                    code: "DEVICE_NOT_INITIALIZED".into(),
                    message: "Terminal is not paired. Initialize with a setup token first.".into(),
                    request_id: None,
                    issues: None,
                }
            })?;

            req = req.header(header::AUTHORIZATION, format!("Bearer {cred}"));

            if let Some(chk) = self.checkin_token.read().await.as_deref() {
                req = req.header("X-Device-Checkin-Token", chk);
            }
            if let Some(loc_id) = self.bound_location_id.read().await.as_deref() {
                req = req.header("X-Location-Id", loc_id);
            }
        }

        if let Some(payload) = body {
            req = req.json(payload);
        }

        req.send().await.map_err(|e| ScaceApiErrorPayload {
            status_code: 0,
            code: "NETWORK_ERROR".into(),
            message: format!("Scace API request failed: {e}"),
            request_id: None,
            issues: None,
        })
    }

    async fn handle_error_response(&self, response: Response) -> ScaceApiErrorPayload {
        let status = response.status();
        let request_id = response
            .headers()
            .get("x-request-id")
            .and_then(|v| v.to_str().ok())
            .map(String::from);

        let raw_json: Value = response.json().await.unwrap_or(Value::Null);
        let code = raw_json
            .get("code")
            .and_then(|v| v.as_str())
            .unwrap_or_else(|| default_code(status))
            .to_string();
        let message = raw_json
            .get("message")
            .and_then(|v| v.as_str())
            .unwrap_or("Unexpected API error.")
            .to_string();
        let issues = raw_json.get("issues").cloned();

        // Automatically drop stale operator token on 401 or check-in-required 403
        if status == StatusCode::UNAUTHORIZED
            || (status == StatusCode::FORBIDDEN && code == "DEVICE_CHECKIN_REQUIRED")
        {
            *self.checkin_token.write().await = None;
        }

        ScaceApiErrorPayload {
            status_code: status.as_u16(),
            code,
            message,
            request_id,
            issues,
        }
    }
}

fn default_code(status: StatusCode) -> &'static str {
    match status.as_u16() {
        400 => "BAD_REQUEST",
        401 => "UNAUTHORIZED",
        403 => "FORBIDDEN",
        404 => "NOT_FOUND",
        409 => "CONFLICT",
        422 => "VALIDATION_ERROR",
        429 => "RATE_LIMIT_EXCEEDED",
        _ => "HTTP_ERROR",
    }
}

fn read_keyring(key: &str) -> Option<String> {
    Entry::new(KEYRING_SERVICE, key).ok()?.get_password().ok()
}

fn write_keyring(key: &str, value: &str) -> Result<(), ScaceApiErrorPayload> {
    Entry::new(KEYRING_SERVICE, key)
        .and_then(|entry| entry.set_password(value))
        .map_err(|e| ScaceApiErrorPayload {
            status_code: 500,
            code: "KEYRING_WRITE_ERROR".into(),
            message: format!("Failed to persist terminal secret in OS keychain: {e}"),
            request_id: None,
            issues: None,
        })
}

fn delete_keyring(key: &str) {
    if let Ok(entry) = Entry::new(KEYRING_SERVICE, key) {
        let _ = entry.delete_credential();
    }
}
