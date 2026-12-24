import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  NotificationSeverity,
  PushDevicePlatform,
  StaffNotificationCategory,
  type Prisma,
} from "@scace/db";
import { PrismaService } from "../database/prisma.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";
import { FcmPushService } from "./fcm-push.service.js";

export interface ListNotificationsInput {
  category?: StaffNotificationCategory;
  unreadOnly?: boolean;
  limit?: number;
  cursor?: string;
}

export interface UpdatePreferencesInput {
  shiftsEnabled?: boolean;
  tasksEnabled?: boolean;
  approvalsEnabled?: boolean;
  leaveEnabled?: boolean;
  handoversEnabled?: boolean;
  expiryEnabled?: boolean;
  lowStockEnabled?: boolean;
  systemEnabled?: boolean;
  pushEnabled?: boolean;
}

export interface RegisterPushTokenInput {
  token: string;
  platform?: PushDevicePlatform;
  deviceLabel?: string | null;
  appVersion?: string | null;
}

export interface NotifyUsersInput {
  organizationId: string;
  userIds?: string[];
  staffIds?: string[];
  roles?: string[];
  excludeUserIds?: string[];
  category: StaffNotificationCategory;
  severity?: NotificationSeverity;
  title: string;
  body: string;
  targetType?: string | null;
  referenceId?: string | null;
  metadata?: Record<string, unknown> | null;
  dedupeKey?: string | null;
  skipPush?: boolean;
}

export interface NotifyUsersResult {
  createdCount: number;
  skippedCount: number;
  pushSentCount: number;
  pushFailedCount: number;
  prunedTokenCount: number;
}

export function resolveAndroidChannelId(
  category: StaffNotificationCategory,
): string {
  switch (category) {
    case StaffNotificationCategory.SHIFT:
    case StaffNotificationCategory.HANDOVER:
      return "scace_shifts_v2";
    case StaffNotificationCategory.TASK:
      return "scace_tasks_v2";
    case StaffNotificationCategory.APPROVAL:
    case StaffNotificationCategory.LEAVE:
      return "scace_approvals_v2";
    case StaffNotificationCategory.SYSTEM:
    default:
      return "scace_tasks_v2";
  }
}

interface PreferenceFlags {
  shiftsEnabled: boolean;
  tasksEnabled: boolean;
  approvalsEnabled: boolean;
  leaveEnabled: boolean;
  handoversEnabled: boolean;
  expiryEnabled: boolean;
  lowStockEnabled: boolean;
  systemEnabled: boolean;
  pushEnabled: boolean;
}

const DEFAULT_PREFERENCES: PreferenceFlags = {
  shiftsEnabled: true,
  tasksEnabled: true,
  approvalsEnabled: true,
  leaveEnabled: true,
  handoversEnabled: true,
  expiryEnabled: true,
  lowStockEnabled: true,
  systemEnabled: true,
  pushEnabled: true,
};

function isCategoryEnabled(
  prefs: PreferenceFlags,
  category: StaffNotificationCategory,
): boolean {
  switch (category) {
    case StaffNotificationCategory.SHIFT:
      return prefs.shiftsEnabled;
    case StaffNotificationCategory.TASK:
      return prefs.tasksEnabled;
    case StaffNotificationCategory.APPROVAL:
      return prefs.approvalsEnabled;
    case StaffNotificationCategory.LEAVE:
      return prefs.leaveEnabled;
    case StaffNotificationCategory.HANDOVER:
      return prefs.handoversEnabled;
    case StaffNotificationCategory.EXPIRY:
      return prefs.expiryEnabled;
    case StaffNotificationCategory.LOW_STOCK:
      return prefs.lowStockEnabled;
    case StaffNotificationCategory.SYSTEM:
    default:
      return prefs.systemEnabled;
  }
}

@Injectable()
export class StaffNotificationsService {
  private readonly logger = new Logger(StaffNotificationsService.name);

  constructor(
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
    @Inject(FcmPushService)
    private readonly fcmPushService: FcmPushService,
  ) {}

  async list(
    tenant: AuthenticatedOrganization,
    query: ListNotificationsInput = {},
  ) {
    const db = this.prisma.forOrganization(tenant.organizationId);
    const limit = Math.min(Math.max(query.limit ?? 30, 1), 100);
    const where: Prisma.StaffNotificationWhereInput = {
      organizationId: tenant.organizationId,
      userId: tenant.userId,
    };

    if (query.category) {
      where.category = query.category;
    }
    if (query.unreadOnly) {
      where.readAt = null;
    }

    const [rows, unreadCount] = await Promise.all([
      db.staffNotification.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit + 1,
        ...(query.cursor
          ? {
              cursor: { id: query.cursor },
              skip: 1,
            }
          : {}),
      }),
      db.staffNotification.count({
        where: {
          organizationId: tenant.organizationId,
          userId: tenant.userId,
          readAt: null,
        },
      }),
    ]);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      items,
      unreadCount,
      nextCursor,
    };
  }

  async getUnreadCount(tenant: AuthenticatedOrganization) {
    const db = this.prisma.forOrganization(tenant.organizationId);
    const unreadCount = await db.staffNotification.count({
      where: {
        organizationId: tenant.organizationId,
        userId: tenant.userId,
        readAt: null,
      },
    });
    return { unreadCount };
  }

  async markRead(tenant: AuthenticatedOrganization, notificationId: string) {
    const db = this.prisma.forOrganization(tenant.organizationId);
    const existing = await db.staffNotification.findFirst({
      where: {
        id: notificationId,
        organizationId: tenant.organizationId,
        userId: tenant.userId,
      },
    });
    if (!existing) {
      throw new NotFoundException("Notification not found.");
    }
    if (existing.readAt) {
      return existing;
    }
    return db.staffNotification.update({
      where: { id: existing.id },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(tenant: AuthenticatedOrganization) {
    const db = this.prisma.forOrganization(tenant.organizationId);
    const result = await db.staffNotification.updateMany({
      where: {
        organizationId: tenant.organizationId,
        userId: tenant.userId,
        readAt: null,
      },
      data: { readAt: new Date() },
    });
    return { updatedCount: result.count };
  }

  async deleteNotification(
    tenant: AuthenticatedOrganization,
    notificationId: string,
  ) {
    const db = this.prisma.forOrganization(tenant.organizationId);
    const existing = await db.staffNotification.findFirst({
      where: {
        id: notificationId,
        organizationId: tenant.organizationId,
        userId: tenant.userId,
      },
    });
    if (!existing) {
      throw new NotFoundException("Notification not found.");
    }
    await db.staffNotification.delete({
      where: { id: existing.id },
    });
    return { deleted: true, id: existing.id };
  }

  async getPreferences(tenant: AuthenticatedOrganization) {
    const db = this.prisma.forOrganization(tenant.organizationId);
    const existing = await db.notificationPreference.findUnique({
      where: {
        organizationId_userId: {
          organizationId: tenant.organizationId,
          userId: tenant.userId,
        },
      },
    });
    return {
      organizationId: tenant.organizationId,
      userId: tenant.userId,
      shiftsEnabled: existing?.shiftsEnabled ?? DEFAULT_PREFERENCES.shiftsEnabled,
      tasksEnabled: existing?.tasksEnabled ?? DEFAULT_PREFERENCES.tasksEnabled,
      approvalsEnabled:
        existing?.approvalsEnabled ?? DEFAULT_PREFERENCES.approvalsEnabled,
      leaveEnabled: existing?.leaveEnabled ?? DEFAULT_PREFERENCES.leaveEnabled,
      handoversEnabled:
        existing?.handoversEnabled ?? DEFAULT_PREFERENCES.handoversEnabled,
      expiryEnabled:
        existing?.expiryEnabled ?? DEFAULT_PREFERENCES.expiryEnabled,
      lowStockEnabled:
        existing?.lowStockEnabled ?? DEFAULT_PREFERENCES.lowStockEnabled,
      systemEnabled: existing?.systemEnabled ?? DEFAULT_PREFERENCES.systemEnabled,
      pushEnabled: existing?.pushEnabled ?? DEFAULT_PREFERENCES.pushEnabled,
      fcmConfigured: this.fcmPushService.isConfigured(),
    };
  }

  async updatePreferences(
    tenant: AuthenticatedOrganization,
    input: UpdatePreferencesInput,
  ) {
    const db = this.prisma.forOrganization(tenant.organizationId);
    const updated = await db.notificationPreference.upsert({
      where: {
        organizationId_userId: {
          organizationId: tenant.organizationId,
          userId: tenant.userId,
        },
      },
      create: {
        organizationId: tenant.organizationId,
        userId: tenant.userId,
        shiftsEnabled: input.shiftsEnabled ?? true,
        tasksEnabled: input.tasksEnabled ?? true,
        approvalsEnabled: input.approvalsEnabled ?? true,
        leaveEnabled: input.leaveEnabled ?? true,
        handoversEnabled: input.handoversEnabled ?? true,
        expiryEnabled: input.expiryEnabled ?? true,
        lowStockEnabled: input.lowStockEnabled ?? true,
        systemEnabled: input.systemEnabled ?? true,
        pushEnabled: input.pushEnabled ?? true,
      },
      update: {
        ...(input.shiftsEnabled !== undefined
          ? { shiftsEnabled: input.shiftsEnabled }
          : {}),
        ...(input.tasksEnabled !== undefined
          ? { tasksEnabled: input.tasksEnabled }
          : {}),
        ...(input.approvalsEnabled !== undefined
          ? { approvalsEnabled: input.approvalsEnabled }
          : {}),
        ...(input.expiryEnabled !== undefined
          ? { expiryEnabled: input.expiryEnabled }
          : {}),
        ...(input.lowStockEnabled !== undefined
          ? { lowStockEnabled: input.lowStockEnabled }
          : {}),
        ...(input.leaveEnabled !== undefined
          ? { leaveEnabled: input.leaveEnabled }
          : {}),
        ...(input.handoversEnabled !== undefined
          ? { handoversEnabled: input.handoversEnabled }
          : {}),
        ...(input.systemEnabled !== undefined
          ? { systemEnabled: input.systemEnabled }
          : {}),
        ...(input.pushEnabled !== undefined
          ? { pushEnabled: input.pushEnabled }
          : {}),
      },
    });
    return {
      organizationId: updated.organizationId,
      userId: updated.userId,
      shiftsEnabled: updated.shiftsEnabled,
      tasksEnabled: updated.tasksEnabled,
      approvalsEnabled: updated.approvalsEnabled,
      leaveEnabled: updated.leaveEnabled,
      handoversEnabled: updated.handoversEnabled,
      systemEnabled: updated.systemEnabled,
      pushEnabled: updated.pushEnabled,
      fcmConfigured: this.fcmPushService.isConfigured(),
    };
  }

  async registerPushToken(
    tenant: AuthenticatedOrganization,
    input: RegisterPushTokenInput,
  ) {
    const token = input.token.trim();
    const db = this.prisma.forOrganization(tenant.organizationId);
    const staff = tenant.memberId
      ? await db.staffProfile.findFirst({
          where: {
            organizationId: tenant.organizationId,
            memberId: tenant.memberId,
          },
          select: { id: true },
        })
      : null;

    const record = await this.prisma.raw.pushDeviceToken.upsert({
      where: { token },
      create: {
        organizationId: tenant.organizationId,
        userId: tenant.userId,
        staffId: staff?.id ?? null,
        token,
        platform: input.platform ?? PushDevicePlatform.ANDROID,
        deviceLabel: input.deviceLabel ?? null,
        appVersion: input.appVersion ?? null,
        enabled: true,
        lastSeenAt: new Date(),
      },
      update: {
        organizationId: tenant.organizationId,
        userId: tenant.userId,
        staffId: staff?.id ?? null,
        platform: input.platform ?? PushDevicePlatform.ANDROID,
        deviceLabel: input.deviceLabel ?? null,
        appVersion: input.appVersion ?? null,
        enabled: true,
        lastSeenAt: new Date(),
      },
    });

    return {
      id: record.id,
      platform: record.platform,
      enabled: record.enabled,
      lastSeenAt: record.lastSeenAt,
      fcmConfigured: this.fcmPushService.isConfigured(),
    };
  }

  async unregisterPushToken(
    tenant: AuthenticatedOrganization,
    token: string,
  ) {
    const normalized = token.trim();
    const result = await this.prisma.raw.pushDeviceToken.deleteMany({
      where: {
        token: normalized,
        userId: tenant.userId,
        organizationId: tenant.organizationId,
      },
    });
    return {
      removed: result.count > 0,
      removedCount: result.count,
    };
  }

  async notifyUsers(input: NotifyUsersInput): Promise<NotifyUsersResult> {
    const recipientMap = new Map<string, string | null>(); // userId -> staffId

    for (const userId of input.userIds ?? []) {
      const trimmed = userId?.trim();
      if (trimmed && !recipientMap.has(trimmed)) {
        recipientMap.set(trimmed, null);
      }
    }

    const staffIds = Array.from(
      new Set((input.staffIds ?? []).map((id) => id?.trim()).filter(Boolean)),
    ) as string[];
    if (staffIds.length > 0) {
      const profiles = await this.prisma.raw.staffProfile.findMany({
        where: {
          organizationId: input.organizationId,
          id: { in: staffIds },
        },
        select: {
          id: true,
          member: { select: { userId: true } },
        },
      });
      for (const profile of profiles) {
        const uid = profile.member?.userId;
        if (uid) {
          recipientMap.set(uid, profile.id);
        }
      }
    }

    const roles = Array.from(
      new Set((input.roles ?? []).map((r) => r?.trim().toLowerCase()).filter(Boolean)),
    );
    if (roles.length > 0) {
      const members = await this.prisma.raw.member.findMany({
        where: {
          organizationId: input.organizationId,
          role: { in: roles },
        },
        select: {
          userId: true,
          staffProfile: { select: { id: true } },
        },
      });
      for (const member of members) {
        if (!recipientMap.has(member.userId)) {
          recipientMap.set(member.userId, member.staffProfile?.id ?? null);
        }
      }
    }

    for (const excluded of input.excludeUserIds ?? []) {
      if (excluded) recipientMap.delete(excluded.trim());
    }

    const targetUserIds = Array.from(recipientMap.keys());
    if (targetUserIds.length === 0) {
      return {
        createdCount: 0,
        skippedCount: 0,
        pushSentCount: 0,
        pushFailedCount: 0,
        prunedTokenCount: 0,
      };
    }

    const db = this.prisma.forOrganization(input.organizationId);
    const prefsRows = await db.notificationPreference.findMany({
      where: {
        organizationId: input.organizationId,
        userId: { in: targetUserIds },
      },
    });
    const prefsByUser = new Map<string, PreferenceFlags>();
    for (const row of prefsRows) {
      prefsByUser.set(row.userId, row);
    }

    const createdNotifications: Array<{ id: string; userId: string }> = [];
    let skippedCount = 0;

    for (const userId of targetUserIds) {
      const prefs = prefsByUser.get(userId) ?? DEFAULT_PREFERENCES;
      if (!isCategoryEnabled(prefs, input.category)) {
        skippedCount += 1;
        continue;
      }

      if (input.dedupeKey) {
        const existing = await db.staffNotification.findFirst({
          where: {
            organizationId: input.organizationId,
            userId,
            dedupeKey: input.dedupeKey,
          },
          select: { id: true },
        });
        if (existing) {
          skippedCount += 1;
          continue;
        }
      }

      try {
        const created = await db.staffNotification.create({
          data: {
            organizationId: input.organizationId,
            userId,
            staffId: recipientMap.get(userId) ?? null,
            category: input.category,
            severity: input.severity ?? NotificationSeverity.INFO,
            title: input.title,
            body: input.body,
            targetType: input.targetType ?? null,
            referenceId: input.referenceId ?? null,
            metadata: (input.metadata ?? undefined) as
              | Prisma.InputJsonValue
              | undefined,
            dedupeKey: input.dedupeKey ?? null,
          },
          select: { id: true, userId: true },
        });
        createdNotifications.push(created);
      } catch (err) {
        const code = (err as { code?: string })?.code;
        if (code === "P2002" && input.dedupeKey) {
          skippedCount += 1;
          continue;
        }
        this.logger.warn(
          `Failed to persist staff notification for user ${userId}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (createdNotifications.length === 0) {
      return {
        createdCount: 0,
        skippedCount,
        pushSentCount: 0,
        pushFailedCount: 0,
        prunedTokenCount: 0,
      };
    }

    const pushEligibleUserIds = input.skipPush
      ? []
      : createdNotifications
          .filter((n) => (prefsByUser.get(n.userId) ?? DEFAULT_PREFERENCES).pushEnabled)
          .map((n) => n.userId);

    let pushSentCount = 0;
    let pushFailedCount = 0;
    let prunedTokenCount = 0;

    if (pushEligibleUserIds.length > 0 && this.fcmPushService.isConfigured()) {
      const tokenRows = await this.prisma.raw.pushDeviceToken.findMany({
        where: {
          organizationId: input.organizationId,
          userId: { in: pushEligibleUserIds },
          enabled: true,
        },
        select: { token: true, userId: true },
      });

      if (tokenRows.length > 0) {
        const notifIdByUser = new Map<string, string>(
          createdNotifications.map((n) => [n.userId, n.id]),
        );
        const channelId = resolveAndroidChannelId(input.category);

        // Dispatch per-user so each push includes its own notificationId for mark-read deep links.
        const tokensByUser = new Map<string, string[]>();
        for (const row of tokenRows) {
          const list = tokensByUser.get(row.userId) ?? [];
          list.push(row.token);
          tokensByUser.set(row.userId, list);
        }

        const allInvalidTokens: string[] = [];
        for (const [userId, tokens] of tokensByUser.entries()) {
          const result = await this.fcmPushService.sendToTokens({
            tokens,
            title: input.title,
            body: input.body,
            channelId,
            data: {
              notificationId: notifIdByUser.get(userId) ?? "",
              organizationId: input.organizationId,
              category: input.category,
              severity: input.severity ?? NotificationSeverity.INFO,
              targetType: input.targetType ?? "",
              referenceId: input.referenceId ?? "",
              title: input.title,
              body: input.body,
            },
          });
          pushSentCount += result.sentCount;
          pushFailedCount += result.failedCount;
          allInvalidTokens.push(...result.invalidTokens);
        }

        if (allInvalidTokens.length > 0) {
          const pruned = await this.prisma.raw.pushDeviceToken.updateMany({
            where: { token: { in: Array.from(new Set(allInvalidTokens)) } },
            data: { enabled: false },
          });
          prunedTokenCount = pruned.count;
        }
      }
    }

    return {
      createdCount: createdNotifications.length,
      skippedCount,
      pushSentCount,
      pushFailedCount,
      prunedTokenCount,
    };
  }
}
