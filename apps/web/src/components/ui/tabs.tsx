'use client';

import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import type * as React from 'react';

function Tabs({ className, orientation = 'horizontal', ...props }: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      orientation={orientation}
      data-orientation={orientation}
      className={cn(
        'group/tabs flex gap-2',
        orientation === 'vertical' ? 'flex-row' : 'flex-col',
        className,
      )}
      {...props}
    />
  );
}

const tabsListVariants = cva(
  'group/tabs-list flex w-fit max-w-full items-center text-muted-foreground group-data-[orientation=vertical]/tabs:h-fit group-data-[orientation=vertical]/tabs:flex-col',
  {
    variants: {
      variant: {
        default:
          'inline-flex gap-0.5 overflow-x-auto rounded-[4px] border border-border bg-surface-subtle p-0.5',
        line: 'w-full gap-6 overflow-x-auto rounded-none border-b border-border bg-transparent p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

function TabsList({
  className,
  variant = 'default',
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "group/tab relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap text-xs font-medium transition-colors select-none group-data-[orientation=vertical]/tabs:w-full group-data-[orientation=vertical]/tabs:justify-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
        // Segmented control variant (default)
        'group-data-[variant=default]/tabs-list:rounded-[3px] group-data-[variant=default]/tabs-list:border group-data-[variant=default]/tabs-list:border-transparent group-data-[variant=default]/tabs-list:px-2.5 group-data-[variant=default]/tabs-list:py-1 group-data-[variant=default]/tabs-list:text-muted-foreground group-data-[variant=default]/tabs-list:hover:text-foreground',
        'group-data-[variant=default]/tabs-list:data-[active]:border-border group-data-[variant=default]/tabs-list:data-[active]:bg-card group-data-[variant=default]/tabs-list:data-[active]:font-semibold group-data-[variant=default]/tabs-list:data-[active]:text-foreground group-data-[variant=default]/tabs-list:data-[active]:shadow-2xs',
        'group-data-[variant=default]/tabs-list:aria-selected:border-border group-data-[variant=default]/tabs-list:aria-selected:bg-card group-data-[variant=default]/tabs-list:aria-selected:font-semibold group-data-[variant=default]/tabs-list:aria-selected:text-foreground',
        // Underline variant (line)
        'group-data-[variant=line]/tabs-list:rounded-none group-data-[variant=line]/tabs-list:border-0 group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:px-0.5 group-data-[variant=line]/tabs-list:py-3 group-data-[variant=line]/tabs-list:text-muted-foreground group-data-[variant=line]/tabs-list:hover:text-foreground',
        'group-data-[variant=line]/tabs-list:data-[active]:font-semibold group-data-[variant=line]/tabs-list:data-[active]:text-primary dark:group-data-[variant=line]/tabs-list:data-[active]:text-foreground',
        'group-data-[variant=line]/tabs-list:aria-selected:font-semibold group-data-[variant=line]/tabs-list:aria-selected:text-primary dark:group-data-[variant=line]/tabs-list:aria-selected:text-foreground',
        // Flush 2px underline indicator inside trigger bounds so overflow-x-auto never clips it
        'after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-transparent after:opacity-0 after:transition-all',
        'group-data-[variant=line]/tabs-list:data-[active]:after:bg-primary group-data-[variant=line]/tabs-list:data-[active]:after:opacity-100',
        'group-data-[variant=line]/tabs-list:aria-selected:after:bg-primary group-data-[variant=line]/tabs-list:aria-selected:after:opacity-100',
        className,
      )}
      {...props}
    />
  );
}

function TabBadge({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="tab-badge"
      className={cn(
        'inline-flex items-center justify-center rounded-[3px] px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium tabular-nums transition-colors',
        'bg-surface-elevated text-muted-foreground',
        'group-aria-selected/tab:bg-secondary group-aria-selected/tab:text-primary',
        'dark:group-aria-selected/tab:bg-primary dark:group-aria-selected/tab:text-primary-foreground',
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn('w-full min-w-0 flex-1 text-sm outline-none', className)}
      {...props}
    />
  );
}

export { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger, tabsListVariants };
