import { cn } from '@/lib/utils';

export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'primary';

const TONE_CLASSES: Record<StatusTone, string> = {
  success: 'bg-status-success-bg text-status-success-fg border-status-success/25',
  warning: 'bg-status-warning-bg text-status-warning-fg border-status-warning/25',
  error: 'bg-status-error-bg text-status-error-fg border-status-error/25',
  info: 'bg-status-info-bg text-status-info-fg border-status-info/25',
  neutral: 'bg-surface-elevated text-muted-foreground border-border',
  primary: 'bg-secondary text-secondary-foreground border-primary/25',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  success: 'bg-status-success',
  warning: 'bg-status-warning',
  error: 'bg-status-error',
  info: 'bg-status-info',
  neutral: 'bg-muted-foreground',
  primary: 'bg-primary',
};

export function getToneForStatus(status: string): StatusTone {
  switch (status) {
    case 'In Stock':
    case 'Active':
    case 'Operational':
    case 'Fulfilled':
    case 'Completed':
    case 'Received':
    case 'Accepted':
    case 'Passed':
    case 'Released to Stock':
    case 'Credited':
    case 'Replaced':
    case 'Closed':
    case 'Confirmed':
    case 'Packed':
    case 'Label Printed':
    case 'Settled':
    case 'Verified':
    case 'Approved':
    case 'Paid':
    case 'Delivered':
    case 'Ready':
      return 'success';
    case 'Low Stock':
    case 'Pending':
    case 'Pending Review':
    case 'Under Review':
    case 'In Transit':
    case 'Partially Dispatched':
    case 'Partially Received':
    case 'Partially Accepted':
    case 'Partial':
    case 'QC In Progress':
    case 'Pending QC':
    case 'Medium':
    case 'In Progress':
    case 'Maintenance':
    case 'Ordered':
    case 'Submitted':
    case 'Near Full':
    case 'Awaiting Scan':
    case 'Open':
    case 'Expiring Soon':
    case 'On Leave':
    case 'Attempt Failed':
    case 'Rescheduled':
      return 'warning';
    case 'Out of Stock':
    case 'Overdue':
    case 'Discrepancy':
    case 'Blocked':
    case 'On Hold':
    case 'Cancelled':
    case 'Rejected':
    case 'Failed':
    case 'Quarantined':
    case 'Returned to Supplier':
    case 'Returned':
    case 'Scrapped':
    case 'Claimed':
    case 'High':
    case 'Urgent':
    case 'Suspended':
    case 'QA Hold':
    case 'Expired':
    case 'Void':
    case 'Voided':
      return 'error';
    case 'Processing':
    case 'Shipped':
    case 'Draft':
    case 'Issued':
    case 'Out for Delivery':
    case 'QC Completed':
    case 'To Do':
    case 'Invited':
    case 'Preboarding':
    case 'Receiving':
    case 'Picked':
    case 'Awaiting Due Date':
    case 'Leave':
      return 'info';
    case 'Primary':
      return 'primary';
    default:
      return 'neutral';
  }
}

export function StatusBadge({
  label,
  tone,
  showDot = true,
  className,
}: {
  label: string;
  tone?: StatusTone;
  showDot?: boolean;
  className?: string;
}) {
  const resolved = tone ?? getToneForStatus(label);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold leading-4 tracking-[0.02em] whitespace-nowrap tabular-nums',
        TONE_CLASSES[resolved],
        className,
      )}
    >
      {showDot ? (
        <span className={cn('size-1.5 shrink-0 rounded-full', DOT_CLASSES[resolved])} />
      ) : null}
      <span>{label}</span>
    </span>
  );
}
