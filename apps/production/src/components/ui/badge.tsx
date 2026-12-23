import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/src/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide font-mono",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary-container text-secondary-foreground",
        outline: "border-border bg-card text-muted-foreground",
        success: "border-success/20 bg-success-bg text-success-fg",
        warning: "border-warning/20 bg-warning-bg text-warning-fg",
        info: "border-info/20 bg-info-bg text-info-fg",
        destructive: "border-destructive/20 bg-destructive-bg text-destructive-fg",
        tertiary: "border-tertiary/20 bg-tertiary-container text-tertiary-foreground",
        neutral: "border-border bg-surface-container text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
