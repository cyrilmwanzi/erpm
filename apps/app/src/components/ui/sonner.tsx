import { CircleCheck, Info, Loader2, OctagonX, TriangleAlert } from 'lucide-react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { useTheme } from '@/lib/theme';

function Toaster({ ...props }: ToasterProps) {
  const { resolvedTheme } = useTheme();

  return (
    <Sonner
      theme={resolvedTheme}
      className="toaster group"
      icons={{
        success: <CircleCheck className="size-4 text-status-success-fg" />,
        info: <Info className="size-4 text-status-info-fg" />,
        warning: <TriangleAlert className="size-4 text-status-warning-fg" />,
        error: <OctagonX className="size-4 text-status-error-fg" />,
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
