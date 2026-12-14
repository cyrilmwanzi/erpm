'use client';

import { format } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export function parseIsoDate(iso?: string): Date | undefined {
  if (!iso) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const parsed = new Date(year, monthIndex, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== monthIndex ||
    parsed.getDate() !== day
  ) {
    return undefined;
  }
  return parsed;
}

export function formatIsoDate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export interface DatePickerProps {
  value?: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  id?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function DatePicker({
  value,
  onChange,
  placeholder = 'Select date',
  id,
  ariaLabel,
  disabled,
  className,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selectedDate = React.useMemo(() => parseIsoDate(value), [value]);
  const [month, setMonth] = React.useState<Date>(() => selectedDate ?? new Date(2026, 11, 12));

  React.useEffect(() => {
    if (selectedDate) {
      setMonth(selectedDate);
    }
  }, [selectedDate]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            aria-label={ariaLabel}
            className={cn(
              'h-9 w-full justify-between rounded-[4px] border-input bg-background px-2.5 text-left font-mono text-xs font-normal tabular-nums hover:bg-surface-subtle dark:bg-input/30',
              !selectedDate && 'text-muted-foreground',
              className,
            )}
          />
        }
      >
        <span className="truncate">
          {selectedDate ? format(selectedDate, 'MMM d, yyyy') : placeholder}
        </span>
        <CalendarIcon className="size-3.5 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={selectedDate}
          month={month}
          onMonthChange={setMonth}
          onSelect={(picked) => {
            if (!picked) return;
            onChange(formatIsoDate(picked));
            setOpen(false);
          }}
        />
        <div className="border-t border-border px-3 py-2 flex items-center justify-between gap-2 bg-surface-subtle/50">
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {value || 'No date'}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="h-6 rounded-[4px] text-[11px]"
            onClick={() => {
              const today = new Date();
              setMonth(today);
              onChange(formatIsoDate(today));
              setOpen(false);
            }}
          >
            Today
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
