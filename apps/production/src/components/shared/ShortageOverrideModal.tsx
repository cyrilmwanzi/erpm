import { useState } from "react";
import { AlertTriangle, Lock, ShieldAlert } from "lucide-react";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Label } from "@/src/components/ui/label";
import { Textarea } from "@/src/components/ui/textarea";
import type { MaterialRequirement } from "@/src/lib/materialCheck";

interface ShortageOverrideModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  targetLabel: string;
  shortRequirements: MaterialRequirement[];
  canOverride: boolean;
  roleLabel: string;
  onConfirmOverride: (reason: string) => void;
  onOpenShortages: () => void;
}

export function ShortageOverrideModal({
  open,
  onOpenChange,
  title,
  targetLabel,
  shortRequirements,
  canOverride,
  roleLabel,
  onConfirmOverride,
  onOpenShortages,
}: ShortageOverrideModalProps) {
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();
  const valid = trimmed.length >= 5;

  const handleClose = (next: boolean) => {
    if (!next) setReason("");
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive-fg">
            {canOverride ? (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            ) : (
              <Lock className="h-4 w-4 shrink-0" />
            )}
            {title}
          </DialogTitle>
          <DialogDescription>
            {canOverride
              ? `Raw material shortages were detected for ${targetLabel}. As a Supervisor, you may override with a mandatory reason note that will be recorded in the batch audit log.`
              : `Launch blocked for ${targetLabel}. Your current role (${roleLabel}) cannot override raw material shortfalls. Receive stock on the Shortage Board or switch to a Production Supervisor account.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="rounded-[6px] border border-destructive/30 bg-destructive-bg/50 p-2.5 space-y-1.5 max-h-48 overflow-y-auto">
            {shortRequirements.map((req) => (
              <div
                key={req.key}
                className="flex items-center justify-between gap-2 rounded-[4px] bg-card px-2.5 py-1.5 text-xs border border-border/70"
              >
                <div className="min-w-0">
                  <div className="font-medium text-foreground truncate">{req.name}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">
                    Need {req.requiredQty} {req.unit} · Avail {req.availableQty} {req.unit}
                    {req.matchedLotId ? ` · ${req.matchedLotId}` : ""}
                  </div>
                </div>
                <Badge variant="destructive" className="shrink-0 font-mono">
                  {req.status === "QUARANTINE_ONLY"
                    ? "QUARANTINED"
                    : req.status === "MISSING_LOT"
                      ? "NO LOT"
                      : `-${req.deficitQty} ${req.unit}`}
                </Badge>
              </div>
            ))}
          </div>

          {canOverride ? (
            <div className="space-y-1.5">
              <Label htmlFor="override-reason" className="text-xs font-medium">
                Supervisor Override Reason (required)
              </Label>
              <Textarea
                id="override-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Alternate incoming shipment verified at receiving dock; split run authorized..."
                rows={3}
                className="text-xs"
              />
              {!valid && reason.length > 0 && (
                <p className="text-[11px] text-destructive-fg">
                  Enter at least 5 characters explaining why this short batch is authorized.
                </p>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-[6px] border border-warning/40 bg-warning-bg/60 px-3 py-2 text-[11px] text-warning-fg">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Only a <strong>Production Supervisor</strong> can authorize a shortage override. Alternatively, adjust lot inventory on the Shortage Board and retry.
              </span>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              handleClose(false);
              onOpenShortages();
            }}
          >
            Open Shortage Board
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={() => handleClose(false)}>
              Cancel
            </Button>
            {canOverride && (
              <Button
                type="button"
                variant="destructive"
                disabled={!valid}
                onClick={() => {
                  onConfirmOverride(trimmed);
                  setReason("");
                  onOpenChange(false);
                }}
              >
                Authorize Override &amp; Proceed
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
