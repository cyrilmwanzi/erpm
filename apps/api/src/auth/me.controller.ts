import { Controller, Get, Inject, Optional, Req, UnauthorizedException } from "@nestjs/common";
import { CrmConnectionMode, CrmProvisioningStatus, PlatformRole } from "@scace/db";
import { getEnv } from "../config/env.js";
import { PlatformCrmService } from "../crm/platform-crm.service.js";
import { PrismaService } from "../database/prisma.service.js";
import type { OrganizationScopedRequest } from "../organizations/organization.decorators.js";
import {
  getResolvedPermissionsForRole,
  intersectPermissionsWithScopes,
  type ErpResource,
} from "./permissions.js";

@Controller("api/v1/me")
export class MeController {
  constructor(
    @Inject(PrismaService) private readonly prismaService: PrismaService,
    @Optional()
    @Inject(PlatformCrmService)
    private readonly platformCrmService?: PlatformCrmService,
  ) {}

  @Get()
  async getProfile(@Req() req: OrganizationScopedRequest) {
    const userSession = req.session;
    if (!userSession?.user?.id) {
      throw new UnauthorizedException("Authentication required.");
    }

    const authContext = req.authContext;
    if (authContext?.isServicePrincipal && authContext.organizationId) {
      const org = await this.prismaService.raw.organization.findUnique({
        where: { id: authContext.organizationId },
        select: { id: true, name: true, slug: true, logo: true },
      });
      const roleName = authContext.serviceRole ?? "member";
      const basePermissions = getResolvedPermissionsForRole(roleName);
      const activePermissions = authContext.grantedScopes
        ? intersectPermissionsWithScopes(basePermissions, authContext.grantedScopes)
        : basePermissions;
      return {
        user: {
          ...userSession.user,
          platformRole: PlatformRole.USER,
          isSystemAdmin: false,
        },
        activeOrganizationId: authContext.organizationId,
        activePermissions,
        authContext,
        organizations: org
          ? [
              {
                memberId: `service:${authContext.oauthClientId ?? authContext.clientId}`,
                role: roleName,
                ...org,
              },
            ]
          : [],
        pendingInvitations: [],
      };
    }

    const emailNormalized = (userSession.user.email ?? "").trim().toLowerCase();
    type PendingInviteRow = {
      id: string;
      email: string;
      role: string | null;
      status: string;
      expiresAt: Date;
      organization: {
        id: string;
        name: string;
        slug: string;
        logo: string | null;
      };
      user: {
        name: string;
        email: string;
      } | null;
    };
    type OrgSettingsFeatureRow = {
      organizationId: string;
      features: unknown;
    };
    const rawClient = this.prismaService.raw as unknown as {
      invitation?: {
        findMany?: (args: unknown) => Promise<PendingInviteRow[]>;
      };
      organizationSettings?: {
        findMany?: (args: unknown) => Promise<OrgSettingsFeatureRow[]>;
      };
    };
    const invitationDelegate = rawClient.invitation;
    const orgSettingsDelegate = rawClient.organizationSettings;

    const [dbUser, memberships, pendingInvitesRaw] = await Promise.all([
      this.prismaService.raw.user.findUnique({
        where: { id: userSession.user.id },
        select: { platformRole: true, email: true, emailVerified: true },
      }),
      this.prismaService.raw.member.findMany({
        where: { userId: userSession.user.id },
        select: {
          id: true,
          role: true,
          createdAt: true,
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
              logo: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      }),
      emailNormalized && typeof invitationDelegate?.findMany === "function"
        ? invitationDelegate.findMany({
            where: {
              email: { equals: emailNormalized, mode: "insensitive" },
              status: "pending",
              expiresAt: { gt: new Date() },
            },
            select: {
              id: true,
              email: true,
              role: true,
              status: true,
              expiresAt: true,
              organization: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  logo: true,
                },
              },
              user: {
                select: {
                  name: true,
                  email: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([] as PendingInviteRow[]),
    ]);

    type OrgCrmRow = {
      organizationId: string;
      connectionMode: CrmConnectionMode;
      provisioningStatus: CrmProvisioningStatus;
      externalWorkspaceSlug: string | null;
      workspaceId: string | null;
      isEnabled: boolean;
      lastProvisionError: string | null;
    };
    const orgIds = memberships.map((m) => m.organization.id);
    const crmConnectionDelegate = (
      this.prismaService.raw as unknown as {
        crmConnection?: {
          findMany?: (args: unknown) => Promise<OrgCrmRow[]>;
        };
      }
    ).crmConnection;

    const [crmRows, platformCrmRuntime] = await Promise.all([
      orgIds.length > 0 && typeof crmConnectionDelegate?.findMany === "function"
        ? crmConnectionDelegate.findMany({
            where: { organizationId: { in: orgIds } },
            select: {
              organizationId: true,
              connectionMode: true,
              provisioningStatus: true,
              externalWorkspaceSlug: true,
              workspaceId: true,
              isEnabled: true,
              lastProvisionError: true,
            },
          })
        : Promise.resolve([] as OrgCrmRow[]),
      this.platformCrmService
        ? this.platformCrmService.resolveEffectiveRuntimeConfig().catch(() => null)
        : Promise.resolve(null),
    ]);

    const crmByOrg = new Map(crmRows.map((row) => [row.organizationId, row]));
    const crmPlatformConfigured = Boolean(
      platformCrmRuntime?.configured && platformCrmRuntime?.isEnabled,
    );

    const inviteOrgIds = Array.from(
      new Set(pendingInvitesRaw.map((inv) => inv.organization.id)),
    );
    const inviteOrgSettings: OrgSettingsFeatureRow[] =
      inviteOrgIds.length > 0 && typeof orgSettingsDelegate?.findMany === "function"
        ? await orgSettingsDelegate.findMany({
            where: { organizationId: { in: inviteOrgIds } },
            select: { organizationId: true, features: true },
          })
        : [];
    const featuresByOrg = new Map(
      inviteOrgSettings.map((row) => [row.organizationId, row.features]),
    );

    const env = getEnv();
    const emailLower = (dbUser?.email ?? userSession.user.email).toLowerCase();
    const isAllowlisted = env.SYSTEM_ADMIN_EMAILS.includes(emailLower);
    const effectivePlatformRole =
      isAllowlisted || dbUser?.platformRole === PlatformRole.SYSTEM_ADMIN
        ? PlatformRole.SYSTEM_ADMIN
        : PlatformRole.USER;

    const requestedSlug = authContext?.requestedOrganizationSlug ?? null;
    const requestedMembership = requestedSlug
      ? (memberships.find(
          (m) => m.organization.slug.toLowerCase() === requestedSlug.toLowerCase(),
        ) ?? null)
      : null;
    const requestedOrganization = requestedSlug
      ? requestedMembership
        ? {
            slug: requestedSlug,
            organizationId: requestedMembership.organization.id,
            name: requestedMembership.organization.name,
            status: "authorized" as const,
          }
        : {
            slug: requestedSlug,
            organizationId: null,
            status:
              authContext?.slugResolutionStatus === "not_found"
                ? ("not_found" as const)
                : ("forbidden" as const),
          }
      : null;

    const candidateActiveOrgId = requestedSlug
      ? (requestedMembership?.organization.id ??
          userSession.session?.activeOrganizationId ??
          null)
      : (authContext?.organizationId ??
          userSession.session?.activeOrganizationId ??
          null);

    const effectiveActiveOrganizationId = requestedSlug
      ? candidateActiveOrgId
      : (candidateActiveOrgId &&
          memberships.some((m) => m.organization.id === candidateActiveOrgId)
          ? candidateActiveOrgId
          : (memberships[0]?.organization.id ?? null));

    const orderedMemberships = effectiveActiveOrganizationId
      ? [
          ...memberships.filter((m) => m.organization.id === effectiveActiveOrganizationId),
          ...memberships.filter((m) => m.organization.id !== effectiveActiveOrganizationId),
        ]
      : memberships;

    const activeMembership =
      requestedSlug
        ? requestedMembership
        : effectiveActiveOrganizationId
          ? (memberships.find((m) => m.organization.id === effectiveActiveOrganizationId) ?? null)
          : null;

    let activePermissions: Record<ErpResource, string[]> | null = null;
    if (
      activeMembership &&
      (!requestedOrganization || requestedOrganization.status === "authorized")
    ) {
      const basePermissions = getResolvedPermissionsForRole(activeMembership.role);
      activePermissions = authContext?.grantedScopes
        ? intersectPermissionsWithScopes(basePermissions, authContext.grantedScopes)
        : basePermissions;
    }

    return {
      user: {
        ...userSession.user,
        emailVerified: dbUser?.emailVerified ?? userSession.user.emailVerified ?? false,
        platformRole: effectivePlatformRole,
        isSystemAdmin:
          effectivePlatformRole === PlatformRole.SYSTEM_ADMIN &&
          (dbUser?.emailVerified ?? userSession.user.emailVerified ?? false),
      },
      activeOrganizationId: effectiveActiveOrganizationId,
      activePermissions,
      ...(requestedOrganization ? { requestedOrganization } : {}),
      authContext: authContext ?? null,
      crmPlatformConfigured,
      organizations: orderedMemberships.map((m) => {
        const crm = crmByOrg.get(m.organization.id);
        return {
          memberId: m.id,
          role: m.role,
          ...m.organization,
          crmWorkspace: {
            connectionMode: crm?.connectionMode ?? CrmConnectionMode.PLATFORM_MANAGED,
            provisioningStatus:
              crm?.provisioningStatus ?? CrmProvisioningStatus.NOT_PROVISIONED,
            workspaceId: crm?.workspaceId ?? null,
            externalWorkspaceSlug: crm?.externalWorkspaceSlug ?? null,
            isEnabled: crm?.isEnabled ?? false,
            lastProvisionError: crm?.lastProvisionError ?? null,
          },
        };
      }),
      pendingInvitations: pendingInvitesRaw.map((inv) => {
        const rawFeatures = featuresByOrg.get(inv.organization.id);
        const featuresObj =
          rawFeatures && typeof rawFeatures === "object" && !Array.isArray(rawFeatures)
            ? (rawFeatures as Record<string, unknown>)
            : null;
        const grantedApps: string[] = [];
        if (!featuresObj || featuresObj.erp !== false) grantedApps.push("Scace ERP");
        if (!featuresObj || featuresObj.pos !== false) grantedApps.push("Scace POS");
        if (!featuresObj || featuresObj.production !== false) {
          grantedApps.push("Scace Production");
        }
        return {
          id: inv.id,
          email: inv.email,
          role: inv.role ?? "member",
          status: inv.status,
          expiresAt: inv.expiresAt,
          organization: inv.organization,
          inviter: {
            name: inv.user?.name ?? "Workspace Admin",
            email: inv.user?.email ?? null,
          },
          grantedApps,
        };
      }),
    };
  }
}
