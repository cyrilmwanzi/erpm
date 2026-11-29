import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { DeliveryCarriersService } from "./delivery-carriers.service.js";

const webhookPayloadSchema = z
  .object({
    eventId: z.string().trim().max(160).optional(),
    id: z.string().trim().max(160).optional(),
    eventType: z.string().trim().max(120).optional(),
    status: z.string().trim().max(80).optional(),
    shipmentId: z.string().trim().max(120).optional(),
    externalShipmentId: z.string().trim().max(160).optional(),
    trackingNumber: z.string().trim().max(160).optional(),
    waybillNumber: z.string().trim().max(160).optional(),
    trackingUrl: z.string().trim().max(500).optional(),
    failureReason: z.string().trim().max(120).optional(),
    recipientName: z.string().trim().max(160).optional(),
    notes: z.string().trim().max(2000).optional(),
    occurredAt: z.string().trim().max(80).optional(),
  })
  .passthrough();

@Controller("api/v1/webhooks/carriers")
export class CarrierWebhookController {
  constructor(
    @Inject(DeliveryCarriersService)
    private readonly carriersService: DeliveryCarriersService,
  ) {}

  @Post(":webhookToken")
  @AllowAnonymous()
  @HttpCode(200)
  async receiveWebhook(
    @Param("webhookToken") webhookToken: string,
    @Headers("x-carrier-signature") carrierSignature: string | undefined,
    @Headers("x-scace-signature") scaceSignature: string | undefined,
    @Headers("x-webhook-signature") genericSignature: string | undefined,
    @Body() body: unknown,
    @Req() req: FastifyRequest,
  ) {
    const parsed = webhookPayloadSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid carrier webhook payload.",
        issues: parsed.error.issues,
      });
    }

    const rawReq = req as FastifyRequest & { rawBody?: Buffer | string };
    const rawBody =
      rawReq.rawBody !== undefined ? rawReq.rawBody : JSON.stringify(body ?? {});
    const signature = carrierSignature ?? scaceSignature ?? genericSignature;

    return this.carriersService.handleCarrierWebhook(
      webhookToken,
      rawBody,
      signature,
      parsed.data,
      req.ip,
    );
  }
}
