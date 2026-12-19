import { isScaceApiError } from '@scace/sdk';
import * as React from 'react';
import {
  type AuthOrganization,
  type AuthSession,
  type AuthUser,
  buildTenantAppUrl,
  clearStoredSession,
  getCurrentTenantSlug,
  getStoredSession,
  initiateOAuthSignIn,
  isSessionAuthenticated,
  isSessionExpired,
  signOut as performSignOut,
  probeCookieSession,
  refreshSession,
  saveStoredSession,
  subscribeAuthSessionChanges,
  switchCookieOrganization,
  switchSessionOrganization,
  syncSessionProfile,
} from '@/lib/auth';

export interface AuthContextValue {
  session: AuthSession | null;
  user: AuthUser | null;
  organization: AuthOrganization | null;
  organizations: AuthOrganization[];
  isLoading: boolean;
  isAuthenticated: boolean;
  tenantSlug: string | null;
  signIn: (options?: { destinationPath?: string; organizationId?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  setSession: (session: AuthSession | null) => void;
  switchOrganization: (orgId: string) => Promise<void>;
  retryCookieSession?: () => Promise<AuthSession | null>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSessionState] = React.useState<AuthSession | null>(() => getStoredSession());
  const [isLoading, setIsLoading] = React.useState(true);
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
      const stored = getStoredSession();
      if (!stored) {
        const cookieSession = await probeCookieSession();
        if (isMounted) {
          setSessionState(cookieSession);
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
            'Could not sync /api/v1/me on startup, continuing with stored session:',
            err,
          );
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

  const retryCookieSession = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const cookieSession = await probeCookieSession();
      setSessionState(cookieSession);
      return cookieSession;
    } finally {
      setIsLoading(false);
    }
  }, []);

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
    return {
      session,
      user: session?.user ?? null,
      organization: session?.organization ?? null,
      organizations: session?.organizations ?? [],
      isLoading,
      isAuthenticated,
      tenantSlug,
      signIn,
      signOut,
      setSession,
      switchOrganization,
      retryCookieSession,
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
