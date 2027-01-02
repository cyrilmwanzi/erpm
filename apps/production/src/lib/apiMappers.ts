import type {
  ApprovalRequest,
  BakeryBatch,
  BakeryIngredientLot,
  BakeryOrder,
  BakeryOvenSlot,
  BakeryQaCheck,
  BakeryRecipe,
  BakeryRoute,
  EngineeringSpec,
  FactoryBatch,
  FactoryOrder,
  FulfillmentOrder,
  InventoryLot,
  OperatorTask,
  QaInspection,
  StatusTone,
  WorkflowRule,
} from "@/src/types/scace";

type AnyRecord = Record<string, unknown>;

function asRec(v: unknown): AnyRecord {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as AnyRecord) : {};
}

function asArr<T = AnyRecord>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : v !== null && v !== undefined ? String(v) : fallback;
}

function num(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function shortDate(v: unknown): string {
  const s = str(v);
  return s ? s.slice(0, 10) : new Date().toISOString().slice(0, 10);
}

function shortTime(v: unknown): string {
  const s = str(v);
  if (!s) return "--:--";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s.slice(0, 5);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function mapPriority(p: unknown): "RUSH" | "HIGH" | "NORMAL" {
  const u = str(p).toUpperCase();
  if (u === "URGENT" || u === "RUSH") return "RUSH";
  if (u === "HIGH") return "HIGH";
  return "NORMAL";
}

function mapFactoryBatchStatus(s: unknown): FactoryBatch["status"] {
  switch (str(s).toUpperCase()) {
    case "PLANNED":
      return "SCHEDULED";
    case "IN_PROGRESS":
      return "IN_PRODUCTION";
    case "QC_HOLD":
      return "QC_HOLD";
    case "RELEASED":
    case "COMPLETED":
    case "CLOSED":
      return "RELEASED";
    case "CANCELLED":
      return "REJECTED";
    default:
      return "SCHEDULED";
  }
}

function mapBakeryBatchStatus(s: unknown): BakeryBatch["status"] {
  switch (str(s).toUpperCase()) {
    case "PLANNED":
      return "SCHEDULED";
    case "IN_PROGRESS":
      return "BAKING";
    case "QC_HOLD":
      return "QA_HOLD";
    case "RELEASED":
    case "COMPLETED":
    case "CLOSED":
      return "RELEASED";
    case "CANCELLED":
      return "CANCELLED";
    default:
      return "QUEUED";
  }
}

function mapBakeryStage(s: unknown): BakeryBatch["stage"] {
  switch (str(s).toUpperCase()) {
    case "PLANNED":
      return "QUEUED";
    case "IN_PROGRESS":
      return "BAKING";
    case "QC_HOLD":
      return "QA_HOLD";
    case "RELEASED":
    case "COMPLETED":
    case "CLOSED":
      return "RELEASED";
    default:
      return "QUEUED";
  }
}

export function extractList(payload: unknown): AnyRecord[] {
  if (Array.isArray(payload)) return payload as AnyRecord[];
  const rec = asRec(payload);
  for (const key of ["items", "data", "batches", "orders", "lots", "boms", "workCenters", "fulfillments", "runs", "results"]) {
    if (Array.isArray(rec[key])) return rec[key] as AnyRecord[];
  }
  return [];
}

export function mapBatchesToFactory(rawBatches: unknown[]): FactoryBatch[] {
  return rawBatches.map((raw) => {
    const b = asRec(raw);
    const outItem = asRec(b.outputItem);
    const ops = asArr(b.operations);
    const res = asArr(b.reservations);
    const planned = Math.max(1, num(b.plannedOutputQty, 1));
    const done = num(b.actualOutputQty, 0);
    const firstOp = asRec(ops[0]);
    const wc = asRec(firstOp.workCenter);
    const shift: "Shift A" | "Shift B" = str(b.scheduledStartAt).includes("T1") ? "Shift B" : "Shift A";

    const meta = asRec(b.metadata);
    const resolvedOrderId = str(b.orderId ?? meta.orderId, "STOCK");

    return {
      id: str(b.id),
      orderId: resolvedOrderId,
      product: str(outItem.name, str(b.name, str(b.batchNumber, "Production Batch"))),
      specId: str(b.bomId, str(b.routingId, str(outItem.sku, "—"))),
      station: str(wc.name, str(wc.code, str(meta.station, str(asRec(b.location).name, "Unassigned")))),
      operator: str(firstOp.assignedStaffId ?? meta.operator, "Unassigned"),
      shift,
      window: b.scheduledStartAt ? `${shortTime(b.scheduledStartAt)} – ${shortTime(b.scheduledEndAt)}` : "Unscheduled",
      outputDone: done,
      outputTarget: planned,
      status: mapFactoryBatchStatus(b.status),
      priority: mapPriority(b.priority),
      progress: Math.min(100, Math.round((done / planned) * 100)),
      lotsConsumed: res.map((r) => {
        const rr = asRec(r);
        const item = asRec(rr.item);
        return {
          lotId: str(rr.stockLotId, str(rr.id)),
          material: str(item.name, "Material"),
          qty: `${num(rr.issuedBaseQty, num(rr.requiredBaseQty, 0))} ${str(item.unitOfMeasure, "unit")}`,
          verified: Boolean(rr.isReleased || num(rr.issuedBaseQty, 0) > 0),
        };
      }),
      operations: ops.map((o) => {
        const op = asRec(o);
        const st = str(op.status).toUpperCase();
        return {
          step: str(op.operationCode, str(op.id)),
          title: str(op.name, "Operation"),
          operator: str(op.assignedStaffId, "Unassigned"),
          reading: `${num(op.completedQty, 0)} / ${num(op.plannedQty, planned)}`,
          status: st === "COMPLETED" ? "DONE" : st === "IN_PROGRESS" ? "ACTIVE" : "PENDING",
          timestamp: shortTime(op.completedAt ?? op.startedAt ?? op.updatedAt),
        };
      }),
      events: [
        ...(b.createdAt ? [{ time: shortTime(b.createdAt), text: `Batch ${str(b.batchNumber, str(b.id))} created.` }] : []),
        ...(b.releasedAt ? [{ time: shortTime(b.releasedAt), text: `Batch released to production.` }] : []),
        ...(b.startedAt ? [{ time: shortTime(b.startedAt), text: `Execution started.` }] : []),
        ...(b.completedAt ? [{ time: shortTime(b.completedAt), text: `Batch completed (${done} / ${planned}).` }] : []),
      ],
      laborMinutes: ops.reduce((sum, o) => sum + num(asRec(o).actualRunMinutes, 0), 0),
      overheadCost: num(b.actualOverheadCostCents, 0) / 100,
    };
  });
}

export function mapBatchesToBakery(rawBatches: unknown[]): BakeryBatch[] {
  return rawBatches.map((raw) => {
    const b = asRec(raw);
    const outItem = asRec(b.outputItem);
    const ops = asArr(b.operations);
    const res = asArr(b.reservations);
    const planned = Math.max(1, num(b.plannedOutputQty, 1));
    const done = num(b.actualOutputQty, 0);
    const firstOp = asRec(ops[0]);
    const wc = asRec(firstOp.workCenter);
    const meta = asRec(b.metadata);

    const resolvedOrderId = b.orderId ? str(b.orderId) : meta.orderId ? str(meta.orderId) : undefined;
    return {
      id: str(b.id),
      recipeId: str(b.bomId, str(outItem.sku, "—")),
      orderId: resolvedOrderId,
      source: resolvedOrderId ?? "STANDING",
      product: str(outItem.name, str(b.name, str(b.batchNumber, "Bake Batch"))),
      station: str(wc.name, str(wc.code, str(meta.station, str(asRec(b.location).name, "Deck Oven")))),
      baker: str(firstOp.assignedStaffId ?? meta.baker, "Unassigned"),
      wave: (str(meta.wave) as BakeryBatch["wave"]) || "Morning (07:30)",
      window: b.scheduledStartAt ? `${shortTime(b.scheduledStartAt)} – ${shortTime(b.scheduledEndAt)}` : "Unscheduled",
      priority: mapPriority(b.priority) === "RUSH" ? "RUSH" : "STANDARD",
      stage: mapBakeryStage(b.status),
      tempC: num(meta.tempC, 0),
      targetTempC: num(meta.targetTempC, 235),
      steamPct: num(meta.steamPct, 0),
      steamPulseSec: num(meta.steamPulseSec, 0),
      hydrationPct: num(meta.hydrationPct, 0),
      doughWeightKg: num(meta.doughWeightKg, planned),
      yieldDone: done,
      yieldTarget: planned,
      unitLabel: str(outItem.unitOfMeasure, "pcs"),
      flourLot: str(asRec(res[0]).stockLotId, "—"),
      bestBefore: shortDate(asRec(b.outputLot).expiresAt),
      ph: num(meta.ph, 0),
      elapsedMinutes: ops.reduce((sum, o) => sum + num(asRec(o).actualRunMinutes, 0), 0),
      totalMinutes: Math.max(1, ops.reduce((sum, o) => sum + num(asRec(o).plannedRunMinutes, 30), 30)),
      coldRetardLabel: str(meta.coldRetardLabel, "Standard schedule"),
      qaSignedBy: b.qcReleasedByUserId ? str(b.qcReleasedByUserId) : undefined,
      status: mapBakeryBatchStatus(b.status),
      allergens: asArr<string>(meta.allergens),
      curve: [],
      stageLog: ops.map((o) => {
        const op = asRec(o);
        const st = str(op.status).toUpperCase();
        return {
          stage: str(op.name, "Stage"),
          window: op.scheduledStartAt ? `${shortTime(op.scheduledStartAt)}–${shortTime(op.scheduledEndAt)}` : "—",
          reading: `${num(op.completedQty, 0)} / ${num(op.plannedQty, planned)}`,
          status: st === "COMPLETED" ? "DONE" : st === "IN_PROGRESS" ? "ACTIVE" : st === "READY" ? "QUEUED" : "PENDING",
          checkedBy: op.operatorSignOffUserId ? str(op.operatorSignOffUserId) : undefined,
          timestamp: shortTime(op.completedAt ?? op.startedAt),
        };
      }),
      manifest: res.map((r) => {
        const rr = asRec(r);
        const item = asRec(rr.item);
        return {
          name: str(item.name, "Ingredient"),
          lotRef: str(rr.stockLotId, "Unassigned"),
          qty: `${num(rr.requiredBaseQty, 0)} ${str(item.unitOfMeasure, "unit")}`,
          checked: Boolean(rr.isReleased || num(rr.issuedBaseQty, 0) > 0),
          actualLotId: rr.stockLotId ? str(rr.stockLotId) : undefined,
          actualQty: num(rr.issuedBaseQty, 0),
        };
      }),
      events: [
        ...(b.createdAt ? [{ time: shortTime(b.createdAt), text: `Batch ${str(b.batchNumber, str(b.id))} created.` }] : []),
        ...(b.startedAt ? [{ time: shortTime(b.startedAt), text: `Bake started.` }] : []),
        ...(b.qcReleasedAt ? [{ time: shortTime(b.qcReleasedAt), text: `QA released.` }] : []),
      ],
      laborMinutes: ops.reduce((sum, o) => sum + num(asRec(o).actualRunMinutes, 0), 0),
      overheadCost: num(b.actualOverheadCostCents, 0) / 100,
    };
  });
}

export function mapOperationsToTasks(rawBatches: unknown[]): OperatorTask[] {
  const tasks: OperatorTask[] = [];
  for (const raw of rawBatches) {
    const b = asRec(raw);
    const outItem = asRec(b.outputItem);
    for (const rawOp of asArr(b.operations)) {
      const op = asRec(rawOp);
      const wc = asRec(op.workCenter);
      const st = str(op.status).toUpperCase();
      tasks.push({
        id: str(op.id),
        batchId: str(b.id),
        title: `${str(outItem.name, str(b.batchNumber, "Batch"))} — ${str(op.name, "Operation")}`,
        station: str(wc.name, str(wc.code, "Station")),
        specId: str(b.bomId, str(op.operationCode, "—")),
        operator: str(op.assignedStaffId, "Unassigned"),
        priority: mapPriority(b.priority),
        estMinutes: num(op.plannedSetupMinutes, 0) + num(op.plannedRunMinutes, 30),
        elapsedSeconds: (num(op.actualSetupMinutes, 0) + num(op.actualRunMinutes, 0)) * 60,
        status:
          st === "IN_PROGRESS"
            ? "IN_PROGRESS"
            : st === "PAUSED"
              ? "PAUSED"
              : st === "COMPLETED" || st === "SKIPPED" || st === "CANCELLED"
                ? "DONE"
                : "QUEUED",
        instructions: [
          {
            id: `${str(op.id)}-1`,
            text: str(op.instructions, `Complete ${str(op.name, "operation")} per routing specification.`),
            target: `${num(op.plannedQty, num(b.plannedOutputQty, 1))} ${str(outItem.unitOfMeasure, "pcs")}`,
            checked: st === "COMPLETED",
            reading: `${num(op.completedQty, 0)} done`,
          },
        ],
      });
    }
  }
  return tasks;
}

export function mapQcToFactory(rawBatches: unknown[]): QaInspection[] {
  const items: QaInspection[] = [];
  for (const raw of rawBatches) {
    const b = asRec(raw);
    const outItem = asRec(b.outputItem);
    const checkpoints = asArr(b.qcCheckpoints);
    if (checkpoints.length > 0) {
      for (const rawCp of checkpoints) {
        const cp = asRec(rawCp);
        const st = str(cp.status).toUpperCase();
        items.push({
          id: str(cp.id),
          batchId: str(b.id),
          orderId: str(b.orderId ?? asRec(b.metadata).orderId, "STOCK"),
          product: str(outItem.name, str(b.batchNumber, "Batch")),
          inspector: str(cp.inspectorUserId, "Unassigned"),
          aged: shortDate(cp.createdAt),
          status:
            st === "PASSED" || st === "WAIVED"
              ? "RELEASED"
              : st === "FAILED"
                ? "REJECTED"
                : str(b.status).toUpperCase() === "QC_HOLD"
                  ? "QA_HOLD"
                  : "IN_REVIEW",
          severity: mapPriority(b.priority) === "RUSH" ? "CRITICAL" : "NORMAL",
          checkpoints: [
            {
              id: str(cp.id),
              param: str(cp.name, str(cp.code, "QC Gate")),
              target: str(cp.checkpointType, "FINAL_RELEASE"),
              measured: str(cp.disposition, st),
              passed: st === "PASSED" || st === "WAIVED" ? true : st === "FAILED" ? false : null,
            },
          ],
          notes: str(cp.notes, ""),
        });
      }
    } else if (str(b.status).toUpperCase() === "QC_HOLD" || b.requiresFinalQcRelease) {
      items.push({
        id: str(b.id),
        batchId: str(b.id),
        orderId: str(b.orderId ?? asRec(b.metadata).orderId, "STOCK"),
        product: str(outItem.name, str(b.batchNumber, "Batch")),
        inspector: str(b.qcReleasedByUserId, "Unassigned"),
        aged: shortDate(b.updatedAt ?? b.createdAt),
        status: b.qcReleasedAt ? "RELEASED" : "QA_HOLD",
        severity: mapPriority(b.priority) === "RUSH" ? "CRITICAL" : "NORMAL",
        checkpoints: [],
        notes: str(b.notes, ""),
      });
    }
  }
  return items;
}

export function mapQcToBakery(rawBatches: unknown[]): BakeryQaCheck[] {
  const items: BakeryQaCheck[] = [];
  for (const raw of rawBatches) {
    const b = asRec(raw);
    const outItem = asRec(b.outputItem);
    const firstOp = asRec(asArr(b.operations)[0]);
    const wc = asRec(firstOp.workCenter);
    const checkpoints = asArr(b.qcCheckpoints);
    const res = asArr(b.reservations);

    if (checkpoints.length > 0 || str(b.status).toUpperCase() === "QC_HOLD" || b.requiresFinalQcRelease) {
      const cp = asRec(checkpoints[0]);
      const st = str(cp.status || b.qcStatus).toUpperCase();
      items.push({
        id: str(cp.id, str(b.id)),
        batchId: str(b.id),
        recipeId: str(b.bomId, str(outItem.sku, "—")),
        product: str(outItem.name, str(b.batchNumber, "Bake Batch")),
        baker: str(firstOp.assignedStaffId, "Unassigned"),
        station: str(wc.name, "Station"),
        yieldLabel: `${num(b.actualOutputQty, num(b.plannedOutputQty, 0))} ${str(outItem.unitOfMeasure, "pcs")}`,
        flourLot: str(asRec(res[0]).stockLotId, "—"),
        bestBefore: shortDate(asRec(b.outputLot).expiresAt),
        unloadedAt: shortTime(b.completedAt ?? b.updatedAt),
        coolingMinutes: 0,
        coreTempC: 0,
        targetCoreTempC: 96,
        avgWeightLabel: "—",
        allergenBadge: "Check spec",
        allergens: [],
        inspector: str(cp.inspectorUserId ?? b.qcReleasedByUserId, "Unassigned"),
        status: st === "PASSED" || st === "WAIVED" ? "RELEASED" : st === "FAILED" ? "REJECTED" : "QA_HOLD",
        checks: checkpoints.map((c) => {
          const cc = asRec(c);
          const cs = str(cc.status).toUpperCase();
          return {
            id: str(cc.id),
            title: str(cc.name, "QC Check"),
            detail: str(cc.notes, str(cc.code, "")),
            spec: str(cc.checkpointType, "FINAL_RELEASE"),
            measured: str(cc.disposition, cs),
            passed: cs === "PASSED" || cs === "WAIVED" ? true : cs === "FAILED" ? false : null,
          };
        }),
        timeline: [
          ...(b.completedAt ? [{ label: "Completed", time: shortTime(b.completedAt) }] : []),
          ...(b.qcReleasedAt ? [{ label: "QA Released", time: shortTime(b.qcReleasedAt) }] : []),
        ],
        notes: str(cp.notes ?? b.notes, ""),
      });
    }
  }
  return items;
}

export function mapBomsToSpecs(rawBoms: unknown[]): EngineeringSpec[] {
  return rawBoms.map((raw) => {
    const bom = asRec(raw);
    const outItem = asRec(bom.outputItem ?? bom.item);
    const lines = asArr(bom.lines ?? bom.components);
    const st = str(bom.status).toUpperCase();
    const outUnit = str(outItem.unitOfMeasure, "pcs");
    return {
      id: str(bom.id),
      code: str(bom.code, ""),
      itemId: str(bom.itemId ?? outItem.id, ""),
      outputSku: str(outItem.sku, ""),
      outputName: str(outItem.name, ""),
      outputUnit: outUnit,
      yieldQty: num(bom.yieldQty ?? bom.outputQty ?? bom.baseOutputQty, 1),
      description: str(bom.description, ""),
      notes: str(bom.notes, ""),
      name: str(bom.name, str(outItem.name, str(bom.code, "BOM Spec"))),
      revision: `v${num(bom.version, 1)}`,
      category: str(outItem.type, "PRODUCTION"),
      status: st === "ACTIVE" || st === "APPROVED" ? "APPROVED" : st === "DRAFT" ? "DRAFT" : "IN_REVIEW",
      updatedAt: shortDate(bom.updatedAt ?? bom.createdAt),
      owner: str(bom.updatedByUserId, "Engineering"),
      tolerances: [],
      bom: lines.map((l) => {
        const line = asRec(l);
        const item = asRec(line.item ?? line.componentItem);
        const unit = asRec(line.unit);
        const baseUnit = str(item.unitOfMeasure, "unit");
        const unitSymbol = str(unit.symbol, str(unit.code, baseUnit));
        const decQty = line.quantityDecimal !== undefined && line.quantityDecimal !== null
          ? Number(line.quantityDecimal)
          : num(line.qtyPerBatch ?? line.quantity ?? line.qty, 0);
        const baseQty = line.baseQuantityDecimal !== undefined && line.baseQuantityDecimal !== null
          ? Number(line.baseQuantityDecimal)
          : num(line.baseQuantity, decQty);
        const factor = line.conversionFactorDecimal !== undefined && line.conversionFactorDecimal !== null
          ? Number(line.conversionFactorDecimal)
          : 1;
        return {
          componentItemId: str(line.componentItemId ?? item.id, ""),
          sku: str(item.sku, str(line.componentItemId, "—")),
          material: str(item.name, "Component"),
          qtyPerUnit: `${Number.isFinite(decQty) ? decQty : 0} ${unitSymbol}`,
          quantity: Number.isFinite(decQty) ? decQty : 0,
          unitId: unit.id ? str(unit.id) : line.unitId ? str(line.unitId) : null,
          unitSymbol,
          baseUnit,
          baseQuantity: Number.isFinite(baseQty) ? baseQty : 0,
          conversionFactor: Number.isFinite(factor) ? factor : 1,
          scrapBps: num(line.scrapBps, 0),
          notes: str(line.notes, ""),
          lotClass: str(line.allocationStrategy, "FEFO"),
        };
      }),
    };
  });
}

export function mapBomsToRecipes(rawBoms: unknown[]): BakeryRecipe[] {
  return rawBoms.map((raw) => {
    const bom = asRec(raw);
    const outItem = asRec(bom.outputItem ?? bom.item);
    const lines = asArr(bom.lines ?? bom.components);
    const st = str(bom.status).toUpperCase();
    return {
      id: str(bom.id),
      code: str(bom.code, ""),
      itemId: str(bom.itemId ?? outItem.id, ""),
      outputSku: str(outItem.sku, ""),
      outputName: str(outItem.name, ""),
      name: str(bom.name, str(outItem.name, str(bom.code, "Recipe Formula"))),
      subtitle: str(bom.description, str(outItem.sku, "")),
      category: "ARTISAN_BREAD",
      revision: num(bom.version, 1),
      updatedAt: shortDate(bom.updatedAt ?? bom.createdAt),
      updatedBy: str(bom.updatedByUserId, "Production"),
      hydrationPct: 0,
      unitWeightG: 0,
      bakedWeightG: 0,
      defaultYield: num(bom.yieldQty ?? bom.outputQty ?? bom.baseOutputQty, 1),
      yieldUnit: str(outItem.unitOfMeasure, "pcs"),
      shelfLifeHours: 48,
      bakeTempC: 230,
      bakeMinutes: 30,
      steamSeconds: 10,
      coldProofHours: 0,
      allergens: [],
      requireQaGate: true,
      qaRequirementNote: "Managed via unified Scace QC checkpoints.",
      status: st === "ACTIVE" ? "ACTIVE" : st === "ARCHIVED" || st === "OBSOLETE" ? "ARCHIVED" : "DRAFT",
      ingredients: lines.map((l) => {
        const line = asRec(l);
        const item = asRec(line.item ?? line.componentItem);
        const unit = asRec(line.unit);
        const baseUnit = str(item.unitOfMeasure, "unit");
        const unitSymbol = str(unit.symbol, str(unit.code, baseUnit));
        const decQty = line.quantityDecimal !== undefined && line.quantityDecimal !== null
          ? Number(line.quantityDecimal)
          : num(line.qtyPerBatch ?? line.quantity ?? line.qty, 0);
        const baseQty = line.baseQuantityDecimal !== undefined && line.baseQuantityDecimal !== null
          ? Number(line.baseQuantityDecimal)
          : num(line.baseQuantity, decQty);
        const factor = line.conversionFactorDecimal !== undefined && line.conversionFactorDecimal !== null
          ? Number(line.conversionFactorDecimal)
          : 1;
        return {
          componentItemId: str(line.componentItemId ?? item.id, ""),
          name: str(item.name, "Ingredient"),
          spec: str(item.sku, str(line.allocationStrategy, "FEFO")),
          bakersPct: 0,
          weightKg: Number.isFinite(decQty) ? decQty : 0,
          unitId: unit.id ? str(unit.id) : line.unitId ? str(line.unitId) : null,
          unitSymbol,
          baseUnit,
          baseQty: Number.isFinite(baseQty) ? baseQty : 0,
          conversionFactor: Number.isFinite(factor) ? factor : 1,
          scrapBps: num(line.scrapBps, 0),
          notes: str(line.notes, ""),
        };
      }),
      processSteps: [],
      notes: str(bom.notes, ""),
      recentBatches: [],
    };
  });
}

export function mapWorkCentersToOvens(rawWorkCenters: unknown[], bakeryBatches: BakeryBatch[]): BakeryOvenSlot[] {
  return rawWorkCenters.map((raw) => {
    const wc = asRec(raw);
    const name = str(wc.name, str(wc.code, "Work Center"));
    const matching = bakeryBatches.filter((b) => b.station === name || b.station === str(wc.code));
    const active = matching.find((b) => b.status === "BAKING" || b.status === "IN_OVEN") ?? matching[0];
    return {
      id: str(wc.id),
      equipment: name,
      model: str(wc.code, "WC"),
      zone: str(asRec(wc.location).name, str(wc.type, "Production")),
      tempC: 0,
      targetC: 0,
      summaryText: active ? `${active.id} · ${active.product}` : "No active batch assigned",
      status: active ? "RUNNING" : str(wc.isActive) === "false" ? "IDLE" : "IDLE",
      currentBatchId: active?.id,
      currentProduct: active?.product,
      progress: active ? Math.min(100, Math.round((active.yieldDone / Math.max(1, active.yieldTarget)) * 100)) : 0,
      slots: matching.slice(0, 4).map((b, idx) => ({
        time: b.window,
        batchId: b.id,
        label: b.product,
        startCol: idx * 2 + 1,
        spanCols: 2,
        tone: (b.status === "QA_HOLD" ? "warning" : b.status === "RELEASED" ? "success" : "info") as StatusTone,
      })),
    };
  });
}

export function mapLotsToFactory(rawLots: unknown[]): InventoryLot[] {
  return rawLots.map((raw) => {
    const l = asRec(raw);
    const item = asRec(l.item);
    const loc = asRec(l.location);
    const onHand = num(l.onHandQty ?? l.quantityOnHand, 0);
    const reserved = num(l.reservedQty ?? l.quantityReserved, 0);
    const quarantined = num(l.quarantinedQty, 0);
    let status: InventoryLot["status"] = "AVAILABLE";
    if (quarantined > 0 || str(l.status).toUpperCase() === "QUARANTINED") status = "QUARANTINE";
    else if (str(l.expiryStatus).toUpperCase().includes("EXPIR")) status = "EXPIRING";
    else if (onHand <= 10) status = "LOW_STOCK";

    return {
      id: str(l.id),
      material: str(item.name, str(l.lotNumber, "Stock Lot")),
      sku: str(item.sku, str(l.lotNumber, "—")),
      supplier: str(asRec(l.supplier).name, str(l.supplierName, "—")),
      qtyOnHand: onHand,
      qtyReserved: reserved,
      unit: str(item.unitOfMeasure, "unit"),
      location: str(loc.name, str(loc.code, "Warehouse")),
      expiresIn: l.expiresAt ? shortDate(l.expiresAt) : "No expiry",
      receivedAt: shortDate(l.receivedAt ?? l.createdAt),
      status,
      allocations: [],
      coaRef: str(l.batchCode, str(l.lotNumber, "—")),
      itemId: str(item.id, str(l.itemId)) || undefined,
      locationId: str(loc.id, str(l.locationId)) || undefined,
      unitCost: num(l.unitCostCents, 0) / 100,
      notes: str(l.notes, ""),
    };
  });
}

export function mapLotsToBakery(rawLots: unknown[]): BakeryIngredientLot[] {
  return rawLots.map((raw) => {
    const l = asRec(raw);
    const item = asRec(l.item);
    const loc = asRec(l.location);
    const onHand = num(l.onHandQty ?? l.quantityOnHand, 0);
    const quarantined = num(l.quarantinedQty, 0);
    let status: BakeryIngredientLot["status"] = "RELEASED";
    if (quarantined > 0 || str(l.status).toUpperCase() === "QUARANTINED") status = "QUARANTINE";
    else if (str(l.expiryStatus).toUpperCase().includes("EXPIR")) status = "EXPIRING";
    else if (onHand <= 10) status = "LOW";

    return {
      id: str(l.id),
      ingredient: str(item.name, str(l.lotNumber, "Ingredient Lot")),
      category: "FLOUR",
      supplier: str(asRec(l.supplier).name, "—"),
      labSpec: str(l.batchCode, str(l.lotNumber, "—")),
      storage: str(loc.name, str(loc.code, "Dry Store")),
      qtyOnHand: onHand,
      unit: str(item.unitOfMeasure, "unit"),
      bestBefore: l.expiresAt ? shortDate(l.expiresAt) : "—",
      allergen: "Check spec",
      itemId: str(item.id, str(l.itemId)) || undefined,
      locationId: str(loc.id, str(l.locationId)) || undefined,
      unitCost: num(l.unitCostCents, 0) / 100,
      status,
    };
  });
}

function mapOrderAddons(raw: unknown) {
  return asArr(raw).map((a) => {
    const rec = asRec(a);
    return {
      groupName: str(rec.groupName) || undefined,
      optionName: str(rec.optionName, str(rec.name, "Add-on")),
      quantity: num(rec.quantity, 1),
      unitPriceDelta: num(rec.unitPriceDeltaCents, 0) / 100,
      totalPriceDelta: num(rec.totalPriceDeltaCents, 0) / 100,
      productionInstructions: str(rec.productionInstructions) || null,
    };
  });
}

function mapPaymentStanding(
  totalCents: number,
  paidCents: number,
): "PAID" | "DEPOSIT_PAID" | "UNPAID" {
  if (totalCents > 0 && paidCents >= totalCents) return "PAID";
  if (paidCents > 0) return "DEPOSIT_PAID";
  return "UNPAID";
}

function mapOrderTypeValue(raw: unknown): "STANDARD" | "PREORDER" | "CUSTOM" {
  const t = str(raw).toUpperCase();
  if (t === "PREORDER") return "PREORDER";
  if (t === "CUSTOM") return "CUSTOM";
  return "STANDARD";
}

function isCompletedOrderRecord(raw: unknown): boolean {
  const o = asRec(raw);
  const st = str(o.status).toUpperCase();
  const fs = str(asRec(o.fulfillment).status).toUpperCase();
  return st === "FULFILLED" || st === "COMPLETED" || fs === "COMPLETED";
}

export function mapOrdersToFactory(rawOrders: unknown[]): FactoryOrder[] {
  return rawOrders.filter((raw) => !isCompletedOrderRecord(raw)).map((raw) => {
    const o = asRec(raw);
    const customer = asRec(o.customer);
    const fulfillment = asRec(o.fulfillment);
    const batches = asArr(o.productionBatches ?? o.productionOrders).map(asRec);
    const lines = asArr(o.lines ?? o.items);
    const firstLine = asRec(lines[0]);
    const st = str(o.status).toUpperCase();
    const pls = str(o.planningStatus).toUpperCase();
    const fs = str(fulfillment.status).toUpperCase();
    const totalCents = num(o.totalCents, 0);
    const paidCents = num(o.paidAmountCents, 0);
    return {
      id: str(o.id),
      orderNumber: str(o.orderNumber) || undefined,
      orderType: mapOrderTypeValue(o.orderType),
      planningStatus: str(o.planningStatus) || null,
      fulfillmentId: str(fulfillment.id) || null,
      fulfillmentStatus: str(fulfillment.status) || null,
      paymentStanding: mapPaymentStanding(totalCents, paidCents),
      totalAmount: totalCents / 100,
      paidAmount: paidCents / 100,
      balanceDue: Math.max(0, totalCents - paidCents) / 100,
      customer: str(customer.name, str(o.customerName, "Customer")),
      product: str(asRec(firstLine.item).name, str(firstLine.name, str(firstLine.description, str(o.orderNumber, "Order")))),
      specId: str(asRec(firstLine.item).sku, str(firstLine.sku, str(firstLine.itemId, "—"))),
      qty: lines.reduce((sum, li) => sum + num(asRec(li).quantity ?? asRec(li).qty, 1), 0) || 1,
      unit: str(asRec(firstLine.item).unitOfMeasure, str(firstLine.unitOfMeasure, "pcs")),
      dueDate: shortDate(fulfillment.scheduledFulfillmentAt ?? o.scheduledTargetAt ?? o.dueDate ?? o.expectedAt ?? o.createdAt),
      priority: mapPriority(o.priority),
      status:
        st === "FULFILLED" || st === "COMPLETED" || fs === "COMPLETED"
          ? "DISPATCHED"
          : fs === "READY" || fs === "READY_FOR_PICKUP" || pls === "READY"
            ? "READY_TO_SHIP"
            : pls === "IN_PRODUCTION" || st === "IN_PRODUCTION"
              ? "IN_PRODUCTION"
              : pls === "SCHEDULED" || st === "SCHEDULED"
                ? "SCHEDULED"
                : "PENDING_REVIEW",
      branch: str(asRec(o.location).code, str(o.locationId, "—")),
      reservedLots: [],
      lineItems: lines.map((li) => {
        const line = asRec(li);
        const item = asRec(line.item);
        const specs = asRec(line.customizationSpecs);
        const linkedBatch = batches.find((b) => str(b.orderLineId) === str(line.id));
        const bStatus = str(linkedBatch?.status).toUpperCase();
        return {
          id: str(line.id),
          specId: str(item.sku, str(line.sku, str(line.itemId, "—"))),
          name: str(line.name, str(item.name, str(line.description, "Line Item"))),
          subtitle: str(line.customNotes, str(line.notes, "")),
          qty: num(line.quantity ?? line.qty, 1),
          unit: str(item.unitOfMeasure, str(line.unitOfMeasure, "pcs")),
          targetStation: "Production",
          batchId: linkedBatch ? str(linkedBatch.batchNumber, str(linkedBatch.id)) : undefined,
          variantName: str(specs.variantName) || null,
          addons: mapOrderAddons(line.addons),
          customSpecs: Object.keys(specs).length > 0 ? specs : null,
          customNotes: str(line.customNotes) || null,
          status:
            bStatus === "COMPLETED"
              ? "RELEASED"
              : bStatus === "IN_PROGRESS"
                ? "IN_PRODUCTION"
                : bStatus === "SCHEDULED" || bStatus === "PLANNED"
                  ? "SCHEDULED"
                  : bStatus === "QC_HOLD"
                    ? "QC_HOLD"
                    : "NOT_QUEUED",
        };
      }),
      gates: [],
      notes: str(o.notes, str(fulfillment.preparationNotes, "")),
    };
  });
}

export function mapOrdersToBakery(rawOrders: unknown[]): BakeryOrder[] {
  return rawOrders.filter((raw) => !isCompletedOrderRecord(raw)).map((raw) => {
    const o = asRec(raw);
    const customer = asRec(o.customer);
    const fulfillment = asRec(o.fulfillment);
    const batches = asArr(o.productionBatches ?? o.productionOrders).map(asRec);
    const lines = asArr(o.lines ?? o.items);
    const totalUnits = lines.reduce((sum, li) => sum + num(asRec(li).quantity ?? asRec(li).qty, 1), 0);
    const st = str(o.status).toUpperCase();
    const pls = str(o.planningStatus).toUpperCase();
    const fs = str(fulfillment.status).toUpperCase();
    const totalCents = num(o.totalCents, 0);
    const paidCents = num(o.paidAmountCents, 0);
    return {
      id: str(o.id),
      orderNumber: str(o.orderNumber) || undefined,
      orderType: mapOrderTypeValue(o.orderType),
      planningStatus: str(o.planningStatus) || null,
      fulfillmentId: str(fulfillment.id) || null,
      fulfillmentStatus: str(fulfillment.status) || null,
      paymentStanding: mapPaymentStanding(totalCents, paidCents),
      totalAmount: totalCents / 100,
      paidAmount: paidCents / 100,
      balanceDue: Math.max(0, totalCents - paidCents) / 100,
      customer: str(customer.name, str(o.customerName, "Customer")),
      routeId: str(o.deliveryRunId, str(fulfillment.fulfillmentNumber, "UNASSIGNED")),
      channel: str(o.channel).toUpperCase() === "WHOLESALE" ? "WHOLESALE" : "CAFE",
      deliveryWindow: shortDate(fulfillment.scheduledFulfillmentAt ?? o.scheduledTargetAt ?? o.dueDate ?? o.expectedAt ?? o.createdAt),
      dropPeriod: "MORNING",
      itemCount: lines.length,
      totalUnits,
      summaryItems:
        lines
          .map((li) => {
            const line = asRec(li);
            const addonsCount = asArr(line.addons).length;
            const name = str(line.name, str(asRec(line.item).name, "Item"));
            return `${num(line.quantity ?? line.qty, 1)}× ${name}${addonsCount > 0 ? ` (+${addonsCount} add-ons)` : ""}`;
          })
          .join(", ") || "—",
      allergens: [],
      primaryStation: "Deck Oven",
      leadBaker: "Unassigned",
      status:
        st === "FULFILLED" || st === "COMPLETED" || fs === "COMPLETED"
          ? "DISPATCHED"
          : fs === "READY" || fs === "READY_FOR_PICKUP" || pls === "READY"
            ? "READY_TO_LOAD"
            : pls === "IN_PRODUCTION" || st === "IN_PRODUCTION"
              ? "IN_PRODUCTION"
              : pls === "SCHEDULED" || batches.length > 0
                ? "QUEUED"
                : "NEEDS_PRODUCTION",
      lineItems: lines.map((li) => {
        const line = asRec(li);
        const item = asRec(line.item);
        const specs = asRec(line.customizationSpecs);
        const linkedBatch = batches.find((b) => str(b.orderLineId) === str(line.id));
        const bStatus = str(linkedBatch?.status).toUpperCase();
        return {
          id: str(line.id),
          recipeId: str(item.sku, str(line.sku, str(line.itemId, "—"))),
          name: str(line.name, str(item.name, str(line.description, "Item"))),
          subtitle: str(line.customNotes, str(line.notes, "")),
          qty: num(line.quantity ?? line.qty, 1),
          unit: str(item.unitOfMeasure, str(line.unitOfMeasure, "pcs")),
          targetStation: "Deck Oven",
          allergens: [],
          batchId: linkedBatch ? str(linkedBatch.batchNumber, str(linkedBatch.id)) : undefined,
          variantName: str(specs.variantName) || null,
          addons: mapOrderAddons(line.addons),
          customSpecs: Object.keys(specs).length > 0 ? specs : null,
          customNotes: str(line.customNotes) || null,
          status:
            bStatus === "COMPLETED"
              ? "READY"
              : bStatus === "IN_PROGRESS"
                ? "IN_OVEN"
                : bStatus === "SCHEDULED" || bStatus === "PLANNED"
                  ? "QUEUED"
                  : bStatus === "QC_HOLD"
                    ? "QA_HOLD"
                    : "NOT_QUEUED",
        };
      }),
      prepNotes: str(o.notes, str(fulfillment.preparationNotes, "")),
    };
  });
}

export function mapFulfillmentsToFactory(rawFulfillments: unknown[]): FulfillmentOrder[] {
  return rawFulfillments.map((raw) => {
    const f = asRec(raw);
    const st = str(f.status).toUpperCase();
    return {
      id: str(f.id),
      customer: str(asRec(f.customer).name, str(f.recipientName, "Customer")),
      product: str(f.orderNumber, str(f.trackingCode, "Fulfillment")),
      qty: `${asArr(f.lines).length || 1} line(s)`,
      carrier: str(asRec(f.carrier).name, str(f.fulfillmentMethod, "Direct")),
      dock: str(asRec(f.location).name, "Unassigned"),
      eta: shortDate(f.scheduledAt ?? f.updatedAt ?? f.createdAt),
      status:
        st === "DELIVERED" || st === "PICKED_UP"
          ? "PICKED_UP"
          : st === "READY_FOR_PICKUP" || st === "READY"
            ? "READY"
            : st === "CANCELLED" || st === "FAILED"
              ? "HOLD"
              : "STAGING",
      checklist: [],
      pallets: [],
    };
  });
}

export function mapRunsToBakeryRoutes(rawRuns: unknown[]): BakeryRoute[] {
  return rawRuns.map((raw) => {
    const r = asRec(raw);
    const stops = asArr(r.stops);
    const st = str(r.status).toUpperCase();
    return {
      id: str(r.id),
      name: str(r.name, str(r.runNumber, "Delivery Run")),
      van: str(asRec(r.vehicle).plateNumber ?? asRec(r.vehicle).name, "Unassigned"),
      driver: str(asRec(r.rider).name ?? r.assignedStaffId, "Unassigned"),
      departure: shortTime(r.plannedStartAt ?? r.createdAt),
      departedAt: r.dispatchedAt ? shortTime(r.dispatchedAt) : undefined,
      stops: stops.length,
      cratesLoaded: stops.filter((s) => str(asRec(s).status).toUpperCase() !== "PENDING").length,
      cratesTotal: Math.max(1, stops.length),
      qaGateNote: str(r.notes, "Live delivery run"),
      orders: stops.map((s) => {
        const stop = asRec(s);
        const f = asRec(stop.fulfillment);
        const ss = str(stop.status).toUpperCase();
        return {
          orderId: str(f.orderId, str(stop.fulfillmentId, str(stop.id))),
          customer: str(f.recipientName, "Stop"),
          crates: 1,
          tempZone: "Ambient",
          status: ss === "DELIVERED" ? "DELIVERED" : ss === "ARRIVED" ? "LOADED" : "PACKING",
        };
      }),
      status:
        st === "COMPLETED"
          ? "COMPLETED"
          : st === "DISPATCHED" || st === "IN_PROGRESS"
            ? "DISPATCHED"
            : st === "CANCELLED"
              ? "HOLD"
              : "LOADING",
    };
  });
}

export function mapApprovals(rawPayload: unknown, facilityMode: "factory" | "bakery"): ApprovalRequest[] {
  const rec = asRec(rawPayload);
  const items = asArr(rec.items ?? rawPayload);
  return items.map((raw) => {
    const a = asRec(raw);
    const t = str(a.entityType).toUpperCase();
    return {
      id: str(a.entityId),
      title: str(a.title, t),
      type:
        t === "TRANSFER_REQUEST"
          ? "LOT_OVERRIDE"
          : t === "WORK_ITEM_REVIEW"
            ? "QA_DEVIATION"
            : "BOM_CHANGE",
      refId: str(a.entityId),
      requestedBy: str(a.staffDisplayName, "Team Member"),
      submittedAt: shortDate(a.submittedAt),
      facility: facilityMode,
      status:
        str(a.status).toUpperCase() === "APPROVED"
          ? "APPROVED"
          : str(a.status).toUpperCase() === "REJECTED"
            ? "REJECTED"
            : "PENDING",
      impact: a.isOverdue ? "Overdue escalation" : `${num(a.ageMinutes, 0)} min in queue`,
      summary: str(a.title, ""),
      diffBefore: str(a.status, "PENDING"),
      diffAfter: "APPROVED / REJECTED",
    };
  });
}

export function mapWorkflows(rawPolicies: unknown[]): WorkflowRule[] {
  return rawPolicies.map((raw) => {
    const p = asRec(raw);
    return {
      id: str(p.workflowType),
      name: str(p.title, str(p.workflowName, str(p.workflowType))),
      trigger: str(p.triggerMode, "EVENT_DRIVEN"),
      action: str(p.description, ""),
      runs24h: 0,
      successRate: p.lastStatus === "COMPLETED" ? "100%" : p.lastStatus === "FAILED" ? "0%" : "—",
      enabled: Boolean(p.isEnabled),
      lastRun: p.lastCompletedAt ? shortDate(p.lastCompletedAt) : "Never",
      steps: asArr(p.stages).map((st) => {
        const s = asRec(st);
        return {
          stage: str(s.title, str(s.key)),
          detail: str(s.description, str(s.kind)),
          status: "OK",
        };
      }),
      logs: [],
    };
  });
}
