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
import { CalendarEventCategory, CalendarFeedScope } from "@scace/db";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  CurrentOrganization,
  RequireActiveOrganization,
  RequiredOrgPermissions,
  type AuthenticatedOrganization,
} from "../organizations/organization.decorators.js";
import { AvailabilityService } from "./availability.service.js";
import { CalendarFeedService } from "./calendar-feed.service.js";

const availabilityQueryBodySchema = z.object({
  from: z.string().trim().min(1),
  to: z.string().trim().min(1),
  departmentId: z.string().trim().min(1).optional(),
  teamId: z.string().trim().min(1).optional(),
  staffIds: z.array(z.string().trim().min(1)).max(100).optional(),
  skills: z.array(z.string().trim().min(1).max(64)).max(25).optional(),
  minTotalFreeMinutes: z.coerce.number().int().min(0).optional(),
  includeBreakdown: z.boolean().optional(),
});

const availabilityGetQuerySchema = z.object({
  from: z.string().trim().min(1),
  to: z.string().trim().min(1),
  departmentId: z.string().trim().min(1).optional(),
  teamId: z.string().trim().min(1).optional(),
  skill: z.string().trim().min(1).max(64).optional(),
  minTotalFreeMinutes: z.coerce.number().int().min(0).optional(),
  includeBreakdown: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

const feedScopeEnum = z.enum([
  CalendarFeedScope.STAFF,
  CalendarFeedScope.TEAM,
  CalendarFeedScope.ORGANIZATION,
]);

const calendarEventsQuerySchema = z.object({
  from: z.string().trim().min(1),
  to: z.string().trim().min(1),
  scope: feedScopeEnum.optional(),
  staffId: z.string().trim().min(1).optional(),
  teamId: z.string().trim().min(1).optional(),
  locationId: z.string().trim().min(1).optional(),
  includeTimeOff: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  includeHolidays: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  includeShifts: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  includeCustomEvents: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

const calendarEventCategoryEnum = z.enum([
  CalendarEventCategory.RECEPTION,
  CalendarEventCategory.TRANSFER,
  CalendarEventCategory.SHIFT,
  CalendarEventCategory.AUDIT,
  CalendarEventCategory.OTHER,
]);

const createCalendarEventSchema = z.object({
  title: z.string().trim().min(1).max(180),
  category: calendarEventCategoryEnum.default(CalendarEventCategory.AUDIT),
  date: z.string().trim().min(1),
  timeRange: z.string().trim().min(1).max(80).default("09:00 – 17:00"),
  locationId: z.string().trim().min(1).nullable().optional(),
  ownerStaffId: z.string().trim().min(1).nullable().optional(),
  ownerName: z.string().trim().max(120).nullable().optional(),
  linkedRoute: z.string().trim().max(240).nullable().optional(),
  linkedLabel: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const updateCalendarEventSchema = createCalendarEventSchema.partial();

const createCalendarFeedSchema = z.object({
  name: z.string().trim().min(1).max(120),
  scope: feedScopeEnum.default(CalendarFeedScope.STAFF),
  staffId: z.string().trim().min(1).nullable().optional(),
  teamId: z.string().trim().min(1).nullable().optional(),
  includeTimeOff: z.boolean().optional(),
  includeHolidays: z.boolean().optional(),
  includeShifts: z.boolean().optional(),
});

const icalTokenQuerySchema = z.object({
  token: z.string().trim().min(16).max(256),
});

@Controller("api/v1")
export class AvailabilityCalendarController {
  constructor(
    @Inject(AvailabilityService)
    private readonly availabilityService: AvailabilityService,
    @Inject(CalendarFeedService)
    private readonly calendarFeedService: CalendarFeedService,
  ) {}

  @Post("availability/query")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ staff: ["read"] })
  async queryAvailabilityPost(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
  ) {
    const parsed = availabilityQueryBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid availability query payload.",
        issues: parsed.error.issues,
      });
    }
    return this.availabilityService.queryAvailability(tenant, parsed.data);
  }

  @Get("availability")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ staff: ["read"] })
  async queryAvailabilityGet(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = availabilityGetQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid availability query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.availabilityService.queryAvailability(tenant, {
      from: parsed.data.from,
      to: parsed.data.to,
      departmentId: parsed.data.departmentId,
      teamId: parsed.data.teamId,
      skills: parsed.data.skill ? [parsed.data.skill] : undefined,
      minTotalFreeMinutes: parsed.data.minTotalFreeMinutes,
      includeBreakdown: parsed.data.includeBreakdown,
    });
  }

  @Get("calendar/events")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ calendar: ["read"] })
  async getCalendarEvents(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Query() query: unknown,
  ) {
    const parsed = calendarEventsQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid calendar events query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.availabilityService.getCalendarEvents(tenant, parsed.data);
  }

  @Post("calendar/events")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ calendar: ["manage"] })
  async createCalendarEvent(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createCalendarEventSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid calendar event payload.",
        issues: parsed.error.issues,
      });
    }
    return this.availabilityService.createCalendarEvent(
      tenant,
      parsed.data,
      req.ip,
    );
  }

  @Patch("calendar/events/:eventId")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ calendar: ["manage"] })
  async updateCalendarEvent(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("eventId") eventId: string,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = updateCalendarEventSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid calendar event update payload.",
        issues: parsed.error.issues,
      });
    }
    return this.availabilityService.updateCalendarEvent(
      tenant,
      eventId,
      parsed.data,
      req.ip,
    );
  }

  @Delete("calendar/events/:eventId")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ calendar: ["manage"] })
  async deleteCalendarEvent(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("eventId") eventId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.availabilityService.deleteCalendarEvent(
      tenant,
      eventId,
      req.ip,
    );
  }

  @Post("calendar/feeds")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ calendar: ["read"] })
  async createCalendarFeed(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = createCalendarFeedSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid calendar feed payload.",
        issues: parsed.error.issues,
      });
    }
    return this.calendarFeedService.createFeed(tenant, parsed.data, req.ip);
  }

  @Get("calendar/feeds")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ calendar: ["read"] })
  async listCalendarFeeds(@CurrentOrganization() tenant: AuthenticatedOrganization) {
    return this.calendarFeedService.listFeeds(tenant);
  }

  @Post("calendar/feeds/:feedId/rotate")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ calendar: ["read"] })
  async rotateCalendarFeed(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("feedId") feedId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.calendarFeedService.rotateFeedToken(tenant, feedId, req.ip);
  }

  @Delete("calendar/feeds/:feedId")
  @RequireActiveOrganization()
  @RequiredOrgPermissions({ calendar: ["read"] })
  async revokeCalendarFeed(
    @CurrentOrganization() tenant: AuthenticatedOrganization,
    @Param("feedId") feedId: string,
    @Req() req: FastifyRequest,
  ) {
    return this.calendarFeedService.revokeFeed(tenant, feedId, req.ip);
  }

  @Get("calendar/ical")
  @AllowAnonymous()
  async getIcalFeed(
    @Query() query: unknown,
    @Res() reply: FastifyReply,
  ) {
    const parsed = icalTokenQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException("A valid calendar subscription token is required.");
    }

    const ics = await this.calendarFeedService.renderIcalByToken(parsed.data.token);
    reply.header("Content-Type", "text/calendar; charset=utf-8");
    reply.header("Content-Disposition", 'inline; filename="scace-calendar.ics"');
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Cache-Control", "private, max-age=300");
    return reply.send(ics);
  }
}
