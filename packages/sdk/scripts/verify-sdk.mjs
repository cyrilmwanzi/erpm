#!/usr/bin/env node
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(__dirname, "..");
const require = createRequire(import.meta.url);

// 1. Verify dual ESM and CommonJS entrypoints load cleanly
const esm = await import(resolve(pkgRoot, "dist/esm/index.js"));
const cjs = require(resolve(pkgRoot, "dist/cjs/index.js"));

assert.equal(typeof esm.createScaceClient, "function");
assert.equal(typeof cjs.createScaceClient, "function");
assert.equal(typeof esm.isScaceApiError, "function");
assert.equal(typeof cjs.isScaceApiError, "function");
assert.ok(
  Array.isArray(esm.GENERATED_ENDPOINTS) && esm.GENERATED_ENDPOINTS.length >= 300,
  `Expected >= 300 generated endpoints, got ${esm.GENERATED_ENDPOINTS?.length}`,
);

// 2. Verify auth & domain namespaces on both ESM and CJS clients
const requests = [];
const mockFetch = async (url, init) => {
  const headers = new Headers(init?.headers);
  requests.push({
    url: String(url),
    method: init?.method ?? "GET",
    headers: Object.fromEntries(headers.entries()),
    body: init?.body,
    credentials: init?.credentials,
  });

  const parsedUrl = new URL(String(url));

  if (parsedUrl.pathname === "/api/v1/oauth/token") {
    return new Response(
      JSON.stringify({
        token_type: "Bearer",
        access_token: "jwt.mock.token",
        expires_in: 900,
        scope: "order:read",
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }

  if (parsedUrl.pathname === "/api/v1/orders/missing") {
    return new Response(
      JSON.stringify({
        statusCode: 404,
        error: "Not Found",
        code: "NOT_FOUND",
        message: "Order missing was not found.",
        requestId: headers.get("x-request-id"),
        sentryEventId: "sentry_evt_123",
        timestamp: "2026-11-25T10:00:00.000Z",
        path: parsedUrl.pathname,
      }),
      {
        status: 404,
        headers: {
          "content-type": "application/json",
          "x-request-id": headers.get("x-request-id") ?? "",
        },
      },
    );
  }

  if (
    parsedUrl.pathname.endsWith("/pdf") ||
    (parsedUrl.pathname.endsWith("/packing-list/download") &&
      parsedUrl.searchParams.get("format") !== "csv")
  ) {
    return new Response(new Uint8Array([37, 80, 68, 70]), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": 'attachment; filename="doc.pdf"',
      },
    });
  }

  if (
    parsedUrl.pathname.endsWith("/packing-list/download") &&
    parsedUrl.searchParams.get("format") === "csv"
  ) {
    return new Response("Transfer Number,SKU\nTRF-1,SKU-1\n", {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="packing-list.csv"',
      },
    });
  }

  if (parsedUrl.pathname.endsWith("/html")) {
    return new Response("<html><body>Receipt</body></html>", {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }

  return new Response(JSON.stringify({ ok: true, path: parsedUrl.pathname }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};

const sdk = esm.createScaceClient({
  baseUrl: "https://api.scace.test",
  auth: { type: "pat", token: "scace_pat_test_123" },
  organizationId: "org_abc",
  fetch: mockFetch,
});

// Verify namespace structure
for (const key of [
  "auth",
  "devices",
  "organizations",
  "invitations",
  "items",
  "variants",
  "locations",
  "inventory",
  "pricing",
  "customers",
  "customerAuth",
  "customerPortal",
  "crm",
  "orders",
  "orderPlanning",
  "invoices",
  "payments",
  "receipts",
  "suppliers",
  "purchaseOrders",
  "deliveries",
  "vendorBills",
  "engineering",
  "production",
  "staff",
  "departments",
  "teams",
  "schedules",
  "holidays",
  "timeOff",
  "calendar",
  "fulfillments",
  "deliveryFleet",
  "deliveryRuns",
  "deliveryCarriers",
  "tracking",
  "carrierWebhooks",
  "staffJobs",
  "workShifts",
  "workItems",
  "performance",
  "mcp",
  "mcpProtocol",
  "storage",
  "observability",
  "health",
  "system",
  "billing",
  "systemBilling",
  "systemCrm",
]) {
  assert.ok(key in sdk, `Missing namespace sdk.${key}`);
}
for (const m of [
  "getConnection",
  "upsertConnection",
  "provisionWorkspace",
  "resetToManagedConnection",
  "testConnection",
  "deleteConnection",
]) {
  assert.equal(typeof sdk.crm[m], "function", `Missing sdk.crm.${m}`);
}
for (const m of [
  "getPlatformConfig",
  "upsertPlatformConfig",
  "testPlatformConnection",
  "listOrganizationProvisioningStates",
  "provisionOrganizationWorkspace",
  "provisionMissingWorkspaces",
]) {
  assert.equal(typeof sdk.systemCrm[m], "function", `Missing sdk.systemCrm.${m}`);
}
for (const m of [
  "getPolicy",
  "upsertPolicy",
  "listClientRules",
  "upsertClientRule",
  "deleteClientRule",
  "listTools",
  "listActions",
  "getAction",
  "callTool",
  "reviewDraftAction",
  "publishDraftAction",
  "undoAction",
]) {
  assert.equal(typeof sdk.mcp[m], "function", `Missing sdk.mcp.${m}`);
}
for (const m of ["getServerSummary", "handleJsonRpc"]) {
  assert.equal(typeof sdk.mcpProtocol[m], "function", `Missing sdk.mcpProtocol.${m}`);
}
for (const m of ["createVehicle", "listVehicles", "listRiders"]) {
  assert.equal(typeof sdk.deliveryFleet[m], "function", `Missing sdk.deliveryFleet.${m}`);
}
for (const m of ["createRun", "addStops", "dispatchRun", "recordStopCodCollection", "reconcileRunCod"]) {
  assert.equal(typeof sdk.deliveryRuns[m], "function", `Missing sdk.deliveryRuns.${m}`);
}
for (const m of ["createCarrier", "createShipment", "updateManualTracking", "rotateWebhookSecret"]) {
  assert.equal(typeof sdk.deliveryCarriers[m], "function", `Missing sdk.deliveryCarriers.${m}`);
}
for (const m of ["issueDeliveryOtp", "recordProofOfDelivery", "recordFailedAttempt", "rescheduleDelivery", "markReturned", "getDeliveryTimeline"]) {
  assert.equal(typeof sdk.fulfillments[m], "function", `Missing sdk.fulfillments.${m}`);
}
assert.equal(typeof sdk.tracking.getPublicTracking, "function", "Missing sdk.tracking.getPublicTracking");
for (const m of [
  "createTemplate",
  "listTemplates",
  "createShift",
  "generateRoster",
  "publishShifts",
  "claimOpenShift",
  "createSwapRequest",
  "respondToSwapRequest",
  "reviewSwapRequest",
  "clockIn",
  "toggleBreak",
  "clockOut",
  "adjustAttendance",
  "checkShiftConflicts",
  "reassignShift",
  "getAttendanceExceptions",
  "getShiftAttendancePolicy",
  "upsertShiftAttendancePolicy",
  "getMyShiftWorkspace",
  "reviewAttendanceLog",
  "listShiftHandovers",
  "acknowledgeShiftHandover",
  "createTimesheetPeriod",
  "listTimesheetPeriods",
  "getTimesheetPeriod",
  "submitTimesheetPeriod",
  "approveTimesheetPeriod",
  "lockTimesheetPeriod",
  "unlockTimesheetPeriod",
]) {
  assert.equal(typeof sdk.workShifts[m], "function", `Missing sdk.workShifts.${m}`);
}
for (const m of [
  "listApprovals",
  "getApprovalsSummary",
  "batchDecide",
]) {
  assert.equal(
    typeof sdk.managerApprovals[m],
    "function",
    `Missing sdk.managerApprovals.${m}`,
  );
}
for (const m of [
  "listTransferRequests",
  "createTransferRequest",
  "getTransferRequest",
  "updateTransferRequest",
  "submitTransferRequest",
  "approveTransferRequest",
  "rejectTransferRequest",
  "cancelTransferRequest",
  "listTransfers",
  "createTransfer",
  "getTransfer",
  "getTransferPackingList",
  "downloadTransferPackingList",
  "dispatchTransfer",
  "receiveTransfer",
  "cancelTransfer",
]) {
  assert.equal(
    typeof sdk.inventory[m],
    "function",
    `Missing sdk.inventory.${m}`,
  );
}
for (const m of [
  "createWorkItem",
  "listWorkItems",
  "getMyWorkQueue",
  "syncFromProductionOperation",
  "syncFromStaffJob",
  "assignWorkItem",
  "updateWorkItemStatus",
  "submitForReview",
  "reviewWorkItem",
  "addDependency",
  "startTimer",
  "stopTimer",
  "logTime",
  "addComment",
]) {
  assert.equal(typeof sdk.workItems[m], "function", `Missing sdk.workItems.${m}`);
}
for (const m of [
  "getScoringConfig",
  "upsertScoringConfig",
  "computeStaffKpiMetrics",
  "getTeamLeaderboard",
  "createGoal",
  "updateGoalProgress",
  "createReviewCycle",
  "launchReviewCycle",
  "closeReviewCycle",
  "submitSelfAssessment",
  "submitManagerEvaluation",
  "calibrateReview",
  "acknowledgeReview",
]) {
  assert.equal(typeof sdk.performance[m], "function", `Missing sdk.performance.${m}`);
}
assert.equal(
  typeof sdk.production.getScheduleOverview,
  "function",
  "Missing sdk.production.getScheduleOverview",
);
for (const m of [
  "listCapacityPolicies",
  "upsertCapacityPolicy",
  "evaluateAvailability",
  "getAvailableSlots",
  "createPlannedOrder",
  "planExistingOrder",
  "rescheduleOrderSlot",
  "cancelOrderPlanning",
  "getOrderTrackingTimeline",
  "getWorkloadOverview",
  "assignBalancedLoad",
]) {
  assert.equal(typeof sdk.orderPlanning[m], "function", `Missing sdk.orderPlanning.${m}`);
}
for (const m of [
  "checkAvailability",
  "listAvailableSlots",
  "submitCustomOrPreorder",
  "getOrderTracking",
]) {
  assert.equal(typeof sdk.customerPortal[m], "function", `Missing sdk.customerPortal.${m}`);
}
for (const orgKey of [
  "getCurrentOrganization",
  "getPermissions",
  "updateSettings",
  "listMembers",
  "updateMemberRole",
  "removeMember",
  "listInvitations",
  "createInvitation",
  "cancelInvitation",
  "getAuditLogs",
]) {
  assert.equal(
    typeof sdk.organizations[orgKey],
    "function",
    `Missing sdk.organizations.${orgKey}`,
  );
}
for (const billingKey of [
  "getSubscription",
  "getBillingOptions",
  "listInvoices",
  "listPayments",
  "createCheckout",
  "initiateMpesaPayment",
  "queryMpesaStatus",
  "simulateMpesaCallback",
]) {
  assert.equal(typeof sdk.billing[billingKey], "function", `Missing sdk.billing.${billingKey}`);
}
for (const sysBillingKey of [
  "getPlatformConfig",
  "updatePlatformConfig",
  "upsertPlatformMpesaConfig",
  "rotatePlatformMpesaToken",
  "testPlatformMpesaConnection",
  "listPlans",
  "createPlan",
  "updatePlan",
  "listOrganizations",
  "getOrganizationBilling",
  "updateOrganizationSubscription",
  "upsertOrganizationOverride",
  "clearOrganizationOverride",
  "extendOrganizationTrial",
  "suspendOrganization",
  "reactivateOrganization",
  "createAdminInvoice",
  "markInvoicePaid",
  "waiveInvoice",
  "voidInvoice",
  "listAuditLogs",
  "listSystemAdmins",
  "setUserPlatformRole",
]) {
  assert.equal(
    typeof sdk.systemBilling[sysBillingKey],
    "function",
    `Missing sdk.systemBilling.${sysBillingKey}`,
  );
}
for (const variantKey of [
  "createOption",
  "listOptions",
  "createTemplate",
  "promoteToTemplate",
  "configureTemplateOptions",
  "previewMatrix",
  "generateMatrix",
  "createVariant",
  "bulkUpdateVariants",
  "resolveByAttributes",
  "getVariant",
  "updateVariant",
]) {
  assert.equal(typeof sdk.variants[variantKey], "function", `Missing sdk.variants.${variantKey}`);
}
for (const authKey of [
  "signUpWithEmail",
  "signInWithEmail",
  "signOut",
  "getSession",
  "createOrganization",
  "checkOrganizationSlug",
  "setActiveOrganization",
  "me",
  "pats",
  "oauthClients",
  "devices",
  "oauth",
  "sso",
  "useToken",
  "useOrganization",
]) {
  assert.ok(authKey in sdk.auth, `Missing sdk.auth.${authKey}`);
}
for (const devKey of [
  "initialize",
  "getCurrentContext",
  "checkIn",
  "checkOut",
  "setStaffCredential",
  "revokeStaffCredential",
  "createDevice",
  "listDevices",
  "getDevice",
  "updateDevice",
  "issueSetupToken",
  "forceCheckOut",
  "listActivity",
  "revokeDevicePost",
  "revokeDeviceDelete",
]) {
  assert.equal(typeof sdk.devices[devKey], "function", `Missing sdk.devices.${devKey}`);
}

// Test PAT + org header + query serialization + path encoding
await sdk.items.listItems({ limit: 10, search: "espresso" });
const itemReq = requests.at(-1);
assert.equal(itemReq.headers.authorization, "Bearer scace_pat_test_123");
assert.equal(itemReq.headers["x-organization-id"], "org_abc");
assert.ok(itemReq.headers["x-request-id"]);
assert.equal(
  itemReq.url,
  "https://api.scace.test/api/v1/items?limit=10&search=espresso",
);

await sdk.deliveryRuns.createRun({ locationId: "loc_1", driverStaffId: "staff_1" });
assert.equal(requests.at(-1).url, "https://api.scace.test/api/v1/delivery-runs");
assert.equal(requests.at(-1).method, "POST");

await sdk.deliveryCarriers.createShipment({ fulfillmentId: "ful_1", mode: "MANUAL" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/delivery-carriers/shipments",
);

await sdk.fulfillments.recordProofOfDelivery("ful_1", { method: "OTP", otpCode: "123456" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/fulfillments/ful_1/delivery/pod",
);

await sdk.tracking.getPublicTracking("TRK-ABC123", { phoneLast4: "9876" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/tracking/TRK-ABC123?phoneLast4=9876",
);

await sdk.workShifts.generateRoster({
  from: "2026-12-01",
  to: "2026-12-07",
  shiftTemplateId: "tpl_1",
  staffIds: ["staff_1"],
});
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/work-shifts/generate-roster",
);
assert.equal(requests.at(-1).method, "POST");

await sdk.workItems.syncFromProductionOperation("op_1", { assignedStaffId: "staff_1" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/work-items/sync-from-operation/op_1",
);
assert.equal(requests.at(-1).method, "POST");

await sdk.performance.computeStaffKpiMetrics("staff_1", {
  from: "2026-11-01",
  to: "2026-11-30",
});
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/performance/metrics/staff/staff_1?from=2026-11-01&to=2026-11-30",
);

await sdk.production.getScheduleOverview({ workCenterId: "wc_1" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/production/schedule?workCenterId=wc_1",
);

await sdk.workShifts.checkShiftConflicts({
  staffId: "staff_1",
  startAt: "2026-12-10T08:00:00.000Z",
  endAt: "2026-12-10T16:00:00.000Z",
});
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/work-shifts/check-conflicts",
);
assert.equal(requests.at(-1).method, "POST");

await sdk.workShifts.reassignShift("shift_1", { newStaffId: "staff_2" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/work-shifts/shift_1/reassign",
);
assert.equal(requests.at(-1).method, "POST");

await sdk.workShifts.getAttendanceExceptions({
  from: "2026-12-01",
  to: "2026-12-07",
});
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/work-shifts/attendance/exceptions?from=2026-12-01&to=2026-12-07",
);

await sdk.workShifts.getMyShiftWorkspace({ staffId: "staff_1" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/work-shifts/my-workspace?staffId=staff_1",
);

await sdk.workItems.submitForReview("wi_1", { completionNotes: "Ready for QC" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/work-items/wi_1/submit-review",
);
assert.equal(requests.at(-1).method, "POST");

await sdk.workItems.reviewWorkItem("wi_1", { decision: "APPROVE" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/work-items/wi_1/review",
);
assert.equal(requests.at(-1).method, "POST");

await sdk.managerApprovals.batchDecide({
  decisions: [
    {
      entityType: "ATTENDANCE_APPROVAL",
      entityId: "att_1",
      decision: "APPROVE",
    },
  ],
});
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/manager-approvals/batch-decide",
);
assert.equal(requests.at(-1).method, "POST");

await sdk.mcp.callTool("shift_generate_roster", {
  mode: "DRAFT",
  arguments: {
    from: "2026-12-08",
    to: "2026-12-14",
    shiftTemplateId: "tpl_1",
  },
});
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/mcp/tools/shift_generate_roster/call",
);
assert.equal(requests.at(-1).method, "POST");

await sdk.mcp.publishDraftAction("mcp_act_1", { note: "Approved by shift lead" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/mcp/actions/mcp_act_1/publish",
);

await sdk.mcp.undoAction("mcp_act_1", { reason: "Revert trial roster" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/mcp/actions/mcp_act_1/undo",
);

await sdk.mcpProtocol.handleJsonRpc({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/list",
});
assert.equal(requests.at(-1).url, "https://api.scace.test/mcp");
assert.equal(requests.at(-1).method, "POST");

// Test ScaceApiError + sdk.safe() result wrapper
await assert.rejects(
  () => sdk.orders.getOrder("missing"),
  (err) => {
    assert.ok(esm.isScaceApiError(err));
    assert.equal(err.statusCode, 404);
    assert.equal(err.code, "NOT_FOUND");
    assert.equal(err.sentryEventId, "sentry_evt_123");
    assert.ok(err.requestId);
    assert.equal(err.isNotFound(), true);
    return true;
  },
);

const safeRes = await sdk.safe(sdk.orders.getOrder("missing"));
assert.equal(safeRes.ok, false);
if (!safeRes.ok) {
  assert.equal(safeRes.error.code, "NOT_FOUND");
  assert.equal(safeRes.error.sentryEventId, "sentry_evt_123");
}

// Test binary & HTML response parsing
const pdf = await sdk.invoices.getInvoicePdf("inv_1");
assert.equal(pdf.contentType, "application/pdf");
assert.equal(pdf.data.byteLength, 4);
const html = await sdk.receipts.getReceiptHtml("rec_1");
assert.equal(html, "<html><body>Receipt</body></html>");

// Test inter-location transfer requests, transfers & packing list downloads
await sdk.inventory.createTransferRequest({
  fromLocationId: "loc_1",
  toLocationId: "loc_2",
  submitImmediately: true,
  lines: [{ itemId: "item_1", requestedQty: 10 }],
});
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/inventory/transfer-requests",
);
assert.equal(requests.at(-1).method, "POST");

await sdk.inventory.approveTransferRequest("trq_1", {
  decisionNote: "Approved",
  lineApprovals: [{ itemId: "item_1", approvedQty: 8 }],
});
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/inventory/transfer-requests/trq_1/approve",
);

await sdk.inventory.dispatchTransfer("trf_1");
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/inventory/transfers/trf_1/dispatch",
);

await sdk.inventory.receiveTransfer("trf_1", {
  closeWithVariance: true,
  lines: [{ itemId: "item_1", receivedGoodQty: 7, damagedQty: 1, varianceReason: "DAMAGED_IN_TRANSIT" }],
});
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/inventory/transfers/trf_1/receive",
);

const packPdf = await sdk.inventory.downloadTransferPackingList("trf_1", { format: "pdf" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/inventory/transfers/trf_1/packing-list/download?format=pdf",
);
assert.equal(packPdf.contentType, "application/pdf");

const packCsv = await sdk.inventory.downloadTransferPackingList("trf_1", { format: "csv" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/inventory/transfers/trf_1/packing-list/download?format=csv",
);
assert.ok(packCsv.contentType.includes("text/csv"));

// Test multipart upload
await sdk.storage.uploadDirect({
  file: new Uint8Array([1, 2, 3]),
  filename: "test.bin",
  mimeType: "application/octet-stream",
  entityType: "ORGANIZATION",
  tags: ["coa"],
});
const uploadReq = requests.at(-1);
assert.ok(uploadReq.body instanceof FormData);

// Test OAuth2 client credentials auto-token + caching
sdk.setAuth({
  type: "oauth2ClientCredentials",
  clientId: "cli_1",
  clientSecret: "sec_1",
  scope: "order:read",
});
await sdk.orders.listOrders();
await sdk.orders.listOrders();
const tokenCalls = requests.filter((r) =>
  r.url.endsWith("/api/v1/oauth/token"),
);
assert.equal(tokenCalls.length, 1, "Expected OAuth2 M2M token to be cached");
assert.equal(requests.at(-1).headers.authorization, "Bearer jwt.mock.token");

// Test initialized device credential + operator check-in token headers
sdk.setDeviceCredential("scace_dev_pos01_secret", "scace_dchk_op01_token");
await sdk.devices.getCurrentContext();
assert.equal(requests.at(-1).url, "https://api.scace.test/api/v1/devices/current");
assert.equal(requests.at(-1).headers.authorization, "Bearer scace_dev_pos01_secret");
assert.equal(requests.at(-1).headers["x-device-checkin-token"], "scace_dchk_op01_token");
sdk.setDeviceCheckInToken(undefined);
await sdk.devices.checkIn({ pin: "4821" });
assert.equal(requests.at(-1).url, "https://api.scace.test/api/v1/devices/check-in");
assert.equal(requests.at(-1).headers["x-device-checkin-token"], undefined);

await sdk.auth.checkOrganizationSlug({ slug: "vektor-ke" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/auth/organization/check-slug",
);
assert.equal(requests.at(-1).method, "POST");
assert.equal(requests.at(-1).body, JSON.stringify({ slug: "vektor-ke" }));

await sdk.auth.checkOrganizationSlug({ slug: "vektor-ke" });
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/auth/organization/check-slug",
);
assert.equal(requests.at(-1).method, "POST");
assert.equal(requests.at(-1).body, JSON.stringify({ slug: "vektor-ke" }));

// Test setLocationId (X-Location-Id), POS hold/refund endpoints, and PKCE helpers
sdk.setLocationId("loc_westlands");
await sdk.orders.holdPosOrder({
  locationId: "loc_westlands",
  lines: [{ itemId: "item_1", quantity: 1 }],
});
assert.equal(requests.at(-1).url, "https://api.scace.test/api/v1/orders/pos/hold");
assert.equal(requests.at(-1).headers["x-location-id"], "loc_westlands");

await sdk.orders.updateHeldPosOrder("ord_hold_1", {
  lines: [{ itemId: "item_1", quantity: 2 }],
});
assert.equal(
  requests.at(-1).url,
  "https://api.scace.test/api/v1/orders/pos/hold/ord_hold_1",
);
assert.equal(requests.at(-1).method, "PATCH");

await sdk.receipts.refundReceipt("rcp_1", { reason: "Customer return" });
assert.equal(requests.at(-1).url, "https://api.scace.test/api/v1/receipts/rcp_1/refund");
assert.equal(requests.at(-1).method, "POST");

const pkce = await esm.createPkceChallenge();
assert.ok(pkce.codeVerifier.length >= 43);
assert.ok(pkce.codeChallenge.length >= 43);
assert.equal(pkce.codeChallengeMethod, "S256");
const authorizeUrl = new URL(
  esm.buildOAuthAuthorizeUrl({
    authPortalUrl: "https://auth.scace.test",
    clientId: "scace_pos_web",
    redirectUri: "https://pos.scace.test/auth/callback",
    codeChallenge: pkce.codeChallenge,
    state: pkce.state,
  }),
);
assert.equal(authorizeUrl.pathname, "/oauth/consent");
assert.equal(authorizeUrl.searchParams.get("client_id"), "scace_pos_web");
assert.equal(authorizeUrl.searchParams.get("code_challenge"), pkce.codeChallenge);

// Test oauth2Bearer automatic 401 refresh rotation
let refreshedCallbackPayload = null;
let oauthAttempt = 0;
const oauthMockFetch = async (url, init) => {
  const parsedUrl = new URL(String(url));
  const headers = new Headers(init?.headers);
  if (parsedUrl.pathname === "/api/v1/oauth/token") {
    return new Response(
      JSON.stringify({
        token_type: "Bearer",
        access_token: "oauth_at_rotated_2",
        refresh_token: "oauth_rt_rotated_2",
        expires_in: 900,
        scope: "order:read",
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }
  oauthAttempt += 1;
  if (oauthAttempt === 1) {
    assert.equal(headers.get("authorization"), "Bearer oauth_at_expired_1");
    return new Response(JSON.stringify({ message: "Token expired" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }
  assert.equal(headers.get("authorization"), "Bearer oauth_at_rotated_2");
  return new Response(JSON.stringify({ items: [] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};
const oauthSdk = esm.createScaceClient({
  baseUrl: "https://api.scace.test",
  fetch: oauthMockFetch,
  organizationId: "org_abc",
  locationId: "loc_main",
});
oauthSdk.setOAuthTokens("oauth_at_expired_1", {
  refreshToken: "oauth_rt_initial_1",
  clientId: "scace_pos_web",
  onTokenRefreshed: (tokens) => {
    refreshedCallbackPayload = tokens;
  },
});
await oauthSdk.locations.listLocations();
assert.equal(oauthAttempt, 2);
assert.equal(refreshedCallbackPayload?.accessToken, "oauth_at_rotated_2");
assert.equal(refreshedCallbackPayload?.refreshToken, "oauth_rt_rotated_2");

// Test CJS bundle parity
const cjsSdk = cjs.createScaceClient({
  baseUrl: "https://api.scace.test",
  fetch: mockFetch,
});
const cjsHealth = await cjsSdk.health.check();
assert.equal(cjsHealth.ok, true);

console.log(
  `[scace-sdk:verify] All ESM/CJS, auth, error envelope, multipart, binary, and OAuth2 tests passed (${esm.GENERATED_ENDPOINTS.length} endpoints).`,
);
