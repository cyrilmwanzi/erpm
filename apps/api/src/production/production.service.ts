import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  BomStatus,
  ItemStatus,
  ItemVariantKind,
  LocationStatus,
  LotAllocationStrategy,
  NotificationEventType,
  OrderPlanningStatus,
  Prisma,
  ProductionBatchStatus,
  ProductionOperationStatus,
  ProductionPriority,
  ProductionQcCheckpointStatus,
  ProductionQcCheckpointType,
  ProductionQcStatus,
  RoutingStatus,
  StockMovementType,
  StorageEntityType,
  SubAssemblyStrategy,
  OrganizationContext,
  WorkCenterStatus,
} from "@scace/db";
import type { FastifyRequest } from "fastify";
import {
  evaluateProfileMatch,
  type CustomizeBatchWorkflowInput,
} from "./workflow-customization.types.js";
import { AddonsService } from "../addons/addons.service.js";
import type {
  AddonSelectionInput,
  ResolvedSelectedAddon,
} from "../addons/addons.types.js";
import { PrismaService } from "../database/prisma.service.js";
import { AnalyticsService } from "../observability/analytics.service.js";
import {
  InventoryService,
  type SuggestLotsInput,
} from "../locations/inventory.service.js";
import { computeExpiresAtFromShelfLife } from "../locations/lot-allocation.utils.js";
import {
  type BulkQuantityInput,
} from "../procurement/delivery-units.utils.js";
import {
  type AttachmentInput,
  AttachmentsService,
  STORED_OBJECT_SUMMARY_SELECT,
} from "../storage/attachments.service.js";
import { TemporalService } from "../temporal/temporal.service.js";
import { FulfillmentNotificationsService } from "../fulfillments/fulfillment-notifications.service.js";
import {
  SCALE_FACTOR,
  microToDecimalString,
  parseDecimalToMicro,
} from "../units/units.math.js";
import {
  computeLineCostCentsFromMicro,
  computeRatioMicro,
  computeScaledBomRequirementMicro,
  decimalLikeToMicro,
  evaluateBomAvailabilityTx,
  getStockBalanceOnHandMicro,
  microToIntCeil,
  microToIntFloor,
  microToIntRound,
  serializeAvailabilityReport,
} from "./production-material.utils.js";
import {
  allocateProducedStockToLinkedOrderInTx,
  markOrderLinkedBatchAttentionInTx,
  type LinkedOrderCompletionSyncResult,
} from "../orders/order-stock.utils.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { ProductionEngineeringService } from "./engineering.service.js";
import {
  computeTimeLogCosts,
  recalculateBatchCosting,
  resolveItemStandardUnitCostCents,
} from "./production-costing.utils.js";
import { ProductionExecutionService } from "./production-execution.service.js";
import {
  ProductionTasksService,
  type BatchTaskAssignmentInput,
} from "./production-tasks.service.js";
import {
  resolveBomWithTemplateFallbackInTx,
  resolveRoutingWithTemplateFallbackInTx,
  resolveVariantFromTemplateAttributesInTx,
  type VariantAttributeSelector,
} from "./variant-engineering.utils.js";

export interface CreateProductionBatchInput {
  batchNumber?: string;
  name?: string | null;
  locationId: string;
  outputItemId?: string | null;
  templateItemId?: string | null;
  variantAttributes?: VariantAttributeSelector[];
  bomId?: string | null;
  routingId?: string | null;
  workflowProfileId?: string | null;
  customizationSpecs?: Record<string, unknown> | null;
  useDefaultEngineering?: boolean;
  autoCreateSubAssemblyBatches?: boolean;
  parentBatchId?: string | null;
  plannedOutputQty?: number;
  plannedOutputQtyDecimal?: number | string | null;
  outputUnitId?: string | null;
  autoReserveMaterials?: boolean;
  priority?: ProductionPriority;
  requiresFinalQcRelease?: boolean;
  scheduledStartAt?: string | null;
  notes?: string | null;
  metadata?: Record<string, unknown> | null;
  addonSelections?: AddonSelectionInput[];
  attachments?: AttachmentInput[];
  taskAssignments?: BatchTaskAssignmentInput[];
}

export interface CheckBatchAvailabilityInput {
  locationId: string;
  bomId: string;
  plannedOutputQty?: number;
  plannedOutputQtyDecimal?: number | string | null;
}

export interface ReleaseProductionBatchInput {
  strictReserve?: boolean;
  autoSchedule?: boolean;
  scheduledStartAt?: string | null;
}

export interface ListProductionBatchesQuery {
  status?: ProductionBatchStatus;
  priority?: ProductionPriority;
  locationId?: string;
  outputItemId?: string;
  search?: string;
  limit: number;
  cursor?: string;
}

export interface ConsumeMaterialLineInput extends BulkQuantityInput {
  itemId: string;
  locationId?: string;
  packId?: string | null;
  unitId?: string | null;
  quantityDecimal?: number | string | null;
  varianceReason?: string | null;
  stockLotId?: string | null;
  allocationStrategy?: "FEFO" | "FIFO";
  includeExpired?: boolean;
  notes?: string | null;
  productionOperationId?: string | null;
  reservationId?: string | null;
}

export interface ConsumeMaterialsInput {
  lines: ConsumeMaterialLineInput[];
}

export interface CompleteProductionBatchInput {
  actualOutputQty?: number;
  actualOutputQtyDecimal?: number | string | null;
  scrapQty?: number;
  scrapQtyDecimal?: number | string | null;
  createOutputLot?: boolean;
  outputLotNumber?: string | null;
  outputBatchCode?: string | null;
  manufacturedAt?: string | null;
  expiresAt?: string | null;
  backflushRemaining?: boolean;
  includeExpired?: boolean;
  notes?: string | null;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

@Injectable()
export class ProductionService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Inject(InventoryService)
    private readonly inventoryService: InventoryService,
    @Inject(AttachmentsService)
    private readonly attachmentsService: AttachmentsService,
    @Inject(ProductionEngineeringService)
    private readonly engineeringService: ProductionEngineeringService,
    @Inject(ProductionExecutionService)
    private readonly executionService: ProductionExecutionService,
    @Inject(AnalyticsService)
    private readonly analyticsService: AnalyticsService,
    @Optional()
    @Inject(TemporalService)
    private readonly temporalService?: TemporalService,
    @Optional()
    @Inject(FulfillmentNotificationsService)
    private readonly notificationsService?: FulfillmentNotificationsService,
    @Optional()
    @Inject(AddonsService)
    private readonly addonsService?: AddonsService,
    @Optional()
    @Inject(ProductionTasksService)
    private readonly tasksService?: ProductionTasksService,
  ) {}

  async createBatch(
    tenant: AuthenticatedOrganization,
    input: CreateProductionBatchInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const batchNumber =
      input.batchNumber?.trim().toUpperCase() ||
      `PRD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    try {
      const createdId = await this.prismaService.raw.$transaction(async (tx) => {
        const created = await this.createBatchTreeTx(
          tx,
          tenant,
          { ...input, batchNumber },
          new Set<string>(),
          ipAddress,
        );
        return created.id;
      });

      const batch = await this.prismaService.scoped.productionBatch.findFirstOrThrow({
        where: { id: createdId, organizationId },
        include: this.batchInclude(),
      });

      this.analyticsService.captureDomainEvent({
        event: "production_batch.created",
        distinctId: tenant.userId,
        organizationId,
        properties: {
          production_batch_id: batch.id,
          batch_number: batch.batchNumber,
          location_id: batch.locationId,
          planned_output_qty: batch.plannedOutputQty,
          priority: batch.priority,
          requires_final_qc_release: batch.requiresFinalQcRelease,
        },
      });

      return this.formatBatchResponse(batch);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `Production batch number "${batchNumber}" already exists in this organization.`,
        );
      }
      throw error;
    }
  }

  private async createBatchTreeTx(
    tx: Prisma.TransactionClient,
    tenant: AuthenticatedOrganization,
    input: CreateProductionBatchInput & { batchNumber: string },
    visitedItems: Set<string>,
    ipAddress?: string,
  ) {
    const organizationId = tenant.organizationId;

    const location = await tx.location.findFirst({
      where: { id: input.locationId, organizationId },
    });
    if (!location || location.status !== LocationStatus.ACTIVE) {
      throw new BadRequestException(
        "Production location must exist and be ACTIVE.",
      );
    }

    let resolvedOutputItemId = input.outputItemId ?? null;
    if (input.templateItemId) {
      if (!input.variantAttributes?.length) {
        throw new BadRequestException(
          "variantAttributes are required when creating a batch from templateItemId.",
        );
      }
      const variant = await resolveVariantFromTemplateAttributesInTx(tx, {
        organizationId,
        templateItemId: input.templateItemId,
        attributes: input.variantAttributes,
      });
      if (resolvedOutputItemId && resolvedOutputItemId !== variant.id) {
        throw new BadRequestException(
          "Provided outputItemId conflicts with the variant resolved from templateItemId and variantAttributes.",
        );
      }
      resolvedOutputItemId = variant.id;
    } else if (resolvedOutputItemId) {
      const outputItem = await tx.item.findFirst({
        where: { id: resolvedOutputItemId, organizationId },
      });
      if (!outputItem) {
        throw new NotFoundException("Output catalog item was not found.");
      }
      if (outputItem.status === ItemStatus.ARCHIVED) {
        throw new BadRequestException(
          `Output item "${outputItem.sku}" is archived.`,
        );
      }
      if (outputItem.variantKind === ItemVariantKind.TEMPLATE) {
        throw new BadRequestException(
          `Item "${outputItem.sku}" is a product template and cannot be produced directly; provide a concrete variant SKU or templateItemId + variantAttributes.`,
        );
      }
    }

    // Resolve BOM (with variant -> template fallback)
    let bom = null;
    let bomInheritedFromTemplate = false;
    if (resolvedOutputItemId) {
      const bomRes = await resolveBomWithTemplateFallbackInTx(tx, {
        organizationId,
        itemId: resolvedOutputItemId,
        bomId: input.bomId,
        useDefaultIfUnset: input.useDefaultEngineering !== false,
      });
      bom = bomRes.bom;
      bomInheritedFromTemplate = bomRes.inheritedFromTemplate;
    } else if (input.bomId) {
      bom = await tx.billOfMaterial.findFirst({
        where: { id: input.bomId, organizationId },
        include: {
          lines: {
            include: { componentItem: true },
            orderBy: { lineNumber: "asc" },
          },
        },
      });
      if (!bom) {
        throw new NotFoundException("Bill of materials was not found.");
      }
      if (bom.status === BomStatus.OBSOLETE) {
        throw new BadRequestException(
          `BOM "${bom.code}" v${bom.version} is OBSOLETE.`,
        );
      }
      resolvedOutputItemId = bom.itemId;
    }

    // Resolve Workflow Profile
    let workflowProfile = null;
    if (input.workflowProfileId) {
      workflowProfile = await tx.productWorkflowProfile.findFirst({
        where: { id: input.workflowProfileId, organizationId, isActive: true },
        include: {
          operations: {
            include: { workCenter: true },
            orderBy: { sequence: "asc" },
          },
        },
      });
      if (!workflowProfile) {
        throw new NotFoundException("Product workflow profile was not found.");
      }
    } else if (resolvedOutputItemId && input.useDefaultEngineering !== false) {
      const candidateProfiles = await tx.productWorkflowProfile.findMany({
        where: {
          organizationId,
          isActive: true,
          OR: [{ itemId: resolvedOutputItemId }, { itemId: null }],
        },
        include: {
          operations: {
            include: { workCenter: true },
            orderBy: { sequence: "asc" },
          },
        },
        orderBy: [{ priority: "asc" }, { updatedAt: "desc" }],
      });

      const specs = input.customizationSpecs ?? {};
      for (const p of candidateProfiles) {
        if (p.matchCriteria && Object.keys(p.matchCriteria as object).length > 0) {
          if (evaluateProfileMatch(p.matchCriteria as Record<string, unknown>, specs)) {
            workflowProfile = p;
            break;
          }
        }
      }
      if (!workflowProfile) {
        const itemDefault = candidateProfiles.find(
          (p) => p.itemId === resolvedOutputItemId && p.isDefault,
        );
        if (itemDefault) {
          workflowProfile = itemDefault;
        }
      }
    }

    // Resolve Routing (with variant -> template fallback)
    let routing = null;
    let routingInheritedFromTemplate = false;
    if (!workflowProfile) {
      if (resolvedOutputItemId) {
        const routingRes = await resolveRoutingWithTemplateFallbackInTx(tx, {
          organizationId,
          itemId: resolvedOutputItemId,
          routingId: input.routingId,
          useDefaultIfUnset: input.useDefaultEngineering !== false,
        });
        routing = routingRes.routing;
        routingInheritedFromTemplate = routingRes.inheritedFromTemplate;
      } else if (input.routingId) {
        routing = await tx.routing.findFirst({
          where: { id: input.routingId, organizationId },
          include: {
            operations: {
              include: { workCenter: true },
              orderBy: { sequence: "asc" },
            },
          },
        });
        if (!routing) {
          throw new NotFoundException("Routing was not found.");
        }
        if (routing.status === RoutingStatus.OBSOLETE) {
          throw new BadRequestException(
            `Routing "${routing.code}" v${routing.version} is OBSOLETE.`,
          );
        }
      }
    }

    const plannedOutputQty = input.plannedOutputQty ?? (bom ? bom.yieldQty : 0);
    const requiresFinalQcRelease = Boolean(input.requiresFinalQcRelease);

    // Resolve customizable Addons (pricing metadata, extra materials, production notes)
    let resolvedAddons: ResolvedSelectedAddon[] = [];
    if (input.addonSelections?.length) {
      if (!resolvedOutputItemId) {
        throw new BadRequestException(
          "addonSelections require a resolved output item.",
        );
      }
      if (!this.addonsService) {
        throw new BadRequestException(
          "Addons service is not available in this context.",
        );
      }
      const addonRes = await this.addonsService.resolveAndPriceAddonSelectionsInTx(
        tx,
        organizationId,
        {
          itemId: resolvedOutputItemId,
          lineQuantity: Math.max(1, plannedOutputQty || 1),
          unitsPerPack: 1,
          selections: input.addonSelections,
        },
      );
      resolvedAddons = addonRes.selectedAddons;
    }

    // Compute Standard Costs
    let standardMaterialCostCents = 0;
    const reservationCreates: Array<{
      organizationId: string;
      bomLineId: string;
      itemId: string;
      locationId: string;
      packId: string | null;
      unitId: string | null;
      conversionFactorDecimal: string;
      unitsPerPack: number;
      requiredBaseQty: number;
      scrapAllowanceQty: number;
      requiredBaseQtyDecimal: string;
      scrapAllowanceQtyDecimal: string;
      reservedBaseQtyDecimal: string;
      issuedBaseQtyDecimal: string;
      issueMethod: any;
      allocationStrategy: LotAllocationStrategy;
      operationSequence: number | null;
    }> = [];

    const subAssemblyPlan: Array<{
      itemId: string;
      childBomId: string;
      qty: number;
    }> = [];

    const plannedOutputMicro =
      input.plannedOutputQtyDecimal !== undefined &&
      input.plannedOutputQtyDecimal !== null &&
      String(input.plannedOutputQtyDecimal).trim() !== ""
        ? parseDecimalToMicro(input.plannedOutputQtyDecimal)
        : BigInt(Math.max(1, plannedOutputQty || bom?.yieldQty || 1)) * SCALE_FACTOR;

    if (bom) {
      const yieldMicro = BigInt(Math.max(1, bom.yieldQty)) * SCALE_FACTOR;
      const scaleMicro = computeRatioMicro(
        plannedOutputMicro > 0n ? plannedOutputMicro : yieldMicro,
        yieldMicro,
      );

      for (const line of bom.lines) {
        const lineBaseMicro = decimalLikeToMicro(
          line.baseQuantityDecimal,
          line.baseQuantity,
        );
        const { netReqMicro, scrapAllowanceMicro, grossReqMicro } =
          computeScaledBomRequirementMicro(lineBaseMicro, scaleMicro, line.scrapBps);

        const unitCost = await resolveItemStandardUnitCostCents(
          tx,
          organizationId,
          line.componentItemId,
        );
        standardMaterialCostCents += computeLineCostCentsFromMicro(unitCost, grossReqMicro);

        const factorMicro = decimalLikeToMicro(line.conversionFactorDecimal, 1);

        reservationCreates.push({
          organizationId,
          bomLineId: line.id,
          itemId: line.componentItemId,
          locationId: location.id,
          packId: line.packId,
          unitId: line.unitId ?? null,
          conversionFactorDecimal: microToDecimalString(factorMicro > 0n ? factorMicro : SCALE_FACTOR),
          unitsPerPack: line.unitsPerPack,
          requiredBaseQty: Math.max(0, microToIntCeil(grossReqMicro)),
          scrapAllowanceQty: Math.max(0, microToIntCeil(scrapAllowanceMicro)),
          requiredBaseQtyDecimal: microToDecimalString(grossReqMicro),
          scrapAllowanceQtyDecimal: microToDecimalString(scrapAllowanceMicro),
          reservedBaseQtyDecimal: "0",
          issuedBaseQtyDecimal: "0",
          issueMethod: line.issueMethod,
          allocationStrategy: LotAllocationStrategy.FEFO,
          operationSequence: line.operationSequence,
        });

        if (
          input.autoCreateSubAssemblyBatches &&
          line.subAssemblyStrategy !== SubAssemblyStrategy.CONSUME_STOCK_ONLY &&
          !visitedItems.has(line.componentItemId)
        ) {
          const childBom = await tx.billOfMaterial.findFirst({
            where: {
              organizationId,
              itemId: line.componentItemId,
              status: BomStatus.ACTIVE,
            },
            orderBy: [{ isDefault: "desc" }, { version: "desc" }],
            select: { id: true },
          });
          if (childBom) {
            let childQty = 0;
            if (
              line.subAssemblyStrategy === SubAssemblyStrategy.ALWAYS_EXPLODE
            ) {
              childQty = Math.max(1, microToIntCeil(grossReqMicro));
            } else {
              const bal = await tx.stockBalance.findUnique({
                where: {
                  organizationId_itemId_locationId: {
                    organizationId,
                    itemId: line.componentItemId,
                    locationId: location.id,
                  },
                },
              });
              const availMicro = decimalLikeToMicro(bal?.onHandQtyDecimal, bal?.onHandQty ?? 0) -
                decimalLikeToMicro(bal?.reservedQtyDecimal, bal?.reservedQty ?? 0);
              const netShortMicro = grossReqMicro - (availMicro > 0n ? availMicro : 0n);
              childQty = netShortMicro > 0n ? microToIntCeil(netShortMicro) : 0;
            }
            if (childQty > 0) {
              subAssemblyPlan.push({
                itemId: line.componentItemId,
                childBomId: childBom.id,
                qty: childQty,
              });
            }
          }
        }
      }
    }

    let standardLaborCostCents = 0;
    let standardMachineCostCents = 0;
    let standardOverheadCostCents = bom?.standardOverheadCents ?? 0;

    const operationCreates: Array<{
      organizationId: string;
      routingOperationId?: string | null;
      productWorkflowOperationId?: string | null;
      workCenterId: string;
      sequence: number;
      operationCode: string;
      name: string;
      status: ProductionOperationStatus;
      plannedSetupMinutes: number;
      plannedRunMinutes: number;
      requiresQcGate: boolean;
      instructions: string | null;
    }> = [];

    const unitQty = Math.max(1, plannedOutputQty || 1);

    if (workflowProfile) {
      for (const op of workflowProfile.operations) {
        const plannedRunMinutes = Math.ceil(op.runMinutesPerUnit * unitQty);
        const totalMins = op.setupMinutes + plannedRunMinutes;
        const costs = computeTimeLogCosts({
          durationMinutes: totalMins,
          hourlyLaborRateCents: op.workCenter.hourlyLaborRateCents,
          hourlyMachineRateCents: op.workCenter.hourlyMachineRateCents,
          overheadRateCents: op.workCenter.overheadRateCents,
          overheadType: op.workCenter.overheadType,
          units: unitQty,
        });
        standardLaborCostCents += costs.laborCostCents;
        standardMachineCostCents += costs.machineCostCents;
        standardOverheadCostCents += costs.overheadCostCents;

        operationCreates.push({
          organizationId,
          productWorkflowOperationId: op.id,
          workCenterId: op.workCenterId,
          sequence: op.sequence,
          operationCode: op.operationCode,
          name: op.name,
          status: ProductionOperationStatus.PENDING,
          plannedSetupMinutes: op.setupMinutes,
          plannedRunMinutes,
          requiresQcGate: op.requiresQcGate,
          instructions: op.instructions,
        });
      }
    } else if (routing) {
      for (const op of routing.operations) {
        const plannedRunMinutes = Math.ceil(op.runMinutesPerUnit * unitQty);
        const totalMins = op.setupMinutes + plannedRunMinutes;
        const costs = computeTimeLogCosts({
          durationMinutes: totalMins,
          hourlyLaborRateCents: op.workCenter.hourlyLaborRateCents,
          hourlyMachineRateCents: op.workCenter.hourlyMachineRateCents,
          overheadRateCents: op.workCenter.overheadRateCents,
          overheadType: op.workCenter.overheadType,
          units: unitQty,
        });
        standardLaborCostCents += costs.laborCostCents;
        standardMachineCostCents += costs.machineCostCents;
        standardOverheadCostCents += costs.overheadCostCents;

        operationCreates.push({
          organizationId,
          routingOperationId: op.id,
          workCenterId: op.workCenterId,
          sequence: op.sequence,
          operationCode: op.operationCode,
          name: op.name,
          status: ProductionOperationStatus.PENDING,
          plannedSetupMinutes: op.setupMinutes,
          plannedRunMinutes,
          requiresQcGate: op.requiresQcGate,
          instructions: op.instructions,
        });
      }
    }

    // Account for addon component material costs & inject addon instructions onto matching operations
    const addonInstructionLines: string[] = [];
    if (resolvedAddons.length > 0) {
      for (const a of resolvedAddons) {
        if (a.componentItemId && a.totalRequiredBaseQty > 0) {
          const unitCost = await resolveItemStandardUnitCostCents(
            tx,
            organizationId,
            a.componentItemId,
          );
          standardMaterialCostCents += unitCost * a.totalRequiredBaseQty;
        }
      }

      const knownSeqs = new Set(operationCreates.map((o) => o.sequence));
      const perSeqNotes = new Map<number, string[]>();
      const fallbackNotes: string[] = [];

      for (const a of resolvedAddons) {
        const noteText = a.productionInstructions
          ? `[Addon: ${a.optionName} x${a.quantity}] ${a.productionInstructions}`
          : a.componentItemId && a.totalRequiredBaseQty > 0
            ? `[Addon: ${a.optionName} x${a.quantity}] Add linked component (${a.totalRequiredBaseQty} base)`
            : null;
        if (!noteText) continue;
        addonInstructionLines.push(noteText);

        if (a.operationSequence && knownSeqs.has(a.operationSequence)) {
          const arr = perSeqNotes.get(a.operationSequence) ?? [];
          arr.push(noteText);
          perSeqNotes.set(a.operationSequence, arr);
        } else {
          fallbackNotes.push(noteText);
        }
      }

      for (const op of operationCreates) {
        const notesForOp = perSeqNotes.get(op.sequence) ?? [];
        if (op === operationCreates[0] && fallbackNotes.length > 0) {
          notesForOp.push(...fallbackNotes);
        }
        if (notesForOp.length > 0) {
          op.instructions = [op.instructions, ...notesForOp]
            .filter(Boolean)
            .join("\n");
        }
      }
    }

    const standardTotalCostCents =
      standardMaterialCostCents +
      standardLaborCostCents +
      standardMachineCostCents +
      standardOverheadCostCents;

    const hasQcGates =
      requiresFinalQcRelease ||
      operationCreates.some((op) => op.requiresQcGate);

    const combinedNotes =
      [
        input.notes?.trim() || null,
        addonInstructionLines.length > 0
          ? `Addon Instructions:\n${addonInstructionLines.join("\n")}`
          : null,
      ]
        .filter(Boolean)
        .join("\n\n") || null;

    const mergedMetadata =
      input.metadata === null
        ? Prisma.DbNull
        : input.metadata !== undefined ||
            bomInheritedFromTemplate ||
            routingInheritedFromTemplate ||
            addonInstructionLines.length > 0
          ? ({
              ...(input.metadata ?? {}),
              ...(bomInheritedFromTemplate
                ? { bomInheritedFromTemplate: true }
                : {}),
              ...(routingInheritedFromTemplate
                ? { routingInheritedFromTemplate: true }
                : {}),
              ...(addonInstructionLines.length > 0
                ? { addonProductionInstructions: addonInstructionLines.join("\n") }
                : {}),
            } as Prisma.InputJsonValue)
          : undefined;

    const created = await tx.productionBatch.create({
      data: {
        organizationId,
        batchNumber: input.batchNumber,
        name: input.name?.trim() || null,
        locationId: location.id,
        bomId: bom?.id ?? null,
        routingId: routing?.id ?? null,
        workflowProfileId: workflowProfile?.id ?? null,
        parentBatchId: input.parentBatchId ?? null,
        outputItemId: resolvedOutputItemId,
        outputUnitId: input.outputUnitId ?? null,
        plannedOutputQty: Math.max(1, microToIntRound(plannedOutputMicro)),
        plannedOutputQtyDecimal: microToDecimalString(plannedOutputMicro),
        actualOutputQty: 0,
        actualOutputQtyDecimal: "0",
        scrapQty: 0,
        scrapQtyDecimal: "0",
        status: ProductionBatchStatus.PLANNED,
        priority: input.priority ?? ProductionPriority.NORMAL,
        qcStatus: hasQcGates
          ? ProductionQcStatus.PENDING
          : ProductionQcStatus.NOT_REQUIRED,
        requiresFinalQcRelease,
        scheduledStartAt: input.scheduledStartAt
          ? new Date(input.scheduledStartAt)
          : null,
        standardMaterialCostCents,
        standardLaborCostCents,
        standardMachineCostCents,
        standardOverheadCostCents,
        standardTotalCostCents,
        notes: combinedNotes,
        metadata: mergedMetadata,
        createdByUserId: tenant.userId,
        updatedByUserId: tenant.userId,
        ...(reservationCreates.length > 0
          ? { reservations: { create: reservationCreates } }
          : {}),
        ...(operationCreates.length > 0
          ? { operations: { create: operationCreates } }
          : {}),
      },
    });

    if (resolvedAddons.length > 0 && tx.productionBatchAddon) {
      const packIds = [
        ...new Set(
          resolvedAddons
            .map((a) => a.componentPackId)
            .filter((p): p is string => Boolean(p)),
        ),
      ];
      const packUnitsMap = new Map<string, number>();
      if (packIds.length > 0 && tx.itemPack) {
        const packs = await tx.itemPack.findMany({
          where: { organizationId, id: { in: packIds } },
          select: { id: true, unitsPerPack: true },
        });
        for (const p of packs) {
          packUnitsMap.set(p.id, p.unitsPerPack);
        }
      }

      for (const a of resolvedAddons) {
        const batchAddon = await tx.productionBatchAddon.create({
          data: {
            organizationId,
            productionBatchId: created.id,
            orderLineAddonId: null,
            addonGroupId: a.addonGroupId,
            addonOptionId: a.addonOptionId,
            groupCode: a.groupCode,
            groupName: a.groupName,
            optionCode: a.optionCode,
            optionName: a.optionName,
            quantity: a.quantity,
            componentItemId: a.componentItemId,
            componentPackId: a.componentPackId,
            totalRequiredBaseQty: a.totalRequiredBaseQty,
            scrapAllowanceQty: a.scrapAllowanceQty,
            operationSequence: a.operationSequence,
            productionInstructions: a.productionInstructions,
          },
        });

        if (a.componentItemId && a.totalRequiredBaseQty > 0) {
          await tx.productionMaterialReservation.create({
            data: {
              organizationId,
              productionBatchId: created.id,
              productionBatchAddonId: batchAddon.id,
              bomLineId: null,
              itemId: a.componentItemId,
              locationId: location.id,
              packId: a.componentPackId,
              unitsPerPack: a.componentPackId
                ? (packUnitsMap.get(a.componentPackId) ?? 1)
                : 1,
              requiredBaseQty: a.totalRequiredBaseQty,
              scrapAllowanceQty: a.scrapAllowanceQty,
              reservedBaseQty: 0,
              issuedBaseQty: 0,
              issueMethod: "MANUAL",
              allocationStrategy: LotAllocationStrategy.FEFO,
              operationSequence: a.operationSequence,
            },
          });
        }
      }
    }

    if (requiresFinalQcRelease) {
      await tx.productionQcCheckpoint.create({
        data: {
          organizationId,
          productionBatchId: created.id,
          checkpointType: ProductionQcCheckpointType.FINAL_RELEASE,
          code: "FINAL-QA-RELEASE",
          name: "Final Batch Quality Release",
          status: ProductionQcCheckpointStatus.PENDING,
        },
      });
    }

    if (workflowProfile) {
      const createdOps = await tx.productionOperation.findMany({
        where: { productionBatchId: created.id, organizationId },
      });
      for (const wfOp of workflowProfile.operations) {
        if (wfOp.requiresQcGate) {
          const matchOp = createdOps.find((o) => o.sequence === wfOp.sequence);
          if (matchOp) {
            await tx.productionQcCheckpoint.create({
              data: {
                organizationId,
                productionBatchId: created.id,
                productionOperationId: matchOp.id,
                checkpointType: ProductionQcCheckpointType.IN_PROCESS,
                code: `QC-OP-${wfOp.sequence}`,
                name: `QC Gate: ${wfOp.name}`,
                status: ProductionQcCheckpointStatus.PENDING,
                checklistTemplate: (wfOp.qcChecklistTemplate ?? Prisma.DbNull) as Prisma.InputJsonValue,
              },
            });
          }
        }
      }
    }

    if (input.attachments?.length) {
      for (const att of input.attachments) {
        await this.attachmentsService.attachStoredObject(
          tx,
          tenant,
          {
            storedObjectId: att.storedObjectId,
            documentType: att.documentType,
            caption: att.caption,
            target: { productionBatchId: created.id },
          },
          ipAddress,
        );
      }
    }

    // Snapshot recipe & routing operation task/subtask templates into this batch
    if (this.tasksService) {
      const createdOpsForTasks =
        operationCreates.length > 0
          ? await tx.productionOperation.findMany({
              where: { productionBatchId: created.id, organizationId },
              select: {
                id: true,
                routingOperationId: true,
                workCenterId: true,
                operationCode: true,
                name: true,
              },
            })
          : [];
      await this.tasksService.snapshotTemplatesForBatchTx(tx, tenant, created, {
        bomId: bom?.id ?? null,
        routingId: routing?.id ?? null,
        createdOperations: createdOpsForTasks,
        taskAssignments: input.taskAssignments,
      });
    }

    // Auto-reserve exact decimal raw materials on batch creation (strict shortage blocker by default).
    if (input.autoReserveMaterials !== false && (reservationCreates.length > 0 || resolvedAddons.length > 0)) {
      await this.executionService.reserveBatchMaterialsTx(
        tx,
        tenant,
        created.id,
        true,
      );
    }

    // Recursively spawn sub-assembly batches if requested
    if (subAssemblyPlan.length > 0 && resolvedOutputItemId) {
      const nextVisited = new Set(visitedItems);
      nextVisited.add(resolvedOutputItemId);
      let idx = 1;
      for (const sub of subAssemblyPlan) {
        await this.createBatchTreeTx(
          tx,
          tenant,
          {
            batchNumber: `${created.batchNumber}-SUB${idx++}`,
            name: `Sub-assembly for ${created.batchNumber}`,
            locationId: location.id,
            outputItemId: sub.itemId,
            bomId: sub.childBomId,
            useDefaultEngineering: true,
            autoCreateSubAssemblyBatches: true,
            parentBatchId: created.id,
            plannedOutputQty: sub.qty,
            priority: input.priority ?? ProductionPriority.NORMAL,
            requiresFinalQcRelease: false,
          },
          nextVisited,
          ipAddress,
        );
      }
    }

    await tx.auditLog.create({
      data: {
        organizationId,
        actorUserId: tenant.userId,
        action: "production.batch.created",
        resourceType: "ProductionBatch",
        resourceId: created.id,
        metadata: {
          batchNumber: created.batchNumber,
          locationCode: location.code,
          outputItemId: created.outputItemId,
          bomId: created.bomId,
          routingId: created.routingId,
          plannedOutputQty: created.plannedOutputQty,
          standardTotalCostCents: created.standardTotalCostCents,
        } as Prisma.InputJsonValue,
        ipAddress: ipAddress ?? null,
      },
    });

    return created;
  }

  async checkBatchAvailability(
    tenant: AuthenticatedOrganization,
    input: CheckBatchAvailabilityInput,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const location = await tx.location.findFirst({
        where: { id: input.locationId, organizationId },
        select: { id: true, code: true, status: true },
      });
      if (!location || location.status !== LocationStatus.ACTIVE) {
        throw new BadRequestException("Location must exist and be ACTIVE.");
      }
      const targetQty =
        input.plannedOutputQtyDecimal !== undefined &&
        input.plannedOutputQtyDecimal !== null &&
        String(input.plannedOutputQtyDecimal).trim() !== ""
          ? input.plannedOutputQtyDecimal
          : Math.max(1, input.plannedOutputQty ?? 1);
      const report = await evaluateBomAvailabilityTx(tx, {
        organizationId,
        locationId: location.id,
        locationCode: location.code,
        bomId: input.bomId,
        plannedOutputQtyDecimal: targetQty,
      });
      return serializeAvailabilityReport(report);
    });
  }

  async releaseBatch(
    tenant: AuthenticatedOrganization,
    batchId: string,
    input: ReleaseProductionBatchInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const hasOperations = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.productionBatch.findFirst({
        where: { id: batchId, organizationId },
        include: {
          operations: { orderBy: { sequence: "asc" } },
        },
      });
      if (!existing) {
        throw new NotFoundException("Production batch was not found.");
      }
      if (existing.status !== ProductionBatchStatus.PLANNED) {
        throw new BadRequestException(
          `Only PLANNED batches can be released (current status: ${existing.status}).`,
        );
      }

      await this.executionService.reserveBatchMaterialsTx(
        tx,
        tenant,
        existing.id,
        input.strictReserve ?? true,
      );

      if (existing.operations.length > 0) {
        const firstOp = existing.operations[0]!;
        if (firstOp.status === ProductionOperationStatus.PENDING) {
          await tx.productionOperation.update({
            where: { id: firstOp.id },
            data: { status: ProductionOperationStatus.READY },
          });
        }
      }

      const now = new Date();
      await tx.productionBatch.update({
        where: { id: existing.id },
        data: {
          status: ProductionBatchStatus.RELEASED,
          releasedAt: now,
          releasedByUserId: tenant.userId,
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "production.batch.released",
          resourceType: "ProductionBatch",
          resourceId: existing.id,
          metadata: {
            batchNumber: existing.batchNumber,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return existing.operations.length > 0;
    });

    if (input.autoSchedule && hasOperations) {
      await this.executionService.scheduleBatch(
        tenant,
        batchId,
        { startAt: input.scheduledStartAt },
        ipAddress,
      );
    }

    const released = await this.getBatch(tenant, batchId);
    this.analyticsService.captureDomainEvent({
      event: "production_batch.released",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        production_batch_id: released.id,
        batch_number: released.batchNumber,
        auto_scheduled: Boolean(input.autoSchedule && hasOperations),
      },
    });
    void this.temporalService
      ?.startProductionBatchWorkflow({
        organizationId,
        batchId: released.id,
        batchNumber: released.batchNumber,
        scheduledStartAt: released.scheduledStartAt?.toISOString() ?? null,
        triggeredByUserId: tenant.userId,
        triggerSource: "BATCH_RELEASED",
      })
      .catch(() => undefined);

    return released;
  }

  async listBatches(
    tenant: AuthenticatedOrganization,
    query: ListProductionBatchesQuery,
  ) {
    this.resolveVerifiedOrganizationId(tenant);
    const take = Math.min(Math.max(query.limit, 1), 100);
    const search = query.search?.trim();

    const records = await this.prismaService.scoped.productionBatch.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.priority ? { priority: query.priority } : {}),
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.outputItemId ? { outputItemId: query.outputItemId } : {}),
        ...(search
          ? {
              OR: [
                { batchNumber: { contains: search, mode: "insensitive" } },
                { name: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        location: { select: { id: true, code: true, name: true, type: true } },
        bom: { select: { id: true, code: true, name: true, version: true } },
        routing: { select: { id: true, code: true, name: true, version: true } },
        outputItem: {
          select: {
            id: true,
            sku: true,
            name: true,
            type: true,
            unitOfMeasure: true,
          },
        },
        outputLot: {
          select: {
            id: true,
            lotNumber: true,
            batchCode: true,
            onHandQty: true,
            quarantinedQty: true,
            unitCostCents: true,
            expiresAt: true,
          },
        },
        _count: {
          select: {
            consumptions: true,
            operations: true,
            reservations: true,
            qcCheckpoints: true,
            documentAttachments: true,
          },
        },
      },
      take: take + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const hasMore = records.length > take;
    const items = hasMore ? records.slice(0, take) : records;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      organizationId: tenant.organizationId,
      items,
      nextCursor,
    };
  }

  async getBatch(tenant: AuthenticatedOrganization, batchId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const batch = await this.prismaService.scoped.productionBatch.findFirst({
      where: { id: batchId, organizationId },
      include: this.batchInclude(),
    });

    if (!batch) {
      throw new NotFoundException("Production batch was not found.");
    }

    return this.formatBatchResponse(batch);
  }

  async startBatch(
    tenant: AuthenticatedOrganization,
    batchId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.productionBatch.findFirst({
        where: { id: batchId, organizationId },
        include: { operations: { orderBy: { sequence: "asc" } } },
      });
      if (!existing) {
        throw new NotFoundException("Production batch was not found.");
      }
      if (tenant.deviceLocationId && existing.locationId !== tenant.deviceLocationId) {
        throw new ForbiddenException(
          "This device is initialized to a different branch and cannot start this production batch.",
        );
      }
      if (
        existing.status !== ProductionBatchStatus.PLANNED &&
        existing.status !== ProductionBatchStatus.RELEASED
      ) {
        throw new BadRequestException(
          `Only PLANNED or RELEASED production batches can be started (current status: ${existing.status}).`,
        );
      }

      const now = new Date();
      const claimed = await tx.productionBatch.updateMany({
        where: {
          id: batchId,
          organizationId,
          status: existing.status,
        },
        data: {
          status: ProductionBatchStatus.IN_PROGRESS,
          startedAt: existing.startedAt ?? now,
          updatedByUserId: tenant.userId,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          "Production batch state changed concurrently. Refresh and retry.",
        );
      }

      if (existing.operations.length > 0) {
        const firstOp = existing.operations[0]!;
        if (firstOp.status === ProductionOperationStatus.PENDING) {
          await tx.productionOperation.update({
            where: { id: firstOp.id },
            data: { status: ProductionOperationStatus.READY },
          });
        }
      }

      const started = await tx.productionBatch.findFirstOrThrow({
        where: { id: batchId, organizationId },
        include: this.batchInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "production.batch.started",
          resourceType: "ProductionBatch",
          resourceId: started.id,
          metadata: {
            batchNumber: started.batchNumber,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.formatBatchResponse(started);
    });
  }

  async suggestLotsForBatch(
    tenant: AuthenticatedOrganization,
    batchId: string,
    input: Omit<SuggestLotsInput, "locationId"> & { locationId?: string },
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const batch = await this.prismaService.scoped.productionBatch.findFirst({
      where: { id: batchId, organizationId },
      select: { id: true, locationId: true },
    });
    if (!batch) {
      throw new NotFoundException("Production batch was not found.");
    }

    return this.inventoryService.suggestLots(tenant, {
      ...input,
      locationId: input.locationId ?? batch.locationId,
    });
  }

  async consumeMaterials(
    tenant: AuthenticatedOrganization,
    batchId: string,
    input: ConsumeMaterialsInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const result = await this.prismaService.raw.$transaction(async (tx) => {
      const batch = await tx.productionBatch.findFirst({
        where: { id: batchId, organizationId },
        include: { location: true },
      });
      if (!batch) {
        throw new NotFoundException("Production batch was not found.");
      }
      if (tenant.deviceLocationId && batch.locationId !== tenant.deviceLocationId) {
        throw new ForbiddenException(
          "This device is initialized to a different branch and cannot consume materials for this production batch.",
        );
      }

      if (
        batch.status !== ProductionBatchStatus.PLANNED &&
        batch.status !== ProductionBatchStatus.RELEASED &&
        batch.status !== ProductionBatchStatus.IN_PROGRESS
      ) {
        throw new BadRequestException(
          `Cannot consume materials for batch in status "${batch.status}".`,
        );
      }

      const now = new Date();
      if (
        batch.status === ProductionBatchStatus.PLANNED ||
        batch.status === ProductionBatchStatus.RELEASED
      ) {
        await tx.productionBatch.update({
          where: { id: batch.id },
          data: {
            status: ProductionBatchStatus.IN_PROGRESS,
            startedAt: batch.startedAt ?? now,
            updatedByUserId: tenant.userId,
          },
        });
      }

      const createdConsumptions = [];
      for (const reqLine of input.lines) {
        if (reqLine.productionOperationId) {
          const op = await tx.productionOperation.findFirst({
            where: {
              id: reqLine.productionOperationId,
              productionBatchId: batch.id,
              organizationId,
            },
            select: { id: true },
          });
          if (!op) {
            throw new NotFoundException(
              `Production operation "${reqLine.productionOperationId}" was not found on this batch.`,
            );
          }
        }

        const stepConsumptions = await this.executionService.consumeMaterialLineTx(
          tx,
          tenant,
          batch,
          reqLine,
          now,
        );
        createdConsumptions.push(...stepConsumptions);
      }

      await recalculateBatchCosting(tx, organizationId, batch.id);

      const refreshed = await tx.productionBatch.findFirstOrThrow({
        where: { id: batch.id, organizationId },
        include: this.batchInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "production.materials.consumed",
          resourceType: "ProductionBatch",
          resourceId: batch.id,
          metadata: {
            batchNumber: batch.batchNumber,
            consumptionCount: createdConsumptions.length,
            consumptions: createdConsumptions,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.formatBatchResponse(refreshed);
    });

    this.analyticsService.captureDomainEvent({
      event: "production_batch.consumed",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        production_batch_id: result.id,
        batch_number: result.batchNumber,
        line_count: input.lines.length,
      },
    });

    return result;
  }

  async completeBatch(
    tenant: AuthenticatedOrganization,
    batchId: string,
    input: CompleteProductionBatchInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const { result, linkedOrderSync } = await this.prismaService.raw.$transaction(async (tx) => {
      const batch = await tx.productionBatch.findFirst({
        where: { id: batchId, organizationId },
        include: {
          outputItem: true,
          location: true,
          qcCheckpoints: true,
        },
      });

      if (!batch) {
        throw new NotFoundException("Production batch was not found.");
      }
      if (tenant.deviceLocationId && batch.locationId !== tenant.deviceLocationId) {
        throw new ForbiddenException(
          "This device is initialized to a different branch and cannot complete this production batch.",
        );
      }

      if (
        batch.status !== ProductionBatchStatus.PLANNED &&
        batch.status !== ProductionBatchStatus.RELEASED &&
        batch.status !== ProductionBatchStatus.IN_PROGRESS
      ) {
        throw new BadRequestException(
          `Production batch cannot be completed in status "${batch.status}".`,
        );
      }

      // Enforce required recipe/routing task & subtask sign-off before completion
      if (this.tasksService) {
        await this.tasksService.assertRequiredTasksCompletedTx(
          tx,
          organizationId,
          batch.id,
        );
      }

      const now = new Date();
      const plannedOutputMicro = decimalLikeToMicro(
        batch.plannedOutputQtyDecimal,
        batch.plannedOutputQty,
      );
      const actualOutputMicro =
        input.actualOutputQtyDecimal !== undefined &&
        input.actualOutputQtyDecimal !== null &&
        String(input.actualOutputQtyDecimal).trim() !== ""
          ? parseDecimalToMicro(input.actualOutputQtyDecimal)
          : input.actualOutputQty !== undefined
            ? BigInt(input.actualOutputQty) * SCALE_FACTOR
            : plannedOutputMicro;
      const scrapMicro =
        input.scrapQtyDecimal !== undefined &&
        input.scrapQtyDecimal !== null &&
        String(input.scrapQtyDecimal).trim() !== ""
          ? parseDecimalToMicro(input.scrapQtyDecimal)
          : input.scrapQty !== undefined
            ? BigInt(input.scrapQty) * SCALE_FACTOR
            : decimalLikeToMicro(batch.scrapQtyDecimal, batch.scrapQty);
      const actualOutputQty = Math.max(0, microToIntRound(actualOutputMicro));
      const scrapQty = Math.max(0, microToIntRound(scrapMicro));

      // 1. Auto-backflush any remaining BACKFLUSH material reservations
      if (input.backflushRemaining !== false) {
        await this.executionService.backflushReservationsTx(tx, tenant, batch, {
          includeExpired: input.includeExpired,
          now,
        });
      }

      // 2. Release unused material reservations back to StockBalance
      await this.executionService.releaseUnusedReservationsTx(
        tx,
        organizationId,
        batch.id,
      );

      // 3. Determine QC Release Hold gate
      const hasOpenOrFailedQc =
        batch.qcCheckpoints.some(
          (cp) =>
            cp.status === ProductionQcCheckpointStatus.PENDING ||
            cp.status === ProductionQcCheckpointStatus.FAILED,
        ) ||
        (batch.requiresFinalQcRelease && batch.qcCheckpoints.length === 0);
      const anyFailedQc = batch.qcCheckpoints.some(
        (cp) => cp.status === ProductionQcCheckpointStatus.FAILED,
      );
      const holdForQc =
        hasOpenOrFailedQc && batch.qcStatus !== ProductionQcStatus.PASSED;

      const targetStatus = holdForQc
        ? ProductionBatchStatus.QC_HOLD
        : ProductionBatchStatus.COMPLETED;
      const targetQcStatus = holdForQc
        ? anyFailedQc
          ? ProductionQcStatus.FAILED
          : ProductionQcStatus.PENDING
        : batch.qcCheckpoints.length > 0
          ? ProductionQcStatus.PASSED
          : ProductionQcStatus.NOT_REQUIRED;

      const claimed = await tx.productionBatch.updateMany({
        where: {
          id: batch.id,
          organizationId,
          status: batch.status,
        },
        data: {
          status: targetStatus,
          qcStatus: targetQcStatus,
          startedAt: batch.startedAt ?? now,
          completedAt: now,
          actualOutputQty,
          scrapQty,
          actualOutputQtyDecimal: microToDecimalString(actualOutputMicro > 0n ? actualOutputMicro : 0n),
          scrapQtyDecimal: microToDecimalString(scrapMicro > 0n ? scrapMicro : 0n),
          ...(input.notes !== undefined
            ? { notes: input.notes?.trim() || null }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          "Production batch state changed concurrently. Refresh and retry.",
        );
      }

      // 4. Recalculate costing so outputLot gets exact actual unitCostCents
      const costing = await recalculateBatchCosting(tx, organizationId, batch.id);
      const actualUnitCostCents = costing?.actual.unitCostCents ?? 0;

      let outputLotId: string | null = batch.outputLotId;

      if (batch.outputItem && actualOutputMicro > 0n) {
        const manufacturedAt = input.manufacturedAt
          ? new Date(input.manufacturedAt)
          : now;
        const expiresAt = input.expiresAt
          ? new Date(input.expiresAt)
          : computeExpiresAtFromShelfLife(
              manufacturedAt,
              batch.outputItem.shelfLifeDays,
            );
        if (expiresAt && expiresAt.getTime() <= manufacturedAt.getTime()) {
          throw new BadRequestException(
            "Output lot expiration date must be after manufacturing date.",
          );
        }

        const outQtyStr = microToDecimalString(actualOutputMicro);
        const outQtyInt = Math.max(0, microToIntFloor(actualOutputMicro));

        if (input.createOutputLot !== false) {
          const outLot = await tx.stockLot.create({
            data: {
              organizationId,
              itemId: batch.outputItem.id,
              locationId: batch.locationId,
              lotNumber:
                input.outputLotNumber?.trim() ||
                `${batch.batchNumber}-${batch.outputItem.sku}`.slice(0, 80),
              batchCode: input.outputBatchCode?.trim() || batch.batchNumber,
              manufacturedAt,
              expiresAt,
              initialQty: microToDecimalString(actualOutputMicro, 4),
              onHandQty: holdForQc ? 0 : outQtyInt,
              quarantinedQty: holdForQc ? outQtyInt : 0,
              onHandQtyDecimal: holdForQc ? "0" : outQtyStr,
              quarantinedQtyDecimal: holdForQc ? outQtyStr : "0",
              consumedQty: "0",
              unitCostCents: actualUnitCostCents,
            },
          });
          outputLotId = outLot.id;

          await tx.productionBatch.update({
            where: { id: batch.id },
            data: { outputLotId: outLot.id },
          });
        }

        // Only credit sellable StockBalance immediately if NOT held for QC release
        if (!holdForQc && batch.outputItem.trackInventory) {
          const existingBal = await tx.stockBalance.findUnique({
            where: {
              organizationId_itemId_locationId: {
                organizationId,
                itemId: batch.outputItem.id,
                locationId: batch.locationId,
              },
            },
          });
          const nextOnHandMicro = getStockBalanceOnHandMicro(existingBal) + actualOutputMicro;
          const bal = existingBal
            ? await tx.stockBalance.update({
                where: { id: existingBal.id },
                data: {
                  onHandQty: microToIntFloor(nextOnHandMicro),
                  onHandQtyDecimal: microToDecimalString(nextOnHandMicro),
                },
              })
            : await tx.stockBalance.create({
                data: {
                  organizationId,
                  itemId: batch.outputItem.id,
                  locationId: batch.locationId,
                  onHandQty: outQtyInt,
                  onHandQtyDecimal: outQtyStr,
                  reservedQty: 0,
                  reservedQtyDecimal: "0",
                },
              });

          await tx.stockMovement.create({
            data: {
              organizationId,
              itemId: batch.outputItem.id,
              locationId: batch.locationId,
              type: StockMovementType.PRODUCTION_OUTPUT,
              quantityDelta: microToIntRound(actualOutputMicro),
              balanceAfter: bal.onHandQty,
              quantityDeltaDecimal: outQtyStr,
              balanceAfterDecimal: microToDecimalString(nextOnHandMicro),
              enteredQtyDecimal: outQtyStr,
              unitId: batch.outputUnitId ?? null,
              unitCode: batch.outputItem.unitOfMeasure,
              stockLotId: outputLotId,
              referenceType: "ProductionBatch",
              referenceId: batch.id,
              reason: `Completed production batch ${batch.batchNumber} (+${outQtyStr} ${batch.outputItem.unitOfMeasure})`,
              actorUserId: tenant.userId,
            },
          });
        }
      }

      const completed = await tx.productionBatch.findFirstOrThrow({
        where: { id: batch.id, organizationId },
        include: this.batchInclude(),
      });

      const orderSync: LinkedOrderCompletionSyncResult | null = !holdForQc
        ? await allocateProducedStockToLinkedOrderInTx(tx, {
            organizationId,
            batchId: completed.id,
            actorUserId: tenant.userId,
            now,
          })
        : null;

      if (!holdForQc) {
        await tx.b2BProductionScheduleRun.updateMany({
          where: {
            organizationId,
            productionBatchId: completed.id,
            status: { in: ["GENERATED", "BLOCKED_SHORTAGE"] },
          },
          data: {
            status: "COMPLETED",
            completedAt: now,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: holdForQc
            ? "production.batch.qc_hold"
            : "production.batch.completed",
          resourceType: "ProductionBatch",
          resourceId: completed.id,
          metadata: {
            batchNumber: completed.batchNumber,
            status: completed.status,
            actualOutputQty,
            scrapQty,
            outputLotId,
            actualTotalCostCents: completed.actualTotalCostCents,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        result: this.formatBatchResponse(completed),
        linkedOrderSync: orderSync,
      };
    });

    if (
      linkedOrderSync?.shouldNotifyPreorderReady &&
      linkedOrderSync.fulfillmentId
    ) {
      await this.notificationsService
        ?.dispatchFulfillmentNotification(
          tenant,
          {
            fulfillmentId: linkedOrderSync.fulfillmentId,
            eventType: NotificationEventType.PREORDER_READY,
            triggerSource: "AUTO",
          },
          ipAddress,
        )
        .catch(() => undefined);
    }

    this.analyticsService.captureDomainEvent({
      event: "production_batch.completed",
      distinctId: tenant.userId,
      organizationId,
      properties: {
        production_batch_id: result.id,
        batch_number: result.batchNumber,
        status: result.status,
        actual_output_qty: result.actualOutputQty,
        scrap_qty: result.scrapQty,
        actual_total_cost_cents: result.actualTotalCostCents,
      },
    });

    if (result.status === ProductionBatchStatus.COMPLETED) {
      void this.temporalService
        ?.signalProductionBatchCompleted(organizationId, result.id)
        .catch(() => undefined);
    }

    if (
      linkedOrderSync?.planningStatus === OrderPlanningStatus.READY &&
      linkedOrderSync.orderId
    ) {
      void this.temporalService
        ?.signalPreorderProductionCompleted(
          organizationId,
          linkedOrderSync.orderId,
          { batchId: result.id },
        )
        .catch(() => undefined);
    }

    return result;
  }

  async cancelBatch(
    tenant: AuthenticatedOrganization,
    batchId: string,
    reason?: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const result = await this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.productionBatch.findFirst({
        where: { id: batchId, organizationId },
        include: {
          _count: { select: { consumptions: true, timeLogs: true } },
        },
      });

      if (!existing) {
        throw new NotFoundException("Production batch was not found.");
      }

      if (
        existing.status !== ProductionBatchStatus.PLANNED &&
        existing.status !== ProductionBatchStatus.RELEASED &&
        existing.status !== ProductionBatchStatus.IN_PROGRESS
      ) {
        throw new BadRequestException(
          `Production batch cannot be cancelled in status "${existing.status}".`,
        );
      }

      if (existing._count.consumptions > 0 || existing._count.timeLogs > 0) {
        throw new BadRequestException(
          "Cannot cancel a production batch that already has recorded material consumptions or labor time logs.",
        );
      }

      await this.executionService.releaseUnusedReservationsTx(
        tx,
        organizationId,
        existing.id,
      );

      const claimed = await tx.productionBatch.updateMany({
        where: { id: batchId, organizationId, status: existing.status },
        data: {
          status: ProductionBatchStatus.CANCELLED,
          cancelledAt: new Date(),
          updatedByUserId: tenant.userId,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException(
          "Production batch state changed concurrently. Refresh and retry.",
        );
      }

      const cancelled = await tx.productionBatch.findFirstOrThrow({
        where: { id: batchId, organizationId },
        include: this.batchInclude(),
      });

      await markOrderLinkedBatchAttentionInTx(tx, {
        organizationId,
        batchId: cancelled.id,
        actorUserId: tenant.userId,
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "production.batch.cancelled",
          resourceType: "ProductionBatch",
          resourceId: cancelled.id,
          metadata: {
            batchNumber: cancelled.batchNumber,
            previousStatus: existing.status,
            ...(reason ? { reason } : {}),
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.formatBatchResponse(cancelled);
    });

    void this.temporalService
      ?.cancelProductionBatchWorkflow?.(organizationId, result.id, reason)
      ?.catch?.(() => undefined);

    return result;
  }

  async getBatchTraceability(tenant: AuthenticatedOrganization, batchId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const batch = await this.prismaService.scoped.productionBatch.findFirst({
      where: { id: batchId, organizationId },
      include: {
        location: { select: { id: true, code: true, name: true, type: true } },
        bom: { select: { id: true, code: true, name: true, version: true } },
        routing: { select: { id: true, code: true, name: true, version: true } },
        outputItem: {
          select: {
            id: true,
            sku: true,
            name: true,
            type: true,
            unitOfMeasure: true,
          },
        },
        outputLot: {
          select: {
            id: true,
            lotNumber: true,
            batchCode: true,
            initialQty: true,
            onHandQty: true,
            quarantinedQty: true,
            unitCostCents: true,
            manufacturedAt: true,
            expiresAt: true,
          },
        },
        documentAttachments: {
          include: {
            storedObject: { select: STORED_OBJECT_SUMMARY_SELECT },
          },
          orderBy: { createdAt: "desc" },
        },
        consumptions: {
          include: {
            item: {
              select: {
                id: true,
                sku: true,
                name: true,
                type: true,
                unitOfMeasure: true,
              },
            },
            pack: {
              select: {
                id: true,
                code: true,
                name: true,
                unitOfMeasure: true,
                unitsPerPack: true,
              },
            },
            location: { select: { id: true, code: true, name: true } },
            stockLot: {
              include: {
                supplier: { select: { id: true, code: true, name: true } },
                supplierItem: {
                  select: {
                    id: true,
                    supplierSku: true,
                    unitCostCents: true,
                  },
                },
                documentAttachments: {
                  include: {
                    storedObject: { select: STORED_OBJECT_SUMMARY_SELECT },
                  },
                  orderBy: { createdAt: "desc" },
                },
                goodsReceiptLine: {
                  select: {
                    id: true,
                    lotNumber: true,
                    batchCode: true,
                    supplierBatchNumber: true,
                    documentAttachments: {
                      include: {
                        storedObject: { select: STORED_OBJECT_SUMMARY_SELECT },
                      },
                      orderBy: { createdAt: "desc" },
                    },
                    goodsReceipt: {
                      select: {
                        id: true,
                        receiptNumber: true,
                        deliveredAt: true,
                        acceptedAt: true,
                        packingSlipNumber: true,
                        purchaseOrder: {
                          select: {
                            id: true,
                            poNumber: true,
                            supplierId: true,
                          },
                        },
                        documentAttachments: {
                          include: {
                            storedObject: { select: STORED_OBJECT_SUMMARY_SELECT },
                          },
                          orderBy: { createdAt: "desc" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: { consumedAt: "asc" },
        },
      },
    });

    if (!batch) {
      throw new NotFoundException("Production batch was not found.");
    }

    return {
      ...batch,
      documentAttachments: batch.documentAttachments.map((a) =>
        this.attachmentsService.serializeAttachment(a),
      ),
      consumptions: batch.consumptions.map((c) => ({
        ...c,
        stockLot: {
          ...c.stockLot,
          documentAttachments: c.stockLot.documentAttachments.map((a) =>
            this.attachmentsService.serializeAttachment(a),
          ),
          goodsReceiptLine: c.stockLot.goodsReceiptLine
            ? {
                ...c.stockLot.goodsReceiptLine,
                documentAttachments:
                  c.stockLot.goodsReceiptLine.documentAttachments.map((a) =>
                    this.attachmentsService.serializeAttachment(a),
                  ),
                goodsReceipt: {
                  ...c.stockLot.goodsReceiptLine.goodsReceipt,
                  documentAttachments:
                    c.stockLot.goodsReceiptLine.goodsReceipt.documentAttachments.map(
                      (a) => this.attachmentsService.serializeAttachment(a),
                    ),
                },
              }
            : null,
        },
      })),
    };
  }

  async listBatchFiles(tenant: AuthenticatedOrganization, batchId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const batch = await this.prismaService.scoped.productionBatch.findFirst({
      where: { id: batchId, organizationId },
      select: { id: true, batchNumber: true },
    });
    if (!batch) {
      throw new NotFoundException("Production batch was not found.");
    }

    const items = await this.attachmentsService.listForTarget(tenant, {
      productionBatchId: batchId,
    });
    return {
      organizationId,
      productionBatchId: batch.id,
      batchNumber: batch.batchNumber,
      items,
    };
  }

  async addBatchFile(
    tenant: AuthenticatedOrganization,
    batchId: string,
    req: FastifyRequest,
    body: unknown,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const batch = await this.prismaService.scoped.productionBatch.findFirst({
      where: { id: batchId, organizationId },
      select: { id: true },
    });
    if (!batch) {
      throw new NotFoundException("Production batch was not found.");
    }

    return this.attachmentsService.handleUploadOrLinkRequest(tenant, req, body, {
      entityType: StorageEntityType.PRODUCTION_BATCH,
      entityId: batchId,
      target: { productionBatchId: batchId },
    });
  }

  async removeBatchFile(
    tenant: AuthenticatedOrganization,
    batchId: string,
    attachmentId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const batch = await this.prismaService.scoped.productionBatch.findFirst({
      where: { id: batchId, organizationId },
      select: { id: true },
    });
    if (!batch) {
      throw new NotFoundException("Production batch was not found.");
    }

    return this.attachmentsService.removeAttachment(
      tenant,
      attachmentId,
      { productionBatchId: batchId },
      ipAddress,
    );
  }

  async customizeBatchWorkflow(
    tenant: AuthenticatedOrganization,
    batchId: string,
    input: CustomizeBatchWorkflowInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    return this.prismaService.raw.$transaction(async (tx) => {
      const batch = await tx.productionBatch.findFirst({
        where: { id: batchId, organizationId },
        include: {
          operations: { orderBy: { sequence: "asc" } },
          qcCheckpoints: true,
        },
      });

      if (!batch) {
        throw new NotFoundException("Production batch was not found.");
      }

      if (batch.status !== ProductionBatchStatus.PLANNED) {
        throw new BadRequestException(
          `Only batches in PLANNED status can be customized. Current status is ${batch.status}.`,
        );
      }

      const anyStarted = batch.operations.some(
        (op) =>
          op.status !== ProductionOperationStatus.PENDING &&
          op.status !== ProductionOperationStatus.READY,
      );
      if (anyStarted) {
        throw new BadRequestException(
          "Cannot customize workflow because one or more batch operations have already commenced.",
        );
      }

      let newWorkflowProfileId = batch.workflowProfileId;
      let newOperationsData: Array<{
        workCenterId: string;
        sequence: number;
        operationCode: string;
        name: string;
        setupMinutes: number;
        runMinutesPerUnit: number;
        requiresQcGate: boolean;
        qcChecklistTemplate: unknown;
        instructions: string | null;
        productWorkflowOperationId?: string | null;
      }> = [];

      if (input.workflowProfileId) {
        const profile = await tx.productWorkflowProfile.findFirst({
          where: { id: input.workflowProfileId, organizationId, isActive: true },
          include: {
            operations: {
              include: { workCenter: true },
              orderBy: { sequence: "asc" },
            },
          },
        });
        if (!profile) {
          throw new NotFoundException("Product workflow profile was not found.");
        }
        newWorkflowProfileId = profile.id;
        newOperationsData = profile.operations.map((op) => ({
          workCenterId: op.workCenterId,
          sequence: op.sequence,
          operationCode: op.operationCode,
          name: op.name,
          setupMinutes: op.setupMinutes,
          runMinutesPerUnit: op.runMinutesPerUnit,
          requiresQcGate: op.requiresQcGate,
          qcChecklistTemplate: op.qcChecklistTemplate,
          instructions: op.instructions,
          productWorkflowOperationId: op.id,
        }));
      } else if (input.operations && input.operations.length > 0) {
        const wcIds = Array.from(new Set(input.operations.map((o) => o.workCenterId)));
        const workCenters = await tx.workCenter.findMany({
          where: { organizationId, id: { in: wcIds } },
        });
        if (workCenters.length !== wcIds.length) {
          throw new NotFoundException("One or more referenced work centers do not exist.");
        }
        for (const wc of workCenters) {
          if (wc.status === WorkCenterStatus.ARCHIVED) {
            throw new BadRequestException(
              `Archived work center "${wc.code}" cannot be assigned to operations.`,
            );
          }
        }
        newOperationsData = input.operations.map((op) => ({
          workCenterId: op.workCenterId,
          sequence: op.sequence,
          operationCode: op.operationCode.trim().toUpperCase(),
          name: op.name.trim(),
          setupMinutes: op.setupMinutes ?? 0,
          runMinutesPerUnit: op.runMinutesPerUnit ?? 0,
          requiresQcGate: op.requiresQcGate ?? false,
          qcChecklistTemplate: op.qcChecklistTemplate,
          instructions: op.instructions?.trim() || null,
        }));
      }

      if (newOperationsData.length > 0) {
        // Clean up existing operations and their linked in-process QC checkpoints
        await tx.productionQcCheckpoint.deleteMany({
          where: {
            organizationId,
            productionBatchId: batch.id,
            checkpointType: { not: ProductionQcCheckpointType.FINAL_RELEASE },
          },
        });
        await tx.productionOperation.deleteMany({
          where: { organizationId, productionBatchId: batch.id },
        });

        // Compute new standard labor and machine conversion costs
        const unitQty = Math.max(1, batch.plannedOutputQty || 1);
        let standardLaborCostCents = 0;
        let standardMachineCostCents = 0;
        let standardOverheadCostCents = 0;

        const workCenterMap = new Map<string, any>();
        const wcIds = Array.from(new Set(newOperationsData.map((o) => o.workCenterId)));
        const wcs = await tx.workCenter.findMany({
          where: { organizationId, id: { in: wcIds } },
        });
        for (const w of wcs) {
          workCenterMap.set(w.id, w);
        }

        const operationCreates = [];
        for (const op of newOperationsData) {
          const wc = workCenterMap.get(op.workCenterId);
          const plannedRunMinutes = Math.ceil(op.runMinutesPerUnit * unitQty);
          const totalMins = op.setupMinutes + plannedRunMinutes;

          if (wc) {
            const costs = computeTimeLogCosts({
              durationMinutes: totalMins,
              hourlyLaborRateCents: wc.hourlyLaborRateCents,
              hourlyMachineRateCents: wc.hourlyMachineRateCents,
              overheadRateCents: wc.overheadRateCents,
              overheadType: wc.overheadType,
              units: unitQty,
            });
            standardLaborCostCents += costs.laborCostCents;
            standardMachineCostCents += costs.machineCostCents;
            standardOverheadCostCents += costs.overheadCostCents;
          }

          operationCreates.push({
            organizationId,
            productionBatchId: batch.id,
            workCenterId: op.workCenterId,
            sequence: op.sequence,
            operationCode: op.operationCode,
            name: op.name,
            status: ProductionOperationStatus.PENDING,
            plannedSetupMinutes: op.setupMinutes,
            plannedRunMinutes,
            requiresQcGate: op.requiresQcGate,
            instructions: op.instructions,
            productWorkflowOperationId: op.productWorkflowOperationId ?? null,
          });
        }

        await tx.productionOperation.createMany({
          data: operationCreates,
        });

        const createdOps = await tx.productionOperation.findMany({
          where: { organizationId, productionBatchId: batch.id },
          orderBy: { sequence: "asc" },
        });

        for (const opData of newOperationsData) {
          if (opData.requiresQcGate) {
            const matchedOp = createdOps.find((o) => o.sequence === opData.sequence);
            if (matchedOp) {
              await tx.productionQcCheckpoint.create({
                data: {
                  organizationId,
                  productionBatchId: batch.id,
                  productionOperationId: matchedOp.id,
                  checkpointType: ProductionQcCheckpointType.IN_PROCESS,
                  code: `QC-OP-${opData.sequence}`,
                  name: `QC Gate: ${opData.name}`,
                  status: ProductionQcCheckpointStatus.PENDING,
                  checklistTemplate: (opData.qcChecklistTemplate ?? Prisma.DbNull) as Prisma.InputJsonValue,
                },
              });
            }
          }
        }

        const standardTotalCostCents =
          batch.standardMaterialCostCents +
          standardLaborCostCents +
          standardMachineCostCents +
          standardOverheadCostCents;

        const hasQc =
          (input.requiresFinalQcRelease ?? batch.requiresFinalQcRelease) ||
          newOperationsData.some((o) => o.requiresQcGate);

        await tx.productionBatch.update({
          where: { id: batch.id },
          data: {
            workflowProfileId: newWorkflowProfileId,
            standardLaborCostCents,
            standardMachineCostCents,
            standardOverheadCostCents,
            standardTotalCostCents,
            requiresFinalQcRelease: input.requiresFinalQcRelease ?? batch.requiresFinalQcRelease,
            qcStatus: hasQc ? ProductionQcStatus.PENDING : ProductionQcStatus.NOT_REQUIRED,
            notes: input.reason
              ? `${batch.notes ? batch.notes + "\n" : ""}Workflow customized: ${input.reason}`
              : batch.notes,
            updatedByUserId: tenant.userId,
          },
        });
      } else if (input.requiresFinalQcRelease !== undefined) {
        await tx.productionBatch.update({
          where: { id: batch.id },
          data: {
            requiresFinalQcRelease: input.requiresFinalQcRelease,
            qcStatus: input.requiresFinalQcRelease
              ? ProductionQcStatus.PENDING
              : batch.qcStatus,
            updatedByUserId: tenant.userId,
          },
        });
      }

      if (input.qcCheckpoints && input.qcCheckpoints.length > 0) {
        const ops = await tx.productionOperation.findMany({
          where: { organizationId, productionBatchId: batch.id },
        });

        for (const qcInput of input.qcCheckpoints) {
          const matchedOp = qcInput.operationSequence
            ? ops.find((o) => o.sequence === qcInput.operationSequence)
            : null;

          await tx.productionQcCheckpoint.create({
            data: {
              organizationId,
              productionBatchId: batch.id,
              productionOperationId: matchedOp?.id ?? null,
              checkpointType:
                qcInput.checkpointType === "FINAL_RELEASE"
                  ? ProductionQcCheckpointType.FINAL_RELEASE
                  : ProductionQcCheckpointType.IN_PROCESS,
              code: qcInput.code.trim().toUpperCase(),
              name: qcInput.name.trim(),
              status: ProductionQcCheckpointStatus.PENDING,
              checklistTemplate: (qcInput.checklistTemplate ?? Prisma.DbNull) as Prisma.InputJsonValue,
              notes: qcInput.notes?.trim() || null,
            },
          });
        }
      }

      const refreshedBatch = await tx.productionBatch.findFirstOrThrow({
        where: { id: batch.id, organizationId },
        include: this.batchInclude(),
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "production.batch.workflow_customized",
          resourceType: "ProductionBatch",
          resourceId: batch.id,
          metadata: {
            batchNumber: batch.batchNumber,
            workflowProfileId: newWorkflowProfileId,
            reason: input.reason ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return this.formatBatchResponse(refreshedBatch);
    });
  }

  async previewBatchWorkflow(
    tenant: AuthenticatedOrganization,
    batchId: string,
    query: { workflowProfileId?: string },
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);

    const batch = await this.prismaService.scoped.productionBatch.findFirst({
      where: { id: batchId, organizationId },
      include: {
        operations: {
          include: {
            workCenter: true,
          },
          orderBy: { sequence: "asc" },
        },
        qcCheckpoints: {
          orderBy: { createdAt: "asc" },
        },
        workflowProfile: {
          select: { id: true, code: true, name: true, version: true },
        },
      },
    });

    if (!batch) {
      throw new NotFoundException("Production batch was not found.");
    }

    const unitQty = Math.max(1, batch.plannedOutputQty || 1);
    let sourceProfile = batch.workflowProfile;
    let operationsPreview: Array<{
      sequence: number;
      operationCode: string;
      name: string;
      workCenterId: string;
      workCenterCode: string;
      workCenterName: string;
      plannedSetupMinutes: number;
      plannedRunMinutes: number;
      totalMinutes: number;
      requiresQcGate: boolean;
      laborCostCents: number;
      machineCostCents: number;
      overheadCostCents: number;
    }> = [];

    if (query.workflowProfileId) {
      const profile = await this.prismaService.scoped.productWorkflowProfile.findFirst({
        where: { id: query.workflowProfileId, organizationId, isActive: true },
        include: {
          operations: {
            include: { workCenter: true },
            orderBy: { sequence: "asc" },
          },
        },
      });
      if (!profile) {
        throw new NotFoundException("Product workflow profile was not found.");
      }
      sourceProfile = {
        id: profile.id,
        code: profile.code,
        name: profile.name,
        version: profile.version,
      };
      operationsPreview = profile.operations.map((op) => {
        const plannedRunMinutes = Math.ceil(op.runMinutesPerUnit * unitQty);
        const totalMinutes = op.setupMinutes + plannedRunMinutes;
        const costs = computeTimeLogCosts({
          durationMinutes: totalMinutes,
          hourlyLaborRateCents: op.workCenter.hourlyLaborRateCents,
          hourlyMachineRateCents: op.workCenter.hourlyMachineRateCents,
          overheadRateCents: op.workCenter.overheadRateCents,
          overheadType: op.workCenter.overheadType,
          units: unitQty,
        });
        return {
          sequence: op.sequence,
          operationCode: op.operationCode,
          name: op.name,
          workCenterId: op.workCenterId,
          workCenterCode: op.workCenter.code,
          workCenterName: op.workCenter.name,
          plannedSetupMinutes: op.setupMinutes,
          plannedRunMinutes,
          totalMinutes,
          requiresQcGate: op.requiresQcGate,
          laborCostCents: costs.laborCostCents,
          machineCostCents: costs.machineCostCents,
          overheadCostCents: costs.overheadCostCents,
        };
      });
    } else {
      operationsPreview = batch.operations.map((op) => {
        const totalMinutes = op.plannedSetupMinutes + op.plannedRunMinutes;
        const costs = computeTimeLogCosts({
          durationMinutes: totalMinutes,
          hourlyLaborRateCents: op.workCenter.hourlyLaborRateCents,
          hourlyMachineRateCents: op.workCenter.hourlyMachineRateCents,
          overheadRateCents: op.workCenter.overheadRateCents,
          overheadType: op.workCenter.overheadType,
          units: unitQty,
        });
        return {
          sequence: op.sequence,
          operationCode: op.operationCode,
          name: op.name,
          workCenterId: op.workCenterId,
          workCenterCode: op.workCenter.code,
          workCenterName: op.workCenter.name,
          plannedSetupMinutes: op.plannedSetupMinutes,
          plannedRunMinutes: op.plannedRunMinutes,
          totalMinutes,
          requiresQcGate: op.requiresQcGate,
          laborCostCents: costs.laborCostCents,
          machineCostCents: costs.machineCostCents,
          overheadCostCents: costs.overheadCostCents,
        };
      });
    }

    const simulatedLaborCostCents = operationsPreview.reduce((s, o) => s + o.laborCostCents, 0);
    const simulatedMachineCostCents = operationsPreview.reduce((s, o) => s + o.machineCostCents, 0);
    const simulatedOverheadCostCents = operationsPreview.reduce((s, o) => s + o.overheadCostCents, 0);
    const simulatedTotalMinutes = operationsPreview.reduce((s, o) => s + o.totalMinutes, 0);

    return {
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      status: batch.status,
      plannedOutputQty: batch.plannedOutputQty,
      canCustomize: batch.status === ProductionBatchStatus.PLANNED,
      workflowProfile: sourceProfile,
      totalMinutes: simulatedTotalMinutes,
      qcGateCount: operationsPreview.filter((o) => o.requiresQcGate).length,
      costSummary: {
        standardMaterialCostCents: batch.standardMaterialCostCents,
        simulatedLaborCostCents,
        simulatedMachineCostCents,
        simulatedOverheadCostCents,
        simulatedTotalCostCents:
          batch.standardMaterialCostCents +
          simulatedLaborCostCents +
          simulatedMachineCostCents +
          simulatedOverheadCostCents,
      },
      operations: operationsPreview,
    };
  }

  private batchInclude() {
    return {
      location: { select: { id: true, code: true, name: true, type: true } },
      bom: { select: { id: true, code: true, name: true, version: true } },
      routing: { select: { id: true, code: true, name: true, version: true } },
      workflowProfile: { select: { id: true, code: true, name: true, version: true } },
      parentBatch: { select: { id: true, batchNumber: true, status: true } },
      childBatches: {
        select: {
          id: true,
          batchNumber: true,
          status: true,
          plannedOutputQty: true,
          actualOutputQty: true,
        },
      },
      outputItem: {
        select: {
          id: true,
          sku: true,
          name: true,
          type: true,
          unitOfMeasure: true,
        },
      },
      outputLot: {
        select: {
          id: true,
          lotNumber: true,
          batchCode: true,
          initialQty: true,
          onHandQty: true,
          quarantinedQty: true,
          unitCostCents: true,
          expiresAt: true,
        },
      },
      reservations: {
        include: {
          item: {
            select: { id: true, sku: true, name: true, unitOfMeasure: true },
          },
          unit: {
            select: { id: true, code: true, symbol: true, name: true },
          },
        },
        orderBy: { createdAt: "asc" as const },
      },
      addons: {
        orderBy: { createdAt: "asc" as const },
      },
      operations: {
        include: {
          workCenter: { select: { id: true, code: true, name: true } },
          productWorkflowOperation: { select: { id: true, operationCode: true, name: true } },
        },
        orderBy: { sequence: "asc" as const },
      },
      qcCheckpoints: {
        orderBy: { createdAt: "asc" as const },
      },
      documentAttachments: {
        include: {
          storedObject: { select: STORED_OBJECT_SUMMARY_SELECT },
        },
        orderBy: { createdAt: "desc" as const },
      },
      consumptions: {
        include: {
          item: {
            select: {
              id: true,
              sku: true,
              name: true,
              type: true,
              unitOfMeasure: true,
            },
          },
          pack: {
            select: {
              id: true,
              code: true,
              name: true,
              unitOfMeasure: true,
              unitsPerPack: true,
            },
          },
          location: { select: { id: true, code: true, name: true } },
          stockLot: {
            select: {
              id: true,
              lotNumber: true,
              batchCode: true,
              supplierBatchNumber: true,
              supplierSku: true,
              expiresAt: true,
              onHandQty: true,
              consumedQty: true,
              unitCostCents: true,
              supplier: { select: { id: true, code: true, name: true } },
              supplierItem: { select: { id: true, supplierSku: true } },
            },
          },
        },
        orderBy: { consumedAt: "desc" as const },
      },
    } as const;
  }

  private formatBatchResponse<
    T extends {
      documentAttachments?: Array<{
        storedObject?: {
          id: string;
          originalName: string;
          mimeType: string;
          sizeBytes: bigint | number;
          status: any;
          entityType: any;
          entityId: string | null;
          createdAt: Date;
        } | null;
      }>;
    },
  >(batch: T) {
    return {
      ...batch,
      ...(batch.documentAttachments
        ? {
            documentAttachments: batch.documentAttachments.map((a) =>
              this.attachmentsService.serializeAttachment(a),
            ),
          }
        : {}),
    };
  }

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId();
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new BadRequestException("Active organization context mismatch.");
    }
    return tenant.organizationId;
  }
}
