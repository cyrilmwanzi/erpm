import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  Param,
  Query,
} from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import { z } from "zod";
import { FulfillmentsService } from "./fulfillments.service.js";

const publicTrackingQuerySchema = z.object({
  token: z.string().trim().min(1).max(200).optional(),
  phoneLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/)
    .optional(),
});

@Controller("api/v1/tracking")
export class DeliveryTrackingController {
  constructor(
    @Inject(FulfillmentsService)
    private readonly fulfillmentsService: FulfillmentsService,
  ) {}

  @Get(":trackingCode")
  @AllowAnonymous()
  async getPublicTracking(
    @Param("trackingCode") trackingCode: string,
    @Query() query: unknown,
  ) {
    const parsed = publicTrackingQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid tracking verification query parameters.",
        issues: parsed.error.issues,
      });
    }
    return this.fulfillmentsService.getPublicTracking(
      trackingCode,
      parsed.data,
    );
  }
}
