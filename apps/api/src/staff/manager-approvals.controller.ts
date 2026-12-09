import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { ManagerApprovalsService } from "./manager-approvals.service.js";

const approvalEntityTypeEnum = z.enum([
  "ATTENDANCE_APPROVAL",
  "WORK_ITEM_REVIEW",
  "SHIFT_SWAP",
  "SHIFT_HANDOVER",
  "TRANSFER_REQUEST",
]);

const listApprovalsQuerySchema = z.object({
  entityType: approvalEntityTypeEnum.optional(),
  locationId: z.string().trim().min(1).optional(),
  departmentId: z.string().trim().min(1).optional(),
  overdueOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const batchDecideSchema = z.object({
  decisions: z
    .array(
      z.object({
        entityType: approvalEntityTypeEnum,
        entityId: z.string().trim().min(1),
        decision: z.enum(["APPROVE", "REJECT"]),
        note: z.string().trim().max(2000).nullable().optional(),
        approvedOvertimeMinutes: z
          .number()
          .int()
          .min(0)
          .max(1440)
          .nullable()
          .optional(),
        targetStatus: z.enum(["IN_PROGRESS", "TODO"]).optional(),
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
      }),
    )
    .min(1)
    .max(100),
  continueOnError: z.boolean().optional(),
});

@Controller("api/v1/manager-approvals")
@RequireActiveOrganization()
export class ManagerApprovalsController {
  constructor(
    @Inject(ManagerApprovalsService)
    private readonly managerApprovalsService: ManagerApprovalsService,
  ) {}

  @Get()
  @RequiredOrgPermissions({ workShift: ["read"] })
  async listApprovals(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listApprovalsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid manager approvals query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.managerApprovalsService.getApprovalsInbox(tenant, parsed.data);
  }

  @Get("summary")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async getApprovalsSummary(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listApprovalsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid manager approvals summary query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.managerApprovalsService.getApprovalsSummary(
      tenant,
      parsed.data,
    );
  }

  @Post("batch-decide")
  @RequiredOrgPermissions({ workShift: ["read"] })
  async batchDecide(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = batchDecideSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid manager batch approval payload.",
        issues: parsed.error.issues,
      });
    }
    return this.managerApprovalsService.batchDecide(
      tenant,
      parsed.data,
      req.ip,
    );
  }
}
