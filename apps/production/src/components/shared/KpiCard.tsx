import { cn } from "@/src/lib/utils";
import { StatusBadge } from "@/src/components/shared/StatusBadge";

interface KpiCardProps {
  label: string;
  value: string | number;
  statusTag?: string;
  statusTone?: "success" | "warning" | "info" | "destructive" | "secondary" | "tertiary" | "neutral";
  subtext?: string;
  onClick?: () => void;
  className?: string;
}

export function KpiCard({ label, value, statusTag, statusTone, subtext, onClick, className }: KpiCardProps) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex flex-col justify-between gap-2 rounded-[6px] border border-border bg-card px-3.5 py-3 text-left transition-colors",
        onClick && "cursor-pointer hover:border-primary/50 hover:bg-background",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-medium text-muted-foreground leading-tight">{label}</span>
        {statusTag && <StatusBadge status={statusTag} tone={statusTone} />}
      </div>
      <div className="font-display text-2xl font-bold tracking-tight text-foreground tabular-nums leading-none">
        {value}
      </div>
      {subtext && <span className="text-[11px] text-muted-foreground truncate">{subtext}</span>}
    </Tag>
  );
}
