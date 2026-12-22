import { describe, expect, it } from 'vitest';
import type { AuthSession } from './auth';
import {
  getEffectivePermissions,
  getResolvedPermissionsForRole,
  hasAnyErpPermission,
  hasErpPermission,
} from './permissions';

describe('permissions', () => {
  describe('getResolvedPermissionsForRole', () => {
    it('grants full operational and administrative access for owner and admin roles', () => {
      const ownerPerms = getResolvedPermissionsForRole('owner');
      const adminPerms = getResolvedPermissionsForRole('admin');

      expect(ownerPerms.item).toContain('create');
      expect(ownerPerms.organizationSettings).toContain('update');
      expect(ownerPerms.auditLog).toContain('read');

      expect(adminPerms.item).toContain('create');
      expect(adminPerms.organizationSettings).toContain('update');
      expect(adminPerms.auditLog).toContain('read');
    });

    it('grants operational access to manager while restricting root org deletion', () => {
      const managerPerms = getResolvedPermissionsForRole('manager');

      expect(managerPerms.item).toContain('create');
      expect(managerPerms.order).toContain('create');
      expect(managerPerms.inventory).toContain('adjust');
      expect(managerPerms.staff).toContain('read');
      expect(managerPerms.organization).toEqual([]);
      expect(managerPerms.organizationSettings).toContain('read');
      expect(managerPerms.organizationSettings).not.toContain('update');
    });

    it('grants member operational creation access without admin or audit access', () => {
      const memberPerms = getResolvedPermissionsForRole('member');

      expect(memberPerms.item).toContain('read');
      expect(memberPerms.order).toContain('create');
      expect(memberPerms.staff).toEqual(['read', 'selfUpdate']);
      expect(memberPerms.auditLog).toEqual([]);
      expect(memberPerms.organization).toEqual([]);
    });

    it('strictly confines viewer to read-only access', () => {
      const viewerPerms = getResolvedPermissionsForRole('viewer');

      expect(viewerPerms.item).toEqual(['read']);
      expect(viewerPerms.order).toEqual(['read']);
      expect(viewerPerms.inventory).toEqual(['read']);
      expect(viewerPerms.staff).toEqual(['read']);
      expect(viewerPerms.auditLog).toEqual([]);
      expect(viewerPerms.workflow).toEqual(['read']);
      expect(viewerPerms.workflow).not.toContain('manage');
      expect(viewerPerms.organization).toEqual([]);
    });
  });

  describe('getEffectivePermissions', () => {
    it('returns null when session is absent', () => {
      expect(getEffectivePermissions(null)).toBeNull();
      expect(getEffectivePermissions(undefined)).toBeNull();
    });

    const createMockSession = (opts: Partial<AuthSession> & { role?: string }): AuthSession => ({
      user: {
        id: 'user-mock',
        name: 'Mock User',
        email: 'mock@scace.io',
        role: opts.role ?? 'member',
        ...(opts.user ?? {}),
      },
      tokens: {
        accessToken: 'mock-token',
        expiresAt: Date.now() + 3600000,
        tokenType: 'Bearer',
        scope: '*',
      },
      organizations: [],
      apiBaseUrl: 'http://localhost:3000',
      authPortalUrl: 'http://localhost:3000',
      ...opts,
    });

    it('prioritizes server-hydrated session.permissions over role default', () => {
      const sessionWithExplicitPerms = createMockSession({
        role: 'admin',
        user: {
          id: 'user-1',
          name: 'Restricted Admin',
          email: 'admin@scace.io',
          role: 'admin',
        },
        permissions: {
          item: ['read'],
        },
      });

      const effective = getEffectivePermissions(sessionWithExplicitPerms);
      expect(effective).toEqual({ item: ['read'] });
      expect(effective?.organizationSettings).toBeUndefined();
    });

    it('falls back to role-derived permissions when session.permissions is omitted', () => {
      const sessionWithoutPerms = createMockSession({
        role: 'member',
        user: {
          id: 'user-2',
          name: 'Regular Member',
          email: 'member@scace.io',
          role: 'member',
        },
      });

      const effective = getEffectivePermissions(sessionWithoutPerms);
      expect(effective?.item).toContain('read');
      expect(effective?.order).toContain('create');
      expect(effective?.auditLog).toEqual([]);
    });
  });

  describe('hasErpPermission and hasAnyErpPermission', () => {
    const viewerSession: AuthSession = {
      user: { id: 'v1', name: 'Viewer User', email: 'v@scace.io', role: 'viewer' },
      tokens: {
        accessToken: 'viewer-token',
        expiresAt: Date.now() + 3600000,
        tokenType: 'Bearer',
        scope: '*',
      },
      organizations: [],
      apiBaseUrl: 'http://localhost:3000',
      authPortalUrl: 'http://localhost:3000',
      permissions: {
        item: ['read'],
        order: ['read'],
        inventory: ['read'],
        auditLog: [],
        workflow: [],
      },
    };

    const adminSession: AuthSession = {
      user: { id: 'a1', name: 'Admin User', email: 'a@scace.io', role: 'admin' },
      tokens: {
        accessToken: 'admin-token',
        expiresAt: Date.now() + 3600000,
        tokenType: 'Bearer',
        scope: '*',
      },
      organizations: [],
      apiBaseUrl: 'http://localhost:3000',
      authPortalUrl: 'http://localhost:3000',
      permissions: {
        item: ['read', 'create', 'update', 'archive'],
        order: ['read', 'create', 'update', 'cancel'],
        inventory: ['read', 'adjust', 'transfer'],
        organizationSettings: ['read', 'update'],
        auditLog: ['read'],
        workflow: ['read', 'manage', 'trigger'],
      },
    };

    it('enforces that viewer is denied mutating or restricted operations', () => {
      expect(hasErpPermission(viewerSession, { item: ['create'] })).toBe(false);
      expect(hasErpPermission(viewerSession, { order: ['create'] })).toBe(false);
      expect(hasErpPermission(viewerSession, { inventory: ['adjust'] })).toBe(false);
      expect(hasErpPermission(viewerSession, { auditLog: ['read'] })).toBe(false);
      expect(hasErpPermission(viewerSession, { workflow: ['manage'] })).toBe(false);
      expect(hasErpPermission(viewerSession, { workflow: ['read'] })).toBe(false);
    });

    it('allows viewer to perform granted read actions', () => {
      expect(hasErpPermission(viewerSession, { item: ['read'] })).toBe(true);
      expect(hasErpPermission(viewerSession, { order: ['read'] })).toBe(true);
      expect(hasErpPermission(viewerSession, { inventory: ['read'] })).toBe(true);
    });

    it('allows admin full operational and administrative permissions', () => {
      expect(hasErpPermission(adminSession, { item: ['create', 'update'] })).toBe(true);
      expect(hasErpPermission(adminSession, { organizationSettings: ['update'] })).toBe(true);
      expect(hasErpPermission(adminSession, { auditLog: ['read'] })).toBe(true);
      expect(hasErpPermission(adminSession, { workflow: ['manage'] })).toBe(true);
    });

    it('evaluates hasAnyErpPermission correctly', () => {
      expect(
        hasAnyErpPermission(viewerSession, [
          { auditLog: ['read'] },
          { workflow: ['manage'] },
        ]),
      ).toBe(false);

      expect(
        hasAnyErpPermission(viewerSession, [
          { auditLog: ['read'] },
          { item: ['read'] },
        ]),
      ).toBe(true);
    });
  });
});
