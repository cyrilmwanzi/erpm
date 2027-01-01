# Inter-Location Transfers & Packing Lists

> Move inventory across branches and warehouses with dedicated transfer requests, unified manager approval routing, atomic source stock reservation, partial multi-shipment fulfillment, variance tracking, and printable PDF or CSV packing lists.

- Category: Use Cases
- Track: overview
- HTML URL: https://docs.scace.io/docs/inventory-transfers
- Markdown URL: https://docs.scace.io/docs/inventory-transfers.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Transfer Requests & Manager Approval Inbox

Locations needing stock submit a StockTransferRequest specifying source/destination locations, priority, neededByAt, and requested line quantities. Submitted requests automatically appear in the unified Manager Approval Inbox (GET /api/v1/manager-approvals?entityType=TRANSFER_REQUEST) and can be approved or rejected individually or via batch-decide.

Approval requires the dedicated inventory:approveTransfer permission (owner, admin, and manager roles). Upon approval, Scace validates non-expired source availability, reserves StockBalance.reservedQty atomically, and converts the request into a linked DRAFT StockTransfer ready for warehouse picking.

| Stage | Endpoint / Tool | State & Stock Impact |
| --- | --- | --- |
| Create / Edit | POST /api/v1/inventory/transfer-requests | Creates DRAFT (or SUBMITTED with submitImmediately=true); no stock locked yet. |
| Submit | POST .../transfer-requests/:id/submit | Moves DRAFT -> SUBMITTED and exposes item in /api/v1/manager-approvals. |
| Approve & Convert | POST .../transfer-requests/:id/approve | Requires inventory:approveTransfer; increments StockBalance.reservedQty and creates linked StockTransfer. |
| Batch Decide | POST /api/v1/manager-approvals/batch-decide | Supports entityType=TRANSFER_REQUEST alongside shifts, attendance, and work items. |

**TYPESCRIPT SDK**

```typescript
// 1. Create and submit an inter-location replenishment request
const request = await sdk.inventory.createTransferRequest({
  fromLocationId: "loc_central_wh",
  toLocationId: "loc_downtown_store",
  priority: "HIGH",
  submitImmediately: true,
  reason: "Weekend stock replenishment",
  lines: [
    { itemId: "item_espresso_1kg", requestedQty: 20 },
    { itemId: "item_oat_milk", requestedQty: 15 },
  ],
});

// 2. Manager approves (with optional approvedQty adjustments) & locks source stock
const approved = await sdk.inventory.approveTransferRequest(request.id, {
  decisionNote: "Approved full espresso, partial oat milk",
  lineApprovals: [{ itemId: "item_oat_milk", approvedQty: 12 }],
});
console.log(approved.transfer.transferNumber, approved.transfer.isStockReserved);
```

## 2. Reservations, Partial Dispatch & Variance Tracking

Reserved quantities cannot be consumed by competing orders or transfers. Warehouse teams can dispatch full or partial quantities across multiple shipments using automated FEFO/FIFO picking or explicit lotAllocations, and optionally close remaining unshipped reservations via closeRemainingReservation=true.

Receiving teams record receivedGoodQty alongside damagedQty, varianceReason (SHORT_SHIPPED, DAMAGED_IN_TRANSIT, EXPIRED_ON_ARRIVAL, MISPICKED, OTHER), and varianceNotes. Closing short or damaged deliveries with closeWithVariance=true settles remaining in-transit balances into RECEIVED_WITH_VARIANCE for audit review.

**TYPESCRIPT SDK**

```typescript
// Partial dispatch with carrier & package metadata
await sdk.inventory.dispatchTransfer(approved.transfer.id, {
  carrierName: "Scace Cold Fleet",
  vehicleNumber: "KDM-402B",
  sealNumber: "SEAL-88412",
  packageCount: 3,
  totalWeightKg: 38.5,
  lines: [{ itemId: "item_espresso_1kg", dispatchQty: 15 }],
});

// Receive good stock and log transit variance
await sdk.inventory.receiveTransfer(approved.transfer.id, {
  closeWithVariance: true,
  lines: [
    {
      itemId: "item_espresso_1kg",
      receivedGoodQty: 14,
      damagedQty: 1,
      varianceReason: "DAMAGED_IN_TRANSIT",
      varianceNotes: "1 bag torn during unloading",
    },
  ],
});
```

## 3. Packing Lists (PDF & CSV) & MCP Tools

Every StockTransfer exposes a structured JSON packing list manifest at GET /api/v1/inventory/transfers/:transferId/packing-list containing ship-from/to addresses, carrier/seal metadata, line quantities, picked lots (or pre-dispatch FEFO/FIFO pick suggestions), and variance notes.

Download printable A4 PDF packing slips or formula-safe UTF-8 CSV exports from GET /api/v1/inventory/transfers/:transferId/packing-list/download?format=pdf|csv, or invoke INVENTORY_TRANSFERS MCP tools (inventory_list_transfer_requests, inventory_create_transfer_request, inventory_submit_transfer_request, inventory_review_transfer_request, inventory_get_packing_list, inventory_dispatch_transfer, inventory_receive_transfer).

**TYPESCRIPT SDK**

```typescript
// Fetch structured manifest + suggested/picked lots
const manifest = await sdk.inventory.getTransferPackingList(approved.transfer.id);

// Download printable PDF or CSV packing list
const pdfFile = await sdk.inventory.downloadTransferPackingList(
  approved.transfer.id,
  { format: "pdf" },
);
const csvFile = await sdk.inventory.downloadTransferPackingList(
  approved.transfer.id,
  { format: "csv" },
);
console.log(manifest.transferNumber, pdfFile.filename, csvFile.data.byteLength);
```
