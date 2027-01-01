import { Global, Module } from "@nestjs/common";
import { KraComplianceService } from "./kra-compliance.service.js";
import { KraConfigService } from "./kra-config.service.js";
import { KraOutboxWorker } from "./kra-outbox.worker.js";
import { KraPlatformService } from "./kra-platform.service.js";
import { KraProviderRegistry } from "./kra-provider.registry.js";
import { KraController } from "./kra.controller.js";
import { SystemKraController } from "./system-kra.controller.js";

@Global()
@Module({
  controllers: [SystemKraController, KraController],
  providers: [
    KraProviderRegistry,
    KraPlatformService,
    KraConfigService,
    KraComplianceService,
    KraOutboxWorker,
  ],
  exports: [
    KraProviderRegistry,
    KraPlatformService,
    KraConfigService,
    KraComplianceService,
  ],
})
export class KraModule {}
