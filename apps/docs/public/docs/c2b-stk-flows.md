# STK Push & C2B Flows

> Scace supports both synchronous customer-initiated M-Pesa STK Push (Lipa Na M-Pesa Online) and asynchronous C2B PayBill/Till webhooks.

- Category: Payment
- Track: api
- HTML URL: https://docs.scace.io/docs/c2b-stk-flows
- Markdown URL: https://docs.scace.io/docs/c2b-stk-flows.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Initiating STK Push

Kenyan MSISDNs (07..., +254..., 254...) are normalized automatically to 2547XXXXXXXX / 2541XXXXXXXX and amounts are validated in whole KES shillings.

**TYPESCRIPT SDK**

```typescript
const stk = await sdk.invoices.initiateInvoiceMpesaStkPush("inv_01J9XYZ", {
  phoneNumber: "0712345678",
});

// Reconcile manually if callback is delayed:
const status = await sdk.mpesa.queryStatus(stk.transaction.id);
```

## 2. C2B Validation & Confirmation

Register C2B URLs with Daraja via POST /api/v1/payments/mpesa/c2b/register-urls. When BillRefNumber matches an open sales invoice or order number, Scace settles the balance and issues a receipt; unmatched payments are safely captured in an unmatched queue for manual reconciliation.
