import type * as React from 'react';
import { cn } from './utils';

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        'animate-pulse rounded-[4px] bg-[var(--surface-highest,var(--surface-elevated,var(--muted)))]',
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
