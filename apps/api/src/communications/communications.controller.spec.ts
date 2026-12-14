import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { CommunicationChannel } from "@scace/db";
import { CommunicationsController } from "./communications.controller.js";
import type { AuthenticatedOrganization } from "../organizations/organization.decorators.js";

describe("CommunicationsController.acknowledgeOutboxEvent", () => {
  it("allows members with communication:read to acknowledge events but restricts dispatch fields to dispatch permission", async () => {
    const capturedCalls: Array<{ eventId: string; status?: string }> = [];
    const mockOutboxService = {
      acknowledgeOutboxEvent: async (
        _tenant: AuthenticatedOrganization,
        eventId: string,
        input: { status?: string },
      ) => {
        capturedCalls.push({ eventId, status: input.status });
        return { id: eventId, deliveryStatus: input.status ?? "ACKNOWLEDGED" };
      },
    };

    const controller = new CommunicationsController(mockOutboxService as never);
    const req = { ip: "127.0.0.1" } as never;

    const memberTenant: AuthenticatedOrganization = {
      organizationId: "org_1",
      memberId: "mem_1",
      role: "member",
      userId: "usr_member",
    };

    // Member can acknowledge with empty payload or status: "ACKNOWLEDGED"
    const res1 = await controller.acknowledgeOutboxEvent(memberTenant, "evt_1", {}, req);
    assert.equal(res1.deliveryStatus, "ACKNOWLEDGED");

    const res2 = await controller.acknowledgeOutboxEvent(
      memberTenant,
      "evt_2",
      { status: "ACKNOWLEDGED" },
      req,
    );
    assert.equal(res2.deliveryStatus, "ACKNOWLEDGED");
    assert.equal(capturedCalls.length, 2);

    // Member cannot set DISPATCHED or pass dispatch delivery metadata
    await assert.rejects(
      () =>
        controller.acknowledgeOutboxEvent(
          memberTenant,
          "evt_3",
          { status: "DISPATCHED" },
          req,
        ),
      ForbiddenException,
    );

    await assert.rejects(
      () =>
        controller.acknowledgeOutboxEvent(
          memberTenant,
          "evt_4",
          {
            status: "ACKNOWLEDGED",
            channel: CommunicationChannel.EMAIL,
            target: "ops@scace.io",
          },
          req,
        ),
      ForbiddenException,
    );

    // Manager has communication:dispatch and can mark DISPATCHED with channel metadata
    const managerTenant: AuthenticatedOrganization = {
      organizationId: "org_1",
      memberId: "mem_mgr",
      role: "manager",
      userId: "usr_mgr",
    };

    const resMgr = await controller.acknowledgeOutboxEvent(
      managerTenant,
      "evt_5",
      {
        status: "DISPATCHED",
        channel: CommunicationChannel.EMAIL,
        target: "ops@scace.io",
      },
      req,
    );
    assert.equal(resMgr.deliveryStatus, "DISPATCHED");
    assert.equal(capturedCalls.length, 3);
  });
});
