import { Badge } from "@/src/components/ui/badge";
import type { StatusTone } from "@/src/types/scace";

const STATUS_MAP: Record<string, StatusTone> = {
  // Positive
  RELEASED: "success",
  APPROVED: "success",
  READY: "success",
  READY_TO_SHIP: "success",
  READY_TO_LOAD: "success",
  QA_RELEASED: "success",
  AVAILABLE: "success",
  OK: "success",
  DONE: "success",
  COMPLETED: "success",
  LOADED: "success",
  DELIVERED: "success",
  IN_SPEC: "success",
  VERIFIED: "success",
  // Active / Info
  IN_PRODUCTION: "info",
  IN_PROGRESS: "info",
  IN_OVEN: "info",
  BAKING: "info",
  PROOFING: "info",
  ACTIVE: "info",
  RUNNING: "info",
  PICKED_UP: "info",
  DISPATCHED: "info",
  LOADING: "info",
  // Warning / Hold
  QC_HOLD: "warning",
  QA_HOLD: "warning",
  QA_PENDING: "warning",
  USE_FIRST: "warning",
  IN_REVIEW: "warning",
  PENDING: "warning",
  PENDING_REVIEW: "warning",
  EXPIRING: "warning",
  LOW: "warning",
  LOW_STOCK: "warning",
  AGED: "warning",
  HIGH: "warning",
  REWORK: "warning",
  PREHEATING: "warning",
  STAGING: "warning",
  PAUSED: "warning",
  // Critical / Error
  REJECTED: "destructive",
  CANCELLED: "destructive",
  CRITICAL: "destructive",
  RUSH: "destructive",
  NEEDS_PRODUCTION: "tertiary",
  QUARANTINE: "destructive",
  HOLD: "destructive",
  // Neutral / Secondary
  SCHEDULED: "secondary",
  QUEUED: "secondary",
  NOT_QUEUED: "neutral",
  RESERVED: "secondary",
  ISSUED: "secondary",
  CONSUMED: "neutral",
  MIXING: "secondary",
  PACKING: "secondary",
  NORMAL: "neutral",
  DRAFT: "neutral",
  IDLE: "neutral",
  SANITATION: "neutral",
  ARCHIVED: "neutral",
};

export function StatusBadge({ status, tone, className }: { status: string; tone?: StatusTone; className?: string }) {
  const resolvedTone = tone ?? STATUS_MAP[status.toUpperCase()] ?? "neutral";
  return (
    <Badge variant={resolvedTone} className={className}>
      {status.replace(/_/g, " ")}
    </Badge>
  );
}
