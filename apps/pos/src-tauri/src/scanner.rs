use crate::models::{BarcodeScanEvent, SerialPortInfoDto};
use chrono::Utc;
use std::io::Read;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

pub fn list_available_ports() -> Vec<SerialPortInfoDto> {
    match serialport::available_ports() {
        Ok(ports) => ports
            .into_iter()
            .map(|p| {
                let description = match p.port_type {
                    serialport::SerialPortType::UsbPort(info) => {
                        let name = info.product;
                        name.unwrap_or_else(|| "USB Serial Device".to_string())
                    }
                    serialport::SerialPortType::BluetoothPort => "Bluetooth Serial".to_string(),
                    serialport::SerialPortType::PciPort => "PCI Serial".to_string(),
                    serialport::SerialPortType::Unknown => "Serial Port".to_string(),
                };
                SerialPortInfoDto {
                    port_name: p.port_name,
                    description,
                }
            })
            .collect(),
        Err(_) => Vec::new(),
    }
}

pub fn spawn_serial_scanner_listener(
    app: AppHandle,
    port_name: String,
    baud_rate: u32,
    running: Arc<AtomicBool>,
) {
    if port_name.trim().is_empty() {
        return;
    }

    thread::spawn(move || {
        let Ok(mut port) = serialport::new(&port_name, baud_rate)
            .timeout(Duration::from_millis(250))
            .open()
        else {
            return;
        };

        let mut buffer: Vec<u8> = Vec::with_capacity(128);
        let mut chunk = [0u8; 64];

        while running.load(Ordering::Relaxed) {
            match port.read(&mut chunk) {
                Ok(n) if n > 0 => {
                    for &byte in &chunk[..n] {
                        if byte == b'\r' || byte == b'\n' {
                            if !buffer.is_empty() {
                                if let Ok(code) = String::from_utf8(buffer.clone()) {
                                    let trimmed = code.trim().to_string();
                                    if !trimmed.is_empty() {
                                        let payload = BarcodeScanEvent {
                                            code: trimmed,
                                            source: "rust-serial".to_string(),
                                            timestamp: Utc::now().to_rfc3339(),
                                        };
                                        let _ = app.emit("barcode-scanned", payload);
                                    }
                                }
                                buffer.clear();
                            }
                        } else if buffer.len() < 128 {
                            buffer.push(byte);
                        }
                    }
                }
                Ok(_) => {}
                Err(ref e) if e.kind() == std::io::ErrorKind::TimedOut => {}
                Err(_) => {
                    thread::sleep(Duration::from_millis(500));
                }
            }
        }
    });
}
