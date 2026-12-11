use chrono::Utc;
use keyring::Entry;
use reqwest::{
    header,
    multipart::{Form, Part},
    Client, Method, Response, StatusCode,
};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use serde_json::{json, Value};
use tokio::sync::{Mutex, RwLock};

const KEYRING_SERVICE: &str = "io.scace.pos.terminal";
const KEYRING_AUTH_MODE_KEY: &str = "machine_auth_mode";
const KEYRING_CREDENTIAL_KEY: &str = "device_credential";
const KEYRING_OAUTH_ACCESS_KEY: &str = "oauth_access_token";
const KEYRING_OAUTH_REFRESH_KEY: &str = "oauth_refresh_token";
const KEYRING_OAUTH_EXPIRES_KEY: &str = "oauth_expires_at";
const KEYRING_OAUTH_CLIENT_KEY: &str = "oauth_client_id";
const KEYRING_USER_TOKEN_KEY: &str = "user_session_token";
const KEYRING_BASE_URL_KEY: &str = "api_base_url";
const KEYRING_LOCATION_KEY: &str = "bound_location_id";
const KEYRING_ORG_KEY: &str = "bound_organization_id";

pub const DESKTOP_OAUTH_CLIENT_ID: &str = "scace_pos_desktop";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MachineAuthMode {
    DeviceCredential,
    OAuthDevice,
    UserSession,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineAuthStatusDto {
    pub paired: bool,
    pub auth_method: Option<String>,
    pub has_checkin_token: bool,
    pub has_user_session: bool,
    pub api_base_url: String,
    pub bound_location_id: Option<String>,
    pub bound_organization_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScaceApiErrorPayload {
    pub status_code: u16,
    pub code: String,
    pub message: String,
    pub request_id: Option<String>,
    pub issues: Option<Value>,
}

pub struct OAuthDevicePairingParams<'a> {
    pub base_url: &'a str,
    pub client_id: &'a str,
    pub access_token: &'a str,
    pub refresh_token: Option<&'a str>,
    pub expires_in_secs: Option<i64>,
    pub location_id: Option<&'a str>,
    pub organization_id: Option<&'a str>,
}

pub struct PosState {
    pub http: Client,
    /// Configured Scace API origin, e.g. "https://api.scace.io"
    pub api_base_url: RwLock<String>,
    /// Active machine auth mechanism (Setup Token credential, RFC 8628 OAuth Device Code, or User Session)
    pub auth_mode: RwLock<Option<MachineAuthMode>>,
    /// Long-lived terminal token ("scace_dev_..."), mirrored from OS keychain
    pub device_credential: RwLock<Option<String>>,
    /// RFC 8628 OAuth2 access token, mirrored from OS keychain
    pub oauth_access_token: RwLock<Option<String>>,
    /// RFC 8628 OAuth2 rotating refresh token, mirrored from OS keychain
    pub oauth_refresh_token: RwLock<Option<String>>,
    /// RFC 8628 OAuth2 access token expiration timestamp (UNIX seconds)
    pub oauth_expires_at_epoch: RwLock<Option<i64>>,
    /// RFC 8628 OAuth2 client ID (defaults to "scace_pos_desktop")
    pub oauth_client_id: RwLock<Option<String>>,
    /// Better Auth bearer session token for signed-in desktop user, mirrored from OS keychain
    pub user_session_token: RwLock<Option<String>>,
    /// Single-flight mutex guarding OAuth2 refresh-token rotation
    pub oauth_refresh_lock: Mutex<()>,
    /// Bound branch ID ("loc_..."), sent via X-Location-Id when present
    pub bound_location_id: RwLock<Option<String>>,
    /// Bound organization ID ("org_..."), sent via X-Organization-Id when present
    pub bound_organization_id: RwLock<Option<String>>,
    /// Short-lived staff check-in token ("scace_dchk_..."), memory-only!
    pub checkin_token: RwLock<Option<String>>,
}

impl PosState {
    pub fn new(default_base_url: &str) -> Self {
        let saved_url = read_keyring(KEYRING_BASE_URL_KEY)
            .filter(|u| !u.trim().is_empty())
            .unwrap_or_else(|| default_base_url.trim_end_matches('/').to_string());
        let saved_cred = read_keyring(KEYRING_CREDENTIAL_KEY).filter(|s| !s.trim().is_empty());
        let saved_oauth_access =
            read_keyring(KEYRING_OAUTH_ACCESS_KEY).filter(|s| !s.trim().is_empty());
        let saved_oauth_refresh =
            read_keyring(KEYRING_OAUTH_REFRESH_KEY).filter(|s| !s.trim().is_empty());
        let saved_oauth_expires =
            read_keyring(KEYRING_OAUTH_EXPIRES_KEY).and_then(|s| s.trim().parse::<i64>().ok());
        let saved_oauth_client =
            read_keyring(KEYRING_OAUTH_CLIENT_KEY).filter(|s| !s.trim().is_empty());
        let saved_user_token =
            read_keyring(KEYRING_USER_TOKEN_KEY).filter(|s| !s.trim().is_empty());
        let saved_loc = read_keyring(KEYRING_LOCATION_KEY).filter(|s| !s.trim().is_empty());
        let saved_org = read_keyring(KEYRING_ORG_KEY).filter(|s| !s.trim().is_empty());

        let saved_mode = match read_keyring(KEYRING_AUTH_MODE_KEY).as_deref() {
            Some("user_session") if saved_user_token.is_some() => {
                Some(MachineAuthMode::UserSession)
            }
            Some("oauth_device") if saved_oauth_access.is_some() => {
                Some(MachineAuthMode::OAuthDevice)
            }
            Some("device_credential") if saved_cred.is_some() => {
                Some(MachineAuthMode::DeviceCredential)
            }
            _ => {
                if saved_cred.is_some() {
                    Some(MachineAuthMode::DeviceCredential)
                } else if saved_oauth_access.is_some() {
                    Some(MachineAuthMode::OAuthDevice)
                } else if saved_user_token.is_some() {
                    Some(MachineAuthMode::UserSession)
                } else {
                    None
                }
            }
        };

        let http = Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .user_agent(concat!("ScacePOS-Tauri/", env!("CARGO_PKG_VERSION")))
            .build()
            .expect("failed to build reqwest client");

        Self {
            http,
            api_base_url: RwLock::new(saved_url),
            auth_mode: RwLock::new(saved_mode),
            device_credential: RwLock::new(saved_cred),
            oauth_access_token: RwLock::new(saved_oauth_access),
            oauth_refresh_token: RwLock::new(saved_oauth_refresh),
            oauth_expires_at_epoch: RwLock::new(saved_oauth_expires),
            oauth_client_id: RwLock::new(saved_oauth_client),
            user_session_token: RwLock::new(saved_user_token),
            oauth_refresh_lock: Mutex::new(()),
            bound_location_id: RwLock::new(saved_loc),
            bound_organization_id: RwLock::new(saved_org),
            checkin_token: RwLock::new(None),
        }
    }

    pub async fn is_paired(&self) -> bool {
        match *self.auth_mode.read().await {
            Some(MachineAuthMode::DeviceCredential) => {
                self.device_credential.read().await.is_some()
            }
            Some(MachineAuthMode::OAuthDevice) => self.oauth_access_token.read().await.is_some(),
            Some(MachineAuthMode::UserSession) | None => false,
        }
    }

    pub async fn has_user_session(&self) -> bool {
        matches!(
            *self.auth_mode.read().await,
            Some(MachineAuthMode::UserSession)
        ) && self.user_session_token.read().await.is_some()
    }

    pub async fn auth_status(&self) -> MachineAuthStatusDto {
        let mode = self.auth_mode.read().await.clone();
        let paired = self.is_paired().await;
        let has_user_session = self.has_user_session().await;
        let auth_method = match mode {
            Some(MachineAuthMode::DeviceCredential) if paired => {
                Some("device_credential".to_string())
            }
            Some(MachineAuthMode::OAuthDevice) if paired => Some("oauth_device".to_string()),
            Some(MachineAuthMode::UserSession) if has_user_session => {
                Some("user_session".to_string())
            }
            _ => None,
        };
        MachineAuthStatusDto {
            paired,
            auth_method,
            has_checkin_token: self.checkin_token.read().await.is_some(),
            has_user_session,
            api_base_url: self.api_base_url.read().await.clone(),
            bound_location_id: self.bound_location_id.read().await.clone(),
            bound_organization_id: self.bound_organization_id.read().await.clone(),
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

    pub async fn set_bound_context(
        &self,
        location_id: Option<&str>,
        organization_id: Option<&str>,
    ) -> Result<(), ScaceApiErrorPayload> {
        if let Some(loc) = location_id.filter(|l| !l.trim().is_empty()) {
            write_keyring(KEYRING_LOCATION_KEY, loc.trim())?;
            *self.bound_location_id.write().await = Some(loc.trim().to_string());
        } else if location_id.is_some() {
            delete_keyring(KEYRING_LOCATION_KEY);
            *self.bound_location_id.write().await = None;
        }

        if let Some(org) = organization_id.filter(|o| !o.trim().is_empty()) {
            write_keyring(KEYRING_ORG_KEY, org.trim())?;
            *self.bound_organization_id.write().await = Some(org.trim().to_string());
        } else if organization_id.is_some() {
            delete_keyring(KEYRING_ORG_KEY);
            *self.bound_organization_id.write().await = None;
        }
        Ok(())
    }

    pub async fn persist_pairing(
        &self,
        base_url: &str,
        credential: &str,
        location_id: Option<&str>,
        organization_id: Option<&str>,
    ) -> Result<(), ScaceApiErrorPayload> {
        let normalized_url = base_url.trim().trim_end_matches('/').to_string();
        write_keyring(KEYRING_BASE_URL_KEY, &normalized_url)?;
        write_keyring(KEYRING_AUTH_MODE_KEY, "device_credential")?;
        write_keyring(KEYRING_CREDENTIAL_KEY, credential)?;

        delete_keyring(KEYRING_OAUTH_ACCESS_KEY);
        delete_keyring(KEYRING_OAUTH_REFRESH_KEY);
        delete_keyring(KEYRING_OAUTH_EXPIRES_KEY);
        delete_keyring(KEYRING_OAUTH_CLIENT_KEY);
        delete_keyring(KEYRING_USER_TOKEN_KEY);

        self.set_bound_context(
            Some(location_id.unwrap_or("")),
            Some(organization_id.unwrap_or("")),
        )
        .await?;

        *self.api_base_url.write().await = normalized_url;
        *self.auth_mode.write().await = Some(MachineAuthMode::DeviceCredential);
        *self.device_credential.write().await = Some(credential.to_string());
        *self.oauth_access_token.write().await = None;
        *self.oauth_refresh_token.write().await = None;
        *self.oauth_expires_at_epoch.write().await = None;
        *self.oauth_client_id.write().await = None;
        *self.user_session_token.write().await = None;
        *self.checkin_token.write().await = None;
        Ok(())
    }

    pub async fn persist_oauth_device_pairing(
        &self,
        params: OAuthDevicePairingParams<'_>,
    ) -> Result<(), ScaceApiErrorPayload> {
        let OAuthDevicePairingParams {
            base_url,
            client_id,
            access_token,
            refresh_token,
            expires_in_secs,
            location_id,
            organization_id,
        } = params;
        let normalized_url = base_url.trim().trim_end_matches('/').to_string();
        let expires_epoch = Utc::now().timestamp() + expires_in_secs.unwrap_or(900).max(60);

        write_keyring(KEYRING_BASE_URL_KEY, &normalized_url)?;
        write_keyring(KEYRING_AUTH_MODE_KEY, "oauth_device")?;
        write_keyring(KEYRING_OAUTH_CLIENT_KEY, client_id)?;
        write_keyring(KEYRING_OAUTH_ACCESS_KEY, access_token)?;
        write_keyring(KEYRING_OAUTH_EXPIRES_KEY, &expires_epoch.to_string())?;
        if let Some(rt) = refresh_token.filter(|r| !r.trim().is_empty()) {
            write_keyring(KEYRING_OAUTH_REFRESH_KEY, rt)?;
        } else {
            delete_keyring(KEYRING_OAUTH_REFRESH_KEY);
        }

        delete_keyring(KEYRING_CREDENTIAL_KEY);
        delete_keyring(KEYRING_USER_TOKEN_KEY);

        if location_id.is_some() || organization_id.is_some() {
            self.set_bound_context(location_id, organization_id).await?;
        }

        *self.api_base_url.write().await = normalized_url;
        *self.auth_mode.write().await = Some(MachineAuthMode::OAuthDevice);
        *self.device_credential.write().await = None;
        *self.oauth_client_id.write().await = Some(client_id.to_string());
        *self.oauth_access_token.write().await = Some(access_token.to_string());
        *self.oauth_refresh_token.write().await = refresh_token.map(|s| s.to_string());
        *self.oauth_expires_at_epoch.write().await = Some(expires_epoch);
        *self.user_session_token.write().await = None;
        *self.checkin_token.write().await = None;
        Ok(())
    }

    pub async fn persist_user_session(
        &self,
        base_url: &str,
        session_token: &str,
        organization_id: Option<&str>,
    ) -> Result<(), ScaceApiErrorPayload> {
        let normalized_url = base_url.trim().trim_end_matches('/').to_string();
        write_keyring(KEYRING_BASE_URL_KEY, &normalized_url)?;
        write_keyring(KEYRING_AUTH_MODE_KEY, "user_session")?;
        write_keyring(KEYRING_USER_TOKEN_KEY, session_token)?;

        delete_keyring(KEYRING_CREDENTIAL_KEY);
        delete_keyring(KEYRING_OAUTH_ACCESS_KEY);
        delete_keyring(KEYRING_OAUTH_REFRESH_KEY);
        delete_keyring(KEYRING_OAUTH_EXPIRES_KEY);
        delete_keyring(KEYRING_OAUTH_CLIENT_KEY);

        self.set_bound_context(Some(""), Some(organization_id.unwrap_or("")))
            .await?;

        *self.api_base_url.write().await = normalized_url;
        *self.auth_mode.write().await = Some(MachineAuthMode::UserSession);
        *self.device_credential.write().await = None;
        *self.oauth_access_token.write().await = None;
        *self.oauth_refresh_token.write().await = None;
        *self.oauth_expires_at_epoch.write().await = None;
        *self.oauth_client_id.write().await = None;
        *self.user_session_token.write().await = Some(session_token.to_string());
        *self.checkin_token.write().await = None;
        Ok(())
    }

    pub async fn clear_pairing(&self) -> Result<(), ScaceApiErrorPayload> {
        // Best-effort revoke active OAuth refresh token if paired via RFC 8628
        if matches!(
            *self.auth_mode.read().await,
            Some(MachineAuthMode::OAuthDevice)
        ) {
            let base_url = self.api_base_url.read().await.clone();
            let rt = self.oauth_refresh_token.read().await.clone();
            let client_id = self
                .oauth_client_id
                .read()
                .await
                .clone()
                .unwrap_or_else(|| DESKTOP_OAUTH_CLIENT_ID.to_string());
            if let Some(token) = rt {
                let url = format!("{base_url}/api/v1/oauth/revoke");
                let _ = self
                    .http
                    .post(url)
                    .json(&json!({
                        "token": token,
                        "token_type_hint": "refresh_token",
                        "client_id": client_id,
                    }))
                    .send()
                    .await;
            }
        }

        delete_keyring(KEYRING_AUTH_MODE_KEY);
        delete_keyring(KEYRING_CREDENTIAL_KEY);
        delete_keyring(KEYRING_OAUTH_ACCESS_KEY);
        delete_keyring(KEYRING_OAUTH_REFRESH_KEY);
        delete_keyring(KEYRING_OAUTH_EXPIRES_KEY);
        delete_keyring(KEYRING_OAUTH_CLIENT_KEY);
        delete_keyring(KEYRING_USER_TOKEN_KEY);
        delete_keyring(KEYRING_LOCATION_KEY);
        delete_keyring(KEYRING_ORG_KEY);

        *self.auth_mode.write().await = None;
        *self.device_credential.write().await = None;
        *self.oauth_access_token.write().await = None;
        *self.oauth_refresh_token.write().await = None;
        *self.oauth_expires_at_epoch.write().await = None;
        *self.oauth_client_id.write().await = None;
        *self.user_session_token.write().await = None;
        *self.bound_location_id.write().await = None;
        *self.bound_organization_id.write().await = None;
        *self.checkin_token.write().await = None;
        Ok(())
    }

    async fn resolve_active_bearer_token(&self) -> Result<String, ScaceApiErrorPayload> {
        let mode = self.auth_mode.read().await.clone();
        match mode {
            Some(MachineAuthMode::DeviceCredential) => {
                self.device_credential.read().await.clone().ok_or_else(|| {
                    ScaceApiErrorPayload {
                        status_code: 401,
                        code: "DEVICE_NOT_INITIALIZED".into(),
                        message: "Terminal is not paired. Initialize with a setup code or device code.".into(),
                        request_id: None,
                        issues: None,
                    }
                })
            }
            Some(MachineAuthMode::OAuthDevice) => {
                let expires_at = *self.oauth_expires_at_epoch.read().await;
                let now = Utc::now().timestamp();
                if let Some(exp) = expires_at {
                    if exp <= now + 30 && self.oauth_refresh_token.read().await.is_some() {
                        if let Ok(fresh) = self.refresh_oauth_token_internal().await {
                            return Ok(fresh);
                        }
                    }
                }
                self.oauth_access_token.read().await.clone().ok_or_else(|| {
                    ScaceApiErrorPayload {
                        status_code: 401,
                        code: "DEVICE_NOT_INITIALIZED".into(),
                        message: "Desktop terminal authorization expired. Please pair again.".into(),
                        request_id: None,
                        issues: None,
                    }
                })
            }
            Some(MachineAuthMode::UserSession) => {
                self.user_session_token.read().await.clone().ok_or_else(|| {
                    ScaceApiErrorPayload {
                        status_code: 401,
                        code: "USER_SESSION_EXPIRED".into(),
                        message: "User session expired. Please sign in again.".into(),
                        request_id: None,
                        issues: None,
                    }
                })
            }
            None => Err(ScaceApiErrorPayload {
                status_code: 401,
                code: "DEVICE_NOT_INITIALIZED".into(),
                message: "Terminal is not paired. Authorize using a Setup Code/Token, Device Code, or Organization Sign-In.".into(),
                request_id: None,
                issues: None,
            }),
        }
    }

    async fn refresh_oauth_token_internal(&self) -> Result<String, ScaceApiErrorPayload> {
        let _guard = self.oauth_refresh_lock.lock().await;

        // Re-check if another concurrent task already rotated the token while waiting
        let now = Utc::now().timestamp();
        if let (Some(tok), Some(exp)) = (
            self.oauth_access_token.read().await.clone(),
            *self.oauth_expires_at_epoch.read().await,
        ) {
            if exp > now + 30 {
                return Ok(tok);
            }
        }

        let refresh_token = self
            .oauth_refresh_token
            .read()
            .await
            .clone()
            .ok_or_else(|| ScaceApiErrorPayload {
                status_code: 401,
                code: "OAUTH_REFRESH_UNAVAILABLE".into(),
                message: "OAuth session expired and no refresh token is available.".into(),
                request_id: None,
                issues: None,
            })?;

        let base_url = self.api_base_url.read().await.clone();
        let client_id = self
            .oauth_client_id
            .read()
            .await
            .clone()
            .unwrap_or_else(|| DESKTOP_OAUTH_CLIENT_ID.to_string());

        let res = self
            .http
            .post(format!("{base_url}/api/v1/oauth/token"))
            .json(&json!({
                "grant_type": "refresh_token",
                "client_id": client_id,
                "refresh_token": refresh_token,
            }))
            .send()
            .await
            .map_err(|e| ScaceApiErrorPayload {
                status_code: 0,
                code: "NETWORK_ERROR".into(),
                message: format!("OAuth token refresh network failure: {e}"),
                request_id: None,
                issues: None,
            })?;

        if !res.status().is_success() {
            let err = self.handle_error_response(res).await;
            return Err(err);
        }

        let payload: Value = res.json().await.map_err(|e| ScaceApiErrorPayload {
            status_code: 500,
            code: "PARSE_ERROR".into(),
            message: format!("Invalid token refresh response: {e}"),
            request_id: None,
            issues: None,
        })?;

        let next_access = payload
            .get("access_token")
            .and_then(|v| v.as_str())
            .ok_or_else(|| ScaceApiErrorPayload {
                status_code: 500,
                code: "MISSING_ACCESS_TOKEN".into(),
                message: "Refresh response did not include access_token.".into(),
                request_id: None,
                issues: None,
            })?
            .to_string();
        let next_refresh = payload
            .get("refresh_token")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
            .or(Some(refresh_token));
        let expires_in = payload
            .get("expires_in")
            .and_then(|v| v.as_i64())
            .unwrap_or(900);
        let next_exp = Utc::now().timestamp() + expires_in.max(60);

        write_keyring(KEYRING_OAUTH_ACCESS_KEY, &next_access)?;
        write_keyring(KEYRING_OAUTH_EXPIRES_KEY, &next_exp.to_string())?;
        if let Some(ref rt) = next_refresh {
            write_keyring(KEYRING_OAUTH_REFRESH_KEY, rt)?;
        }

        *self.oauth_access_token.write().await = Some(next_access.clone());
        *self.oauth_refresh_token.write().await = next_refresh;
        *self.oauth_expires_at_epoch.write().await = Some(next_exp);

        Ok(next_access)
    }

    pub async fn request_json<B: Serialize, T: DeserializeOwned>(
        &self,
        method: Method,
        path: &str,
        body: Option<&B>,
        require_device_auth: bool,
    ) -> Result<T, ScaceApiErrorPayload> {
        let mut refreshed_once = false;
        loop {
            let response = self
                .send_raw(method.clone(), path, body, require_device_auth)
                .await?;
            let status = response.status();

            if status == StatusCode::UNAUTHORIZED
                && require_device_auth
                && !refreshed_once
                && matches!(
                    *self.auth_mode.read().await,
                    Some(MachineAuthMode::OAuthDevice)
                )
                && self.oauth_refresh_token.read().await.is_some()
            {
                refreshed_once = true;
                if self.refresh_oauth_token_internal().await.is_ok() {
                    continue;
                }
            }

            if status.is_success() {
                let text = response.text().await.map_err(|e| ScaceApiErrorPayload {
                    status_code: status.as_u16(),
                    code: "STREAM_ERROR".into(),
                    message: format!("Failed to read response body: {e}"),
                    request_id: None,
                    issues: None,
                })?;
                let json_input = if text.trim().is_empty() {
                    "null"
                } else {
                    text.as_str()
                };
                return serde_json::from_str::<T>(json_input).map_err(|e| ScaceApiErrorPayload {
                    status_code: status.as_u16(),
                    code: "PARSE_ERROR".into(),
                    message: format!("Failed to parse API response: {e}"),
                    request_id: None,
                    issues: None,
                });
            }

            return Err(self.handle_error_response(response).await);
        }
    }

    pub async fn request_bytes(&self, path: &str) -> Result<Vec<u8>, ScaceApiErrorPayload> {
        let mut refreshed_once = false;
        loop {
            let response = self
                .send_raw::<Value>(Method::GET, path, None, true)
                .await?;
            let status = response.status();

            if status == StatusCode::UNAUTHORIZED
                && !refreshed_once
                && matches!(
                    *self.auth_mode.read().await,
                    Some(MachineAuthMode::OAuthDevice)
                )
                && self.oauth_refresh_token.read().await.is_some()
            {
                refreshed_once = true;
                if self.refresh_oauth_token_internal().await.is_ok() {
                    continue;
                }
            }

            if status.is_success() {
                let bytes = response.bytes().await.map_err(|e| ScaceApiErrorPayload {
                    status_code: status.as_u16(),
                    code: "STREAM_ERROR".into(),
                    message: format!("Failed to read binary response: {e}"),
                    request_id: None,
                    issues: None,
                })?;
                return Ok(bytes.to_vec());
            }
            return Err(self.handle_error_response(response).await);
        }
    }

    pub async fn request_text(&self, path: &str) -> Result<String, ScaceApiErrorPayload> {
        let mut refreshed_once = false;
        loop {
            let response = self
                .send_raw::<Value>(Method::GET, path, None, true)
                .await?;
            let status = response.status();

            if status == StatusCode::UNAUTHORIZED
                && !refreshed_once
                && matches!(
                    *self.auth_mode.read().await,
                    Some(MachineAuthMode::OAuthDevice)
                )
                && self.oauth_refresh_token.read().await.is_some()
            {
                refreshed_once = true;
                if self.refresh_oauth_token_internal().await.is_ok() {
                    continue;
                }
            }

            if status.is_success() {
                return response.text().await.map_err(|e| ScaceApiErrorPayload {
                    status_code: status.as_u16(),
                    code: "STREAM_ERROR".into(),
                    message: format!("Failed to read text response: {e}"),
                    request_id: None,
                    issues: None,
                });
            }
            return Err(self.handle_error_response(response).await);
        }
    }

    pub async fn request_multipart(
        &self,
        path: &str,
        file_bytes: Vec<u8>,
        file_name: String,
        mime_type: String,
        fields: Vec<(String, String)>,
    ) -> Result<Value, ScaceApiErrorPayload> {
        let mut refreshed_once = false;
        loop {
            let token = self.resolve_active_bearer_token().await?;
            let base_url = self.api_base_url.read().await.clone();
            let url = format!("{base_url}{path}");

            let fallback_part = Part::bytes(file_bytes.clone()).file_name(file_name.clone());
            let part = Part::bytes(file_bytes.clone())
                .file_name(file_name.clone())
                .mime_str(&mime_type)
                .unwrap_or(fallback_part);
            let mut form = Form::new().part("file", part);
            for (k, v) in &fields {
                form = form.text(k.clone(), v.clone());
            }

            let mut req = self
                .http
                .post(&url)
                .header(header::AUTHORIZATION, format!("Bearer {token}"))
                .multipart(form);

            if let Some(chk) = self.checkin_token.read().await.as_deref() {
                req = req.header("X-Device-Checkin-Token", chk);
            }
            if let Some(loc_id) = self.bound_location_id.read().await.as_deref() {
                req = req.header("X-Location-Id", loc_id);
            }
            if let Some(org_id) = self.bound_organization_id.read().await.as_deref() {
                req = req.header("X-Organization-Id", org_id);
            }

            let response = req.send().await.map_err(|e| ScaceApiErrorPayload {
                status_code: 0,
                code: "NETWORK_ERROR".into(),
                message: format!("Scace API multipart upload failed: {e}"),
                request_id: None,
                issues: None,
            })?;
            let status = response.status();

            if status == StatusCode::UNAUTHORIZED
                && !refreshed_once
                && matches!(
                    *self.auth_mode.read().await,
                    Some(MachineAuthMode::OAuthDevice)
                )
                && self.oauth_refresh_token.read().await.is_some()
            {
                refreshed_once = true;
                if self.refresh_oauth_token_internal().await.is_ok() {
                    continue;
                }
            }

            if status.is_success() {
                return response
                    .json::<Value>()
                    .await
                    .map_err(|e| ScaceApiErrorPayload {
                        status_code: status.as_u16(),
                        code: "PARSE_ERROR".into(),
                        message: format!("Failed to parse multipart API response: {e}"),
                        request_id: None,
                        issues: None,
                    });
            }
            return Err(self.handle_error_response(response).await);
        }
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
            let token = self.resolve_active_bearer_token().await?;
            req = req.header(header::AUTHORIZATION, format!("Bearer {token}"));

            if let Some(chk) = self.checkin_token.read().await.as_deref() {
                req = req.header("X-Device-Checkin-Token", chk);
            }
            if let Some(loc_id) = self.bound_location_id.read().await.as_deref() {
                req = req.header("X-Location-Id", loc_id);
            }
            if let Some(org_id) = self.bound_organization_id.read().await.as_deref() {
                req = req.header("X-Organization-Id", org_id);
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

    pub async fn handle_error_response(&self, response: Response) -> ScaceApiErrorPayload {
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
            .or_else(|| raw_json.get("error").and_then(|v| v.as_str()))
            .unwrap_or_else(|| default_code(status))
            .to_string();
        let message = raw_json
            .get("message")
            .and_then(|v| v.as_str())
            .or_else(|| raw_json.get("error_description").and_then(|v| v.as_str()))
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
