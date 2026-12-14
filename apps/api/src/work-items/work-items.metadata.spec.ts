import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { WorkItemsService } from "./work-items.service.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";

describe("WorkItemsService.updateWorkItem metadata merge", () => {
  it("shallow-merges plain object metadata so attaching photoProofUrl preserves existing keys", async () => {
    let persistedMetadata: Record<string, unknown> | null = null;
    const existingItem = {
      id: "wi_1",
      organizationId: "org_1",
      itemNumber: "WI-001",
      metadata: { sourceBatchCode: "BATCH-9", qaStation: "Line B" },
    };

    const mockTx: any = {
      workItem: {
        findFirst: async () => ({
          ...existingItem,
          metadata: persistedMetadata ?? existingItem.metadata,
        }),
        update: async ({ data }: any) => {
          persistedMetadata = data.metadata;
          return {
            ...existingItem,
            metadata: data.metadata,
          };
        },
      },
      auditLog: {
        create: async () => ({}),
      },
    };

    const prismaService: any = {
      raw: {
        ...mockTx,
        $transaction: async (fn: any) => fn(mockTx),
      },
    };

    const service = new WorkItemsService(prismaService);
    const tenant: AuthenticatedOrganization = {
      organizationId: "org_1",
      memberId: "mem_1",
      role: "member",
      userId: "usr_1",
    };

    const updated = await service.updateWorkItem(tenant, "wi_1", {
      metadata: {
        photoProofUrl: "/api/v1/storage/objects/att_1/content",
      },
    });

    assert.deepEqual(updated?.metadata, {
      sourceBatchCode: "BATCH-9",
      qaStation: "Line B",
      photoProofUrl: "/api/v1/storage/objects/att_1/content",
    });
  });
});
