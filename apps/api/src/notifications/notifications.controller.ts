import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { PushDevicePlatform, StaffNotificationCategory } from "@scace/db";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { StaffNotificationsService } from "./staff-notifications.service.js";

const categoryEnum = z.enum([
  StaffNotificationCategory.SHIFT,
  StaffNotificationCategory.TASK,
  StaffNotificationCategory.APPROVAL,
  StaffNotificationCategory.LEAVE,
  StaffNotificationCategory.HANDOVER,
  StaffNotificationCategory.EXPIRY,
  StaffNotificationCategory.LOW_STOCK,
  StaffNotificationCategory.SYSTEM,
]);

const platformEnum = z.enum([
  PushDevicePlatform.ANDROID,
  PushDevicePlatform.IOS,
  PushDevicePlatform.WEB,
]);

const listNotificationsQuerySchema = z.object({
  category: categoryEnum.optional(),
  unreadOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().trim().min(1).optional(),
});

const updatePreferencesSchema = z.object({
  shiftsEnabled: z.boolean().optional(),
  tasksEnabled: z.boolean().optional(),
  approvalsEnabled: z.boolean().optional(),
  leaveEnabled: z.boolean().optional(),
  handoversEnabled: z.boolean().optional(),
  expiryEnabled: z.boolean().optional(),
  lowStockEnabled: z.boolean().optional(),
  systemEnabled: z.boolean().optional(),
  pushEnabled: z.boolean().optional(),
});

const registerPushTokenSchema = z.object({
  token: z.string().trim().min(10).max(4096),
  platform: platformEnum.optional().default(PushDevicePlatform.ANDROID),
  deviceLabel: z.string().trim().max(120).nullable().optional(),
  appVersion: z.string().trim().max(40).nullable().optional(),
});

const unregisterPushTokenSchema = z.object({
  token: z.string().trim().min(10).max(4096),
});

@Controller("api/v1/notifications")
@RequireActiveOrganization()
export class NotificationsController {
  constructor(
    @Inject(StaffNotificationsService)
    private readonly notificationsService: StaffNotificationsService,
  ) {}

  @Get()
  async list(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = listNotificationsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid notifications query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.notificationsService.list(tenant, parsed.data);
  }

  @Get("unread-count")
  async getUnreadCount(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
  ) {
    return this.notificationsService.getUnreadCount(tenant);
  }

  @Post("read-all")
  async markAllRead(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
  ) {
    return this.notificationsService.markAllRead(tenant);
  }

  @Get("preferences")
  async getPreferences(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
  ) {
    return this.notificationsService.getPreferences(tenant);
  }

  @Put("preferences")
  async updatePreferences(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = updatePreferencesSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid notification preferences payload.",
        issues: parsed.error.issues,
      });
    }
    return this.notificationsService.updatePreferences(tenant, parsed.data);
  }

  @Post("push-tokens")
  async registerPushToken(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = registerPushTokenSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid push token registration payload.",
        issues: parsed.error.issues,
      });
    }
    return this.notificationsService.registerPushToken(tenant, parsed.data);
  }

  @Delete("push-tokens")
  async unregisterPushToken(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Query("token") tokenQuery?: string,
  ) {
    const rawToken =
      body && typeof body === "object" && "token" in body
        ? (body as { token?: unknown }).token
        : tokenQuery;
    const parsed = unregisterPushTokenSchema.safeParse({ token: rawToken });
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid push token removal payload.",
        issues: parsed.error.issues,
      });
    }
    return this.notificationsService.unregisterPushToken(
      tenant,
      parsed.data.token,
    );
  }

  @Post(":id/read")
  async markRead(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("id") id: string,
  ) {
    return this.notificationsService.markRead(tenant, id);
  }

  @Delete(":id")
  async deleteNotification(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("id") id: string,
  ) {
    return this.notificationsService.deleteNotification(tenant, id);
  }
}
