import { isScaceApiError } from '@scace/sdk';
import * as React from 'react';
import {
  type AuthOrganization,
  type AuthSession,
  type AuthUser,
  buildTenantAppUrl,
  clearStoredSession,
  extractProfileLoadError,
  getCurrentTenantSlug,
  getStoredSession,
  initiateOAuthSignIn,
  isSessionAuthenticated,
  isSessionExpired,
  signOut as performSignOut,
  probeCookieSessionWithStatus,
  refreshSession,
  saveStoredSession,
  subscribeAuthSessionChanges,
  switchCookieOrganization,
  switchSessionOrganization,
  syncSessionProfile,
} from '@/lib/auth';

import {
  type ErpPermissionsMap,
  getEffectivePermissions,
  hasAnyErpPermission,
  hasErpPermission,
  type OrgPermissionRequirement,
} from '@/lib/permissions';

export interface AuthContextValue {
  session: AuthSession | null;
  user: AuthUser | null;
  organization: AuthOrganization | null;
  organizations: AuthOrganization[];
  permissions?: ErpPermissionsMap | null;
  hasPermission?: (required: OrgPermissionRequirement) => boolean;
  hasAnyPermission?: (requirements: readonly OrgPermissionRequirement[]) => boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  tenantSlug: string | null;
  signIn: (options?: { destinationPath?: string; organizationId?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  setSession: (session: AuthSession | null) => void;
  switchOrganization: (orgId: string) => Promise<void>;
  retryCookieSession?: () => Promise<AuthSession | null>;
  retryProfileLoad?: () => Promise<AuthSession | null>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);
const SILENT_SSO_PROBE_COOLDOWN_MS = 1500;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSessionState] = React.useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const silentProbeInFlightRef = React.useRef(false);
  const lastSilentProbeAtRef = React.useRef(0);
  const tenantSlug = getCurrentTenantSlug();

  const setSession = React.useCallback((next: AuthSession | null) => {
    setSessionState(next);
    if (next) {
      saveStoredSession(next);
    } else {
      clearStoredSession();
    }
  }, []);

  React.useEffect(() => {
    return subscribeAuthSessionChanges((updated) => {
      setSessionState(updated);
    });
  }, []);

  React.useEffect(() => {
    let isMounted = true;

    async function hydrateAndVerifySession() {
      // Always prefer an active Auth app session cookie over any stored OAuth token.
      const cookieResult = await probeCookieSessionWithStatus();
      if (cookieResult.status === 'ok') {
        if (isMounted) {
          setSessionState(cookieResult.session);
          setIsLoading(false);
        }
        return;
      }

      const stored = getStoredSession();
      if (!stored) {
        if (isMounted) {
          setSessionState(null);
          setIsLoading(false);
        }
        return;
      }

      let activeSession = stored;
      let refreshedOnStartup = false;

      if (isSessionExpired(stored)) {
        if (stored.tokens?.refreshToken) {
          try {
            activeSession = await refreshSession(stored);
            refreshedOnStartup = true;
          } catch (err) {
            console.warn('Session refresh failed on startup:', err);
            clearStoredSession();
            if (isMounted) {
              setSessionState(null);
              setIsLoading(false);
            }
            return;
          }
        } else {
          clearStoredSession();
          if (isMounted) {
            setSessionState(null);
            setIsLoading(false);
          }
          return;
        }
      }

      try {
        activeSession = await syncSessionProfile(activeSession);
      } catch (err) {
        const statusCode = isScaceApiError(err) ? err.statusCode : undefined;
        if (statusCode === 401 && !refreshedOnStartup && activeSession.tokens?.refreshToken) {
          try {
            const refreshed = await refreshSession(activeSession);
            activeSession = await syncSessionProfile(refreshed);
          } catch (retryErr) {
            console.warn('Session refresh & retry failed after 401 on startup:', retryErr);
            clearStoredSession();
            if (isMounted) {
              setSessionState(null);
              setIsLoading(false);
            }
            return;
          }
        } else if (statusCode === 401 || statusCode === 403) {
          clearStoredSession();
          if (isMounted) {
            setSessionState(null);
            setIsLoading(false);
          }
          return;
        } else {
          console.warn(
            'Could not sync /api/v1/me on startup; showing retryable profile error:',
            err,
          );
          activeSession = {
            ...activeSession,
            profileLoadError: extractProfileLoadError(err),
          };
        }
      }

      if (isMounted) {
        setSessionState(activeSession);
        setIsLoading(false);
      }
    }

    hydrateAndVerifySession();

    return () => {
      isMounted = false;
    };
  }, []);

  React.useEffect(() => {
    if (typeof window === 'undefined' || isLoading || isSessionAuthenticated(session)) {
      return;
    }

    let isMounted = true;

    async function handleSilentSsoCheck() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      const now = Date.now();
      if (
        silentProbeInFlightRef.current ||
        now - lastSilentProbeAtRef.current < SILENT_SSO_PROBE_COOLDOWN_MS
      ) {
        return;
      }
      silentProbeInFlightRef.current = true;
      lastSilentProbeAtRef.current = now;
      try {
        const result = await probeCookieSessionWithStatus();
        if (isMounted && result.status === 'ok') {
          setSessionState(result.session);
        }
      } finally {
        silentProbeInFlightRef.current = false;
      }
    }

    window.addEventListener('focus', handleSilentSsoCheck);
    document.addEventListener('visibilitychange', handleSilentSsoCheck);
    return () => {
      isMounted = false;
      window.removeEventListener('focus', handleSilentSsoCheck);
      document.removeEventListener('visibilitychange', handleSilentSsoCheck);
    };
  }, [isLoading, session]);

  const retryCookieSession = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const cookieResult = await probeCookieSessionWithStatus();
      if (cookieResult.status === 'ok') {
        setSessionState(cookieResult.session);
        return cookieResult.session;
      }
      if (cookieResult.status === 'unauthenticated') {
        setSessionState(null);
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const retryProfileLoad = React.useCallback(async () => {
    if (session?.tokens?.accessToken && session.authMethod !== 'cookie') {
      try {
        const updated = await syncSessionProfile(session);
        setSessionState(updated);
        return updated;
      } catch (err) {
        const statusCode = isScaceApiError(err) ? err.statusCode : undefined;
        if (statusCode === 401 || statusCode === 403) {
          clearStoredSession();
          setSessionState(null);
          return null;
        }
        const nextErr = extractProfileLoadError(err);
        setSessionState((prev) => (prev ? { ...prev, profileLoadError: nextErr } : prev));
        throw new Error(nextErr.message);
      }
    }

    const cookieResult = await probeCookieSessionWithStatus();
    if (cookieResult.status === 'ok') {
      setSessionState(cookieResult.session);
      return cookieResult.session;
    }
    if (cookieResult.status === 'unauthenticated') {
      setSessionState(null);
      return null;
    }
    const nextErr = extractProfileLoadError(cookieResult.error);
    setSessionState((prev) => (prev ? { ...prev, profileLoadError: nextErr } : prev));
    throw new Error(nextErr.message);
  }, [session]);

  const signIn = React.useCallback(
    async (options?: { destinationPath?: string; organizationId?: string }) => {
      const authorizeUrl = await initiateOAuthSignIn(options);
      if (typeof window !== 'undefined') {
        window.location.assign(authorizeUrl);
      }
    },
    [],
  );

  const signOut = React.useCallback(async () => {
    setIsLoading(true);
    try {
      await performSignOut(session);
    } finally {
      setSessionState(null);
      setIsLoading(false);
    }
  }, [session]);

  const switchOrganization = React.useCallback(
    async (orgId: string) => {
      if (!session || session.organization?.id === orgId) return;
      const targetOrg = session.organizations.find((o) => o.id === orgId);
      if (!targetOrg) return;

      const destinationPath =
        typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/';

      const currentTenantSlug = getCurrentTenantSlug();
      if (currentTenantSlug && targetOrg.slug && targetOrg.slug !== currentTenantSlug) {
        if (typeof window !== 'undefined') {
          window.location.assign(buildTenantAppUrl(targetOrg.slug, destinationPath));
        }
        return;
      }

      if (session.authMethod === 'cookie') {
        setIsLoading(true);
        try {
          const updated = await switchCookieOrganization(session, targetOrg.id);
          setSessionState(updated);
        } finally {
          setIsLoading(false);
        }
        return;
      }

      setIsLoading(true);
      try {
        const updated = await switchSessionOrganization(session, targetOrg.id);
        setSessionState(updated);
        setIsLoading(false);
        return;
      } catch (err) {
        if (session.authMethod === 'bearer') {
          setIsLoading(false);
          throw err;
        }
        console.warn(
          'In-place OAuth2 organization switch failed on apex host, falling back to OAuth re-authorization:',
          err,
        );
      }

      try {
        await signIn({
          organizationId: targetOrg.id,
          destinationPath,
        });
      } catch (err) {
        setIsLoading(false);
        throw err;
      }
    },
    [session, signIn],
  );

  const value = React.useMemo<AuthContextValue>(() => {
    const isAuthenticated = isSessionAuthenticated(session);
    const permissions = getEffectivePermissions(session);
    return {
      session,
      user: session?.user ?? null,
      organization: session?.organization ?? null,
      organizations: session?.organizations ?? [],
      permissions,
      hasPermission: (required: OrgPermissionRequirement) => hasErpPermission(session, required),
      hasAnyPermission: (requirements: readonly OrgPermissionRequirement[]) =>
        hasAnyErpPermission(session, requirements),
      isLoading,
      isAuthenticated,
      tenantSlug,
      signIn,
      signOut,
      setSession,
      switchOrganization,
      retryCookieSession,
      retryProfileLoad,
    };
  }, [
    session,
    isLoading,
    tenantSlug,
    signIn,
    signOut,
    setSession,
    switchOrganization,
    retryCookieSession,
    retryProfileLoad,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useOptionalAuth(): AuthContextValue | null {
  return React.useContext(AuthContext);
}

export function useAuth(): AuthContextValue {
  const context = React.useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
