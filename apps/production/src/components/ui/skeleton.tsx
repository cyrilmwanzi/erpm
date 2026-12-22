import { cn } from "@/src/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("animate-pulse rounded-[4px] bg-surface-highest", className)} {...props} />;
}

export { Skeleton };
