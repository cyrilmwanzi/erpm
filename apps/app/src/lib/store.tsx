import * as React from 'react';
import {
  type AuthOrganization,
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import { mapLocationToBranch } from '@/lib/catalog-api';
import { addTelemetryBreadcrumb, captureAppError, setTelemetryContext } from '@/lib/telemetry';
import {
  DEFAULT_ERP_PREFS,
  fetchOrganizationSettingsData,
  readOrgOperationalPrefs,
  saveOrgOperationalPrefs,
} from '@/lib/workspace-api';
import type { Branch, WorkspaceSettings } from '@/types/erp';

const BRANCH_STORAGE_KEY = 'scace-erp-active-branch-v1';

export interface WorkspaceRuntimeState {
  activeBranchId: string;
  branches: Branch[];
  settings: WorkspaceSettings;
}

const DEFAULT_SETTINGS: WorkspaceSettings = {
  companyName: 'Scace',
  workspaceCode: 'SCACE',
  taxId: '',
  timezone: 'UTC',
  fiscalYearStart: 'January 1',
  currency: 'USD',
  taxRatePct: DEFAULT_ERP_PREFS.taxRatePct,
  defaultTaxClass: DEFAULT_ERP_PREFS.defaultTaxClass,
  defaultPaymentTerms: DEFAULT_ERP_PREFS.defaultPaymentTerms,
  valuationMethod: DEFAULT_ERP_PREFS.valuationMethod,
  negativeStockPolicy: DEFAULT_ERP_PREFS.negativeStockPolicy,
  lowStockThreshold: DEFAULT_ERP_PREFS.lowStockThreshold,
  autoApproveTransfersUnder: DEFAULT_ERP_PREFS.autoApproveTransfersUnder,
  digestNotifications: DEFAULT_ERP_PREFS.digestNotifications,
  strictDockVerification: DEFAULT_ERP_PREFS.strictDockVerification,
  stockMovementsFrozen: DEFAULT_ERP_PREFS.stockMovementsFrozen,
  lastValuationSnapshotAt: undefined,
  prefixes: DEFAULT_ERP_PREFS.prefixes,
  integrations: DEFAULT_ERP_PREFS.integrations,
};

export const INITIAL_WORKSPACE_STATE: WorkspaceRuntimeState = {
  activeBranchId: 'ALL',
  branches: [],
  settings: DEFAULT_SETTINGS,
};

export type WorkspaceAction =
  | { type: 'SET_BRANCH'; branchId: string }
  | { type: 'SET_BRANCHES'; branches: Branch[] }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<WorkspaceSettings> }
  | { type: 'RUN_VALUATION_SNAPSHOT'; timestamp: string }
  | { type: 'HYDRATE_STATE'; state: Partial<WorkspaceRuntimeState> }
  | { type: 'RESET_WORKSPACE' };

export function workspaceReducer(
  state: WorkspaceRuntimeState,
  action: WorkspaceAction,
): WorkspaceRuntimeState {
  switch (action.type) {
    case 'HYDRATE_STATE':
      return {
        ...state,
        ...action.state,
        settings: {
          ...state.settings,
          ...action.state.settings,
        },
      };
    case 'SET_BRANCH':
      return { ...state, activeBranchId: action.branchId || 'ALL' };
    case 'SET_BRANCHES':
      return { ...state, branches: action.branches };
    case 'UPDATE_SETTINGS':
      return {
        ...state,
        settings: { ...state.settings, ...action.settings },
      };
    case 'RUN_VALUATION_SNAPSHOT':
      return {
        ...state,
        settings: { ...state.settings, lastValuationSnapshotAt: action.timestamp },
      };
    case 'RESET_WORKSPACE':
      return {
        ...INITIAL_WORKSPACE_STATE,
        branches: state.branches,
      };
  }
}

function getBranchStorageKey(organizationId?: string | null): string {
  return organizationId ? `${BRANCH_STORAGE_KEY}:${organizationId}` : BRANCH_STORAGE_KEY;
}

function readStoredBranchId(organizationId?: string | null): string {
  if (typeof window === 'undefined') return 'ALL';
  try {
    return window.localStorage.getItem(getBranchStorageKey(organizationId)) || 'ALL';
  } catch {
    return 'ALL';
  }
}

interface AuthBinding {
  session: AuthSession | null;
  organization: AuthOrganization | null;
  isAuthenticated: boolean;
}

interface WorkspaceContextValue {
  state: WorkspaceRuntimeState;
  dispatch: React.Dispatch<WorkspaceAction>;
  hydrated: boolean;
  bindAuth: (
    session: AuthSession | null,
    organization: AuthOrganization | null,
    isAuthenticated: boolean,
  ) => void;
  refreshWorkspace: () => Promise<void>;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [authBinding, setAuthBinding] = React.useState<AuthBinding>({
    session: null,
    organization: null,
    isAuthenticated: false,
  });

  const session = authBinding.session;
  const organization = authBinding.organization;
  const organizationId = organization?.id ?? session?.organization?.id;
  const isAuthenticated = Boolean(authBinding.isAuthenticated && isSessionAuthenticated(session));

  const [state, dispatch] = React.useReducer(workspaceReducer, INITIAL_WORKSPACE_STATE);
  const [hydrated, setHydrated] = React.useState(false);

  const bindAuth = React.useCallback(
    (
      nextSession: AuthSession | null,
      nextOrganization: AuthOrganization | null,
      nextAuthenticated: boolean,
    ) => {
      setAuthBinding((prev) => {
        if (
          prev.session === nextSession &&
          prev.organization?.id === nextOrganization?.id &&
          prev.isAuthenticated === nextAuthenticated
        ) {
          return prev;
        }
        return {
          session: nextSession,
          organization: nextOrganization,
          isAuthenticated: nextAuthenticated,
        };
      });
    },
    [],
  );

  const syncFromApi = React.useCallback(async () => {
    if (!isAuthenticated || !session || !organizationId) {
      return;
    }
    try {
      const sdk = createAuthenticatedScaceClient(session);
      const [orgData, locRes] = await Promise.all([
        fetchOrganizationSettingsData(session, organizationId).catch(() => null),
        sdk.locations.listLocations({ limit: 100 }).catch(() => null),
      ]);

      const branches = locRes ? (locRes.items ?? []).map((loc) => mapLocationToBranch(loc)) : [];
      if (locRes) {
        dispatch({ type: 'SET_BRANCHES', branches });
        const storedForOrg = readStoredBranchId(organizationId);
        if (storedForOrg !== 'ALL' && !branches.some((b) => b.id === storedForOrg)) {
          dispatch({ type: 'SET_BRANCH', branchId: 'ALL' });
        }
      }

      if (orgData) {
        const currencyCode =
          orgData.defaultCurrency === 'EUR' || orgData.defaultCurrency === 'GBP'
            ? orgData.defaultCurrency
            : 'USD';
        dispatch({
          type: 'UPDATE_SETTINGS',
          settings: {
            companyName: orgData.companyLegalName || orgData.organizationName,
            workspaceCode: orgData.organizationSlug.toUpperCase(),
            timezone: orgData.timezone,
            currency: currencyCode,
            taxRatePct: orgData.prefs.taxRatePct,
            defaultTaxClass: orgData.prefs.defaultTaxClass,
            defaultPaymentTerms: orgData.prefs.defaultPaymentTerms,
            valuationMethod: orgData.prefs.valuationMethod,
            negativeStockPolicy: orgData.prefs.negativeStockPolicy,
            lowStockThreshold: orgData.prefs.lowStockThreshold,
            autoApproveTransfersUnder: orgData.prefs.autoApproveTransfersUnder,
            digestNotifications: orgData.prefs.digestNotifications,
            strictDockVerification: orgData.prefs.strictDockVerification,
            stockMovementsFrozen: orgData.prefs.stockMovementsFrozen,
            lastValuationSnapshotAt: orgData.prefs.lastValuationSnapshotAt,
            prefixes: orgData.prefs.prefixes,
            integrations: orgData.prefs.integrations,
          },
        });
      }
    } catch (error) {
      captureAppError(error, { source: 'workspace_sync' });
    }
  }, [isAuthenticated, session, organizationId]);

  React.useEffect(() => {
    const storedBranch = readStoredBranchId(organizationId);
    const localPrefs = readOrgOperationalPrefs(organizationId);
    dispatch({
      type: 'HYDRATE_STATE',
      state: {
        activeBranchId: storedBranch,
        branches: [],
        settings: {
          ...DEFAULT_SETTINGS,
          companyName: organization?.name || DEFAULT_SETTINGS.companyName,
          workspaceCode: (organization?.slug || DEFAULT_SETTINGS.workspaceCode).toUpperCase(),
          ...localPrefs,
        },
      },
    });
    setHydrated(true);
  }, [organizationId, organization?.name, organization?.slug]);

  React.useEffect(() => {
    void syncFromApi();
  }, [syncFromApi]);

  React.useEffect(() => {
    if (typeof window !== 'undefined' && hydrated) {
      try {
        window.localStorage.setItem(getBranchStorageKey(organizationId), state.activeBranchId);
      } catch (error) {
        captureAppError(error, { source: 'workspace_branch.write' });
      }
    }
  }, [organizationId, state.activeBranchId, hydrated]);

  React.useEffect(() => {
    setTelemetryContext({
      activeBranchId: state.activeBranchId,
      workspaceCode: state.settings.workspaceCode,
      companyName: state.settings.companyName,
    });
  }, [state.activeBranchId, state.settings.workspaceCode, state.settings.companyName]);

  const trackedDispatch = React.useCallback(
    (action: WorkspaceAction) => {
      if (action.type !== 'HYDRATE_STATE') {
        addTelemetryBreadcrumb(`dispatch:${action.type}`, {
          actionType: action.type,
        });
      }
      if (action.type === 'UPDATE_SETTINGS' && organizationId) {
        saveOrgOperationalPrefs(organizationId, {
          taxRatePct: action.settings.taxRatePct,
          defaultTaxClass: action.settings.defaultTaxClass,
          defaultPaymentTerms: action.settings.defaultPaymentTerms,
          valuationMethod: action.settings.valuationMethod,
          negativeStockPolicy: action.settings.negativeStockPolicy,
          lowStockThreshold: action.settings.lowStockThreshold,
          autoApproveTransfersUnder: action.settings.autoApproveTransfersUnder,
          digestNotifications: action.settings.digestNotifications,
          strictDockVerification: action.settings.strictDockVerification,
          stockMovementsFrozen: action.settings.stockMovementsFrozen,
          lastValuationSnapshotAt: action.settings.lastValuationSnapshotAt,
          prefixes: action.settings.prefixes,
          integrations: action.settings.integrations,
        });
      }
      if (action.type === 'RUN_VALUATION_SNAPSHOT' && organizationId) {
        saveOrgOperationalPrefs(organizationId, {
          lastValuationSnapshotAt: action.timestamp,
        });
      }
      dispatch(action);
    },
    [organizationId],
  );

  const value = React.useMemo(
    () => ({
      state,
      dispatch: trackedDispatch,
      hydrated,
      bindAuth,
      refreshWorkspace: syncFromApi,
    }),
    [state, trackedDispatch, hydrated, bindAuth, syncFromApi],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used within WorkspaceProvider');
  }
  return ctx;
}
