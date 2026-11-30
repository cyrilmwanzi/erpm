import { AsyncLocalStorage } from "node:async_hooks";

export interface OrganizationAuditMetadata {
  actorUserId?: string | null;
  deviceId?: string | null;
  locationId?: string | null;
  staffId?: string | null;
  checkInSessionId?: string | null;
  authMethod?: string | null;
}

const organizationStorage = new AsyncLocalStorage<string>();
const auditMetadataStorage = new AsyncLocalStorage<OrganizationAuditMetadata>();

export const OrganizationContext = {
  run<T>(organizationId: string, fn: () => T): T {
    if (!organizationId || typeof organizationId !== "string") {
      throw new Error(
        "A valid organizationId is required to enter OrganizationContext.",
      );
    }
    return organizationStorage.run(organizationId, fn);
  },

  runWithMetadata<T>(
    organizationId: string,
    metadata: OrganizationAuditMetadata,
    fn: () => T,
  ): T {
    if (!organizationId || typeof organizationId !== "string") {
      throw new Error(
        "A valid organizationId is required to enter OrganizationContext.",
      );
    }
    return organizationStorage.run(organizationId, () =>
      auditMetadataStorage.run(metadata, fn),
    );
  },

  getOrganizationId(): string | undefined {
    return organizationStorage.getStore();
  },

  getAuditMetadata(): OrganizationAuditMetadata | undefined {
    return auditMetadataStorage.getStore();
  },

  requireOrganizationId(): string {
    const organizationId = organizationStorage.getStore();
    if (!organizationId) {
      throw new Error(
        "OrganizationContext missing: protected organization query executed outside an active organization scope.",
      );
    }
    return organizationId;
  },
};
