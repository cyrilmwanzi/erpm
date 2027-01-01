import { Toaster } from '@scace/ui/sonner';
import { TooltipProvider } from '@scace/ui/tooltip';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { McpActionRecordDto, McpSecurityPolicyDto } from '@/lib/mcp-api';
import * as mcpApi from '@/lib/mcp-api';
import { ThemeProvider } from '@/lib/theme';
import { McpApprovalsPage } from './mcp-approvals';

let mockRole = 'owner';

const makeSession = () => ({
  user: { id: 'usr_1', name: 'Ava Chen', email: 'ava@scace.test', role: mockRole },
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
});

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => {
    const session = makeSession();
    return {
      session,
      user: session.user,
      organization: session.organization,
      organizations: session.organizations,
      isLoading: false,
      isAuthenticated: true,
      signIn: vi.fn(),
      signOut: vi.fn(),
      setSession: vi.fn(),
      switchOrganization: vi.fn(),
    };
  },
}));

const mockPolicy: McpSecurityPolicyDto = {
  id: 'pol_1',
  organizationId: 'org_live',
  mcpEnabled: true,
  defaultExecutionMode: 'APPROVAL_REQUIRED',
  requireHumanApprovalForPublish: true,
  requireHumanApprovalForUndo: false,
  allowServicePrincipalDirectExecute: false,
  allowDraftStagedActions: true,
  deniedTools: [],
  highRiskTools: ['shift_publish_shifts'],
  maxBatchSize: 50,
  draftTtlHours: 72,
  logReadTools: true,
  updatedByUserId: 'usr_1',
  createdAt: '2027-01-01T00:00:00.000Z',
  updatedAt: '2027-01-01T00:00:00.000Z',
};

function makeAction(overrides: Partial<McpActionRecordDto> = {}): McpActionRecordDto {
  return {
    id: 'act_1',
    organizationId: 'org_live',
    actionNumber: 'MCP-2027-0001',
    toolName: 'item_create_item',
    category: 'CATALOG_ITEMS',
    isMutation: true,
    status: 'PENDING_APPROVAL',
    executionMode: 'APPROVAL_REQUIRED',
    authMethod: 'OAUTH_ACCESS_TOKEN',
    actorUserId: 'usr_2',
    oauthClientId: 'oauth_1',
    clientId: 'claude-desktop',
    patId: null,
    isServicePrincipal: false,
    inputArgs: { name: 'Cold Brew Concentrate', sku: 'CB-001', unitPrice: 12.5 },
    previewSummary: { summary: 'Create catalog item Cold Brew Concentrate (CB-001)' },
    resultSummary: null,
    targetEntityType: 'Item',
    targetEntityId: 'item_12345678',
    targetEntityIds: ['item_12345678'],
    beforeSnapshot: null,
    afterSnapshot: null,
    rollbackStrategy: null,
    errorMessage: null,
    parentActionId: null,
    undoneByActionId: null,
    reviewedByUserId: null,
    reviewedAt: null,
    reviewNote: null,
    publishedByUserId: null,
    publishedAt: null,
    undoneByUserId: null,
    undoneAt: null,
    undoReason: null,
    expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
    ipAddress: '127.0.0.1',
    createdAt: '2027-01-01T02:00:00.000Z',
    updatedAt: '2027-01-01T02:00:00.000Z',
    ...overrides,
  };
}

function renderPage() {
  return render(
    <ThemeProvider>
      <TooltipProvider>
        <Toaster />
        <McpApprovalsPage />
      </TooltipProvider>
    </ThemeProvider>,
  );
}

describe('McpApprovalsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockRole = 'owner';
    vi.spyOn(mcpApi, 'fetchMcpPolicy').mockResolvedValue(mockPolicy);
  });

  it('renders pending MCP drafts and approves & publishes a draft', async () => {
    const draft = makeAction();
    vi.spyOn(mcpApi, 'listMcpActions').mockImplementation(async (_session, params) => {
      if (params?.status === 'PENDING_APPROVAL') return { items: [draft], nextCursor: null };
      if (!params?.status) return { items: [draft], nextCursor: null };
      return { items: [], nextCursor: null };
    });
    const reviewSpy = vi
      .spyOn(mcpApi, 'reviewMcpDraft')
      .mockResolvedValue({ action: { ...draft, status: 'PUBLISHED' }, result: { ok: true } });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('MCP-2027-0001')).toBeInTheDocument();
    });
    expect(
      screen.getByText('Create catalog item Cold Brew Concentrate (CB-001)'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Approve & Publish/i }));

    await waitFor(() => {
      expect(reviewSpy).toHaveBeenCalledWith(
        expect.anything(),
        'act_1',
        { approve: true, publishNow: true, note: null },
        'org_live',
      );
    });
  });

  it('rejects a pending draft via review endpoint', async () => {
    const draft = makeAction({ id: 'act_reject', actionNumber: 'MCP-2027-0002' });
    vi.spyOn(mcpApi, 'listMcpActions').mockImplementation(async (_session, params) => {
      if (params?.status === 'DRAFT') return { items: [draft], nextCursor: null };
      if (!params?.status) return { items: [draft], nextCursor: null };
      return { items: [], nextCursor: null };
    });
    const reviewSpy = vi
      .spyOn(mcpApi, 'reviewMcpDraft')
      .mockResolvedValue({ action: { ...draft, status: 'REJECTED' } });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('MCP-2027-0002')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Reject$/i }));

    await waitFor(() => {
      expect(reviewSpy).toHaveBeenCalledWith(
        expect.anything(),
        'act_reject',
        { approve: false, publishNow: false, note: null },
        'org_live',
      );
    });
  });

  it('allows undoing a reversible published action with a reason from the dialog', async () => {
    const published = makeAction({
      id: 'act_pub',
      actionNumber: 'MCP-2027-0003',
      status: 'PUBLISHED',
      rollbackStrategy: 'ITEM_UPDATE_RESTORE',
      beforeSnapshot: { name: 'Old Name', unitPrice: 10 },
      afterSnapshot: { name: 'New Name', unitPrice: 12 },
    });
    vi.spyOn(mcpApi, 'listMcpActions').mockImplementation(async (_session, params) => {
      if (params?.status === 'PUBLISHED') return { items: [published], nextCursor: null };
      if (!params?.status) return { items: [published], nextCursor: null };
      return { items: [], nextCursor: null };
    });
    const undoSpy = vi.spyOn(mcpApi, 'undoMcpAction').mockResolvedValue({
      undoneAction: { ...published, status: 'UNDONE' },
    });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /^Published$/i }));

    await waitFor(() => {
      expect(screen.getByText('MCP-2027-0003')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Undo$/i }));

    await waitFor(() => {
      expect(screen.getByText('Changed Fields (Before → After)')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Undo Reason/i), {
      target: { value: 'Wrong price updated by agent' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Undo Action/i }));

    await waitFor(() => {
      expect(undoSpy).toHaveBeenCalledWith(
        expect.anything(),
        'act_pub',
        { reason: 'Wrong price updated by agent', force: undefined },
        'org_live',
      );
    });
  });

  it('hides approval and policy controls for viewer role', async () => {
    mockRole = 'viewer';
    const draft = makeAction();
    vi.spyOn(mcpApi, 'listMcpActions').mockImplementation(async (_session, params) => {
      if (params?.status === 'PENDING_APPROVAL') return { items: [draft], nextCursor: null };
      if (!params?.status) return { items: [draft], nextCursor: null };
      return { items: [], nextCursor: null };
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('MCP-2027-0001')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Inspect/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve & Publish/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Reject$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /MCP Policy/i })).not.toBeInTheDocument();
  });
});
