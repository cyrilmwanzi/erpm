# Daily Cashier Operations & Z-Reports

> Once your register is paired to https://api.scace.io and peripherals are tested, cashiers run shifts with minimal clicks—scanning products, accepting Cash or M-Pesa STK Push, holding carts, and reconciling cash drawers with Z-reports.

- Category: Point of Sale (POS)
- Track: pos
- HTML URL: https://docs.scace.io/docs/pos-operations
- Markdown URL: https://docs.scace.io/docs/pos-operations.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Opening a Shift & Switching Cashiers

- Tap the register lock screen and enter your 4–12 digit staff PIN (or scan your badge). Scace verifies the PIN against POST /api/v1/devices/checkin and loads your effective branch permissions.
- Record opening float / drawer status when starting a shift so end-of-day variance matches counted cash.
- Step away safely by clicking Lock Terminal in the header—the machine stays paired while your cashier session closes.

## 2. Selling Catalog Items, Cash & M-Pesa STK Push

- **Catalog, Variants & Modifiers**: Search or scan items to add them to the order rail, pick product variants or modifier add-ons, apply authorized line discounts, and verify live branch stock levels.
- **Cash Tender & Change Calculation**: Enter tendered banknotes or quick denominations, confirm calculated change, print the thermal receipt, and pop the cash drawer automatically.
- **M-Pesa STK Push Checkout**: Ensure M-Pesa STK Push is enabled in Settings -> Payment & Mobile Money (with your organization's Daraja Till/PayBill configured in Scace). Enter the customer's 07.../254... phone number—Scace triggers STK Push and settles the order automatically upon Daraja callback confirmation.

## 3. Held Orders, Stock Requests & End-of-Shift Z-Reports

| POS View / Tool | Everyday Use Case |
| --- | --- |
| Held Orders | Park an in-progress customer basket while they grab another item and resume it later without re-scanning. |
| Pre-Orders | Capture custom or make-to-order requests directly at the counter; Scace notifies production planners automatically. |
| Stock Requests | Raise branch replenishment requests to central warehouses right from the POS when shelf inventory runs low. |
| Print Z-Report | Generate and print the end-of-shift sales & payment channel breakdown (Cash vs. M-Pesa) and lock the register. |
