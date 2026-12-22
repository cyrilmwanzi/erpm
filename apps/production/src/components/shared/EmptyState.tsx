import type { LucideIcon } from "lucide-react";
import { SearchX } from "lucide-react";
import { Button } from "@/src/components/ui/button";

export function EmptyState({
  icon: Icon = SearchX,
  title = "No matching records",
  description = "Try clearing your search or adjusting the active status filter.",
  actionLabel,
  onAction,
}: {
  icon?: LucideIcon;
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 px-4 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-[6px] border border-border bg-surface-container text-muted-foreground">
        <Icon className="h-5 w-5" />
      </div>
      <div className="font-display text-sm font-semibold text-foreground">{title}</div>
      <p className="text-xs text-muted-foreground max-w-xs">{description}</p>
      {actionLabel && onAction && (
        <Button variant="outline" size="sm" onClick={onAction} className="mt-1">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
