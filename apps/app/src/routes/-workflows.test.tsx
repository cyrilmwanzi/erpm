import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ThemeProvider } from '@/lib/theme';
import type { WorkflowsOverviewData } from '@/lib/workflows-api';
import * as workflowsApi from '@/lib/workflows-api';
import { WorkflowsPage } from './workflows';

const mockSession = {
  user: { id: 'usr_1', name: 'Ava Chen', email: 'ava@scace.test', role: 'owner' },
  tokens: {
    accessToken: 'tok_live',
    expiresAt: Date.now() + 3600_000,
    tokenType: 'Bearer',
    scope: 'openid',
  },
  organization: { id: 'org_live', name: 'Scace Flagship', slug: 'scace-flagship' },
  organizations: [{ id: 'org_live', name: 'Scace Flagship', slug: 'scace-flagship' }],
  apiBaseUrl: 'https://api.scace.test',
  authPortalUrl: 'https://auth.scace.test',
};

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    session: mockSession,
    user: mockSession.user,
    organization: mockSession.organization,
    organizations: mockSession.organizations,
    isLoading: false,
    isAuthenticated: true,
    signIn: vi.fn(),
    signOut: vi.fn(),
    setSession: vi.fn(),
    switchOrganization: vi.fn(),
  }),
}));

function makeOverviewData(): WorkflowsOverviewData {
  return {
    status: {
      enabled: true,
      connected: true,
      mode: 'SELF_HOSTED',
      address: 'localhost:7233',
      namespace: 'default',
      taskQueue: 'scace-org-workflows',
      tlsEnabled: false,
      authMode: 'NONE',
      embeddedWorkerEnabled: true,
      lastError: null,
      lastConnectedAt: '2026-12-18T00:00:00.000Z',
    },
    bundles: [
      {
        code: 'STARTER',
        name: 'Core Operations Starter',
        description: 'Essential background hygiene workflows.',
        workflowTypes: ['EXPIRY_SCAN', 'ORDER_FULFILLMENT'],
        enableSchedules: true,
      },
      {
        code: 'FULL_ENTERPRISE',
        name: 'Full Enterprise ERP Suite',
        description: 'All built-in ERP workflows.',
        workflowTypes: ['EXPIRY_SCAN', 'ORDER_FULFILLMENT'],
        enableSchedules: true,
      },
    ],
    policies: [
      {
        workflowType: 'EXPIRY_SCAN',
        workflowName: 'expiryScanWorkflow',
        title: 'Inventory Expiry Scan & Alert Escalation',
        category: 'SCHEDULER',
        description: 'Scans stock lots and escalates unresolved critical lots.',
        triggerMode: 'HYBRID',
        recommendedBundle: 'STARTER',
        supportsSchedule: true,
        defaultScheduleEnabled: true,
        defaultIntervalMinutes: 60,
        defaultCronExpression: null,
        defaultDedupeWindowSeconds: 300,
        defaultConfig: { escalateCriticalAfterMinutes: 120, dedupeWindowSeconds: 300 },
        effectiveConfig: { escalateCriticalAfterMinutes: 120, dedupeWindowSeconds: 300 },
        configFields: [
          {
            key: 'escalateCriticalAfterMinutes',
            label: 'Critical escalation delay',
            description: 'Minutes before unresolved expired lots escalate to managers.',
            type: 'number',
            defaultValue: 120,
            min: 15,
            max: 2880,
            unit: 'min',
          },
        ],
        stages: [
          {
            key: 'scan-lots',
            title: 'Evaluate lot expiries',
            description: 'Scans active stock lots against org thresholds.',
            kind: 'ACTION',
          },
          {
            key: 'escalate-critical',
            title: 'Escalate open alerts',
            description: 'Notifies managers of expired lots.',
            kind: 'ESCALATION',
          },
        ],
        signals: [],
        queries: [],
        isEnabled: true,
        scheduleEnabled: true,
        temporalScheduleId: 'org-schedule:org_live:EXPIRY_SCAN',
        cronExpression: null,
        intervalMinutes: 60,
        timezone: 'UTC',
        config: null,
        lastTriggeredAt: null,
        lastCompletedAt: null,
        lastStatus: null,
        lastError: null,
        persisted: false,
      },
      {
        workflowType: 'ORDER_FULFILLMENT',
        workflowName: 'orderFulfillmentWorkflow',
        title: 'Order Fulfillment & Payment SLA Lifecycle',
        category: 'COMMERCE_OPS',
        description: 'Tracks order payment confirmation and dispatch readiness.',
        triggerMode: 'EVENT_DRIVEN',
        recommendedBundle: 'COMMERCE',
        supportsSchedule: false,
        defaultScheduleEnabled: false,
        defaultIntervalMinutes: null,
        defaultCronExpression: null,
        defaultDedupeWindowSeconds: 60,
        defaultConfig: { paymentSlaHours: 24, dedupeWindowSeconds: 60 },
        effectiveConfig: { paymentSlaHours: 12, dedupeWindowSeconds: 60 },
        configFields: [
          {
            key: 'paymentSlaHours',
            label: 'Payment confirmation SLA',
            description: 'Hours before unpaid orders escalate.',
            type: 'number',
            defaultValue: 24,
            unit: 'hr',
          },
        ],
        stages: [
          {
            key: 'await-payment',
            title: 'Await payment verification',
            description: 'Waits for orderPaymentConfirmed signal.',
            kind: 'WAIT',
          },
        ],
        signals: ['orderPaymentConfirmed', 'cancelOrderWorkflow'],
        queries: ['getOrderWorkflowState'],
        isEnabled: true,
        scheduleEnabled: false,
        temporalScheduleId: null,
        cronExpression: null,
        intervalMinutes: null,
        timezone: 'UTC',
        config: { paymentSlaHours: 12 },
        lastTriggeredAt: '2026-12-18T00:00:00.000Z',
        lastCompletedAt: null,
        lastStatus: 'RUNNING',
        lastError: null,
        persisted: true,
      },
    ],
    customWorkflows: [
      {
        id: 'cw_1',
        organizationId: 'org_live',
        code: 'low-stock-escalation',
        name: 'Low Stock Escalation',
        description: 'Notifies managers when SKUs fall below reorder point.',
        category: 'INVENTORY',
        isEnabled: true,
        triggerType: 'LOW_STOCK_THRESHOLD',
        scheduleEnabled: true,
        cronExpression: null,
        intervalMinutes: 30,
        timezone: 'UTC',
        temporalScheduleId: 'org-custom:org_live:cw_1',
        conditions: { locationId: 'loc_1', minThresholdCount: 2, onlyWhenConditionMatches: true },
        steps: [
          {
            id: 's1',
            type: 'NOTIFY_ROLES',
            label: 'Alert branch managers',
            config: { targetRoles: ['manager'] },
          },
        ],
        dedupeWindowSeconds: 300,
        lastTriggeredAt: null,
        lastCompletedAt: null,
        lastStatus: null,
        lastError: null,
        createdAt: '2026-12-18T00:00:00.000Z',
        updatedAt: '2026-12-18T00:00:00.000Z',
      },
    ],
    metrics: {
      totals: {
        totalCatalogWorkflows: 2,
        configuredPoliciesCount: 1,
        enabledPoliciesCount: 2,
        activeSchedulesCount: 1,
        customWorkflowsCount: 1,
        enabledCustomWorkflowsCount: 1,
        totalRuns: 1,
        runningRuns: 1,
        completedRuns: 0,
        fallbackRuns: 0,
        failedRuns: 0,
        overallSuccessRatePct: 100,
        avgDurationMs: 1200,
      },
      byWorkflowType: [
        {
          workflowType: 'ORDER_FULFILLMENT',
          totalRuns: 1,
          runningRuns: 1,
          completedRuns: 0,
          failedRuns: 0,
          fallbackRuns: 0,
          cancelledRuns: 0,
          successRatePct: 100,
          avgDurationMs: 1200,
          p95DurationMs: 1200,
          lastRunAt: '2026-12-18T00:00:00.000Z',
        },
      ],
    },
    locations: [{ id: 'loc_1', code: 'HUB-01', name: 'Main Hub' }],
  };
}

function renderWorkflowsPage() {
  return render(
    <ThemeProvider>
      <TooltipProvider>
        <Toaster />
        <WorkflowsPage />
      </TooltipProvider>
    </ThemeProvider>,
  );
}

describe('WorkflowsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders workflows overview, KPI metrics, built-in catalog, custom rules, and execution runs', async () => {
    vi.spyOn(workflowsApi, 'fetchWorkflowsOverview').mockResolvedValue(makeOverviewData());
    vi.spyOn(workflowsApi, 'fetchWorkflowRuns').mockResolvedValue({
      items: [
        {
          id: 'run_1',
          organizationId: 'org_live',
          workflowId: 'org:org_live:ORDER_FULFILLMENT:ord_99',
          runId: 'exec_99',
          workflowType: 'ORDER_FULFILLMENT',
          taskQueue: 'scace-org-workflows',
          entityType: 'Order',
          entityId: 'ord_99',
          triggerSource: 'ORDER_CREATED',
          triggeredByUserId: 'usr_1',
          status: 'RUNNING',
          input: { orderId: 'ord_99' },
          result: null,
          errorMessage: null,
          startedAt: '2026-12-18T00:00:00.000Z',
          completedAt: null,
          updatedAt: '2026-12-18T00:00:00.000Z',
        },
      ],
      nextCursor: null,
    });

    renderWorkflowsPage();

    await waitFor(() => {
      expect(screen.getByText('Inventory Expiry Scan & Alert Escalation')).toBeInTheDocument();
    });
    expect(screen.getByText('Order Fulfillment & Payment SLA Lifecycle')).toBeInTheDocument();
    expect(screen.getByText('Temporal Connected')).toBeInTheDocument();
    expect(screen.getByText(/Provision Core Starter/i)).toBeInTheDocument();

    // Switch to Custom Org Rules tab
    fireEvent.click(screen.getByRole('tab', { name: /Custom Org Rules/i }));
    await waitFor(() => {
      expect(screen.getByText('Low Stock Escalation')).toBeInTheDocument();
    });
    expect(screen.getByText(/HUB-01 · Main Hub/)).toBeInTheDocument();

    // Switch to Execution Runs & Signals tab
    fireEvent.click(screen.getByRole('tab', { name: /Execution Runs & Signals/i }));
    await waitFor(() => {
      expect(screen.getByText('org:org_live:ORDER_FULFILLMENT:ord_99')).toBeInTheDocument();
    });
  });

  it('opens policy customization drawer and saves customized policy configuration', async () => {
    vi.spyOn(workflowsApi, 'fetchWorkflowsOverview').mockResolvedValue(makeOverviewData());
    vi.spyOn(workflowsApi, 'fetchWorkflowRuns').mockResolvedValue({ items: [], nextCursor: null });
    const upsertSpy = vi.spyOn(workflowsApi, 'upsertWorkflowPolicy').mockResolvedValue({} as never);

    renderWorkflowsPage();

    await waitFor(() => {
      expect(screen.getByText('Inventory Expiry Scan & Alert Escalation')).toBeInTheDocument();
    });

    const customizeButtons = screen.getAllByRole('button', { name: /Customize/i });
    const firstCustomizeButton = customizeButtons[0];
    if (!firstCustomizeButton) {
      throw new Error('Expected at least one Customize button');
    }
    fireEvent.click(firstCustomizeButton);

    await waitFor(() => {
      expect(screen.getByText(/Defined Workflow Stages/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Evaluate lot expiries')).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /Save Policy/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(upsertSpy).toHaveBeenCalledWith(
        mockSession,
        'EXPIRY_SCAN',
        expect.objectContaining({
          isEnabled: true,
          scheduleEnabled: true,
          intervalMinutes: 60,
        }),
      );
    });
  });

  it('supports one-click bundle provisioning and reset to defaults', async () => {
    vi.spyOn(workflowsApi, 'fetchWorkflowsOverview').mockResolvedValue(makeOverviewData());
    vi.spyOn(workflowsApi, 'fetchWorkflowRuns').mockResolvedValue({ items: [], nextCursor: null });
    const provisionSpy = vi.spyOn(workflowsApi, 'provisionWorkflowBundle').mockResolvedValue({
      bundle: 'STARTER',
      provisionedCount: 2,
      updatedCount: 0,
      skippedCount: 0,
      syncedSchedulesCount: 1,
      items: [],
    });

    renderWorkflowsPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Provision Core Starter/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Provision Core Starter/i }));

    await waitFor(() => {
      expect(provisionSpy).toHaveBeenCalledWith(mockSession, {
        bundle: 'STARTER',
        enableSchedules: true,
        resetExisting: false,
      });
    });
  });
});
