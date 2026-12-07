import { z } from "zod";

export const qcChecklistItemTypeEnum = z.enum([
  "PASS_FAIL",
  "NUMERIC_MEASUREMENT",
  "SIGN_OFF",
]);

export type QcChecklistItemType = z.infer<typeof qcChecklistItemTypeEnum>;

export const qcChecklistItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  code: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).optional(),
  itemType: qcChecklistItemTypeEnum,
  required: z.boolean().default(true),
  unit: z.string().trim().max(32).optional(),
  targetValue: z.number().optional(),
  minValue: z.number().optional(),
  maxValue: z.number().optional(),
  requiredRole: z.string().trim().max(64).optional(),
  passCriteria: z.string().trim().max(500).optional(),
});

export type QcChecklistItem = z.infer<typeof qcChecklistItemSchema>;

export const qcChecklistTemplateSchema = z.object({
  title: z.string().trim().max(200).optional(),
  description: z.string().trim().max(1000).optional(),
  items: z.array(qcChecklistItemSchema).min(1).max(100),
});

export type QcChecklistTemplate = z.infer<typeof qcChecklistTemplateSchema>;

export const qcChecklistResultItemSchema = z.object({
  itemId: z.string().trim().min(1).max(64),
  status: z.enum(["PASSED", "FAILED", "WAIVED"]),
  measuredValue: z.number().optional(),
  notes: z.string().trim().max(1000).optional(),
  signedOffByUserId: z.string().trim().min(1).optional(),
  signedOffAt: z.string().datetime().optional(),
});

export type QcChecklistResultItem = z.infer<typeof qcChecklistResultItemSchema>;

export const workflowProfileOperationSchema = z.object({
  sequence: z.number().int().min(1).max(10_000),
  operationCode: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9._-]+$/),
  name: z.string().trim().min(1).max(200),
  workCenterId: z.string().trim().min(1),
  setupMinutes: z.number().int().min(0).max(100_000).optional().default(0),
  runMinutesPerUnit: z.number().min(0).max(100_000).optional().default(0),
  requiresQcGate: z.boolean().optional().default(false),
  qcChecklistTemplate: z
    .union([
      qcChecklistTemplateSchema,
      z.array(qcChecklistItemSchema),
      z.record(z.string(), z.unknown()),
    ])
    .nullable()
    .optional(),
  instructions: z.string().trim().max(2000).nullable().optional(),
});

export type WorkflowProfileOperationInput = z.infer<
  typeof workflowProfileOperationSchema
>;

export const createWorkflowProfileSchema = z.object({
  code: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9._-]+$/),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).nullable().optional(),
  itemId: z.string().trim().min(1).nullable().optional(),
  version: z.number().int().min(1).max(10_000).optional().default(1),
  isActive: z.boolean().optional().default(true),
  isDefault: z.boolean().optional().default(false),
  priority: z.number().int().min(1).max(10_000).optional().default(100),
  matchCriteria: z.record(z.string(), z.unknown()).nullable().optional(),
  standardRoutingId: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  operations: z.array(workflowProfileOperationSchema).min(1).max(100),
});

export type CreateWorkflowProfileInput = z.infer<
  typeof createWorkflowProfileSchema
>;

export const updateWorkflowProfileSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  itemId: z.string().trim().min(1).nullable().optional(),
  version: z.number().int().min(1).max(10_000).optional(),
  isActive: z.boolean().optional(),
  isDefault: z.boolean().optional(),
  priority: z.number().int().min(1).max(10_000).optional(),
  matchCriteria: z.record(z.string(), z.unknown()).nullable().optional(),
  standardRoutingId: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  operations: z
    .array(workflowProfileOperationSchema)
    .min(1)
    .max(100)
    .optional(),
});

export type UpdateWorkflowProfileInput = z.infer<
  typeof updateWorkflowProfileSchema
>;

export const listWorkflowProfilesQuerySchema = z.object({
  itemId: z.string().trim().min(1).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  search: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

export type ListWorkflowProfilesQuery = z.infer<
  typeof listWorkflowProfilesQuerySchema
>;

export const matchWorkflowProfileSchema = z.object({
  itemId: z.string().trim().min(1),
  customizationSpecs: z.record(z.string(), z.unknown()).optional(),
  options: z.record(z.string(), z.unknown()).optional(),
});

export type MatchWorkflowProfileInput = z.infer<
  typeof matchWorkflowProfileSchema
>;

export const customizeBatchOperationSchema = z.object({
  sequence: z.number().int().min(1).max(10_000),
  operationCode: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9._-]+$/),
  name: z.string().trim().min(1).max(200),
  workCenterId: z.string().trim().min(1),
  setupMinutes: z.number().int().min(0).max(100_000).optional().default(0),
  runMinutesPerUnit: z.number().min(0).max(100_000).optional().default(0),
  requiresQcGate: z.boolean().optional().default(false),
  qcChecklistTemplate: z.unknown().nullable().optional(),
  instructions: z.string().trim().max(2000).nullable().optional(),
});

export const customizeBatchQcCheckpointSchema = z.object({
  checkpointType: z
    .enum(["IN_PROCESS", "FINAL_RELEASE"])
    .optional(),
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(200),
  operationSequence: z.number().int().min(1).max(10_000).nullable().optional(),
  checklistTemplate: z.unknown().nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const customizeBatchWorkflowSchema = z.object({
  workflowProfileId: z.string().trim().min(1).nullable().optional(),
  reason: z.string().trim().max(500).optional(),
  operations: z
    .array(customizeBatchOperationSchema)
    .min(1)
    .max(100)
    .optional(),
  qcCheckpoints: z.array(customizeBatchQcCheckpointSchema).max(50).optional(),
  requiresFinalQcRelease: z.boolean().optional(),
});

export type CustomizeBatchWorkflowInput = z.infer<
  typeof customizeBatchWorkflowSchema
>;

/**
 * Evaluates whether a profile's match criteria match the given customization specifications.
 */
export function evaluateProfileMatch(
  matchCriteria: Record<string, unknown> | null | undefined,
  specs: Record<string, unknown> | null | undefined,
): boolean {
  if (!matchCriteria || Object.keys(matchCriteria).length === 0) {
    return true; // Empty criteria acts as a general baseline
  }
  if (!specs || Object.keys(specs).length === 0) {
    return false;
  }

  for (const [key, criteriaVal] of Object.entries(matchCriteria)) {
    // Look up in specs directly or under nested "options"
    let specVal = specs[key];
    if (specVal === undefined && specs.options && typeof specs.options === "object") {
      specVal = (specs.options as Record<string, unknown>)[key];
    }
    if (specVal === undefined && specs.customization && typeof specs.customization === "object") {
      specVal = (specs.customization as Record<string, unknown>)[key];
    }

    if (specVal === undefined) {
      return false;
    }

    if (typeof criteriaVal === "boolean") {
      if (Boolean(specVal) !== criteriaVal) {
        return false;
      }
    } else if (typeof criteriaVal === "number") {
      if (Number(specVal) !== criteriaVal) {
        return false;
      }
    } else if (typeof criteriaVal === "string") {
      if (
        String(specVal).trim().toLowerCase() !==
        criteriaVal.trim().toLowerCase()
      ) {
        return false;
      }
    } else if (Array.isArray(criteriaVal)) {
      if (Array.isArray(specVal)) {
        const matchesAll = criteriaVal.every((c) =>
          specVal.some(
            (s) => String(s).toLowerCase() === String(c).toLowerCase(),
          ),
        );
        if (!matchesAll) return false;
      } else {
        const matchesAny = criteriaVal.some(
          (c) => String(c).toLowerCase() === String(specVal).toLowerCase(),
        );
        if (!matchesAny) return false;
      }
    }
  }

  return true;
}

/**
 * Extracts normalized checklist items from any supported checklist template representation.
 */
export function parseChecklistItems(
  template: unknown,
): QcChecklistItem[] {
  if (!template || typeof template !== "object") {
    return [];
  }
  if (Array.isArray(template)) {
    const parsed = z.array(qcChecklistItemSchema).safeParse(template);
    return parsed.success ? parsed.data : [];
  }
  const obj = template as Record<string, unknown>;
  if (Array.isArray(obj.items)) {
    const parsed = z.array(qcChecklistItemSchema).safeParse(obj.items);
    return parsed.success ? parsed.data : [];
  }
  return [];
}

/**
 * Extracts normalized checklist results from results JSON.
 */
export function parseChecklistResults(
  results: unknown,
): QcChecklistResultItem[] {
  if (!results || typeof results !== "object") {
    return [];
  }
  if (Array.isArray(results)) {
    const parsed = z.array(qcChecklistResultItemSchema).safeParse(results);
    return parsed.success ? parsed.data : [];
  }
  const obj = results as Record<string, unknown>;
  if (Array.isArray(obj.items)) {
    const parsed = z.array(qcChecklistResultItemSchema).safeParse(obj.items);
    return parsed.success ? parsed.data : [];
  }
  return [];
}

/**
 * Deterministically validates checklist inspection results against checklist template rules.
 * Enforces pass/fail, numeric tolerance boundaries, and role-based sign-offs.
 */
export function validateQcChecklistInspection(
  template: unknown,
  results: unknown,
  checkpointStatus: string,
  actorContext?: { actorUserId?: string; actorRole?: string },
): { valid: boolean; error?: string } {
  const items = parseChecklistItems(template);
  if (items.length === 0) {
    return { valid: true };
  }

  const resultItems = parseChecklistResults(results);
  const resultMap = new Map<string, QcChecklistResultItem>();
  for (const r of resultItems) {
    resultMap.set(r.itemId, r);
  }

  if (checkpointStatus === "PASSED") {
    for (const item of items) {
      const res = resultMap.get(item.id) ?? resultMap.get(item.code);

      if (item.required && !res) {
        return {
          valid: false,
          error: `Required QC checklist item "${item.label}" (${item.code}) has no recorded inspection result.`,
        };
      }

      if (!res) continue;

      if (res.status === "FAILED") {
        return {
          valid: false,
          error: `QC checklist item "${item.label}" (${item.code}) is marked FAILED. Checkpoint cannot be PASSED.`,
        };
      }

      if (item.itemType === "NUMERIC_MEASUREMENT") {
        if (typeof res.measuredValue !== "number") {
          if (item.required) {
            return {
              valid: false,
              error: `QC checklist item "${item.label}" requires a numeric measurement value.`,
            };
          }
        } else {
          const val = res.measuredValue;
          if (item.minValue !== undefined && val < item.minValue) {
            return {
              valid: false,
              error: `QC item "${item.label}" measurement (${val}${item.unit ? " " + item.unit : ""}) is below the minimum allowed tolerance (${item.minValue}${item.unit ? " " + item.unit : ""}).`,
            };
          }
          if (item.maxValue !== undefined && val > item.maxValue) {
            return {
              valid: false,
              error: `QC item "${item.label}" measurement (${val}${item.unit ? " " + item.unit : ""}) exceeds the maximum allowed tolerance (${item.maxValue}${item.unit ? " " + item.unit : ""}).`,
            };
          }
        }
      }

      if (item.itemType === "SIGN_OFF" && res.status !== "WAIVED") {
        if (item.required && !res.signedOffByUserId) {
          return {
            valid: false,
            error: `QC checklist item "${item.label}" requires an authorized inspector sign-off.`,
          };
        }
        if (item.requiredRole && actorContext?.actorRole) {
          const normalizedActorRole = actorContext.actorRole.trim().toLowerCase();
          const normalizedReqRole = item.requiredRole.trim().toLowerCase();
          const isPrivileged =
            normalizedActorRole === "owner" ||
            (normalizedActorRole === "admin" && normalizedReqRole !== "owner");
          if (!isPrivileged && normalizedActorRole !== normalizedReqRole) {
            return {
              valid: false,
              error: `QC checklist item "${item.label}" requires sign-off by role "${item.requiredRole}" (current role: "${actorContext.actorRole}").`,
            };
          }
        }
      }
    }
  }

  return { valid: true };
}
