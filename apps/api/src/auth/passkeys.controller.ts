import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { z } from "zod";
import type { OrganizationScopedRequest } from "../organizations/organization.decorators.js";
import { PasskeysService } from "./passkeys.service.js";
import { assertHumanUserSession } from "./unified-auth.guard.js";

const registrationOptionsSchema = z
  .object({
    authenticatorAttachment: z.enum(["platform", "cross-platform"]).optional(),
    name: z.string().trim().min(1).max(120).optional(),
  })
  .optional();

const verifyRegistrationSchema = z.object({
  challengeToken: z.string().trim().min(10).max(256),
  response: z.record(z.string(), z.unknown()),
  name: z.string().trim().min(1).max(120).optional(),
});

const authenticationOptionsSchema = z
  .object({
    email: z.string().trim().email().max(320).optional(),
  })
  .optional();

const verifyAuthenticationSchema = z.object({
  challengeToken: z.string().trim().min(10).max(256),
  response: z.record(z.string(), z.unknown()),
});

const renamePasskeySchema = z.object({
  name: z.string().trim().min(1).max(120),
});

@Controller("api/v1/auth/passkeys")
export class PasskeysController {
  constructor(
    @Inject(PasskeysService) private readonly passkeysService: PasskeysService,
  ) {}

  @Get("android-config")
  @AllowAnonymous()
  getAndroidConfig() {
    return this.passkeysService.getAndroidPasskeyConfig();
  }

  @Post("register/options")
  async createRegistrationOptions(
    @Req() req: OrganizationScopedRequest,
    @Body() body: unknown,
  ) {
    assertHumanUserSession(req);
    const user = req.session?.user;
    if (!user?.id) {
      throw new UnauthorizedException("Authentication required.");
    }

    const parsed = registrationOptionsSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid passkey registration options payload.",
        issues: parsed.error.issues,
      });
    }

    return this.passkeysService.createRegistrationOptions({
      userId: user.id,
      email: user.email,
      name: user.name,
      displayName: user.name,
      authenticatorAttachment: parsed.data?.authenticatorAttachment,
      passkeyName: parsed.data?.name,
    });
  }

  @Post("register/verify")
  async verifyRegistration(
    @Req() req: OrganizationScopedRequest,
    @Body() body: unknown,
  ) {
    assertHumanUserSession(req);
    const user = req.session?.user;
    if (!user?.id) {
      throw new UnauthorizedException("Authentication required.");
    }

    const parsed = verifyRegistrationSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid passkey registration verification payload.",
        issues: parsed.error.issues,
      });
    }

    return this.passkeysService.verifyRegistration({
      userId: user.id,
      challengeToken: parsed.data.challengeToken,
      response: parsed.data.response as unknown as RegistrationResponseJSON,
      name: parsed.data.name,
      organizationId: req.authContext?.organizationId ?? null,
    });
  }

  @Post("authenticate/options")
  @AllowAnonymous()
  async createAuthenticationOptions(@Body() body: unknown) {
    const parsed = authenticationOptionsSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid passkey authentication options payload.",
        issues: parsed.error.issues,
      });
    }

    return this.passkeysService.createAuthenticationOptions({
      email: parsed.data?.email,
    });
  }

  @Post("authenticate/verify")
  @AllowAnonymous()
  async verifyAuthentication(
    @Req() req: OrganizationScopedRequest,
    @Body() body: unknown,
  ) {
    const parsed = verifyAuthenticationSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid passkey authentication verification payload.",
        issues: parsed.error.issues,
      });
    }

    const rawUserAgent = req.headers["user-agent"];
    const userAgent =
      typeof rawUserAgent === "string" ? rawUserAgent.slice(0, 512) : undefined;

    return this.passkeysService.verifyAuthentication({
      challengeToken: parsed.data.challengeToken,
      response: parsed.data.response as unknown as AuthenticationResponseJSON,
      ipAddress: req.ip,
      userAgent,
    });
  }

  @Get()
  async listPasskeys(@Req() req: OrganizationScopedRequest) {
    assertHumanUserSession(req);
    const user = req.session?.user;
    if (!user?.id) {
      throw new UnauthorizedException("Authentication required.");
    }
    return this.passkeysService.listUserPasskeys(user.id);
  }

  @Patch(":passkeyId")
  async renamePasskey(
    @Req() req: OrganizationScopedRequest,
    @Param("passkeyId") passkeyId: string,
    @Body() body: unknown,
  ) {
    assertHumanUserSession(req);
    const user = req.session?.user;
    if (!user?.id) {
      throw new UnauthorizedException("Authentication required.");
    }

    const parsed = renamePasskeySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: "Invalid passkey rename payload.",
        issues: parsed.error.issues,
      });
    }

    return this.passkeysService.renamePasskey(user.id, passkeyId, parsed.data.name);
  }

  @Delete(":passkeyId")
  async deletePasskey(
    @Req() req: OrganizationScopedRequest,
    @Param("passkeyId") passkeyId: string,
  ) {
    assertHumanUserSession(req);
    const user = req.session?.user;
    if (!user?.id) {
      throw new UnauthorizedException("Authentication required.");
    }
    return this.passkeysService.deletePasskey(user.id, passkeyId);
  }
}
