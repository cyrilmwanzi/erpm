import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import {
  ItemType,
  StockMovementType,
  StockTransferRequestStatus,
  StockTransferStatus,
  TransferPriority,
  TransferVarianceReason,
} from "@scace/db";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { InventoryService } from "./inventory.service.js";

const listBalancesQuerySchema = z.object({
  locationId: z.string().trim().min(1).optional(),
  itemId: z.string().trim().min(1).optional(),
  lowStockOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const listMovementsQuerySchema = z.object({
  locationId: z.string().trim().min(1).optional(),
  itemId: z.string().trim().min(1).optional(),
  type: z
    .enum([
      StockMovementType.RECEIPT,
      StockMovementType.ADJUSTMENT,
      StockMovementType.TRANSFER_OUT,
      StockMovementType.TRANSFER_IN,
      StockMovementType.PRODUCTION_CONSUMPTION,
      StockMovementType.PRODUCTION_OUTPUT,
    ])
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const listLotsQuerySchema = z.object({
  locationId: z.string().trim().min(1).optional(),
  itemId: z.string().trim().min(1).optional(),
  supplierId: z.string().trim().min(1).optional(),
  supplierItemId: z.string().trim().min(1).optional(),
  supplierBatchNumber: z.string().trim().min(1).max(100).optional(),
  itemType: z
    .enum([
      ItemType.SELLABLE,
      ItemType.MERCH,
      ItemType.RAW_MATERIAL,
      ItemType.SERVICE,
      ItemType.CONSUMABLE,
    ])
    .optional(),
  lotNumber: z.string().trim().min(1).max(80).optional(),
  expiringBefore: z.string().datetime().optional(),
  includeZero: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const suggestLotsSchema = z.object({
  itemId: z.string().trim().min(1),
  locationId: z.string().trim().min(1),
  strategy: z.enum(["FEFO", "FIFO"]).default("FEFO"),
  packId: z.string().trim().min(1).nullable().optional(),
  packQty: z.number().int().min(0).max(1_000_000).optional(),
  looseBaseQty: z.number().int().min(0).max(10_000_000).optional(),
  baseQty: z.number().int().min(1).max(10_000_000).optional(),
  includeExpired: z.boolean().optional(),
});

const adjustStockSchema = z.object({
  itemId: z.string().trim().min(1),
  locationId: z.string().trim().min(1),
  quantityDelta: z
    .number()
    .int()
    .refine((n) => n !== 0, "quantityDelta cannot be 0."),
  reason: z.string().trim().min(1).max(500),
});

const transferPriorityEnum = z.enum([
  TransferPriority.LOW,
  TransferPriority.NORMAL,
  TransferPriority.HIGH,
  TransferPriority.URGENT,
]);

const createTransferRequestSchema = z.object({
  requestNumber: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/)
    .optional(),
  fromLocationId: z.string().trim().min(1),
  toLocationId: z.string().trim().min(1),
  departmentId: z.string().trim().min(1).nullable().optional(),
  priority: transferPriorityEnum.optional(),
  neededByAt: z.string().datetime().nullable().optional(),
  reason: z.string().trim().max(1000).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  submitImmediately: z.boolean().optional(),
  lines: z
    .array(
      z.object({
        itemId: z.string().trim().min(1),
        requestedQty: z.number().int().min(1).max(1_000_000),
        notes: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .min(1)
    .max(100),
});

const updateTransferRequestSchema = z.object({
  priority: transferPriorityEnum.optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  neededByAt: z.string().datetime().nullable().optional(),
  reason: z.string().trim().max(1000).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  lines: z
    .array(
      z.object({
        itemId: z.string().trim().min(1),
        requestedQty: z.number().int().min(1).max(1_000_000),
        notes: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .min(1)
    .max(100)
    .optional(),
});

const listTransferRequestsQuerySchema = z.object({
  status: z
    .enum([
      StockTransferRequestStatus.DRAFT,
      StockTransferRequestStatus.SUBMITTED,
      StockTransferRequestStatus.APPROVED,
      StockTransferRequestStatus.CONVERTED,
      StockTransferRequestStatus.REJECTED,
      StockTransferRequestStatus.CANCELLED,
    ])
    .optional(),
  priority: transferPriorityEnum.optional(),
  fromLocationId: z.string().trim().min(1).optional(),
  toLocationId: z.string().trim().min(1).optional(),
  departmentId: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const approveTransferRequestSchema = z.object({
  decisionNote: z.string().trim().max(1000).nullable().optional(),
  transferNumber: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/)
    .optional(),
  transferNotes: z.string().trim().max(1000).nullable().optional(),
  lineApprovals: z
    .array(
      z.object({
        itemId: z.string().trim().min(1),
        approvedQty: z.number().int().min(0).max(1_000_000),
        notes: z.string().trim().max(500).nullable().optional(),
      }),
    )
    .max(100)
    .optional(),
});

const rejectTransferRequestSchema = z.object({
  decisionNote: z.string().trim().max(1000).nullable().optional(),
});

const cancelTransferRequestSchema = z.object({
  reason: z.string().trim().min(1).max(500).optional(),
});

const createTransferSchema = z.object({
  transferNumber: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/)
    .optional(),
  fromLocationId: z.string().trim().min(1),
  toLocationId: z.string().trim().min(1),
  priority: transferPriorityEnum.optional(),
  notes: z.string().trim().max(1000).optional(),
  packingNotes: z.string().trim().max(1000).optional(),
  reserveStock: z.boolean().optional(),
  lines: z
    .array(
      z.object({
        itemId: z.string().trim().min(1),
        quantity: z.number().int().min(1).max(1_000_000),
      }),
    )
    .min(1)
    .max(100),
});

const listTransfersQuerySchema = z.object({
  status: z
    .enum([
      StockTransferStatus.DRAFT,
      StockTransferStatus.PARTIALLY_DISPATCHED,
      StockTransferStatus.IN_TRANSIT,
      StockTransferStatus.PARTIALLY_RECEIVED,
      StockTransferStatus.RECEIVED,
      StockTransferStatus.RECEIVED_WITH_VARIANCE,
      StockTransferStatus.CANCELLED,
    ])
    .optional(),
  priority: transferPriorityEnum.optional(),
  fromLocationId: z.string().trim().min(1).optional(),
  toLocationId: z.string().trim().min(1).optional(),
  transferRequestId: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const dispatchTransferSchema = z.object({
  lines: z
    .array(
      z.object({
        itemId: z.string().trim().min(1),
        dispatchQty: z.number().int().min(1).max(1_000_000),
        lotAllocations: z
          .array(
            z.object({
              stockLotId: z.string().trim().min(1),
              quantity: z.number().int().min(1).max(1_000_000),
            }),
          )
          .max(50)
          .optional(),
      }),
    )
    .min(1)
    .max(100)
    .optional(),
  closeRemainingReservation: z.boolean().optional(),
  carrierName: z.string().trim().max(120).nullable().optional(),
  vehicleNumber: z.string().trim().max(64).nullable().optional(),
  trackingNumber: z.string().trim().max(120).nullable().optional(),
  sealNumber: z.string().trim().max(64).nullable().optional(),
  packageCount: z.number().int().min(1).max(100_000).nullable().optional(),
  totalWeightKg: z.number().min(0).max(1_000_000).nullable().optional(),
  packingNotes: z.string().trim().max(1000).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const receiveTransferSchema = z.object({
  lines: z
    .array(
      z.object({
        itemId: z.string().trim().min(1),
        receivedGoodQty: z.number().int().min(0).max(1_000_000),
        damagedQty: z.number().int().min(0).max(1_000_000).optional(),
        varianceReason: z
          .enum([
            TransferVarianceReason.NONE,
            TransferVarianceReason.SHORT_SHIPPED,
            TransferVarianceReason.DAMAGED_IN_TRANSIT,
            TransferVarianceReason.EXPIRED_ON_ARRIVAL,
            TransferVarianceReason.MISPICKED,
            TransferVarianceReason.OTHER,
          ])
          .optional(),
        varianceNotes: z.string().trim().max(1000).nullable().optional(),
      }),
    )
    .min(1)
    .max(100)
    .optional(),
  closeWithVariance: z.boolean().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const downloadPackingListQuerySchema = z.object({
  format: z.enum(["pdf", "csv"]).default("pdf"),
});

const cancelTransferSchema = z.object({
  reason: z.string().trim().min(1).max(500).optional(),
});

@Controller("api/v1/inventory")
@RequireActiveOrganization()
export class InventoryController {
  constructor(
    @Inject(InventoryService)
    private readonly inventoryService: InventoryService,
  ) {}

  @Get("balances")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async listBalances(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listBalancesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid stock balance query parameters.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.listBalances(tenant, parsed.data);
  }

  @Get("movements")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async listMovements(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listMovementsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid stock movement query parameters.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.listMovements(tenant, parsed.data);
  }

  @Get("lots")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async listLots(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listLotsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid stock lot query parameters.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.listLots(tenant, parsed.data);
  }

  @Post("lots/suggest")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async suggestLots(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = suggestLotsSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid lot allocation suggestion payload.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.suggestLots(tenant, parsed.data);
  }

  @Get("lots/:lotId/traceability")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async getLotTraceability(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("lotId") lotId: string,
  ) {
    return this.inventoryService.getLotTraceability(tenant, lotId);
  }

  @Get("lots/:lotId/files")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async listLotFiles(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("lotId") lotId: string,
  ) {
    return this.inventoryService.listLotFiles(tenant, lotId);
  }

  @Post("lots/:lotId/files")
  @RequiredOrgPermissions({ inventory: ["adjust"] })
  async addLotFile(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("lotId") lotId: string,
    @Req() req: FastifyRequest,
    @Body() body: unknown,
  ) {
    return this.inventoryService.addLotFile(tenant, lotId, req, body);
  }

  @Delete("lots/:lotId/files/:attachmentId")
  @RequiredOrgPermissions({ inventory: ["adjust"] })
  async removeLotFile(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("lotId") lotId: string,
    @Param("attachmentId") attachmentId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.inventoryService.removeLotFile(
      tenant,
      lotId,
      attachmentId,
      req.ip,
    );
  }

  @Post("adjustments")
  @RequiredOrgPermissions({ inventory: ["adjust"] })
  async adjustStock(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = adjustStockSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid stock adjustment payload.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.adjustStock(tenant, parsed.data, req.ip);
  }

  @Get("transfer-requests")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async listTransferRequests(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listTransferRequestsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid transfer request query parameters.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.listTransferRequests(tenant, parsed.data);
  }

  @Post("transfer-requests")
  @RequiredOrgPermissions({ inventory: ["transfer"] })
  async createTransferRequest(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createTransferRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid transfer request payload.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.createTransferRequest(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  @Get("transfer-requests/:requestId")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async getTransferRequest(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("requestId") requestId: string,
  ) {
    return this.inventoryService.getTransferRequest(tenant, requestId);
  }

  @Patch("transfer-requests/:requestId")
  @RequiredOrgPermissions({ inventory: ["transfer"] })
  async updateTransferRequest(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("requestId") requestId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateTransferRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid transfer request update payload.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.updateTransferRequest(
      tenant,
      requestId,
      parsed.data,
      req.ip,
    );
  }

  @Post("transfer-requests/:requestId/submit")
  @RequiredOrgPermissions({ inventory: ["transfer"] })
  async submitTransferRequest(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("requestId") requestId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.inventoryService.submitTransferRequest(
      tenant,
      requestId,
      req.ip,
    );
  }

  @Post("transfer-requests/:requestId/approve")
  @RequiredOrgPermissions({ inventory: ["approveTransfer"] })
  async approveTransferRequest(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("requestId") requestId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = approveTransferRequestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid transfer request approval payload.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.approveTransferRequest(
      tenant,
      requestId,
      parsed.data,
      req.ip,
    );
  }

  @Post("transfer-requests/:requestId/reject")
  @RequiredOrgPermissions({ inventory: ["approveTransfer"] })
  async rejectTransferRequest(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("requestId") requestId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = rejectTransferRequestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid transfer request rejection payload.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.rejectTransferRequest(
      tenant,
      requestId,
      parsed.data.decisionNote,
      req.ip,
    );
  }

  @Post("transfer-requests/:requestId/cancel")
  @RequiredOrgPermissions({ inventory: ["transfer"] })
  async cancelTransferRequest(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("requestId") requestId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = cancelTransferRequestSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid transfer request cancellation payload.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.cancelTransferRequest(
      tenant,
      requestId,
      parsed.data.reason,
      req.ip,
    );
  }

  @Get("transfers")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async listTransfers(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listTransfersQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid stock transfer query parameters.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.listTransfers(tenant, parsed.data);
  }

  @Post("transfers")
  @RequiredOrgPermissions({ inventory: ["transfer"] })
  async createTransfer(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createTransferSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid stock transfer payload.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.createTransfer(tenant, parsed.data, req.ip);
  }

  @Get("transfers/:transferId")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async getTransfer(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("transferId") transferId: string,
  ) {
    return this.inventoryService.getTransfer(tenant, transferId);
  }

  @Get("transfers/:transferId/packing-list")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async getTransferPackingList(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("transferId") transferId: string,
  ) {
    return this.inventoryService.getTransferPackingList(tenant, transferId);
  }

  @Get("transfers/:transferId/packing-list/download")
  @RequiredOrgPermissions({ inventory: ["read"] })
  async downloadTransferPackingList(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("transferId") transferId: string,
    @Query() query: unknown,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ) {
    const parsed = downloadPackingListQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid packing list download query parameters.",
        issues: parsed.error.issues,
      });
    }

    const exported = await this.inventoryService.downloadTransferPackingList(
      tenant,
      transferId,
      parsed.data.format,
      req.ip,
    );

    reply.header("Content-Type", exported.contentType);
    reply.header(
      "Content-Disposition",
      `attachment; filename="${exported.filename}"`,
    );
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Cache-Control", "private, no-store");
    return reply.send(exported.body);
  }

  @Post("transfers/:transferId/dispatch")
  @RequiredOrgPermissions({ inventory: ["transfer"] })
  async dispatchTransfer(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("transferId") transferId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = dispatchTransferSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid stock transfer dispatch payload.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.dispatchTransfer(
      tenant,
      transferId,
      parsed.data,
      req.ip,
    );
  }

  @Post("transfers/:transferId/receive")
  @RequiredOrgPermissions({ inventory: ["transfer"] })
  async receiveTransfer(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("transferId") transferId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = receiveTransferSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid stock transfer receive payload.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.receiveTransfer(
      tenant,
      transferId,
      parsed.data,
      req.ip,
    );
  }

  @Post("transfers/:transferId/cancel")
  @RequiredOrgPermissions({ inventory: ["transfer"] })
  async cancelTransfer(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("transferId") transferId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = cancelTransferSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid transfer cancellation payload.",
        issues: parsed.error.issues,
      });
    }

    return this.inventoryService.cancelTransfer(
      tenant,
      transferId,
      parsed.data.reason,
      req.ip,
    );
  }
}
