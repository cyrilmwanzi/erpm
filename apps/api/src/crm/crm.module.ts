import {
  Inject,
  Logger,
  Module,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { registerOrganizationCreatedHook } from "../auth/auth.config.js";
import { PricingModule } from "../pricing/pricing.module.js";
import { CrmBridgeService } from "./crm-bridge.service.js";
import { CrmConnectionService } from "./crm-connection.service.js";
import { CrmController } from "./crm.controller.js";
import { CrmProxyService } from "./crm-proxy.service.js";
import { CrmWebhookService } from "./crm-webhook.service.js";
import { CustomerMatesClient } from "./customermates.client.js";
import { PlatformCrmService } from "./platform-crm.service.js";
import { SystemCrmController } from "./system-crm.controller.js";

@Module({
  imports: [PricingModule],
  controllers: [CrmController, SystemCrmController],
  providers: [
    CustomerMatesClient,
    PlatformCrmService,
    CrmConnectionService,
    CrmBridgeService,
    CrmProxyService,
    CrmWebhookService,
  ],
  exports: [
    CustomerMatesClient,
    PlatformCrmService,
    CrmConnectionService,
    CrmBridgeService,
    CrmProxyService,
    CrmWebhookService,
  ],
})
export class CrmModule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CrmModule.name);
  private unregisterOrgHook: (() => void) | null = null;

  constructor(
    @Inject(PlatformCrmService)
    private readonly platformCrmService: PlatformCrmService,
    @Inject(CrmConnectionService)
    private readonly crmConnectionService: CrmConnectionService,
  ) {}

  onModuleInit(): void {
    this.unregisterOrgHook = registerOrganizationCreatedHook(async (org) => {
      try {
        const runtime =
          await this.platformCrmService.resolveEffectiveRuntimeConfig();
        if (
          !runtime.configured ||
          !runtime.isEnabled ||
          !runtime.autoProvisionOnOrgCreate
        ) {
          return;
        }
        const outcome =
          await this.crmConnectionService.provisionOrganizationWorkspace(
            org.organizationId,
            {
              actorUserId: org.ownerUserId,
              throwIfUnconfigured: false,
              throwOnError: false,
            },
          );
        if (!outcome.provisioned && outcome.status === "FAILED") {
          this.logger.warn(
            `Auto-provisioning CustomerMates workspace failed for org ${org.organizationId}: ${outcome.detail}`,
          );
        }
      } catch (err) {
        this.logger.warn(
          `Unexpected error during auto-provisioning of CustomerMates workspace for org ${org.organizationId}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    });
  }

  onModuleDestroy(): void {
    this.unregisterOrgHook?.();
    this.unregisterOrgHook = null;
  }
}
