import { AddonChargeScope, AddonSelectionMode } from "@scace/db";

export interface AddonOptionInput {
  code: string;
  name: string;
  description?: string | null;
  priceDeltaCents?: number;
  chargeScope?: AddonChargeScope;
  maxQuantity?: number;
  componentItemId?: string | null;
  componentPackId?: string | null;
  componentQuantity?: number;
  scrapBps?: number;
  operationSequence?: number | null;
  productionInstructions?: string | null;
  isDefault?: boolean;
  isActive?: boolean;
  sortOrder?: number;
  metadata?: Record<string, unknown> | null;
}

export interface CreateAddonGroupInput {
  code: string;
  name: string;
  description?: string | null;
  selectionMode?: AddonSelectionMode;
  minSelections?: number;
  maxSelections?: number | null;
  isRequired?: boolean;
  isActive?: boolean;
  sortOrder?: number;
  metadata?: Record<string, unknown> | null;
  options?: AddonOptionInput[];
}

export interface UpdateAddonGroupInput {
  name?: string;
  description?: string | null;
  selectionMode?: AddonSelectionMode;
  minSelections?: number;
  maxSelections?: number | null;
  isRequired?: boolean;
  isActive?: boolean;
  sortOrder?: number;
  metadata?: Record<string, unknown> | null;
}

export interface UpdateAddonOptionInput {
  name?: string;
  description?: string | null;
  priceDeltaCents?: number;
  chargeScope?: AddonChargeScope;
  maxQuantity?: number;
  componentItemId?: string | null;
  componentPackId?: string | null;
  componentQuantity?: number;
  scrapBps?: number;
  operationSequence?: number | null;
  productionInstructions?: string | null;
  isDefault?: boolean;
  isActive?: boolean;
  sortOrder?: number;
  metadata?: Record<string, unknown> | null;
}

export interface ListAddonGroupsQuery {
  isActive?: boolean;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface ItemAddonOptionOverrideInput {
  addonOptionId: string;
  isEnabled?: boolean;
  isDefaultOverride?: boolean | null;
  priceDeltaCentsOverride?: number | null;
  chargeScopeOverride?: AddonChargeScope | null;
  maxQuantityOverride?: number | null;
  componentQuantityOverride?: number | null;
  productionInstructionsOverride?: string | null;
  sortOrderOverride?: number | null;
}

export interface ItemAddonGroupBindingInput {
  addonGroupId: string;
  isEnabled?: boolean;
  isRequiredOverride?: boolean | null;
  selectionModeOverride?: AddonSelectionMode | null;
  minSelectionsOverride?: number | null;
  maxSelectionsOverride?: number | null;
  includedFreeSelections?: number;
  sortOrder?: number;
  metadata?: Record<string, unknown> | null;
  optionOverrides?: ItemAddonOptionOverrideInput[];
}

export interface AddonSelectionInput {
  addonOptionId?: string;
  addonGroupId?: string;
  groupCode?: string;
  optionCode?: string;
  quantity?: number;
  customNote?: string | null;
}

export interface EffectiveAddonOption {
  id: string;
  addonGroupId: string;
  code: string;
  name: string;
  description: string | null;
  priceDeltaCents: number;
  chargeScope: AddonChargeScope;
  maxQuantity: number;
  componentItemId: string | null;
  componentItem: {
    id: string;
    sku: string;
    name: string;
    type: string;
    unitOfMeasure: string;
    trackInventory: boolean;
  } | null;
  componentPackId: string | null;
  componentPack: {
    id: string;
    code: string;
    name: string;
    unitsPerPack: number;
  } | null;
  componentQuantity: number;
  unitsPerComponentPack: number;
  componentBaseQtyPerSelection: number;
  scrapBps: number;
  operationSequence: number | null;
  productionInstructions: string | null;
  isDefault: boolean;
  isEnabled: boolean;
  sortOrder: number;
  hasItemOverride: boolean;
}

export interface EffectiveAddonGroup {
  id: string;
  code: string;
  name: string;
  description: string | null;
  selectionMode: AddonSelectionMode;
  minSelections: number;
  maxSelections: number | null;
  isRequired: boolean;
  includedFreeSelections: number;
  sortOrder: number;
  isEnabled: boolean;
  inheritedFromTemplate: boolean;
  hasItemBindingOverride: boolean;
  options: EffectiveAddonOption[];
}

export interface ResolvedSelectedAddon {
  addonGroupId: string;
  addonOptionId: string;
  groupCode: string;
  groupName: string;
  optionCode: string;
  optionName: string;
  quantity: number;
  freeQuantity: number;
  billableQuantity: number;
  chargeScope: AddonChargeScope;
  optionPriceDeltaCents: number;
  unitPriceDeltaCents: number;
  totalPriceDeltaCents: number;
  componentItemId: string | null;
  componentItemSku: string | null;
  componentItemName: string | null;
  componentPackId: string | null;
  componentBaseQtyPerUnit: number;
  totalComponentBaseQty: number;
  scrapBps: number;
  scrapAllowanceQty: number;
  totalRequiredBaseQty: number;
  operationSequence: number | null;
  productionInstructions: string | null;
}

export interface ResolvedAddonSelectionsResult {
  selectedAddons: ResolvedSelectedAddon[];
  addonsTotalCents: number;
  perUnitAddonsCents: number;
  flatPerLineAddonsCents: number;
  componentRequirements: Array<{
    componentItemId: string;
    sku: string;
    name: string;
    componentPackId: string | null;
    netRequiredBaseQty: number;
    scrapAllowanceQty: number;
    grossRequiredBaseQty: number;
    operationSequence: number | null;
    sourceOptionCodes: string[];
  }>;
  productionInstructionsSummary: string | null;
}
