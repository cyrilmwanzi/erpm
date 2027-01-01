import { BadRequestException, Injectable } from "@nestjs/common";
import { KraProviderType } from "@scace/db";
import { getEnv } from "../config/env.js";
import { CustomRestAdapter } from "./adapters/custom-rest.adapter.js";
import { DigiTaxAdapter } from "./adapters/digitax.adapter.js";
import { DirectEtimsAdapter } from "./adapters/direct-etims.adapter.js";
import type { KraProviderAdapter } from "./kra-provider.types.js";

@Injectable()
export class KraProviderRegistry {
  private readonly adapters: Map<KraProviderType, KraProviderAdapter>;

  constructor() {
    this.adapters = new Map<KraProviderType, KraProviderAdapter>([
      [KraProviderType.DIRECT_ETIMS, new DirectEtimsAdapter()],
      [KraProviderType.DIGITAX, new DigiTaxAdapter()],
      [KraProviderType.CUSTOM_REST, new CustomRestAdapter()],
    ]);
  }

  getEnvEnabledProviders(): KraProviderType[] {
    const env = getEnv();
    const providers = env.KRA_ENABLED_PROVIDERS;
    if (providers.length === 0) {
      return [KraProviderType.DIGITAX];
    }
    return providers;
  }

  getEnvDefaultProvider(): KraProviderType {
    const env = getEnv();
    const enabled = this.getEnvEnabledProviders();
    const desired = env.KRA_DEFAULT_PROVIDER as KraProviderType;
    return enabled.includes(desired) ? desired : enabled[0]!;
  }

  getAdapter(provider: KraProviderType): KraProviderAdapter {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      throw new BadRequestException(`Unsupported KRA provider: ${provider}`);
    }
    return adapter;
  }
}
