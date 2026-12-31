import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@scace/ui/context-menu';
import { DatePicker, formatIsoDate, parseIsoDate } from '@scace/ui/date-picker';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@scace/ui/popover';
import { Progress } from '@scace/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@scace/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@scace/ui/table';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '@scace/ui/tabs';
import { Textarea } from '@scace/ui/textarea';
import { createFileRoute } from '@tanstack/react-router';
import { addDays, differenceInCalendarDays, format } from 'date-fns';
import {
  AlertCircle,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  FileText,
  GanttChartSquare,
  GripVertical,
  Kanban,
  LayoutGrid,
  List,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { useAuth } from '@/lib/auth-context';
import { filterErpTasks, resolveTaskDateSpan } from '@/lib/erp-logic';
import { useWorkspace } from '@/lib/store';
import { cn } from '@/lib/utils';
import {
  addWorkItemTaskComment,
  assignWorkItemTask,
  createWorkItemTask,
  type ErpTaskView,
  fetchTasksWorkspaceData,
  fetchWorkItemComments,
  getApiErrorMessage,
  mapUiPriorityToApiWorkItem,
  mapUiStatusToApiWorkItem,
  saveTaskSubtasksChecklist,
  updateWorkItemTask,
  updateWorkItemTaskStatus,
} from '@/lib/workforce-ops-api';
import { WorkforceSubNav } from '@/routes/staff/index';
import type { Branch, StaffMember, TaskPriority, TaskStatus } from '@/types/erp';

export const Route = createFileRoute('/tasks')({
  component: StaffTasksPage,
});

const DEFAULT_PROJECTS = [
  'Warehouse Ops',
  'Q4 Logistics',
  'Inventory Audit',
  'Vendor Onboarding',
] as const;

const SECTION_TAG_PRESETS = ['PROCUREMENT', 'LOGISTICS', 'AUDIT', 'REVIEW', 'OPS'] as const;
const STATUS_COLUMNS: TaskStatus[] = ['Overdue', 'To Do', 'In Progress', 'Completed'];
const PRIORITY_COLUMNS: TaskPriority[] = ['Urgent', 'High', 'Medium', 'Low'];

type TaskViewMode = 'list' | 'kanban' | 'timeline' | 'overview';
type KanbanGroupBy = 'status' | 'priority' | 'project';

interface BoardCustomization {
  groupBy: KanbanGroupBy;
  showProgress: boolean;
  showSubtasks: boolean;
  showAssignees: boolean;
  showDueDate: boolean;
  showBranchTag: boolean;
  wipLimits: Record<string, number>;
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const parsed = parseIsoDate(iso) ?? new Date();
  return formatIsoDate(addDays(parsed, deltaDays));
}

function formatShortTimelineDate(iso: string): string {
  const parsed = parseIsoDate(iso);
  return parsed ? format(parsed, 'MMM d') : iso;
}

const TIMELINE_BAR_TONES: Record<TaskStatus, string> = {
  Completed: 'bg-status-success-bg border-status-success/45 text-status-success-fg',
  'In Progress': 'bg-status-warning-bg border-status-warning/45 text-status-warning-fg',
  Overdue: 'bg-status-error-bg border-status-error/50 text-status-error-fg',
  'To Do': 'bg-status-info-bg border-status-info/45 text-status-info-fg',
};

const TIMELINE_FILL_TONES: Record<TaskStatus, string> = {
  Completed: 'bg-status-success/20',
  'In Progress': 'bg-status-warning/20',
  Overdue: 'bg-status-error/20',
  'To Do': 'bg-status-info/20',
};

export function StaffTasksPage() {
  const { state } = useWorkspace();
  const { session, organization } = useAuth();

  const todayIso = React.useMemo(() => formatIsoDate(new Date()), []);
  const defaultDueIso = React.useMemo(() => shiftIsoDate(todayIso, 3), [todayIso]);

  const [tasks, setTasks] = React.useState<ErpTaskView[]>([]);
  const [staff, setStaff] = React.useState<StaffMember[]>([]);
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [viewMode, setViewMode] = React.useState<TaskViewMode>('list');
  const [statusFilter, setStatusFilter] = React.useState<TaskStatus | 'All'>('All');
  const [priorityFilter, setPriorityFilter] = React.useState<TaskPriority | 'All'>('All');
  const [assigneeFilter, setAssigneeFilter] = React.useState<string>('All');
  const [query, setQuery] = React.useState('');

  // Inspector & Edit mode state
  const [activeTaskId, setActiveTaskId] = React.useState<string | null>(null);
  const [activeComments, setActiveComments] = React.useState<
    Array<{ id: string; author: string; text: string; timestamp: string }>
  >([]);
  const [commentsLoading, setCommentsLoading] = React.useState(false);
  const [isEditingTask, setIsEditingTask] = React.useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [commentDraft, setCommentDraft] = React.useState('');

  // Editable task draft fields
  const [editTitle, setEditTitle] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [editProject, setEditProject] = React.useState('Warehouse Ops');
  const [editCustomProject, setEditCustomProject] = React.useState('');
  const [editSectionLabel, setEditSectionLabel] = React.useState('LOGISTICS');
  const [editStartDate, setEditStartDate] = React.useState(todayIso);
  const [editDueDate, setEditDueDate] = React.useState(defaultDueIso);
  const [editBranchId, setEditBranchId] = React.useState('');
  const [editLinkedEntity, setEditLinkedEntity] = React.useState('');
  const [editEstimatedHours, setEditEstimatedHours] = React.useState('4');
  const [editAssignees, setEditAssignees] = React.useState<string[]>([]);

  // Subtask creation draft
  const [newSubtaskTitle, setNewSubtaskTitle] = React.useState('');

  // Create Task Sheet state
  const [assignSheetOpen, setAssignSheetOpen] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState('');
  const [newDescription, setNewDescription] = React.useState('');
  const [newProject, setNewProject] = React.useState('Warehouse Ops');
  const [newCustomProject, setNewCustomProject] = React.useState('');
  const [newSectionLabel, setNewSectionLabel] = React.useState('LOGISTICS');
  const [newPriority, setNewPriority] = React.useState<TaskPriority>('High');
  const [newStatus, setNewStatus] = React.useState<TaskStatus>('To Do');
  const [newAssignees, setNewAssignees] = React.useState<string[]>([]);
  const [newStartDate, setNewStartDate] = React.useState(todayIso);
  const [newDueDate, setNewDueDate] = React.useState(defaultDueIso);
  const [newBranchId, setNewBranchId] = React.useState('');
  const [newLinkedEntity, setNewLinkedEntity] = React.useState('');
  const [newEstimatedHours, setNewEstimatedHours] = React.useState('4');

  // Kanban Drag-and-Drop & Customization
  const [draggingTaskId, setDraggingTaskId] = React.useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = React.useState<string | null>(null);
  const [boardConfig, setBoardConfig] = React.useState<BoardCustomization>({
    groupBy: 'status',
    showProgress: true,
    showSubtasks: true,
    showAssignees: true,
    showDueDate: true,
    showBranchTag: true,
    wipLimits: {
      Overdue: 0,
      'To Do': 0,
      'In Progress': 4,
      Completed: 0,
    },
  });

  // Timeline state
  const [timelineStartIso, setTimelineStartIso] = React.useState(() => shiftIsoDate(todayIso, -7));
  const [timelineEndIso, setTimelineEndIso] = React.useState(() => shiftIsoDate(todayIso, 10));
  const [timelineGroupByProject, setTimelineGroupByProject] = React.useState(true);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTasksWorkspaceData(session, organization?.id, state.activeBranchId);
      setTasks(data.tasks);
      setStaff(data.staff);
      setBranches(data.branches);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load workforce tasks.'));
    } finally {
      setLoading(false);
    }
  }, [session, organization?.id, state.activeBranchId]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  React.useEffect(() => {
    if (!activeTaskId) {
      setActiveComments([]);
      return;
    }
    let active = true;
    setCommentsLoading(true);
    void fetchWorkItemComments(session, activeTaskId, organization?.id)
      .then((list) => {
        if (active) setActiveComments(list);
      })
      .catch(() => {
        if (active) setActiveComments([]);
      })
      .finally(() => {
        if (active) setCommentsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTaskId, session, organization?.id]);

  const branchCodeById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) map.set(b.id, b.code ?? b.name);
    return map;
  }, [branches]);

  const scopedTasks = React.useMemo(
    () =>
      filterErpTasks(tasks, {
        branchId: state.activeBranchId,
        query,
        status: statusFilter,
        priority: priorityFilter,
        assigneeId: assigneeFilter,
      }),
    [tasks, state.activeBranchId, query, statusFilter, priorityFilter, assigneeFilter],
  );

  const branchAllTasks = React.useMemo(
    () =>
      state.activeBranchId === 'ALL'
        ? tasks
        : tasks.filter((t) => t.branchId === state.activeBranchId),
    [tasks, state.activeBranchId],
  );

  const allProjects = React.useMemo(() => {
    const set = new Set<string>(DEFAULT_PROJECTS);
    for (const t of tasks) {
      if (t.project.trim()) set.add(t.project.trim());
    }
    return Array.from(set);
  }, [tasks]);

  const lowCount = branchAllTasks.filter((t) => t.priority === 'Low').length;
  const medCount = branchAllTasks.filter((t) => t.priority === 'Medium').length;
  const highCount = branchAllTasks.filter(
    (t) => t.priority === 'High' || t.priority === 'Urgent',
  ).length;
  const doneCount = branchAllTasks.filter((t) => t.status === 'Completed').length;
  const overdueCount = branchAllTasks.filter((t) => t.status === 'Overdue').length;

  const activeTask = tasks.find((t) => t.id === activeTaskId) ?? null;

  const openTaskInspector = React.useCallback(
    (task: ErpTaskView, startInEditMode = false) => {
      const span = resolveTaskDateSpan(task);
      setActiveTaskId(task.id);
      setConfirmDeleteId(null);
      setIsEditingTask(startInEditMode);
      setEditTitle(task.title);
      setEditDescription(task.description);
      setEditProject(
        DEFAULT_PROJECTS.includes(task.project as (typeof DEFAULT_PROJECTS)[number])
          ? task.project
          : '__custom__',
      );
      setEditCustomProject(
        DEFAULT_PROJECTS.includes(task.project as (typeof DEFAULT_PROJECTS)[number])
          ? ''
          : task.project,
      );
      setEditSectionLabel(task.sectionLabel);
      setEditStartDate(span.startIso);
      setEditDueDate(task.dueDate);
      setEditBranchId(task.branchId !== 'ALL' ? task.branchId : (branches[0]?.id ?? ''));
      setEditLinkedEntity(task.linkedEntity ?? '');
      setEditEstimatedHours(String(task.estimatedHours ?? 4));
      setEditAssignees(task.assigneeIds);
    },
    [branches],
  );

  const openCreateSheet = React.useCallback(
    (presets?: { status?: TaskStatus; priority?: TaskPriority; project?: string }) => {
      setNewTitle('');
      setNewDescription('');
      setNewStatus(presets?.status ?? 'To Do');
      setNewPriority(presets?.priority ?? 'High');
      const targetProj = presets?.project ?? 'Warehouse Ops';
      if (DEFAULT_PROJECTS.includes(targetProj as (typeof DEFAULT_PROJECTS)[number])) {
        setNewProject(targetProj);
        setNewCustomProject('');
      } else {
        setNewProject('__custom__');
        setNewCustomProject(targetProj);
      }
      setNewSectionLabel(targetProj === 'Inventory Audit' ? 'AUDIT' : 'LOGISTICS');
      setNewStartDate(todayIso);
      setNewDueDate(defaultDueIso);
      setNewBranchId(
        state.activeBranchId !== 'ALL' ? state.activeBranchId : (branches[0]?.id ?? ''),
      );
      setNewLinkedEntity('');
      setNewEstimatedHours('4');
      setNewAssignees(staff[0]?.id ? [staff[0].id] : []);
      setAssignSheetOpen(true);
    },
    [state.activeBranchId, branches, staff, todayIso, defaultDueIso],
  );

  const handleAssignTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const resolvedProject =
      newProject === '__custom__' ? newCustomProject.trim() || 'Warehouse Ops' : newProject;
    const resolvedDue = newDueDate.localeCompare(newStartDate) < 0 ? newStartDate : newDueDate;
    const section = newSectionLabel.trim().toUpperCase() || 'LOGISTICS';

    setSubmitting(true);
    try {
      const created = await createWorkItemTask(
        session,
        {
          title: newTitle.trim(),
          description: newDescription.trim() || null,
          priority: mapUiPriorityToApiWorkItem(newPriority),
          locationId: newBranchId || null,
          assignedStaffId: newAssignees[0] ?? null,
          tags: [section],
          estimatedMinutes: Math.max(
            15,
            Math.round((Number.parseFloat(newEstimatedHours) || 4) * 60),
          ),
          scheduledStartAt: `${newStartDate}T08:00:00.000Z`,
          dueAt: `${resolvedDue}T17:00:00.000Z`,
          metadata: {
            project: resolvedProject,
            sectionLabel: section,
            linkedEntity: newLinkedEntity.trim() || undefined,
          },
        },
        organization?.id,
      );

      if (newStatus !== 'To Do') {
        await updateWorkItemTaskStatus(
          session,
          created.id,
          mapUiStatusToApiWorkItem(newStatus),
          organization?.id,
        );
      }

      setAssignSheetOpen(false);
      toast.success(`Created task ${created.itemNumber}`, {
        description: newTitle.trim(),
      });
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to create task.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveTaskEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask || !editTitle.trim()) return;
    const resolvedProject =
      editProject === '__custom__' ? editCustomProject.trim() || 'Warehouse Ops' : editProject;
    const clampedDue = editDueDate.localeCompare(editStartDate) < 0 ? editStartDate : editDueDate;
    const section = editSectionLabel.trim().toUpperCase() || 'LOGISTICS';

    setSubmitting(true);
    try {
      await updateWorkItemTask(
        session,
        activeTask.id,
        {
          title: editTitle.trim(),
          description: editDescription.trim() || null,
          locationId: editBranchId && editBranchId !== 'ALL' ? editBranchId : null,
          tags: [section],
          estimatedMinutes: Math.max(
            15,
            Math.round((Number.parseFloat(editEstimatedHours) || 4) * 60),
          ),
          scheduledStartAt: `${editStartDate}T08:00:00.000Z`,
          dueAt: `${clampedDue}T17:00:00.000Z`,
          metadata: {
            project: resolvedProject,
            sectionLabel: section,
            linkedEntity: editLinkedEntity.trim() || undefined,
          },
        },
        organization?.id,
      );

      const nextStaff = editAssignees[0] ?? null;
      const prevStaff = activeTask.assigneeIds[0] ?? null;
      if (nextStaff !== prevStaff) {
        await assignWorkItemTask(session, activeTask.id, nextStaff, organization?.id);
      }

      setIsEditingTask(false);
      toast.success(`Saved changes to ${activeTask.itemNumber}`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to update task.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickPatchTask = async (
    task: ErpTaskView,
    patch: {
      status?: TaskStatus;
      priority?: TaskPriority;
      project?: string;
      startDate?: string;
      dueDate?: string;
    },
  ) => {
    setSubmitting(true);
    try {
      if (patch.status && patch.status !== task.status) {
        await updateWorkItemTaskStatus(
          session,
          task.id,
          mapUiStatusToApiWorkItem(patch.status),
          organization?.id,
        );
      }
      if (patch.priority || patch.project || patch.startDate || patch.dueDate) {
        await updateWorkItemTask(
          session,
          task.id,
          {
            priority: patch.priority ? mapUiPriorityToApiWorkItem(patch.priority) : undefined,
            scheduledStartAt: patch.startDate ? `${patch.startDate}T08:00:00.000Z` : undefined,
            dueAt: patch.dueDate ? `${patch.dueDate}T17:00:00.000Z` : undefined,
            metadata: patch.project
              ? {
                  project: patch.project,
                  sectionLabel: task.sectionLabel,
                  linkedEntity: task.linkedEntity,
                }
              : undefined,
          },
          organization?.id,
        );
      }
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to update task.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask || !newSubtaskTitle.trim()) return;
    const nextSubtasks = [
      ...activeTask.subtasks,
      {
        id: `CHK-${Date.now()}`,
        title: newSubtaskTitle.trim(),
        completed: false,
        assigneeName: staff.find((m) => m.id === activeTask.assigneeIds[0])?.name ?? 'Team',
        dueDate: activeTask.dueDate,
      },
    ];
    setSubmitting(true);
    try {
      await saveTaskSubtasksChecklist(session, activeTask.id, nextSubtasks, organization?.id);
      setNewSubtaskTitle('');
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to add checklist step.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleSubtask = async (task: ErpTaskView, subtaskId: string) => {
    const nextSubtasks = task.subtasks.map((s) =>
      s.id === subtaskId ? { ...s, completed: !s.completed } : s,
    );
    try {
      await saveTaskSubtasksChecklist(session, task.id, nextSubtasks, organization?.id);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to update checklist step.'));
    }
  };

  const handleDeleteSubtask = async (task: ErpTaskView, subtaskId: string) => {
    const nextSubtasks = task.subtasks.filter((s) => s.id !== subtaskId);
    try {
      await saveTaskSubtasksChecklist(session, task.id, nextSubtasks, organization?.id);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to remove checklist step.'));
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask || !commentDraft.trim()) return;
    setSubmitting(true);
    try {
      await addWorkItemTaskComment(session, activeTask.id, commentDraft.trim(), organization?.id);
      setCommentDraft('');
      const refreshed = await fetchWorkItemComments(session, activeTask.id, organization?.id);
      setActiveComments(refreshed);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to post comment.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleMoveTaskColumn = async (task: ErpTaskView, targetCol: string) => {
    if (boardConfig.groupBy === 'status') {
      const nextStatus = targetCol as TaskStatus;
      if (task.status === nextStatus) return;
      await handleQuickPatchTask(task, { status: nextStatus });
      toast.success(`Moved ${task.itemNumber} to ${nextStatus}`);
    } else if (boardConfig.groupBy === 'priority') {
      const nextPriority = targetCol as TaskPriority;
      if (task.priority === nextPriority) return;
      await handleQuickPatchTask(task, { priority: nextPriority });
      toast.success(`Updated ${task.itemNumber} priority to ${nextPriority}`);
    } else {
      if (task.project === targetCol) return;
      await handleQuickPatchTask(task, { project: targetCol });
      toast.success(`Moved ${task.itemNumber} to ${targetCol}`);
    }
  };

  const handleDuplicateTask = async (task: ErpTaskView) => {
    setSubmitting(true);
    try {
      const created = await createWorkItemTask(
        session,
        {
          title: `${task.title} (Copy)`,
          description: task.description || null,
          priority: task.apiPriority,
          locationId: task.branchId !== 'ALL' ? task.branchId : null,
          assignedStaffId: task.assigneeIds[0] ?? null,
          tags: [task.sectionLabel],
          estimatedMinutes: task.estimatedMinutes || 60,
          scheduledStartAt: `${task.startDate || todayIso}T08:00:00.000Z`,
          dueAt: `${task.dueDate || defaultDueIso}T17:00:00.000Z`,
          checklist: task.subtasks.map((s, idx) => ({
            id: `CHK-${Date.now()}-${idx}`,
            label: s.title,
            done: false,
          })),
          metadata: {
            project: task.project,
            sectionLabel: task.sectionLabel,
            linkedEntity: task.linkedEntity,
          },
        },
        organization?.id,
      );
      toast.success(`Duplicated as ${created.itemNumber}`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to duplicate task.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTask = async (task: ErpTaskView) => {
    setSubmitting(true);
    try {
      await updateWorkItemTaskStatus(session, task.id, 'CANCELLED', organization?.id);
      if (activeTaskId === task.id) setActiveTaskId(null);
      setConfirmDeleteId(null);
      toast.success(`Removed ${task.itemNumber}`);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Unable to delete task.'));
    } finally {
      setSubmitting(false);
    }
  };

  const renderAssignees = (ids: string[]) => (
    <div className="flex items-center -space-x-1.5">
      {ids.slice(0, 2).map((id) => {
        const person = staff.find((s) => s.id === id);
        if (!person) return null;
        return (
          <div
            key={id}
            title={person.name}
            className="size-6 rounded-full border border-surface-base text-white text-[10px] font-semibold flex items-center justify-center shrink-0"
            style={{ backgroundColor: person.avatarColor }}
          >
            {person.initials}
          </div>
        );
      })}
      {ids.length > 0 ? (
        <span className="pl-2.5 text-xs text-foreground truncate">
          {staff.find((s) => s.id === ids[0])?.name ?? 'Assigned'}
          {ids.length > 1 ? ` +${ids.length - 1}` : ''}
        </span>
      ) : (
        <span className="text-xs text-muted-foreground">Unassigned</span>
      )}
    </div>
  );

  const kanbanColumns = React.useMemo(() => {
    if (boardConfig.groupBy === 'status') {
      return STATUS_COLUMNS.map((status) => ({
        key: status,
        title: status,
        tasks: scopedTasks.filter((t) => t.status === status),
        wipLimit: boardConfig.wipLimits[status] ?? 0,
      }));
    }
    if (boardConfig.groupBy === 'priority') {
      return PRIORITY_COLUMNS.map((priority) => ({
        key: priority,
        title: priority,
        tasks: scopedTasks.filter((t) => t.priority === priority),
        wipLimit: 0,
      }));
    }
    return allProjects.map((project) => ({
      key: project,
      title: project,
      tasks: scopedTasks.filter((t) => t.project === project),
      wipLimit: 0,
    }));
  }, [boardConfig.groupBy, boardConfig.wipLimits, scopedTasks, allProjects]);

  const timelineDays = React.useMemo(() => {
    const start = parseIsoDate(timelineStartIso) ?? new Date();
    const rawEnd = parseIsoDate(timelineEndIso) ?? addDays(start, 14);
    const end = rawEnd < start ? addDays(start, 6) : rawEnd;
    const totalDays = Math.min(45, Math.max(5, differenceInCalendarDays(end, start) + 1));
    return Array.from({ length: totalDays }, (_, i) => {
      const date = addDays(start, i);
      const iso = formatIsoDate(date);
      const dow = date.getDay();
      return {
        iso,
        dayNum: format(date, 'd'),
        weekday: format(date, 'EEE'),
        monthLabel: format(date, 'MMM'),
        isWeekend: dow === 0 || dow === 6,
        isToday: iso === todayIso,
      };
    });
  }, [timelineStartIso, timelineEndIso, todayIso]);

  const timelineGroups = React.useMemo(() => {
    const sorted = [...scopedTasks].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (!timelineGroupByProject) {
      return [{ label: 'All Scheduled Tasks', tasks: sorted }];
    }
    return allProjects
      .map((proj) => ({
        label: proj,
        tasks: sorted.filter((t) => t.project === proj),
      }))
      .filter((g) => g.tasks.length > 0);
  }, [scopedTasks, timelineGroupByProject, allProjects]);

  return (
    <div className="flex flex-col gap-5">
      <WorkforceSubNav active="tasks" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Task Management</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track dock inspections, cycle counts, discrepancy claims, and branch SLAs
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
            <span>Refresh</span>
          </Button>
          {viewMode === 'kanban' && (
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-[4px] h-8 gap-1.5 text-xs"
                  />
                }
              >
                <SlidersHorizontal className="size-3.5" />
                <span>Customize Board</span>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 p-3 space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold">Board Grouping</p>
                  <Select
                    value={boardConfig.groupBy}
                    onValueChange={(v) =>
                      v && setBoardConfig((prev) => ({ ...prev, groupBy: v as KanbanGroupBy }))
                    }
                  >
                    <SelectTrigger className="h-8 w-full rounded-[4px] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="status">Group by Status</SelectItem>
                      <SelectItem value="priority">Group by Priority</SelectItem>
                      <SelectItem value="project">Group by Workstream</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 border-t border-border pt-2.5">
                  <p className="text-xs font-semibold">Visible Card Fields</p>
                  {(
                    [
                      ['showProgress', 'Progress bar'],
                      ['showSubtasks', 'Subtask checklist count'],
                      ['showAssignees', 'Assignee avatars'],
                      ['showDueDate', 'Due date'],
                      ['showBranchTag', 'Branch & tag label'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      htmlFor={`board-cfg-${key}`}
                      className="flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span className="text-muted-foreground">{label}</span>
                      <Checkbox
                        id={`board-cfg-${key}`}
                        checked={boardConfig[key]}
                        onCheckedChange={(checked) =>
                          setBoardConfig((prev) => ({ ...prev, [key]: Boolean(checked) }))
                        }
                      />
                    </label>
                  ))}
                </div>

                {boardConfig.groupBy === 'status' && (
                  <div className="space-y-2 border-t border-border pt-2.5">
                    <p className="text-xs font-semibold">Column WIP Limits (0 = off)</p>
                    <div className="grid grid-cols-2 gap-2">
                      {STATUS_COLUMNS.map((col) => (
                        <div key={col} className="space-y-1">
                          <Label
                            htmlFor={`wip-${col}`}
                            className="text-[11px] text-muted-foreground"
                          >
                            {col}
                          </Label>
                          <Input
                            id={`wip-${col}`}
                            type="number"
                            min={0}
                            max={50}
                            value={boardConfig.wipLimits[col] ?? 0}
                            onChange={(e) => {
                              const val = Math.max(0, Number.parseInt(e.target.value, 10) || 0);
                              setBoardConfig((prev) => ({
                                ...prev,
                                wipLimits: { ...prev.wipLimits, [col]: val },
                              }));
                            }}
                            className="h-7 rounded-[4px] font-mono text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          )}
          <Button
            size="sm"
            className="rounded-[4px] h-8 gap-1.5 text-xs"
            onClick={() => openCreateSheet()}
          >
            <Plus className="size-3.5" />
            <span>Create Task</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-[6px] border border-status-error/40 bg-status-error-bg px-4 py-3 text-xs text-status-error-fg flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </span>
          <Button size="xs" variant="outline" onClick={() => void loadData()}>
            Retry
          </Button>
        </div>
      )}

      {/* Priority & Volume Strip */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-card border border-border rounded-[6px] p-3.5 grid grid-cols-3 divide-x divide-border">
          <div className="px-3 first:pl-1">
            <span className="text-[11px] font-medium text-status-success-fg">Low Priority</span>
            <p className="font-headline text-xl font-bold tabular-nums mt-0.5">{lowCount}</p>
          </div>
          <div className="px-3">
            <span className="text-[11px] font-medium text-status-warning-fg">Medium Priority</span>
            <p className="font-headline text-xl font-bold tabular-nums mt-0.5">{medCount}</p>
          </div>
          <div className="px-3">
            <span className="text-[11px] font-medium text-status-error-fg">High / Urgent</span>
            <p className="font-headline text-xl font-bold tabular-nums mt-0.5">{highCount}</p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-[6px] p-3.5 grid grid-cols-3 divide-x divide-border">
          <div className="px-3 first:pl-1">
            <span className="text-[11px] font-medium text-muted-foreground">Total Tasks</span>
            <p className="font-headline text-xl font-bold tabular-nums mt-0.5">
              {branchAllTasks.length}
            </p>
          </div>
          <div className="px-3">
            <span className="text-[11px] font-medium text-status-success-fg">Completed</span>
            <p className="font-headline text-xl font-bold tabular-nums mt-0.5">{doneCount}</p>
          </div>
          <div className="px-3">
            <span className="text-[11px] font-medium text-status-error-fg">Overdue</span>
            <p className="font-headline text-xl font-bold tabular-nums mt-0.5">{overdueCount}</p>
          </div>
        </div>
      </section>

      {/* Toolbar */}
      <section className="bg-card border border-border rounded-[6px] p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search task ID, title, tag..."
              className="pl-8 h-8 text-xs rounded-[4px]"
            />
          </div>

          <div className="inline-flex rounded-[4px] border border-border bg-surface-subtle p-0.5">
            {(
              [
                { id: 'list', label: 'List', icon: List, aria: 'List view' },
                { id: 'kanban', label: 'Board', icon: Kanban, aria: 'Kanban view' },
                {
                  id: 'timeline',
                  label: 'Timeline',
                  icon: GanttChartSquare,
                  aria: 'Timeline view',
                },
                { id: 'overview', label: 'Overview', icon: LayoutGrid, aria: 'Grouped overview' },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setViewMode(item.id)}
                  aria-label={item.aria}
                  className={cn(
                    'px-2.5 py-1 rounded-[3px] text-xs font-medium border flex items-center gap-1 transition-colors whitespace-nowrap shrink-0',
                    viewMode === item.id
                      ? 'bg-card text-foreground border-border font-semibold'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as TaskStatus | 'All')}
          >
            <TabsList aria-label="Task status filter">
              {(['All', 'To Do', 'In Progress', 'Overdue', 'Completed'] as const).map((status) => {
                const count =
                  status === 'All'
                    ? branchAllTasks.length
                    : branchAllTasks.filter((t) => t.status === status).length;
                return (
                  <TabsTrigger key={status} value={status}>
                    <span>{status}</span>
                    <TabBadge>{count}</TabBadge>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>

          <Select
            value={priorityFilter}
            onValueChange={(v) => v && setPriorityFilter(v as TaskPriority | 'All')}
          >
            <SelectTrigger className="h-8 w-28 rounded-[4px] text-xs">
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Priority</SelectItem>
              <SelectItem value="Low">Low</SelectItem>
              <SelectItem value="Medium">Medium</SelectItem>
              <SelectItem value="High">High</SelectItem>
              <SelectItem value="Urgent">Urgent</SelectItem>
            </SelectContent>
          </Select>

          <Select value={assigneeFilter} onValueChange={(v) => v && setAssigneeFilter(v)}>
            <SelectTrigger className="h-8 w-36 rounded-[4px] text-xs">
              <SelectValue placeholder="Assignee">
                {assigneeFilter === 'All'
                  ? 'All Assignees'
                  : staff.find((m) => m.id === assigneeFilter)?.name}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Assignees</SelectItem>
              {staff.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </section>

      {loading && tasks.length === 0 ? (
        <section className="bg-card border border-border rounded-[6px] py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          <span>Loading operational tasks...</span>
        </section>
      ) : viewMode === 'list' ? (
        <section className="bg-card border border-border rounded-[6px] overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-surface-subtle">
                <TableHead className="text-[11px] uppercase">Task</TableHead>
                <TableHead className="text-[11px] uppercase">Workstream</TableHead>
                <TableHead className="text-[11px] uppercase">Assigned To</TableHead>
                <TableHead className="text-[11px] uppercase">Priority</TableHead>
                <TableHead className="text-[11px] uppercase">Status</TableHead>
                <TableHead className="text-[11px] uppercase">Schedule</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Progress</TableHead>
                <TableHead className="text-[11px] uppercase text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {scopedTasks.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-10 text-center text-xs text-muted-foreground"
                  >
                    No tasks match your current filters.
                  </TableCell>
                </TableRow>
              ) : (
                scopedTasks.map((task) => (
                  <TableRow
                    key={task.id}
                    onClick={() => openTaskInspector(task)}
                    className="cursor-pointer"
                  >
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {task.itemNumber}
                        </span>
                        <span className="text-xs font-semibold text-foreground">{task.title}</span>
                        {task.subtasks.length > 0 && (
                          <span className="text-[11px] font-mono text-muted-foreground">
                            ({task.subtasks.filter((s) => s.completed).length}/
                            {task.subtasks.length})
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <span>{task.project}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono text-[10px]">{task.sectionLabel}</span>
                    </TableCell>
                    <TableCell>{renderAssignees(task.assigneeIds)}</TableCell>
                    <TableCell>
                      <StatusBadge label={task.priority} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge label={task.status} />
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                      {resolveTaskDateSpan(task).startIso} → {task.dueDate}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {task.progress}%
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="rounded-[4px] h-7 px-2 gap-1 text-[11px]"
                        onClick={() => openTaskInspector(task, true)}
                      >
                        <Pencil className="size-3" />
                        <span>Edit</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </section>
      ) : viewMode === 'kanban' ? (
        <section
          className={cn(
            'grid grid-cols-1 md:grid-cols-2 gap-4',
            kanbanColumns.length >= 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3',
          )}
        >
          {kanbanColumns.map((col) => {
            const isDropTarget = dragOverCol === col.key;
            const overWip = col.wipLimit > 0 && col.tasks.length > col.wipLimit;
            return (
              <section
                key={col.key}
                aria-label={`${col.title} column`}
                data-kanban-column={col.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverCol !== col.key) setDragOverCol(col.key);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDragOverCol((prev) => (prev === col.key ? null : prev));
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const taskId = e.dataTransfer.getData('text/plain') || draggingTaskId;
                  setDragOverCol(null);
                  setDraggingTaskId(null);
                  const droppedTask = tasks.find((t) => t.id === taskId);
                  if (droppedTask) {
                    void handleMoveTaskColumn(droppedTask, col.key);
                  }
                }}
                className={cn(
                  'bg-surface-subtle border rounded-[6px] p-3 flex flex-col gap-2.5 min-h-[360px] transition-colors',
                  isDropTarget
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                    : overWip
                      ? 'border-status-warning/60'
                      : 'border-border',
                )}
              >
                <div className="flex items-center justify-between px-1 pb-1 border-b border-border/60">
                  <div className="flex items-center gap-2 min-w-0">
                    {boardConfig.groupBy === 'project' ? (
                      <span className="text-xs font-semibold text-foreground truncate">
                        {col.title}
                      </span>
                    ) : (
                      <StatusBadge label={col.title} />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={cn(
                        'font-mono text-xs tabular-nums',
                        overWip ? 'text-status-warning-fg font-semibold' : 'text-muted-foreground',
                      )}
                    >
                      {col.wipLimit > 0 ? `${col.tasks.length}/${col.wipLimit}` : col.tasks.length}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      aria-label={`Add task to ${col.title}`}
                      className="size-6 p-0 rounded-[4px]"
                      onClick={() =>
                        openCreateSheet(
                          boardConfig.groupBy === 'status'
                            ? { status: col.key as TaskStatus }
                            : boardConfig.groupBy === 'priority'
                              ? { priority: col.key as TaskPriority }
                              : { project: col.key },
                        )
                      }
                    >
                      <Plus className="size-3.5" />
                    </Button>
                  </div>
                </div>

                {col.tasks.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-8 text-center border border-dashed border-border/70 rounded-[4px] px-3">
                    <p className="text-[11px] text-muted-foreground">
                      Drag a task here or add one directly.
                    </p>
                  </div>
                ) : (
                  col.tasks.map((task) => {
                    const completedSubtasks = task.subtasks.filter((s) => s.completed).length;
                    const bCode = branchCodeById.get(task.branchId) ?? task.branchId;
                    return (
                      <ContextMenu key={task.id}>
                        <ContextMenuTrigger
                          render={
                            <article
                              draggable
                              data-kanban-card={task.id}
                              onDragStart={(e) => {
                                e.dataTransfer.setData('text/plain', task.id);
                                e.dataTransfer.effectAllowed = 'move';
                                setDraggingTaskId(task.id);
                              }}
                              onDragEnd={() => {
                                setDraggingTaskId(null);
                                setDragOverCol(null);
                              }}
                              className={cn(
                                'group bg-card border border-border rounded-[6px] p-3 text-left flex flex-col gap-2 hover:border-border-strong transition-all cursor-grab active:cursor-grabbing',
                                draggingTaskId === task.id && 'opacity-50 scale-[0.99]',
                              )}
                            />
                          }
                        >
                          <button
                            type="button"
                            onClick={() => openTaskInspector(task)}
                            className="w-full text-left flex flex-col gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-[3px]"
                          >
                            <div className="flex items-center justify-between gap-2 w-full">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <GripVertical className="size-3 text-muted-foreground/60 shrink-0" />
                                <span className="font-mono text-[11px] text-muted-foreground">
                                  {task.itemNumber}
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                {boardConfig.groupBy !== 'priority' && (
                                  <StatusBadge label={task.priority} />
                                )}
                                {boardConfig.groupBy !== 'status' && (
                                  <StatusBadge label={task.status} />
                                )}
                              </div>
                            </div>

                            <p className="text-xs font-semibold text-foreground leading-snug">
                              {task.title}
                            </p>

                            {boardConfig.showProgress && (
                              <div className="flex items-center gap-2 w-full">
                                <Progress value={task.progress} className="h-1 flex-1" />
                                <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                                  {task.progress}%
                                </span>
                              </div>
                            )}

                            {(boardConfig.showSubtasks && task.subtasks.length > 0) ||
                            boardConfig.showAssignees ? (
                              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground w-full">
                                {boardConfig.showAssignees ? (
                                  renderAssignees(task.assigneeIds)
                                ) : (
                                  <span />
                                )}
                                {boardConfig.showSubtasks && task.subtasks.length > 0 && (
                                  <span className="font-mono text-[10px] tabular-nums">
                                    {completedSubtasks}/{task.subtasks.length} steps
                                  </span>
                                )}
                              </div>
                            ) : null}
                          </button>

                          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground pt-1 border-t border-border/60">
                            {boardConfig.showBranchTag ? (
                              <span className="font-mono text-[10px] truncate">
                                {bCode} · {task.sectionLabel}
                              </span>
                            ) : (
                              <span />
                            )}
                            <div className="flex items-center gap-1.5 shrink-0">
                              {boardConfig.showDueDate && (
                                <span className="font-mono text-[10px] tabular-nums">
                                  {task.dueDate}
                                </span>
                              )}
                              <Select
                                value={
                                  boardConfig.groupBy === 'status'
                                    ? task.status
                                    : boardConfig.groupBy === 'priority'
                                      ? task.priority
                                      : task.project
                                }
                                onValueChange={(v) => v && void handleMoveTaskColumn(task, v)}
                              >
                                <SelectTrigger
                                  aria-label={`Move ${task.itemNumber}`}
                                  className="h-5 px-1.5 text-[10px] rounded-[3px] border-border/70 bg-surface-subtle w-auto gap-1"
                                >
                                  <ArrowRight className="size-2.5" />
                                </SelectTrigger>
                                <SelectContent>
                                  {kanbanColumns.map((target) => (
                                    <SelectItem key={target.key} value={target.key}>
                                      Move to {target.title}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        </ContextMenuTrigger>

                        <ContextMenuContent>
                          <ContextMenuGroup>
                            <ContextMenuLabel>{task.itemNumber}</ContextMenuLabel>
                            <ContextMenuItem onClick={() => openTaskInspector(task, true)}>
                              <Pencil />
                              <span>Edit Task & Custom Fields</span>
                            </ContextMenuItem>
                            <ContextMenuItem onClick={() => void handleDuplicateTask(task)}>
                              <Copy />
                              <span>Duplicate Task</span>
                            </ContextMenuItem>
                          </ContextMenuGroup>
                          <ContextMenuSeparator />
                          <ContextMenuSub>
                            <ContextMenuSubTrigger>
                              <ArrowRight />
                              <span>Move Status</span>
                            </ContextMenuSubTrigger>
                            <ContextMenuSubContent>
                              <ContextMenuRadioGroup
                                value={task.status}
                                onValueChange={(v) =>
                                  void handleQuickPatchTask(task, { status: v as TaskStatus })
                                }
                              >
                                {STATUS_COLUMNS.map((s) => (
                                  <ContextMenuRadioItem key={s} value={s}>
                                    {s}
                                  </ContextMenuRadioItem>
                                ))}
                              </ContextMenuRadioGroup>
                            </ContextMenuSubContent>
                          </ContextMenuSub>
                          <ContextMenuItem
                            onClick={() =>
                              void handleQuickPatchTask(task, {
                                dueDate: shiftIsoDate(task.dueDate, 1),
                              })
                            }
                          >
                            <CalendarRange />
                            <span>Postpone Due Date (+1d)</span>
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                          <ContextMenuItem
                            variant="destructive"
                            onClick={() => void handleDeleteTask(task)}
                          >
                            <Trash2 />
                            <span>Delete Task</span>
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                    );
                  })
                )}

                <button
                  type="button"
                  onClick={() =>
                    openCreateSheet(
                      boardConfig.groupBy === 'status'
                        ? { status: col.key as TaskStatus }
                        : boardConfig.groupBy === 'priority'
                          ? { priority: col.key as TaskPriority }
                          : { project: col.key },
                    )
                  }
                  className="mt-auto w-full py-1.5 rounded-[4px] border border-dashed border-border/80 text-[11px] text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors flex items-center justify-center gap-1"
                >
                  <Plus className="size-3" />
                  <span>Add to {col.title}</span>
                </button>
              </section>
            );
          })}
        </section>
      ) : viewMode === 'timeline' ? (
        <section className="bg-card border border-border rounded-[6px] overflow-hidden flex flex-col">
          <div className="border-b border-border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 bg-surface-subtle/50">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="rounded-[4px] h-7 px-2"
                aria-label="Previous timeline period"
                onClick={() => {
                  setTimelineStartIso((s) => shiftIsoDate(s, -7));
                  setTimelineEndIso((e) => shiftIsoDate(e, -7));
                }}
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="rounded-[4px] h-7 text-[11px]"
                onClick={() => {
                  setTimelineStartIso(shiftIsoDate(todayIso, -7));
                  setTimelineEndIso(shiftIsoDate(todayIso, 10));
                }}
              >
                Reset Window
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="rounded-[4px] h-7 px-2"
                aria-label="Next timeline period"
                onClick={() => {
                  setTimelineStartIso((s) => shiftIsoDate(s, 7));
                  setTimelineEndIso((e) => shiftIsoDate(e, 7));
                }}
              >
                <ChevronRight className="size-3.5" />
              </Button>

              <div className="flex items-center gap-1.5 pl-1">
                <DatePicker
                  value={timelineStartIso}
                  onChange={setTimelineStartIso}
                  ariaLabel="Timeline start date"
                  className="h-7 w-32 text-[11px]"
                />
                <span className="text-xs text-muted-foreground">→</span>
                <DatePicker
                  value={timelineEndIso}
                  onChange={setTimelineEndIso}
                  ariaLabel="Timeline end date"
                  className="h-7 w-32 text-[11px]"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <label
                htmlFor="timeline-group-project"
                className="flex items-center gap-1.5 cursor-pointer text-muted-foreground"
              >
                <Checkbox
                  id="timeline-group-project"
                  checked={timelineGroupByProject}
                  onCheckedChange={(v) => setTimelineGroupByProject(Boolean(v))}
                />
                <span>Group by workstream</span>
              </label>
              <div className="hidden sm:flex items-center gap-2 text-[11px] text-muted-foreground border-l border-border pl-3">
                <span>Today: {formatShortTimelineDate(todayIso)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{scopedTasks.length} tasks</span>
              </div>
            </div>
          </div>

          {scopedTasks.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              No tasks match the current filters for this timeline window.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[960px]">
                <div className="flex border-b border-border bg-surface-subtle">
                  <div className="w-72 shrink-0 px-3 py-2 text-[11px] font-semibold uppercase text-muted-foreground border-r border-border">
                    Task & Owner
                  </div>
                  <div
                    className="flex-1 grid"
                    style={{
                      gridTemplateColumns: `repeat(${timelineDays.length}, minmax(40px, 1fr))`,
                    }}
                  >
                    {timelineDays.map((day) => (
                      <div
                        key={day.iso}
                        className={cn(
                          'px-1 py-1.5 text-center border-r border-border/60 last:border-r-0',
                          day.isToday
                            ? 'bg-primary/10 text-primary font-semibold'
                            : day.isWeekend
                              ? 'bg-surface-elevated/40 text-muted-foreground'
                              : 'text-muted-foreground',
                        )}
                      >
                        <div className="text-[9px] uppercase tracking-wider">{day.weekday}</div>
                        <div className="font-mono text-[11px] tabular-nums">{day.dayNum}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {timelineGroups.map((group) => (
                  <div key={group.label}>
                    {timelineGroupByProject && (
                      <div className="px-3 py-1.5 bg-surface-subtle/70 border-b border-border flex items-center justify-between text-[11px] font-semibold text-foreground">
                        <span>{group.label}</span>
                        <span className="font-mono text-muted-foreground tabular-nums">
                          {group.tasks.length}
                        </span>
                      </div>
                    )}
                    {group.tasks.map((task) => {
                      const span = resolveTaskDateSpan(task);
                      const windowStart = timelineDays[0]?.iso ?? timelineStartIso;
                      const windowEnd =
                        timelineDays[timelineDays.length - 1]?.iso ?? timelineEndIso;
                      const spanStartsBefore = span.startIso < windowStart;
                      const spanEndsAfter = span.endIso > windowEnd;
                      const isVisibleInWindow =
                        span.endIso >= windowStart && span.startIso <= windowEnd;

                      const startOffset = Math.max(
                        0,
                        differenceInCalendarDays(
                          parseIsoDate(span.startIso) ?? new Date(),
                          parseIsoDate(windowStart) ?? new Date(),
                        ),
                      );
                      const endOffset = Math.min(
                        timelineDays.length - 1,
                        differenceInCalendarDays(
                          parseIsoDate(span.endIso) ?? new Date(),
                          parseIsoDate(windowStart) ?? new Date(),
                        ),
                      );
                      const spanCols = Math.max(1, endOffset - startOffset + 1);
                      const leftPct = (startOffset / timelineDays.length) * 100;
                      const widthPct = (spanCols / timelineDays.length) * 100;

                      return (
                        <div
                          key={task.id}
                          className="flex border-b border-border/70 hover:bg-surface-hover/40 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => openTaskInspector(task)}
                            className="w-72 shrink-0 px-3 py-2.5 border-r border-border text-left flex items-center justify-between gap-2 hover:bg-surface-subtle/60"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  {task.itemNumber}
                                </span>
                                <span className="text-xs font-medium text-foreground truncate">
                                  {task.title}
                                </span>
                              </div>
                              <div className="text-[10px] text-muted-foreground font-mono tabular-nums mt-0.5">
                                {formatShortTimelineDate(span.startIso)} –{' '}
                                {formatShortTimelineDate(span.endIso)} · {task.progress}%
                              </div>
                            </div>
                            <div className="shrink-0">
                              <StatusBadge label={task.priority} showDot={false} />
                            </div>
                          </button>

                          <div className="flex-1 relative py-2">
                            <div
                              className="absolute inset-0 grid pointer-events-none"
                              style={{
                                gridTemplateColumns: `repeat(${timelineDays.length}, minmax(40px, 1fr))`,
                              }}
                            >
                              {timelineDays.map((day) => (
                                <div
                                  key={day.iso}
                                  className={cn(
                                    'border-r border-border/40 last:border-r-0 h-full',
                                    day.isToday && 'bg-primary/5 border-r-primary/40',
                                    day.isWeekend && !day.isToday && 'bg-surface-subtle/30',
                                  )}
                                />
                              ))}
                            </div>

                            {isVisibleInWindow ? (
                              <div className="relative h-8 flex items-center px-1">
                                <ContextMenu>
                                  <ContextMenuTrigger
                                    render={
                                      <div
                                        style={{
                                          left: `${leftPct}%`,
                                          width: `${widthPct}%`,
                                        }}
                                        className={cn(
                                          'group/bar absolute h-7 rounded-[4px] border overflow-hidden flex items-center justify-between px-2 gap-1.5 text-xs transition-transform hover:-translate-y-px',
                                          TIMELINE_BAR_TONES[task.status],
                                        )}
                                      />
                                    }
                                  >
                                    <div
                                      className={cn(
                                        'absolute inset-y-0 left-0 pointer-events-none',
                                        TIMELINE_FILL_TONES[task.status],
                                      )}
                                      style={{ width: `${task.progress}%` }}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => openTaskInspector(task)}
                                      className="relative z-10 flex-1 min-w-0 text-left text-[11px] font-semibold truncate cursor-pointer focus-visible:outline-none focus-visible:underline"
                                    >
                                      {spanStartsBefore ? '← ' : ''}
                                      {task.title}
                                      {spanEndsAfter ? ' →' : ''}
                                    </button>
                                    <div className="relative z-10 flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        aria-label={`Move ${task.itemNumber} earlier by 1 day`}
                                        onClick={() =>
                                          void handleQuickPatchTask(task, {
                                            startDate: shiftIsoDate(span.startIso, -1),
                                            dueDate: shiftIsoDate(span.endIso, -1),
                                          })
                                        }
                                        className="opacity-0 group-hover/bar:opacity-100 size-4 rounded-[3px] bg-background/70 hover:bg-background flex items-center justify-center transition-opacity"
                                      >
                                        <ChevronLeft className="size-3" />
                                      </button>
                                      <span className="font-mono text-[10px] tabular-nums">
                                        {task.estimatedHours
                                          ? `${task.estimatedHours}h`
                                          : `${task.progress}%`}
                                      </span>
                                      <button
                                        type="button"
                                        aria-label={`Move ${task.itemNumber} later by 1 day`}
                                        onClick={() =>
                                          void handleQuickPatchTask(task, {
                                            startDate: shiftIsoDate(span.startIso, 1),
                                            dueDate: shiftIsoDate(span.endIso, 1),
                                          })
                                        }
                                        className="opacity-0 group-hover/bar:opacity-100 size-4 rounded-[3px] bg-background/70 hover:bg-background flex items-center justify-center transition-opacity"
                                      >
                                        <ChevronRight className="size-3" />
                                      </button>
                                    </div>
                                  </ContextMenuTrigger>

                                  <ContextMenuContent>
                                    <ContextMenuGroup>
                                      <ContextMenuLabel>
                                        {task.itemNumber} Schedule
                                      </ContextMenuLabel>
                                      <ContextMenuItem
                                        onClick={() => openTaskInspector(task, true)}
                                      >
                                        <Pencil />
                                        <span>Edit Task Details</span>
                                      </ContextMenuItem>
                                      <ContextMenuItem
                                        onClick={() =>
                                          void handleQuickPatchTask(task, {
                                            startDate: shiftIsoDate(span.startIso, 1),
                                            dueDate: shiftIsoDate(span.endIso, 1),
                                          })
                                        }
                                      >
                                        <ChevronRight />
                                        <span>Shift Schedule +1 Day</span>
                                      </ContextMenuItem>
                                      <ContextMenuItem
                                        onClick={() =>
                                          void handleQuickPatchTask(task, {
                                            startDate: shiftIsoDate(span.startIso, -1),
                                            dueDate: shiftIsoDate(span.endIso, -1),
                                          })
                                        }
                                      >
                                        <ChevronLeft />
                                        <span>Shift Schedule -1 Day</span>
                                      </ContextMenuItem>
                                      <ContextMenuItem
                                        onClick={() =>
                                          void handleQuickPatchTask(task, { status: 'Completed' })
                                        }
                                      >
                                        <CheckCircle2 />
                                        <span>Mark Completed</span>
                                      </ContextMenuItem>
                                    </ContextMenuGroup>
                                  </ContextMenuContent>
                                </ContextMenu>
                              </div>
                            ) : (
                              <div className="h-8 flex items-center px-3 text-[10px] font-mono text-muted-foreground">
                                Outside window ({span.startIso} → {span.endIso})
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {allProjects.map((project) => {
            const groupTasks = scopedTasks.filter((t) => t.project === project);
            return (
              <div
                key={project}
                className="bg-card border border-border rounded-[6px] p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between border-b border-border pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-[2px] bg-primary" />
                    <h3 className="text-sm font-semibold">{project}</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {groupTasks.length} tasks
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="h-6 px-1.5 rounded-[4px]"
                      onClick={() => openCreateSheet({ project })}
                    >
                      <Plus className="size-3" />
                    </Button>
                  </div>
                </div>
                <div className="divide-y divide-border">
                  {groupTasks.length === 0 ? (
                    <p className="py-4 text-xs text-muted-foreground">No matching tasks.</p>
                  ) : (
                    groupTasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => openTaskInspector(task)}
                        className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-surface-hover px-1.5 rounded-[4px] transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {task.status === 'Completed' ? (
                            <CheckCircle2 className="size-3.5 text-status-success shrink-0" />
                          ) : (
                            <Circle className="size-3.5 text-muted-foreground shrink-0" />
                          )}
                          <span className="text-xs font-medium truncate">{task.title}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-1.5 py-0.5 rounded-[3px] bg-surface-subtle border border-border font-mono text-[10px] text-muted-foreground">
                            {task.sectionLabel}
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            {task.dueDate}
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Task Inspector & Editor Sheet */}
      <Sheet
        open={Boolean(activeTask)}
        onOpenChange={(open) => {
          if (!open) {
            setActiveTaskId(null);
            setIsEditingTask(false);
            setConfirmDeleteId(null);
          }
        }}
      >
        <SheetContent className="sm:max-w-lg overflow-y-auto">
          {activeTask ? (
            <div className="flex flex-col gap-5 p-1">
              <SheetHeader className="pb-0">
                <div className="flex items-center justify-between gap-2 pr-6">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {activeTask.itemNumber}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-[3px] bg-surface-elevated border border-border font-mono text-[10px] text-muted-foreground">
                      {activeTask.project}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {activeTask.sectionLabel}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant={isEditingTask ? 'secondary' : 'outline'}
                    size="xs"
                    className="rounded-[4px] h-7 gap-1 text-[11px]"
                    onClick={() => setIsEditingTask((v) => !v)}
                  >
                    {isEditingTask ? (
                      <>
                        <X className="size-3" />
                        <span>Cancel Edit</span>
                      </>
                    ) : (
                      <>
                        <Pencil className="size-3" />
                        <span>Edit Task</span>
                      </>
                    )}
                  </Button>
                </div>
                <SheetTitle className="font-headline text-xl">{activeTask.title}</SheetTitle>
              </SheetHeader>

              {isEditingTask ? (
                <form
                  onSubmit={(e) => void handleSaveTaskEdits(e)}
                  className="space-y-3.5 px-4 text-xs"
                >
                  <div className="space-y-1">
                    <Label htmlFor="edit-task-title" className="text-xs">
                      Title *
                    </Label>
                    <Input
                      id="edit-task-title"
                      required
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="h-8 rounded-[4px] text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="edit-task-project" className="text-xs">
                        Workstream
                      </Label>
                      <Select value={editProject} onValueChange={(v) => v && setEditProject(v)}>
                        <SelectTrigger
                          id="edit-task-project"
                          className="h-8 rounded-[4px] text-xs w-full"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {DEFAULT_PROJECTS.map((proj) => (
                            <SelectItem key={proj} value={proj}>
                              {proj}
                            </SelectItem>
                          ))}
                          <SelectItem value="__custom__">Custom Workstream...</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="edit-task-section" className="text-xs">
                        Section Tag
                      </Label>
                      <Input
                        id="edit-task-section"
                        value={editSectionLabel}
                        onChange={(e) => setEditSectionLabel(e.target.value)}
                        list="section-tag-presets"
                        placeholder="e.g. LOGISTICS"
                        className="h-8 rounded-[4px] font-mono text-xs uppercase"
                      />
                      <datalist id="section-tag-presets">
                        {SECTION_TAG_PRESETS.map((tag) => (
                          <option key={tag} value={tag} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {editProject === '__custom__' && (
                    <div className="space-y-1">
                      <Label htmlFor="edit-custom-project" className="text-xs">
                        Custom Workstream Name
                      </Label>
                      <Input
                        id="edit-custom-project"
                        required
                        value={editCustomProject}
                        onChange={(e) => setEditCustomProject(e.target.value)}
                        placeholder="e.g. Holiday Pop-Up Rollout"
                        className="h-8 rounded-[4px] text-xs"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Start Date</Label>
                      <DatePicker
                        value={editStartDate}
                        onChange={setEditStartDate}
                        ariaLabel="Edit task start date"
                        className="h-8"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Due Date</Label>
                      <DatePicker
                        value={editDueDate}
                        onChange={setEditDueDate}
                        ariaLabel="Edit task due date"
                        className="h-8"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="edit-task-branch" className="text-xs">
                        Branch
                      </Label>
                      <Select value={editBranchId} onValueChange={(v) => v && setEditBranchId(v)}>
                        <SelectTrigger
                          id="edit-task-branch"
                          className="h-8 rounded-[4px] text-xs w-full"
                        >
                          <SelectValue placeholder="Select branch">
                            {branches.find((b) => b.id === editBranchId)?.name}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {branches.map((b) => (
                            <SelectItem key={b.id} value={b.id}>
                              {b.code} — {b.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="edit-task-hours" className="text-xs">
                        Est. Hours
                      </Label>
                      <Input
                        id="edit-task-hours"
                        type="number"
                        min={0.5}
                        step="0.5"
                        value={editEstimatedHours}
                        onChange={(e) => setEditEstimatedHours(e.target.value)}
                        className="h-8 rounded-[4px] font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="edit-task-linked" className="text-xs">
                      Linked Record (PO, Transfer, Order)
                    </Label>
                    <Input
                      id="edit-task-linked"
                      value={editLinkedEntity}
                      onChange={(e) => setEditLinkedEntity(e.target.value)}
                      placeholder="e.g. PO-8841 or TRF-2046"
                      className="h-8 rounded-[4px] font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="edit-task-assignee" className="text-xs">
                      Assigned Staff
                    </Label>
                    <Select
                      value={editAssignees[0] ?? '__unassigned__'}
                      onValueChange={(v) =>
                        setEditAssignees(v === '__unassigned__' || !v ? [] : [v])
                      }
                    >
                      <SelectTrigger
                        id="edit-task-assignee"
                        className="h-8 rounded-[4px] text-xs w-full"
                      >
                        <SelectValue placeholder="Unassigned">
                          {!editAssignees[0]
                            ? 'Unassigned'
                            : staff.find((m) => m.id === editAssignees[0])?.name}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__unassigned__">Unassigned</SelectItem>
                        {staff.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name} ({m.role})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="edit-task-desc" className="text-xs">
                      Instructions
                    </Label>
                    <Textarea
                      id="edit-task-desc"
                      rows={3}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="rounded-[4px] text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingTask(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" size="sm" disabled={submitting}>
                      {submitting && <Loader2 className="size-3.5 mr-1 animate-spin" />}
                      Save Task Changes
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3 px-4 text-xs">
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="text-muted-foreground">Priority</span>
                    <div className="col-span-2">
                      <Select
                        value={activeTask.priority}
                        onValueChange={(v) =>
                          v &&
                          void handleQuickPatchTask(activeTask, { priority: v as TaskPriority })
                        }
                      >
                        <SelectTrigger className="h-7 w-36 rounded-[4px] text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Low">Low</SelectItem>
                          <SelectItem value="Medium">Medium</SelectItem>
                          <SelectItem value="High">High</SelectItem>
                          <SelectItem value="Urgent">Urgent</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="text-muted-foreground">Status</span>
                    <div className="col-span-2">
                      <Select
                        value={activeTask.status}
                        onValueChange={(v) =>
                          v && void handleQuickPatchTask(activeTask, { status: v as TaskStatus })
                        }
                      >
                        <SelectTrigger className="h-7 w-36 rounded-[4px] text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="To Do">To Do</SelectItem>
                          <SelectItem value="In Progress">In Progress</SelectItem>
                          <SelectItem value="Overdue">Overdue</SelectItem>
                          <SelectItem value="Completed">Completed</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="text-muted-foreground">Timeline Span</span>
                    <div className="col-span-2 flex items-center gap-2 flex-wrap">
                      <DatePicker
                        value={resolveTaskDateSpan(activeTask).startIso}
                        onChange={(nextStart) =>
                          void handleQuickPatchTask(activeTask, { startDate: nextStart })
                        }
                        ariaLabel="Update task start date"
                        className="h-7 w-32"
                      />
                      <span className="text-muted-foreground">→</span>
                      <DatePicker
                        value={activeTask.dueDate}
                        onChange={(nextDate) =>
                          void handleQuickPatchTask(activeTask, { dueDate: nextDate })
                        }
                        ariaLabel="Update task due date"
                        className="h-7 w-32"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="text-muted-foreground">Progress</span>
                    <div className="col-span-2 flex items-center gap-2.5">
                      <Progress value={activeTask.progress} className="h-1.5 flex-1" />
                      <span className="font-mono tabular-nums">{activeTask.progress}%</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="text-muted-foreground">Assignee</span>
                    <div className="col-span-2">{renderAssignees(activeTask.assigneeIds)}</div>
                  </div>

                  <div className="p-3 rounded-[4px] bg-surface-subtle border border-border text-muted-foreground leading-relaxed">
                    {activeTask.description || 'No additional instructions recorded.'}
                  </div>

                  <Tabs defaultValue="subtasks" className="pt-2 gap-0">
                    <TabsList variant="line" className="gap-5">
                      <TabsTrigger value="subtasks">
                        <span>Subtasks</span>
                        <TabBadge>{activeTask.subtasks.length}</TabBadge>
                      </TabsTrigger>
                      <TabsTrigger value="comments">
                        <span>Comments</span>
                        <TabBadge>{activeComments.length}</TabBadge>
                      </TabsTrigger>
                      <TabsTrigger value="activities">Activities</TabsTrigger>
                    </TabsList>

                    <TabsContent value="subtasks" className="mt-3 space-y-2">
                      {activeTask.subtasks.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-2">No subtasks added yet.</p>
                      ) : (
                        activeTask.subtasks.map((sub) => (
                          <div
                            key={sub.id}
                            className="flex items-start justify-between gap-2 p-2.5 rounded-[4px] bg-surface-subtle border border-border hover:border-border-strong"
                          >
                            <label
                              htmlFor={sub.id}
                              className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer"
                            >
                              <Checkbox
                                id={sub.id}
                                checked={sub.completed}
                                onCheckedChange={() => void handleToggleSubtask(activeTask, sub.id)}
                                className="mt-0.5"
                              />
                              <div className="flex-1 min-w-0">
                                <p
                                  className={cn(
                                    'text-xs font-medium',
                                    sub.completed && 'line-through text-muted-foreground',
                                  )}
                                >
                                  {sub.title}
                                </p>
                              </div>
                            </label>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              aria-label={`Remove subtask ${sub.title}`}
                              className="size-6 p-0 text-muted-foreground hover:text-destructive shrink-0"
                              onClick={() => void handleDeleteSubtask(activeTask, sub.id)}
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </div>
                        ))
                      )}

                      <form
                        onSubmit={(e) => void handleAddSubtask(e)}
                        className="pt-2 border-t border-border flex gap-2"
                      >
                        <Input
                          value={newSubtaskTitle}
                          onChange={(e) => setNewSubtaskTitle(e.target.value)}
                          placeholder="Add new checklist step..."
                          className="h-8 rounded-[4px] text-xs flex-1"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={submitting}
                          className="h-8 rounded-[4px] text-xs"
                        >
                          Add Step
                        </Button>
                      </form>
                    </TabsContent>

                    <TabsContent value="comments" className="mt-3 space-y-3">
                      {commentsLoading ? (
                        <div className="py-3 flex items-center gap-2 text-xs text-muted-foreground">
                          <Loader2 className="size-3.5 animate-spin" />
                          <span>Loading comments...</span>
                        </div>
                      ) : activeComments.length === 0 ? (
                        <p className="text-xs text-muted-foreground py-2">
                          No comments posted yet.
                        </p>
                      ) : (
                        activeComments.map((cmt) => (
                          <div
                            key={cmt.id}
                            className="p-2.5 rounded-[4px] bg-surface-subtle border border-border space-y-1"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-foreground">{cmt.author}</span>
                              <span className="text-muted-foreground">{cmt.timestamp}</span>
                            </div>
                            <p className="text-xs text-muted-foreground">{cmt.text}</p>
                          </div>
                        ))
                      )}
                      <form onSubmit={(e) => void handleAddComment(e)} className="flex gap-2">
                        <Input
                          value={commentDraft}
                          onChange={(e) => setCommentDraft(e.target.value)}
                          placeholder="Add operational update..."
                          className="h-8 rounded-[4px] text-xs"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          disabled={submitting}
                          className="h-8 rounded-[4px] gap-1"
                        >
                          <MessageSquare className="size-3" /> Post
                        </Button>
                      </form>
                    </TabsContent>

                    <TabsContent value="activities" className="mt-3 space-y-2">
                      <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border flex items-center gap-2 text-xs text-muted-foreground">
                        <FileText className="size-3.5 shrink-0" />
                        <span>
                          Branch scope:{' '}
                          <strong className="font-mono">
                            {branchCodeById.get(activeTask.branchId) ?? activeTask.branchId}
                          </strong>
                          {activeTask.estimatedHours ? ` · Est: ${activeTask.estimatedHours}h` : ''}
                          {activeTask.linkedEntity ? ` · Linked: ${activeTask.linkedEntity}` : ''}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-[4px] bg-surface-subtle border border-border text-[11px] text-muted-foreground">
                        Created {activeTask.createdAt} · Tag: {activeTask.sectionLabel}
                      </div>
                    </TabsContent>
                  </Tabs>

                  <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      className="rounded-[4px] gap-1 text-[11px]"
                      onClick={() => void handleDuplicateTask(activeTask)}
                    >
                      <Copy className="size-3" />
                      <span>Duplicate</span>
                    </Button>
                    {confirmDeleteId === activeTask.id ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="xs"
                          disabled={submitting}
                          onClick={() => void handleDeleteTask(activeTask)}
                        >
                          Confirm Delete
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10 gap-1"
                        onClick={() => setConfirmDeleteId(activeTask.id)}
                      >
                        <Trash2 className="size-3" />
                        <span>Delete Task</span>
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Assign / Create Task Sheet */}
      <Sheet open={assignSheetOpen} onOpenChange={setAssignSheetOpen}>
        <SheetContent className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-headline">Create & Customize Task</SheetTitle>
            <SheetDescription>
              Assign staff, set schedule span, and track branch operational deliverables.
            </SheetDescription>
          </SheetHeader>
          <form
            onSubmit={(e) => void handleAssignTask(e)}
            className="flex flex-col gap-3.5 px-4 py-2"
          >
            <div className="space-y-1.5">
              <Label htmlFor="new-task-title" className="text-xs">
                Task Title *
              </Label>
              <Input
                id="new-task-title"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Inspect Zone B2 Pallet Racks"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-task-project" className="text-xs">
                  Workstream
                </Label>
                <Select value={newProject} onValueChange={(v) => v && setNewProject(v)}>
                  <SelectTrigger id="new-task-project" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEFAULT_PROJECTS.map((proj) => (
                      <SelectItem key={proj} value={proj}>
                        {proj}
                      </SelectItem>
                    ))}
                    <SelectItem value="__custom__">Custom Workstream...</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-task-section" className="text-xs">
                  Section Tag
                </Label>
                <Input
                  id="new-task-section"
                  value={newSectionLabel}
                  onChange={(e) => setNewSectionLabel(e.target.value)}
                  list="create-section-tags"
                  className="h-9 rounded-[4px] font-mono text-xs uppercase"
                />
                <datalist id="create-section-tags">
                  {SECTION_TAG_PRESETS.map((tag) => (
                    <option key={tag} value={tag} />
                  ))}
                </datalist>
              </div>
            </div>

            {newProject === '__custom__' && (
              <div className="space-y-1.5">
                <Label htmlFor="new-custom-project" className="text-xs">
                  Custom Workstream Name
                </Label>
                <Input
                  id="new-custom-project"
                  required
                  value={newCustomProject}
                  onChange={(e) => setNewCustomProject(e.target.value)}
                  placeholder="e.g. Winter Trunk Show"
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-task-status" className="text-xs">
                  Status
                </Label>
                <Select value={newStatus} onValueChange={(v) => v && setNewStatus(v as TaskStatus)}>
                  <SelectTrigger id="new-task-status" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_COLUMNS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-task-priority" className="text-xs">
                  Priority
                </Label>
                <Select
                  value={newPriority}
                  onValueChange={(v) => v && setNewPriority(v as TaskPriority)}
                >
                  <SelectTrigger
                    id="new-task-priority"
                    className="h-9 rounded-[4px] text-xs w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Low">Low</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="High">High</SelectItem>
                    <SelectItem value="Urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Start Date</Label>
                <DatePicker
                  value={newStartDate}
                  onChange={setNewStartDate}
                  ariaLabel="New task start date"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Due Date</Label>
                <DatePicker
                  value={newDueDate}
                  onChange={setNewDueDate}
                  ariaLabel="New task due date"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-task-branch" className="text-xs">
                  Branch
                </Label>
                <Select value={newBranchId} onValueChange={(v) => v && setNewBranchId(v)}>
                  <SelectTrigger id="new-task-branch" className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue placeholder="Select branch">
                      {branches.find((b) => b.id === newBranchId)?.name}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-task-hours" className="text-xs">
                  Est. Hours
                </Label>
                <Input
                  id="new-task-hours"
                  type="number"
                  min={0.5}
                  step="0.5"
                  value={newEstimatedHours}
                  onChange={(e) => setNewEstimatedHours(e.target.value)}
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-task-linked" className="text-xs">
                  Linked ID
                </Label>
                <Input
                  id="new-task-linked"
                  value={newLinkedEntity}
                  onChange={(e) => setNewLinkedEntity(e.target.value)}
                  placeholder="PO-8841"
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-task-assignee" className="text-xs">
                Assignee
              </Label>
              <Select
                value={newAssignees[0] ?? '__unassigned__'}
                onValueChange={(v) => setNewAssignees(v === '__unassigned__' || !v ? [] : [v])}
              >
                <SelectTrigger id="new-task-assignee" className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue placeholder="Unassigned">
                    {!newAssignees[0]
                      ? 'Unassigned'
                      : staff.find((m) => m.id === newAssignees[0])?.name}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__unassigned__">Unassigned</SelectItem>
                  {staff.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-task-desc" className="text-xs">
                Instructions
              </Label>
              <Textarea
                id="new-task-desc"
                rows={3}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                className="rounded-[4px] text-xs"
              />
            </div>

            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setAssignSheetOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="size-3.5 mr-1 animate-spin" />}
                Create Task
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
