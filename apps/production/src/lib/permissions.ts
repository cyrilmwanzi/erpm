import type { RoleKey, SessionUser } from "@/src/types/scace";

export interface RoleDefinition {
  key: RoleKey;
  label: string;
  shortLabel: string;
  description: string;
  permissions: {
    launchBatch: boolean;
    executeStation: boolean;
    signQa: boolean;
    editSpecs: boolean;
    manageInventory: boolean;
    dispatch: boolean;
    approveGovernance: boolean;
    editSettings: boolean;
    quarantineLot: boolean;
    overrideShortage: boolean;
  };
}

export const ROLE_DEFINITIONS: Record<RoleKey, RoleDefinition> = {
  SUPERVISOR: {
    key: "SUPERVISOR",
    label: "Production Supervisor",
    shortLabel: "Supervisor",
    description: "Full operational access across dispatch, batches, inventory, QA, and approvals.",
    permissions: {
      launchBatch: true,
      executeStation: true,
      signQa: true,
      editSpecs: true,
      manageInventory: true,
      dispatch: true,
      approveGovernance: true,
      editSettings: true,
      quarantineLot: true,
      overrideShortage: true,
    },
  },
  QA_MANAGER: {
    key: "QA_MANAGER",
    label: "QA & Food Safety Manager",
    shortLabel: "QA Manager",
    description: "Authorizes QA dispositions, lot quarantines, recalls, and governance approvals.",
    permissions: {
      launchBatch: false,
      executeStation: false,
      signQa: true,
      editSpecs: false,
      manageInventory: true,
      dispatch: false,
      approveGovernance: true,
      editSettings: false,
      quarantineLot: true,
      overrideShortage: false,
    },
  },
  PLANNER: {
    key: "PLANNER",
    label: "Production Planner",
    shortLabel: "Planner",
    description: "Schedules orders, launches batches, edits BOMs/recipes, and manages stock.",
    permissions: {
      launchBatch: true,
      executeStation: false,
      signQa: false,
      editSpecs: true,
      manageInventory: true,
      dispatch: true,
      approveGovernance: false,
      editSettings: false,
      quarantineLot: false,
      overrideShortage: false,
    },
  },
  OPERATOR: {
    key: "OPERATOR",
    label: "Line Operator / Baker",
    shortLabel: "Operator",
    description: "Executes floor tasks, logs damper vents/readings, and unloads to QA.",
    permissions: {
      launchBatch: false,
      executeStation: true,
      signQa: false,
      editSpecs: false,
      manageInventory: false,
      dispatch: false,
      approveGovernance: false,
      editSettings: false,
      quarantineLot: false,
      overrideShortage: false,
    },
  },
  READ_ONLY: {
    key: "READ_ONLY",
    label: "Auditor (Read-Only)",
    shortLabel: "Read-Only",
    description: "View records, run recall traces, and print compliance packets without edits.",
    permissions: {
      launchBatch: false,
      executeStation: false,
      signQa: false,
      editSpecs: false,
      manageInventory: false,
      dispatch: false,
      approveGovernance: false,
      editSettings: false,
      quarantineLot: false,
      overrideShortage: false,
    },
  },
};

export const ROLE_ORDER: RoleKey[] = [
  "SUPERVISOR",
  "QA_MANAGER",
  "PLANNER",
  "OPERATOR",
  "READ_ONLY",
];

function hasPerm(perms: Record<string, string[]> | undefined, resource: string, action: string): boolean {
  if (!perms) return false;
  const list = perms[resource];
  return Array.isArray(list) && list.includes(action);
}

/**
 * Resolves UI capability flags strictly from the server-returned permissions matrix
 * when present, falling back to the mapped role definition only for pure unit helpers.
 */
export function resolveUserPermissions(user?: Pick<SessionUser, "roleKey" | "permissions">): RoleDefinition["permissions"] {
  if (user?.permissions) {
    const p = user.permissions;
    return {
      launchBatch: hasPerm(p, "production", "create") || hasPerm(p, "production", "release"),
      executeStation: hasPerm(p, "production", "update") || hasPerm(p, "production", "consume"),
      signQa: hasPerm(p, "production", "qc"),
      editSpecs: hasPerm(p, "production", "create") || hasPerm(p, "production", "update"),
      manageInventory: hasPerm(p, "inventory", "adjust") || hasPerm(p, "inventory", "transfer"),
      dispatch: hasPerm(p, "deliveryRun", "dispatch") || hasPerm(p, "fulfillment", "update") || hasPerm(p, "production", "schedule"),
      approveGovernance: hasPerm(p, "workflow", "manage") || hasPerm(p, "inventory", "approveTransfer") || hasPerm(p, "workShift", "approve"),
      editSettings: hasPerm(p, "organizationSettings", "update"),
      quarantineLot: hasPerm(p, "inventory", "manageExpiry") || hasPerm(p, "inventory", "writeOff"),
      overrideShortage: hasPerm(p, "production", "release") && hasPerm(p, "inventory", "adjust"),
    };
  }
  return getRolePermissions(user?.roleKey);
}

export function getRolePermissions(roleKey?: RoleKey): RoleDefinition["permissions"] {
  return ROLE_DEFINITIONS[roleKey ?? "READ_ONLY"].permissions;
}

export function inferRoleKeyFromTitle(title: string): RoleKey {
  const lower = title.toLowerCase();
  if (lower.includes("owner") || lower.includes("admin") || lower.includes("manager") && !lower.includes("qa") && !lower.includes("quality")) {
    return "SUPERVISOR";
  }
  if (lower.includes("qa") || lower.includes("quality")) return "QA_MANAGER";
  if (lower.includes("planner") || lower.includes("schedule")) return "PLANNER";
  if (lower.includes("auditor") || lower.includes("viewer") || lower.includes("read")) return "READ_ONLY";
  if (lower.includes("operator") || lower.includes("line baker") || lower.includes("member") || lower.includes("staff")) {
    return "OPERATOR";
  }
  return "SUPERVISOR";
}

export function inferRoleKeyFromServerPermissions(
  role: string,
  perms?: Record<string, string[]>,
): RoleKey {
  const r = role.toLowerCase();
  if (r === "owner" || r === "admin") return "SUPERVISOR";
  if (r === "viewer" || r === "auditor") return "READ_ONLY";
  if (perms) {
    const canSettings = hasPerm(perms, "organizationSettings", "update");
    const canQc = hasPerm(perms, "production", "qc");
    const canCreateProd = hasPerm(perms, "production", "create");
    const canUpdateProd = hasPerm(perms, "production", "update");
    if (canSettings) return "SUPERVISOR";
    if (canQc && !canCreateProd) return "QA_MANAGER";
    if (canCreateProd) return "PLANNER";
    if (canUpdateProd) return "OPERATOR";
    return "READ_ONLY";
  }
  return inferRoleKeyFromTitle(role);
}
