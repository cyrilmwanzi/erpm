use chrono::Utc;
use rusqlite::{params, Connection, Result};

pub fn init_database(conn: &Connection) -> Result<()> {
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS products (
            id TEXT PRIMARY KEY,
            sku TEXT NOT NULL UNIQUE,
            barcode TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            unit_price REAL NOT NULL,
            stock_count INTEGER NOT NULL,
            hq_stock INTEGER NOT NULL DEFAULT 0,
            wh_stock INTEGER NOT NULL DEFAULT 0,
            is_service INTEGER NOT NULL DEFAULT 0,
            variants_json TEXT NOT NULL DEFAULT '[]',
            addons_json TEXT NOT NULL DEFAULT '[]'
        );

        CREATE TABLE IF NOT EXISTS cart_meta (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            order_number TEXT NOT NULL,
            next_seq INTEGER NOT NULL,
            customer_name TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS cart_items (
            line_key TEXT PRIMARY KEY,
            product_id TEXT NOT NULL,
            sku TEXT NOT NULL,
            name TEXT NOT NULL,
            variant_id TEXT,
            variant_label TEXT,
            base_unit_price REAL,
            addons_json TEXT NOT NULL DEFAULT '[]',
            unit_price REAL NOT NULL,
            quantity INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS held_orders (
            id TEXT PRIMARY KEY,
            order_number TEXT NOT NULL,
            customer_name TEXT NOT NULL,
            parked_at TEXT NOT NULL,
            items_json TEXT NOT NULL,
            total_amount REAL NOT NULL
        );

        CREATE TABLE IF NOT EXISTS receipts (
            id TEXT PRIMARY KEY,
            receipt_number TEXT NOT NULL UNIQUE,
            created_at TEXT NOT NULL,
            time_label TEXT NOT NULL,
            customer_name TEXT NOT NULL,
            item_count INTEGER NOT NULL,
            items_json TEXT NOT NULL,
            tender_method TEXT NOT NULL,
            subtotal REAL NOT NULL,
            discount_amount REAL NOT NULL,
            tax_amount REAL NOT NULL,
            total_amount REAL NOT NULL,
            amount_tendered REAL NOT NULL,
            change_due REAL NOT NULL,
            mpesa_phone TEXT,
            payment_code TEXT,
            status TEXT NOT NULL,
            cashier_name TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS customers (
            id TEXT PRIMARY KEY,
            account_id TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            phone TEXT NOT NULL,
            email TEXT NOT NULL,
            account_type TEXT NOT NULL,
            price_tier TEXT NOT NULL,
            credit_limit REAL NOT NULL,
            lifetime_spend REAL NOT NULL,
            balance_due REAL NOT NULL,
            tax_id TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS stock_requests (
            id TEXT PRIMARY KEY,
            request_id TEXT NOT NULL UNIQUE,
            priority TEXT NOT NULL,
            source_warehouse TEXT NOT NULL,
            sku TEXT NOT NULL,
            product_name TEXT NOT NULL,
            quantity INTEGER NOT NULL,
            needed_by TEXT NOT NULL,
            requested_by TEXT NOT NULL,
            notes TEXT NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS delivery_orders (
            id TEXT PRIMARY KEY,
            po_number TEXT NOT NULL,
            grn_number TEXT NOT NULL,
            supplier_name TEXT NOT NULL,
            delivered_at TEXT NOT NULL,
            status TEXT NOT NULL,
            inspector_name TEXT NOT NULL,
            batch_ref TEXT NOT NULL,
            qc_notes TEXT NOT NULL,
            checklist_packaging INTEGER NOT NULL,
            checklist_batch INTEGER NOT NULL,
            checklist_quantities INTEGER NOT NULL,
            checklist_no_damage INTEGER NOT NULL,
            lines_json TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS delivery_attachments (
            id TEXT PRIMARY KEY,
            delivery_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            mime_type TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            data_url TEXT NOT NULL,
            source TEXT NOT NULL,
            uploaded_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS shift_session (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            shift_id TEXT NOT NULL,
            branch_name TEXT NOT NULL,
            register_name TEXT NOT NULL,
            cashier_name TEXT NOT NULL,
            cashier_email TEXT NOT NULL,
            opened_at TEXT NOT NULL,
            opening_float REAL NOT NULL,
            status TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS terminal_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            branch_location TEXT NOT NULL,
            register_number TEXT NOT NULL,
            price_list TEXT NOT NULL,
            tax_rate REAL NOT NULL,
            mpesa_enabled INTEGER NOT NULL,
            mpesa_till TEXT NOT NULL,
            emv_card_enabled INTEGER NOT NULL,
            auto_open_drawer INTEGER NOT NULL,
            printer_type TEXT NOT NULL,
            printer_name TEXT NOT NULL,
            printer_target TEXT NOT NULL,
            printer_baud INTEGER NOT NULL,
            scanner_mode TEXT NOT NULL,
            scanner_name TEXT NOT NULL,
            scanner_port TEXT NOT NULL,
            scanner_baud INTEGER NOT NULL,
            auto_print_receipt INTEGER NOT NULL,
            email_digital_receipt INTEGER NOT NULL,
            require_manager_pin_for_refunds INTEGER NOT NULL,
            manager_pin TEXT NOT NULL,
            blind_cash_count INTEGER NOT NULL,
            receipt_business_name TEXT NOT NULL DEFAULT 'SCACE POS',
            receipt_header_subtitle TEXT NOT NULL DEFAULT 'Retail & Industrial Supply',
            receipt_address_line TEXT NOT NULL DEFAULT '420 West Fulton Market, Chicago',
            receipt_phone TEXT NOT NULL DEFAULT '+254 700 409 281',
            receipt_tax_pin TEXT NOT NULL DEFAULT 'PIN: P051224811A',
            receipt_footer_message TEXT NOT NULL DEFAULT 'Thank you for your business',
            receipt_promo_line TEXT NOT NULL DEFAULT 'Returns accepted within 14 days with original receipt.',
            receipt_paper_width TEXT NOT NULL DEFAULT '80mm',
            receipt_show_logo INTEGER NOT NULL DEFAULT 1,
            receipt_show_cashier INTEGER NOT NULL DEFAULT 1,
            receipt_show_customer INTEGER NOT NULL DEFAULT 1,
            receipt_show_tax_breakdown INTEGER NOT NULL DEFAULT 1,
            receipt_show_barcode INTEGER NOT NULL DEFAULT 1,
            receipt_show_qr_code INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS preorders (
            id TEXT PRIMARY KEY,
            order_number TEXT NOT NULL UNIQUE,
            order_type TEXT NOT NULL,
            customer_id TEXT NOT NULL,
            customer_name TEXT NOT NULL,
            customer_phone TEXT NOT NULL,
            status TEXT NOT NULL,
            due_date TEXT NOT NULL,
            dimensions TEXT NOT NULL,
            specifications TEXT NOT NULL,
            notes TEXT NOT NULL,
            items_json TEXT NOT NULL,
            total_amount REAL NOT NULL,
            deposit_paid REAL NOT NULL,
            balance_due REAL NOT NULL,
            payments_json TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            created_by TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS print_jobs (
            id TEXT PRIMARY KEY,
            job_type TEXT NOT NULL,
            target_id TEXT NOT NULL,
            reference_number TEXT NOT NULL,
            paper_width TEXT NOT NULL,
            printer_type TEXT NOT NULL,
            printer_target TEXT NOT NULL,
            status TEXT NOT NULL,
            attempts INTEGER NOT NULL,
            last_error TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        ",
    )?;

    // Forward-migrations for existing desktop SQLite files
    let migrations = [
        "ALTER TABLE products ADD COLUMN hq_stock INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE products ADD COLUMN wh_stock INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE products ADD COLUMN variants_json TEXT NOT NULL DEFAULT '[]'",
        "ALTER TABLE products ADD COLUMN addons_json TEXT NOT NULL DEFAULT '[]'",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_business_name TEXT NOT NULL DEFAULT 'SCACE POS'",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_header_subtitle TEXT NOT NULL DEFAULT 'Retail & Industrial Supply'",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_address_line TEXT NOT NULL DEFAULT '420 West Fulton Market, Chicago'",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_phone TEXT NOT NULL DEFAULT '+254 700 409 281'",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_tax_pin TEXT NOT NULL DEFAULT 'PIN: P051224811A'",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_footer_message TEXT NOT NULL DEFAULT 'Thank you for your business'",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_promo_line TEXT NOT NULL DEFAULT 'Returns accepted within 14 days with original receipt.'",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_paper_width TEXT NOT NULL DEFAULT '80mm'",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_show_logo INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_show_cashier INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_show_customer INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_show_tax_breakdown INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_show_barcode INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE terminal_settings ADD COLUMN receipt_show_qr_code INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE receipts ADD COLUMN payment_code TEXT",
    ];
    for sql in migrations {
        let _ = conn.execute(sql, []);
    }

    migrate_cart_items_if_needed(conn)?;
    seed_if_empty(conn)?;
    backfill_product_variants_and_addons(conn)?;
    Ok(())
}

fn migrate_cart_items_if_needed(conn: &Connection) -> Result<()> {
    let mut has_line_key = false;
    {
        let mut stmt = conn.prepare("PRAGMA table_info(cart_items)")?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let col_name: String = row.get(1)?;
            if col_name == "line_key" {
                has_line_key = true;
                break;
            }
        }
    }
    if !has_line_key {
        conn.execute_batch(
            "
            ALTER TABLE cart_items RENAME TO cart_items_legacy;
            CREATE TABLE cart_items (
                line_key TEXT PRIMARY KEY,
                product_id TEXT NOT NULL,
                sku TEXT NOT NULL,
                name TEXT NOT NULL,
                variant_id TEXT,
                variant_label TEXT,
                base_unit_price REAL,
                addons_json TEXT NOT NULL DEFAULT '[]',
                unit_price REAL NOT NULL,
                quantity INTEGER NOT NULL
            );
            INSERT INTO cart_items (line_key, product_id, sku, name, variant_id, variant_label, base_unit_price, addons_json, unit_price, quantity)
            SELECT product_id || '::base::plain', product_id, sku, name, NULL, NULL, unit_price, '[]', unit_price, quantity
            FROM cart_items_legacy;
            DROP TABLE cart_items_legacy;
            ",
        )?;
    }
    Ok(())
}

type ProductVariantAddonSeed = (
    &'static str,
    Option<&'static str>,
    Option<i32>,
    String,
    String,
);

#[rustfmt::skip]
fn product_variants_and_addons_seed() -> Vec<ProductVariantAddonSeed> {
    vec![
        (
            "p-04",
            None,
            None,
            serde_json::json!([
                { "id": "v-p04-4x6", "label": "4x6 in · Matte Direct (12 Rolls)", "sku": "SKU-3104-46", "barcode": "6901234531044", "unitPrice": 67.4, "stockCount": 38, "hqStock": 55, "whStock": 130 },
                { "id": "v-p04-2x1", "label": "2x1 in · Cryo Adhesive (24 Rolls)", "sku": "SKU-3104-21", "barcode": "6901234531051", "unitPrice": 82.0, "stockCount": 18, "hqStock": 28, "whStock": 60 },
                { "id": "v-p04-4x2", "label": "4x2 in · Weatherproof Poly (10 Rolls)", "sku": "SKU-3104-42", "barcode": "6901234531068", "unitPrice": 94.5, "stockCount": 8, "hqStock": 12, "whStock": 30 }
            ]).to_string(),
            serde_json::json!([
                { "id": "add-p04-core", "name": "76mm Industrial Spindle Core Adapter", "sku": "ADD-CORE76", "price": 12.0 },
                { "id": "add-p04-clean", "name": "Thermal Printhead Cleaning Swabs (10pk)", "sku": "ADD-SWAB10", "price": 9.5 }
            ]).to_string(),
        ),
        (
            "p-06",
            None,
            Some(14),
            serde_json::json!([
                { "id": "v-p06-wifi", "label": "Wi-Fi 6 + USB-C · 32GB", "sku": "SKU-1042-WF", "barcode": "6901234510421", "unitPrice": 420.0, "stockCount": 9, "hqStock": 18, "whStock": 34 },
                { "id": "v-p06-lte", "label": "4G LTE + Dual SIM · 64GB", "sku": "SKU-1042-LT", "barcode": "6901234510438", "unitPrice": 495.0, "stockCount": 5, "hqStock": 10, "whStock": 20 },
                { "id": "v-p06-rfid", "label": "UHF RFID Pistol Grip · 64GB", "sku": "SKU-1042-RF", "barcode": "6901234510445", "unitPrice": 640.0, "stockCount": 0, "hqStock": 4, "whStock": 12 }
            ]).to_string(),
            serde_json::json!([
                { "id": "add-p06-cradle", "name": "Single-Slot Desktop Charging Dock", "sku": "ADD-DOCK1", "price": 58.0 },
                { "id": "add-p06-boot", "name": "Shockproof Bumper & Hand Strap", "sku": "ADD-BOOT", "price": 24.0 },
                { "id": "add-p06-warr", "name": "2-Year Rapid Hardware Swap Plan", "sku": "ADD-SWAP2", "price": 85.0 }
            ]).to_string(),
        ),
        (
            "p-07",
            None,
            None,
            serde_json::json!([
                { "id": "v-p07-usb", "label": "203 DPI · USB + Serial", "sku": "SKU-6120-US", "barcode": "6901234561201", "unitPrice": 340.0, "stockCount": 5, "hqStock": 11, "whStock": 28 },
                { "id": "v-p07-lan", "label": "300 DPI · Ethernet + Bluetooth", "sku": "SKU-6120-LN", "barcode": "6901234561218", "unitPrice": 415.0, "stockCount": 4, "hqStock": 8, "whStock": 20 }
            ]).to_string(),
            serde_json::json!([
                { "id": "add-p07-cutter", "name": "Factory Auto-Cutter Module", "sku": "ADD-CUT", "price": 65.0 },
                { "id": "add-p07-calib", "name": "Pre-Delivery Ribbon & Label Calibration", "sku": "ADD-CAL", "price": 30.0 }
            ]).to_string(),
        ),
        (
            "p-10",
            None,
            None,
            serde_json::json!([
                { "id": "v-p10-std", "label": "Standard Range · BLE 5.0", "sku": "SKU-4018-SR", "barcode": "6901234540183", "unitPrice": 210.0, "stockCount": 19, "hqStock": 30, "whStock": 62 },
                { "id": "v-p10-ext", "label": "Extended Range · Dual Battery", "sku": "SKU-4018-ER", "barcode": "6901234540190", "unitPrice": 265.0, "stockCount": 8, "hqStock": 15, "whStock": 30 }
            ]).to_string(),
            serde_json::json!([
                { "id": "add-p10-gloves", "name": "Ambidextrous Trigger Mount Kit (5pk)", "sku": "ADD-TRIG5", "price": 32.0 },
                { "id": "add-p10-batt", "name": "Spare 900mAh Quick-Swap Battery", "sku": "ADD-BAT9", "price": 28.0 }
            ]).to_string(),
        ),
        (
            "p-12",
            None,
            None,
            serde_json::json!([
                { "id": "v-p12-80usb", "label": "80mm · USB + Ethernet + Serial", "sku": "SKU-4040-80", "barcode": "6901234540404", "unitPrice": 385.0, "stockCount": 10, "hqStock": 21, "whStock": 48 },
                { "id": "v-p12-58lan", "label": "58mm Spacer Kit · Wi-Fi + LAN", "sku": "SKU-4040-58", "barcode": "6901234540411", "unitPrice": 430.0, "stockCount": 4, "hqStock": 9, "whStock": 20 }
            ]).to_string(),
            serde_json::json!([
                { "id": "add-p12-paper", "name": "Starter 80mm Paper Box (12 Rolls)", "sku": "ADD-PPR12", "price": 19.5 },
                { "id": "add-p12-rj12", "name": "Shielded RJ12 Cash Drawer Cable", "sku": "ADD-RJ12", "price": 14.0 },
                { "id": "add-p12-wall", "name": "Under-Counter Vertical Mount Bracket", "sku": "ADD-WALL", "price": 22.0 }
            ]).to_string(),
        ),
        (
            "p-16",
            None,
            None,
            serde_json::json!([
                { "id": "v-p16-150", "label": "150kg Platform · RS-232", "sku": "SKU-4089-150", "barcode": "6901234540893", "unitPrice": 520.0, "stockCount": 5, "hqStock": 8, "whStock": 18 },
                { "id": "v-p16-300", "label": "300kg Reinforced · USB + RS-232", "sku": "SKU-4089-300", "barcode": "6901234540909", "unitPrice": 690.0, "stockCount": 2, "hqStock": 4, "whStock": 8 }
            ]).to_string(),
            serde_json::json!([
                { "id": "add-p16-cert", "name": "Weights & Measures Calibration Cert", "sku": "ADD-WMC", "price": 45.0 }
            ]).to_string(),
        ),
        (
            "p-17",
            None,
            None,
            serde_json::json!([
                { "id": "v-p17-paper", "label": "Paper Inlay · Carton & Retail", "sku": "SKU-5595-PP", "barcode": "6901234555958", "unitPrice": 92.0, "stockCount": 40, "hqStock": 85, "whStock": 220 },
                { "id": "v-p17-metal", "label": "On-Metal Foam · Pallet Racks", "sku": "SKU-5595-OM", "barcode": "6901234555965", "unitPrice": 148.0, "stockCount": 16, "hqStock": 35, "whStock": 90 }
            ]).to_string(),
            serde_json::json!([
                { "id": "add-p17-encode", "name": "Pre-Encoded EPC Sequence Batching", "sku": "ADD-EPC", "price": 25.0 }
            ]).to_string(),
        ),
        (
            "p-25",
            Some("Thermal Receipt Paper (24-pk)"),
            None,
            serde_json::json!([
                { "id": "v-p25-80", "label": "80mm × 80mm · BPA-Free", "sku": "SKU-2225-80", "barcode": "6901234522257", "unitPrice": 36.0, "stockCount": 140, "hqStock": 280, "whStock": 600 },
                { "id": "v-p25-58", "label": "58mm × 50mm · Compact Roll", "sku": "SKU-2225-58", "barcode": "6901234522264", "unitPrice": 27.5, "stockCount": 70, "hqStock": 140, "whStock": 300 }
            ]).to_string(),
            "[]".to_string(),
        ),
        (
            "p-47",
            Some("Bluetooth Mobile Receipt Printer"),
            Some(11),
            serde_json::json!([
                { "id": "v-p47-58", "label": "58mm Pocket · BLE + USB-C", "sku": "SKU-4142-58", "barcode": "6901234541425", "unitPrice": 228.0, "stockCount": 8, "hqStock": 17, "whStock": 40 },
                { "id": "v-p47-80", "label": "80mm Belt-Clip · Wi-Fi + BLE", "sku": "SKU-4142-80", "barcode": "6901234541432", "unitPrice": 289.0, "stockCount": 3, "hqStock": 8, "whStock": 18 }
            ]).to_string(),
            serde_json::json!([
                { "id": "add-p47-case", "name": "IP54 Ballistic Nylon Belt Holster", "sku": "ADD-HLST", "price": 21.0 },
                { "id": "add-p47-rolls", "name": "Mobile Thermal Roll Pack (10ct)", "sku": "ADD-MROLL", "price": 16.0 }
            ]).to_string(),
        ),
    ]
}

fn backfill_product_variants_and_addons(conn: &Connection) -> Result<()> {
    for seed in product_variants_and_addons_seed() {
        let (id, name_override, stock_override, variants_json, addons_json) = seed;
        let existing_variants: String = conn
            .query_row(
                "SELECT variants_json FROM products WHERE id = ?1",
                params![id],
                |r| r.get(0),
            )
            .unwrap_or_else(|_| "[]".to_string());
        if existing_variants.trim() == "[]" || existing_variants.trim().is_empty() {
            conn.execute(
                "UPDATE products SET variants_json = ?1, addons_json = ?2 WHERE id = ?3",
                params![variants_json, addons_json, id],
            )?;
            if let Some(new_name) = name_override {
                conn.execute(
                    "UPDATE products SET name = ?1 WHERE id = ?2",
                    params![new_name, id],
                )?;
            }
            if let Some(new_stock) = stock_override {
                conn.execute(
                    "UPDATE products SET stock_count = ?1 WHERE id = ?2",
                    params![new_stock, id],
                )?;
            }
        }
    }
    Ok(())
}

type SeedProductRow = (
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    f64,
    i32,
    i32,
    i32,
    i32,
);

type SeedCustomerRow = (
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    f64,
    f64,
    f64,
    &'static str,
);

type SeedReceiptRow = (
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    i32,
    &'static str,
    f64,
    f64,
    &'static str,
);

#[rustfmt::skip]
fn seed_products() -> Vec<SeedProductRow> {
    vec![
        ("p-01", "SKU-4012", "6901234540121", "Industrial Barcode Scanner X4", "Hardware", 168.50, 42, 118, 240, 0),
        ("p-02", "SKU-5590", "6901234555903", "RFID Smart Gate Sensor Module", "RFID & Sensors", 315.00, 18, 24, 65, 0),
        ("p-03", "SKU-2218", "6901234522189", "Thermal Shipping Label Roll (1000ct)", "Consumables", 28.40, 140, 320, 850, 0),
        ("p-04", "SKU-3104", "6901234531044", "Heavy-Duty Thermal Labels (Case)", "Consumables", 67.40, 64, 95, 220, 0),
        ("p-05", "SKU-7804", "6901234578049", "Hydraulic Pallet Jack 2.5T", "Hardware", 485.00, 6, 14, 32, 0),
        ("p-06", "SKU-1042", "6901234510421", "Handheld Rugged POS Terminal", "Hardware", 420.00, 12, 28, 54, 0),
        ("p-07", "SKU-6120", "6901234561201", "Zebra Desktop Label Printer", "Hardware", 340.00, 9, 19, 48, 0),
        ("p-08", "SKU-8810", "6901234588109", "Anti-Static Packing Tape (36-pk)", "Consumables", 54.00, 85, 160, 410, 0),
        ("p-09", "SRV-201", "6901234502011", "On-Site Scanner Calibration", "Services", 125.00, 999, 999, 999, 1),
        ("p-10", "SKU-4018", "6901234540183", "Wireless 2D Ring Scanner Pro", "Hardware", 210.00, 27, 45, 92, 0),
        ("p-11", "SKU-4025", "6901234540251", "Omnidirectional Countertop Scanner", "Hardware", 195.00, 19, 34, 70, 0),
        ("p-12", "SKU-4040", "6901234540404", "Epson TM-T88VII Thermal Printer", "Hardware", 385.00, 14, 30, 68, 0),
        ("p-13", "SKU-4051", "6901234540510", "Heavy-Duty RJ12 Steel Cash Drawer", "Hardware", 145.00, 22, 40, 85, 0),
        ("p-14", "SKU-4062", "6901234540626", "Dual-Screen Pole Customer Display", "Hardware", 160.00, 11, 22, 44, 0),
        ("p-15", "SKU-4073", "6901234540732", "EMV Contactless Card Dock S700", "Hardware", 275.00, 16, 35, 72, 0),
        ("p-16", "SKU-4089", "6901234540893", "Industrial Dock Scale 150kg", "Hardware", 520.00, 7, 12, 26, 0),
        ("p-17", "SKU-5595", "6901234555958", "UHF Passive RFID Tag Roll (500ct)", "RFID & Sensors", 92.00, 56, 120, 310, 0),
        ("p-18", "SKU-5602", "6901234556023", "Cold-Chain BLE Temp Logger", "RFID & Sensors", 78.50, 38, 84, 150, 0),
        ("p-19", "SKU-5614", "6901234556146", "Dock Door Motion Beacon V2", "RFID & Sensors", 134.00, 24, 48, 96, 0),
        ("p-20", "SKU-5629", "6901234556290", "NFC Asset Tracking Sticker Pack", "RFID & Sensors", 44.00, 110, 220, 480, 0),
        ("p-21", "SKU-5637", "6901234556375", "Long-Range UHF Reader Antenna", "RFID & Sensors", 265.00, 13, 21, 50, 0),
        ("p-22", "SKU-5648", "6901234556481", "Warehouse Humidity Probe IoT", "RFID & Sensors", 112.00, 29, 52, 108, 0),
        ("p-23", "SKU-5655", "6901234556559", "Pallet Fork Proximity Sensor", "RFID & Sensors", 188.00, 15, 29, 60, 0),
        ("p-24", "SKU-5661", "6901234556610", "Automated Conveyor Photo-Eye", "RFID & Sensors", 96.00, 31, 64, 140, 0),
        ("p-25", "SKU-2225", "6901234522257", "80mm BPA-Free Receipt Paper (24-pk)", "Consumables", 36.00, 210, 420, 900, 0),
        ("p-26", "SKU-2231", "6901234522318", "Wax-Resin Thermal Ribbon (12-pk)", "Consumables", 84.00, 75, 145, 310, 0),
        ("p-27", "SKU-2244", "6901234522448", "Tamper-Evident Security Seals (500ct)", "Consumables", 49.50, 94, 180, 400, 0),
        ("p-28", "SKU-2259", "6901234522592", "Pallet Stretch Wrap 18-in (4-pk)", "Consumables", 68.00, 48, 112, 260, 0),
        ("p-29", "SKU-2263", "6901234522639", "Barcode Asset Poly Labels (2000ct)", "Consumables", 59.00, 62, 130, 290, 0),
        ("p-30", "SKU-2270", "6901234522707", "ESD Shielding Shipping Pouches (100ct)", "Consumables", 42.00, 130, 240, 520, 0),
        ("p-31", "SKU-2288", "6901234522882", "Thermal Cleaning Cards (50-pk)", "Consumables", 24.50, 88, 190, 410, 0),
        ("p-32", "SKU-2294", "6901234522943", "Water-Activated Kraft Tape (10-pk)", "Consumables", 46.00, 72, 140, 320, 0),
        ("p-33", "SRV-205", "6901234502059", "Printer Head Preventive Maintenance", "Services", 95.00, 999, 999, 999, 1),
        ("p-34", "SRV-212", "6901234502127", "RFID Gate RF Tuning & Audit", "Services", 240.00, 999, 999, 999, 1),
        ("p-35", "SRV-219", "6901234502196", "POS Terminal Firmware Provisioning", "Services", 75.00, 999, 999, 999, 1),
        ("p-36", "SRV-224", "6901234502240", "Annual Hardware Swap Warranty", "Services", 180.00, 999, 999, 999, 1),
        ("p-37", "SRV-230", "6901234502301", "Cashier Shift Training Session", "Services", 150.00, 999, 999, 999, 1),
        ("p-38", "SKU-4101", "6901234541012", "USB-C Coiled Scanner Cable (3m)", "Hardware", 22.00, 115, 210, 460, 0),
        ("p-39", "SKU-4115", "6901234541159", "4-Bay Handheld Charging Cradle", "Hardware", 178.00, 17, 36, 74, 0),
        ("p-40", "SKU-4129", "6901234541296", "Industrial Tablet Forklift Mount", "Hardware", 132.00, 21, 44, 88, 0),
        ("p-41", "SKU-4136", "6901234541364", "PoE Network Print Server Adapter", "Hardware", 89.00, 33, 62, 130, 0),
        ("p-42", "SKU-5672", "6901234556726", "Ultrasonic Bin Level Sensor", "RFID & Sensors", 118.00, 26, 49, 102, 0),
        ("p-43", "SKU-5680", "6901234556801", "Smart Shelf Weight Strip 1.2m", "RFID & Sensors", 215.00, 0, 16, 40, 0),
        ("p-44", "SKU-2305", "6901234523056", "Cryo-Grade Barcode Labels (1000ct)", "Consumables", 74.00, 41, 88, 190, 0),
        ("p-45", "SKU-2312", "6901234523124", "Hazardous Mat Warning Placards (50pk)", "Consumables", 38.00, 67, 135, 290, 0),
        ("p-46", "SKU-2329", "6901234523292", "RFID Keyfob Operator Badges (25pk)", "Consumables", 52.00, 0, 44, 110, 0),
        ("p-47", "SKU-4142", "6901234541425", "Bluetooth Mobile Receipt Printer 58mm", "Hardware", 228.00, 8, 25, 58, 0),
        ("p-48", "SRV-240", "6901234502400", "Express On-Site Register Diagnostics", "Services", 140.00, 999, 999, 999, 1),
    ]
}

#[rustfmt::skip]
fn seed_customers() -> Vec<SeedCustomerRow> {
    vec![
        ("c-104", "CUST-104", "Meridian Logistics", "+254 712 348 910", "ap@meridianlogistics.co.ke", "Corporate", "Corporate", 50000.0, 48920.0, 0.0, "P051224811A"),
        ("c-109", "CUST-109", "Northstar Retail Group", "+254 722 891 405", "billing@northstarretail.co.ke", "Corporate", "Corporate", 40000.0, 31450.0, 1240.0, "P051398120B"),
        ("c-118", "CUST-118", "Kestrel Freight Systems", "+254 733 510 229", "finance@kestrelfreight.co.ke", "Corporate", "Enterprise", 80000.0, 64200.0, 0.0, "P051772019C"),
        ("c-124", "CUST-124", "Savanna Hardware Ltd", "+254 701 664 318", "orders@savannahardware.co.ke", "Retail", "Standard", 10000.0, 12840.0, 485.0, "P051883420D"),
        ("c-000", "CUST-000", "Walk-in Customer", "—", "", "Retail", "Retail", 0.0, 19610.0, 0.0, ""),
    ]
}

#[rustfmt::skip]
fn seed_receipts() -> Vec<SeedReceiptRow> {
    vec![
        ("r-4081", "#POS-4081", "10:42", "Meridian Logistics", 4, "M-Pesa STK", 845.00, 845.00, "Paid"),
        ("r-4080", "#POS-4080", "10:18", "Walk-in Customer", 2, "Cash", 420.00, 450.00, "Paid"),
        ("r-4079", "#POS-4079", "09:51", "Northstar Retail Group", 6, "Cash", 650.00, 700.00, "Paid"),
        ("r-4078", "#POS-4078", "09:14", "Walk-in Customer", 1, "M-Pesa STK", 168.50, 168.50, "Refunded"),
        ("r-4077", "#POS-4077", "08:58", "Kestrel Freight Systems", 3, "M-Pesa STK", 512.00, 512.00, "Paid"),
        ("r-4075", "#POS-4075", "08:46", "Walk-in Customer", 2, "Cash", 285.00, 300.00, "Paid"),
        ("r-4074", "#POS-4074", "08:39", "Meridian Logistics", 5, "M-Pesa STK", 640.00, 640.00, "Paid"),
        ("r-4073", "#POS-4073", "08:31", "Apex Cold Storage", 2, "M-Pesa STK", 315.00, 315.00, "Paid"),
        ("r-4071", "#POS-4071", "08:25", "Walk-in Customer", 1, "Cash", 195.00, 200.00, "Paid"),
        ("r-4070", "#POS-4070", "08:19", "Northstar Retail Group", 3, "Airtel Money", 360.00, 360.00, "Paid"),
        ("r-4069", "#POS-4069", "08:14", "Walk-in Customer", 2, "Cash", 174.40, 200.00, "Paid"),
        ("r-4067", "#POS-4067", "08:09", "Kestrel Freight Systems", 1, "M-Pesa STK", 125.00, 125.00, "Paid"),
        ("r-4066", "#POS-4066", "08:05", "Walk-in Customer", 2, "Cash", 112.50, 120.00, "Paid"),
        ("r-4065", "#POS-4065", "08:02", "Meridian Logistics", 1, "M-Pesa STK", 90.00, 90.00, "Paid"),
    ]
}

fn seed_if_empty(conn: &Connection) -> Result<()> {
    let product_count: i64 = conn.query_row("SELECT COUNT(*) FROM products", [], |r| r.get(0))?;
    if product_count == 0 {
        for p in seed_products() {
            conn.execute(
                "INSERT INTO products (
                    id, sku, barcode, name, category, unit_price,
                    stock_count, hq_stock, wh_stock, is_service
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![p.0, p.1, p.2, p.3, p.4, p.5, p.6, p.7, p.8, p.9],
            )?;
        }
    }

    let customer_count: i64 = conn.query_row("SELECT COUNT(*) FROM customers", [], |r| r.get(0))?;
    if customer_count == 0 {
        for c in seed_customers() {
            conn.execute(
                "INSERT INTO customers (
                    id, account_id, name, phone, email, account_type,
                    price_tier, credit_limit, lifetime_spend, balance_due, tax_id
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                params![c.0, c.1, c.2, c.3, c.4, c.5, c.6, c.7, c.8, c.9, c.10],
            )?;
        }
    }

    #[rustfmt::skip]
    let lines_1 = serde_json::json!([
        { "productId": "p-01", "sku": "SKU-4012", "name": "Industrial Barcode Scanner X4", "unitPrice": 168.50, "orderedQty": 30, "deliveredQty": 30, "passedQty": 30, "damagedQty": 0 },
        { "productId": "p-05", "sku": "SKU-7804", "name": "Hydraulic Pallet Jack 2.5T", "unitPrice": 485.00, "orderedQty": 10, "deliveredQty": 10, "passedQty": 9, "damagedQty": 1 },
        { "productId": "p-03", "sku": "SKU-2218", "name": "Thermal Shipping Label Roll (1000ct)", "unitPrice": 28.40, "orderedQty": 70, "deliveredQty": 70, "passedQty": 70, "damagedQty": 0 }
    ])
    .to_string();

    conn.execute(
        "INSERT OR IGNORE INTO delivery_orders (
            id, po_number, grn_number, supplier_name, delivered_at, status,
            inspector_name, batch_ref, qc_notes,
            checklist_packaging, checklist_batch, checklist_quantities, checklist_no_damage,
            lines_json
        ) VALUES (
            'del-1', 'PO-2026-0842', 'GRN-2026-419', 'Apex Industrial Supply',
            '2026-11-27 10:15', 'Pending QC Sign-Off', 'Elena Rostova', 'LOT-2611-AX',
            '1x Hydraulic Pallet Jack (SKU-7804) arrived with bent handle; quarantined in Damage Bin B2.',
            1, 1, 1, 0, ?1
        )",
        params![lines_1],
    )?;

    #[rustfmt::skip]
    let lines_2 = serde_json::json!([
        { "productId": "p-02", "sku": "SKU-5590", "name": "RFID Smart Gate Sensor Module", "unitPrice": 315.00, "orderedQty": 12, "deliveredQty": 12, "passedQty": 12, "damagedQty": 0 },
        { "productId": "p-10", "sku": "SKU-4018", "name": "Wireless 2D Ring Scanner Pro", "unitPrice": 210.00, "orderedQty": 18, "deliveredQty": 18, "passedQty": 18, "damagedQty": 0 },
        { "productId": "p-17", "sku": "SKU-5595", "name": "UHF Passive RFID Tag Roll (500ct)", "unitPrice": 92.00, "orderedQty": 25, "deliveredQty": 25, "passedQty": 25, "damagedQty": 0 }
    ])
    .to_string();

    conn.execute(
        "INSERT OR IGNORE INTO delivery_orders (
            id, po_number, grn_number, supplier_name, delivered_at, status,
            inspector_name, batch_ref, qc_notes,
            checklist_packaging, checklist_batch, checklist_quantities, checklist_no_damage,
            lines_json
        ) VALUES (
            'del-2', 'PO-2026-0845', 'GRN-2026-422', 'Kestrel RF & Telemetry Ltd',
            '2026-11-27 11:05', 'Pending QC Sign-Off', 'Elena Rostova', 'LOT-2611-KR',
            'Morning air-freight consignment of RFID gates and ring scanners awaiting QC.',
            1, 1, 1, 1, ?1
        )",
        params![lines_2],
    )?;

    #[rustfmt::skip]
    let lines_3 = serde_json::json!([
        { "productId": "p-07", "sku": "SKU-6120", "name": "Zebra Desktop Label Printer", "unitPrice": 340.00, "orderedQty": 8, "deliveredQty": 8, "passedQty": 8, "damagedQty": 0 },
        { "productId": "p-25", "sku": "SKU-2225", "name": "80mm BPA-Free Receipt Paper (24-pk)", "unitPrice": 36.00, "orderedQty": 40, "deliveredQty": 40, "passedQty": 40, "damagedQty": 0 }
    ])
    .to_string();

    conn.execute(
        "INSERT OR IGNORE INTO delivery_orders (
            id, po_number, grn_number, supplier_name, delivered_at, status,
            inspector_name, batch_ref, qc_notes,
            checklist_packaging, checklist_batch, checklist_quantities, checklist_no_damage,
            lines_json
        ) VALUES (
            'del-3', 'PO-2026-0839', 'GRN-2026-412', 'Zebra Supplies East Africa',
            '2026-11-26 16:40', 'Posted to Branch', 'Elena Rostova', 'LOT-2611-ZB',
            'All 48 units inspected and posted to BR-04 branch floor stock.',
            1, 1, 1, 1, ?1
        )",
        params![lines_3],
    )?;

    let meta_count: i64 = conn.query_row("SELECT COUNT(*) FROM cart_meta", [], |r| r.get(0))?;
    if meta_count == 0 {
        conn.execute(
            "INSERT INTO cart_meta (id, order_number, next_seq, customer_name)
             VALUES (1, '#POS-4082', 4083, 'Meridian Logistics')",
            [],
        )?;
        conn.execute(
            "INSERT INTO cart_items (line_key, product_id, sku, name, variant_id, variant_label, base_unit_price, addons_json, unit_price, quantity)
             VALUES ('p-01::base::plain', 'p-01', 'SKU-4012', 'Industrial Barcode Scanner X4', NULL, NULL, 168.50, '[]', 168.50, 2)",
            [],
        )?;
        conn.execute(
            "INSERT INTO cart_items (line_key, product_id, sku, name, variant_id, variant_label, base_unit_price, addons_json, unit_price, quantity)
             VALUES ('p-03::base::plain', 'p-03', 'SKU-2218', 'Thermal Shipping Label Roll (1000ct)', NULL, NULL, 28.40, '[]', 28.40, 5)",
            [],
        )?;
        conn.execute(
            "INSERT INTO cart_items (line_key, product_id, sku, name, variant_id, variant_label, base_unit_price, addons_json, unit_price, quantity)
             VALUES ('p-09::base::plain', 'p-09', 'SRV-201', 'On-Site Scanner Calibration', NULL, NULL, 125.00, '[]', 125.00, 1)",
            [],
        )?;
    }

    let held_count: i64 = conn.query_row("SELECT COUNT(*) FROM held_orders", [], |r| r.get(0))?;
    if held_count == 0 {
        #[rustfmt::skip]
        let h1 = serde_json::json!([
            { "productId": "p-01", "sku": "SKU-4012", "name": "Barcode Scanner X4", "unitPrice": 168.50, "quantity": 3 },
            { "productId": "p-07", "sku": "SKU-6120", "name": "Zebra Label Printer", "unitPrice": 340.00, "quantity": 1 }
        ])
        .to_string();
        #[rustfmt::skip]
        let h2 = serde_json::json!([
            { "productId": "p-05", "sku": "SKU-7804", "name": "Hydraulic Pallet Jack 2.5T", "unitPrice": 485.00, "quantity": 1 },
            { "productId": "p-08", "sku": "SKU-8810", "name": "Packing Tape (36-pk)", "unitPrice": 54.00, "quantity": 2 }
        ])
        .to_string();
        #[rustfmt::skip]
        let h3 = serde_json::json!([
            { "productId": "p-02", "sku": "SKU-5590", "name": "RFID Gate Sensor Module", "unitPrice": 315.00, "quantity": 2 },
            { "productId": "p-09", "sku": "SRV-201", "name": "Scanner Calibration", "unitPrice": 125.00, "quantity": 1 }
        ])
        .to_string();

        conn.execute(
            "INSERT INTO held_orders (
                id, order_number, customer_name, parked_at, items_json, total_amount
             ) VALUES ('held-1', '#POS-4076', 'Northstar Retail Group', '18m ago', ?1, 845.50)",
            params![h1],
        )?;
        conn.execute(
            "INSERT INTO held_orders (
                id, order_number, customer_name, parked_at, items_json, total_amount
             ) VALUES ('held-2', '#POS-4072', 'Walk-in Customer', '42m ago', ?1, 593.00)",
            params![h2],
        )?;
        conn.execute(
            "INSERT INTO held_orders (
                id, order_number, customer_name, parked_at, items_json, total_amount
             ) VALUES ('held-3', '#POS-4068', 'Kestrel Freight Systems', '1h ago', ?1, 755.00)",
            params![h3],
        )?;
    }

    let receipt_count: i64 = conn.query_row("SELECT COUNT(*) FROM receipts", [], |r| r.get(0))?;
    if receipt_count == 0 {
        let today = Utc::now().format("%Y-%m-%d").to_string();
        for (idx, r) in seed_receipts().iter().enumerate() {
            let items = serde_json::json!([
                {
                    "productId": "p-01",
                    "sku": "SKU-4012",
                    "name": "Industrial Barcode Scanner X4",
                    "unitPrice": r.6,
                    "quantity": 1,
                    "lineTotal": r.6
                }
            ])
            .to_string();
            let change = (r.7 - r.6).max(0.0);
            let mpesa_phone: Option<&str> = if r.5 == "M-Pesa STK" {
                Some("+254 712 348 910")
            } else {
                None
            };
            let created_at = format!("{}T{}:{:02}Z", today, r.2, (idx % 50) + 10);
            conn.execute(
                "INSERT INTO receipts (
                    id, receipt_number, created_at, time_label, customer_name, item_count,
                    items_json, tender_method, subtotal, discount_amount, tax_amount,
                    total_amount, amount_tendered, change_due, mpesa_phone, status, cashier_name
                 ) VALUES (
                    ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0.0, 0.0, ?10, ?11, ?12, ?13, ?14,
                    'Elena Rostova'
                 )",
                params![
                    r.0,
                    r.1,
                    created_at,
                    r.2,
                    r.3,
                    r.4,
                    items,
                    r.5,
                    r.6,
                    r.6,
                    r.7,
                    change,
                    mpesa_phone,
                    r.8
                ],
            )?;
        }
    }

    let shift_count: i64 =
        conn.query_row("SELECT COUNT(*) FROM shift_session", [], |r| r.get(0))?;
    if shift_count == 0 {
        conn.execute(
            "INSERT INTO shift_session (
                id, shift_id, branch_name, register_name, cashier_name, cashier_email,
                opened_at, opening_float, status
             ) VALUES (
                1, 'SHIFT-0402', 'BR-04 Chicago', 'Register #02', 'Elena Rostova',
                'elena.rostova@vektor-ops.com', '08:00', 500.00, 'Locked'
             )",
            [],
        )?;
    }

    let settings_count: i64 =
        conn.query_row("SELECT COUNT(*) FROM terminal_settings", [], |r| r.get(0))?;
    if settings_count == 0 {
        conn.execute(
            "INSERT INTO terminal_settings (
                id, branch_location, register_number, price_list, tax_rate,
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
             ) VALUES (
                1, 'BR-04 Chicago', 'Register #02', 'Enterprise Tier', 8.25,
                1, '409281', 0, 1,
                'tcp', 'Epson TM-T88VII (80mm USB)', '127.0.0.1:9100', 9600,
                'hid', 'Honeywell Xenon 1950g (HID)', '', 9600,
                1, 1,
                1, '999999', 0,
                'SCACE POS', 'Retail & Industrial Supply', '420 West Fulton Market, Chicago',
                '+254 700 409 281', 'PIN: P051224811A', 'Thank you for your business',
                'Returns accepted within 14 days with original receipt.', '80mm',
                1, 1, 1, 1, 1, 0
             )",
            [],
        )?;
    }

    let preorder_count: i64 = conn.query_row("SELECT COUNT(*) FROM preorders", [], |r| r.get(0))?;
    if preorder_count == 0 {
        #[rustfmt::skip]
        let p1_items = serde_json::json!([
            {
                "id": "pi-1041-1",
                "productId": "p-02",
                "sku": "SKU-5590",
                "name": "RFID Smart Gate Sensor Module",
                "quantity": 2,
                "unitPrice": 315.0,
                "customDetails": "Pre-flashed Region B firmware + steel mount plates",
                "lineTotal": 630.0
            },
            {
                "id": "pi-1041-2",
                "productId": null,
                "sku": "CUST-ARCH",
                "name": "Custom Fabricated Dock Portal Frame",
                "quantity": 1,
                "unitPrice": 350.0,
                "customDetails": "240cm x 210cm wide bay clearance, matte charcoal finish",
                "lineTotal": 350.0
            }
        ])
        .to_string();
        #[rustfmt::skip]
        let p1_payments = serde_json::json!([
            {
                "id": "pay-1041-1",
                "amount": 400.0,
                "tenderMethod": "M-Pesa STK",
                "paidAt": "2026-11-28T09:15:00Z",
                "cashierName": "Elena Rostova",
                "note": "Initial 40% fabrication deposit"
            }
        ])
        .to_string();

        conn.execute(
            "INSERT INTO preorders (
                id, order_number, order_type, customer_id, customer_name, customer_phone,
                status, due_date, dimensions, specifications, notes,
                items_json, total_amount, deposit_paid, balance_due, payments_json,
                created_at, updated_at, created_by
             ) VALUES (
                'pre-1041', '#PRE-1041', 'Custom Order', 'c-104', 'Meridian Logistics', '+254 712 348 910',
                'In Production', '2026-12-08', '240cm x 210cm x 35cm',
                'Powder-coated matte steel dock arch with dual UHF antenna brackets',
                'Pre-calibrate gate beacons to Channel 4 before branch pickup.',
                ?1, 980.0, 400.0, 580.0, ?2,
                '2026-11-28T09:15:00Z', '2026-11-29T11:30:00Z', 'Elena Rostova'
             )",
            params![p1_items, p1_payments],
        )?;

        #[rustfmt::skip]
        let p2_items = serde_json::json!([
            {
                "id": "pi-1040-1",
                "productId": "p-43",
                "sku": "SKU-5680",
                "name": "Smart Shelf Weight Strip 1.2m",
                "quantity": 6,
                "unitPrice": 215.0,
                "customDetails": "1.2m cold-room rated cable harness",
                "lineTotal": 1290.0
            },
            {
                "id": "pi-1040-2",
                "productId": "p-35",
                "sku": "SRV-219",
                "name": "POS Terminal Firmware Provisioning",
                "quantity": 2,
                "unitPrice": 75.0,
                "customDetails": "Static IP + TLS terminal profile",
                "lineTotal": 150.0
            }
        ])
        .to_string();
        #[rustfmt::skip]
        let p2_payments = serde_json::json!([
            {
                "id": "pay-1040-1",
                "amount": 720.0,
                "tenderMethod": "M-Pesa STK",
                "paidAt": "2026-11-25T14:10:00Z",
                "cashierName": "Elena Rostova",
                "note": "50% preorder reservation"
            },
            {
                "id": "pay-1040-2",
                "amount": 720.0,
                "tenderMethod": "Cash",
                "paidAt": "2026-11-30T16:20:00Z",
                "cashierName": "Elena Rostova",
                "note": "Final balance settled prior to dispatch"
            }
        ])
        .to_string();

        conn.execute(
            "INSERT INTO preorders (
                id, order_number, order_type, customer_id, customer_name, customer_phone,
                status, due_date, dimensions, specifications, notes,
                items_json, total_amount, deposit_paid, balance_due, payments_json,
                created_at, updated_at, created_by
             ) VALUES (
                'pre-1040', '#PRE-1040', 'Preorder', 'c-118', 'Kestrel Freight Systems', '+254 733 510 229',
                'Ready for Pickup', '2026-12-03', '120cm x 18cm strips',
                'Smart Shelf Weight Strip batch with bundled firmware provisioning',
                'Hold at Receiving Bay A for Kestrel courier van.',
                ?1, 1440.0, 1440.0, 0.0, ?2,
                '2026-11-25T14:10:00Z', '2026-11-30T16:20:00Z', 'Elena Rostova'
             )",
            params![p2_items, p2_payments],
        )?;

        #[rustfmt::skip]
        let p3_items = serde_json::json!([
            {
                "id": "pi-1039-1",
                "productId": null,
                "sku": "CUST-LBL50",
                "name": "Custom Branded Cryo Label Pack (10 Rolls)",
                "quantity": 2,
                "unitPrice": 210.0,
                "customDetails": "2-color logo header, -40C freezer adhesive",
                "lineTotal": 420.0
            }
        ])
        .to_string();
        #[rustfmt::skip]
        let p3_payments = serde_json::json!([
            {
                "id": "pay-1039-1",
                "amount": 150.0,
                "tenderMethod": "Cash",
                "paidAt": "2026-11-29T10:05:00Z",
                "cashierName": "Elena Rostova",
                "note": "Artwork setup & die-cut deposit"
            }
        ])
        .to_string();

        conn.execute(
            "INSERT INTO preorders (
                id, order_number, order_type, customer_id, customer_name, customer_phone,
                status, due_date, dimensions, specifications, notes,
                items_json, total_amount, deposit_paid, balance_due, payments_json,
                created_at, updated_at, created_by
             ) VALUES (
                'pre-1039', '#PRE-1039', 'Custom Order', 'c-109', 'Northstar Retail Group', '+254 722 891 405',
                'Pending', '2026-12-12', '50mm x 25mm (76mm core)',
                'Custom die-cut cryo-grade thermal label rolls with pre-printed brand header',
                'Awaiting client artwork sign-off on label border.',
                ?1, 420.0, 150.0, 270.0, ?2,
                '2026-11-29T10:05:00Z', '2026-11-29T10:05:00Z', 'Elena Rostova'
             )",
            params![p3_items, p3_payments],
        )?;
    }

    Ok(())
}
