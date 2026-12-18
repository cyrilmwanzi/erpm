import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '@/lib/auth';
import * as authLib from '@/lib/auth';
import {
  createCustomWorkflowRule,
  fetchWorkflowsOverview,
  formatDurationMs,
  formatScheduleSummary,
  provisionWorkflowBundle,
  resetWorkflowPolicy,
  signalWorkflowRun,
  upsertWorkflowPolicy,
} from '@/lib/workflows-api';

const mockSession: AuthSession = {
  user: { id: 'usr_1', name: 'Ava Chen', email: 'ava@scace.test', role: 'owner' },
  tokens: {
    accessToken: 'tok_live_123',
    expiresAt: Date.now() + 3600_000,
    tokenType: 'Bearer',
    scope: 'openid',
  },
  organization: { id: 'org_1', name: 'Scace Flagship', slug: 'scace-flagship' },
  organizations: [{ id: 'org_1', name: 'Scace Flagship', slug: 'scace-flagship' }],
  apiBaseUrl: 'https://api.scace.test',
  authPortalUrl: 'https://auth.scace.test',
};

describe('workflows-api client', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('formats durations and schedules accurately', () => {
    expect(formatDurationMs(null)).toBe('—');
    expect(formatDurationMs(420)).toBe('420 ms');
    expect(formatDurationMs(1850)).toBe('1.9 s');
    expect(formatDurationMs(90_000)).toBe('1.5 min');

    expect(
      formatScheduleSummary({
        supportsSchedule: false,
        scheduleEnabled: false,
        cronExpression: null,
        intervalMinutes: null,
      }),
    ).toBe('Event-driven only');
    expect(
      formatScheduleSummary({
        supportsSchedule: true,
        scheduleEnabled: true,
        cronExpression: null,
        intervalMinutes: 120,
        timezone: 'UTC',
      }),
    ).toBe('Every 2h (UTC)');
    expect(
      formatScheduleSummary({
        supportsSchedule: true,
        scheduleEnabled: true,
        cronExpression: '0 6 * * *',
        intervalMinutes: null,
        timezone: 'America/New_York',
      }),
    ).toBe('Cron 0 6 * * * (America/New_York)');
  });

  it('fetches workflows overview alongside active locations and normalizes custom rules', async () => {
    const getOverview = vi.fn().mockResolvedValue({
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
          description: 'Starter bundle',
          workflowTypes: ['EXPIRY_SCAN'],
          enableSchedules: true,
        },
      ],
      policies: [],
      customWorkflows: [
        {
          id: 'cw_1',
          organizationId: 'org_1',
          code: 'low-stock-alert',
          name: 'Low Stock Alert',
          description: 'Alert managers on low stock',
          category: 'INVENTORY',
          isEnabled: true,
          triggerType: 'LOW_STOCK_THRESHOLD',
          scheduleEnabled: true,
          cronExpression: null,
          intervalMinutes: 30,
          timezone: 'UTC',
          temporalScheduleId: 'org-custom:org_1:cw_1',
          conditions: { locationId: 'loc_1', minThresholdCount: 2, onlyWhenConditionMatches: true },
          steps: [
            {
              id: 's1',
              type: 'NOTIFY_ROLES',
              label: 'Notify managers',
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
          totalCatalogWorkflows: 13,
          configuredPoliciesCount: 4,
          enabledPoliciesCount: 13,
          activeSchedulesCount: 4,
          customWorkflowsCount: 1,
          enabledCustomWorkflowsCount: 1,
          totalRuns: 0,
          runningRuns: 0,
          completedRuns: 0,
          fallbackRuns: 0,
          failedRuns: 0,
          overallSuccessRatePct: 100,
          avgDurationMs: null,
        },
        byWorkflowType: [],
      },
    });

    const listLocations = vi.fn().mockResolvedValue({
      items: [{ id: 'loc_1', code: 'HUB-01', name: 'Main Hub' }],
    });

    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      workflows: { getOverview },
      locations: { listLocations },
    } as never);

    const overview = await fetchWorkflowsOverview(mockSession);
    expect(overview.locations).toEqual([{ id: 'loc_1', code: 'HUB-01', name: 'Main Hub' }]);
    expect(overview.customWorkflows[0]?.conditions?.locationId).toBe('loc_1');
    expect(overview.customWorkflows[0]?.steps[0]?.type).toBe('NOTIFY_ROLES');
  });

  it('delegates provisioning, policy updates/resets, custom creation, and signals to SDK', async () => {
    const provisionWorkflows = vi.fn().mockResolvedValue({
      bundle: 'STARTER',
      provisionedCount: 4,
      updatedCount: 0,
      skippedCount: 0,
      syncedSchedulesCount: 3,
      items: [],
    });
    const upsertPolicy = vi.fn().mockResolvedValue({ policy: {}, temporalSync: { synced: true } });
    const resetPolicy = vi.fn().mockResolvedValue({ policy: {}, temporalSync: { synced: true } });
    const createCustomWorkflow = vi.fn().mockResolvedValue({ workflow: { id: 'cw_2' } });
    const signalWorkflow = vi.fn().mockResolvedValue({ signaled: true });

    vi.spyOn(authLib, 'createAuthenticatedScaceClient').mockReturnValue({
      workflows: {
        provisionWorkflows,
        upsertPolicy,
        resetPolicy,
        createCustomWorkflow,
        signalWorkflow,
      },
    } as never);

    await provisionWorkflowBundle(mockSession, { bundle: 'STARTER', enableSchedules: true });
    expect(provisionWorkflows).toHaveBeenCalledWith({ bundle: 'STARTER', enableSchedules: true });

    await upsertWorkflowPolicy(mockSession, 'EXPIRY_SCAN', {
      intervalMinutes: 30,
      config: { escalateCriticalAfterMinutes: 45 },
    });
    expect(upsertPolicy).toHaveBeenCalledWith('EXPIRY_SCAN', {
      intervalMinutes: 30,
      config: { escalateCriticalAfterMinutes: 45 },
    });

    await resetWorkflowPolicy(mockSession, 'EXPIRY_SCAN');
    expect(resetPolicy).toHaveBeenCalledWith('EXPIRY_SCAN');

    await createCustomWorkflowRule(mockSession, {
      name: 'Urgent PO Guard',
      steps: [{ type: 'NOTIFY_ROLES', label: 'Notify', config: { targetRoles: ['owner'] } }],
    });
    expect(createCustomWorkflow).toHaveBeenCalled();

    await signalWorkflowRun(
      mockSession,
      'org:org_1:ORDER_FULFILLMENT:ord_1',
      'orderPaymentConfirmed',
      {
        amountCents: 1200,
      },
    );
    expect(signalWorkflow).toHaveBeenCalledWith('org:org_1:ORDER_FULFILLMENT:ord_1', {
      signalName: 'orderPaymentConfirmed',
      payload: { amountCents: 1200 },
    });
  });
});
