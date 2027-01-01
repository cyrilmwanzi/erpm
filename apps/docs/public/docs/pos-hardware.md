# Printers, Cash Drawer & Scanners

> Scace POS prints crisp 58mm or 80mm thermal receipts, pops RJ12 cash drawers automatically on cash tender, queues offline print jobs for retry, and accepts instant USB HID or camera barcode scans.

- Category: Point of Sale (POS)
- Track: pos
- HTML URL: https://docs.scace.io/docs/pos-hardware
- Markdown URL: https://docs.scace.io/docs/pos-hardware.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Connecting Thermal Receipt Printers

Open Settings -> Peripherals & Receipts inside the POS app to select your printer transport and verify output using Run Printer Diagnostics or Print Test Receipt.

| Edition / Connection | Supported Hardware | Setup Steps |
| --- | --- | --- |
| Desktop — USB / Serial ESC/POS | Epson TM-T88 / TM-T20, Star TSP143, Xprinter, Generic 80mm/58mm | Plug in printer via USB or RS-232, select detected COM/tty serial port, set Baud Rate (9600 or 115200), and Save Settings. |
| Desktop — Network (LAN) | Ethernet ESC/POS thermal printers (default TCP port 9100) | Assign a static local IP to the printer on the store LAN, choose Network printer mode, and run Diagnostics. |
| Web POS — Web Serial API | Chrome / Edge desktop browsers over USB-Serial or FTDI/CP210x | Click Connect Web Serial Printer in Settings -> Peripherals & Receipts and grant browser port access once; use Reconnect on reload. |

## 2. Cash Drawer Kick & Receipt Customization

- **Auto-Open Cash Drawer (RJ12)**: Connect the cash drawer RJ12 cable into the DK port on the back of your ESC/POS receipt printer. Enable Auto-Open Cash Drawer in Settings so completed cash sales automatically pulse pin 2/5 to pop the till.
- **Receipt Template Editor**: Customize store name, branch address, tax PIN/VAT header, M-Pesa PayBill/Till instructions, paper width (58mm or 80mm), and footer messages via Customize Receipt in Settings.
- **Print Queue & Retry Recovery**: If a printer runs out of paper or loses USB power mid-checkout, Scace POS records the failed PrintJob in the local Print Queue so cashiers can load paper and click Retry without losing the receipt.

## 3. Barcode Scanners (USB HID & Camera)

- Standard USB/Bluetooth handheld scanners (Honeywell Xenon, Zebra DS2208, Sunmi) in HID Keyboard Wedge mode work zero-config whenever the register is unlocked—configure the scanner suffix as Enter/CR so scanned SKUs or barcodes add directly to the cart.
- On tablets or laptops without a physical scanner, click the camera scan icon in the POS search bar to decode EAN-13, UPC, and Code-128 barcodes.
- Verify scanner input at any time inside Settings using Trigger Test Scan.
