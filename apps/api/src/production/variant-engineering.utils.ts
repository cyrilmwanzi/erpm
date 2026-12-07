import { BadRequestException, NotFoundException } from "@nestjs/common";
import {
  BomStatus,
  ItemStatus,
  ItemVariantKind,
  Prisma,
  RoutingStatus,
} from "@scace/db";

export interface VariantAttributeSelector {
  optionId?: string;
  optionCode?: string;
  optionValueId?: string;
  valueCode?: string;
}

function normalizeVariantCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export async function resolveVariantFromTemplateAttributesInTx(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    templateItemId: string;
    attributes: VariantAttributeSelector[];
  },
) {
  const { organizationId, templateItemId, attributes } = params;
  if (!attributes.length) {
    throw new BadRequestException(
      "At least one variant attribute selector is required to resolve a variant.",
    );
  }

  const template = await tx.item.findFirst({
    where: {
      id: templateItemId,
      organizationId,
      variantKind: ItemVariantKind.TEMPLATE,
    },
    select: { id: true, sku: true, name: true, status: true },
  });
  if (!template) {
    throw new NotFoundException("Product template was not found.");
  }
  if (template.status === ItemStatus.ARCHIVED) {
    throw new BadRequestException(
      `Product template "${template.sku}" is archived.`,
    );
  }

  const allOptions = await tx.variantOption.findMany({
    where: { organizationId },
    include: { values: true },
  });
  const byOptionId = new Map(allOptions.map((o) => [o.id, o]));
  const byOptionCode = new Map(allOptions.map((o) => [o.code, o]));
  const seenOptionIds = new Set<string>();
  const resolvedPairs: Array<{ optionId: string; optionValueId: string }> = [];

  for (const attr of attributes) {
    const opt = attr.optionId
      ? byOptionId.get(attr.optionId)
      : attr.optionCode
        ? byOptionCode.get(normalizeVariantCode(attr.optionCode))
        : undefined;
    if (!opt || !opt.isActive) {
      throw new BadRequestException(
        `Variant option "${attr.optionId ?? attr.optionCode ?? "unknown"}" was not found or is inactive.`,
      );
    }
    if (seenOptionIds.has(opt.id)) {
      throw new BadRequestException(
        `Duplicate option "${opt.code}" in variant attributes.`,
      );
    }
    seenOptionIds.add(opt.id);

    const val = attr.optionValueId
      ? opt.values.find((v) => v.id === attr.optionValueId)
      : attr.valueCode
        ? opt.values.find(
            (v) => v.code === normalizeVariantCode(attr.valueCode!),
          )
        : undefined;
    if (!val || !val.isActive) {
      throw new BadRequestException(
        `Option value "${attr.optionValueId ?? attr.valueCode ?? "unknown"}" was not found or is inactive for option "${opt.code}".`,
      );
    }

    resolvedPairs.push({ optionId: opt.id, optionValueId: val.id });
  }

  const variantKey = [...resolvedPairs]
    .sort((a, b) => a.optionId.localeCompare(b.optionId))
    .map((p) => `${p.optionId}:${p.optionValueId}`)
    .join("|");

  const variant = await tx.item.findFirst({
    where: {
      organizationId,
      parentItemId: templateItemId,
      variantKey,
      variantKind: ItemVariantKind.VARIANT,
    },
  });
  if (!variant) {
    throw new NotFoundException(
      `No variant found on template "${template.sku}" matching the provided attributes.`,
    );
  }
  if (variant.status === ItemStatus.ARCHIVED) {
    throw new BadRequestException(
      `Resolved variant SKU "${variant.sku}" is archived.`,
    );
  }

  return variant;
}

export const variantBomInclude = {
  item: {
    select: {
      id: true,
      sku: true,
      name: true,
      type: true,
      variantKind: true,
      parentItemId: true,
      unitOfMeasure: true,
    },
  },
  lines: {
    include: {
      componentItem: true,
      pack: {
        select: { id: true, code: true, name: true, unitsPerPack: true },
      },
    },
    orderBy: { lineNumber: "asc" as const },
  },
} satisfies Prisma.BillOfMaterialInclude;

export const variantRoutingInclude = {
  operations: {
    include: { workCenter: true },
    orderBy: { sequence: "asc" as const },
  },
} satisfies Prisma.RoutingInclude;

export type ResolvedVariantBom = Prisma.BillOfMaterialGetPayload<{
  include: typeof variantBomInclude;
}>;

export type ResolvedVariantRouting = Prisma.RoutingGetPayload<{
  include: typeof variantRoutingInclude;
}>;

export interface BomResolutionResult {
  bom: ResolvedVariantBom | null;
  sourceItemId: string | null;
  inheritedFromTemplate: boolean;
}

export interface RoutingResolutionResult {
  routing: ResolvedVariantRouting | null;
  sourceItemId: string | null;
  inheritedFromTemplate: boolean;
}

/**
 * Resolves a BOM for a producible item (STANDARD or VARIANT).
 * For VARIANT items, checks the variant's own BOM first and falls back to the
 * parent TEMPLATE's active default BOM if the variant has no BOM of its own.
 */
export async function resolveBomWithTemplateFallbackInTx(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    itemId: string;
    bomId?: string | null;
    useDefaultIfUnset?: boolean;
    includeBom?: boolean;
  },
): Promise<BomResolutionResult> {
  const { organizationId, itemId, bomId, useDefaultIfUnset = true } = params;

  const item = await tx.item.findFirst({
    where: { id: itemId, organizationId },
    select: {
      id: true,
      sku: true,
      variantKind: true,
      parentItemId: true,
    },
  });
  if (!item) {
    throw new NotFoundException("Catalog item was not found.");
  }

  const candidateItemIds = [item.id];
  if (item.variantKind === ItemVariantKind.VARIANT && item.parentItemId) {
    candidateItemIds.push(item.parentItemId);
  }

  if (bomId) {
    const explicitBom = await tx.billOfMaterial.findFirst({
      where: { id: bomId, organizationId },
      include: variantBomInclude,
    });
    if (!explicitBom) {
      throw new NotFoundException("Bill of materials was not found.");
    }
    if (explicitBom.status === BomStatus.OBSOLETE) {
      throw new BadRequestException(
        `BOM "${explicitBom.code}" v${explicitBom.version} is OBSOLETE.`,
      );
    }
    if (!candidateItemIds.includes(explicitBom.itemId)) {
      throw new BadRequestException(
        `Selected BOM "${explicitBom.code}" does not belong to item "${item.sku}" or its parent template.`,
      );
    }
    return {
      bom: explicitBom,
      sourceItemId: explicitBom.itemId,
      inheritedFromTemplate: explicitBom.itemId !== item.id,
    };
  }

  if (!useDefaultIfUnset) {
    return {
      bom: null,
      sourceItemId: null,
      inheritedFromTemplate: false,
    };
  }

  const ownBom = await tx.billOfMaterial.findFirst({
    where: {
      organizationId,
      itemId: item.id,
      status: BomStatus.ACTIVE,
    },
    include: variantBomInclude,
    orderBy: [{ isDefault: "desc" }, { version: "desc" }],
  });

  if (ownBom) {
    return {
      bom: ownBom,
      sourceItemId: ownBom.itemId,
      inheritedFromTemplate: false,
    };
  }

  if (item.variantKind === ItemVariantKind.VARIANT && item.parentItemId) {
    const templateBom = await tx.billOfMaterial.findFirst({
      where: {
        organizationId,
        itemId: item.parentItemId,
        status: BomStatus.ACTIVE,
      },
      include: variantBomInclude,
      orderBy: [{ isDefault: "desc" }, { version: "desc" }],
    });
    if (templateBom) {
      return {
        bom: templateBom,
        sourceItemId: templateBom.itemId,
        inheritedFromTemplate: true,
      };
    }
  }

  return {
    bom: null,
    sourceItemId: null,
    inheritedFromTemplate: false,
  };
}

/**
 * Resolves a Routing for a producible item (STANDARD or VARIANT).
 * For VARIANT items, checks the variant's own active routing first and falls back
 * to the parent TEMPLATE's active default routing if the variant has none.
 */
export async function resolveRoutingWithTemplateFallbackInTx(
  tx: Prisma.TransactionClient,
  params: {
    organizationId: string;
    itemId: string;
    routingId?: string | null;
    useDefaultIfUnset?: boolean;
  },
): Promise<RoutingResolutionResult> {
  const { organizationId, itemId, routingId, useDefaultIfUnset = true } = params;

  const item = await tx.item.findFirst({
    where: { id: itemId, organizationId },
    select: {
      id: true,
      sku: true,
      variantKind: true,
      parentItemId: true,
    },
  });
  if (!item) {
    throw new NotFoundException("Catalog item was not found.");
  }

  const candidateItemIds = [item.id];
  if (item.variantKind === ItemVariantKind.VARIANT && item.parentItemId) {
    candidateItemIds.push(item.parentItemId);
  }

  if (routingId) {
    const explicitRouting = await tx.routing.findFirst({
      where: { id: routingId, organizationId },
      include: variantRoutingInclude,
    });
    if (!explicitRouting) {
      throw new NotFoundException("Routing was not found.");
    }
    if (explicitRouting.status === RoutingStatus.OBSOLETE) {
      throw new BadRequestException(
        `Routing "${explicitRouting.code}" v${explicitRouting.version} is OBSOLETE.`,
      );
    }
    if (explicitRouting.itemId && !candidateItemIds.includes(explicitRouting.itemId)) {
      throw new BadRequestException(
        `Selected routing "${explicitRouting.code}" does not belong to item "${item.sku}" or its parent template.`,
      );
    }
    return {
      routing: explicitRouting,
      sourceItemId: explicitRouting.itemId,
      inheritedFromTemplate:
        Boolean(explicitRouting.itemId) && explicitRouting.itemId !== item.id,
    };
  }

  if (!useDefaultIfUnset) {
    return {
      routing: null,
      sourceItemId: null,
      inheritedFromTemplate: false,
    };
  }

  const ownRouting = await tx.routing.findFirst({
    where: {
      organizationId,
      itemId: item.id,
      status: RoutingStatus.ACTIVE,
    },
    include: variantRoutingInclude,
    orderBy: [{ isDefault: "desc" }, { version: "desc" }],
  });

  if (ownRouting) {
    return {
      routing: ownRouting,
      sourceItemId: ownRouting.itemId,
      inheritedFromTemplate: false,
    };
  }

  if (item.variantKind === ItemVariantKind.VARIANT && item.parentItemId) {
    const templateRouting = await tx.routing.findFirst({
      where: {
        organizationId,
        itemId: item.parentItemId,
        status: RoutingStatus.ACTIVE,
      },
      include: variantRoutingInclude,
      orderBy: [{ isDefault: "desc" }, { version: "desc" }],
    });
    if (templateRouting) {
      return {
        routing: templateRouting,
        sourceItemId: templateRouting.itemId,
        inheritedFromTemplate: true,
      };
    }
  }

  return {
    routing: null,
    sourceItemId: null,
    inheritedFromTemplate: false,
  };
}

export async function resolveEffectiveEngineeringSummaryInTx(
  tx: Prisma.TransactionClient,
  organizationId: string,
  itemId: string,
) {
  const [bomRes, routingRes] = await Promise.all([
    resolveBomWithTemplateFallbackInTx(tx, {
      organizationId,
      itemId,
      useDefaultIfUnset: true,
    }),
    resolveRoutingWithTemplateFallbackInTx(tx, {
      organizationId,
      itemId,
      useDefaultIfUnset: true,
    }),
  ]);

  return {
    bom: bomRes.bom
      ? {
          id: bomRes.bom.id,
          code: bomRes.bom.code,
          name: bomRes.bom.name,
          version: bomRes.bom.version,
          yieldQty: bomRes.bom.yieldQty,
          sourceItemId: bomRes.sourceItemId,
          inheritedFromTemplate: bomRes.inheritedFromTemplate,
          lineCount: bomRes.bom.lines.length,
        }
      : null,
    routing: routingRes.routing
      ? {
          id: routingRes.routing.id,
          code: routingRes.routing.code,
          name: routingRes.routing.name,
          version: routingRes.routing.version,
          sourceItemId: routingRes.sourceItemId,
          inheritedFromTemplate: routingRes.inheritedFromTemplate,
          operationCount: routingRes.routing.operations.length,
        }
      : null,
  };
}
