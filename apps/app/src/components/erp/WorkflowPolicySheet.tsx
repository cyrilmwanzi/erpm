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
import { Loader2, Play, RotateCcw, Save } from 'lucide-react';
import * as React from 'react';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { cn } from '@/lib/utils';
import {
  formatCategoryLabel,
  formatTriggerModeLabel,
  ORGANIZATION_ROLE_OPTIONS,
  type WorkflowPolicyRecord,
  type WorkflowStageSpec,
} from '@/lib/workflows-api';

export interface SavePolicyFormValues {
  isEnabled: boolean;
  scheduleEnabled: boolean;
  intervalMinutes: number | null;
  cronExpression: string | null;
  timezone: string;
  config: Record<string, unknown>;
}

function getStageKindStyle(kind: WorkflowStageSpec['kind']): string {
  switch (kind) {
    case 'TRIGGER':
      return 'bg-status-info-bg text-status-info-fg border-status-info/25';
    case 'VALIDATION':
      return 'bg-status-warning-bg text-status-warning-fg border-status-warning/25';
    case 'ESCALATION':
      return 'bg-status-error-bg text-status-error-fg border-status-error/25';
    case 'WAIT':
      return 'bg-surface-elevated text-muted-foreground border-border';
    default:
      return 'bg-status-success-bg text-status-success-fg border-status-success/25';
  }
}

export function WorkflowPolicySheet({
  policy,
  open,
  saving,
  resetting,
  triggering,
  onOpenChange,
  onSave,
  onReset,
  onTrigger,
}: {
  policy: WorkflowPolicyRecord | null;
  open: boolean;
  saving: boolean;
  resetting: boolean;
  triggering: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (values: SavePolicyFormValues) => Promise<void>;
  onReset: () => Promise<void>;
  onTrigger: () => Promise<void>;
}) {
  const [isEnabled, setIsEnabled] = React.useState(true);
  const [scheduleEnabled, setScheduleEnabled] = React.useState(false);
  const [scheduleMode, setScheduleMode] = React.useState<'interval' | 'cron'>('interval');
  const [intervalMinutes, setIntervalMinutes] = React.useState('60');
  const [cronExpression, setCronExpression] = React.useState('');
  const [timezone, setTimezone] = React.useState('UTC');
  const [configValues, setConfigValues] = React.useState<Record<string, unknown>>({});
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!policy) return;
    setIsEnabled(policy.isEnabled);
    setScheduleEnabled(policy.scheduleEnabled);
    const hasCron = Boolean(policy.cronExpression && !policy.intervalMinutes);
    setScheduleMode(hasCron ? 'cron' : 'interval');
    setIntervalMinutes(
      policy.intervalMinutes !== null && policy.intervalMinutes !== undefined
        ? String(policy.intervalMinutes)
        : String(policy.defaultIntervalMinutes ?? 60),
    );
    setCronExpression(policy.cronExpression ?? policy.defaultCronExpression ?? '');
    setTimezone(policy.timezone || 'UTC');
    setConfigValues({ ...policy.effectiveConfig });
    setFormError(null);
  }, [policy]);

  if (!policy) return null;

  const busy = saving || resetting || triggering;

  const updateConfigField = (key: string, value: unknown) => {
    setConfigValues((prev) => ({ ...prev, [key]: value }));
  };

  const toggleRoleValue = (key: string, role: string, checked: boolean) => {
    const current = Array.isArray(configValues[key])
      ? (configValues[key] as unknown[]).map(String)
      : [];
    const next = checked
      ? Array.from(new Set([...current, role]))
      : current.filter((r) => r !== role);
    updateConfigField(key, next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    let nextInterval: number | null = null;
    let nextCron: string | null = null;

    if (policy.supportsSchedule && scheduleEnabled) {
      if (scheduleMode === 'interval') {
        const parsed = Number.parseInt(intervalMinutes, 10);
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 43200) {
          setFormError('Schedule interval must be between 1 and 43,200 minutes.');
          return;
        }
        nextInterval = parsed;
      } else {
        const trimmedCron = cronExpression.trim();
        if (!trimmedCron) {
          setFormError('Provide a valid cron expression when using cron scheduling.');
          return;
        }
        nextCron = trimmedCron;
      }
    }

    await onSave({
      isEnabled,
      scheduleEnabled: policy.supportsSchedule ? scheduleEnabled : false,
      intervalMinutes: nextInterval,
      cronExpression: nextCron,
      timezone: timezone.trim() || 'UTC',
      config: configValues,
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl p-0 flex flex-col bg-surface-base border-l border-border"
      >
        <SheetHeader className="px-5 py-4 border-b border-border shrink-0 pr-12">
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle className="font-headline text-lg font-semibold text-foreground">
              {policy.title}
            </SheetTitle>
            <StatusBadge
              label={policy.isEnabled ? 'Enabled' : 'Disabled'}
              tone={policy.isEnabled ? 'success' : 'neutral'}
            />
          </div>
          <SheetDescription className="text-xs text-muted-foreground mt-1">
            {formatCategoryLabel(policy.category)} · {formatTriggerModeLabel(policy.triggerMode)} ·{' '}
            <span className="font-mono">{policy.workflowType}</span>
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
            <div className="rounded-[4px] border border-border bg-surface-subtle p-3.5 text-xs text-muted-foreground leading-relaxed">
              {policy.description}
            </div>

            {formError && (
              <div className="rounded-[4px] border border-status-error/30 bg-status-error-bg px-3 py-2 text-xs text-status-error-fg">
                {formError}
              </div>
            )}

            {/* Stage Pipeline Specification */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Defined Workflow Stages ({policy.stages.length})
                </h3>
                {policy.signals.length > 0 && (
                  <span className="text-[11px] text-muted-foreground font-mono">
                    {policy.signals.length} signals
                  </span>
                )}
              </div>

              <div className="rounded-[4px] border border-border divide-y divide-border bg-card">
                {policy.stages.map((stage, index) => (
                  <div key={stage.key} className="p-3 flex items-start gap-3">
                    <span className="mt-0.5 size-5 shrink-0 rounded-[4px] border border-border bg-surface-subtle flex items-center justify-center font-mono text-[11px] font-semibold text-foreground tabular-nums">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground">{stage.title}</span>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded-[3px] border font-mono text-[10px] font-semibold uppercase tracking-wider',
                            getStageKindStyle(stage.kind),
                          )}
                        >
                          {stage.kind}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">{stage.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Enablement & Schedule */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Activation &amp; Schedule
              </h3>

              <div className="rounded-[4px] border border-border bg-card p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <Label htmlFor="policy-enabled-switch" className="text-xs font-semibold">
                      Enable workflow for organization
                    </Label>
                    <p className="text-[11px] text-muted-foreground">
                      When disabled, programmatic triggers and recurring schedules are skipped.
                    </p>
                  </div>
                  <Switch
                    id="policy-enabled-switch"
                    checked={isEnabled}
                    onCheckedChange={setIsEnabled}
                  />
                </div>

                {policy.supportsSchedule ? (
                  <>
                    <div className="border-t border-border pt-3 flex items-center justify-between gap-4">
                      <div>
                        <Label htmlFor="policy-schedule-switch" className="text-xs font-semibold">
                          Recurring Temporal schedule
                        </Label>
                        <p className="text-[11px] text-muted-foreground">
                          Automatically dispatches runs using the schedule below.
                        </p>
                      </div>
                      <Switch
                        id="policy-schedule-switch"
                        checked={scheduleEnabled}
                        onCheckedChange={setScheduleEnabled}
                        disabled={!isEnabled}
                      />
                    </div>

                    {scheduleEnabled && isEnabled && (
                      <div className="border-t border-border pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-[11px] text-muted-foreground">Cadence Type</Label>
                          <Select
                            value={scheduleMode}
                            onValueChange={(v) =>
                              setScheduleMode((v as 'interval' | 'cron') ?? 'interval')
                            }
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="interval">Fixed Interval</SelectItem>
                              <SelectItem value="cron">Cron Expression</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        {scheduleMode === 'interval' ? (
                          <div className="space-y-1.5">
                            <Label
                              htmlFor="policy-interval-minutes"
                              className="text-[11px] text-muted-foreground"
                            >
                              Every (minutes)
                            </Label>
                            <Input
                              id="policy-interval-minutes"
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
                            <Label
                              htmlFor="policy-cron-expr"
                              className="text-[11px] text-muted-foreground"
                            >
                              Cron Expression
                            </Label>
                            <Input
                              id="policy-cron-expr"
                              placeholder="0 */2 * * *"
                              value={cronExpression}
                              onChange={(e) => setCronExpression(e.target.value)}
                              className="h-8 text-xs font-mono"
                            />
                          </div>
                        )}

                        <div className="space-y-1.5">
                          <Label
                            htmlFor="policy-timezone"
                            className="text-[11px] text-muted-foreground"
                          >
                            Timezone
                          </Label>
                          <Input
                            id="policy-timezone"
                            value={timezone}
                            onChange={(e) => setTimezone(e.target.value)}
                            placeholder="UTC"
                            className="h-8 text-xs font-mono"
                          />
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="border-t border-border pt-2.5 text-[11px] text-muted-foreground">
                    This workflow is strictly event-driven and runs when domain records change.
                  </p>
                )}
              </div>
            </section>

            {/* Organization SLA & Policy Customization Fields */}
            {policy.configFields.length > 0 && (
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Organization Policy &amp; SLA Overrides
                </h3>

                <div className="rounded-[4px] border border-border bg-card divide-y divide-border">
                  {policy.configFields.map((field) => {
                    const value = configValues[field.key] ?? field.defaultValue;

                    if (field.type === 'boolean') {
                      return (
                        <div
                          key={field.key}
                          className="p-3.5 flex items-center justify-between gap-4"
                        >
                          <div className="space-y-0.5">
                            <Label
                              htmlFor={`cfg-${field.key}`}
                              className="text-xs font-semibold text-foreground"
                            >
                              {field.label}
                            </Label>
                            <p className="text-[11px] text-muted-foreground">{field.description}</p>
                          </div>
                          <Switch
                            id={`cfg-${field.key}`}
                            checked={Boolean(value)}
                            onCheckedChange={(checked) => updateConfigField(field.key, checked)}
                          />
                        </div>
                      );
                    }

                    if (field.type === 'roles') {
                      const selectedRoles = Array.isArray(value) ? value.map(String) : [];
                      return (
                        <div key={field.key} className="p-3.5 space-y-2.5">
                          <div>
                            <span className="text-xs font-semibold text-foreground block">
                              {field.label}
                            </span>
                            <p className="text-[11px] text-muted-foreground">{field.description}</p>
                          </div>
                          <div className="flex flex-wrap gap-3 pt-0.5">
                            {ORGANIZATION_ROLE_OPTIONS.map((roleOpt) => {
                              const checked = selectedRoles.includes(roleOpt.value);
                              const checkboxId = `cfg-${field.key}-${roleOpt.value}`;
                              return (
                                <label
                                  key={roleOpt.value}
                                  htmlFor={checkboxId}
                                  className="inline-flex items-center gap-1.5 text-xs text-foreground cursor-pointer"
                                >
                                  <Checkbox
                                    id={checkboxId}
                                    checked={checked}
                                    onCheckedChange={(next) =>
                                      toggleRoleValue(field.key, roleOpt.value, Boolean(next))
                                    }
                                  />
                                  <span>{roleOpt.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    if (field.type === 'select' && field.options) {
                      return (
                        <div
                          key={field.key}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5">
                            <Label
                              htmlFor={`cfg-${field.key}`}
                              className="text-xs font-semibold text-foreground"
                            >
                              {field.label}
                            </Label>
                            <p className="text-[11px] text-muted-foreground">{field.description}</p>
                          </div>
                          <Select
                            value={String(value ?? field.defaultValue)}
                            onValueChange={(next) => updateConfigField(field.key, next)}
                          >
                            <SelectTrigger id={`cfg-${field.key}`} className="h-8 w-44 text-xs">
                              <SelectValue>
                                {(() => {
                                  const selectedVal = String(value ?? field.defaultValue);
                                  return (
                                    field.options.find((opt) => opt.value === selectedVal)?.label ??
                                    selectedVal
                                  );
                                })()}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {field.options.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={field.key}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <Label
                            htmlFor={`cfg-${field.key}`}
                            className="text-xs font-semibold text-foreground"
                          >
                            {field.label}
                          </Label>
                          <p className="text-[11px] text-muted-foreground">{field.description}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Input
                            id={`cfg-${field.key}`}
                            type={field.type === 'number' ? 'number' : 'text'}
                            min={field.min}
                            max={field.max}
                            value={String(value ?? '')}
                            onChange={(e) => {
                              if (field.type === 'number') {
                                const num = Number(e.target.value);
                                updateConfigField(
                                  field.key,
                                  Number.isFinite(num) ? num : field.defaultValue,
                                );
                              } else {
                                updateConfigField(field.key, e.target.value);
                              }
                            }}
                            className={cn(
                              'h-8 text-xs',
                              field.type === 'number' ? 'w-24 font-mono tabular-nums' : 'w-44',
                            )}
                          />
                          {field.unit && (
                            <span className="text-[11px] font-mono text-muted-foreground">
                              {field.unit}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          <SheetFooter className="px-5 py-3 border-t border-border bg-surface-base flex-row items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onReset}
                disabled={busy}
                className="whitespace-nowrap shrink-0 gap-1.5"
              >
                {resetting ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="size-3.5" />
                )}
                <span>Reset Defaults</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onTrigger}
                disabled={busy || !policy.isEnabled}
                className="whitespace-nowrap shrink-0 gap-1.5"
              >
                {triggering ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Play className="size-3.5" />
                )}
                <span>Run Now</span>
              </Button>
            </div>

            <Button
              type="submit"
              size="sm"
              disabled={busy}
              className="whitespace-nowrap shrink-0 gap-1.5"
            >
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" />
              )}
              <span>Save Policy</span>
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
