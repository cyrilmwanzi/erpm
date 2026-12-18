import type {
  CalendarCreateCalendarEventInput,
  CalendarGetCalendarEventsResponse,
  CalendarUpdateCalendarEventInput,
  ScaceSdk,
  WorkItemsCreateWorkItemInput,
  WorkItemsListWorkItemsResponse,
  WorkItemsUpdateWorkItemInput,
  WorkItemsUpdateWorkItemStatusInput,
  WorkShiftsCreateShiftInput,
  WorkShiftsCreateTemplateInput,
  WorkShiftsListShiftsResponse,
  WorkShiftsListTemplatesResponse,
  WorkShiftsUpdateShiftInput,
} from '@scace/sdk';
import {
  type AuthSession,
  createAuthenticatedScaceClient,
  isSessionAuthenticated,
} from '@/lib/auth';
import { getApiErrorMessage, mapLocationToBranch } from '@/lib/catalog-api';
import { mapStaffProfileToMember } from '@/lib/staff-api';
import type {
  Branch,
  CalendarCategory,
  CalendarEvent,
  DayOfWeek,
  ErpTask,
  ShiftAssignment,
  ShiftWindowConfig,
  StaffMember,
  TaskPriority,
  TaskStatus,
  TaskSubtask,
} from '@/types/erp';

export { getApiErrorMessage };

export type ApiWorkItem = WorkItemsListWorkItemsResponse['items'][number];
export type ApiWorkShift = WorkShiftsListShiftsResponse['items'][number];
export type ApiShiftTemplate = WorkShiftsListTemplatesResponse['items'][number];
export type ApiCalendarFeedItem = CalendarGetCalendarEventsResponse['events'][number];

export interface ErpTaskView extends ErpTask {
  itemNumber: string;
  apiStatus: ApiWorkItem['status'];
  apiPriority: ApiWorkItem['priority'];
  sourceType: ApiWorkItem['sourceType'];
  slaBreached: boolean;
  estimatedMinutes: number;
  actualMinutes: number;
  tags: string[];
}

export interface ErpShiftView extends ShiftAssignment {
  shiftNumber: string;
  apiStatus: ApiWorkShift['status'];
  startAt: string;
  endAt: string;
  title: string | null;
  staffName: string;
  shiftTemplateId: string | null;
}

export interface ErpCalendarEventView extends CalendarEvent {
  kind: ApiCalendarFeedItem['kind'];
  canEdit: boolean;
  allDay: boolean;
  startAt: string;
  endAt: string;
  staffName?: string | null;
}

export interface TasksWorkspaceData {
  tasks: ErpTaskView[];
  staff: StaffMember[];
  branches: Branch[];
}

export interface ShiftsWorkspaceData {
  shifts: ErpShiftView[];
  shiftWindows: ShiftWindowConfig[];
  templates: ApiShiftTemplate[];
  staff: StaffMember[];
  branches: Branch[];
}

export interface CalendarWorkspaceData {
  events: ErpCalendarEventView[];
  branches: Branch[];
  staff: StaffMember[];
}

function requireClientForOrganization(
  session: AuthSession | null,
  explicitOrganizationId?: string,
): {
  sdk: ScaceSdk;
  organizationId: string;
} {
  if (!isSessionAuthenticated(session) || !session) {
    throw new Error('Authentication required. Please sign in to Scace ERP.');
  }
  const organizationId = explicitOrganizationId || session.organization?.id || '';
  if (!organizationId) {
    throw new Error('No active Scace organization selected.');
  }
  const effectiveSession =
    explicitOrganizationId && explicitOrganizationId !== session.organization?.id
      ? {
          ...session,
          organization: {
            id: explicitOrganizationId,
            name: session.organization?.name ?? '',
            slug: session.organization?.slug ?? '',
          },
        }
      : session;
  return {
    sdk: createAuthenticatedScaceClient(effectiveSession),
    organizationId,
  };
}

const PRIORITY_FROM_API: Record<ApiWorkItem['priority'], TaskPriority> = {
  LOW: 'Low',
  NORMAL: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

const PRIORITY_TO_API: Record<TaskPriority, ApiWorkItem['priority']> = {
  Low: 'LOW',
  Medium: 'NORMAL',
  High: 'HIGH',
  Urgent: 'URGENT',
};

const SOURCE_TYPE_TO_PROJECT: Record<ApiWorkItem['sourceType'], string> = {
  GENERAL: 'Warehouse Ops',
  DELIVERY: 'Q4 Logistics',
  MAINTENANCE: 'Facility Ops',
  PRODUCTION_OPERATION: 'Production Floor',
  QUALITY_CHECK: 'Inventory Audit',
  STAFF_JOB: 'Field Services',
};

export function mapApiWorkItemStatusToUi(
  item: Pick<ApiWorkItem, 'status' | 'slaBreached' | 'dueAt'>,
): TaskStatus {
  if (item.status === 'DONE') return 'Completed';
  if (item.status === 'BLOCKED') return 'Overdue';
  if (item.status !== 'CANCELLED' && item.slaBreached) return 'Overdue';
  if (item.status !== 'CANCELLED' && item.dueAt) {
    const dueMs = new Date(item.dueAt).getTime();
    if (
      !Number.isNaN(dueMs) &&
      dueMs < Date.now() &&
      item.status !== 'IN_PROGRESS' &&
      item.status !== 'IN_REVIEW'
    ) {
      return 'Overdue';
    }
  }
  if (item.status === 'IN_PROGRESS' || item.status === 'IN_REVIEW') return 'In Progress';
  return 'To Do';
}

export function mapUiStatusToApiWorkItem(
  status: TaskStatus,
): WorkItemsUpdateWorkItemStatusInput['status'] {
  switch (status) {
    case 'Completed':
      return 'DONE';
    case 'In Progress':
      return 'IN_PROGRESS';
    case 'Overdue':
      return 'BLOCKED';
    case 'To Do':
      return 'TODO';
  }
}

export function mapUiPriorityToApiWorkItem(priority: TaskPriority): ApiWorkItem['priority'] {
  return PRIORITY_TO_API[priority];
}

function parseChecklistToSubtasks(
  raw: unknown,
  assigneeName: string,
  fallbackDue: string,
): TaskSubtask[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === 'object'),
    )
    .map((entry, idx) => ({
      id: typeof entry.id === 'string' && entry.id ? entry.id : `CHK-${idx + 1}`,
      title:
        typeof entry.label === 'string' ? entry.label : String(entry.title ?? 'Checklist step'),
      completed: Boolean(entry.done ?? entry.completed),
      assigneeName: typeof entry.assigneeName === 'string' ? entry.assigneeName : assigneeName,
      dueDate: typeof entry.dueDate === 'string' ? entry.dueDate : fallbackDue,
    }));
}

function toChecklistPayload(
  subtasks: TaskSubtask[],
): Array<{ id: string; label: string; done: boolean }> {
  return subtasks.map((s) => ({
    id: s.id,
    label: s.title,
    done: s.completed,
  }));
}

function toYmd(iso?: string | null, fallback = ''): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function mapApiWorkItemToTaskView(item: ApiWorkItem): ErpTaskView {
  const assigneeName = item.assignedStaff?.displayName ?? 'Unassigned';
  const todayIso = new Date().toISOString().slice(0, 10);
  const dueDate = toYmd(item.dueAt, todayIso);
  const startDate = toYmd(item.scheduledStartAt ?? item.startedAt ?? item.createdAt, dueDate);
  const subtasks = parseChecklistToSubtasks(item.checklist, assigneeName, dueDate);
  const status = mapApiWorkItemStatusToUi(item);
  const meta =
    item.metadata && typeof item.metadata === 'object' && !Array.isArray(item.metadata)
      ? (item.metadata as Record<string, unknown>)
      : {};

  let progress = 0;
  if (status === 'Completed') {
    progress = 100;
  } else if (subtasks.length > 0) {
    progress = Math.round((subtasks.filter((s) => s.completed).length / subtasks.length) * 100);
  } else if (status === 'In Progress') {
    progress = 50;
  }

  const project =
    typeof meta.project === 'string' && meta.project.trim()
      ? meta.project.trim()
      : (SOURCE_TYPE_TO_PROJECT[item.sourceType] ?? 'Warehouse Ops');
  const sectionLabel =
    typeof meta.sectionLabel === 'string' && meta.sectionLabel.trim()
      ? meta.sectionLabel.trim()
      : item.tags[0] || item.sourceType;
  const linkedEntity =
    typeof meta.linkedEntity === 'string' && meta.linkedEntity.trim()
      ? meta.linkedEntity.trim()
      : item.orderId || item.fulfillmentId || item.productionBatchId || undefined;

  return {
    id: item.id,
    itemNumber: item.itemNumber,
    title: item.title,
    description: item.description ?? '',
    project,
    sectionLabel,
    priority: PRIORITY_FROM_API[item.priority] ?? 'Medium',
    status,
    apiStatus: item.status,
    apiPriority: item.priority,
    sourceType: item.sourceType,
    slaBreached: item.slaBreached,
    startDate,
    dueDate,
    estimatedHours: Number(((item.estimatedMinutes || 60) / 60).toFixed(1)),
    estimatedMinutes: item.estimatedMinutes || 60,
    actualMinutes: item.actualMinutes || 0,
    createdAt: toYmd(item.createdAt, todayIso),
    progress,
    assigneeIds: item.assignedStaffId ? [item.assignedStaffId] : [],
    branchId: item.locationId ?? 'ALL',
    linkedEntity,
    attachments: [],
    subtasks,
    comments: [],
    tags: item.tags ?? [],
  };
}

export async function fetchTasksWorkspaceData(
  session: AuthSession | null,
  organizationId?: string,
  locationId?: string,
): Promise<TasksWorkspaceData> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const [itemsRes, staffRes, locationsRes] = await Promise.all([
    sdk.workItems.listWorkItems({
      limit: 100,
      locationId: locationId && locationId !== 'ALL' ? locationId : undefined,
    }),
    sdk.staff.listStaff({ limit: 100 }),
    sdk.locations.listLocations({ limit: 100 }),
  ]);

  const branches = (locationsRes.items ?? []).map((loc) => mapLocationToBranch(loc));
  const locationNamesById = new Map(branches.map((b) => [b.id, b.name]));
  const staff = (staffRes.items ?? []).map((member) =>
    mapStaffProfileToMember(member, locationNamesById),
  );

  const tasks = (itemsRes.items ?? [])
    .filter((item) => item.status !== 'CANCELLED')
    .map(mapApiWorkItemToTaskView);

  return { tasks, staff, branches };
}

export async function fetchWorkItemComments(
  session: AuthSession | null,
  workItemId: string,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const detail = await sdk.workItems.getWorkItem(workItemId);
  return (detail.comments ?? []).map((c) => ({
    id: c.id,
    author: c.authorStaff?.displayName ?? 'Workspace Member',
    text: c.body,
    timestamp: new Date(c.createdAt).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  }));
}

export async function createWorkItemTask(
  session: AuthSession | null,
  input: WorkItemsCreateWorkItemInput,
  organizationId?: string,
): Promise<ErpTaskView> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const created = await sdk.workItems.createWorkItem(input);
  return mapApiWorkItemToTaskView(created as unknown as ApiWorkItem);
}

export async function updateWorkItemTask(
  session: AuthSession | null,
  workItemId: string,
  input: WorkItemsUpdateWorkItemInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workItems.updateWorkItem(workItemId, input);
}

export async function assignWorkItemTask(
  session: AuthSession | null,
  workItemId: string,
  assignedStaffId: string | null,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workItems.assignWorkItem(workItemId, { assignedStaffId });
}

export async function updateWorkItemTaskStatus(
  session: AuthSession | null,
  workItemId: string,
  status: WorkItemsUpdateWorkItemStatusInput['status'],
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workItems.updateWorkItemStatus(workItemId, {
    status,
    completionOutcome: status === 'DONE' ? 'ON_TIME' : status === 'CANCELLED' ? 'CANCELLED' : null,
  });
}

export async function saveTaskSubtasksChecklist(
  session: AuthSession | null,
  workItemId: string,
  subtasks: TaskSubtask[],
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workItems.updateWorkItem(workItemId, {
    checklist: toChecklistPayload(subtasks),
  });
}

export async function addWorkItemTaskComment(
  session: AuthSession | null,
  workItemId: string,
  body: string,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workItems.addComment(workItemId, { body });
}

const JS_DAY_TO_DOW: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatHm(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '08:00';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function mapApiShiftStatusToUi(status: ApiWorkShift['status']): ShiftAssignment['status'] {
  switch (status) {
    case 'PUBLISHED':
    case 'CLAIMED':
    case 'IN_PROGRESS':
    case 'COMPLETED':
      return 'Confirmed';
    case 'OPEN':
      return 'Open';
    case 'DRAFT':
      return 'Pending';
    case 'NO_SHOW':
    case 'CANCELLED':
      return 'Leave';
  }
}

export function mapApiShiftToView(shift: ApiWorkShift): ErpShiftView {
  const dateYmd = toYmd(shift.shiftDate || shift.startAt);
  const parsed = new Date(`${dateYmd}T00:00:00`);
  const dayOfWeek: DayOfWeek = Number.isNaN(parsed.getTime())
    ? 'Mon'
    : (JS_DAY_TO_DOW[parsed.getDay()] ?? 'Mon');
  const startTime = formatHm(shift.startAt);
  const endTime = formatHm(shift.endAt);
  const templateLabel = shift.shiftTemplate?.name || shift.title || 'Shift';

  return {
    id: shift.id,
    shiftNumber: shift.shiftNumber,
    staffId: shift.staffId ?? '',
    staffName: shift.staff?.displayName ?? 'Open Slot',
    branchId: shift.locationId ?? 'ALL',
    dayOfWeek,
    shiftWindow: `${templateLabel} (${startTime}–${endTime})`,
    startTime,
    endTime,
    zone:
      shift.workCenter?.name ||
      shift.department?.name ||
      shift.location?.name ||
      'Operations Floor',
    status: mapApiShiftStatusToUi(shift.status),
    apiStatus: shift.status,
    notes: shift.notes ?? undefined,
    date: dateYmd,
    startAt: shift.startAt,
    endAt: shift.endAt,
    title: shift.title,
    shiftTemplateId: shift.shiftTemplateId,
  };
}

export async function fetchShiftsWorkspaceData(
  session: AuthSession | null,
  params: { from: string; to: string; locationId?: string },
  organizationId?: string,
): Promise<ShiftsWorkspaceData> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const [shiftsRes, templatesRes, staffRes, locationsRes] = await Promise.all([
    sdk.workShifts.listShifts({
      from: `${params.from}T00:00:00.000Z`,
      to: `${params.to}T23:59:59.999Z`,
      locationId: params.locationId && params.locationId !== 'ALL' ? params.locationId : undefined,
      limit: 100,
    }),
    sdk.workShifts.listTemplates({ includeInactive: 'false' }),
    sdk.staff.listStaff({ limit: 100 }),
    sdk.locations.listLocations({ limit: 100 }),
  ]);

  const branches = (locationsRes.items ?? []).map((loc) => mapLocationToBranch(loc));
  const locationNamesById = new Map(branches.map((b) => [b.id, b.name]));
  const staff = (staffRes.items ?? []).map((member) =>
    mapStaffProfileToMember(member, locationNamesById),
  );
  const templates = templatesRes.items ?? [];
  const shiftWindows: ShiftWindowConfig[] = templates.map((tpl) => ({
    id: tpl.id,
    label: tpl.name,
    startTime: tpl.startTime,
    endTime: tpl.endTime,
  }));

  const shifts = (shiftsRes.items ?? [])
    .filter((s) => s.status !== 'CANCELLED')
    .map(mapApiShiftToView);

  return {
    shifts,
    shiftWindows,
    templates,
    staff,
    branches,
  };
}

export async function createWorkShiftRecord(
  session: AuthSession | null,
  input: WorkShiftsCreateShiftInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workShifts.createShift(input);
}

export async function updateWorkShiftRecord(
  session: AuthSession | null,
  shiftId: string,
  input: WorkShiftsUpdateShiftInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workShifts.updateShift(shiftId, input);
}

export async function reassignWorkShiftRecord(
  session: AuthSession | null,
  shiftId: string,
  targetStaffId: string | null,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workShifts.reassignShift(shiftId, {
    targetStaffId,
    allowCapacityOverride: true,
    allowSkillOverride: true,
  });
}

export async function cancelWorkShiftRecord(
  session: AuthSession | null,
  shiftId: string,
  reason?: string,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workShifts.cancelShift(shiftId, { reason: reason ?? 'Removed from roster' });
}

export async function publishWorkShiftsRange(
  session: AuthSession | null,
  input: { shiftIds?: string[]; from?: string; to?: string; locationId?: string },
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workShifts.publishShifts(input);
}

export async function createShiftTemplateRecord(
  session: AuthSession | null,
  input: WorkShiftsCreateTemplateInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workShifts.createTemplate(input);
}

export async function updateShiftTemplateRecord(
  session: AuthSession | null,
  templateId: string,
  input: Partial<WorkShiftsCreateTemplateInput>,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.workShifts.updateTemplate(templateId, input);
}

function mapFeedKindToCategory(
  kind: ApiCalendarFeedItem['kind'],
  metadata: unknown,
): CalendarCategory {
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    const cat = String((metadata as Record<string, unknown>).category ?? '').toLowerCase();
    if (cat === 'reception' || cat === 'transfer' || cat === 'shift' || cat === 'audit') {
      return cat;
    }
  }
  if (kind === 'WORK_SHIFT' || kind === 'TIME_OFF') return 'shift';
  if (kind === 'HOLIDAY') return 'audit';
  return 'audit';
}

function defaultLinkForCategory(cat: CalendarCategory): { route: string; label: string } {
  switch (cat) {
    case 'reception':
      return { route: '/reception', label: 'Open Receptions' };
    case 'transfer':
      return { route: '/transfers', label: 'Open Transfers' };
    case 'shift':
      return { route: '/shifts', label: 'Open Shift Schedule' };
    case 'audit':
      return { route: '/inventory', label: 'Open Inventory' };
  }
}

export function mapCalendarCategoryToApi(
  category: CalendarCategory,
): CalendarCreateCalendarEventInput['category'] {
  switch (category) {
    case 'reception':
      return 'RECEPTION';
    case 'transfer':
      return 'TRANSFER';
    case 'shift':
      return 'SHIFT';
    case 'audit':
      return 'AUDIT';
  }
}

export async function fetchCalendarWorkspaceData(
  session: AuthSession | null,
  params: { from: string; to: string; locationId?: string },
  organizationId?: string,
): Promise<CalendarWorkspaceData> {
  const { sdk } = requireClientForOrganization(session, organizationId);
  const [feedRes, locationsRes, staffRes] = await Promise.all([
    sdk.calendar.getCalendarEvents({
      from: params.from,
      to: params.to,
      locationId: params.locationId && params.locationId !== 'ALL' ? params.locationId : undefined,
      includeCustomEvents: 'true',
      includeHolidays: 'true',
      includeShifts: 'true',
      includeTimeOff: 'true',
    }),
    sdk.locations.listLocations({ limit: 100 }),
    sdk.staff.listStaff({ limit: 100 }),
  ]);

  const branches = (locationsRes.items ?? []).map((loc) => mapLocationToBranch(loc));
  const locationNamesById = new Map(branches.map((b) => [b.id, b.name]));
  const staff = (staffRes.items ?? []).map((member) =>
    mapStaffProfileToMember(member, locationNamesById),
  );

  const events: ErpCalendarEventView[] = (feedRes.events ?? []).map((evt) => {
    const meta =
      evt.metadata && typeof evt.metadata === 'object' && !Array.isArray(evt.metadata)
        ? (evt.metadata as Record<string, unknown>)
        : {};
    const category = mapFeedKindToCategory(evt.kind, evt.metadata);
    const linkDefaults = defaultLinkForCategory(category);
    const date = toYmd(evt.start);
    const timeRange = evt.allDay
      ? 'All Day'
      : typeof meta.timeRange === 'string' && meta.timeRange
        ? meta.timeRange
        : `${formatHm(evt.start)} – ${formatHm(evt.end)}`;

    return {
      id: evt.id,
      kind: evt.kind,
      canEdit: evt.kind === 'CUSTOM_EVENT',
      allDay: evt.allDay,
      startAt: evt.start,
      endAt: evt.end,
      title: evt.title,
      category,
      date,
      timeRange,
      branchId: evt.locationId ?? 'ALL',
      ownerName:
        (typeof meta.ownerName === 'string' && meta.ownerName) ||
        evt.staffName ||
        'Operations Team',
      staffName: evt.staffName,
      linkedRoute:
        typeof meta.linkedRoute === 'string' && meta.linkedRoute
          ? meta.linkedRoute
          : linkDefaults.route,
      linkedLabel:
        typeof meta.linkedLabel === 'string' && meta.linkedLabel
          ? meta.linkedLabel
          : linkDefaults.label,
      notes: typeof meta.notes === 'string' ? meta.notes : '',
    };
  });

  return { events, branches, staff };
}

export async function createCalendarCustomEvent(
  session: AuthSession | null,
  input: CalendarCreateCalendarEventInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.calendar.createCalendarEvent(input);
}

export async function updateCalendarCustomEvent(
  session: AuthSession | null,
  eventId: string,
  input: CalendarUpdateCalendarEventInput,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.calendar.updateCalendarEvent(eventId, input);
}

export async function deleteCalendarCustomEvent(
  session: AuthSession | null,
  eventId: string,
  organizationId?: string,
) {
  const { sdk } = requireClientForOrganization(session, organizationId);
  return sdk.calendar.deleteCalendarEvent(eventId);
}
