'use client';

import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import type * as React from 'react';
import { DayPicker, getDefaultClassNames } from 'react-day-picker';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function CalendarChevron({
  orientation,
  className,
  ...props
}: {
  orientation?: 'left' | 'right' | 'up' | 'down';
  className?: string;
} & React.SVGProps<SVGSVGElement>) {
  if (orientation === 'left') {
    return <ChevronLeftIcon className={cn('size-3.5', className)} {...props} />;
  }
  if (orientation === 'right') {
    return <ChevronRightIcon className={cn('size-3.5', className)} {...props} />;
  }
  return <ChevronDownIcon className={cn('size-3.5', className)} {...props} />;
}

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = 'label',
  ...props
}: CalendarProps) {
  const defaultClassNames = getDefaultClassNames();

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      captionLayout={captionLayout}
      className={cn(
        'bg-popover text-popover-foreground group/calendar p-3 [--cell-size:2rem]',
        className,
      )}
      classNames={{
        root: cn('w-fit', defaultClassNames.root),
        months: cn('relative flex flex-col gap-4 md:flex-row', defaultClassNames.months),
        month: cn('flex w-full flex-col gap-3', defaultClassNames.month),
        nav: cn(
          'absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1',
          defaultClassNames.nav,
        ),
        button_previous: cn(
          buttonVariants({ variant: 'outline', size: 'icon-xs' }),
          'size-7 rounded-[4px] bg-transparent p-0 opacity-80 hover:opacity-100 select-none aria-disabled:opacity-40',
          defaultClassNames.button_previous,
        ),
        button_next: cn(
          buttonVariants({ variant: 'outline', size: 'icon-xs' }),
          'size-7 rounded-[4px] bg-transparent p-0 opacity-80 hover:opacity-100 select-none aria-disabled:opacity-40',
          defaultClassNames.button_next,
        ),
        month_caption: cn(
          'flex h-7 w-full items-center justify-center px-8',
          defaultClassNames.month_caption,
        ),
        caption_label: cn(
          'text-xs font-semibold tracking-tight select-none',
          defaultClassNames.caption_label,
        ),
        dropdowns: cn(
          'flex h-7 w-full items-center justify-center gap-1.5 text-xs font-medium',
          defaultClassNames.dropdowns,
        ),
        dropdown_root: cn(
          'relative rounded-[4px] border border-input shadow-2xs',
          defaultClassNames.dropdown_root,
        ),
        dropdown: cn('absolute inset-0 bg-popover opacity-0', defaultClassNames.dropdown),
        month_grid: cn('w-full border-collapse', defaultClassNames.month_grid),
        weekdays: cn('flex', defaultClassNames.weekdays),
        weekday: cn(
          'w-(--cell-size) flex-1 rounded-[4px] text-[11px] font-medium text-muted-foreground select-none text-center py-1',
          defaultClassNames.weekday,
        ),
        weeks: cn('flex flex-col gap-0.5', defaultClassNames.weeks),
        week: cn('flex w-full', defaultClassNames.week),
        day: cn(
          'relative size-(--cell-size) flex-1 p-0 text-center text-xs select-none [&:first-child[data-selected=true]_button]:rounded-l-[4px] [&:last-child[data-selected=true]_button]:rounded-r-[4px]',
          defaultClassNames.day,
        ),
        day_button: cn(
          buttonVariants({ variant: 'ghost', size: 'icon' }),
          'size-(--cell-size) rounded-[4px] p-0 font-mono text-xs font-normal tabular-nums text-foreground hover:bg-accent hover:text-accent-foreground aria-selected:opacity-100',
          defaultClassNames.day_button,
        ),
        today: cn(
          'rounded-[4px] bg-accent text-accent-foreground font-semibold',
          defaultClassNames.today,
        ),
        selected: cn(
          '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary [&>button]:hover:text-primary-foreground [&>button]:font-semibold',
          defaultClassNames.selected,
        ),
        outside: cn(
          'text-muted-foreground opacity-45 aria-selected:opacity-70',
          defaultClassNames.outside,
        ),
        disabled: cn('text-muted-foreground opacity-40', defaultClassNames.disabled),
        range_start: cn('rounded-l-[4px] bg-accent', defaultClassNames.range_start),
        range_middle: cn('rounded-none bg-accent/60', defaultClassNames.range_middle),
        range_end: cn('rounded-r-[4px] bg-accent', defaultClassNames.range_end),
        hidden: cn('invisible', defaultClassNames.hidden),
        ...classNames,
      }}
      components={{
        Chevron: CalendarChevron,
      }}
      {...props}
    />
  );
}

export { Calendar };
