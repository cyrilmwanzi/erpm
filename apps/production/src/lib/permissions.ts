import type { RoleKey } from "@/src/types/scace";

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

export function getRolePermissions(roleKey?: RoleKey): RoleDefinition["permissions"] {
  return ROLE_DEFINITIONS[roleKey ?? "SUPERVISOR"].permissions;
}

export function inferRoleKeyFromTitle(title: string): RoleKey {
  const lower = title.toLowerCase();
  if (lower.includes("qa") || lower.includes("quality")) return "QA_MANAGER";
  if (lower.includes("planner") || lower.includes("schedule")) return "PLANNER";
  if (lower.includes("auditor") || lower.includes("read")) return "READ_ONLY";
  if (lower.includes("operator") || lower.includes("line baker")) return "OPERATOR";
  return "SUPERVISOR";
}
