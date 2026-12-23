import { CircleCheck, Info, Loader2, OctagonX, TriangleAlert } from 'lucide-react';
import type * as React from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

function Toaster({ theme = 'system', ...props }: ToasterProps) {
  return (
    <Sonner
      theme={theme}
      className="toaster group"
      icons={{
        success: <CircleCheck className="size-4 text-[var(--status-success-fg,var(--success-fg,currentColor))]" />,
        info: <Info className="size-4 text-[var(--status-info-fg,var(--info-fg,currentColor))]" />,
        warning: <TriangleAlert className="size-4 text-[var(--status-warning-fg,var(--warning-fg,currentColor))]" />,
        error: <OctagonX className="size-4 text-[var(--status-error-fg,var(--destructive,currentColor))]" />,
        loading: <Loader2 className="size-4 animate-spin text-muted-foreground" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            'group toast bg-popover text-popover-foreground border border-border rounded-[6px] shadow-md font-sans text-xs',
          title: 'font-semibold text-xs text-foreground',
          description: 'text-[11px] text-muted-foreground',
          actionButton: 'bg-primary text-primary-foreground rounded-[4px] text-xs font-medium',
          cancelButton: 'bg-muted text-muted-foreground rounded-[4px] text-xs font-medium',
          closeButton:
            'bg-popover text-muted-foreground border-border hover:bg-muted hover:text-foreground',
        },
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': '6px',
        } as React.CSSProperties
      }
      {...props}
    />
  );
}

export { Toaster };
