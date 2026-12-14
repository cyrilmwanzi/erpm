import * as React from 'react';
import {
  type AuthOrganization,
  type AuthSession,
  type AuthUser,
  clearStoredSession,
  getStoredSession,
  initiateOAuthSignIn,
  isSessionExpired,
  signOut as performSignOut,
  refreshSession,
  saveStoredSession,
} from '@/lib/auth';

export interface AuthContextValue {
  session: AuthSession | null;
  user: AuthUser | null;
  organization: AuthOrganization | null;
  organizations: AuthOrganization[];
  isLoading: boolean;
  isAuthenticated: boolean;
  signIn: (options?: { destinationPath?: string; organizationId?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  setSession: (session: AuthSession | null) => void;
  switchOrganization: (orgId: string) => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSessionState] = React.useState<AuthSession | null>(() => getStoredSession());
  const [isLoading, setIsLoading] = React.useState(true);

  const setSession = React.useCallback((next: AuthSession | null) => {
    setSessionState(next);
    if (next) {
      saveStoredSession(next);
    } else {
      clearStoredSession();
    }
  }, []);

  React.useEffect(() => {
    let isMounted = true;

    async function hydrateAndVerifySession() {
      const stored = getStoredSession();
      if (!stored) {
        if (isMounted) setIsLoading(false);
        return;
      }

      if (isSessionExpired(stored)) {
        if (stored.tokens.refreshToken) {
          try {
            const refreshed = await refreshSession(stored);
            if (isMounted) {
              setSessionState(refreshed);
              setIsLoading(false);
            }
            return;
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

      if (isMounted) {
        setSessionState(stored);
        setIsLoading(false);
      }
    }

    hydrateAndVerifySession();

    return () => {
      isMounted = false;
    };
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
      if (!session) return;
      const targetOrg = session.organizations.find((o) => o.id === orgId);
      if (!targetOrg) return;
      const updated: AuthSession = {
        ...session,
        organization: targetOrg,
      };
      setSession(updated);
    },
    [session, setSession],
  );

  const value = React.useMemo<AuthContextValue>(() => {
    const isAuthenticated = Boolean(session?.tokens?.accessToken && session?.user?.id);
    return {
      session,
      user: session?.user ?? null,
      organization: session?.organization ?? null,
      organizations: session?.organizations ?? [],
      isLoading,
      isAuthenticated,
      signIn,
      signOut,
      setSession,
      switchOrganization,
    };
  }, [session, isLoading, signIn, signOut, setSession, switchOrganization]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = React.useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
