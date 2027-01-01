# Product Workflow & QC Customization

> Define tailored operational sequences and rigorous quality control gates per product customization option, automatically synthesize batch operations from matching profiles, and override planned batches prior to shop-floor release.

- Category: Use Cases
- Track: overview
- HTML URL: https://docs.scace.io/docs/product-workflow-customization
- Markdown URL: https://docs.scace.io/docs/product-workflow-customization.md
- Full Docs Index: https://docs.scace.io/llms.txt

## 1. Defining Product Workflow Profiles

Production engineers configure reusable ProductWorkflowProfile records via POST /api/v1/production/workflow-profiles. Profiles declare priority-ordered matchCriteria against customer order customizationSpecs (for example finish, engraving, or toleranceTier) alongside ordered operations bound to verified work centers.

**TYPESCRIPT SDK**

```typescript
const profile = await sdk.engineering.createWorkflowProfile({
  code: "WFP-ANODIZED-QC",
  name: "Anodized Precision Machining & CMM QC",
  itemId: "item_alloy_frame",
  priority: 10,
  matchCriteria: { finish: "anodized", toleranceTier: "aerospace" },
  operations: [
    {
      sequence: 10,
      operationCode: "OP-CNC",
      name: "5-Axis CNC Machining",
      workCenterId: "wc_cnc_01",
      setupMinutes: 30,
      runMinutesPerUnit: 18,
      requiresQcGate: true,
      qcChecklistTemplate: {
        title: "Precision Bore & Surface QC",
        items: [
          {
            id: "chk_surface",
            code: "SURF_VIS",
            label: "Surface anodize uniformity",
            itemType: "PASS_FAIL",
            required: true,
          },
          {
            id: "chk_bore",
            code: "BORE_MM",
            label: "Inner bore diameter",
            itemType: "NUMERIC_MEASUREMENT",
            unit: "mm",
            targetValue: 25.0,
            minValue: 24.95,
            maxValue: 25.05,
            required: true,
          },
          {
            id: "chk_signoff",
            code: "LEAD_SIGN",
            label: "Lead Inspector Sign-Off",
            itemType: "SIGN_OFF",
            requiredRole: "manager",
            required: true,
          },
        ],
      },
    },
  ],
});
```

## 2. Deterministic QC Checklist Validation

When a production batch is initialized from matching customizationSpecs or a linked workflowProfileId, operations and QC gates are synthesized directly into the batch. During inspection via inspectQcCheckpoint, numeric measurements are automatically checked against [minValue, maxValue] tolerances, required pass/fail items are verified, and SIGN_OFF items enforce authorized role sign-offs.

| Checklist Item Type | Validation Enforced on PASSED | Failure Behavior |
| --- | --- | --- |
| PASS_FAIL | Requires recorded result not marked FAILED | Rejects transition to PASSED |
| NUMERIC_MEASUREMENT | Requires numeric measuredValue within [minValue, maxValue] | Rejects out-of-tolerance measurement |
| SIGN_OFF | Requires signedOffByUserId and matching requiredRole (or owner/admin) | Rejects unauthorized or missing sign-off |

## 3. Previewing & Overriding Planned Batches

Before a batch leaves PLANNED status, planners can simulate cost and cycle-time impacts via GET /api/v1/production/batches/:batchId/workflow-preview and apply profile switches, custom operation sequences, or additional QC checkpoints via POST /api/v1/production/batches/:batchId/customize-workflow. Once a batch is RELEASED or IN_PROGRESS, workflow replacement is locked to protect shop-floor integrity.

**TYPESCRIPT SDK**

```typescript
// Preview simulated labor/machine/overhead conversion costs before committing
const preview = await sdk.production.previewBatchWorkflow(batch.id, {
  workflowProfileId: profile.id,
});

// Apply override on PLANNED batch
const customized = await sdk.production.customizeBatchWorkflow(batch.id, {
  workflowProfileId: profile.id,
  reason: "Upgrade to aerospace QC protocol per customer engineering change order",
  requiresFinalQcRelease: true,
});
```
