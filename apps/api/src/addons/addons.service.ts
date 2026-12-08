import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  AddonChargeScope,
  AddonSelectionMode,
  ItemStatus,
  ItemType,
  ItemVariantKind,
  OrganizationContext,
  Prisma,
} from "@scace/db";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import type {
  AddonOptionInput,
  AddonSelectionInput,
  CreateAddonGroupInput,
  EffectiveAddonGroup,
  EffectiveAddonOption,
  ItemAddonGroupBindingInput,
  ListAddonGroupsQuery,
  ResolvedAddonSelectionsResult,
  ResolvedSelectedAddon,
  UpdateAddonGroupInput,
  UpdateAddonOptionInput,
} from "./addons.types.js";

function normalizeCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function toNullableJsonInput(
  value: Record<string, unknown> | null | undefined,
): Prisma.NullableJsonNullValueInput | Prisma.InputJsonValue | undefined {
  if (value === undefined) return undefined;
  if (value === null) return Prisma.DbNull;
  return value as Prisma.InputJsonValue;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

const addonGroupInclude = {
  options: {
    orderBy: [{ sortOrder: "asc" as const }, { code: "asc" as const }],
    include: {
      componentItem: {
        select: {
          id: true,
          sku: true,
          name: true,
          type: true,
          unitOfMeasure: true,
          trackInventory: true,
          variantKind: true,
        },
      },
      componentPack: {
        select: {
          id: true,
          code: true,
          name: true,
          unitsPerPack: true,
        },
      },
    },
  },
  _count: {
    select: { itemBindings: true },
  },
} satisfies Prisma.AddonGroupInclude;

const itemBindingInclude = {
  addonGroup: {
    include: addonGroupInclude,
  },
  optionOverrides: {
    include: {
      addonOption: {
        select: { id: true, code: true, name: true },
      },
    },
  },
} satisfies Prisma.ItemAddonGroupInclude;

type ItemBindingRecord = Prisma.ItemAddonGroupGetPayload<{
  include: typeof itemBindingInclude;
}>;

@Injectable()
export class AddonsService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
  ) {}

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId();
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new BadRequestException("Active organization context mismatch.");
    }
    return tenant.organizationId;
  }

  private async validateComponentReferenceInTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    componentItemId?: string | null,
    componentPackId?: string | null,
  ) {
    if (!componentItemId) {
      if (componentPackId) {
        throw new BadRequestException(
          "componentPackId requires a componentItemId.",
        );
      }
      return;
    }

    const item = await tx.item.findFirst({
      where: { id: componentItemId, organizationId },
      select: {
        id: true,
        sku: true,
        type: true,
        status: true,
        variantKind: true,
      },
    });
    if (!item) {
      throw new NotFoundException("Linked addon component item was not found.");
    }
    if (item.status === ItemStatus.ARCHIVED) {
      throw new BadRequestException(
        `Addon component item "${item.sku}" is archived.`,
      );
    }
    if (item.variantKind === ItemVariantKind.TEMPLATE) {
      throw new BadRequestException(
        `Addon component "${item.sku}" is a product template; link a concrete SKU or variant.`,
      );
    }
    if (item.type === ItemType.SERVICE) {
      throw new BadRequestException(
        `Addon component "${item.sku}" is a SERVICE item and cannot be reserved from inventory.`,
      );
    }

    if (componentPackId) {
      const pack = await tx.itemPack.findFirst({
        where: {
          id: componentPackId,
          organizationId,
          itemId: componentItemId,
          isActive: true,
        },
        select: { id: true },
      });
      if (!pack) {
        throw new BadRequestException(
          `Component pack "${componentPackId}" was not found or is inactive for item "${item.sku}".`,
        );
      }
    }
  }

  private validateGroupBounds(params: {
    selectionMode: AddonSelectionMode;
    minSelections: number;
    maxSelections: number | null;
    isRequired: boolean;
  }) {
    if (params.minSelections < 0) {
      throw new BadRequestException("minSelections cannot be negative.");
    }
    if (
      params.maxSelections !== null &&
      params.maxSelections < params.minSelections
    ) {
      throw new BadRequestException(
        "maxSelections cannot be less than minSelections.",
      );
    }
    if (
      params.selectionMode === AddonSelectionMode.SINGLE &&
      params.maxSelections !== null &&
      params.maxSelections > 1
    ) {
      throw new BadRequestException(
        "SINGLE selection mode cannot have maxSelections greater than 1.",
      );
    }
    if (
      params.isRequired &&
      params.maxSelections !== null &&
      params.maxSelections < 1
    ) {
      throw new BadRequestException(
        "Required addon group must allow at least 1 selection.",
      );
    }
  }

  // ==========================================
  // Reusable Addon Group & Option Catalog
  // ==========================================

  async createGroup(
    tenant: AuthenticatedOrganization,
    input: CreateAddonGroupInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const code = normalizeCode(input.code);
    if (!code) {
      throw new BadRequestException(
        "Addon group code must contain alphanumeric characters.",
      );
    }

    const selectionMode = input.selectionMode ?? AddonSelectionMode.MULTIPLE;
    const isRequired = input.isRequired ?? false;
    const minSelections = input.minSelections ?? (isRequired ? 1 : 0);
    const maxSelections =
      input.maxSelections !== undefined
        ? input.maxSelections
        : selectionMode === AddonSelectionMode.SINGLE
          ? 1
          : null;

    this.validateGroupBounds({
      selectionMode,
      minSelections,
      maxSelections,
      isRequired,
    });

    const options = input.options ?? [];
    const seenOptionCodes = new Set<string>();
    const preparedOptions: Array<{
      code: string;
      raw: AddonOptionInput;
    }> = options.map((opt) => {
      const optCode = normalizeCode(opt.code);
      if (!optCode) {
        throw new BadRequestException(
          `Addon option code "${opt.code}" must contain alphanumeric characters.`,
        );
      }
      if (seenOptionCodes.has(optCode)) {
        throw new BadRequestException(
          `Duplicate addon option code "${optCode}" in request.`,
        );
      }
      seenOptionCodes.add(optCode);
      return { code: optCode, raw: opt };
    });

    try {
      return await this.prismaService.raw.$transaction(async (tx) => {
        for (const opt of preparedOptions) {
          await this.validateComponentReferenceInTx(
            tx,
            organizationId,
            opt.raw.componentItemId,
            opt.raw.componentPackId,
          );
        }

        const group = await tx.addonGroup.create({
          data: {
            organizationId,
            code,
            name: input.name.trim(),
            description: input.description?.trim() ?? null,
            selectionMode,
            minSelections,
            maxSelections,
            isRequired,
            isActive: input.isActive ?? true,
            sortOrder: input.sortOrder ?? 0,
            metadata: toNullableJsonInput(input.metadata),
            createdByUserId: tenant.userId,
            updatedByUserId: tenant.userId,
            ...(preparedOptions.length > 0
              ? {
                  options: {
                    create: preparedOptions.map((item, idx) => ({
                      organizationId,
                      code: item.code,
                      name: item.raw.name.trim(),
                      description: item.raw.description?.trim() ?? null,
                      priceDeltaCents: item.raw.priceDeltaCents ?? 0,
                      chargeScope:
                        item.raw.chargeScope ?? AddonChargeScope.PER_UNIT,
                      maxQuantity: item.raw.maxQuantity ?? 1,
                      componentItemId: item.raw.componentItemId ?? null,
                      componentPackId: item.raw.componentPackId ?? null,
                      componentQuantity: item.raw.componentQuantity ?? 1,
                      scrapBps: item.raw.scrapBps ?? 0,
                      operationSequence: item.raw.operationSequence ?? null,
                      productionInstructions:
                        item.raw.productionInstructions?.trim() ?? null,
                      isDefault: item.raw.isDefault ?? false,
                      isActive: item.raw.isActive ?? true,
                      sortOrder: item.raw.sortOrder ?? idx,
                      metadata: toNullableJsonInput(item.raw.metadata),
                    })),
                  },
                }
              : {}),
          },
          include: addonGroupInclude,
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: tenant.userId,
            action: "addon_group.created",
            resourceType: "AddonGroup",
            resourceId: group.id,
            metadata: {
              code: group.code,
              name: group.name,
              optionCount: group.options.length,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return group;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Addon group code "${code}" already exists in this organization.`,
        );
      }
      throw error;
    }
  }

  async listGroups(
    tenant: AuthenticatedOrganization,
    query: ListAddonGroupsQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const records = await this.prismaService.scoped.addonGroup.findMany({
      where: {
        organizationId,
        ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
        ...(search
          ? {
              OR: [
                { code: { contains: search, mode: "insensitive" } },
                { name: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: addonGroupInclude,
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }, { id: "asc" }],
    });

    const hasMore = records.length > take;
    const groups = hasMore ? records.slice(0, take) : records;
    const nextCursor = hasMore ? (groups[groups.length - 1]?.id ?? null) : null;

    return { organizationId, groups, nextCursor };
  }

  async getGroup(tenant: AuthenticatedOrganization, groupId: string) {
    this.resolveVerifiedOrganizationId(tenant);
    const group = await this.prismaService.scoped.addonGroup.findUnique({
      where: { id: groupId },
      include: addonGroupInclude,
    });
    if (!group) {
      throw new NotFoundException("Addon group was not found.");
    }
    return group;
  }

  async updateGroup(
    tenant: AuthenticatedOrganization,
    groupId: string,
    input: UpdateAddonGroupInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.addonGroup.findFirst({
        where: { id: groupId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Addon group was not found.");
      }

      const nextSelectionMode = input.selectionMode ?? existing.selectionMode;
      const nextIsRequired = input.isRequired ?? existing.isRequired;
      const nextMin = input.minSelections ?? existing.minSelections;
      const nextMax =
        input.maxSelections !== undefined
          ? input.maxSelections
          : existing.maxSelections;

      this.validateGroupBounds({
        selectionMode: nextSelectionMode,
        minSelections: nextMin,
        maxSelections: nextMax,
        isRequired: nextIsRequired,
      });

      const updated = await tx.addonGroup.update({
        where: { id: groupId },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.description !== undefined
            ? { description: input.description?.trim() ?? null }
            : {}),
          selectionMode: nextSelectionMode,
          minSelections: nextMin,
          maxSelections: nextMax,
          isRequired: nextIsRequired,
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          ...(input.metadata !== undefined
            ? { metadata: toNullableJsonInput(input.metadata) }
            : {}),
          updatedByUserId: tenant.userId,
        },
        include: addonGroupInclude,
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "addon_group.updated",
          resourceType: "AddonGroup",
          resourceId: groupId,
          metadata: { code: updated.code } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async deleteGroup(
    tenant: AuthenticatedOrganization,
    groupId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.addonGroup.findFirst({
        where: { id: groupId, organizationId },
        include: {
          _count: {
            select: { itemBindings: true },
          },
        },
      });
      if (!existing) {
        throw new NotFoundException("Addon group was not found.");
      }

      if (existing._count.itemBindings > 0) {
        throw new BadRequestException(
          `Cannot delete addon group "${existing.name}" because it is currently attached to ${existing._count.itemBindings} product(s). Remove the bindings first.`,
        );
      }

      await tx.addonGroup.delete({
        where: { id: groupId },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "addon_group.deleted",
          resourceType: "AddonGroup",
          resourceId: groupId,
          metadata: {
            code: existing.code,
            name: existing.name,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return { success: true, deletedGroupId: groupId };
    });
  }

  async addOption(
    tenant: AuthenticatedOrganization,
    groupId: string,
    input: AddonOptionInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const code = normalizeCode(input.code);
    if (!code) {
      throw new BadRequestException(
        "Addon option code must contain alphanumeric characters.",
      );
    }

    try {
      return await this.prismaService.raw.$transaction(async (tx) => {
        const group = await tx.addonGroup.findFirst({
          where: { id: groupId, organizationId },
        });
        if (!group) {
          throw new NotFoundException("Addon group was not found.");
        }

        await this.validateComponentReferenceInTx(
          tx,
          organizationId,
          input.componentItemId,
          input.componentPackId,
        );

        const option = await tx.addonOption.create({
          data: {
            organizationId,
            addonGroupId: groupId,
            code,
            name: input.name.trim(),
            description: input.description?.trim() ?? null,
            priceDeltaCents: input.priceDeltaCents ?? 0,
            chargeScope: input.chargeScope ?? AddonChargeScope.PER_UNIT,
            maxQuantity: input.maxQuantity ?? 1,
            componentItemId: input.componentItemId ?? null,
            componentPackId: input.componentPackId ?? null,
            componentQuantity: input.componentQuantity ?? 1,
            scrapBps: input.scrapBps ?? 0,
            operationSequence: input.operationSequence ?? null,
            productionInstructions: input.productionInstructions?.trim() ?? null,
            isDefault: input.isDefault ?? false,
            isActive: input.isActive ?? true,
            sortOrder: input.sortOrder ?? 0,
            metadata: toNullableJsonInput(input.metadata),
          },
          include: addonGroupInclude.options.include,
        });

        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: tenant.userId,
            action: "addon_option.created",
            resourceType: "AddonOption",
            resourceId: option.id,
            metadata: {
              groupId,
              groupCode: group.code,
              code: option.code,
            } as Prisma.InputJsonValue,
            ipAddress: ipAddress ?? null,
          },
        });

        return option;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Addon option code "${code}" already exists in this group.`,
        );
      }
      throw error;
    }
  }

  async updateOption(
    tenant: AuthenticatedOrganization,
    groupId: string,
    optionId: string,
    input: UpdateAddonOptionInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.addonOption.findFirst({
        where: { id: optionId, addonGroupId: groupId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Addon option was not found.");
      }

      const nextComponentItemId =
        input.componentItemId !== undefined
          ? input.componentItemId
          : existing.componentItemId;
      const nextComponentPackId =
        input.componentPackId !== undefined
          ? input.componentPackId
          : input.componentItemId === null
            ? null
            : existing.componentPackId;

      if (
        input.componentItemId !== undefined ||
        input.componentPackId !== undefined
      ) {
        await this.validateComponentReferenceInTx(
          tx,
          organizationId,
          nextComponentItemId,
          nextComponentPackId,
        );
      }

      const updated = await tx.addonOption.update({
        where: { id: optionId },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.description !== undefined
            ? { description: input.description?.trim() ?? null }
            : {}),
          ...(input.priceDeltaCents !== undefined
            ? { priceDeltaCents: input.priceDeltaCents }
            : {}),
          ...(input.chargeScope !== undefined
            ? { chargeScope: input.chargeScope }
            : {}),
          ...(input.maxQuantity !== undefined
            ? { maxQuantity: input.maxQuantity }
            : {}),
          componentItemId: nextComponentItemId,
          componentPackId: nextComponentPackId,
          ...(input.componentQuantity !== undefined
            ? { componentQuantity: input.componentQuantity }
            : {}),
          ...(input.scrapBps !== undefined ? { scrapBps: input.scrapBps } : {}),
          ...(input.operationSequence !== undefined
            ? { operationSequence: input.operationSequence }
            : {}),
          ...(input.productionInstructions !== undefined
            ? {
                productionInstructions:
                  input.productionInstructions?.trim() ?? null,
              }
            : {}),
          ...(input.isDefault !== undefined
            ? { isDefault: input.isDefault }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
          ...(input.metadata !== undefined
            ? { metadata: toNullableJsonInput(input.metadata) }
            : {}),
        },
        include: addonGroupInclude.options.include,
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "addon_option.updated",
          resourceType: "AddonOption",
          resourceId: optionId,
          metadata: { groupId, code: updated.code } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async deleteOption(
    tenant: AuthenticatedOrganization,
    groupId: string,
    optionId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.addonOption.findFirst({
        where: { id: optionId, addonGroupId: groupId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Addon option was not found.");
      }

      const [orderUsage, batchUsage] = await Promise.all([
        tx.orderLineAddon.count({
          where: { organizationId, addonOptionId: optionId },
        }),
        tx.productionBatchAddon.count({
          where: { organizationId, addonOptionId: optionId },
        }),
      ]);

      if (orderUsage + batchUsage > 0) {
        const deactivated = await tx.addonOption.update({
          where: { id: optionId },
          data: { isActive: false },
        });
        return { deleted: false, deactivated: true, option: deactivated };
      }

      await tx.addonOption.delete({ where: { id: optionId } });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "addon_option.deleted",
          resourceType: "AddonOption",
          resourceId: optionId,
          metadata: { groupId, code: existing.code } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return { deleted: true, deactivated: false, optionId };
    });
  }

  // ==========================================
  // Per-Product & Per-Variant Addon Binding + Customization
  // ==========================================

  private async upsertSingleBindingInTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    itemId: string,
    binding: ItemAddonGroupBindingInput,
    sortFallback: number,
  ) {
    const group = await tx.addonGroup.findFirst({
      where: { id: binding.addonGroupId, organizationId },
      include: { options: true },
    });
    if (!group) {
      throw new NotFoundException(
        `Addon group "${binding.addonGroupId}" was not found.`,
      );
    }

    for (const opt of group.options) {
      if (opt.componentItemId === itemId) {
        throw new BadRequestException(
          `Addon option "${opt.code}" links to item "${itemId}" itself, which would create a self-referential material loop.`,
        );
      }
    }

    const effectiveSelectionMode =
      binding.selectionModeOverride ?? group.selectionMode;
    const effectiveIsRequired =
      binding.isRequiredOverride ?? group.isRequired;
    const effectiveMin =
      binding.minSelectionsOverride ?? group.minSelections;
    const effectiveMax =
      binding.maxSelectionsOverride !== undefined
        ? binding.maxSelectionsOverride
        : group.maxSelections;

    this.validateGroupBounds({
      selectionMode: effectiveSelectionMode,
      minSelections: effectiveMin,
      maxSelections: effectiveMax,
      isRequired: effectiveIsRequired,
    });

    const optionIdsInGroup = new Set(group.options.map((o) => o.id));
    const overrides = binding.optionOverrides ?? [];
    const seenOptIds = new Set<string>();
    for (const ov of overrides) {
      if (seenOptIds.has(ov.addonOptionId)) {
        throw new BadRequestException(
          `Duplicate option override for addonOptionId "${ov.addonOptionId}".`,
        );
      }
      seenOptIds.add(ov.addonOptionId);
      if (!optionIdsInGroup.has(ov.addonOptionId)) {
        throw new BadRequestException(
          `Addon option "${ov.addonOptionId}" does not belong to addon group "${group.code}".`,
        );
      }
    }

    const existing = await tx.itemAddonGroup.findFirst({
      where: { organizationId, itemId, addonGroupId: group.id },
    });

    const itemAddonGroup = existing
      ? await tx.itemAddonGroup.update({
          where: { id: existing.id },
          data: {
            isEnabled: binding.isEnabled ?? true,
            isRequiredOverride:
              binding.isRequiredOverride !== undefined
                ? binding.isRequiredOverride
                : null,
            selectionModeOverride:
              binding.selectionModeOverride !== undefined
                ? binding.selectionModeOverride
                : null,
            minSelectionsOverride:
              binding.minSelectionsOverride !== undefined
                ? binding.minSelectionsOverride
                : null,
            maxSelectionsOverride:
              binding.maxSelectionsOverride !== undefined
                ? binding.maxSelectionsOverride
                : null,
            includedFreeSelections: binding.includedFreeSelections ?? 0,
            sortOrder: binding.sortOrder ?? sortFallback,
            metadata: toNullableJsonInput(binding.metadata),
          },
        })
      : await tx.itemAddonGroup.create({
          data: {
            organizationId,
            itemId,
            addonGroupId: group.id,
            isEnabled: binding.isEnabled ?? true,
            isRequiredOverride: binding.isRequiredOverride ?? null,
            selectionModeOverride: binding.selectionModeOverride ?? null,
            minSelectionsOverride: binding.minSelectionsOverride ?? null,
            maxSelectionsOverride: binding.maxSelectionsOverride ?? null,
            includedFreeSelections: binding.includedFreeSelections ?? 0,
            sortOrder: binding.sortOrder ?? sortFallback,
            metadata: toNullableJsonInput(binding.metadata),
          },
        });

    await tx.itemAddonOptionOverride.deleteMany({
      where: { organizationId, itemAddonGroupId: itemAddonGroup.id },
    });

    if (overrides.length > 0) {
      await tx.itemAddonOptionOverride.createMany({
        data: overrides.map((ov) => ({
          organizationId,
          itemAddonGroupId: itemAddonGroup.id,
          addonOptionId: ov.addonOptionId,
          isEnabled: ov.isEnabled ?? true,
          isDefaultOverride: ov.isDefaultOverride ?? null,
          priceDeltaCentsOverride: ov.priceDeltaCentsOverride ?? null,
          chargeScopeOverride: ov.chargeScopeOverride ?? null,
          maxQuantityOverride: ov.maxQuantityOverride ?? null,
          componentQuantityOverride: ov.componentQuantityOverride ?? null,
          productionInstructionsOverride:
            ov.productionInstructionsOverride !== undefined
              ? (ov.productionInstructionsOverride?.trim() ?? null)
              : null,
          sortOrderOverride: ov.sortOrderOverride ?? null,
        })),
      });
    }

    return itemAddonGroup.id;
  }

  async setItemAddonGroups(
    tenant: AuthenticatedOrganization,
    itemId: string,
    bindings: ItemAddonGroupBindingInput[],
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const seenGroupIds = new Set<string>();
    for (const b of bindings) {
      if (seenGroupIds.has(b.addonGroupId)) {
        throw new BadRequestException(
          `Duplicate addonGroupId "${b.addonGroupId}" in request.`,
        );
      }
      seenGroupIds.add(b.addonGroupId);
    }

    return this.prismaService.raw.$transaction(async (tx) => {
      const item = await tx.item.findFirst({
        where: { id: itemId, organizationId },
        select: { id: true, sku: true, status: true },
      });
      if (!item) {
        throw new NotFoundException("Catalog item was not found.");
      }
      if (item.status === ItemStatus.ARCHIVED) {
        throw new BadRequestException(
          "Cannot configure addons on an archived catalog item.",
        );
      }

      const keepGroupIds = Array.from(seenGroupIds);
      await tx.itemAddonGroup.deleteMany({
        where: {
          organizationId,
          itemId,
          ...(keepGroupIds.length > 0
            ? { addonGroupId: { notIn: keepGroupIds } }
            : {}),
        },
      });

      for (let idx = 0; idx < bindings.length; idx++) {
        await this.upsertSingleBindingInTx(
          tx,
          organizationId,
          itemId,
          bindings[idx]!,
          idx,
        );
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "item.addons_configured",
          resourceType: "Item",
          resourceId: itemId,
          metadata: {
            sku: item.sku,
            addonGroupIds: keepGroupIds,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      const effective = await this.resolveEffectiveAddonsForItemInTx(
        tx,
        organizationId,
        itemId,
        { includeDisabled: true },
      );

      return {
        organizationId,
        itemId,
        addonGroups: effective,
      };
    });
  }

  async upsertItemAddonGroup(
    tenant: AuthenticatedOrganization,
    itemId: string,
    binding: ItemAddonGroupBindingInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    return this.prismaService.raw.$transaction(async (tx) => {
      const item = await tx.item.findFirst({
        where: { id: itemId, organizationId },
        select: { id: true, sku: true, status: true },
      });
      if (!item) {
        throw new NotFoundException("Catalog item was not found.");
      }
      if (item.status === ItemStatus.ARCHIVED) {
        throw new BadRequestException(
          "Cannot configure addons on an archived catalog item.",
        );
      }

      await this.upsertSingleBindingInTx(tx, organizationId, itemId, binding, 0);

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "item.addon_group_upserted",
          resourceType: "Item",
          resourceId: itemId,
          metadata: {
            sku: item.sku,
            addonGroupId: binding.addonGroupId,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      const effective = await this.resolveEffectiveAddonsForItemInTx(
        tx,
        organizationId,
        itemId,
        { includeDisabled: true },
      );

      return {
        organizationId,
        itemId,
        addonGroups: effective,
      };
    });
  }

  async removeItemAddonGroup(
    tenant: AuthenticatedOrganization,
    itemId: string,
    groupId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    return this.prismaService.raw.$transaction(async (tx) => {
      const deleted = await tx.itemAddonGroup.deleteMany({
        where: { organizationId, itemId, addonGroupId: groupId },
      });
      if (deleted.count === 0) {
        throw new NotFoundException(
          "Item addon group binding was not found on this item.",
        );
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "item.addon_group_removed",
          resourceType: "Item",
          resourceId: itemId,
          metadata: { addonGroupId: groupId } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return { removed: true, itemId, addonGroupId: groupId };
    });
  }

  async getEffectiveItemAddons(
    tenant: AuthenticatedOrganization,
    itemId: string,
    includeDisabled = false,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const addonGroups = await this.resolveEffectiveAddonsForItemInTx(
        tx,
        organizationId,
        itemId,
        { includeDisabled },
      );
      return {
        organizationId,
        itemId,
        addonGroups,
      };
    });
  }

  // ==========================================
  // Effective Addon Inheritance & Pricing Resolution
  // ==========================================

  async resolveEffectiveAddonsForItemInTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    itemId: string,
    options?: { includeDisabled?: boolean },
  ): Promise<EffectiveAddonGroup[]> {
    const item = await tx.item.findFirst({
      where: { id: itemId, organizationId },
      select: { id: true, variantKind: true, parentItemId: true },
    });
    if (!item) {
      throw new NotFoundException("Catalog item was not found.");
    }

    const itemBindings = await tx.itemAddonGroup.findMany({
      where: { organizationId, itemId },
      include: itemBindingInclude,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    const parentBindings =
      item.variantKind === ItemVariantKind.VARIANT && item.parentItemId
        ? await tx.itemAddonGroup.findMany({
            where: { organizationId, itemId: item.parentItemId },
            include: itemBindingInclude,
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          })
        : [];

    const parentByGroupId = new Map<string, ItemBindingRecord>(
      parentBindings.map((b) => [b.addonGroupId, b]),
    );
    const ownByGroupId = new Map<string, ItemBindingRecord>(
      itemBindings.map((b) => [b.addonGroupId, b]),
    );

    const orderedGroupIds: string[] = [];
    for (const pb of parentBindings) {
      if (!orderedGroupIds.includes(pb.addonGroupId)) {
        orderedGroupIds.push(pb.addonGroupId);
      }
    }
    for (const ob of itemBindings) {
      if (!orderedGroupIds.includes(ob.addonGroupId)) {
        orderedGroupIds.push(ob.addonGroupId);
      }
    }

    const effectiveGroups: EffectiveAddonGroup[] = [];

    for (const groupId of orderedGroupIds) {
      const parentBinding = parentByGroupId.get(groupId);
      const ownBinding = ownByGroupId.get(groupId);
      const primary = ownBinding ?? parentBinding;
      if (!primary) continue;

      const group = primary.addonGroup;
      const groupIsEnabled =
        group.isActive && (ownBinding ? ownBinding.isEnabled : (parentBinding?.isEnabled ?? true));

      if (!options?.includeDisabled && !groupIsEnabled) {
        continue;
      }

      const parentOverrides = new Map(
        (parentBinding?.optionOverrides ?? []).map((ov) => [ov.addonOptionId, ov]),
      );
      const ownOverrides = new Map(
        (ownBinding?.optionOverrides ?? []).map((ov) => [ov.addonOptionId, ov]),
      );

      const effectiveOptions: EffectiveAddonOption[] = [];
      for (const opt of group.options) {
        const pOv = parentOverrides.get(opt.id);
        const oOv = ownOverrides.get(opt.id);
        const optEnabled =
          groupIsEnabled &&
          opt.isActive &&
          (oOv ? oOv.isEnabled : (pOv?.isEnabled ?? true));

        if (!options?.includeDisabled && !optEnabled) {
          continue;
        }

        const effectiveComponentQty =
          oOv?.componentQuantityOverride ??
          pOv?.componentQuantityOverride ??
          opt.componentQuantity;
        const unitsPerPack = opt.componentPack?.unitsPerPack ?? 1;

        effectiveOptions.push({
          id: opt.id,
          addonGroupId: group.id,
          code: opt.code,
          name: opt.name,
          description: opt.description,
          priceDeltaCents:
            oOv?.priceDeltaCentsOverride ??
            pOv?.priceDeltaCentsOverride ??
            opt.priceDeltaCents,
          chargeScope:
            oOv?.chargeScopeOverride ??
            pOv?.chargeScopeOverride ??
            opt.chargeScope,
          maxQuantity:
            oOv?.maxQuantityOverride ??
            pOv?.maxQuantityOverride ??
            opt.maxQuantity,
          componentItemId: opt.componentItemId,
          componentItem: opt.componentItem
            ? {
                id: opt.componentItem.id,
                sku: opt.componentItem.sku,
                name: opt.componentItem.name,
                type: opt.componentItem.type,
                unitOfMeasure: opt.componentItem.unitOfMeasure,
                trackInventory: opt.componentItem.trackInventory,
              }
            : null,
          componentPackId: opt.componentPackId,
          componentPack: opt.componentPack
            ? {
                id: opt.componentPack.id,
                code: opt.componentPack.code,
                name: opt.componentPack.name,
                unitsPerPack: opt.componentPack.unitsPerPack,
              }
            : null,
          componentQuantity: effectiveComponentQty,
          unitsPerComponentPack: unitsPerPack,
          componentBaseQtyPerSelection: opt.componentItemId
            ? effectiveComponentQty * unitsPerPack
            : 0,
          scrapBps: opt.scrapBps,
          operationSequence: opt.operationSequence,
          productionInstructions:
            oOv?.productionInstructionsOverride !== undefined &&
            oOv.productionInstructionsOverride !== null
              ? oOv.productionInstructionsOverride
              : pOv?.productionInstructionsOverride !== undefined &&
                  pOv.productionInstructionsOverride !== null
                ? pOv.productionInstructionsOverride
                : opt.productionInstructions,
          isDefault:
            oOv?.isDefaultOverride ??
            pOv?.isDefaultOverride ??
            opt.isDefault,
          isEnabled: optEnabled,
          sortOrder:
            oOv?.sortOrderOverride ?? pOv?.sortOrderOverride ?? opt.sortOrder,
          hasItemOverride: Boolean(oOv),
        });
      }

      effectiveOptions.sort(
        (a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code),
      );

      effectiveGroups.push({
        id: group.id,
        code: group.code,
        name: group.name,
        description: group.description,
        selectionMode:
          ownBinding?.selectionModeOverride ??
          parentBinding?.selectionModeOverride ??
          group.selectionMode,
        minSelections:
          ownBinding?.minSelectionsOverride ??
          parentBinding?.minSelectionsOverride ??
          group.minSelections,
        maxSelections:
          ownBinding?.maxSelectionsOverride !== undefined &&
          ownBinding.maxSelectionsOverride !== null
            ? ownBinding.maxSelectionsOverride
            : parentBinding?.maxSelectionsOverride !== undefined &&
                parentBinding.maxSelectionsOverride !== null
              ? parentBinding.maxSelectionsOverride
              : group.maxSelections,
        isRequired:
          ownBinding?.isRequiredOverride ??
          parentBinding?.isRequiredOverride ??
          group.isRequired,
        includedFreeSelections:
          ownBinding?.includedFreeSelections ??
          parentBinding?.includedFreeSelections ??
          0,
        sortOrder: ownBinding?.sortOrder ?? parentBinding?.sortOrder ?? group.sortOrder,
        isEnabled: groupIsEnabled,
        inheritedFromTemplate: Boolean(parentBinding && !ownBinding),
        hasItemBindingOverride: Boolean(ownBinding && parentBinding),
        options: effectiveOptions,
      });
    }

    effectiveGroups.sort(
      (a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code),
    );

    return effectiveGroups;
  }

  async resolveAndPriceAddonSelectionsInTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    params: {
      itemId: string;
      selections?: AddonSelectionInput[] | null;
      lineQuantity?: number;
      unitsPerPack?: number;
      targetBaseUnits?: number;
      strictValidation?: boolean;
    },
  ): Promise<ResolvedAddonSelectionsResult> {
    const selections = params.selections ?? [];
    const effectiveGroups = await this.resolveEffectiveAddonsForItemInTx(
      tx,
      organizationId,
      params.itemId,
      { includeDisabled: false },
    );

    const strictValidation = params.strictValidation ?? true;
    const totalBaseUnits = Math.max(
      1,
      params.targetBaseUnits ??
        Math.max(1, params.lineQuantity ?? 1) * Math.max(1, params.unitsPerPack ?? 1),
    );

    const optionById = new Map<
      string,
      { group: EffectiveAddonGroup; option: EffectiveAddonOption }
    >();
    const optionByGroupCodeAndOptionCode = new Map<
      string,
      { group: EffectiveAddonGroup; option: EffectiveAddonOption }
    >();
    const optionByCodeUnique = new Map<
      string,
      { group: EffectiveAddonGroup; option: EffectiveAddonOption } | "AMBIGUOUS"
    >();

    for (const g of effectiveGroups) {
      for (const o of g.options) {
        optionById.set(o.id, { group: g, option: o });
        optionByGroupCodeAndOptionCode.set(`${g.code}::${o.code}`, {
          group: g,
          option: o,
        });
        if (optionByCodeUnique.has(o.code)) {
          optionByCodeUnique.set(o.code, "AMBIGUOUS");
        } else {
          optionByCodeUnique.set(o.code, { group: g, option: o });
        }
      }
    }

    const chosenByOptionId = new Map<
      string,
      {
        group: EffectiveAddonGroup;
        option: EffectiveAddonOption;
        quantity: number;
        customNote: string | null;
      }
    >();

    for (const rawSel of selections) {
      let match:
        | { group: EffectiveAddonGroup; option: EffectiveAddonOption }
        | undefined;

      if (rawSel.addonOptionId) {
        match = optionById.get(rawSel.addonOptionId);
      } else if (rawSel.groupCode && rawSel.optionCode) {
        match = optionByGroupCodeAndOptionCode.get(
          `${normalizeCode(rawSel.groupCode)}::${normalizeCode(rawSel.optionCode)}`,
        );
      } else if (rawSel.addonGroupId && rawSel.optionCode) {
        const g = effectiveGroups.find((grp) => grp.id === rawSel.addonGroupId);
        const optCode = normalizeCode(rawSel.optionCode);
        const opt = g?.options.find((o) => o.code === optCode);
        if (g && opt) {
          match = { group: g, option: opt };
        }
      } else if (rawSel.optionCode) {
        const optCode = normalizeCode(rawSel.optionCode);
        const found = optionByCodeUnique.get(optCode);
        if (found === "AMBIGUOUS") {
          throw new BadRequestException(
            `Addon option code "${optCode}" matches multiple groups on this product. Specify groupCode or addonOptionId.`,
          );
        }
        match = found;
      }

      if (!match) {
        throw new BadRequestException(
          `Selected addon "${rawSel.addonOptionId ?? rawSel.optionCode ?? "unknown"}" is not available or is disabled for this product.`,
        );
      }

      if (chosenByOptionId.has(match.option.id)) {
        throw new BadRequestException(
          `Duplicate addon option "${match.option.code}" selected on the same line.`,
        );
      }

      const qty = rawSel.quantity ?? 1;
      if (!Number.isInteger(qty) || qty < 1 || qty > match.option.maxQuantity) {
        throw new BadRequestException(
          `Addon "${match.option.name}" quantity (${qty}) must be between 1 and ${match.option.maxQuantity}.`,
        );
      }

      chosenByOptionId.set(match.option.id, {
        group: match.group,
        option: match.option,
        quantity: qty,
        customNote: rawSel.customNote?.trim() || null,
      });
    }

    // Group-level validation (required, single/multiple, min/max selections)
    const selectionsByGroup = new Map<
      string,
      Array<{
        group: EffectiveAddonGroup;
        option: EffectiveAddonOption;
        quantity: number;
        customNote: string | null;
      }>
    >();

    for (const entry of chosenByOptionId.values()) {
      const list = selectionsByGroup.get(entry.group.id) ?? [];
      list.push(entry);
      selectionsByGroup.set(entry.group.id, list);
    }

    if (strictValidation) {
      for (const group of effectiveGroups) {
        const picked = selectionsByGroup.get(group.id) ?? [];
        const pickedCount = picked.length;

        if (
          group.selectionMode === AddonSelectionMode.SINGLE &&
          pickedCount > 1
        ) {
          throw new BadRequestException(
            `Addon group "${group.name}" only allows a single selection.`,
          );
        }

        const effectiveMin = group.isRequired
          ? Math.max(1, group.minSelections)
          : group.minSelections;
        if (pickedCount < effectiveMin) {
          throw new BadRequestException(
            `Addon group "${group.name}" requires at least ${effectiveMin} selection(s).`,
          );
        }

        if (group.maxSelections !== null && pickedCount > group.maxSelections) {
          throw new BadRequestException(
            `Addon group "${group.name}" allows at most ${group.maxSelections} selection(s).`,
          );
        }
      }
    }

    // Deterministic pricing & free-allowance calculation per group
    const selectedAddons: ResolvedSelectedAddon[] = [];
    let addonsTotalCents = 0;
    let perUnitAddonsCents = 0;
    let flatPerLineAddonsCents = 0;

    const componentAgg = new Map<
      string,
      {
        componentItemId: string;
        sku: string;
        name: string;
        componentPackId: string | null;
        netRequiredBaseQty: number;
        scrapAllowanceQty: number;
        grossRequiredBaseQty: number;
        operationSequence: number | null;
        sourceOptionCodes: string[];
      }
    >();
    const notesParts: string[] = [];

    for (const group of effectiveGroups) {
      const picked = (selectionsByGroup.get(group.id) ?? []).sort(
        (a, b) =>
          a.option.sortOrder - b.option.sortOrder ||
          a.option.code.localeCompare(b.option.code),
      );
      if (picked.length === 0) continue;

      let freeRemaining = Math.max(0, group.includedFreeSelections);

      for (const item of picked) {
        const { option, quantity, customNote } = item;
        const freeQty = Math.min(quantity, freeRemaining);
        freeRemaining -= freeQty;
        const billableQuantity = quantity - freeQty;

        const totalPriceDeltaCents =
          option.chargeScope === AddonChargeScope.PER_UNIT
            ? option.priceDeltaCents * billableQuantity * totalBaseUnits
            : option.priceDeltaCents * billableQuantity;

        const unitPriceDeltaCents =
          option.chargeScope === AddonChargeScope.PER_UNIT
            ? Math.round(totalPriceDeltaCents / totalBaseUnits)
            : totalPriceDeltaCents;

        addonsTotalCents += totalPriceDeltaCents;
        if (option.chargeScope === AddonChargeScope.PER_UNIT) {
          perUnitAddonsCents += totalPriceDeltaCents;
        } else {
          flatPerLineAddonsCents += totalPriceDeltaCents;
        }

        const componentBaseQtyPerUnit = option.componentItemId
          ? option.componentBaseQtyPerSelection * quantity
          : 0;
        const totalComponentBaseQty = componentBaseQtyPerUnit * totalBaseUnits;
        const scrapAllowanceQty =
          totalComponentBaseQty > 0 && option.scrapBps > 0
            ? Math.ceil((totalComponentBaseQty * option.scrapBps) / 10000)
            : 0;
        const totalRequiredBaseQty = totalComponentBaseQty + scrapAllowanceQty;

        const combinedInstructions =
          [option.productionInstructions, customNote]
            .filter((part): part is string => Boolean(part && part.trim()))
            .join(" — ") || null;

        if (combinedInstructions) {
          notesParts.push(`[${group.name}: ${option.name}] ${combinedInstructions}`);
        } else {
          notesParts.push(
            `${group.name}: ${option.name}${quantity > 1 ? ` x${quantity}` : ""}`,
          );
        }

        if (option.componentItemId && option.componentItem && totalRequiredBaseQty > 0) {
          const aggKey = `${option.componentItemId}::${option.componentPackId ?? ""}::${option.operationSequence ?? ""}`;
          const existing = componentAgg.get(aggKey);
          if (existing) {
            existing.netRequiredBaseQty += totalComponentBaseQty;
            existing.scrapAllowanceQty += scrapAllowanceQty;
            existing.grossRequiredBaseQty += totalRequiredBaseQty;
            if (!existing.sourceOptionCodes.includes(option.code)) {
              existing.sourceOptionCodes.push(option.code);
            }
          } else {
            componentAgg.set(aggKey, {
              componentItemId: option.componentItemId,
              sku: option.componentItem.sku,
              name: option.componentItem.name,
              componentPackId: option.componentPackId,
              netRequiredBaseQty: totalComponentBaseQty,
              scrapAllowanceQty,
              grossRequiredBaseQty: totalRequiredBaseQty,
              operationSequence: option.operationSequence,
              sourceOptionCodes: [option.code],
            });
          }
        }

        selectedAddons.push({
          addonGroupId: group.id,
          addonOptionId: option.id,
          groupCode: group.code,
          groupName: group.name,
          optionCode: option.code,
          optionName: option.name,
          quantity,
          freeQuantity: freeQty,
          billableQuantity,
          chargeScope: option.chargeScope,
          optionPriceDeltaCents: option.priceDeltaCents,
          unitPriceDeltaCents,
          totalPriceDeltaCents,
          componentItemId: option.componentItemId,
          componentItemSku: option.componentItem?.sku ?? null,
          componentItemName: option.componentItem?.name ?? null,
          componentPackId: option.componentPackId,
          componentBaseQtyPerUnit,
          totalComponentBaseQty,
          scrapBps: option.scrapBps,
          scrapAllowanceQty,
          totalRequiredBaseQty,
          operationSequence: option.operationSequence,
          productionInstructions: combinedInstructions,
        });
      }
    }

    return {
      selectedAddons,
      addonsTotalCents,
      perUnitAddonsCents,
      flatPerLineAddonsCents,
      componentRequirements: Array.from(componentAgg.values()),
      productionInstructionsSummary:
        notesParts.length > 0 ? notesParts.join("; ") : null,
    };
  }
}
