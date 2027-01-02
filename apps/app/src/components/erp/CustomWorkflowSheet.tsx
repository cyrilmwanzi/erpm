import type { WorkflowsCreateCustomWorkflowInput } from '@scace/sdk';
import { Button } from '@scace/ui/button';
import { Checkbox } from '@scace/ui/checkbox';
import { Input } from '@scace/ui/input';
import { Label } from '@scace/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@scace/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@scace/ui/sheet';
import { Switch } from '@scace/ui/switch';
import { Textarea } from '@scace/ui/textarea';
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import * as React from 'react';
import {
  CUSTOM_RULE_STEP_LABELS,
  CUSTOM_RULE_TRIGGER_LABELS,
  type CustomRuleStepType,
  type CustomRuleTriggerType,
  type CustomWorkflowRecord,
  type CustomWorkflowStep,
  ORGANIZATION_ROLE_OPTIONS,
  type WorkflowLocationOption,
  type WorkflowPolicyRecord,
} from '@/lib/workflows-api';

function makeDefaultStep(type: CustomRuleStepType, index: number): CustomWorkflowStep {
  const id = `step_${Date.now().toString(36)}_${index}`;
  switch (type) {
    case 'NOTIFY_ROLES':
      return {
        id,
        type,
        label: 'Notify operations managers',
        config: {
          targetRoles: ['owner', 'admin', 'manager'],
          title: 'Workflow Alert',
          message: 'Threshold rule triggered for your organization.',
        },
      };
    case 'CREATE_WORK_ITEM':
      return {
        id,
        type,
        label: 'Create follow-up task',
        config: {
          title: 'Review automated workflow alert',
          priority: 'HIGH',
          dueInHours: 12,
        },
      };
    case 'TRIGGER_WORKFLOW':
      return {
        id,
        type,
        label: 'Run built-in inventory expiry scan',
        config: {
          workflowType: 'EXPIRY_SCAN',
        },
      };
    case 'DISPATCH_WEBHOOK':
      return {
        id,
        type,
        label: 'Emit webhook event',
        config: {
          eventType: 'workflow.custom_rule.matched',
        },
      };
    default:
      return {
        id,
        type,
        label: 'Record compliance checkpoint',
        config: {
          note: 'Automated organization workflow checkpoint completed.',
        },
      };
  }
}

export function CustomWorkflowSheet({
  open,
  editingWorkflow,
  policies,
  locations,
  saving,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  editingWorkflow: CustomWorkflowRecord | null;
  policies: WorkflowPolicyRecord[];
  locations: WorkflowLocationOption[];
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: WorkflowsCreateCustomWorkflowInput, editingId?: string) => Promise<void>;
}) {
  const [name, setName] = React.useState('');
  const [code, setCode] = React.useState('');
  const [category, setCategory] = React.useState('OPERATIONS');
  const [description, setDescription] = React.useState('');
  const [isEnabled, setIsEnabled] = React.useState(true);
  const [triggerType, setTriggerType] =
    React.useState<CustomRuleTriggerType>('LOW_STOCK_THRESHOLD');
  const [scheduleEnabled, setScheduleEnabled] = React.useState(true);
  const [intervalMinutes, setIntervalMinutes] = React.useState('60');
  const [cronExpression, setCronExpression] = React.useState('');
  const [scheduleMode, setScheduleMode] = React.useState<'interval' | 'cron'>('interval');
  const [timezone, setTimezone] = React.useState('UTC');
  const [dedupeWindowSeconds, setDedupeWindowSeconds] = React.useState('300');
  const [locationId, setLocationId] = React.useState<string>('ALL');
  const [minThresholdCount, setMinThresholdCount] = React.useState('1');
  const [onlyWhenMatches, setOnlyWhenMatches] = React.useState(true);
  const [steps, setSteps] = React.useState<CustomWorkflowStep[]>([
    makeDefaultStep('NOTIFY_ROLES', 1),
  ]);
  const [nextStepType, setNextStepType] = React.useState<CustomRuleStepType>('CREATE_WORK_ITEM');
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingWorkflow) {
      setName(editingWorkflow.name);
      setCode(editingWorkflow.code);
      setCategory(editingWorkflow.category || 'OPERATIONS');
      setDescription(editingWorkflow.description ?? '');
      setIsEnabled(editingWorkflow.isEnabled);
      setTriggerType((editingWorkflow.triggerType as CustomRuleTriggerType) || 'MANUAL');
      setScheduleEnabled(editingWorkflow.scheduleEnabled);
      const hasCron = Boolean(editingWorkflow.cronExpression && !editingWorkflow.intervalMinutes);
      setScheduleMode(hasCron ? 'cron' : 'interval');
      setIntervalMinutes(String(editingWorkflow.intervalMinutes ?? 60));
      setCronExpression(editingWorkflow.cronExpression ?? '');
      setTimezone(editingWorkflow.timezone || 'UTC');
      setDedupeWindowSeconds(String(editingWorkflow.dedupeWindowSeconds ?? 300));
      setLocationId(editingWorkflow.conditions?.locationId || 'ALL');
      setMinThresholdCount(
        editingWorkflow.conditions?.minThresholdCount !== null &&
          editingWorkflow.conditions?.minThresholdCount !== undefined
          ? String(editingWorkflow.conditions.minThresholdCount)
          : '1',
      );
      setOnlyWhenMatches(editingWorkflow.conditions?.onlyWhenConditionMatches ?? true);
      setSteps(
        editingWorkflow.steps.length > 0
          ? editingWorkflow.steps.map((s) => ({ ...s, config: { ...s.config } }))
          : [makeDefaultStep('NOTIFY_ROLES', 1)],
      );
    } else {
      setName('');
      setCode('');
      setCategory('OPERATIONS');
      setDescription('');
      setIsEnabled(true);
      setTriggerType('LOW_STOCK_THRESHOLD');
      setScheduleEnabled(true);
      setScheduleMode('interval');
      setIntervalMinutes('60');
      setCronExpression('');
      setTimezone('UTC');
      setDedupeWindowSeconds('300');
      setLocationId('ALL');
      setMinThresholdCount('1');
      setOnlyWhenMatches(true);
      setSteps([makeDefaultStep('NOTIFY_ROLES', 1)]);
    }
  }, [open, editingWorkflow]);

  const addStep = () => {
    setSteps((prev) => [...prev, makeDefaultStep(nextStepType, prev.length + 1)]);
  };

  const removeStep = (index: number) => {
    setSteps((prev) => prev.filter((_, idx) => idx !== index));
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    setSteps((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      if (item) next.splice(target, 0, item);
      return next;
    });
  };

  const updateStep = (index: number, patch: Partial<CustomWorkflowStep>) => {
    setSteps((prev) => prev.map((step, idx) => (idx === index ? { ...step, ...patch } : step)));
  };

  const updateStepConfig = (index: number, key: string, value: unknown) => {
    setSteps((prev) =>
      prev.map((step, idx) =>
        idx === index ? { ...step, config: { ...step.config, [key]: value } } : step,
      ),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (name.trim().length < 2) {
      setFormError('Workflow name must be at least 2 characters.');
      return;
    }
    if (steps.length === 0) {
      setFormError('Add at least one action step.');
      return;
    }
    if (steps.some((s) => !s.label.trim())) {
      setFormError('Every step requires a short label.');
      return;
    }

    let nextInterval: number | null = null;
    let nextCron: string | null = null;
    if (scheduleEnabled) {
      if (scheduleMode === 'interval') {
        const parsed = Number.parseInt(intervalMinutes, 10);
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 43200) {
          setFormError('Interval must be between 1 and 43,200 minutes.');
          return;
        }
        nextInterval = parsed;
      } else {
        const trimmedCron = cronExpression.trim();
        if (!trimmedCron) {
          setFormError('Provide a cron expression or switch back to interval scheduling.');
          return;
        }
        nextCron = trimmedCron;
      }
    }

    const dedupe = Number.parseInt(dedupeWindowSeconds, 10);
    const minThreshold = Number.parseInt(minThresholdCount, 10);
    const showRuleConditions = triggerType !== 'MANUAL' && triggerType !== 'SCHEDULE';

    const payload: WorkflowsCreateCustomWorkflowInput = {
      name: name.trim(),
      ...(code.trim() ? { code: code.trim() } : {}),
      category,
      description: description.trim() ? description.trim() : null,
      isEnabled,
      triggerType,
      scheduleEnabled,
      intervalMinutes: nextInterval,
      cronExpression: nextCron,
      timezone: timezone.trim() || 'UTC',
      dedupeWindowSeconds: Number.isFinite(dedupe) && dedupe >= 0 ? dedupe : 300,
      conditions: showRuleConditions
        ? {
            locationId: locationId !== 'ALL' ? locationId : null,
            minThresholdCount:
              Number.isFinite(minThreshold) && minThreshold >= 1 ? minThreshold : 1,
            onlyWhenConditionMatches: onlyWhenMatches,
          }
        : null,
      steps: steps.map((s) => ({
        id: s.id,
        type: s.type,
        label: s.label.trim(),
        config: s.config,
      })),
    };

    await onSubmit(payload, editingWorkflow?.id);
  };

  const showRuleConditions = triggerType !== 'MANUAL' && triggerType !== 'SCHEDULE';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-2xl p-0 flex flex-col bg-surface-base border-l border-border"
      >
        <SheetHeader className="px-5 py-4 border-b border-border shrink-0 pr-12">
          <SheetTitle className="font-headline text-lg font-semibold text-foreground">
            {editingWorkflow
              ? `Edit Rule · ${editingWorkflow.name}`
              : 'Create Custom Workflow Rule'}
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Define an organization-specific automation rule with threshold checks and ordered action
            steps.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            {formError && (
              <div className="rounded-[4px] border border-status-error/30 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg">
                {formError}
              </div>
            )}

            {/* Basic Identity */}
            <section className="rounded-[4px] border border-border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Rule Definition
                </h3>
                <label
                  htmlFor="cw-active-switch"
                  className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer"
                >
                  <span>Active</span>
                  <Switch
                    id="cw-active-switch"
                    checked={isEnabled}
                    onCheckedChange={setIsEnabled}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cw-name" className="text-xs">
                    Rule Name
                  </Label>
                  <Input
                    id="cw-name"
                    placeholder="e.g. Low Stock Escalation Guard"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cw-code" className="text-xs">
                    Rule Code (optional)
                  </Label>
                  <Input
                    id="cw-code"
                    placeholder="auto-generated-from-name"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cw-category" className="text-xs">
                    Category
                  </Label>
                  <Select value={category} onValueChange={(v) => setCategory(v ?? 'OPERATIONS')}>
                    <SelectTrigger id="cw-category" className="h-8 text-xs">
                      <SelectValue>
                        {
                          (
                            {
                              OPERATIONS: 'Operations',
                              INVENTORY: 'Inventory',
                              PROCUREMENT: 'Procurement',
                              WORKFORCE: 'Workforce & Approvals',
                              COMPLIANCE: 'Compliance',
                            } as Record<string, string>
                          )[category]
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="OPERATIONS">Operations</SelectItem>
                      <SelectItem value="INVENTORY">Inventory</SelectItem>
                      <SelectItem value="PROCUREMENT">Procurement</SelectItem>
                      <SelectItem value="WORKFORCE">Workforce &amp; Approvals</SelectItem>
                      <SelectItem value="COMPLIANCE">Compliance</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cw-dedupe" className="text-xs">
                    Deduplication Cooldown (sec)
                  </Label>
                  <Input
                    id="cw-dedupe"
                    type="number"
                    min={0}
                    max={86400}
                    value={dedupeWindowSeconds}
                    onChange={(e) => setDedupeWindowSeconds(e.target.value)}
                    className="h-8 text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cw-description" className="text-xs">
                  Description
                </Label>
                <Textarea
                  id="cw-description"
                  rows={2}
                  placeholder="Describe when this organization workflow triggers and what it automates..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="text-xs resize-none"
                />
              </div>
            </section>

            {/* Trigger & Conditions */}
            <section className="rounded-[4px] border border-border bg-card p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Trigger, Conditions &amp; Schedule
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cw-trigger" className="text-xs">
                    Condition / Trigger Type
                  </Label>
                  <Select
                    value={triggerType}
                    onValueChange={(v) => setTriggerType((v as CustomRuleTriggerType) ?? 'MANUAL')}
                  >
                    <SelectTrigger id="cw-trigger" className="h-8 text-xs">
                      <SelectValue>{CUSTOM_RULE_TRIGGER_LABELS[triggerType]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(CUSTOM_RULE_TRIGGER_LABELS).map(([val, label]) => (
                        <SelectItem key={val} value={val}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-end justify-between border border-border rounded-[4px] px-3 py-2 bg-surface-subtle">
                  <div>
                    <span className="text-xs font-medium block">Recurring Evaluation</span>
                    <span className="text-[11px] text-muted-foreground">
                      Run automatically on a schedule
                    </span>
                  </div>
                  <Switch checked={scheduleEnabled} onCheckedChange={setScheduleEnabled} />
                </div>
              </div>

              {scheduleEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <Label className="text-[11px] text-muted-foreground">Cadence Mode</Label>
                    <Select
                      value={scheduleMode}
                      onValueChange={(v) =>
                        setScheduleMode((v as 'interval' | 'cron') ?? 'interval')
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue>
                          {scheduleMode === 'interval' ? 'Interval (minutes)' : 'Cron Expression'}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="interval">Interval (minutes)</SelectItem>
                        <SelectItem value="cron">Cron Expression</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {scheduleMode === 'interval' ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="cw-interval" className="text-[11px] text-muted-foreground">
                        Every (minutes)
                      </Label>
                      <Input
                        id="cw-interval"
                        type="number"
                        min={1}
                        max={43200}
                        value={intervalMinutes}
                        onChange={(e) => setIntervalMinutes(e.target.value)}
                        className="h-8 text-xs font-mono tabular-nums"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Label htmlFor="cw-cron" className="text-[11px] text-muted-foreground">
                        Cron Expression
                      </Label>
                      <Input
                        id="cw-cron"
                        placeholder="0 */4 * * *"
                        value={cronExpression}
                        onChange={(e) => setCronExpression(e.target.value)}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="cw-tz" className="text-[11px] text-muted-foreground">
                      Timezone
                    </Label>
                    <Input
                      id="cw-tz"
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              {showRuleConditions && (
                <div className="border-t border-border pt-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Branch Scope</Label>
                      <Select value={locationId} onValueChange={(v) => setLocationId(v ?? 'ALL')}>
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue>
                            {locationId === 'ALL'
                              ? 'All organization branches'
                              : (locations.find((loc) => loc.id === locationId)?.name ??
                                'All organization branches')}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">All organization branches</SelectItem>
                          {locations.map((loc) => (
                            <SelectItem key={loc.id} value={loc.id}>
                              {loc.code} · {loc.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="cw-threshold" className="text-xs">
                        Minimum Matching Records
                      </Label>
                      <Input
                        id="cw-threshold"
                        type="number"
                        min={1}
                        max={10000}
                        value={minThresholdCount}
                        onChange={(e) => setMinThresholdCount(e.target.value)}
                        className="h-8 text-xs font-mono tabular-nums"
                      />
                    </div>
                  </div>
                  <label
                    htmlFor="cw-only-matches"
                    className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer"
                  >
                    <Checkbox
                      id="cw-only-matches"
                      checked={onlyWhenMatches}
                      onCheckedChange={(checked) => setOnlyWhenMatches(Boolean(checked))}
                    />
                    <span>Execute action steps only when matching count meets threshold</span>
                  </label>
                </div>
              )}
            </section>

            {/* Ordered Action Steps */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Action Steps ({steps.length})
                </h3>
                <div className="flex items-center gap-1.5">
                  <Select
                    value={nextStepType}
                    onValueChange={(v) =>
                      setNextStepType((v as CustomRuleStepType) ?? 'NOTIFY_ROLES')
                    }
                  >
                    <SelectTrigger className="h-7 w-48 text-xs">
                      <SelectValue>{CUSTOM_RULE_STEP_LABELS[nextStepType]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(CUSTOM_RULE_STEP_LABELS).map(([val, label]) => (
                        <SelectItem key={val} value={val}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={addStep}
                    className="h-7 px-2.5 text-xs whitespace-nowrap shrink-0 gap-1"
                  >
                    <Plus className="size-3.5" />
                    <span>Add Step</span>
                  </Button>
                </div>
              </div>

              <div className="space-y-2.5">
                {steps.map((step, index) => (
                  <div
                    key={step.id}
                    className="rounded-[4px] border border-border bg-card p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="size-5 rounded-[4px] border border-border bg-surface-subtle flex items-center justify-center font-mono text-[11px] font-semibold tabular-nums">
                          {index + 1}
                        </span>
                        <span className="text-xs font-semibold text-foreground">
                          {CUSTOM_RULE_STEP_LABELS[step.type]}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={index === 0}
                          onClick={() => moveStep(index, -1)}
                          aria-label="Move step up"
                        >
                          <ArrowUp className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={index === steps.length - 1}
                          onClick={() => moveStep(index, 1)}
                          aria-label="Move step down"
                        >
                          <ArrowDown className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={steps.length <= 1}
                          onClick={() => removeStep(index)}
                          aria-label="Remove step"
                          className="text-status-error hover:text-status-error"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[11px] text-muted-foreground">Step Label</Label>
                      <Input
                        value={step.label}
                        onChange={(e) => updateStep(index, { label: e.target.value })}
                        className="h-8 text-xs"
                      />
                    </div>

                    {step.type === 'NOTIFY_ROLES' && (
                      <div className="space-y-2.5 pt-1">
                        <div className="space-y-1">
                          <span className="text-[11px] text-muted-foreground block">
                            Recipient Roles
                          </span>
                          <div className="flex flex-wrap gap-3">
                            {ORGANIZATION_ROLE_OPTIONS.map((roleOpt) => {
                              const currentRoles = Array.isArray(step.config.targetRoles)
                                ? step.config.targetRoles.map(String)
                                : [];
                              const checked = currentRoles.includes(roleOpt.value);
                              const checkboxId = `cw-step-${step.id}-${roleOpt.value}`;
                              return (
                                <label
                                  key={roleOpt.value}
                                  htmlFor={checkboxId}
                                  className="inline-flex items-center gap-1.5 text-xs cursor-pointer"
                                >
                                  <Checkbox
                                    id={checkboxId}
                                    checked={checked}
                                    onCheckedChange={(next) => {
                                      const updated = next
                                        ? Array.from(new Set([...currentRoles, roleOpt.value]))
                                        : currentRoles.filter((r) => r !== roleOpt.value);
                                      updateStepConfig(index, 'targetRoles', updated);
                                    }}
                                  />
                                  <span>{roleOpt.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <Input
                            placeholder="Notification title"
                            value={String(step.config.title ?? '')}
                            onChange={(e) => updateStepConfig(index, 'title', e.target.value)}
                            className="h-8 text-xs"
                          />
                          <Input
                            placeholder="Notification message"
                            value={String(step.config.message ?? '')}
                            onChange={(e) => updateStepConfig(index, 'message', e.target.value)}
                            className="h-8 text-xs"
                          />
                        </div>
                      </div>
                    )}

                    {step.type === 'CREATE_WORK_ITEM' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                        <Input
                          placeholder="Work item title"
                          value={String(step.config.title ?? '')}
                          onChange={(e) => updateStepConfig(index, 'title', e.target.value)}
                          className="h-8 text-xs sm:col-span-2"
                        />
                        <Select
                          value={String(step.config.priority ?? 'HIGH')}
                          onValueChange={(val) => updateStepConfig(index, 'priority', val)}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue>
                              {(() => {
                                const pr = String(step.config.priority ?? 'HIGH');
                                return pr === 'LOW'
                                  ? 'Low Priority'
                                  : pr === 'MEDIUM'
                                    ? 'Medium Priority'
                                    : pr === 'URGENT'
                                      ? 'Urgent Priority'
                                      : 'High Priority';
                              })()}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="LOW">Low Priority</SelectItem>
                            <SelectItem value="MEDIUM">Medium Priority</SelectItem>
                            <SelectItem value="HIGH">High Priority</SelectItem>
                            <SelectItem value="URGENT">Urgent Priority</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {step.type === 'TRIGGER_WORKFLOW' && (
                      <div className="space-y-1 pt-1">
                        <Label className="text-[11px] text-muted-foreground">
                          Built-in Workflow to Start
                        </Label>
                        <Select
                          value={String(step.config.workflowType ?? 'EXPIRY_SCAN')}
                          onValueChange={(val) => updateStepConfig(index, 'workflowType', val)}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue>
                              {(() => {
                                const wt = String(step.config.workflowType ?? 'EXPIRY_SCAN');
                                return policies.find((p) => p.workflowType === wt)?.title ?? wt;
                              })()}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {policies.map((p) => (
                              <SelectItem key={p.workflowType} value={p.workflowType}>
                                {p.title}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {step.type === 'DISPATCH_WEBHOOK' && (
                      <div className="space-y-1 pt-1">
                        <Label className="text-[11px] text-muted-foreground">
                          Webhook Event Type
                        </Label>
                        <Input
                          placeholder="workflow.custom_rule.matched"
                          value={String(step.config.eventType ?? '')}
                          onChange={(e) => updateStepConfig(index, 'eventType', e.target.value)}
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                    )}

                    {step.type === 'AUDIT_CHECKPOINT' && (
                      <div className="space-y-1 pt-1">
                        <Label className="text-[11px] text-muted-foreground">
                          Audit Checkpoint Note
                        </Label>
                        <Input
                          placeholder="Audit checkpoint note"
                          value={String(step.config.note ?? '')}
                          onChange={(e) => updateStepConfig(index, 'note', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>

          <SheetFooter className="px-5 py-3 border-t border-border bg-surface-base flex-row items-center justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="whitespace-nowrap shrink-0"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="whitespace-nowrap shrink-0 gap-1.5"
            >
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" />
              )}
              <span>{editingWorkflow ? 'Update Custom Rule' : 'Create Custom Rule'}</span>
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
