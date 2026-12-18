use crate::escpos;
use crate::models::*;
use chrono::{Local, Utc};
use rusqlite::{params, Connection};
use uuid::Uuid;

fn round_currency(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

fn corporate_discount_rate(conn: &Connection, customer_name: &str) -> f64 {
    let tier: Option<String> = conn
        .query_row(
            "SELECT price_tier FROM customers WHERE name = ?1 LIMIT 1",
            params![customer_name],
            |r| r.get(0),
        )
        .ok();
    match tier.as_deref() {
        Some("Corporate") | Some("Enterprise") => 0.05,
        _ => match customer_name {
            "Meridian Logistics" | "Northstar Retail Group" | "Kestrel Freight Systems" => 0.05,
            _ => 0.0,
        },
    }
}

pub fn get_settings(conn: &Connection) -> Result<TerminalSettings, String> {
    conn.query_row(
        "SELECT branch_location, register_number, price_list, tax_rate,
                mpesa_enabled, mpesa_till, emv_card_enabled, auto_open_drawer,
                printer_type, printer_name, printer_target, printer_baud,
                scanner_mode, scanner_name, scanner_port, scanner_baud,
                auto_print_receipt, email_digital_receipt,
                require_manager_pin_for_refunds, manager_pin, blind_cash_count,
                receipt_business_name, receipt_header_subtitle, receipt_address_line,
                receipt_phone, receipt_tax_pin, receipt_footer_message,
                receipt_promo_line, receipt_paper_width,
                receipt_show_logo, receipt_show_cashier, receipt_show_customer,
                receipt_show_tax_breakdown, receipt_show_barcode, receipt_show_qr_code
         FROM terminal_settings WHERE id = 1",
        [],
        |row| {
            Ok(TerminalSettings {
                branch_location: row.get(0)?,
                register_number: row.get(1)?,
                price_list: row.get(2)?,
                tax_rate: row.get(3)?,
                mpesa_enabled: row.get::<_, i32>(4)? != 0,
                mpesa_till: row.get(5)?,
                emv_card_enabled: row.get::<_, i32>(6)? != 0,
                auto_open_drawer: row.get::<_, i32>(7)? != 0,
                printer_type: row.get(8)?,
                printer_name: row.get(9)?,
                printer_target: row.get(10)?,
                printer_baud: row.get::<_, i64>(11)? as u32,
                scanner_mode: row.get(12)?,
                scanner_name: row.get(13)?,
                scanner_port: row.get(14)?,
                scanner_baud: row.get::<_, i64>(15)? as u32,
                auto_print_receipt: row.get::<_, i32>(16)? != 0,
                email_digital_receipt: row.get::<_, i32>(17)? != 0,
                require_manager_pin_for_refunds: row.get::<_, i32>(18)? != 0,
                manager_pin: row.get(19)?,
                blind_cash_count: row.get::<_, i32>(20)? != 0,
                receipt_business_name: row.get(21)?,
                receipt_header_subtitle: row.get(22)?,
                receipt_address_line: row.get(23)?,
                receipt_phone: row.get(24)?,
                receipt_tax_pin: row.get(25)?,
                receipt_footer_message: row.get(26)?,
                receipt_promo_line: row.get(27)?,
                receipt_paper_width: row.get(28)?,
                receipt_show_logo: row.get::<_, i32>(29)? != 0,
                receipt_show_cashier: row.get::<_, i32>(30)? != 0,
                receipt_show_customer: row.get::<_, i32>(31)? != 0,
                receipt_show_tax_breakdown: row.get::<_, i32>(32)? != 0,
                receipt_show_barcode: row.get::<_, i32>(33)? != 0,
                receipt_show_qr_code: row.get::<_, i32>(34)? != 0,
            })
        },
    )
    .map_err(|e| format!("Failed to load settings: {}", e))
}

pub fn update_settings(
    conn: &Connection,
    s: &TerminalSettings,
) -> Result<TerminalSettings, String> {
    conn.execute(
        "UPDATE terminal_settings SET
            branch_location = ?1,
            register_number = ?2,
            price_list = ?3,
            tax_rate = ?4,
            mpesa_enabled = ?5,
            mpesa_till = ?6,
            emv_card_enabled = ?7,
            auto_open_drawer = ?8,
            printer_type = ?9,
            printer_name = ?10,
            printer_target = ?11,
            printer_baud = ?12,
            scanner_mode = ?13,
            scanner_name = ?14,
            scanner_port = ?15,
            scanner_baud = ?16,
            auto_print_receipt = ?17,
            email_digital_receipt = ?18,
            require_manager_pin_for_refunds = ?19,
            manager_pin = ?20,
            blind_cash_count = ?21,
            receipt_business_name = ?22,
            receipt_header_subtitle = ?23,
            receipt_address_line = ?24,
            receipt_phone = ?25,
            receipt_tax_pin = ?26,
            receipt_footer_message = ?27,
            receipt_promo_line = ?28,
            receipt_paper_width = ?29,
            receipt_show_logo = ?30,
            receipt_show_cashier = ?31,
            receipt_show_customer = ?32,
            receipt_show_tax_breakdown = ?33,
            receipt_show_barcode = ?34,
            receipt_show_qr_code = ?35
         WHERE id = 1",
        params![
            s.branch_location,
            s.register_number,
            s.price_list,
            s.tax_rate,
            s.mpesa_enabled as i32,
            s.mpesa_till,
            s.emv_card_enabled as i32,
            s.auto_open_drawer as i32,
            s.printer_type,
            s.printer_name,
            s.printer_target,
            s.printer_baud as i64,
            s.scanner_mode,
            s.scanner_name,
            s.scanner_port,
            s.scanner_baud as i64,
            s.auto_print_receipt as i32,
            s.email_digital_receipt as i32,
            s.require_manager_pin_for_refunds as i32,
            s.manager_pin,
            s.blind_cash_count as i32,
            s.receipt_business_name,
            s.receipt_header_subtitle,
            s.receipt_address_line,
            s.receipt_phone,
            s.receipt_tax_pin,
            s.receipt_footer_message,
            s.receipt_promo_line,
            s.receipt_paper_width,
            s.receipt_show_logo as i32,
            s.receipt_show_cashier as i32,
            s.receipt_show_customer as i32,
            s.receipt_show_tax_breakdown as i32,
            s.receipt_show_barcode as i32,
            s.receipt_show_qr_code as i32,
        ],
    )
    .map_err(|e| format!("Failed to update settings: {}", e))?;

    conn.execute(
        "UPDATE shift_session SET branch_name = ?1, register_name = ?2 WHERE id = 1",
        params![s.branch_location, s.register_number],
    )
    .map_err(|e| format!("Failed to sync shift register info: {}", e))?;

    get_settings(conn)
}

pub fn get_shift(conn: &Connection) -> Result<ShiftSession, String> {
    conn.query_row(
        "SELECT shift_id, branch_name, register_name, cashier_name, cashier_email, opened_at, opening_float, status
         FROM shift_session WHERE id = 1",
        [],
        |row| {
            Ok(ShiftSession {
                shift_id: row.get(0)?,
                branch_name: row.get(1)?,
                register_name: row.get(2)?,
                cashier_name: row.get(3)?,
                cashier_email: row.get(4)?,
                opened_at: row.get(5)?,
                opening_float: row.get(6)?,
                status: row.get(7)?,
            })
        },
    )
    .map_err(|e| format!("Failed to load shift session: {}", e))
}

pub fn sign_in(conn: &Connection, req: &AuthRequest) -> Result<AuthResponse, String> {
    let email_trimmed = req.email.trim().to_lowercase();
    let pin = req.password_or_pin.trim();
    if email_trimmed.is_empty() || pin.len() < 4 {
        let msg = "Enter a valid operator email/ID and at least a 4-character PIN or password.";
        return Err(msg.to_string());
    }

    let parts: Vec<&str> = req.branch_register.split('·').map(|s| s.trim()).collect();
    let branch_name = parts.first().copied().unwrap_or("BR-04 Chicago");
    let register_name = parts.get(1).copied().unwrap_or("Register #02");

    let cashier_name = if email_trimmed.contains("elena") {
        "Elena Rostova".to_string()
    } else {
        let local_part = email_trimmed.split('@').next().unwrap_or("Operator");
        local_part
            .split('.')
            .map(|seg| {
                let mut c = seg.chars();
                match c.next() {
                    None => String::new(),
                    Some(first) => first.to_uppercase().collect::<String>() + c.as_str(),
                }
            })
            .collect::<Vec<_>>()
            .join(" ")
    };

    conn.execute(
        "UPDATE shift_session SET branch_name = ?1, register_name = ?2, cashier_name = ?3, cashier_email = ?4, status = 'Open' WHERE id = 1",
        params![branch_name, register_name, cashier_name, req.email.trim()],
    )
    .map_err(|e| format!("Failed to open shift: {}", e))?;

    if req.keep_bound {
        let _ = conn.execute(
            "UPDATE terminal_settings SET branch_location = ?1, register_number = ?2 WHERE id = 1",
            params![branch_name, register_name],
        );
    }

    let shift = get_shift(conn)?;
    Ok(AuthResponse {
        authenticated: true,
        shift,
        message: "Shift unlocked and terminal bound.".to_string(),
    })
}

pub fn lock_terminal(conn: &Connection) -> Result<ShiftSession, String> {
    conn.execute(
        "UPDATE shift_session SET status = 'Locked' WHERE id = 1",
        [],
    )
    .map_err(|e| format!("Failed to lock terminal: {}", e))?;
    get_shift(conn)
}

fn build_cart_line_key(product_id: &str, variant_id: Option<&str>, addon_ids: &[String]) -> String {
    let var_part = variant_id
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("base");
    let mut clean: Vec<String> = addon_ids
        .iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    clean.sort();
    clean.dedup();
    let addon_part = if clean.is_empty() {
        "plain".to_string()
    } else {
        clean.join(",")
    };
    format!("{}::{}::{}", product_id, var_part, addon_part)
}

fn row_to_product(row: &rusqlite::Row<'_>) -> rusqlite::Result<Product> {
    let variants_json: String = row.get(10)?;
    let addons_json: String = row.get(11)?;
    let variants: Vec<ProductVariant> = serde_json::from_str(&variants_json).unwrap_or_default();
    let addons: Vec<ProductAddon> = serde_json::from_str(&addons_json).unwrap_or_default();
    Ok(Product {
        id: row.get(0)?,
        sku: row.get(1)?,
        barcode: row.get(2)?,
        name: row.get(3)?,
        category: row.get(4)?,
        unit_price: row.get(5)?,
        stock_count: row.get(6)?,
        hq_stock: row.get(7)?,
        wh_stock: row.get(8)?,
        is_service: row.get::<_, i32>(9)? != 0,
        variants,
        addons,
    })
}

fn get_product_by_id(conn: &Connection, product_id: &str) -> Result<Product, String> {
    conn.query_row(
        "SELECT id, sku, barcode, name, category, unit_price, stock_count, hq_stock, wh_stock, is_service, variants_json, addons_json
         FROM products WHERE id = ?1",
        params![product_id],
        row_to_product,
    )
    .map_err(|_| "Product not found in branch catalog.".to_string())
}

pub fn list_products(conn: &Connection) -> Result<Vec<Product>, String> {
    let mut stmt = conn
        .prepare("SELECT id, sku, barcode, name, category, unit_price, stock_count, hq_stock, wh_stock, is_service, variants_json, addons_json FROM products ORDER BY id ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], row_to_product)
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for item in rows {
        out.push(item.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

pub fn get_cart(conn: &Connection) -> Result<CartState, String> {
    let (order_number, customer_name): (String, String) = conn
        .query_row(
            "SELECT order_number, customer_name FROM cart_meta WHERE id = 1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .map_err(|e| e.to_string())?;

    let settings = get_settings(conn)?;
    let mut stmt = conn
        .prepare(
            "SELECT line_key, product_id, sku, name, variant_id, variant_label, base_unit_price, addons_json, unit_price, quantity
             FROM cart_items ORDER BY rowid ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            let line_key: String = row.get(0)?;
            let addons_json: String = row.get(7)?;
            let addons: Vec<SelectedAddon> = serde_json::from_str(&addons_json).unwrap_or_default();
            let unit_price: f64 = row.get(8)?;
            let quantity: i32 = row.get(9)?;
            Ok(CartItem {
                line_key: Some(line_key),
                product_id: row.get(1)?,
                sku: row.get(2)?,
                name: row.get(3)?,
                variant_id: row.get(4)?,
                variant_label: row.get(5)?,
                base_unit_price: row.get(6)?,
                addons,
                unit_price,
                quantity,
                line_total: round_currency(unit_price * quantity as f64),
            })
        })
        .map_err(|e| e.to_string())?;

    let mut items = Vec::new();
    let mut subtotal = 0.0;
    let mut item_count = 0;
    for row in rows {
        let item = row.map_err(|e| e.to_string())?;
        subtotal += item.line_total;
        item_count += item.quantity;
        items.push(item);
    }

    subtotal = round_currency(subtotal);
    let discount_rate = corporate_discount_rate(conn, &customer_name);
    let discount_amount = round_currency(subtotal * discount_rate);
    let taxable = (subtotal - discount_amount).max(0.0);
    let tax_rate = settings.tax_rate / 100.0;
    let tax_amount = round_currency(taxable * tax_rate);
    let total_due = round_currency(taxable + tax_amount);

    Ok(CartState {
        order_number,
        customer_name,
        items,
        item_count,
        subtotal,
        discount_rate,
        discount_amount,
        tax_rate,
        tax_amount,
        total_due,
    })
}

pub fn add_to_cart(
    conn: &Connection,
    product_id: &str,
    selection: Option<&AddToCartSelection>,
) -> Result<CartState, String> {
    let product = get_product_by_id(conn, product_id)?;

    let selected_variant: Option<ProductVariant> = if !product.variants.is_empty() {
        let requested_vid = selection
            .and_then(|s| s.variant_id.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty());
        if let Some(vid) = requested_vid {
            let found = product
                .variants
                .iter()
                .find(|v| v.id == vid)
                .cloned()
                .ok_or_else(|| format!("Variant '{}' not found for {}.", vid, product.name))?;
            Some(found)
        } else {
            product
                .variants
                .iter()
                .find(|v| v.stock_count > 0)
                .or_else(|| product.variants.first())
                .cloned()
        }
    } else {
        None
    };

    let requested_addons: Vec<String> = selection.map(|s| s.addon_ids.clone()).unwrap_or_default();
    let selected_addons: Vec<SelectedAddon> = product
        .addons
        .iter()
        .filter(|a| requested_addons.iter().any(|rid| rid == &a.id))
        .map(|a| SelectedAddon {
            addon_id: a.id.clone(),
            name: a.name.clone(),
            price: a.price,
        })
        .collect();

    let variant_id = selected_variant.as_ref().map(|v| v.id.clone());
    let variant_label = selected_variant.as_ref().map(|v| v.label.clone());
    let stock_sku = selected_variant
        .as_ref()
        .map(|v| v.sku.clone())
        .unwrap_or_else(|| product.sku.clone());
    let available_stock = selected_variant
        .as_ref()
        .map(|v| v.stock_count)
        .unwrap_or(product.stock_count);
    let base_unit_price = selected_variant
        .as_ref()
        .map(|v| v.unit_price)
        .unwrap_or(product.unit_price);
    let addons_total: f64 = selected_addons.iter().map(|a| a.price).sum();
    let unit_price = round_currency(base_unit_price + addons_total);

    let addon_ids_used: Vec<String> = selected_addons.iter().map(|a| a.addon_id.clone()).collect();
    let line_key = build_cart_line_key(&product.id, variant_id.as_deref(), &addon_ids_used);
    let add_qty = selection.and_then(|s| s.quantity).unwrap_or(1).max(1);

    let same_variant_qty: i32 = match &variant_id {
        Some(vid) => conn
            .query_row(
                "SELECT COALESCE(SUM(quantity), 0) FROM cart_items WHERE product_id = ?1 AND variant_id = ?2",
                params![product.id, vid],
                |r| r.get(0),
            )
            .unwrap_or(0),
        None => conn
            .query_row(
                "SELECT COALESCE(SUM(quantity), 0) FROM cart_items WHERE product_id = ?1 AND variant_id IS NULL",
                params![product.id],
                |r| r.get(0),
            )
            .unwrap_or(0),
    };

    if !product.is_service && same_variant_qty + add_qty > available_stock {
        return Err(format!(
            "Insufficient stock for {} ({} left).",
            stock_sku, available_stock
        ));
    }

    let existing_line_qty: Option<i32> = conn
        .query_row(
            "SELECT quantity FROM cart_items WHERE line_key = ?1",
            params![line_key],
            |r| r.get(0),
        )
        .ok();

    if let Some(prev_qty) = existing_line_qty {
        conn.execute(
            "UPDATE cart_items SET quantity = ?1 WHERE line_key = ?2",
            params![prev_qty + add_qty, line_key],
        )
        .map_err(|e| e.to_string())?;
    } else {
        let addons_json = serde_json::to_string(&selected_addons).map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO cart_items (line_key, product_id, sku, name, variant_id, variant_label, base_unit_price, addons_json, unit_price, quantity)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                line_key,
                product.id,
                stock_sku,
                product.name,
                variant_id,
                variant_label,
                base_unit_price,
                addons_json,
                unit_price,
                add_qty
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    get_cart(conn)
}

pub fn scan_barcode_and_add(conn: &Connection, code: &str) -> Result<(Product, CartState), String> {
    let trimmed = code.trim();
    if trimmed.is_empty() {
        return Err("Empty barcode scan.".to_string());
    }
    let upper = trimmed.to_ascii_uppercase();
    let products = list_products(conn)?;

    for product in &products {
        let matches_upper = |s: &str| s.to_ascii_uppercase() == upper;
        if let Some(variant) = product
            .variants
            .iter()
            .find(|v| matches_upper(&v.barcode) || matches_upper(&v.sku))
        {
            let sel = AddToCartSelection {
                variant_id: Some(variant.id.clone()),
                addon_ids: Vec::new(),
                quantity: Some(1),
            };
            let cart = add_to_cart(conn, &product.id, Some(&sel))?;
            return Ok((product.clone(), cart));
        }
    }

    let product = products
        .into_iter()
        .find(|p| p.barcode.to_ascii_uppercase() == upper || p.sku.to_ascii_uppercase() == upper)
        .ok_or_else(|| format!("No product matches barcode or SKU '{}'.", trimmed))?;

    let cart = add_to_cart(conn, &product.id, None)?;
    Ok((product, cart))
}

pub fn update_cart_qty(
    conn: &Connection,
    line_key_or_product_id: &str,
    quantity: i32,
) -> Result<CartState, String> {
    let target: Option<(String, String, Option<String>)> = conn
        .query_row(
            "SELECT line_key, product_id, variant_id FROM cart_items WHERE line_key = ?1 OR product_id = ?1 LIMIT 1",
            params![line_key_or_product_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .ok();

    let (line_key, product_id, variant_id) = match target {
        Some(t) => t,
        None => return get_cart(conn),
    };

    if quantity <= 0 {
        conn.execute(
            "DELETE FROM cart_items WHERE line_key = ?1",
            params![line_key],
        )
        .map_err(|e| e.to_string())?;
        return get_cart(conn);
    }

    let product = get_product_by_id(conn, &product_id)?;
    let variant = variant_id
        .as_deref()
        .and_then(|vid| product.variants.iter().find(|v| v.id == vid));
    let available_stock = variant
        .map(|v| v.stock_count)
        .unwrap_or(product.stock_count);
    let stock_sku = variant.map(|v| v.sku.as_str()).unwrap_or(&product.sku);

    let other_lines_qty: i32 = match &variant_id {
        Some(vid) => conn
            .query_row(
                "SELECT COALESCE(SUM(quantity), 0) FROM cart_items WHERE line_key != ?1 AND product_id = ?2 AND variant_id = ?3",
                params![line_key, product_id, vid],
                |r| r.get(0),
            )
            .unwrap_or(0),
        None => conn
            .query_row(
                "SELECT COALESCE(SUM(quantity), 0) FROM cart_items WHERE line_key != ?1 AND product_id = ?2 AND variant_id IS NULL",
                params![line_key, product_id],
                |r| r.get(0),
            )
            .unwrap_or(0),
    };

    if !product.is_service && other_lines_qty + quantity > available_stock {
        return Err(format!(
            "Only {} units available for {}.",
            available_stock, stock_sku
        ));
    }

    conn.execute(
        "UPDATE cart_items SET quantity = ?1 WHERE line_key = ?2",
        params![quantity, line_key],
    )
    .map_err(|e| e.to_string())?;

    get_cart(conn)
}

pub fn set_cart_customer(conn: &Connection, customer_name: &str) -> Result<CartState, String> {
    conn.execute(
        "UPDATE cart_meta SET customer_name = ?1 WHERE id = 1",
        params![customer_name],
    )
    .map_err(|e| e.to_string())?;
    get_cart(conn)
}

pub fn clear_cart(conn: &Connection) -> Result<CartState, String> {
    conn.execute("DELETE FROM cart_items", [])
        .map_err(|e| e.to_string())?;
    get_cart(conn)
}

pub fn list_held_orders(conn: &Connection) -> Result<Vec<HeldOrder>, String> {
    let mut stmt = conn
        .prepare("SELECT id, order_number, customer_name, parked_at, items_json, total_amount FROM held_orders ORDER BY rowid DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            let items_json: String = row.get(4)?;
            let items: Vec<HeldOrderItem> = serde_json::from_str(&items_json).unwrap_or_default();
            Ok(HeldOrder {
                id: row.get(0)?,
                order_number: row.get(1)?,
                customer_name: row.get(2)?,
                parked_at: row.get(3)?,
                items,
                total_amount: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

pub fn hold_current_sale(conn: &Connection) -> Result<(HeldOrder, CartState), String> {
    let cart = get_cart(conn)?;
    if cart.items.is_empty() {
        return Err("Cannot hold an empty cart.".to_string());
    }

    let held_items: Vec<HeldOrderItem> = cart
        .items
        .iter()
        .map(|i| HeldOrderItem {
            line_key: i.line_key.clone(),
            product_id: i.product_id.clone(),
            sku: i.sku.clone(),
            name: i.name.clone(),
            variant_id: i.variant_id.clone(),
            variant_label: i.variant_label.clone(),
            base_unit_price: i.base_unit_price,
            addons: i.addons.clone(),
            unit_price: i.unit_price,
            quantity: i.quantity,
        })
        .collect();

    let held = HeldOrder {
        id: format!("held-{}", Uuid::new_v4().simple()),
        order_number: cart.order_number.clone(),
        customer_name: cart.customer_name.clone(),
        parked_at: "Just now".to_string(),
        items: held_items.clone(),
        total_amount: cart.total_due,
    };

    let items_json = serde_json::to_string(&held_items).map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO held_orders (id, order_number, customer_name, parked_at, items_json, total_amount) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            held.id,
            held.order_number,
            held.customer_name,
            held.parked_at,
            items_json,
            held.total_amount
        ],
    )
    .map_err(|e| e.to_string())?;

    conn.execute("DELETE FROM cart_items", [])
        .map_err(|e| e.to_string())?;
    let seq_sql = "SELECT next_seq FROM cart_meta WHERE id = 1";
    let next_seq: i32 = conn
        .query_row(seq_sql, [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    let new_order_no = format!("#POS-{}", next_seq);
    conn.execute(
        "UPDATE cart_meta SET order_number = ?1, next_seq = ?2, customer_name = 'Walk-in Customer' WHERE id = 1",
        params![new_order_no, next_seq + 1],
    )
    .map_err(|e| e.to_string())?;

    let updated_cart = get_cart(conn)?;
    Ok((held, updated_cart))
}

pub fn resume_held_order(conn: &Connection, held_id: &str) -> Result<CartState, String> {
    let (order_number, customer_name, items_json): (String, String, String) = conn
        .query_row(
            "SELECT order_number, customer_name, items_json FROM held_orders WHERE id = ?1",
            params![held_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|_| "Held order not found.".to_string())?;

    let items: Vec<HeldOrderItem> = serde_json::from_str(&items_json).map_err(|e| e.to_string())?;

    conn.execute("DELETE FROM cart_items", [])
        .map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE cart_meta SET order_number = ?1, customer_name = ?2 WHERE id = 1",
        params![order_number, customer_name],
    )
    .map_err(|e| e.to_string())?;

    for item in items {
        let addon_ids: Vec<String> = item.addons.iter().map(|a| a.addon_id.clone()).collect();
        let line_key = item.line_key.unwrap_or_else(|| {
            build_cart_line_key(&item.product_id, item.variant_id.as_deref(), &addon_ids)
        });
        let addons_json = serde_json::to_string(&item.addons).map_err(|e| e.to_string())?;
        conn.execute(
            "INSERT INTO cart_items (line_key, product_id, sku, name, variant_id, variant_label, base_unit_price, addons_json, unit_price, quantity)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                line_key,
                item.product_id,
                item.sku,
                item.name,
                item.variant_id,
                item.variant_label,
                item.base_unit_price,
                addons_json,
                item.unit_price,
                item.quantity
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    conn.execute("DELETE FROM held_orders WHERE id = ?1", params![held_id])
        .map_err(|e| e.to_string())?;

    get_cart(conn)
}

pub fn discard_held_order(conn: &Connection, held_id: &str) -> Result<Vec<HeldOrder>, String> {
    conn.execute("DELETE FROM held_orders WHERE id = ?1", params![held_id])
        .map_err(|e| e.to_string())?;
    list_held_orders(conn)
}

fn normalize_payment_code(raw: &str) -> String {
    raw.trim()
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect::<String>()
        .to_ascii_uppercase()
}

fn is_valid_payment_code(code: &str) -> bool {
    let valid_chars =
        !code.is_empty() && code.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    let digit_count = code.chars().filter(|c| c.is_ascii_digit()).count();
    valid_chars && digit_count >= 3
}

struct PrintJobRecord<'a> {
    job_type: &'a str,
    target_id: &'a str,
    reference_number: &'a str,
    settings: &'a TerminalSettings,
    status: &'a str,
    last_error: &'a str,
    existing_job_id: Option<&'a str>,
}

fn record_print_job(conn: &Connection, input: PrintJobRecord<'_>) -> Result<PrintJob, String> {
    let now_iso = Utc::now().to_rfc3339();
    if let Some(eid) = input.existing_job_id {
        let prev_attempts: i32 = conn
            .query_row(
                "SELECT attempts FROM print_jobs WHERE id = ?1",
                params![eid],
                |r| r.get(0),
            )
            .unwrap_or(0);
        conn.execute(
            "UPDATE print_jobs SET paper_width = ?1, printer_type = ?2, printer_target = ?3, status = ?4, attempts = ?5, last_error = ?6, updated_at = ?7 WHERE id = ?8",
            params![
                input.settings.receipt_paper_width,
                input.settings.printer_type,
                input.settings.printer_target,
                input.status,
                prev_attempts + 1,
                input.last_error,
                now_iso,
                eid
            ],
        )
        .map_err(|e| e.to_string())?;
        return get_print_job(conn, eid);
    }

    let id = format!("pj-{}", Uuid::new_v4().simple());
    conn.execute(
        "INSERT INTO print_jobs (id, job_type, target_id, reference_number, paper_width, printer_type, printer_target, status, attempts, last_error, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, ?9, ?10, ?11)",
        params![
            id,
            input.job_type,
            input.target_id,
            input.reference_number,
            input.settings.receipt_paper_width,
            input.settings.printer_type,
            input.settings.printer_target,
            input.status,
            input.last_error,
            now_iso,
            now_iso
        ],
    )
    .map_err(|e| e.to_string())?;

    get_print_job(conn, &id)
}

fn get_print_job(conn: &Connection, job_id: &str) -> Result<PrintJob, String> {
    conn.query_row(
        "SELECT id, job_type, target_id, reference_number, paper_width, printer_type, printer_target, status, attempts, last_error, created_at, updated_at
         FROM print_jobs WHERE id = ?1",
        params![job_id],
        |row| {
            Ok(PrintJob {
                id: row.get(0)?,
                job_type: row.get(1)?,
                target_id: row.get(2)?,
                reference_number: row.get(3)?,
                paper_width: row.get(4)?,
                printer_type: row.get(5)?,
                printer_target: row.get(6)?,
                status: row.get(7)?,
                attempts: row.get(8)?,
                last_error: row.get(9)?,
                created_at: row.get(10)?,
                updated_at: row.get(11)?,
            })
        },
    )
    .map_err(|_| "Print job not found.".to_string())
}

pub fn list_print_jobs(conn: &Connection) -> Result<Vec<PrintJob>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, job_type, target_id, reference_number, paper_width, printer_type, printer_target, status, attempts, last_error, created_at, updated_at
             FROM print_jobs ORDER BY updated_at DESC, rowid DESC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(PrintJob {
                id: row.get(0)?,
                job_type: row.get(1)?,
                target_id: row.get(2)?,
                reference_number: row.get(3)?,
                paper_width: row.get(4)?,
                printer_type: row.get(5)?,
                printer_target: row.get(6)?,
                status: row.get(7)?,
                attempts: row.get(8)?,
                last_error: row.get(9)?,
                created_at: row.get(10)?,
                updated_at: row.get(11)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

pub fn retry_print_job(conn: &Connection, job_id: &str) -> Result<HardwareActionResult, String> {
    let job = get_print_job(conn, job_id)?;
    let settings = get_settings(conn)?;
    let bytes = match job.job_type.as_str() {
        "z-report" => {
            let report = generate_z_report(conn)?;
            escpos::build_z_report_escpos_bytes(&report, &settings.receipt_paper_width)
        }
        "diagnostics" => escpos::build_diagnostics_escpos_bytes(&settings),
        _ => {
            let receipt = list_receipts(conn)?
                .into_iter()
                .find(|r| r.id == job.target_id)
                .ok_or_else(|| format!("Receipt '{}' no longer exists.", job.reference_number))?;
            escpos::build_receipt_escpos_bytes(&receipt, &settings)
        }
    };

    let mut res = escpos::dispatch_escpos_bytes(&bytes, &settings);
    if res.ok && settings.printer_type != "browser" {
        let _ = record_print_job(
            conn,
            PrintJobRecord {
                job_type: &job.job_type,
                target_id: &job.target_id,
                reference_number: &job.reference_number,
                settings: &settings,
                status: "completed",
                last_error: "",
                existing_job_id: Some(&job.id),
            },
        );
    } else if !res.ok {
        let _ = record_print_job(
            conn,
            PrintJobRecord {
                job_type: &job.job_type,
                target_id: &job.target_id,
                reference_number: &job.reference_number,
                settings: &settings,
                status: "failed",
                last_error: &res.message,
                existing_job_id: Some(&job.id),
            },
        );
    }
    res.job_id = Some(job.id);
    Ok(res)
}

pub fn dismiss_print_job(conn: &Connection, job_id: &str) -> Result<Vec<PrintJob>, String> {
    conn.execute("DELETE FROM print_jobs WHERE id = ?1", params![job_id])
        .map_err(|e| e.to_string())?;
    list_print_jobs(conn)
}

pub fn clear_completed_print_jobs(conn: &Connection) -> Result<Vec<PrintJob>, String> {
    conn.execute("DELETE FROM print_jobs WHERE status = 'completed'", [])
        .map_err(|e| e.to_string())?;
    list_print_jobs(conn)
}

pub fn run_printer_diagnostics(
    conn: &Connection,
    draft_settings: Option<&TerminalSettings>,
) -> Result<HardwareActionResult, String> {
    let settings = match draft_settings {
        Some(s) => s.clone(),
        None => get_settings(conn)?,
    };
    let bytes = escpos::build_diagnostics_escpos_bytes(&settings);
    let mut res = escpos::dispatch_escpos_bytes(&bytes, &settings);
    if !res.ok {
        if let Ok(job) = record_print_job(
            conn,
            PrintJobRecord {
                job_type: "diagnostics",
                target_id: "diag-sample",
                reference_number: "#POS-TEST",
                settings: &settings,
                status: "failed",
                last_error: &res.message,
                existing_job_id: None,
            },
        ) {
            res.job_id = Some(job.id);
        }
    } else if settings.printer_type == "browser" {
        res.fallback_to_browser = true;
    }
    Ok(res)
}

fn adjust_product_stock_in_tx(
    tx: &rusqlite::Transaction<'_>,
    product_id: &str,
    variant_id: Option<&str>,
    variant_sku: Option<&str>,
    delta: i32,
) -> Result<(), String> {
    let row: Option<(i32, i32, String)> = tx
        .query_row(
            "SELECT is_service, stock_count, variants_json FROM products WHERE id = ?1",
            params![product_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .ok();

    let (is_service, current_stock, variants_json) = match row {
        Some(v) => v,
        None => return Ok(()),
    };
    if is_service != 0 {
        return Ok(());
    }

    let mut variants: Vec<ProductVariant> =
        serde_json::from_str(&variants_json).unwrap_or_default();
    if !variants.is_empty() {
        let mut updated = false;
        if let Some(vid) = variant_id {
            for v in &mut variants {
                if v.id == vid {
                    v.stock_count = (v.stock_count + delta).max(0);
                    updated = true;
                    break;
                }
            }
        }
        if !updated {
            if let Some(sku) = variant_sku {
                for v in &mut variants {
                    if v.sku == sku {
                        v.stock_count = (v.stock_count + delta).max(0);
                        updated = true;
                        break;
                    }
                }
            }
        }
        if !updated {
            if let Some(first) = variants.first_mut() {
                first.stock_count = (first.stock_count + delta).max(0);
            }
        }
        let total_stock: i32 = variants.iter().map(|v| v.stock_count.max(0)).sum();
        let next_json = serde_json::to_string(&variants).map_err(|e| e.to_string())?;
        tx.execute(
            "UPDATE products SET stock_count = ?1, variants_json = ?2 WHERE id = ?3",
            params![total_stock, next_json, product_id],
        )
        .map_err(|e| e.to_string())?;
    } else {
        let next_stock = (current_stock + delta).max(0);
        tx.execute(
            "UPDATE products SET stock_count = ?1 WHERE id = ?2",
            params![next_stock, product_id],
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(())
}

pub fn process_checkout(
    conn: &mut Connection,
    req: &CheckoutRequest,
) -> Result<CheckoutResult, String> {
    let cart = get_cart(conn)?;
    if cart.items.is_empty() {
        let msg = "Cart is empty. Scan or tap at least one product before charging.";
        return Err(msg.to_string());
    }

    let settings = get_settings(conn)?;
    let shift = get_shift(conn)?;

    let payment_code = req
        .payment_code
        .as_deref()
        .map(normalize_payment_code)
        .filter(|s| !s.is_empty());
    if let Some(code) = &payment_code {
        if !is_valid_payment_code(code) {
            return Err("Payment code must contain at least 3 digits.".to_string());
        }
    }

    let tendered = match req.tender_method.as_str() {
        "Cash" => {
            let amt = req.amount_tendered.unwrap_or(0.0);
            if amt + 0.001 < cart.total_due {
                return Err(format!(
                    "Cash received (Ksh {:.2}) is less than total due (Ksh {:.2}).",
                    amt, cart.total_due
                ));
            }
            round_currency(amt)
        }
        "M-Pesa STK" | "Airtel Money" => {
            let phone = req.mpesa_phone.as_deref().unwrap_or("").trim();
            if payment_code.is_none() && phone.len() < 9 {
                let msg = "Enter a valid customer mobile money phone number or manual payment code (min 3 digits).";
                return Err(msg.to_string());
            }
            cart.total_due
        }
        _ => cart.total_due,
    };

    let change_due = round_currency((tendered - cart.total_due).max(0.0));
    let now_local = Local::now();
    let time_label = now_local.format("%H:%M").to_string();
    let created_at = Utc::now().to_rfc3339();

    let receipt_items: Vec<ReceiptItem> = cart
        .items
        .iter()
        .map(|i| ReceiptItem {
            line_key: i.line_key.clone(),
            product_id: i.product_id.clone(),
            sku: i.sku.clone(),
            name: i.name.clone(),
            variant_id: i.variant_id.clone(),
            variant_label: i.variant_label.clone(),
            base_unit_price: i.base_unit_price,
            addons: i.addons.clone(),
            unit_price: i.unit_price,
            quantity: i.quantity,
            line_total: i.line_total,
        })
        .collect();

    let receipt = Receipt {
        id: format!("r-{}", Uuid::new_v4().simple()),
        receipt_number: cart.order_number.clone(),
        created_at: created_at.clone(),
        time_label: time_label.clone(),
        customer_name: cart.customer_name.clone(),
        item_count: cart.item_count,
        items: receipt_items.clone(),
        tender_method: req.tender_method.clone(),
        subtotal: cart.subtotal,
        discount_amount: cart.discount_amount,
        tax_amount: cart.tax_amount,
        total_amount: cart.total_due,
        amount_tendered: tendered,
        change_due,
        mpesa_phone: req
            .mpesa_phone
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string),
        payment_code,
        status: "Paid".to_string(),
        cashier_name: shift.cashier_name,
    };

    let items_json = serde_json::to_string(&receipt_items).map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    for item in &cart.items {
        adjust_product_stock_in_tx(
            &tx,
            &item.product_id,
            item.variant_id.as_deref(),
            Some(&item.sku),
            -item.quantity,
        )?;
    }

    let _ = tx.execute(
        "UPDATE customers SET lifetime_spend = lifetime_spend + ?1 WHERE name = ?2",
        params![receipt.total_amount, receipt.customer_name],
    );

    tx.execute(
        "INSERT INTO receipts (id, receipt_number, created_at, time_label, customer_name, item_count, items_json, tender_method, subtotal, discount_amount, tax_amount, total_amount, amount_tendered, change_due, mpesa_phone, payment_code, status, cashier_name)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
        params![
            receipt.id,
            receipt.receipt_number,
            receipt.created_at,
            receipt.time_label,
            receipt.customer_name,
            receipt.item_count,
            items_json,
            receipt.tender_method,
            receipt.subtotal,
            receipt.discount_amount,
            receipt.tax_amount,
            receipt.total_amount,
            receipt.amount_tendered,
            receipt.change_due,
            receipt.mpesa_phone,
            receipt.payment_code,
            receipt.status,
            receipt.cashier_name,
        ],
    )
    .map_err(|e| e.to_string())?;

    tx.execute("DELETE FROM cart_items", [])
        .map_err(|e| e.to_string())?;
    let seq_sql = "SELECT next_seq FROM cart_meta WHERE id = 1";
    let next_seq: i32 = tx
        .query_row(seq_sql, [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    let new_order_no = format!("#POS-{}", next_seq);
    tx.execute(
        "UPDATE cart_meta SET order_number = ?1, next_seq = ?2, customer_name = 'Walk-in Customer' WHERE id = 1",
        params![new_order_no, next_seq + 1],
    )
    .map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;

    let mut hw_messages: Vec<String> = Vec::new();
    let mut printed = false;
    let mut drawer_opened = false;
    let mut fallback_to_browser = false;
    let mut failed_print_job_id: Option<String> = None;

    if settings.auto_print_receipt {
        if settings.printer_type == "browser" {
            fallback_to_browser = true;
            hw_messages.push(format!(
                "Prepared {} ({}) for browser print.",
                receipt.receipt_number, settings.receipt_paper_width
            ));
        } else {
            let mut bytes = escpos::build_receipt_escpos_bytes(&receipt, &settings);
            if req.tender_method == "Cash" && settings.auto_open_drawer {
                bytes.extend_from_slice(&escpos::build_drawer_kick_bytes());
            }
            let res = escpos::dispatch_escpos_bytes(&bytes, &settings);
            printed = res.ok;
            drawer_opened = res.ok && req.tender_method == "Cash" && settings.auto_open_drawer;
            hw_messages.push(res.message.clone());
            if !res.ok {
                fallback_to_browser = true;
                if let Ok(job) = record_print_job(
                    conn,
                    PrintJobRecord {
                        job_type: "receipt",
                        target_id: &receipt.id,
                        reference_number: &receipt.receipt_number,
                        settings: &settings,
                        status: "failed",
                        last_error: &res.message,
                        existing_job_id: None,
                    },
                ) {
                    failed_print_job_id = Some(job.id);
                }
            }
        }
    } else if req.tender_method == "Cash" && settings.auto_open_drawer {
        let kick = escpos::build_drawer_kick_bytes();
        let res = escpos::dispatch_escpos_bytes(&kick, &settings);
        drawer_opened = res.ok;
        hw_messages.push(res.message);
    }

    let updated_cart = get_cart(conn)?;
    Ok(CheckoutResult {
        receipt,
        cart: updated_cart,
        printed,
        drawer_opened,
        hardware_message: if hw_messages.is_empty() {
            "Sale finalized".to_string()
        } else {
            hw_messages.join(" · ")
        },
        fallback_to_browser,
        failed_print_job_id,
    })
}

pub fn list_receipts(conn: &Connection) -> Result<Vec<Receipt>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, receipt_number, created_at, time_label, customer_name, item_count, items_json,
                    tender_method, subtotal, discount_amount, tax_amount, total_amount,
                    amount_tendered, change_due, mpesa_phone, payment_code, status, cashier_name
             FROM receipts
             ORDER BY created_at DESC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], |row| {
            let items_json: String = row.get(6)?;
            let items: Vec<ReceiptItem> = serde_json::from_str(&items_json).unwrap_or_default();
            Ok(Receipt {
                id: row.get(0)?,
                receipt_number: row.get(1)?,
                created_at: row.get(2)?,
                time_label: row.get(3)?,
                customer_name: row.get(4)?,
                item_count: row.get(5)?,
                items,
                tender_method: row.get(7)?,
                subtotal: row.get(8)?,
                discount_amount: row.get(9)?,
                tax_amount: row.get(10)?,
                total_amount: row.get(11)?,
                amount_tendered: row.get(12)?,
                change_due: row.get(13)?,
                mpesa_phone: row.get(14)?,
                payment_code: row.get(15)?,
                status: row.get(16)?,
                cashier_name: row.get(17)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

pub fn reprint_receipt(
    conn: &Connection,
    receipt_id: &str,
) -> Result<HardwareActionResult, String> {
    let settings = get_settings(conn)?;
    let receipts = list_receipts(conn)?;
    let receipt = receipts
        .into_iter()
        .find(|r| r.id == receipt_id)
        .ok_or_else(|| "Receipt not found.".to_string())?;

    if settings.printer_type == "browser" {
        return Ok(HardwareActionResult {
            ok: true,
            message: format!(
                "Prepared {} ({}) thermal slip for browser print.",
                receipt.receipt_number, settings.receipt_paper_width
            ),
            fallback_to_browser: true,
            job_id: None,
        });
    }

    let bytes = escpos::build_receipt_escpos_bytes(&receipt, &settings);
    let mut res = escpos::dispatch_escpos_bytes(&bytes, &settings);
    if !res.ok {
        if let Ok(job) = record_print_job(
            conn,
            PrintJobRecord {
                job_type: "receipt",
                target_id: &receipt.id,
                reference_number: &receipt.receipt_number,
                settings: &settings,
                status: "failed",
                last_error: &res.message,
                existing_job_id: None,
            },
        ) {
            res.job_id = Some(job.id);
        }
    }
    Ok(res)
}

pub fn print_receipt_payload(
    conn: &Connection,
    receipt: &Receipt,
    draft_settings: Option<&TerminalSettings>,
    kick_drawer: bool,
) -> Result<HardwareActionResult, String> {
    let settings = match draft_settings {
        Some(s) => s.clone(),
        None => get_settings(conn)?,
    };
    if settings.printer_type == "browser" {
        return Ok(HardwareActionResult {
            ok: true,
            message: format!(
                "Prepared {} ({}) thermal slip for browser print.",
                receipt.receipt_number, settings.receipt_paper_width
            ),
            fallback_to_browser: true,
            job_id: None,
        });
    }

    let mut bytes = escpos::build_receipt_escpos_bytes(receipt, &settings);
    if kick_drawer && settings.auto_open_drawer {
        bytes.extend_from_slice(&escpos::build_drawer_kick_bytes());
    }
    let mut res = escpos::dispatch_escpos_bytes(&bytes, &settings);
    if !res.ok {
        // Cache cloud receipt snapshot so Settings -> Print Queue Retry can reprint it natively.
        if let Ok(items_json) = serde_json::to_string(&receipt.items) {
            let _ = conn.execute(
                "DELETE FROM receipts WHERE id = ?1 OR receipt_number = ?2",
                params![receipt.id, receipt.receipt_number],
            );
            let _ = conn.execute(
                "INSERT INTO receipts (id, receipt_number, created_at, time_label, customer_name, item_count, items_json, tender_method, subtotal, discount_amount, tax_amount, total_amount, amount_tendered, change_due, mpesa_phone, payment_code, status, cashier_name)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
                params![
                    receipt.id,
                    receipt.receipt_number,
                    receipt.created_at,
                    receipt.time_label,
                    receipt.customer_name,
                    receipt.item_count,
                    items_json,
                    receipt.tender_method,
                    receipt.subtotal,
                    receipt.discount_amount,
                    receipt.tax_amount,
                    receipt.total_amount,
                    receipt.amount_tendered,
                    receipt.change_due,
                    receipt.mpesa_phone,
                    receipt.payment_code,
                    receipt.status,
                    receipt.cashier_name,
                ],
            );
        }
        if let Ok(job) = record_print_job(
            conn,
            PrintJobRecord {
                job_type: "receipt",
                target_id: &receipt.id,
                reference_number: &receipt.receipt_number,
                settings: &settings,
                status: "failed",
                last_error: &res.message,
                existing_job_id: None,
            },
        ) {
            res.job_id = Some(job.id);
        }
    }
    Ok(res)
}

pub fn print_z_report_payload(
    conn: &Connection,
    report: &ZReportSummary,
    draft_settings: Option<&TerminalSettings>,
) -> Result<HardwareActionResult, String> {
    let settings = match draft_settings {
        Some(s) => s.clone(),
        None => get_settings(conn)?,
    };
    if settings.printer_type == "browser" {
        return Ok(HardwareActionResult {
            ok: true,
            message: "Shift Z-Report ready for browser thermal print.".to_string(),
            fallback_to_browser: true,
            job_id: None,
        });
    }
    let bytes = escpos::build_z_report_escpos_bytes(report, &settings.receipt_paper_width);
    let mut res = escpos::dispatch_escpos_bytes(&bytes, &settings);
    if !res.ok {
        if let Ok(job) = record_print_job(
            conn,
            PrintJobRecord {
                job_type: "z-report",
                target_id: &report.shift_id,
                reference_number: &format!("Z-{}", report.shift_id),
                settings: &settings,
                status: "failed",
                last_error: &res.message,
                existing_job_id: None,
            },
        ) {
            res.job_id = Some(job.id);
        }
    }
    Ok(res)
}

pub fn print_z_report(conn: &Connection) -> Result<HardwareActionResult, String> {
    let report = generate_z_report(conn)?;
    let settings = get_settings(conn)?;
    if settings.printer_type == "browser" {
        return Ok(HardwareActionResult {
            ok: true,
            message: "Shift Z-Report ready for browser thermal print.".to_string(),
            fallback_to_browser: true,
            job_id: None,
        });
    }
    let bytes = escpos::build_z_report_escpos_bytes(&report, &settings.receipt_paper_width);
    let mut res = escpos::dispatch_escpos_bytes(&bytes, &settings);
    if !res.ok {
        if let Ok(job) = record_print_job(
            conn,
            PrintJobRecord {
                job_type: "z-report",
                target_id: &report.shift_id,
                reference_number: &format!("Z-{}", report.shift_id),
                settings: &settings,
                status: "failed",
                last_error: &res.message,
                existing_job_id: None,
            },
        ) {
            res.job_id = Some(job.id);
        }
    }
    Ok(res)
}

pub fn refund_receipt(
    conn: &mut Connection,
    receipt_id: &str,
    manager_pin: Option<&str>,
) -> Result<Receipt, String> {
    let settings = get_settings(conn)?;
    if settings.require_manager_pin_for_refunds {
        let supplied = manager_pin.unwrap_or("").trim();
        if supplied != settings.manager_pin {
            let msg = "Invalid Supervisor PIN. Refund authorization denied.";
            return Err(msg.to_string());
        }
    }

    let receipts = list_receipts(conn)?;
    let target = receipts
        .into_iter()
        .find(|r| r.id == receipt_id)
        .ok_or_else(|| "Receipt not found.".to_string())?;

    if target.status == "Refunded" {
        return Err("This receipt has already been refunded.".to_string());
    }

    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "UPDATE receipts SET status = 'Refunded' WHERE id = ?1",
        params![receipt_id],
    )
    .map_err(|e| e.to_string())?;

    for item in &target.items {
        adjust_product_stock_in_tx(
            &tx,
            &item.product_id,
            item.variant_id.as_deref(),
            Some(&item.sku),
            item.quantity,
        )?;
    }
    tx.commit().map_err(|e| e.to_string())?;

    let updated = list_receipts(conn)?
        .into_iter()
        .find(|r| r.id == receipt_id)
        .ok_or_else(|| "Receipt missing after refund.".to_string())?;

    Ok(updated)
}

pub fn generate_z_report(conn: &Connection) -> Result<ZReportSummary, String> {
    let shift = get_shift(conn)?;
    let receipts = list_receipts(conn)?;

    let mut total_sales_count = 0;
    let mut refunded_count = 0;
    let mut gross_sales = 0.0;
    let mut card_total = 0.0;
    let mut mpesa_total = 0.0;
    let mut cash_total = 0.0;

    for r in receipts {
        if r.status == "Refunded" {
            refunded_count += 1;
            continue;
        }
        total_sales_count += 1;
        gross_sales += r.total_amount;
        match r.tender_method.as_str() {
            "Card" => card_total += r.total_amount,
            "M-Pesa STK" | "Airtel Money" => mpesa_total += r.total_amount,
            "Cash" => cash_total += r.total_amount,
            _ => {}
        }
    }

    gross_sales = round_currency(gross_sales);
    card_total = round_currency(card_total);
    mpesa_total = round_currency(mpesa_total);
    cash_total = round_currency(cash_total);
    let expected_drawer_balance = round_currency(shift.opening_float + cash_total);

    Ok(ZReportSummary {
        shift_id: shift.shift_id,
        branch_name: shift.branch_name,
        register_name: shift.register_name,
        cashier_name: shift.cashier_name,
        opened_at: shift.opened_at,
        generated_at: Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        total_sales_count,
        refunded_count,
        gross_sales,
        card_total,
        mpesa_total,
        cash_total,
        opening_float: shift.opening_float,
        expected_drawer_balance,
    })
}

pub fn list_customers(conn: &Connection) -> Result<Vec<Customer>, String> {
    let mut stmt = conn
        .prepare("SELECT id, account_id, name, phone, email, account_type, price_tier, credit_limit, lifetime_spend, balance_due, tax_id FROM customers ORDER BY rowid ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(Customer {
                id: row.get(0)?,
                account_id: row.get(1)?,
                name: row.get(2)?,
                phone: row.get(3)?,
                email: row.get(4)?,
                account_type: row.get(5)?,
                price_tier: row.get(6)?,
                credit_limit: row.get(7)?,
                lifetime_spend: row.get(8)?,
                balance_due: row.get(9)?,
                tax_id: row.get(10)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

pub fn add_customer(conn: &Connection, req: &NewCustomerRequest) -> Result<Customer, String> {
    let name = req.name.trim();
    if name.is_empty() {
        return Err("Customer or company name is required.".to_string());
    }
    let customer = Customer {
        id: format!("c-{}", Uuid::new_v4().simple()),
        account_id: req.account_id.trim().to_string(),
        name: name.to_string(),
        phone: req.phone.trim().to_string(),
        email: req.email.trim().to_string(),
        account_type: req.account_type.trim().to_string(),
        price_tier: req.price_tier.trim().to_string(),
        credit_limit: round_currency(req.credit_limit),
        lifetime_spend: 0.0,
        balance_due: 0.0,
        tax_id: req.tax_id.trim().to_string(),
    };
    conn.execute(
        "INSERT INTO customers (id, account_id, name, phone, email, account_type, price_tier, credit_limit, lifetime_spend, balance_due, tax_id)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0.0, 0.0, ?9)",
        params![
            customer.id,
            customer.account_id,
            customer.name,
            customer.phone,
            customer.email,
            customer.account_type,
            customer.price_tier,
            customer.credit_limit,
            customer.tax_id,
        ],
    )
    .map_err(|e| format!("Failed to save customer: {}", e))?;
    Ok(customer)
}

pub fn list_stock_requests(conn: &Connection) -> Result<Vec<StockRequest>, String> {
    let mut stmt = conn
        .prepare("SELECT id, request_id, priority, source_warehouse, sku, product_name, quantity, needed_by, requested_by, notes, status, created_at FROM stock_requests ORDER BY rowid DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(StockRequest {
                id: row.get(0)?,
                request_id: row.get(1)?,
                priority: row.get(2)?,
                source_warehouse: row.get(3)?,
                sku: row.get(4)?,
                product_name: row.get(5)?,
                quantity: row.get(6)?,
                needed_by: row.get(7)?,
                requested_by: row.get(8)?,
                notes: row.get(9)?,
                status: row.get(10)?,
                created_at: row.get(11)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

pub fn submit_stock_request(
    conn: &Connection,
    req: &NewStockRequest,
) -> Result<StockRequest, String> {
    if req.quantity <= 0 {
        return Err("Transfer quantity must be greater than zero.".to_string());
    }
    let name_sql = "SELECT name FROM products WHERE sku = ?1";
    let product_name: String = conn
        .query_row(name_sql, params![req.sku], |r| r.get(0))
        .unwrap_or_else(|_| req.sku.clone());

    let stock_req = StockRequest {
        id: format!("sr-{}", Uuid::new_v4().simple()),
        request_id: req.request_id.trim().to_string(),
        priority: req.priority.clone(),
        source_warehouse: req.source_warehouse.clone(),
        sku: req.sku.clone(),
        product_name,
        quantity: req.quantity,
        needed_by: req.needed_by.clone(),
        requested_by: req.requested_by.clone(),
        notes: req.notes.clone(),
        status: "Submitted".to_string(),
        created_at: Utc::now().to_rfc3339(),
    };

    conn.execute(
        "INSERT INTO stock_requests (id, request_id, priority, source_warehouse, sku, product_name, quantity, needed_by, requested_by, notes, status, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            stock_req.id,
            stock_req.request_id,
            stock_req.priority,
            stock_req.source_warehouse,
            stock_req.sku,
            stock_req.product_name,
            stock_req.quantity,
            stock_req.needed_by,
            stock_req.requested_by,
            stock_req.notes,
            stock_req.status,
            stock_req.created_at,
        ],
    )
    .map_err(|e| format!("Failed to submit stock request: {}", e))?;

    Ok(stock_req)
}

fn row_to_delivery_order(row: &rusqlite::Row<'_>) -> rusqlite::Result<DeliveryOrder> {
    let lines_json: String = row.get(13)?;
    let lines: Vec<DeliveryQcLine> = serde_json::from_str(&lines_json).unwrap_or_default();
    Ok(DeliveryOrder {
        id: row.get(0)?,
        po_number: row.get(1)?,
        grn_number: row.get(2)?,
        supplier_name: row.get(3)?,
        delivered_at: row.get(4)?,
        status: row.get(5)?,
        inspector_name: row.get(6)?,
        batch_ref: row.get(7)?,
        qc_notes: row.get(8)?,
        checklist_packaging: row.get::<_, i32>(9)? != 0,
        checklist_batch: row.get::<_, i32>(10)? != 0,
        checklist_quantities: row.get::<_, i32>(11)? != 0,
        checklist_no_damage: row.get::<_, i32>(12)? != 0,
        lines,
        attachments_count: row.get(14)?,
    })
}

pub fn list_deliveries(conn: &Connection) -> Result<Vec<DeliveryOrder>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT d.id, d.po_number, d.grn_number, d.supplier_name, d.delivered_at, d.status,
                    d.inspector_name, d.batch_ref, d.qc_notes,
                    d.checklist_packaging, d.checklist_batch, d.checklist_quantities, d.checklist_no_damage,
                    d.lines_json,
                    (SELECT COUNT(*) FROM delivery_attachments a WHERE a.delivery_id = d.id) AS attachments_count
             FROM delivery_orders d
             ORDER BY d.delivered_at DESC, d.id ASC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], row_to_delivery_order)
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

pub fn get_delivery_order(
    conn: &Connection,
    delivery_id: Option<&str>,
) -> Result<DeliveryOrder, String> {
    let target_id = delivery_id.unwrap_or("del-1");
    conn.query_row(
        "SELECT d.id, d.po_number, d.grn_number, d.supplier_name, d.delivered_at, d.status,
                d.inspector_name, d.batch_ref, d.qc_notes,
                d.checklist_packaging, d.checklist_batch, d.checklist_quantities, d.checklist_no_damage,
                d.lines_json,
                (SELECT COUNT(*) FROM delivery_attachments a WHERE a.delivery_id = d.id) AS attachments_count
         FROM delivery_orders d WHERE d.id = ?1",
        params![target_id],
        row_to_delivery_order,
    )
    .map_err(|e| format!("Failed to load delivery order '{}': {}", target_id, e))
}

pub fn accept_delivery_qc(
    conn: &mut Connection,
    order: &DeliveryOrder,
) -> Result<DeliveryOrder, String> {
    let lines_json = serde_json::to_string(&order.lines).map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    let existing_status: String = tx
        .query_row(
            "SELECT status FROM delivery_orders WHERE id = ?1",
            params![order.id],
            |r| r.get(0),
        )
        .map_err(|_| format!("Delivery order '{}' not found.", order.id))?;

    if existing_status != "Posted to Branch" {
        for line in &order.lines {
            if line.passed_qty > 0 {
                adjust_product_stock_in_tx(
                    &tx,
                    &line.product_id,
                    None,
                    Some(&line.sku),
                    line.passed_qty,
                )?;
            }
        }
    }

    tx.execute(
        "UPDATE delivery_orders SET
            status = 'Posted to Branch',
            inspector_name = ?1,
            batch_ref = ?2,
            qc_notes = ?3,
            checklist_packaging = ?4,
            checklist_batch = ?5,
            checklist_quantities = ?6,
            checklist_no_damage = ?7,
            lines_json = ?8
         WHERE id = ?9",
        params![
            order.inspector_name,
            order.batch_ref,
            order.qc_notes,
            order.checklist_packaging as i32,
            order.checklist_batch as i32,
            order.checklist_quantities as i32,
            order.checklist_no_damage as i32,
            lines_json,
            order.id,
        ],
    )
    .map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;
    get_delivery_order(conn, Some(&order.id))
}

pub fn flag_delivery_discrepancy(
    conn: &Connection,
    order: &DeliveryOrder,
) -> Result<DeliveryOrder, String> {
    let lines_json = serde_json::to_string(&order.lines).map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE delivery_orders SET
            status = 'Discrepancy Flagged',
            inspector_name = ?1,
            batch_ref = ?2,
            qc_notes = ?3,
            checklist_packaging = ?4,
            checklist_batch = ?5,
            checklist_quantities = ?6,
            checklist_no_damage = ?7,
            lines_json = ?8
         WHERE id = ?9",
        params![
            order.inspector_name,
            order.batch_ref,
            order.qc_notes,
            order.checklist_packaging as i32,
            order.checklist_batch as i32,
            order.checklist_quantities as i32,
            order.checklist_no_damage as i32,
            lines_json,
            order.id,
        ],
    )
    .map_err(|e| e.to_string())?;
    get_delivery_order(conn, Some(&order.id))
}

pub const MAX_ATTACHMENT_BYTES: i64 = 10 * 1024 * 1024;

pub fn is_allowed_attachment_mime(mime: &str) -> bool {
    matches!(
        mime.trim().to_ascii_lowercase().as_str(),
        "application/pdf" | "image/png" | "image/jpeg" | "image/jpg" | "image/webp"
    )
}

pub fn sanitize_attachment_name(raw: &str) -> String {
    let base = raw
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("attachment")
        .trim();
    let cleaned: String = base
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | ' ') {
                c
            } else {
                '_'
            }
        })
        .collect();
    if cleaned.trim().is_empty() {
        "delivery-attachment".to_string()
    } else {
        cleaned.chars().take(120).collect()
    }
}

pub fn list_delivery_attachments(
    conn: &Connection,
    delivery_id: &str,
) -> Result<Vec<DeliveryAttachment>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, delivery_id, file_name, mime_type, size_bytes, data_url, source, uploaded_at
             FROM delivery_attachments
             WHERE delivery_id = ?1
             ORDER BY uploaded_at DESC, rowid DESC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map(params![delivery_id], |row| {
            Ok(DeliveryAttachment {
                id: row.get(0)?,
                delivery_id: row.get(1)?,
                file_name: row.get(2)?,
                mime_type: row.get(3)?,
                size_bytes: row.get(4)?,
                data_url: row.get(5)?,
                source: row.get(6)?,
                uploaded_at: row.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

pub fn add_delivery_attachment(
    conn: &Connection,
    req: &NewDeliveryAttachmentRequest,
) -> Result<DeliveryAttachment, String> {
    if !is_allowed_attachment_mime(&req.mime_type) {
        return Err(format!(
            "Unsupported file type '{}'. Upload PDF, PNG, JPG, or WebP files.",
            req.mime_type
        ));
    }
    if req.size_bytes <= 0 || req.size_bytes > MAX_ATTACHMENT_BYTES {
        return Err("Attachment must be between 1 byte and 10 MB.".to_string());
    }
    if !req.data_url.starts_with("data:") {
        return Err("Invalid attachment payload encoding.".to_string());
    }
    let delivery_exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM delivery_orders WHERE id = ?1",
            params![req.delivery_id],
            |r| r.get(0),
        )
        .unwrap_or(0);
    if delivery_exists == 0 {
        return Err(format!("Delivery order '{}' not found.", req.delivery_id));
    }

    let attachment = DeliveryAttachment {
        id: format!("att-{}", Uuid::new_v4().simple()),
        delivery_id: req.delivery_id.clone(),
        file_name: sanitize_attachment_name(&req.file_name),
        mime_type: req.mime_type.trim().to_ascii_lowercase(),
        size_bytes: req.size_bytes,
        data_url: req.data_url.clone(),
        source: if req.source.trim().is_empty() {
            "desktop".to_string()
        } else {
            req.source.trim().to_string()
        },
        uploaded_at: Utc::now().to_rfc3339(),
    };

    conn.execute(
        "INSERT INTO delivery_attachments (id, delivery_id, file_name, mime_type, size_bytes, data_url, source, uploaded_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            attachment.id,
            attachment.delivery_id,
            attachment.file_name,
            attachment.mime_type,
            attachment.size_bytes,
            attachment.data_url,
            attachment.source,
            attachment.uploaded_at,
        ],
    )
    .map_err(|e| format!("Failed to store attachment: {}", e))?;

    Ok(attachment)
}

pub fn delete_delivery_attachment(conn: &Connection, attachment_id: &str) -> Result<(), String> {
    let rows = conn
        .execute(
            "DELETE FROM delivery_attachments WHERE id = ?1",
            params![attachment_id],
        )
        .map_err(|e| format!("Failed to delete attachment: {}", e))?;
    if rows == 0 {
        return Err("Attachment not found.".to_string());
    }
    Ok(())
}

fn build_preorder_items(inputs: &[NewPreorderItemInput]) -> Result<Vec<PreorderItem>, String> {
    if inputs.is_empty() {
        return Err("Add at least one item or custom line to the order.".to_string());
    }
    let mut items = Vec::with_capacity(inputs.len());
    for (idx, item) in inputs.iter().enumerate() {
        let name = item.name.trim();
        if name.is_empty() {
            return Err(format!("Item #{} requires a description.", idx + 1));
        }
        if item.quantity <= 0 {
            return Err(format!(
                "Quantity for '{}' must be greater than zero.",
                name
            ));
        }
        if !item.unit_price.is_finite() || item.unit_price < 0.0 {
            return Err(format!("Unit price for '{}' cannot be negative.", name));
        }
        let unit_price = round_currency(item.unit_price);
        let line_total = round_currency(unit_price * item.quantity as f64);
        let sku = if item.sku.trim().is_empty() {
            format!("CUST-{:02}", idx + 1)
        } else {
            item.sku.trim().to_string()
        };
        items.push(PreorderItem {
            id: format!("pi-{}", Uuid::new_v4().simple()),
            product_id: item.product_id.clone(),
            sku,
            name: name.to_string(),
            quantity: item.quantity,
            unit_price,
            custom_details: item.custom_details.trim().to_string(),
            line_total,
        });
    }
    Ok(items)
}

fn row_to_preorder(row: &rusqlite::Row<'_>) -> rusqlite::Result<Preorder> {
    let items_json: String = row.get(11)?;
    let payments_json: String = row.get(15)?;
    let items: Vec<PreorderItem> = serde_json::from_str(&items_json).unwrap_or_default();
    let payments: Vec<PreorderPayment> = serde_json::from_str(&payments_json).unwrap_or_default();
    Ok(Preorder {
        id: row.get(0)?,
        order_number: row.get(1)?,
        order_type: row.get(2)?,
        customer_id: row.get(3)?,
        customer_name: row.get(4)?,
        customer_phone: row.get(5)?,
        status: row.get(6)?,
        due_date: row.get(7)?,
        dimensions: row.get(8)?,
        specifications: row.get(9)?,
        notes: row.get(10)?,
        items,
        total_amount: row.get(12)?,
        deposit_paid: row.get(13)?,
        balance_due: row.get(14)?,
        payments,
        created_at: row.get(16)?,
        updated_at: row.get(17)?,
        created_by: row.get(18)?,
    })
}

pub fn list_preorders(conn: &Connection) -> Result<Vec<Preorder>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, order_number, order_type, customer_id, customer_name, customer_phone,
                    status, due_date, dimensions, specifications, notes,
                    items_json, total_amount, deposit_paid, balance_due, payments_json,
                    created_at, updated_at, created_by
             FROM preorders
             ORDER BY created_at DESC, rowid DESC",
        )
        .map_err(|e| e.to_string())?;

    let rows = stmt
        .query_map([], row_to_preorder)
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

fn get_preorder_by_id(conn: &Connection, preorder_id: &str) -> Result<Preorder, String> {
    conn.query_row(
        "SELECT id, order_number, order_type, customer_id, customer_name, customer_phone,
                status, due_date, dimensions, specifications, notes,
                items_json, total_amount, deposit_paid, balance_due, payments_json,
                created_at, updated_at, created_by
         FROM preorders WHERE id = ?1",
        params![preorder_id],
        row_to_preorder,
    )
    .map_err(|_| format!("Preorder '{}' not found.", preorder_id))
}

pub fn create_preorder(conn: &Connection, req: &NewPreorderRequest) -> Result<Preorder, String> {
    let customer_name = req.customer_name.trim();
    if customer_name.is_empty() {
        return Err("Please select a customer for this order.".to_string());
    }
    let items = build_preorder_items(&req.items)?;
    let total_amount = round_currency(items.iter().map(|i| i.line_total).sum());
    let initial_deposit = round_currency(req.initial_deposit);
    if !initial_deposit.is_finite() || initial_deposit < 0.0 {
        return Err("Initial deposit cannot be negative.".to_string());
    }
    if initial_deposit > total_amount + 0.001 {
        return Err("Initial deposit cannot exceed the order total.".to_string());
    }

    let customer_match: Option<(String, String, String)> = conn
        .query_row(
            "SELECT id, name, phone FROM customers WHERE id = ?1 OR LOWER(name) = LOWER(?2) LIMIT 1",
            params![req.customer_id, customer_name],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .ok();

    let (cust_id, cust_name, cust_phone) = customer_match.unwrap_or_else(|| {
        (
            req.customer_id.trim().to_string(),
            customer_name.to_string(),
            "—".to_string(),
        )
    });

    let existing = list_preorders(conn)?;
    let mut max_seq: i64 = 1041;
    for pre in &existing {
        let digits: String = pre
            .order_number
            .chars()
            .filter(|c| c.is_ascii_digit())
            .collect();
        if let Ok(num) = digits.parse::<i64>() {
            if num > max_seq {
                max_seq = num;
            }
        }
    }
    let order_number = format!("#PRE-{}", max_seq + 1);
    let now_iso = Utc::now().to_rfc3339();
    let cashier_name: String = conn
        .query_row(
            "SELECT cashier_name FROM shift_session WHERE id = 1",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "Elena Rostova".to_string());

    let deposit_payment_code = req
        .deposit_payment_code
        .as_deref()
        .map(normalize_payment_code)
        .filter(|s| !s.is_empty());
    if let Some(code) = &deposit_payment_code {
        if !is_valid_payment_code(code) {
            return Err("Payment code must contain at least 3 digits.".to_string());
        }
    }

    let mut payments = Vec::new();
    if initial_deposit > 0.0 {
        let tender = if req.deposit_tender_method.trim().is_empty() {
            "Cash".to_string()
        } else {
            req.deposit_tender_method.trim().to_string()
        };
        payments.push(PreorderPayment {
            id: format!("pay-{}", Uuid::new_v4().simple()),
            amount: initial_deposit,
            tender_method: tender,
            payment_code: deposit_payment_code,
            paid_at: now_iso.clone(),
            cashier_name: cashier_name.clone(),
            note: "Initial deposit".to_string(),
        });
    }

    let balance_due = (total_amount - initial_deposit).max(0.0);
    let balance_due = round_currency(balance_due);
    let due_date = if req.due_date.trim().is_empty() {
        Utc::now().format("%Y-%m-%d").to_string()
    } else {
        req.due_date.trim().to_string()
    };
    let order_type = if req.order_type.trim().is_empty() {
        "Custom Order".to_string()
    } else {
        req.order_type.trim().to_string()
    };

    let preorder = Preorder {
        id: format!("pre-{}", Uuid::new_v4().simple()),
        order_number,
        order_type,
        customer_id: cust_id,
        customer_name: cust_name,
        customer_phone: cust_phone,
        status: "Pending".to_string(),
        due_date,
        dimensions: req.dimensions.trim().to_string(),
        specifications: req.specifications.trim().to_string(),
        notes: req.notes.trim().to_string(),
        items,
        total_amount,
        deposit_paid: initial_deposit,
        balance_due,
        payments,
        created_at: now_iso.clone(),
        updated_at: now_iso,
        created_by: cashier_name,
    };

    let items_json = serde_json::to_string(&preorder.items).map_err(|e| e.to_string())?;
    let payments_json = serde_json::to_string(&preorder.payments).map_err(|e| e.to_string())?;

    conn.execute(
        "INSERT INTO preorders (
            id, order_number, order_type, customer_id, customer_name, customer_phone,
            status, due_date, dimensions, specifications, notes,
            items_json, total_amount, deposit_paid, balance_due, payments_json,
            created_at, updated_at, created_by
         ) VALUES (
            ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19
         )",
        params![
            preorder.id,
            preorder.order_number,
            preorder.order_type,
            preorder.customer_id,
            preorder.customer_name,
            preorder.customer_phone,
            preorder.status,
            preorder.due_date,
            preorder.dimensions,
            preorder.specifications,
            preorder.notes,
            items_json,
            preorder.total_amount,
            preorder.deposit_paid,
            preorder.balance_due,
            payments_json,
            preorder.created_at,
            preorder.updated_at,
            preorder.created_by,
        ],
    )
    .map_err(|e| format!("Failed to create preorder: {}", e))?;

    Ok(preorder)
}

pub fn update_preorder(conn: &Connection, req: &UpdatePreorderRequest) -> Result<Preorder, String> {
    let existing = get_preorder_by_id(conn, &req.id)?;
    let items = build_preorder_items(&req.items)?;
    let total_amount = round_currency(items.iter().map(|i| i.line_total).sum());
    if total_amount + 0.001 < existing.deposit_paid {
        return Err(format!(
            "Updated total ({:.2}) cannot be less than deposits already collected ({:.2}).",
            total_amount, existing.deposit_paid
        ));
    }

    let balance_due = round_currency((total_amount - existing.deposit_paid).max(0.0));
    let updated_at = Utc::now().to_rfc3339();
    let order_type = if req.order_type.trim().is_empty() {
        existing.order_type.clone()
    } else {
        req.order_type.trim().to_string()
    };
    let status = if req.status.trim().is_empty() {
        existing.status.clone()
    } else {
        req.status.trim().to_string()
    };
    let due_date = if req.due_date.trim().is_empty() {
        existing.due_date.clone()
    } else {
        req.due_date.trim().to_string()
    };

    let items_json = serde_json::to_string(&items).map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE preorders SET
            order_type = ?1,
            status = ?2,
            due_date = ?3,
            dimensions = ?4,
            specifications = ?5,
            notes = ?6,
            items_json = ?7,
            total_amount = ?8,
            balance_due = ?9,
            updated_at = ?10
         WHERE id = ?11",
        params![
            order_type,
            status,
            due_date,
            req.dimensions.trim(),
            req.specifications.trim(),
            req.notes.trim(),
            items_json,
            total_amount,
            balance_due,
            updated_at,
            existing.id,
        ],
    )
    .map_err(|e| format!("Failed to update preorder: {}", e))?;

    get_preorder_by_id(conn, &existing.id)
}

pub fn record_preorder_payment(
    conn: &Connection,
    req: &RecordPreorderPaymentRequest,
) -> Result<Preorder, String> {
    let existing = get_preorder_by_id(conn, &req.preorder_id)?;
    if existing.status == "Cancelled" {
        return Err("Cannot record a payment on a cancelled order.".to_string());
    }
    let amount = round_currency(req.amount);
    if !amount.is_finite() || amount <= 0.0 {
        return Err("Payment amount must be greater than zero.".to_string());
    }
    if amount > existing.balance_due + 0.001 {
        return Err("Payment amount cannot exceed the remaining balance due.".to_string());
    }

    let now_iso = Utc::now().to_rfc3339();
    let cashier_name: String = conn
        .query_row(
            "SELECT cashier_name FROM shift_session WHERE id = 1",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "Elena Rostova".to_string());

    let payment_code = req
        .payment_code
        .as_deref()
        .map(normalize_payment_code)
        .filter(|s| !s.is_empty());
    if let Some(code) = &payment_code {
        if !is_valid_payment_code(code) {
            return Err("Payment code must contain at least 3 digits.".to_string());
        }
    }

    let mut payments = existing.payments.clone();
    payments.push(PreorderPayment {
        id: format!("pay-{}", Uuid::new_v4().simple()),
        amount,
        tender_method: if req.tender_method.trim().is_empty() {
            "Cash".to_string()
        } else {
            req.tender_method.trim().to_string()
        },
        payment_code,
        paid_at: now_iso.clone(),
        cashier_name,
        note: if req.note.trim().is_empty() {
            "Installment payment".to_string()
        } else {
            req.note.trim().to_string()
        },
    });

    let deposit_paid = round_currency(existing.deposit_paid + amount);
    let balance_due = round_currency((existing.total_amount - deposit_paid).max(0.0));
    let payments_json = serde_json::to_string(&payments).map_err(|e| e.to_string())?;

    conn.execute(
        "UPDATE preorders SET
            deposit_paid = ?1,
            balance_due = ?2,
            payments_json = ?3,
            updated_at = ?4
         WHERE id = ?5",
        params![
            deposit_paid,
            balance_due,
            payments_json,
            now_iso,
            existing.id
        ],
    )
    .map_err(|e| format!("Failed to record preorder payment: {}", e))?;

    get_preorder_by_id(conn, &existing.id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db;

    fn setup_db() -> Connection {
        let conn = Connection::open_in_memory().expect("open in-memory sqlite");
        db::init_database(&conn).expect("init schema");
        conn
    }

    #[test]
    fn initializes_seeded_products_and_deliveries() {
        let conn = setup_db();
        let products = list_products(&conn).unwrap();
        assert!(products.len() >= 40);
        let deliveries = list_deliveries(&conn).unwrap();
        assert_eq!(deliveries.len(), 3);
    }

    #[test]
    fn calculates_corporate_discount_and_tax_correctly() {
        let conn = setup_db();
        let cart = get_cart(&conn).unwrap();
        // Seeded cart has Meridian Logistics (Corporate 5%) and 8.25% sales tax
        assert_eq!(cart.customer_name, "Meridian Logistics");
        assert!((cart.discount_rate - 0.05).abs() < 1e-6);
        assert!(cart.discount_amount > 0.0);
        assert!(cart.tax_amount > 0.0);
        assert!(cart.total_due > cart.subtotal - cart.discount_amount);
    }

    fn stock_for(conn: &Connection, id: &str) -> i32 {
        let sql = "SELECT stock_count FROM products WHERE id = ?1";
        conn.query_row(sql, params![id], |r| r.get(0)).unwrap()
    }

    #[test]
    fn checkout_deducts_stock_and_refund_restores_stock_with_pin() {
        let mut conn = setup_db();
        let before_stock = stock_for(&conn, "p-01");

        let cart = get_cart(&conn).unwrap();
        let res = process_checkout(
            &mut conn,
            &CheckoutRequest {
                tender_method: "Cash".to_string(),
                amount_tendered: Some(cart.total_due + 100.0),
                mpesa_phone: None,
                payment_code: None,
            },
        )
        .unwrap();

        assert_eq!(res.receipt.status, "Paid");
        assert!((res.receipt.change_due - 100.0).abs() < 0.01);

        let after_checkout = stock_for(&conn, "p-01");
        assert_eq!(after_checkout, before_stock - 2);

        // Wrong PIN rejected
        let bad_pin = refund_receipt(&mut conn, &res.receipt.id, Some("000000"));
        assert!(bad_pin.is_err());

        // Valid manager PIN restores stock
        let refunded = refund_receipt(&mut conn, &res.receipt.id, Some("999999")).unwrap();
        assert_eq!(refunded.status, "Refunded");

        let after_refund = stock_for(&conn, "p-01");
        assert_eq!(after_refund, before_stock);
    }

    #[test]
    fn accept_delivery_qc_posts_stock_idempotently() {
        let mut conn = setup_db();
        let before_p01 = stock_for(&conn, "p-01");
        let order = get_delivery_order(&conn, Some("del-1")).unwrap();
        let posted = accept_delivery_qc(&mut conn, &order).unwrap();
        assert_eq!(posted.status, "Posted to Branch");

        let after_first = stock_for(&conn, "p-01");
        assert_eq!(after_first, before_p01 + 30);

        // Second accept call must NOT double-increment branch stock
        let _ = accept_delivery_qc(&mut conn, &posted).unwrap();
        let after_second = stock_for(&conn, "p-01");
        assert_eq!(after_second, after_first);
    }

    #[test]
    fn delivery_attachment_validation_and_crud() {
        let conn = setup_db();
        let bad_mime = add_delivery_attachment(
            &conn,
            &NewDeliveryAttachmentRequest {
                delivery_id: "del-1".to_string(),
                file_name: "payload.exe".to_string(),
                mime_type: "application/x-msdownload".to_string(),
                size_bytes: 120,
                data_url: "data:application/octet-stream;base64,AAAA".to_string(),
                source: "desktop".to_string(),
            },
        );
        assert!(bad_mime.is_err());

        let saved = add_delivery_attachment(
            &conn,
            &NewDeliveryAttachmentRequest {
                delivery_id: "del-1".to_string(),
                file_name: "../../delivery_note.pdf".to_string(),
                mime_type: "application/pdf".to_string(),
                size_bytes: 2048,
                data_url: "data:application/pdf;base64,JVBERi0xLjQK".to_string(),
                source: "desktop".to_string(),
            },
        )
        .unwrap();
        assert_eq!(saved.file_name, "delivery_note.pdf");

        let listed = list_delivery_attachments(&conn, "del-1").unwrap();
        assert_eq!(listed.len(), 1);
        let del = get_delivery_order(&conn, Some("del-1")).unwrap();
        assert_eq!(del.attachments_count, 1);

        delete_delivery_attachment(&conn, &saved.id).unwrap();
        let remaining = list_delivery_attachments(&conn, "del-1").unwrap();
        assert!(remaining.is_empty());
    }

    #[test]
    fn persists_receipt_customization_settings() {
        let conn = setup_db();
        let mut settings = get_settings(&conn).unwrap();
        assert_eq!(settings.receipt_paper_width, "80mm");
        settings.receipt_business_name = "SCACE EXPRESS".to_string();
        settings.receipt_paper_width = "58mm".to_string();
        settings.receipt_show_qr_code = true;
        settings.receipt_show_tax_breakdown = false;

        let updated = update_settings(&conn, &settings).unwrap();
        assert_eq!(updated.receipt_business_name, "SCACE EXPRESS");
        assert_eq!(updated.receipt_paper_width, "58mm");
        assert!(updated.receipt_show_qr_code);
        assert!(!updated.receipt_show_tax_breakdown);
    }

    #[test]
    fn creates_customizes_and_tracks_preorder_deposits_and_balance() {
        let conn = setup_db();
        let initial = list_preorders(&conn).unwrap();
        assert_eq!(initial.len(), 3);

        let created = create_preorder(
            &conn,
            &NewPreorderRequest {
                order_type: "Custom Order".to_string(),
                customer_id: "c-104".to_string(),
                customer_name: "Meridian Logistics".to_string(),
                due_date: "2026-12-18".to_string(),
                dimensions: "180cm x 90cm".to_string(),
                specifications: "Custom steel enclosure with RFID cutout".to_string(),
                notes: "Notify site lead on completion".to_string(),
                items: vec![NewPreorderItemInput {
                    product_id: None,
                    sku: "CUST-ENC".to_string(),
                    name: "Custom RFID Enclosure".to_string(),
                    quantity: 2,
                    unit_price: 250.0,
                    custom_details: "Powder coated black".to_string(),
                }],
                initial_deposit: 200.0,
                deposit_tender_method: "M-Pesa STK".to_string(),
                deposit_payment_code: Some("MP409".to_string()),
            },
        )
        .unwrap();

        assert!((created.total_amount - 500.0).abs() < 0.01);
        assert!((created.deposit_paid - 200.0).abs() < 0.01);
        assert!((created.balance_due - 300.0).abs() < 0.01);
        assert_eq!(created.payments.len(), 1);
        assert_eq!(created.payments[0].payment_code.as_deref(), Some("MP409"));

        let overpay = record_preorder_payment(
            &conn,
            &RecordPreorderPaymentRequest {
                preorder_id: created.id.clone(),
                amount: 400.0,
                tender_method: "Cash".to_string(),
                payment_code: None,
                note: "Too much".to_string(),
            },
        );
        assert!(overpay.is_err());

        let short_code = record_preorder_payment(
            &conn,
            &RecordPreorderPaymentRequest {
                preorder_id: created.id.clone(),
                amount: 100.0,
                tender_method: "M-Pesa STK".to_string(),
                payment_code: Some("12".to_string()),
                note: "Short code".to_string(),
            },
        );
        assert!(short_code.is_err());

        let settled = record_preorder_payment(
            &conn,
            &RecordPreorderPaymentRequest {
                preorder_id: created.id.clone(),
                amount: 300.0,
                tender_method: "Cash".to_string(),
                payment_code: Some("8421".to_string()),
                note: "Final balance".to_string(),
            },
        )
        .unwrap();
        assert!((settled.deposit_paid - 500.0).abs() < 0.01);
        assert!(settled.balance_due.abs() < 0.01);
        assert_eq!(settled.payments.len(), 2);
        assert_eq!(settled.payments[1].payment_code.as_deref(), Some("8421"));

        let updated = update_preorder(
            &conn,
            &UpdatePreorderRequest {
                id: created.id.clone(),
                order_type: "Custom Order".to_string(),
                status: "Ready for Pickup".to_string(),
                due_date: "2026-12-20".to_string(),
                dimensions: "185cm x 90cm".to_string(),
                specifications: "Updated RFID cutout + rubber gasket".to_string(),
                notes: "Ready at Bay 2".to_string(),
                items: vec![NewPreorderItemInput {
                    product_id: None,
                    sku: "CUST-ENC".to_string(),
                    name: "Custom RFID Enclosure".to_string(),
                    quantity: 2,
                    unit_price: 275.0,
                    custom_details: "Added rubber gasket".to_string(),
                }],
            },
        )
        .unwrap();
        assert_eq!(updated.status, "Ready for Pickup");
        assert!((updated.total_amount - 550.0).abs() < 0.01);
        assert!((updated.balance_due - 50.0).abs() < 0.01);
    }

    #[test]
    fn validates_manual_payment_code_during_mobile_checkout() {
        let mut conn = setup_db();
        let too_short = process_checkout(
            &mut conn,
            &CheckoutRequest {
                tender_method: "M-Pesa STK".to_string(),
                amount_tendered: None,
                mpesa_phone: None,
                payment_code: Some("12".to_string()),
            },
        );
        assert!(too_short.is_err());

        let ok = process_checkout(
            &mut conn,
            &CheckoutRequest {
                tender_method: "M-Pesa STK".to_string(),
                amount_tendered: None,
                mpesa_phone: None,
                payment_code: Some("tx409".to_string()),
            },
        )
        .unwrap();
        assert_eq!(ok.receipt.payment_code.as_deref(), Some("TX409"));
    }

    #[test]
    fn variant_addon_cart_stock_and_failed_print_queue_lifecycle() {
        let mut conn = setup_db();
        let sel = AddToCartSelection {
            variant_id: Some("v-p06-lte".to_string()),
            addon_ids: vec!["add-p06-cradle".to_string()],
            quantity: Some(2),
        };
        let cart = add_to_cart(&conn, "p-06", Some(&sel)).unwrap();
        let line = cart
            .items
            .iter()
            .find(|i| i.variant_id.as_deref() == Some("v-p06-lte"))
            .expect("variant line in cart");
        assert!((line.unit_price - 553.0).abs() < 0.01);
        assert_eq!(line.addons.len(), 1);

        let checkout = process_checkout(
            &mut conn,
            &CheckoutRequest {
                tender_method: "Cash".to_string(),
                amount_tendered: Some(cart.total_due + 10.0),
                mpesa_phone: None,
                payment_code: None,
            },
        )
        .unwrap();
        assert!(checkout.fallback_to_browser);
        assert!(checkout.failed_print_job_id.is_some());

        let jobs = list_print_jobs(&conn).unwrap();
        assert_eq!(jobs.len(), 1);
        assert_eq!(jobs[0].status, "failed");

        let retried = retry_print_job(&conn, &jobs[0].id).unwrap();
        assert!(!retried.ok);
        let jobs_after = list_print_jobs(&conn).unwrap();
        assert_eq!(jobs_after[0].attempts, 2);

        let p06_after = get_product_by_id(&conn, "p-06").unwrap();
        let lte_after = p06_after
            .variants
            .iter()
            .find(|v| v.id == "v-p06-lte")
            .unwrap();
        assert_eq!(lte_after.stock_count, 3);

        let _ = refund_receipt(&mut conn, &checkout.receipt.id, Some("999999")).unwrap();
        let p06_restored = get_product_by_id(&conn, "p-06").unwrap();
        let lte_restored = p06_restored
            .variants
            .iter()
            .find(|v| v.id == "v-p06-lte")
            .unwrap();
        assert_eq!(lte_restored.stock_count, 5);
    }
}
