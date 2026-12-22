import { ArrowLeft } from "lucide-react";
import { Button } from "@/src/components/ui/button";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  meta?: React.ReactNode;
  backLabel?: string;
  onBack?: () => void;
  actions?: React.ReactNode;
}

export function PageHeader({ title, subtitle, meta, backLabel, onBack, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-2 pb-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex flex-col gap-1">
        {onBack && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="w-fit -ml-2 h-6 px-2 text-[11px] text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="h-3 w-3" />
            {backLabel ?? "Back"}
          </Button>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-xl font-bold tracking-tight text-foreground">{title}</h1>
          {meta}
        </div>
        {subtitle && <p className="text-xs text-muted-foreground max-w-2xl">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
