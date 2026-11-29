import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  AttendanceLogStatus,
  OrganizationContext,
  PerformanceGoalStatus,
  PerformanceRatingTier,
  PerformanceReviewStatus,
  Prisma,
  ProductionOperationStatus,
  ProductionQcCheckpointStatus,
  ReviewCycleFrequency,
  ReviewCycleStatus,
  StaffShiftStatus,
  StaffStatus,
  WorkItemStatus,
} from "@scace/db";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { normalizeUtcDate } from "../staff/staff.utils.js";

export interface UpsertScoringConfigInput {
  attendanceWeightPct?: number;
  workItemWeightPct?: number;
  productionWeightPct?: number;
  goalWeightPct?: number;
  lateGraceMinutes?: number;
  exceedsMinScore?: number;
  meetsPlusMinScore?: number;
  meetsMinScore?: number;
  developingMinScore?: number;
  defaultCompetencies?: Array<{ code: string; name: string; weightPct: number }> | null;
}

export interface ComputeStaffKpiQuery {
  from: string;
  to: string;
  cycleId?: string;
}

export interface TeamLeaderboardQuery {
  from: string;
  to: string;
  departmentId?: string;
  teamId?: string;
  limit?: number;
}

export interface CreateGoalInput {
  staffId: string;
  cycleId?: string | null;
  title: string;
  description?: string | null;
  metricName?: string | null;
  targetValue: number;
  currentValue?: number;
  unit?: string | null;
  weightPct?: number;
  dueAt?: string | null;
}

export interface UpdateGoalProgressInput {
  currentValue?: number;
  status?: PerformanceGoalStatus;
  notes?: string | null;
}

export interface ListGoalsQuery {
  staffId?: string;
  cycleId?: string;
  status?: PerformanceGoalStatus;
  limit: number;
  cursor?: string;
}

export interface CreateReviewCycleInput {
  code?: string;
  name: string;
  description?: string | null;
  frequency?: ReviewCycleFrequency;
  periodStart: string;
  periodEnd: string;
  selfReviewDueAt?: string | null;
  managerReviewDueAt?: string | null;
  departmentId?: string | null;
  competencyRubric?: Array<{ code: string; name: string; weightPct: number }> | null;
}

export interface LaunchReviewCycleInput {
  staffIds?: string[];
  requireSelfReview?: boolean;
}

export interface ListReviewCyclesQuery {
  status?: ReviewCycleStatus;
  frequency?: ReviewCycleFrequency;
  departmentId?: string;
  limit: number;
  cursor?: string;
}

export interface CompetencyRatingEntry {
  code: string;
  name?: string;
  score: number;
  comment?: string;
}

export interface SubmitSelfAssessmentInput {
  selfRatingScore: number;
  selfCompetencyRatings?: CompetencyRatingEntry[] | null;
  selfSummary?: string | null;
}

export interface SubmitManagerEvaluationInput {
  managerRatingScore: number;
  managerCompetencyRatings?: CompetencyRatingEntry[] | null;
  managerSummary?: string | null;
  strengths?: string | null;
  improvements?: string | null;
  actionPlan?: string | null;
  systemWeightPct?: number;
}

export interface CalibrateReviewInput {
  finalScore?: number;
  ratingTier?: PerformanceRatingTier;
  calibrationNotes?: string | null;
  shareWithStaff?: boolean;
}

export interface AcknowledgeReviewInput {
  note?: string | null;
}

export interface ListReviewsQuery {
  cycleId?: string;
  staffId?: string;
  reviewerStaffId?: string;
  status?: PerformanceReviewStatus;
  ratingTier?: PerformanceRatingTier;
  limit: number;
  cursor?: string;
}

const DEFAULT_COMPETENCIES = [
  { code: "EXECUTION", name: "Execution & Reliability", weightPct: 35 },
  { code: "QUALITY", name: "Quality & Accuracy", weightPct: 30 },
  { code: "COLLABORATION", name: "Teamwork & Communication", weightPct: 20 },
  { code: "INITIATIVE", name: "Process Improvement & Initiative", weightPct: 15 },
];

function generateCode(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

function clampScore(val: number): number {
  return Number(Math.max(0, Math.min(100, val)).toFixed(2));
}

function resolveTierFromScore(
  score: number,
  cfg: {
    exceedsMinScore: number;
    meetsPlusMinScore: number;
    meetsMinScore: number;
    developingMinScore: number;
  },
): PerformanceRatingTier {
  if (score >= cfg.exceedsMinScore) return PerformanceRatingTier.EXCEEDS;
  if (score >= cfg.meetsPlusMinScore) return PerformanceRatingTier.MEETS_PLUS;
  if (score >= cfg.meetsMinScore) return PerformanceRatingTier.MEETS;
  if (score >= cfg.developingMinScore) return PerformanceRatingTier.DEVELOPING;
  return PerformanceRatingTier.NEEDS_IMPROVEMENT;
}

@Injectable()
export class PerformanceService {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
  ) {}

  private resolveVerifiedOrganizationId(tenant: AuthenticatedOrganization): string {
    const contextOrgId = OrganizationContext.getOrganizationId() ?? null;
    if (contextOrgId && contextOrgId !== tenant.organizationId) {
      throw new ForbiddenException(
        "Organization context mismatch detected during request.",
      );
    }
    return tenant.organizationId;
  }

  private async getOrDefaultConfigTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ) {
    const existing = await tx.performanceScoringConfig.findUnique({
      where: { organizationId },
    });
    if (existing) return existing;
    return {
      id: "default",
      organizationId,
      attendanceWeightPct: 25,
      workItemWeightPct: 30,
      productionWeightPct: 30,
      goalWeightPct: 15,
      lateGraceMinutes: 10,
      exceedsMinScore: 90,
      meetsPlusMinScore: 80,
      meetsMinScore: 65,
      developingMinScore: 50,
      defaultCompetencies: DEFAULT_COMPETENCIES,
      updatedByUserId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  async getScoringConfig(tenant: AuthenticatedOrganization) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.getOrDefaultConfigTx(
      this.prismaService.scoped as unknown as Prisma.TransactionClient,
      organizationId,
    );
  }

  async upsertScoringConfig(
    tenant: AuthenticatedOrganization,
    input: UpsertScoringConfigInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const current = await this.getOrDefaultConfigTx(tx, organizationId);

      const attendanceWeightPct =
        input.attendanceWeightPct ?? current.attendanceWeightPct;
      const workItemWeightPct =
        input.workItemWeightPct ?? current.workItemWeightPct;
      const productionWeightPct =
        input.productionWeightPct ?? current.productionWeightPct;
      const goalWeightPct = input.goalWeightPct ?? current.goalWeightPct;

      const weightSum =
        attendanceWeightPct +
        workItemWeightPct +
        productionWeightPct +
        goalWeightPct;
      if (weightSum !== 100) {
        throw new BadRequestException(
          `Scoring weights must total 100% (received ${weightSum}%).`,
        );
      }

      const exceedsMinScore = input.exceedsMinScore ?? current.exceedsMinScore;
      const meetsPlusMinScore =
        input.meetsPlusMinScore ?? current.meetsPlusMinScore;
      const meetsMinScore = input.meetsMinScore ?? current.meetsMinScore;
      const developingMinScore =
        input.developingMinScore ?? current.developingMinScore;

      if (
        !(
          exceedsMinScore > meetsPlusMinScore &&
          meetsPlusMinScore > meetsMinScore &&
          meetsMinScore > developingMinScore &&
          developingMinScore >= 0
        )
      ) {
        throw new BadRequestException(
          "Rating tier score thresholds must strictly descend (exceeds > meetsPlus > meets > developing >= 0).",
        );
      }

      const saved = await tx.performanceScoringConfig.upsert({
        where: { organizationId },
        create: {
          organizationId,
          attendanceWeightPct,
          workItemWeightPct,
          productionWeightPct,
          goalWeightPct,
          lateGraceMinutes: input.lateGraceMinutes ?? current.lateGraceMinutes,
          exceedsMinScore,
          meetsPlusMinScore,
          meetsMinScore,
          developingMinScore,
          defaultCompetencies: (input.defaultCompetencies ??
            DEFAULT_COMPETENCIES) as unknown as Prisma.InputJsonValue,
          updatedByUserId: tenant.userId,
        },
        update: {
          attendanceWeightPct,
          workItemWeightPct,
          productionWeightPct,
          goalWeightPct,
          ...(input.lateGraceMinutes !== undefined
            ? { lateGraceMinutes: input.lateGraceMinutes }
            : {}),
          exceedsMinScore,
          meetsPlusMinScore,
          meetsMinScore,
          developingMinScore,
          ...(input.defaultCompetencies !== undefined
            ? {
                defaultCompetencies: input.defaultCompetencies as unknown as Prisma.InputJsonValue,
              }
            : {}),
          updatedByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "performance.config_updated",
          resourceType: "PerformanceScoringConfig",
          resourceId: saved.id,
          metadata: {
            attendanceWeightPct,
            workItemWeightPct,
            productionWeightPct,
            goalWeightPct,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return saved;
    });
  }

  // ==========================================
  // Automated Quantitative KPI Aggregation
  // ==========================================

  private async computeStaffKpiMetricsTx(
    tx: Prisma.TransactionClient,
    organizationId: string,
    staffId: string,
    fromDate: Date,
    toDate: Date,
    cycleId?: string,
  ) {
    const staff = await tx.staffProfile.findFirst({
      where: { id: staffId, organizationId },
      select: {
        id: true,
        employeeCode: true,
        displayName: true,
        jobTitle: true,
        departmentId: true,
        managerStaffId: true,
      },
    });
    if (!staff) {
      throw new NotFoundException("Staff profile was not found.");
    }

    const cfg = await this.getOrDefaultConfigTx(tx, organizationId);
    const rangeEnd = new Date(normalizeUtcDate(toDate).getTime() + 86_400_000);
    const rangeStart = normalizeUtcDate(fromDate);

    const [
      shifts,
      attendanceLogs,
      workItems,
      productionOps,
      qcCheckpoints,
      goals,
    ] = await Promise.all([
      tx.staffShift.findMany({
        where: {
          organizationId,
          staffId,
          shiftDate: { gte: rangeStart, lt: rangeEnd },
          status: {
            notIn: [StaffShiftStatus.DRAFT, StaffShiftStatus.CANCELLED],
          },
        },
      }),
      tx.staffAttendanceLog.findMany({
        where: {
          organizationId,
          staffId,
          clockInAt: { gte: rangeStart, lt: rangeEnd },
        },
      }),
      tx.workItem.findMany({
        where: {
          organizationId,
          assignedStaffId: staffId,
          status: { not: WorkItemStatus.CANCELLED },
          OR: [
            { completedAt: { gte: rangeStart, lt: rangeEnd } },
            { dueAt: { gte: rangeStart, lt: rangeEnd } },
            { createdAt: { gte: rangeStart, lt: rangeEnd } },
          ],
        },
      }),
      tx.productionOperation.findMany({
        where: {
          organizationId,
          assignedStaffId: staffId,
          status: { not: ProductionOperationStatus.CANCELLED },
          OR: [
            { completedAt: { gte: rangeStart, lt: rangeEnd } },
            { scheduledStartAt: { gte: rangeStart, lt: rangeEnd } },
          ],
        },
      }),
      tx.productionQcCheckpoint.findMany({
        where: {
          organizationId,
          conductedByStaffId: staffId,
          inspectedAt: { gte: rangeStart, lt: rangeEnd },
        },
      }),
      tx.performanceGoal.findMany({
        where: {
          organizationId,
          staffId,
          status: { not: PerformanceGoalStatus.CANCELLED },
          ...(cycleId ? { cycleId } : {}),
        },
      }),
    ]);

    // 1. Attendance & Shift Adherence Metrics
    const scheduledShiftCount = shifts.length;
    const completedShiftCount = shifts.filter(
      (s) => s.status === StaffShiftStatus.COMPLETED,
    ).length;
    const noShowShiftCount = shifts.filter(
      (s) => s.status === StaffShiftStatus.NO_SHOW,
    ).length;
    const plannedShiftMinutes = shifts.reduce(
      (sum, s) => sum + s.plannedWorkMinutes,
      0,
    );
    const totalClockIns = attendanceLogs.length;
    const onTimeClockIns = attendanceLogs.filter(
      (a) => a.lateMinutes === 0 && a.status !== AttendanceLogStatus.MISSED,
    ).length;
    const totalLateMinutes = attendanceLogs.reduce(
      (sum, a) => sum + a.lateMinutes,
      0,
    );
    const totalWorkedMinutes = attendanceLogs.reduce(
      (sum, a) => sum + a.workedMinutes,
      0,
    );
    const totalOvertimeMinutes = attendanceLogs.reduce(
      (sum, a) => sum + a.overtimeMinutes,
      0,
    );

    const hasAttendanceSignal = scheduledShiftCount > 0 || totalClockIns > 0;
    let attendanceScore = 100;
    if (hasAttendanceSignal) {
      const shiftCompletionRate =
        scheduledShiftCount > 0
          ? ((scheduledShiftCount - noShowShiftCount) / scheduledShiftCount) *
            100
          : 100;
      const onTimeRate =
        totalClockIns > 0 ? (onTimeClockIns / totalClockIns) * 100 : 100;
      const adherenceAvg =
        attendanceLogs.filter((a) => a.adherencePct !== null).length > 0
          ? attendanceLogs
              .filter((a) => a.adherencePct !== null)
              .reduce((sum, a) => sum + (a.adherencePct ?? 0), 0) /
            attendanceLogs.filter((a) => a.adherencePct !== null).length
          : plannedShiftMinutes > 0 && totalWorkedMinutes > 0
            ? Math.min(100, (totalWorkedMinutes / plannedShiftMinutes) * 100)
            : 100;
      attendanceScore = clampScore(
        shiftCompletionRate * 0.4 + onTimeRate * 0.35 + adherenceAvg * 0.25,
      );
    }

    // 2. Work Item Execution & SLA Metrics
    const assignedWorkItemCount = workItems.length;
    const completedWorkItems = workItems.filter(
      (w) => w.status === WorkItemStatus.DONE,
    );
    const completedWorkItemCount = completedWorkItems.length;
    const slaBreachedCount = workItems.filter((w) => w.slaBreached).length;
    const onTimeWorkItemCount = completedWorkItems.filter(
      (w) => !w.slaBreached,
    ).length;

    const estimatedTotalMins = completedWorkItems.reduce(
      (sum, w) => sum + w.estimatedMinutes,
      0,
    );
    const actualWorkItemMins = completedWorkItems.reduce(
      (sum, w) => sum + w.actualMinutes,
      0,
    );

    const hasWorkItemSignal = assignedWorkItemCount > 0;
    let workItemScore = 100;
    if (hasWorkItemSignal) {
      const completionRate =
        (completedWorkItemCount / assignedWorkItemCount) * 100;
      const onTimeSlaRate =
        completedWorkItemCount > 0
          ? (onTimeWorkItemCount / completedWorkItemCount) * 100
          : slaBreachedCount > 0
            ? 0
            : 100;
      const timeEfficiency =
        estimatedTotalMins > 0 && actualWorkItemMins > 0
          ? Math.min(100, (estimatedTotalMins / actualWorkItemMins) * 100)
          : 100;
      workItemScore = clampScore(
        completionRate * 0.45 + onTimeSlaRate * 0.35 + timeEfficiency * 0.2,
      );
    }

    // 3. Production Output, Time Efficiency & Quality Yield Metrics
    const completedOps = productionOps.filter(
      (o) => o.status === ProductionOperationStatus.COMPLETED,
    );
    const totalProducedQty = completedOps.reduce(
      (sum, o) => sum + o.completedQty,
      0,
    );
    const totalScrapQty = completedOps.reduce((sum, o) => sum + o.scrapQty, 0);
    const plannedOpMinutes = completedOps.reduce(
      (sum, o) => sum + o.plannedSetupMinutes + o.plannedRunMinutes,
      0,
    );
    const actualOpMinutes = completedOps.reduce(
      (sum, o) => sum + o.actualSetupMinutes + o.actualRunMinutes,
      0,
    );
    const qcInspectedCount = qcCheckpoints.length;
    const qcPassedCount = qcCheckpoints.filter(
      (q) =>
        q.status === ProductionQcCheckpointStatus.PASSED ||
        q.status === ProductionQcCheckpointStatus.WAIVED,
    ).length;

    const hasProductionSignal =
      productionOps.length > 0 || qcInspectedCount > 0;
    let productionScore = 100;
    const yieldPct =
      totalProducedQty + totalScrapQty > 0
        ? (totalProducedQty / (totalProducedQty + totalScrapQty)) * 100
        : 100;
    const opEfficiencyPct =
      plannedOpMinutes > 0 && actualOpMinutes > 0
        ? Math.min(100, (plannedOpMinutes / actualOpMinutes) * 100)
        : 100;
    const qcPassRatePct =
      qcInspectedCount > 0 ? (qcPassedCount / qcInspectedCount) * 100 : 100;

    if (hasProductionSignal) {
      const opCompletionRate =
        productionOps.length > 0
          ? (completedOps.length / productionOps.length) * 100
          : 100;
      productionScore = clampScore(
        yieldPct * 0.35 +
          opEfficiencyPct * 0.25 +
          qcPassRatePct * 0.2 +
          opCompletionRate * 0.2,
      );
    }

    // 4. Goals Attainment
    const hasGoalSignal = goals.length > 0;
    let goalScore = 100;
    if (hasGoalSignal) {
      const totalWeight = goals.reduce(
        (sum, g) => sum + Math.max(1, g.weightPct),
        0,
      );
      const weightedSum = goals.reduce(
        (sum, g) => sum + g.progressPct * Math.max(1, g.weightPct),
        0,
      );
      goalScore = clampScore(weightedSum / Math.max(1, totalWeight));
    }

    // Re-normalize weights across active signals so non-production staff aren't penalized
    const activePillars: Array<{ weight: number; score: number }> = [];
    if (hasAttendanceSignal) {
      activePillars.push({
        weight: cfg.attendanceWeightPct,
        score: attendanceScore,
      });
    }
    if (hasWorkItemSignal) {
      activePillars.push({
        weight: cfg.workItemWeightPct,
        score: workItemScore,
      });
    }
    if (hasProductionSignal) {
      activePillars.push({
        weight: cfg.productionWeightPct,
        score: productionScore,
      });
    }
    if (hasGoalSignal) {
      activePillars.push({ weight: cfg.goalWeightPct, score: goalScore });
    }

    let systemScore = 0;
    if (activePillars.length > 0) {
      const totalActiveWeight = activePillars.reduce(
        (sum, p) => sum + p.weight,
        0,
      );
      systemScore = clampScore(
        activePillars.reduce(
          (sum, p) => sum + (p.score * p.weight) / Math.max(1, totalActiveWeight),
          0,
        ),
      );
    }

    const ratingTier = resolveTierFromScore(systemScore, cfg);

    return {
      staff,
      window: {
        from: rangeStart.toISOString(),
        to: toDate.toISOString(),
      },
      scores: {
        attendanceScore,
        workItemScore,
        productionScore,
        goalScore,
        systemScore,
        ratingTier,
      },
      signals: {
        hasAttendanceSignal,
        hasWorkItemSignal,
        hasProductionSignal,
        hasGoalSignal,
      },
      metrics: {
        attendance: {
          scheduledShiftCount,
          completedShiftCount,
          noShowShiftCount,
          plannedShiftMinutes,
          totalClockIns,
          onTimeClockIns,
          totalLateMinutes,
          totalWorkedMinutes,
          totalOvertimeMinutes,
        },
        workItems: {
          assignedCount: assignedWorkItemCount,
          completedCount: completedWorkItemCount,
          onTimeCount: onTimeWorkItemCount,
          slaBreachedCount,
          estimatedMinutes: estimatedTotalMins,
          actualMinutes: actualWorkItemMins,
        },
        production: {
          assignedOperationCount: productionOps.length,
          completedOperationCount: completedOps.length,
          totalProducedQty,
          totalScrapQty,
          yieldPct: Number(yieldPct.toFixed(2)),
          plannedMinutes: plannedOpMinutes,
          actualMinutes: actualOpMinutes,
          efficiencyPct: Number(opEfficiencyPct.toFixed(2)),
          qcInspectedCount,
          qcPassedCount,
          qcPassRatePct: Number(qcPassRatePct.toFixed(2)),
        },
        goals: {
          count: goals.length,
          achievedCount: goals.filter(
            (g) => g.status === PerformanceGoalStatus.ACHIEVED,
          ).length,
          weightedProgressPct: goalScore,
        },
      },
    };
  }

  async computeStaffKpiMetrics(
    tenant: AuthenticatedOrganization,
    staffId: string,
    query: ComputeStaffKpiQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.computeStaffKpiMetricsTx(
      this.prismaService.scoped as unknown as Prisma.TransactionClient,
      organizationId,
      staffId,
      new Date(query.from),
      new Date(query.to),
      query.cycleId,
    );
  }

  async getTeamLeaderboard(
    tenant: AuthenticatedOrganization,
    query: TeamLeaderboardQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const staffList = await this.prismaService.scoped.staffProfile.findMany({
      where: {
        organizationId,
        status: StaffStatus.ACTIVE,
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        ...(query.teamId
          ? {
              teamMemberships: {
                some: { teamId: query.teamId, isActive: true },
              },
            }
          : {}),
      },
      select: { id: true },
      take: Math.min(Math.max(query.limit ?? 50, 1), 200),
    });

    const fromDate = new Date(query.from);
    const toDate = new Date(query.to);

    const evaluations = [];
    for (const s of staffList) {
      const res = await this.computeStaffKpiMetricsTx(
        this.prismaService.scoped as unknown as Prisma.TransactionClient,
        organizationId,
        s.id,
        fromDate,
        toDate,
      );
      evaluations.push(res);
    }

    evaluations.sort((a, b) => b.scores.systemScore - a.scores.systemScore);
    const avgSystemScore =
      evaluations.length > 0
        ? Number(
            (
              evaluations.reduce((sum, e) => sum + e.scores.systemScore, 0) /
              evaluations.length
            ).toFixed(2),
          )
        : 0;

    return {
      window: { from: fromDate.toISOString(), to: toDate.toISOString() },
      staffCount: evaluations.length,
      averageSystemScore: avgSystemScore,
      leaderboard: evaluations,
    };
  }

  // ==========================================
  // Performance Goals
  // ==========================================

  async createGoal(
    tenant: AuthenticatedOrganization,
    input: CreateGoalInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    if (input.targetValue <= 0) {
      throw new BadRequestException("Goal targetValue must be positive.");
    }

    return this.prismaService.raw.$transaction(async (tx) => {
      const staff = await tx.staffProfile.findFirst({
        where: { id: input.staffId, organizationId },
      });
      if (!staff) throw new NotFoundException("Staff profile was not found.");

      if (input.cycleId) {
        const cycle = await tx.performanceReviewCycle.findFirst({
          where: { id: input.cycleId, organizationId },
        });
        if (!cycle) throw new NotFoundException("Review cycle was not found.");
      }

      const currentValue = Math.max(0, input.currentValue ?? 0);
      const progressPct = clampScore((currentValue / input.targetValue) * 100);
      const achieved = progressPct >= 100;

      const goal = await tx.performanceGoal.create({
        data: {
          organizationId,
          staffId: staff.id,
          cycleId: input.cycleId ?? null,
          title: input.title.trim(),
          description: input.description ?? null,
          metricName: input.metricName ?? null,
          targetValue: input.targetValue,
          currentValue,
          unit: input.unit ?? null,
          weightPct: input.weightPct ?? 100,
          progressPct,
          status: achieved
            ? PerformanceGoalStatus.ACHIEVED
            : PerformanceGoalStatus.ACTIVE,
          dueAt: input.dueAt ? new Date(input.dueAt) : null,
          achievedAt: achieved ? new Date() : null,
          createdByUserId: tenant.userId,
        },
        include: {
          staff: { select: { id: true, displayName: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "performance.goal_created",
          resourceType: "PerformanceGoal",
          resourceId: goal.id,
          metadata: {
            staffId: staff.id,
            title: goal.title,
            targetValue: goal.targetValue,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return goal;
    });
  }

  async updateGoalProgress(
    tenant: AuthenticatedOrganization,
    goalId: string,
    input: UpdateGoalProgressInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const existing = await tx.performanceGoal.findFirst({
        where: { id: goalId, organizationId },
      });
      if (!existing) {
        throw new NotFoundException("Performance goal was not found.");
      }

      const currentValue =
        input.currentValue !== undefined
          ? Math.max(0, input.currentValue)
          : existing.currentValue;
      const progressPct = clampScore(
        (currentValue / Math.max(0.0001, existing.targetValue)) * 100,
      );

      let status = input.status ?? existing.status;
      let achievedAt = existing.achievedAt;
      if (!input.status && status === PerformanceGoalStatus.ACTIVE && progressPct >= 100) {
        status = PerformanceGoalStatus.ACHIEVED;
        achievedAt = new Date();
      } else if (input.status === PerformanceGoalStatus.ACHIEVED && !achievedAt) {
        achievedAt = new Date();
      }

      const updated = await tx.performanceGoal.update({
        where: { id: existing.id },
        data: {
          currentValue,
          progressPct,
          status,
          achievedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "performance.goal_updated",
          resourceType: "PerformanceGoal",
          resourceId: updated.id,
          metadata: {
            currentValue,
            progressPct,
            status,
            notes: input.notes ?? null,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async listGoals(tenant: AuthenticatedOrganization, query: ListGoalsQuery) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const rows = await this.prismaService.scoped.performanceGoal.findMany({
      where: {
        organizationId,
        ...(query.staffId ? { staffId: query.staffId } : {}),
        ...(query.cycleId ? { cycleId: query.cycleId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        staff: { select: { id: true, displayName: true, employeeCode: true } },
        cycle: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    };
  }

  // ==========================================
  // Review Cycles & Structured Valuations
  // ==========================================

  async createReviewCycle(
    tenant: AuthenticatedOrganization,
    input: CreateReviewCycleInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const periodStart = normalizeUtcDate(input.periodStart);
    const periodEnd = normalizeUtcDate(input.periodEnd);
    if (periodEnd.getTime() < periodStart.getTime()) {
      throw new BadRequestException("periodEnd cannot precede periodStart.");
    }

    const code = (input.code?.trim() || generateCode("CYC")).toUpperCase();

    return this.prismaService.raw.$transaction(async (tx) => {
      if (input.departmentId) {
        const dept = await tx.department.findFirst({
          where: { id: input.departmentId, organizationId },
        });
        if (!dept) throw new NotFoundException("Department was not found.");
      }

      const existingCode = await tx.performanceReviewCycle.findUnique({
        where: { organizationId_code: { organizationId, code } },
      });
      if (existingCode) {
        throw new ConflictException(`Review cycle code "${code}" already exists.`);
      }

      const cfg = await this.getOrDefaultConfigTx(tx, organizationId);

      const cycle = await tx.performanceReviewCycle.create({
        data: {
          organizationId,
          code,
          name: input.name.trim(),
          description: input.description ?? null,
          frequency: input.frequency ?? ReviewCycleFrequency.QUARTERLY,
          status: ReviewCycleStatus.DRAFT,
          periodStart,
          periodEnd,
          selfReviewDueAt: input.selfReviewDueAt
            ? new Date(input.selfReviewDueAt)
            : null,
          managerReviewDueAt: input.managerReviewDueAt
            ? new Date(input.managerReviewDueAt)
            : null,
          departmentId: input.departmentId ?? null,
          competencyRubric: (input.competencyRubric ??
            cfg.defaultCompetencies ??
            DEFAULT_COMPETENCIES) as unknown as Prisma.InputJsonValue,
          weightsSnapshot: {
            attendanceWeightPct: cfg.attendanceWeightPct,
            workItemWeightPct: cfg.workItemWeightPct,
            productionWeightPct: cfg.productionWeightPct,
            goalWeightPct: cfg.goalWeightPct,
          } as Prisma.InputJsonValue,
          createdByUserId: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "performance.cycle_created",
          resourceType: "PerformanceReviewCycle",
          resourceId: cycle.id,
          metadata: { code: cycle.code, name: cycle.name } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return cycle;
    });
  }

  async launchReviewCycle(
    tenant: AuthenticatedOrganization,
    cycleId: string,
    input: LaunchReviewCycleInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const cycle = await tx.performanceReviewCycle.findFirst({
        where: { id: cycleId, organizationId },
      });
      if (!cycle) {
        throw new NotFoundException("Performance review cycle was not found.");
      }
      if (
        cycle.status === ReviewCycleStatus.CLOSED ||
        cycle.status === ReviewCycleStatus.ARCHIVED
      ) {
        throw new BadRequestException(
          `Cannot launch review cycle in status "${cycle.status}".`,
        );
      }

      const staffList = await tx.staffProfile.findMany({
        where: {
          organizationId,
          status: StaffStatus.ACTIVE,
          ...(cycle.departmentId ? { departmentId: cycle.departmentId } : {}),
          ...(input.staffIds && input.staffIds.length > 0
            ? { id: { in: input.staffIds } }
            : {}),
        },
      });

      const requireSelfReview = input.requireSelfReview ?? true;
      const initialReviewStatus = requireSelfReview
        ? PerformanceReviewStatus.SELF_REVIEW
        : PerformanceReviewStatus.MANAGER_REVIEW;

      const createdReviews = [];
      for (const st of staffList) {
        const existingReview = await tx.performanceReview.findUnique({
          where: { cycleId_staffId: { cycleId: cycle.id, staffId: st.id } },
        });
        if (existingReview) continue;

        const kpi = await this.computeStaffKpiMetricsTx(
          tx,
          organizationId,
          st.id,
          cycle.periodStart,
          cycle.periodEnd,
          cycle.id,
        );

        const review = await tx.performanceReview.create({
          data: {
            organizationId,
            reviewNumber: generateCode("REV"),
            cycleId: cycle.id,
            staffId: st.id,
            reviewerStaffId: st.managerStaffId,
            status: initialReviewStatus,
            periodStart: cycle.periodStart,
            periodEnd: cycle.periodEnd,
            metricsSnapshot: kpi.metrics as unknown as Prisma.InputJsonValue,
            attendanceScore: kpi.scores.attendanceScore,
            workItemScore: kpi.scores.workItemScore,
            productionScore: kpi.scores.productionScore,
            goalScore: kpi.scores.goalScore,
            systemScore: kpi.scores.systemScore,
            finalScore: kpi.scores.systemScore,
            ratingTier: kpi.scores.ratingTier,
          },
        });
        createdReviews.push(review);
      }

      const updatedCycle = await tx.performanceReviewCycle.update({
        where: { id: cycle.id },
        data: { status: ReviewCycleStatus.ACTIVE },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "performance.cycle_launched",
          resourceType: "PerformanceReviewCycle",
          resourceId: cycle.id,
          metadata: {
            reviewsCreated: createdReviews.length,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return {
        cycle: updatedCycle,
        reviewsCreated: createdReviews.length,
        reviews: createdReviews,
      };
    });
  }

  async listReviewCycles(
    tenant: AuthenticatedOrganization,
    query: ListReviewCyclesQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const rows = await this.prismaService.scoped.performanceReviewCycle.findMany({
      where: {
        organizationId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.frequency ? { frequency: query.frequency } : {}),
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      },
      include: {
        department: { select: { id: true, code: true, name: true } },
        _count: { select: { reviews: true, goals: true } },
      },
      orderBy: { periodStart: "desc" },
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    };
  }

  async getReviewCycle(tenant: AuthenticatedOrganization, cycleId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const cycle = await this.prismaService.scoped.performanceReviewCycle.findFirst({
      where: { id: cycleId, organizationId },
      include: {
        department: { select: { id: true, code: true, name: true } },
        reviews: {
          include: {
            staff: { select: { id: true, displayName: true, employeeCode: true, jobTitle: true } },
            reviewerStaff: { select: { id: true, displayName: true } },
          },
          orderBy: { finalScore: "desc" },
        },
      },
    });
    if (!cycle) {
      throw new NotFoundException("Performance review cycle was not found.");
    }
    return cycle;
  }

  async closeReviewCycle(
    tenant: AuthenticatedOrganization,
    cycleId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const cycle = await tx.performanceReviewCycle.findFirst({
        where: { id: cycleId, organizationId },
      });
      if (!cycle) {
        throw new NotFoundException("Performance review cycle was not found.");
      }

      const updated = await tx.performanceReviewCycle.update({
        where: { id: cycle.id },
        data: {
          status: ReviewCycleStatus.CLOSED,
          closedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "performance.cycle_closed",
          resourceType: "PerformanceReviewCycle",
          resourceId: cycle.id,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async listReviews(
    tenant: AuthenticatedOrganization,
    query: ListReviewsQuery,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const rows = await this.prismaService.scoped.performanceReview.findMany({
      where: {
        organizationId,
        ...(query.cycleId ? { cycleId: query.cycleId } : {}),
        ...(query.staffId ? { staffId: query.staffId } : {}),
        ...(query.reviewerStaffId
          ? { reviewerStaffId: query.reviewerStaffId }
          : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.ratingTier ? { ratingTier: query.ratingTier } : {}),
      },
      include: {
        cycle: { select: { id: true, code: true, name: true, status: true } },
        staff: {
          select: {
            id: true,
            displayName: true,
            employeeCode: true,
            jobTitle: true,
          },
        },
        reviewerStaff: { select: { id: true, displayName: true } },
      },
      orderBy: [{ finalScore: "desc" }, { createdAt: "desc" }],
      take: limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    };
  }

  async getReview(tenant: AuthenticatedOrganization, reviewId: string) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    const review = await this.prismaService.scoped.performanceReview.findFirst({
      where: { id: reviewId, organizationId },
      include: {
        cycle: true,
        staff: {
          select: {
            id: true,
            displayName: true,
            employeeCode: true,
            jobTitle: true,
            department: { select: { id: true, name: true } },
          },
        },
        reviewerStaff: { select: { id: true, displayName: true } },
      },
    });
    if (!review) {
      throw new NotFoundException("Performance review was not found.");
    }
    return review;
  }

  async refreshReviewMetrics(
    tenant: AuthenticatedOrganization,
    reviewId: string,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const review = await tx.performanceReview.findFirst({
        where: { id: reviewId, organizationId },
      });
      if (!review) {
        throw new NotFoundException("Performance review was not found.");
      }

      const cfg = await this.getOrDefaultConfigTx(tx, organizationId);
      const kpi = await this.computeStaffKpiMetricsTx(
        tx,
        organizationId,
        review.staffId,
        review.periodStart,
        review.periodEnd,
        review.cycleId,
      );

      const finalScore =
        review.managerRatingScore !== null &&
        review.managerRatingScore !== undefined
          ? clampScore(
              kpi.scores.systemScore * 0.6 + review.managerRatingScore * 0.4,
            )
          : kpi.scores.systemScore;

      const updated = await tx.performanceReview.update({
        where: { id: review.id },
        data: {
          metricsSnapshot: kpi.metrics as unknown as Prisma.InputJsonValue,
          attendanceScore: kpi.scores.attendanceScore,
          workItemScore: kpi.scores.workItemScore,
          productionScore: kpi.scores.productionScore,
          goalScore: kpi.scores.goalScore,
          systemScore: kpi.scores.systemScore,
          ...(review.status !== PerformanceReviewStatus.CALIBRATED &&
          review.status !== PerformanceReviewStatus.SHARED &&
          review.status !== PerformanceReviewStatus.ACKNOWLEDGED
            ? {
                finalScore,
                ratingTier: resolveTierFromScore(finalScore, cfg),
              }
            : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "performance.review_metrics_refreshed",
          resourceType: "PerformanceReview",
          resourceId: updated.id,
          metadata: { systemScore: updated.systemScore } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async submitSelfAssessment(
    tenant: AuthenticatedOrganization,
    reviewId: string,
    input: SubmitSelfAssessmentInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const review = await tx.performanceReview.findFirst({
        where: { id: reviewId, organizationId },
      });
      if (!review) {
        throw new NotFoundException("Performance review was not found.");
      }
      if (
        review.status === PerformanceReviewStatus.CALIBRATED ||
        review.status === PerformanceReviewStatus.SHARED ||
        review.status === PerformanceReviewStatus.ACKNOWLEDGED
      ) {
        throw new BadRequestException(
          `Cannot submit self assessment once review is in status "${review.status}".`,
        );
      }

      const updated = await tx.performanceReview.update({
        where: { id: review.id },
        data: {
          selfRatingScore: clampScore(input.selfRatingScore),
          selfCompetencyRatings: (input.selfCompetencyRatings ??
            null) as unknown as Prisma.InputJsonValue,
          selfSummary: input.selfSummary ?? null,
          selfSubmittedAt: new Date(),
          status: PerformanceReviewStatus.MANAGER_REVIEW,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "performance.self_assessment_submitted",
          resourceType: "PerformanceReview",
          resourceId: updated.id,
          metadata: {
            selfRatingScore: updated.selfRatingScore,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async submitManagerEvaluation(
    tenant: AuthenticatedOrganization,
    reviewId: string,
    input: SubmitManagerEvaluationInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const review = await tx.performanceReview.findFirst({
        where: { id: reviewId, organizationId },
      });
      if (!review) {
        throw new NotFoundException("Performance review was not found.");
      }

      const cfg = await this.getOrDefaultConfigTx(tx, organizationId);
      const reviewerProfile = await tx.staffProfile.findFirst({
        where: { organizationId, memberId: tenant.memberId },
        select: { id: true },
      });

      const sysWeight = Math.max(0, Math.min(100, input.systemWeightPct ?? 60));
      const mgrWeight = 100 - sysWeight;
      const managerScore = clampScore(input.managerRatingScore);
      const finalScore = clampScore(
        (review.systemScore * sysWeight + managerScore * mgrWeight) / 100,
      );
      const ratingTier = resolveTierFromScore(finalScore, cfg);

      const updated = await tx.performanceReview.update({
        where: { id: review.id },
        data: {
          reviewerStaffId: review.reviewerStaffId ?? reviewerProfile?.id ?? null,
          managerRatingScore: managerScore,
          managerCompetencyRatings: (input.managerCompetencyRatings ??
            null) as unknown as Prisma.InputJsonValue,
          managerSummary: input.managerSummary ?? null,
          strengths: input.strengths ?? null,
          improvements: input.improvements ?? null,
          actionPlan: input.actionPlan ?? null,
          managerSubmittedAt: new Date(),
          finalScore,
          ratingTier,
          status: PerformanceReviewStatus.MANAGER_REVIEW,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "performance.manager_evaluation_submitted",
          resourceType: "PerformanceReview",
          resourceId: updated.id,
          metadata: {
            managerRatingScore: managerScore,
            finalScore,
            ratingTier,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async calibrateReview(
    tenant: AuthenticatedOrganization,
    reviewId: string,
    input: CalibrateReviewInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const review = await tx.performanceReview.findFirst({
        where: { id: reviewId, organizationId },
      });
      if (!review) {
        throw new NotFoundException("Performance review was not found.");
      }

      const cfg = await this.getOrDefaultConfigTx(tx, organizationId);
      const finalScore =
        input.finalScore !== undefined
          ? clampScore(input.finalScore)
          : review.finalScore;
      const ratingTier =
        input.ratingTier ?? resolveTierFromScore(finalScore, cfg);
      const now = new Date();
      const share = input.shareWithStaff ?? true;

      const updated = await tx.performanceReview.update({
        where: { id: review.id },
        data: {
          finalScore,
          ratingTier,
          calibratedByUserId: tenant.userId,
          calibratedAt: now,
          calibrationNotes: input.calibrationNotes ?? review.calibrationNotes,
          status: share
            ? PerformanceReviewStatus.SHARED
            : PerformanceReviewStatus.CALIBRATED,
          ...(share ? { sharedAt: now } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: share
            ? "performance.review_calibrated_and_shared"
            : "performance.review_calibrated",
          resourceType: "PerformanceReview",
          resourceId: updated.id,
          metadata: {
            finalScore,
            ratingTier,
            status: updated.status,
          } as Prisma.InputJsonValue,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }

  async acknowledgeReview(
    tenant: AuthenticatedOrganization,
    reviewId: string,
    input: AcknowledgeReviewInput,
    ipAddress?: string,
  ) {
    const organizationId = this.resolveVerifiedOrganizationId(tenant);
    return this.prismaService.raw.$transaction(async (tx) => {
      const review = await tx.performanceReview.findFirst({
        where: { id: reviewId, organizationId },
      });
      if (!review) {
        throw new NotFoundException("Performance review was not found.");
      }
      if (review.status !== PerformanceReviewStatus.SHARED) {
        throw new BadRequestException(
          "Review must be in SHARED status before staff acknowledgement.",
        );
      }

      const updated = await tx.performanceReview.update({
        where: { id: review.id },
        data: {
          status: PerformanceReviewStatus.ACKNOWLEDGED,
          acknowledgedAt: new Date(),
          staffAcknowledgementNote: input.note ?? null,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId: tenant.userId,
          action: "performance.review_acknowledged",
          resourceType: "PerformanceReview",
          resourceId: updated.id,
          ipAddress: ipAddress ?? null,
        },
      });

      return updated;
    });
  }
}
