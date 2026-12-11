use crate::models::{HardwareActionResult, Receipt, TerminalSettings, ZReportSummary};
use std::io::Write;
use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

const ESC: u8 = 0x1B;
const GS: u8 = 0x1D;

pub fn sanitize_escpos_text(text: &str) -> String {
    text.chars()
        .map(|ch| match ch {
            '\u{2018}' | '\u{2019}' => '\'',
            '\u{201C}' | '\u{201D}' => '"',
            '\u{2013}' | '\u{2014}' => '-',
            '\u{00D7}' => 'x',
            '\u{00B7}' => '-',
            '\n' | '\r' => '\n',
            c if c.is_ascii() && (c as u8) >= 0x20 && (c as u8) <= 0x7E => c,
            _ => '?',
        })
        .collect()
}

pub fn wrap_escpos_text(text: &str, max_cols: usize) -> Vec<String> {
    let width = max_cols.max(8);
    let clean = sanitize_escpos_text(text);
    let mut lines: Vec<String> = Vec::new();

    for para in clean.split('\n') {
        let words: Vec<&str> = para.split_whitespace().collect();
        if words.is_empty() {
            continue;
        }
        let mut current = String::new();
        for word in words {
            if word.len() > width {
                if !current.is_empty() {
                    lines.push(std::mem::take(&mut current));
                }
                let mut idx = 0;
                while idx < word.len() {
                    let end = (idx + width).min(word.len());
                    lines.push(word[idx..end].to_string());
                    idx = end;
                }
                continue;
            }
            if current.is_empty() {
                current.push_str(word);
            } else if current.len() + 1 + word.len() <= width {
                current.push(' ');
                current.push_str(word);
            } else {
                lines.push(std::mem::take(&mut current));
                current.push_str(word);
            }
        }
        if !current.is_empty() {
            lines.push(current);
        }
    }
    lines
}

fn format_pair(left: &str, right: &str, cols: usize) -> String {
    let safe_left = sanitize_escpos_text(left);
    let safe_right = sanitize_escpos_text(right);
    let left_len = safe_left.len();
    let right_len = safe_right.len();
    if left_len + right_len + 1 > cols {
        let max_left = cols.saturating_sub(right_len + 1).max(4);
        let trimmed: String = safe_left.chars().take(max_left).collect();
        let gap = cols.saturating_sub(trimmed.len() + right_len).max(1);
        format!("{}{}{}\n", trimmed, " ".repeat(gap), safe_right)
    } else {
        let gap = cols - left_len - right_len;
        format!("{}{}{}\n", safe_left, " ".repeat(gap), safe_right)
    }
}

fn push_wrapped(buf: &mut Vec<u8>, text: &str, cols: usize, indent: &str) {
    let inner_width = cols.saturating_sub(indent.len()).max(8);
    for line in wrap_escpos_text(text, inner_width) {
        buf.extend_from_slice(format!("{}{}\n", indent, line).as_bytes());
    }
}

fn push_code128_barcode(buf: &mut Vec<u8>, raw_code: &str) {
    let clean: String = sanitize_escpos_text(raw_code)
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
        .take(24)
        .collect();
    let code_body = if clean.is_empty() {
        "POS".to_string()
    } else {
        clean
    };
    let payload = format!("{{B{}", code_body);
    let payload_bytes = payload.as_bytes();
    buf.extend_from_slice(&[GS, b'h', 56]);
    buf.extend_from_slice(&[GS, b'w', 2]);
    buf.extend_from_slice(&[GS, b'H', 2]);
    buf.extend_from_slice(&[GS, b'k', 73, payload_bytes.len() as u8]);
    buf.extend_from_slice(payload_bytes);
    buf.extend_from_slice(b"\n");
}

fn push_qr_code(buf: &mut Vec<u8>, content: &str) {
    let clean = sanitize_escpos_text(content);
    let data = clean.as_bytes();
    let total_len = data.len() + 3;
    let p_l = (total_len & 0xFF) as u8;
    let p_h = ((total_len >> 8) & 0xFF) as u8;

    buf.extend_from_slice(&[GS, b'(', b'k', 4, 0, 49, 65, 50, 0]);
    buf.extend_from_slice(&[GS, b'(', b'k', 3, 0, 49, 67, 5]);
    buf.extend_from_slice(&[GS, b'(', b'k', 3, 0, 49, 69, 49]);
    buf.extend_from_slice(&[GS, b'(', b'k', p_l, p_h, 49, 80, 48]);
    buf.extend_from_slice(data);
    buf.extend_from_slice(&[GS, b'(', b'k', 3, 0, 49, 81, 48]);
    buf.extend_from_slice(b"\n");
}

pub fn build_receipt_escpos_bytes(receipt: &Receipt, settings: &TerminalSettings) -> Vec<u8> {
    let cols = if settings.receipt_paper_width == "58mm" {
        32
    } else {
        42
    };
    let divider = format!("{}\n", "-".repeat(cols));
    let business_name = if settings.receipt_business_name.trim().is_empty() {
        "SCACE POS"
    } else {
        settings.receipt_business_name.trim()
    };

    let mut buf: Vec<u8> = Vec::new();
    buf.extend_from_slice(&[ESC, b'@']);
    buf.extend_from_slice(&[ESC, b'a', 1]);
    buf.extend_from_slice(&[ESC, b'E', 1]);
    buf.extend_from_slice(&[GS, b'!', 0x11]);
    push_wrapped(&mut buf, business_name, cols, "");
    buf.extend_from_slice(&[GS, b'!', 0x00]);
    buf.extend_from_slice(&[ESC, b'E', 0]);

    if !settings.receipt_header_subtitle.trim().is_empty() {
        push_wrapped(&mut buf, settings.receipt_header_subtitle.trim(), cols, "");
    }
    if !settings.receipt_address_line.trim().is_empty() {
        push_wrapped(&mut buf, settings.receipt_address_line.trim(), cols, "");
    }
    if !settings.receipt_phone.trim().is_empty() {
        push_wrapped(
            &mut buf,
            &format!("Tel: {}", settings.receipt_phone.trim()),
            cols,
            "",
        );
    }
    if !settings.receipt_tax_pin.trim().is_empty() {
        push_wrapped(&mut buf, settings.receipt_tax_pin.trim(), cols, "");
    }

    push_wrapped(
        &mut buf,
        &format!(
            "{} - {}",
            settings.branch_location, settings.register_number
        ),
        cols,
        "",
    );
    push_wrapped(
        &mut buf,
        &format!("Receipt {}  {}", receipt.receipt_number, receipt.time_label),
        cols,
        "",
    );

    if settings.receipt_show_cashier {
        push_wrapped(
            &mut buf,
            &format!("Cashier: {}", receipt.cashier_name),
            cols,
            "",
        );
    }
    if settings.receipt_show_customer {
        push_wrapped(
            &mut buf,
            &format!("Customer: {}", receipt.customer_name),
            cols,
            "",
        );
    }

    buf.extend_from_slice(&[ESC, b'a', 0]);
    buf.extend_from_slice(divider.as_bytes());

    for item in &receipt.items {
        push_wrapped(&mut buf, &item.name, cols, "");
        if let Some(variant_label) = &item.variant_label {
            if !variant_label.trim().is_empty() {
                push_wrapped(
                    &mut buf,
                    &format!("Variant: {}", variant_label.trim()),
                    cols,
                    "  ",
                );
            }
        }
        for addon in &item.addons {
            buf.extend_from_slice(
                format_pair(
                    &format!("  + {}", addon.name),
                    &format!("Ksh {:.2}", addon.price),
                    cols,
                )
                .as_bytes(),
            );
        }
        let qty_price = format!("  {} x {:.2}", item.quantity, item.unit_price);
        let total = format!("Ksh {:.2}", item.line_total);
        buf.extend_from_slice(format_pair(&qty_price, &total, cols).as_bytes());
    }

    buf.extend_from_slice(divider.as_bytes());
    if settings.receipt_show_tax_breakdown {
        let sub_val = format!("Ksh {:.2}", receipt.subtotal);
        buf.extend_from_slice(format_pair("Subtotal", &sub_val, cols).as_bytes());
        if receipt.discount_amount > 0.0 {
            let disc_val = format!("-Ksh {:.2}", receipt.discount_amount);
            buf.extend_from_slice(format_pair("Discount", &disc_val, cols).as_bytes());
        }
        let tax_val = format!("Ksh {:.2}", receipt.tax_amount);
        buf.extend_from_slice(format_pair("Sales Tax", &tax_val, cols).as_bytes());
    }

    buf.extend_from_slice(&[ESC, b'E', 1]);
    let total_val = format!("Ksh {:.2}", receipt.total_amount);
    buf.extend_from_slice(format_pair("TOTAL", &total_val, cols).as_bytes());
    buf.extend_from_slice(&[ESC, b'E', 0]);

    buf.extend_from_slice(format_pair("Tender", &receipt.tender_method, cols).as_bytes());
    let tendered_val = format!("Ksh {:.2}", receipt.amount_tendered);
    buf.extend_from_slice(format_pair("Amount Tendered", &tendered_val, cols).as_bytes());
    if receipt.change_due > 0.0 {
        let change_val = format!("Ksh {:.2}", receipt.change_due);
        buf.extend_from_slice(format_pair("Change Due", &change_val, cols).as_bytes());
    }
    if let Some(phone) = &receipt.mpesa_phone {
        push_wrapped(&mut buf, &format!("Mobile Ref: {}", phone), cols, "");
    }
    if let Some(code) = &receipt.payment_code {
        push_wrapped(&mut buf, &format!("Payment Code: {}", code), cols, "");
    }

    buf.extend_from_slice(&[ESC, b'a', 1]);
    if settings.receipt_show_barcode {
        let code = receipt.receipt_number.trim_start_matches('#');
        buf.extend_from_slice(b"\n");
        push_code128_barcode(&mut buf, code);
    }
    if settings.receipt_show_qr_code {
        let verify_url = format!(
            "https://verify.scace-pos.local/r/{}",
            receipt.receipt_number
        );
        push_qr_code(&mut buf, &verify_url);
        buf.extend_from_slice(b"Scan for e-Receipt\n");
    }

    let footer_msg = if settings.receipt_footer_message.trim().is_empty() {
        "Thank you for your business"
    } else {
        settings.receipt_footer_message.trim()
    };
    buf.extend_from_slice(b"\n");
    push_wrapped(&mut buf, footer_msg, cols, "");
    if !settings.receipt_promo_line.trim().is_empty() {
        push_wrapped(&mut buf, settings.receipt_promo_line.trim(), cols, "");
    }
    buf.extend_from_slice(b"Powered by Scace POS\n\n\n\n");
    buf.extend_from_slice(&[GS, b'V', 66, 0]);
    buf
}

pub fn build_z_report_escpos_bytes(report: &ZReportSummary, paper_width: &str) -> Vec<u8> {
    let cols = if paper_width == "58mm" { 32 } else { 42 };
    let divider = format!("{}\n", "-".repeat(cols));
    let mut buf: Vec<u8> = Vec::new();
    buf.extend_from_slice(&[ESC, b'@', ESC, b'a', 1, ESC, b'E', 1]);
    buf.extend_from_slice(b"SCACE POS - SHIFT Z-REPORT\n");
    buf.extend_from_slice(&[ESC, b'E', 0]);
    push_wrapped(
        &mut buf,
        &format!("{} / {}", report.branch_name, report.register_name),
        cols,
        "",
    );
    push_wrapped(
        &mut buf,
        &format!("Shift: {}  Opened: {}", report.shift_id, report.opened_at),
        cols,
        "",
    );
    push_wrapped(
        &mut buf,
        &format!("Cashier: {}", report.cashier_name),
        cols,
        "",
    );
    buf.extend_from_slice(&[ESC, b'a', 0]);
    buf.extend_from_slice(divider.as_bytes());
    buf.extend_from_slice(
        format_pair("Sales Count", &report.total_sales_count.to_string(), cols).as_bytes(),
    );
    buf.extend_from_slice(
        format_pair("Refunds", &report.refunded_count.to_string(), cols).as_bytes(),
    );
    buf.extend_from_slice(
        format_pair(
            "Mobile Total",
            &format!("Ksh {:.2}", report.mpesa_total),
            cols,
        )
        .as_bytes(),
    );
    buf.extend_from_slice(
        format_pair("Cash Total", &format!("Ksh {:.2}", report.cash_total), cols).as_bytes(),
    );
    buf.extend_from_slice(divider.as_bytes());
    buf.extend_from_slice(&[ESC, b'E', 1]);
    let gross_val = format!("Ksh {:.2}", report.gross_sales);
    buf.extend_from_slice(format_pair("GROSS SALES", &gross_val, cols).as_bytes());
    buf.extend_from_slice(
        format_pair(
            "EXPECTED DRAWER",
            &format!("Ksh {:.2}", report.expected_drawer_balance),
            cols,
        )
        .as_bytes(),
    );
    buf.extend_from_slice(&[ESC, b'E', 0]);
    buf.extend_from_slice(b"\n\n\n\n");
    buf.extend_from_slice(&[GS, b'V', 66, 0]);
    buf
}

pub fn build_diagnostics_escpos_bytes(settings: &TerminalSettings) -> Vec<u8> {
    use crate::models::{ReceiptItem, SelectedAddon};
    let cols = if settings.receipt_paper_width == "58mm" {
        32
    } else {
        42
    };
    let ruler: String = (0..cols)
        .map(|i| std::char::from_digit(((i + 1) % 10) as u32, 10).unwrap_or('0'))
        .collect();
    let sample = Receipt {
        id: "diag-sample".to_string(),
        receipt_number: "#POS-TEST".to_string(),
        created_at: "2026-12-10T08:00:00Z".to_string(),
        time_label: "TEST".to_string(),
        customer_name: "Diagnostics Check".to_string(),
        item_count: 1,
        items: vec![ReceiptItem {
            line_key: Some("p-06::v-p06-lte::add-p06-cradle".to_string()),
            product_id: "p-06".to_string(),
            sku: "SKU-1042-LT".to_string(),
            name: "Handheld Rugged POS Terminal".to_string(),
            variant_id: Some("v-p06-lte".to_string()),
            variant_label: Some("4G LTE + Dual SIM · 64GB".to_string()),
            base_unit_price: Some(495.0),
            addons: vec![SelectedAddon {
                addon_id: "add-p06-cradle".to_string(),
                name: "Charging Dock".to_string(),
                price: 58.0,
            }],
            unit_price: 553.0,
            quantity: 1,
            line_total: 553.0,
        }],
        tender_method: "Cash".to_string(),
        subtotal: 553.0,
        discount_amount: 0.0,
        tax_amount: 0.0,
        total_amount: 553.0,
        amount_tendered: 553.0,
        change_due: 0.0,
        mpesa_phone: None,
        payment_code: None,
        status: "Paid".to_string(),
        cashier_name: "Thermal Test".to_string(),
    };
    let mut out = Vec::new();
    out.extend_from_slice(&[ESC, b'@']);
    out.extend_from_slice(
        format!(
            "WIDTH {} ({} COLS)\n{}\n",
            settings.receipt_paper_width, cols, ruler
        )
        .as_bytes(),
    );
    out.extend_from_slice(&build_receipt_escpos_bytes(&sample, settings));
    out
}

pub fn build_drawer_kick_bytes() -> Vec<u8> {
    vec![ESC, b'p', 0, 25, 250]
}

pub fn dispatch_escpos_bytes(bytes: &[u8], settings: &TerminalSettings) -> HardwareActionResult {
    match settings.printer_type.as_str() {
        "serial" => {
            if settings.printer_target.trim().is_empty() {
                return HardwareActionResult {
                    ok: false,
                    message: "No serial printer port configured in Terminal Settings".to_string(),
                    fallback_to_browser: true,
                    job_id: None,
                };
            }
            match serialport::new(&settings.printer_target, settings.printer_baud)
                .timeout(Duration::from_millis(1200))
                .open()
            {
                Ok(mut port) => match port.write_all(bytes).and_then(|_| port.flush()) {
                    Ok(_) => HardwareActionResult {
                        ok: true,
                        message: format!(
                            "Dispatched {} bytes to serial printer {}",
                            bytes.len(),
                            settings.printer_target
                        ),
                        fallback_to_browser: false,
                        job_id: None,
                    },
                    Err(e) => HardwareActionResult {
                        ok: false,
                        message: format!(
                            "Serial write failed ({}): {}",
                            settings.printer_target, e
                        ),
                        fallback_to_browser: true,
                        job_id: None,
                    },
                },
                Err(e) => {
                    let port_name = &settings.printer_target;
                    HardwareActionResult {
                        ok: false,
                        message: format!("Serial port {} unavailable: {}", port_name, e),
                        fallback_to_browser: true,
                        job_id: None,
                    }
                }
            }
        }
        "tcp" => {
            let target = settings.printer_target.trim();
            if target.is_empty() {
                return HardwareActionResult {
                    ok: false,
                    message: "No TCP ESC/POS printer IP:Port configured".to_string(),
                    fallback_to_browser: true,
                    job_id: None,
                };
            }
            match target.to_socket_addrs().ok().and_then(|mut it| it.next()) {
                Some(addr) => {
                    match TcpStream::connect_timeout(&addr, Duration::from_millis(1000)) {
                        Ok(mut stream) => {
                            let _ = stream.set_write_timeout(Some(Duration::from_millis(1200)));
                            match stream.write_all(bytes).and_then(|_| stream.flush()) {
                                Ok(_) => HardwareActionResult {
                                    ok: true,
                                    message: format!(
                                        "Sent {} ESC/POS bytes to {}",
                                        bytes.len(),
                                        target
                                    ),
                                    fallback_to_browser: false,
                                    job_id: None,
                                },
                                Err(e) => HardwareActionResult {
                                    ok: false,
                                    message: format!("TCP printer write failed: {}", e),
                                    fallback_to_browser: true,
                                    job_id: None,
                                },
                            }
                        }
                        Err(e) => HardwareActionResult {
                            ok: false,
                            message: format!("Printer at {} offline ({})", target, e),
                            fallback_to_browser: true,
                            job_id: None,
                        },
                    }
                }
                None => HardwareActionResult {
                    ok: false,
                    message: format!("Invalid TCP printer address '{}'", target),
                    fallback_to_browser: true,
                    job_id: None,
                },
            }
        }
        _ => HardwareActionResult {
            ok: true,
            message: format!("Generated {} ESC/POS bytes (preview mode)", bytes.len()),
            fallback_to_browser: false,
            job_id: None,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{ReceiptItem, SelectedAddon};

    fn sample_settings() -> TerminalSettings {
        let promo = "Returns accepted within 14 days with original receipt.";
        TerminalSettings {
            branch_location: "BR-04 Chicago".to_string(),
            register_number: "Register #02".to_string(),
            price_list: "Enterprise Tier".to_string(),
            tax_rate: 8.25,
            mpesa_enabled: true,
            mpesa_till: "409281".to_string(),
            emv_card_enabled: false,
            auto_open_drawer: true,
            printer_type: "browser".to_string(),
            printer_name: "Epson TM-T88VII".to_string(),
            printer_target: "127.0.0.1:9100".to_string(),
            printer_baud: 9600,
            scanner_mode: "hid".to_string(),
            scanner_name: "Scanner".to_string(),
            scanner_port: String::new(),
            scanner_baud: 9600,
            auto_print_receipt: true,
            email_digital_receipt: true,
            require_manager_pin_for_refunds: true,
            manager_pin: "999999".to_string(),
            blind_cash_count: false,
            receipt_business_name: "SCACE POS".to_string(),
            receipt_header_subtitle: "Retail & Industrial Supply".to_string(),
            receipt_address_line: "420 West Fulton Market, Chicago".to_string(),
            receipt_phone: "+254 700 409 281".to_string(),
            receipt_tax_pin: "PIN: P051224811A".to_string(),
            receipt_footer_message: "Thank you for your business".to_string(),
            receipt_promo_line: promo.to_string(),
            receipt_paper_width: "80mm".to_string(),
            receipt_show_logo: true,
            receipt_show_cashier: true,
            receipt_show_customer: true,
            receipt_show_tax_breakdown: true,
            receipt_show_barcode: true,
            receipt_show_qr_code: false,
        }
    }

    fn sample_receipt() -> Receipt {
        Receipt {
            id: "r-1".to_string(),
            receipt_number: "#POS-4090".to_string(),
            created_at: "2026-11-27T10:00:00Z".to_string(),
            time_label: "10:00".to_string(),
            customer_name: "Meridian Logistics".to_string(),
            item_count: 1,
            items: vec![ReceiptItem {
                line_key: None,
                product_id: "p-01".to_string(),
                sku: "SKU-4012".to_string(),
                name: "Barcode Scanner X4".to_string(),
                variant_id: Some("v-1".to_string()),
                variant_label: Some("USB + Cradle".to_string()),
                base_unit_price: Some(168.5),
                addons: vec![SelectedAddon {
                    addon_id: "a-1".to_string(),
                    name: "Swap Warranty".to_string(),
                    price: 25.0,
                }],
                unit_price: 193.5,
                quantity: 1,
                line_total: 193.5,
            }],
            tender_method: "M-Pesa STK".to_string(),
            subtotal: 193.5,
            discount_amount: 0.0,
            tax_amount: 15.96,
            total_amount: 209.46,
            amount_tendered: 209.46,
            change_due: 0.0,
            mpesa_phone: None,
            payment_code: None,
            status: "Paid".to_string(),
            cashier_name: "Elena Rostova".to_string(),
        }
    }

    #[test]
    fn builds_receipt_escpos_with_init_and_cut() {
        let bytes = build_receipt_escpos_bytes(&sample_receipt(), &sample_settings());
        assert_eq!(&bytes[0..2], &[ESC, b'@']);
        assert_eq!(&bytes[bytes.len() - 4..], &[GS, b'V', 66, 0]);
        let text = String::from_utf8_lossy(&bytes);
        assert!(text.contains("SCACE POS"));
        assert!(text.contains("#POS-4090"));
        assert!(text.contains("Variant: USB + Cradle"));
        assert!(text.contains("+ Swap Warranty"));
    }

    #[test]
    fn respects_custom_receipt_branding_and_58mm_width() {
        let mut custom = sample_settings();
        custom.receipt_business_name = "VEKTOR DEPOT".to_string();
        custom.receipt_footer_message = "Keep slip for warranty.".to_string();
        custom.receipt_paper_width = "58mm".to_string();
        custom.receipt_show_cashier = false;
        custom.receipt_show_customer = false;
        custom.receipt_show_tax_breakdown = false;

        let bytes = build_receipt_escpos_bytes(&sample_receipt(), &custom);
        let text = String::from_utf8_lossy(&bytes);
        assert!(text.contains("VEKTOR DEPOT"));
        assert!(text.contains("Keep slip for warranty."));
        assert!(text.contains("--------------------------------\n"));
        assert!(!text.contains("Cashier:"));
        assert!(!text.contains("Customer:"));
        assert!(!text.contains("Subtotal"));
    }

    #[test]
    fn builds_drawer_kick_pulse() {
        assert_eq!(build_drawer_kick_bytes(), vec![ESC, b'p', 0, 25, 250]);
    }
}
