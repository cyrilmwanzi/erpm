import { Global, Inject, Module, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { registerOrganizationCreatedHook } from "../auth/auth.config.js";
import { TemporalConnectionService } from "./temporal-connection.service.js";
import { TemporalService } from "./temporal.service.js";
import { WorkflowsController } from "./workflows.controller.js";

@Global()
@Module({
  controllers: [WorkflowsController],
  providers: [TemporalConnectionService, TemporalService],
  exports: [TemporalConnectionService, TemporalService],
})
export class TemporalModule implements OnModuleInit, OnModuleDestroy {
  private unregisterOrgHook: (() => void) | null = null;

  constructor(
    @Inject(TemporalService) private readonly temporalService: TemporalService,
  ) {}

  onModuleInit(): void {
    this.unregisterOrgHook = registerOrganizationCreatedHook(async (org) => {
      await this.temporalService.startOrganizationOnboardingWorkflow({
        organizationId: org.organizationId,
        organizationName: org.organizationName,
        organizationSlug: org.organizationSlug,
        ownerUserId: org.ownerUserId,
        ownerEmail: org.ownerEmail,
        triggerSource: "ORGANIZATION_CREATED",
        triggeredByUserId: org.ownerUserId,
      });
    });
  }

  onModuleDestroy(): void {
    this.unregisterOrgHook?.();
    this.unregisterOrgHook = null;
  }
}
