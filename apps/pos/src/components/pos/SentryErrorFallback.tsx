import { RotateCcw } from 'lucide-react';
import { Button } from '@/src/components/ui/button';

interface SentryErrorFallbackProps {
  error: unknown;
  resetError: () => void;
}

export function SentryErrorFallback({ error, resetError }: SentryErrorFallbackProps) {
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'An unexpected terminal interface error occurred.';

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-card border border-border rounded-md p-6 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-muted-foreground">Scace POS Terminal Recovery</p>
          <h1 className="font-display text-xl font-semibold text-foreground">
            Display Session Interrupted
          </h1>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          Your register shift and local transactions remain safely stored. Reset the view to
          continue operating the terminal.
        </p>

        <div className="rounded border border-border bg-surface-low px-3 py-2 text-xs font-mono-tabular text-foreground break-words">
          {message}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={() => window.location.reload()}>
            Reload App
          </Button>
          <Button type="button" size="sm" onClick={resetError}>
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Resume Terminal</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
