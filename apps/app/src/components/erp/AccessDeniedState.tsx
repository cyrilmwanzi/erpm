import { Link } from '@tanstack/react-router';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function AccessDeniedState({
  title = 'Access Restricted',
  description = 'Your current workspace role or token scope does not include permission to view or modify this area.',
  requiredRoleHint,
}: {
  title?: string;
  description?: string;
  requiredRoleHint?: string;
}) {
  return (
    <div className="max-w-lg mx-auto my-12 rounded-[6px] border border-border bg-card p-6 flex flex-col items-start gap-4">
      <div className="size-10 rounded-[6px] bg-status-error-bg border border-status-error/30 text-status-error-fg flex items-center justify-center">
        <ShieldAlert className="size-5" />
      </div>
      <div className="space-y-1.5">
        <h2 className="font-headline text-lg font-bold text-foreground">{title}</h2>
        <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
        {requiredRoleHint ? (
          <p className="text-[11px] font-mono text-muted-foreground pt-1">{requiredRoleHint}</p>
        ) : null}
      </div>
      <Button
        variant="outline"
        size="sm"
        className="rounded-[4px] gap-1.5 text-xs"
        render={<Link to="/" />}
      >
        <ArrowLeft className="size-3.5" />
        <span>Return to Dashboard</span>
      </Button>
    </div>
  );
}
