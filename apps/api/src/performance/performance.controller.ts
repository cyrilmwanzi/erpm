import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from "@nestjs/common";
import {
  PerformanceGoalStatus,
  PerformanceRatingTier,
  PerformanceReviewStatus,
  ReviewCycleFrequency,
  ReviewCycleStatus,
} from "@scace/db";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { PerformanceService } from "./performance.service.js";

const dateStringSchema = z
  .string()
  .trim()
  .min(1)
  .refine((v) => !Number.isNaN(new Date(v).getTime()), {
    message: "Must be a valid ISO date or datetime string.",
  });

const competencyRubricItemSchema = z.object({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(160),
  weightPct: z.number().int().min(1).max(100),
});

const competencyRatingEntrySchema = z.object({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().max(160).optional(),
  score: z.number().min(0).max(100),
  comment: z.string().trim().max(1000).optional(),
});

const upsertScoringConfigSchema = z.object({
  attendanceWeightPct: z.number().int().min(0).max(100).optional(),
  workItemWeightPct: z.number().int().min(0).max(100).optional(),
  productionWeightPct: z.number().int().min(0).max(100).optional(),
  goalWeightPct: z.number().int().min(0).max(100).optional(),
  lateGraceMinutes: z.number().int().min(0).max(120).optional(),
  exceedsMinScore: z.number().int().min(1).max(100).optional(),
  meetsPlusMinScore: z.number().int().min(1).max(100).optional(),
  meetsMinScore: z.number().int().min(1).max(100).optional(),
  developingMinScore: z.number().int().min(0).max(100).optional(),
  defaultCompetencies: z.array(competencyRubricItemSchema).max(20).nullable().optional(),
});

const computeKpiQuerySchema = z.object({
  from: dateStringSchema,
  to: dateStringSchema,
  cycleId: z.string().trim().min(1).optional(),
});

const leaderboardQuerySchema = z.object({
  from: dateStringSchema,
  to: dateStringSchema,
  departmentId: z.string().trim().min(1).optional(),
  teamId: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const createGoalSchema = z.object({
  staffId: z.string().trim().min(1),
  cycleId: z.string().trim().min(1).nullable().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).nullable().optional(),
  metricName: z.string().trim().max(120).nullable().optional(),
  targetValue: z.number().positive().max(1_000_000_000),
  currentValue: z.number().min(0).max(1_000_000_000).optional(),
  unit: z.string().trim().max(40).nullable().optional(),
  weightPct: z.number().int().min(1).max(100).optional(),
  dueAt: dateStringSchema.nullable().optional(),
});

const goalStatusEnum = z.enum([
  PerformanceGoalStatus.DRAFT,
  PerformanceGoalStatus.ACTIVE,
  PerformanceGoalStatus.ACHIEVED,
  PerformanceGoalStatus.MISSED,
  PerformanceGoalStatus.CANCELLED,
]);

const updateGoalProgressSchema = z.object({
  currentValue: z.number().min(0).max(1_000_000_000).optional(),
  status: goalStatusEnum.optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

const listGoalsQuerySchema = z.object({
  staffId: z.string().trim().min(1).optional(),
  cycleId: z.string().trim().min(1).optional(),
  status: goalStatusEnum.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const cycleFrequencyEnum = z.enum([
  ReviewCycleFrequency.WEEKLY,
  ReviewCycleFrequency.MONTHLY,
  ReviewCycleFrequency.QUARTERLY,
  ReviewCycleFrequency.ANNUAL,
  ReviewCycleFrequency.PROBATION,
  ReviewCycleFrequency.AD_HOC,
]);

const cycleStatusEnum = z.enum([
  ReviewCycleStatus.DRAFT,
  ReviewCycleStatus.ACTIVE,
  ReviewCycleStatus.CALIBRATING,
  ReviewCycleStatus.CLOSED,
  ReviewCycleStatus.ARCHIVED,
]);

const reviewStatusEnum = z.enum([
  PerformanceReviewStatus.DRAFT,
  PerformanceReviewStatus.SELF_REVIEW,
  PerformanceReviewStatus.MANAGER_REVIEW,
  PerformanceReviewStatus.CALIBRATED,
  PerformanceReviewStatus.SHARED,
  PerformanceReviewStatus.ACKNOWLEDGED,
]);

const ratingTierEnum = z.enum([
  PerformanceRatingTier.EXCEEDS,
  PerformanceRatingTier.MEETS_PLUS,
  PerformanceRatingTier.MEETS,
  PerformanceRatingTier.DEVELOPING,
  PerformanceRatingTier.NEEDS_IMPROVEMENT,
]);

const createCycleSchema = z.object({
  code: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).nullable().optional(),
  frequency: cycleFrequencyEnum.optional(),
  periodStart: dateStringSchema,
  periodEnd: dateStringSchema,
  selfReviewDueAt: dateStringSchema.nullable().optional(),
  managerReviewDueAt: dateStringSchema.nullable().optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  competencyRubric: z.array(competencyRubricItemSchema).max(20).nullable().optional(),
});

const launchCycleSchema = z.object({
  staffIds: z.array(z.string().trim().min(1)).max(500).optional(),
  requireSelfReview: z.boolean().optional(),
});

const listCyclesQuerySchema = z.object({
  status: cycleStatusEnum.optional(),
  frequency: cycleFrequencyEnum.optional(),
  departmentId: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const listReviewsQuerySchema = z.object({
  cycleId: z.string().trim().min(1).optional(),
  staffId: z.string().trim().min(1).optional(),
  reviewerStaffId: z.string().trim().min(1).optional(),
  status: reviewStatusEnum.optional(),
  ratingTier: ratingTierEnum.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().trim().min(1).optional(),
});

const submitSelfAssessmentSchema = z.object({
  selfRatingScore: z.number().min(0).max(100),
  selfCompetencyRatings: z
    .array(competencyRatingEntrySchema)
    .max(30)
    .nullable()
    .optional(),
  selfSummary: z.string().trim().max(4000).nullable().optional(),
});

const submitManagerEvaluationSchema = z.object({
  managerRatingScore: z.number().min(0).max(100),
  managerCompetencyRatings: z
    .array(competencyRatingEntrySchema)
    .max(30)
    .nullable()
    .optional(),
  managerSummary: z.string().trim().max(4000).nullable().optional(),
  strengths: z.string().trim().max(2000).nullable().optional(),
  improvements: z.string().trim().max(2000).nullable().optional(),
  actionPlan: z.string().trim().max(4000).nullable().optional(),
  systemWeightPct: z.number().int().min(0).max(100).optional(),
});

const calibrateReviewSchema = z.object({
  finalScore: z.number().min(0).max(100).optional(),
  ratingTier: ratingTierEnum.optional(),
  calibrationNotes: z.string().trim().max(2000).nullable().optional(),
  shareWithStaff: z.boolean().optional(),
});

const acknowledgeReviewSchema = z.object({
  note: z.string().trim().max(2000).nullable().optional(),
});

@Controller("api/v1/performance")
@RequireActiveOrganization()
export class PerformanceController {
  constructor(
    @Inject(PerformanceService)
    private readonly performanceService: PerformanceService,
  ) {}

  // ==========================================
  // Scoring Config
  // ==========================================

  @Get("config")
  @RequiredOrgPermissions({ performanceReview: ["read"] })
  async getScoringConfig(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
  ) {
    return this.performanceService.getScoringConfig(tenant);
  }

  @Put("config")
  @RequiredOrgPermissions({ performanceReview: ["manageCycles"] })
  async upsertScoringConfig(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = upsertScoringConfigSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid performance scoring config payload.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.upsertScoringConfig(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  // ==========================================
  // Automated KPI Metrics & Leaderboard
  // ==========================================

  @Get("metrics/staff/:staffId")
  @RequiredOrgPermissions({ performanceReview: ["read"] })
  async computeStaffKpiMetrics(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("staffId") staffId: string,
    @Query() query: unknown,
  ) {
    const parsed = computeKpiQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid KPI metrics query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.computeStaffKpiMetrics(
      tenant,
      staffId,
      parsed.data,
    );
  }

  @Get("leaderboard")
  @RequiredOrgPermissions({ performanceReview: ["read"] })
  async getTeamLeaderboard(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = leaderboardQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid performance leaderboard query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.getTeamLeaderboard(tenant, parsed.data);
  }

  // ==========================================
  // Goals
  // ==========================================

  @Post("goals")
  @RequiredOrgPermissions({ performanceReview: ["create"] })
  async createGoal(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createGoalSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid performance goal payload.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.createGoal(tenant, parsed.data, req.ip);
  }

  @Get("goals")
  @RequiredOrgPermissions({ performanceReview: ["read"] })
  async listGoals(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listGoalsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid performance goals query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.listGoals(tenant, parsed.data);
  }

  @Patch("goals/:goalId")
  @RequiredOrgPermissions({ performanceReview: ["evaluate"] })
  async updateGoalProgress(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("goalId") goalId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateGoalProgressSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid performance goal update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.updateGoalProgress(
      tenant,
      goalId,
      parsed.data,
      req.ip,
    );
  }

  // ==========================================
  // Review Cycles
  // ==========================================

  @Post("cycles")
  @RequiredOrgPermissions({ performanceReview: ["manageCycles"] })
  async createReviewCycle(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createCycleSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid review cycle payload.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.createReviewCycle(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  @Get("cycles")
  @RequiredOrgPermissions({ performanceReview: ["read"] })
  async listReviewCycles(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listCyclesQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid review cycles query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.listReviewCycles(tenant, parsed.data);
  }

  @Get("cycles/:cycleId")
  @RequiredOrgPermissions({ performanceReview: ["read"] })
  async getReviewCycle(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("cycleId") cycleId: string,
  ) {
    return this.performanceService.getReviewCycle(tenant, cycleId);
  }

  @Post("cycles/:cycleId/launch")
  @RequiredOrgPermissions({ performanceReview: ["manageCycles"] })
  async launchReviewCycle(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("cycleId") cycleId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = launchCycleSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid review cycle launch payload.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.launchReviewCycle(
      tenant,
      cycleId,
      parsed.data,
      req.ip,
    );
  }

  @Post("cycles/:cycleId/close")
  @RequiredOrgPermissions({ performanceReview: ["manageCycles"] })
  async closeReviewCycle(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("cycleId") cycleId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.performanceService.closeReviewCycle(tenant, cycleId, req.ip);
  }

  // ==========================================
  // Performance Reviews / Valuations
  // ==========================================

  @Get("reviews")
  @RequiredOrgPermissions({ performanceReview: ["read"] })
  async listReviews(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listReviewsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid performance reviews query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.listReviews(tenant, parsed.data);
  }

  @Get("reviews/:reviewId")
  @RequiredOrgPermissions({ performanceReview: ["read"] })
  async getReview(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("reviewId") reviewId: string,
  ) {
    return this.performanceService.getReview(tenant, reviewId);
  }

  @Post("reviews/:reviewId/refresh-metrics")
  @RequiredOrgPermissions({ performanceReview: ["evaluate"] })
  async refreshReviewMetrics(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("reviewId") reviewId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.performanceService.refreshReviewMetrics(
      tenant,
      reviewId,
      req.ip,
    );
  }

  @Post("reviews/:reviewId/self-assessment")
  @RequiredOrgPermissions({ performanceReview: ["selfAssess"] })
  async submitSelfAssessment(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("reviewId") reviewId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = submitSelfAssessmentSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid self-assessment payload.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.submitSelfAssessment(
      tenant,
      reviewId,
      parsed.data,
      req.ip,
    );
  }

  @Post("reviews/:reviewId/manager-evaluation")
  @RequiredOrgPermissions({ performanceReview: ["evaluate"] })
  async submitManagerEvaluation(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("reviewId") reviewId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = submitManagerEvaluationSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid manager evaluation payload.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.submitManagerEvaluation(
      tenant,
      reviewId,
      parsed.data,
      req.ip,
    );
  }

  @Post("reviews/:reviewId/calibrate")
  @RequiredOrgPermissions({ performanceReview: ["calibrate"] })
  async calibrateReview(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("reviewId") reviewId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = calibrateReviewSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid review calibration payload.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.calibrateReview(
      tenant,
      reviewId,
      parsed.data,
      req.ip,
    );
  }

  @Post("reviews/:reviewId/acknowledge")
  @RequiredOrgPermissions({ performanceReview: ["selfAssess"] })
  async acknowledgeReview(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("reviewId") reviewId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = acknowledgeReviewSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid review acknowledgement payload.",
        issues: parsed.error.issues,
      });
    }
    return this.performanceService.acknowledgeReview(
      tenant,
      reviewId,
      parsed.data,
      req.ip,
    );
  }
}
