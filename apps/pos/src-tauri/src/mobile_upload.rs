use crate::models::{
    DeliveryAttachment, MobileUploadReceivedEvent, MobileUploadSession,
    NewDeliveryAttachmentRequest,
};
use crate::pos_client::PosState;
use crate::pos_engine::{
    add_delivery_attachment, get_delivery_order, is_allowed_attachment_mime, MAX_ATTACHMENT_BYTES,
};
use base64::Engine;
use chrono::{Duration as ChronoDuration, Utc};
use rusqlite::Connection;
use serde::Deserialize;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tiny_http::{Header, Method, Response, Server, StatusCode};
use uuid::Uuid;

#[derive(Default)]
pub struct MobileUploadManager {
    shutdown_flag: Mutex<Option<Arc<AtomicBool>>>,
    active_token: Mutex<Option<String>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MobileUploadPayload {
    file_name: String,
    mime_type: String,
    base64_data: String,
}

impl MobileUploadManager {
    pub fn stop_session(&self) {
        if let Ok(mut guard) = self.shutdown_flag.lock() {
            if let Some(flag) = guard.take() {
                flag.store(true, Ordering::SeqCst);
            }
        }
        if let Ok(mut tok) = self.active_token.lock() {
            *tok = None;
        }
    }

    pub fn start_session(
        &self,
        app: AppHandle,
        db_path: PathBuf,
        delivery_id: &str,
    ) -> Result<MobileUploadSession, String> {
        self.stop_session();

        let conn = Connection::open(&db_path)
            .map_err(|e| format!("Failed to open SQLite for delivery lookup: {}", e))?;
        let order = get_delivery_order(&conn, Some(delivery_id))?;

        let server = Server::http("0.0.0.0:0")
            .map_err(|e| format!("Failed to start LAN mobile upload server: {}", e))?;
        let port = server
            .server_addr()
            .to_ip()
            .map(|a| a.port())
            .ok_or_else(|| "Unable to inspect bound LAN server port".to_string())?;

        let lan_ip = local_ip_address::local_ip()
            .map(|ip| ip.to_string())
            .unwrap_or_else(|_| "127.0.0.1".to_string());

        let token = Uuid::new_v4().simple().to_string();
        let expires_at = (Utc::now() + ChronoDuration::minutes(15)).to_rfc3339();
        let upload_url = format!("http://{}:{}/upload/{}", lan_ip, port, token);

        let shutdown = Arc::new(AtomicBool::new(false));
        {
            let mut flag_guard = self
                .shutdown_flag
                .lock()
                .map_err(|_| "Mobile upload lock poisoned".to_string())?;
            *flag_guard = Some(shutdown.clone());
        }
        {
            let mut tok_guard = self
                .active_token
                .lock()
                .map_err(|_| "Mobile upload token lock poisoned".to_string())?;
            *tok_guard = Some(token.clone());
        }

        let session = MobileUploadSession {
            token: token.clone(),
            delivery_id: order.id.clone(),
            po_number: order.po_number.clone(),
            supplier_name: order.supplier_name.clone(),
            upload_url,
            expires_at,
        };

        let po_number = order.po_number.clone();
        let supplier_name = order.supplier_name.clone();
        let del_id = order.id.clone();

        thread::spawn(move || {
            run_server_loop(
                server,
                shutdown,
                token,
                del_id,
                po_number,
                supplier_name,
                db_path,
                move |evt| {
                    let _ = app.emit("mobile-upload-received", evt);
                },
            );
        });

        Ok(session)
    }

    pub fn start_live_session(
        &self,
        app: AppHandle,
        delivery_id: &str,
        po_number: &str,
        supplier_name: &str,
    ) -> Result<MobileUploadSession, String> {
        self.stop_session();

        let server = Server::http("0.0.0.0:0")
            .map_err(|e| format!("Failed to start LAN mobile upload server: {}", e))?;
        let port = server
            .server_addr()
            .to_ip()
            .map(|a| a.port())
            .ok_or_else(|| "Unable to inspect bound LAN server port".to_string())?;

        let lan_ip = local_ip_address::local_ip()
            .map(|ip| ip.to_string())
            .unwrap_or_else(|_| "127.0.0.1".to_string());

        let token = Uuid::new_v4().simple().to_string();
        let expires_at = (Utc::now() + ChronoDuration::minutes(15)).to_rfc3339();
        let upload_url = format!("http://{}:{}/upload/{}", lan_ip, port, token);

        let shutdown = Arc::new(AtomicBool::new(false));
        {
            let mut flag_guard = self
                .shutdown_flag
                .lock()
                .map_err(|_| "Mobile upload lock poisoned".to_string())?;
            *flag_guard = Some(shutdown.clone());
        }
        {
            let mut tok_guard = self
                .active_token
                .lock()
                .map_err(|_| "Mobile upload token lock poisoned".to_string())?;
            *tok_guard = Some(token.clone());
        }

        let session = MobileUploadSession {
            token: token.clone(),
            delivery_id: delivery_id.to_string(),
            po_number: po_number.to_string(),
            supplier_name: supplier_name.to_string(),
            upload_url,
            expires_at,
        };

        let po_copy = po_number.to_string();
        let supplier_copy = supplier_name.to_string();
        let del_id = delivery_id.to_string();

        thread::spawn(move || {
            let expected_path = format!("/upload/{}", token);
            while !shutdown.load(Ordering::SeqCst) {
                match server.recv_timeout(Duration::from_millis(250)) {
                    Ok(Some(mut req)) => {
                        let path = req.url().split('?').next().unwrap_or("");
                        if path != expected_path {
                            let resp = Response::from_string("Upload link expired or invalid.")
                                .with_status_code(StatusCode(404));
                            let _ = req.respond(resp);
                            continue;
                        }
                        match *req.method() {
                            Method::Get => {
                                let html =
                                    build_mobile_upload_html(&token, &po_copy, &supplier_copy);
                                let mut resp =
                                    Response::from_string(html).with_status_code(StatusCode(200));
                                if let Ok(header) =
                                    Header::from_bytes("Content-Type", "text/html; charset=utf-8")
                                {
                                    resp.add_header(header);
                                }
                                let _ = req.respond(resp);
                            }
                            Method::Post => {
                                let max_body = (MAX_ATTACHMENT_BYTES as usize) * 2;
                                let mut body = Vec::new();
                                let upload_res = req
                                    .as_reader()
                                    .take(max_body as u64)
                                    .read_to_end(&mut body)
                                    .map_err(|e| format!("Failed reading upload body: {e}"))
                                    .and_then(|_| {
                                        serde_json::from_slice::<MobileUploadPayload>(&body)
                                            .map_err(|_| {
                                                "Invalid upload payload format.".to_string()
                                            })
                                    })
                                    .and_then(|payload| {
                                        if !is_allowed_attachment_mime(&payload.mime_type) {
                                            return Err(
                                                "Only PDF, PNG, JPG, or WebP files are allowed."
                                                    .to_string(),
                                            );
                                        }
                                        let raw_b64 = payload
                                            .base64_data
                                            .split(',')
                                            .next_back()
                                            .unwrap_or(&payload.base64_data);
                                        let decoded = base64::engine::general_purpose::STANDARD
                                            .decode(raw_b64.trim())
                                            .map_err(|_| {
                                                "Unable to decode uploaded file bytes.".to_string()
                                            })?;
                                        let size_bytes = decoded.len() as i64;
                                        if size_bytes <= 0 || size_bytes > MAX_ATTACHMENT_BYTES {
                                            return Err("File must be between 1 byte and 10 MB."
                                                .to_string());
                                        }
                                        let mime_clean =
                                            payload.mime_type.trim().to_ascii_lowercase();
                                        let api_path = format!(
                                            "/api/v1/deliveries/{}/files",
                                            urlencoding::encode(&del_id)
                                        );
                                        let pos_state = app.state::<PosState>();
                                        tauri::async_runtime::block_on(pos_state.request_multipart(
                                            &api_path,
                                            decoded,
                                            payload.file_name,
                                            mime_clean,
                                            vec![(
                                                "caption".to_string(),
                                                "Uploaded via POS LAN Mobile QR".to_string(),
                                            )],
                                        ))
                                        .map_err(|e| e.message)
                                    });

                                match upload_res {
                                    Ok(file_val) => {
                                        let _ = app.emit(
                                            "mobile-delivery-upload-received",
                                            serde_json::json!({
                                                "token": token,
                                                "deliveryId": del_id,
                                                "file": file_val,
                                            }),
                                        );
                                        let ok_body = serde_json::json!({
                                            "ok": true,
                                            "file": file_val,
                                        })
                                        .to_string();
                                        let mut resp = Response::from_string(ok_body)
                                            .with_status_code(StatusCode(200));
                                        if let Ok(header) =
                                            Header::from_bytes("Content-Type", "application/json")
                                        {
                                            resp.add_header(header);
                                        }
                                        let _ = req.respond(resp);
                                    }
                                    Err(msg) => {
                                        let err_body = serde_json::json!({
                                            "ok": false,
                                            "error": msg,
                                        })
                                        .to_string();
                                        let mut resp = Response::from_string(err_body)
                                            .with_status_code(StatusCode(400));
                                        if let Ok(header) =
                                            Header::from_bytes("Content-Type", "application/json")
                                        {
                                            resp.add_header(header);
                                        }
                                        let _ = req.respond(resp);
                                    }
                                }
                            }
                            _ => {
                                let resp = Response::from_string("Method Not Allowed")
                                    .with_status_code(StatusCode(405));
                                let _ = req.respond(resp);
                            }
                        }
                    }
                    Ok(None) => continue,
                    Err(_) => break,
                }
            }
        });

        Ok(session)
    }
}

#[allow(clippy::too_many_arguments)]
fn run_server_loop<F>(
    server: Server,
    shutdown: Arc<AtomicBool>,
    token: String,
    delivery_id: String,
    po_number: String,
    supplier_name: String,
    db_path: PathBuf,
    on_received: F,
) where
    F: Fn(MobileUploadReceivedEvent) + Send + 'static,
{
    let expected_path = format!("/upload/{}", token);
    while !shutdown.load(Ordering::SeqCst) {
        match server.recv_timeout(Duration::from_millis(250)) {
            Ok(Some(mut req)) => {
                let path = req.url().split('?').next().unwrap_or("");
                if path != expected_path {
                    let resp = Response::from_string("Upload link expired or invalid.")
                        .with_status_code(StatusCode(404));
                    let _ = req.respond(resp);
                    continue;
                }

                match *req.method() {
                    Method::Get => {
                        let html = build_mobile_upload_html(&token, &po_number, &supplier_name);
                        let mut resp =
                            Response::from_string(html).with_status_code(StatusCode(200));
                        if let Ok(header) =
                            Header::from_bytes("Content-Type", "text/html; charset=utf-8")
                        {
                            resp.add_header(header);
                        }
                        let _ = req.respond(resp);
                    }
                    Method::Post => {
                        let result = handle_mobile_post(&mut req, &db_path, &delivery_id);
                        match result {
                            Ok(attachment) => {
                                let body = serde_json::json!({
                                    "ok": true,
                                    "attachment": attachment,
                                })
                                .to_string();
                                on_received(MobileUploadReceivedEvent {
                                    token: token.clone(),
                                    attachment,
                                });
                                let mut resp =
                                    Response::from_string(body).with_status_code(StatusCode(200));
                                if let Ok(header) =
                                    Header::from_bytes("Content-Type", "application/json")
                                {
                                    resp.add_header(header);
                                }
                                let _ = req.respond(resp);
                            }
                            Err(msg) => {
                                let body =
                                    serde_json::json!({ "ok": false, "error": msg }).to_string();
                                let mut resp =
                                    Response::from_string(body).with_status_code(StatusCode(400));
                                if let Ok(header) =
                                    Header::from_bytes("Content-Type", "application/json")
                                {
                                    resp.add_header(header);
                                }
                                let _ = req.respond(resp);
                            }
                        }
                    }
                    _ => {
                        let resp = Response::from_string("Method Not Allowed")
                            .with_status_code(StatusCode(405));
                        let _ = req.respond(resp);
                    }
                }
            }
            Ok(None) => continue,
            Err(_) => break,
        }
    }
}

fn handle_mobile_post(
    req: &mut tiny_http::Request,
    db_path: &Path,
    delivery_id: &str,
) -> Result<DeliveryAttachment, String> {
    let max_body = (MAX_ATTACHMENT_BYTES as usize) * 2;
    let mut body = Vec::new();
    req.as_reader()
        .take(max_body as u64)
        .read_to_end(&mut body)
        .map_err(|e| format!("Failed reading upload body: {}", e))?;

    let payload: MobileUploadPayload =
        serde_json::from_slice(&body).map_err(|_| "Invalid upload payload format.".to_string())?;

    if !is_allowed_attachment_mime(&payload.mime_type) {
        return Err("Only PDF, PNG, JPG, or WebP files are allowed.".to_string());
    }

    let raw_b64 = payload
        .base64_data
        .split(',')
        .next_back()
        .unwrap_or(&payload.base64_data);
    let decoded = base64::engine::general_purpose::STANDARD
        .decode(raw_b64.trim())
        .map_err(|_| "Unable to decode uploaded file bytes.".to_string())?;

    let size_bytes = decoded.len() as i64;
    if size_bytes <= 0 || size_bytes > MAX_ATTACHMENT_BYTES {
        return Err("File must be between 1 byte and 10 MB.".to_string());
    }

    let mime_clean = payload.mime_type.trim().to_ascii_lowercase();
    let data_url = format!("data:{};base64,{}", mime_clean, raw_b64.trim());

    let conn = Connection::open(db_path)
        .map_err(|e| format!("Failed to open SQLite for attachment insert: {}", e))?;
    add_delivery_attachment(
        &conn,
        &NewDeliveryAttachmentRequest {
            delivery_id: delivery_id.to_string(),
            file_name: payload.file_name,
            mime_type: mime_clean,
            size_bytes,
            data_url,
            source: "android-qr".to_string(),
        },
    )
}

fn escape_html(raw: &str) -> String {
    raw.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

pub fn build_mobile_upload_html(token: &str, po_number: &str, supplier_name: &str) -> String {
    let po_escaped = escape_html(po_number);
    let supplier_escaped = escape_html(supplier_name);
    let token_escaped = escape_html(token);
    format!(
        r#"<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Scace POS · Upload Delivery Document</title>
  <style>
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f5f7fa; color: #0f172a;
    }}
    .card {{
      max-width: 440px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0;
      border-radius: 10px; padding: 20px;
    }}
    h1 {{ font-size: 18px; margin: 0 0 6px; }}
    .meta {{ font-size: 13px; color: #475569; margin: 0 0 18px; }}
    .btn {{
      display: flex; align-items: center; justify-content: center; width: 100%; min-height: 48px;
      border-radius: 8px; font-size: 15px; font-weight: 600; cursor: pointer; border: 1px solid #cbd5e1;
      background: #fff; color: #0f172a; margin-bottom: 12px;
    }}
    .btn-primary {{ background: #2563eb; border-color: #2563eb; color: #fff; }}
    .btn:disabled {{ opacity: 0.55; cursor: not-allowed; }}
    input[type=file] {{ display: none; }}
    .status {{ font-size: 13px; padding: 10px 12px; border-radius: 8px; display: none; margin-top: 8px; }}
    .status.ok {{ display: block; background: #dcfce7; color: #166534; }}
    .status.err {{ display: block; background: #fee2e2; color: #991b1b; }}
    .status.info {{ display: block; background: #e0f2fe; color: #075985; }}
  </style>
</head>
<body>
  <div class="card">
    <h1>Attach Delivery Document</h1>
    <p class="meta">PO: <strong>{po}</strong> &middot; {supplier}</p>
    <label class="btn btn-primary" for="cameraInput">Take Photo with Camera</label>
    <input id="cameraInput" type="file" accept="image/*" capture="environment" />
    <label class="btn" for="fileInput">Choose PDF or Image from Phone</label>
    <input id="fileInput" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" />
    <div id="status" class="status"></div>
  </div>
  <script>
    const statusEl = document.getElementById('status');
    function show(type, text) {{
      statusEl.className = 'status ' + type;
      statusEl.textContent = text;
    }}
    async function uploadFile(file) {{
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) {{
        show('err', 'File exceeds 10 MB limit.');
        return;
      }}
      show('info', 'Uploading ' + file.name + '...');
      const reader = new FileReader();
      reader.onload = async () => {{
        try {{
          const dataUrl = String(reader.result || '');
          const base64Data = dataUrl.split(',')[1] || '';
          const res = await fetch('/upload/{token}', {{
            method: 'POST',
            headers: {{ 'Content-Type': 'application/json' }},
            body: JSON.stringify({{
              fileName: file.name,
              mimeType: file.type || 'image/jpeg',
              base64Data
            }})
          }});
          const json = await res.json();
          if (!res.ok || !json.ok) {{
            show('err', json.error || 'Upload failed.');
            return;
          }}
          show('ok', 'Sent ' + file.name + ' to Scace POS.');
        }} catch (err) {{
          show('err', 'Network error uploading to terminal.');
        }}
      }};
      reader.readAsDataURL(file);
    }}
    document.getElementById('cameraInput').addEventListener('change', (e) => uploadFile(e.target.files[0]));
    document.getElementById('fileInput').addEventListener('change', (e) => uploadFile(e.target.files[0]));
  </script>
</body>
</html>"#,
        po = po_escaped,
        supplier = supplier_escaped,
        token = token_escaped
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;
    use std::io::Write;
    use std::net::TcpStream;

    #[test]
    fn builds_escaped_mobile_upload_html() {
        let html = build_mobile_upload_html("tok123", "PO-2026-0842", "Apex & <Co>");
        assert!(html.contains("PO-2026-0842"));
        assert!(html.contains("Apex &amp; &lt;Co&gt;"));
        assert!(html.contains("/upload/tok123"));
        assert!(html.contains("capture=\"environment\""));
    }

    #[test]
    fn lan_server_accepts_get_and_post_upload() {
        let temp_dir = std::env::temp_dir();
        let db_path = temp_dir.join(format!("scace_test_{}.db", Uuid::new_v4().simple()));
        let conn = Connection::open(&db_path).unwrap();
        db::init_database(&conn).unwrap();
        drop(conn);

        let server = Server::http("127.0.0.1:0").unwrap();
        let port = server.server_addr().to_ip().unwrap().port();
        let shutdown = Arc::new(AtomicBool::new(false));
        let shutdown_clone = shutdown.clone();
        let db_path_clone = db_path.clone();
        let received = Arc::new(Mutex::new(Vec::<String>::new()));
        let received_clone = received.clone();

        let handle = thread::spawn(move || {
            run_server_loop(
                server,
                shutdown_clone,
                "abc123".to_string(),
                "del-1".to_string(),
                "PO-2026-0842".to_string(),
                "Apex Industrial Supply".to_string(),
                db_path_clone,
                move |evt| {
                    let mut guard = received_clone.lock().unwrap();
                    guard.push(evt.attachment.file_name);
                },
            );
        });

        let payload = serde_json::json!({
            "fileName": "damage_photo.png",
            "mimeType": "image/png",
            "base64Data": base64::engine::general_purpose::STANDARD.encode(b"fake-png-bytes")
        })
        .to_string();

        let mut stream = TcpStream::connect(format!("127.0.0.1:{}", port)).unwrap();
        let req = format!(
            "POST /upload/abc123 HTTP/1.1\r\nHost: localhost\r\n\
             Content-Type: application/json\r\nContent-Length: {}\r\n\
             Connection: close\r\n\r\n{}",
            payload.len(),
            payload
        );
        stream.write_all(req.as_bytes()).unwrap();
        let mut resp_str = String::new();
        stream.read_to_string(&mut resp_str).unwrap();
        assert!(resp_str.contains("200 OK"));
        assert!(resp_str.contains("damage_photo.png"));

        shutdown.store(true, Ordering::SeqCst);
        let _ = handle.join();
        let _ = std::fs::remove_file(&db_path);
        assert_eq!(
            *received.lock().unwrap(),
            vec!["damage_photo.png".to_string()]
        );
    }
}
