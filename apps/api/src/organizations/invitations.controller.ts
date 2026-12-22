import { Controller, Get, Inject, Param, Post, Req } from "@nestjs/common";
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { assertHumanUserSession } from "../auth/unified-auth.guard.js";
import type { OrganizationScopedRequest } from "./organization.decorators.js";
import { OrganizationsService } from "./organizations.service.js";

@Controller("api/v1/organizations/invitations")
export class InvitationsController {
  constructor(
    @Inject(OrganizationsService)
    private readonly organizationsService: OrganizationsService,
  ) {}

  @Get("mine")
  async listMyInvitations(
    @Session() userSession: UserSession,
    @Req() req: OrganizationScopedRequest,
  ) {
    if (req.authContext?.isServicePrincipal) {
      return { items: [] };
    }
    return this.organizationsService.listUserPendingInvitations(
      userSession.user.email,
    );
  }

  @Get(":invitationId")
  @AllowAnonymous()
  async getInvitationPreview(@Param("invitationId") invitationId: string) {
    return this.organizationsService.getInvitationPreview(invitationId);
  }

  @Post(":invitationId/accept")
  async acceptInvitation(
    @Param("invitationId") invitationId: string,
    @Session() userSession: UserSession,
    @Req() req: OrganizationScopedRequest,
  ) {
    assertHumanUserSession(req);
    return this.organizationsService.acceptInvitation(
      invitationId,
      userSession.user.emailVerified,
      req.headers,
      userSession.user.id,
    );
  }

  @Post(":invitationId/reject")
  async rejectInvitation(
    @Param("invitationId") invitationId: string,
    @Req() req: OrganizationScopedRequest,
  ) {
    assertHumanUserSession(req);
    return this.organizationsService.rejectInvitation(
      invitationId,
      req.headers,
    );
  }
}
