import { Download, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface HtmlDocumentPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  html: string | null;
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
  onDownloadPdf?: () => void;
  downloadingPdf?: boolean;
}

/**
 * Displays API-rendered invoice or receipt HTML inside a strictly sandboxed
 * iframe (no scripts, no same-origin access) to preserve branding without XSS risk.
 */
export function HtmlDocumentPreviewDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  html,
  loading,
  error,
  onRetry,
  onDownloadPdf,
  downloadingPdf = false,
}: HtmlDocumentPreviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 py-3.5 border-b border-border flex-row items-center justify-between gap-4 space-y-0">
          <div className="min-w-0">
            <DialogTitle className="font-headline text-base font-bold truncate">
              {title}
            </DialogTitle>
            {subtitle ? (
              <DialogDescription className="text-xs text-muted-foreground mt-0.5 truncate">
                {subtitle}
              </DialogDescription>
            ) : null}
          </div>
          {onDownloadPdf ? (
            <Button
              size="sm"
              className="rounded-[4px] h-8 gap-1.5 text-xs shrink-0 mr-6"
              onClick={onDownloadPdf}
              disabled={downloadingPdf || loading}
            >
              {downloadingPdf ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Download className="size-3.5" />
              )}
              <span>Download PDF</span>
            </Button>
          ) : null}
        </DialogHeader>

        <div className="flex-1 min-h-0 bg-muted/40 p-4 overflow-hidden flex flex-col">
          {loading ? (
            <div className="flex-1 flex items-center justify-center rounded-[6px] border border-border bg-card text-xs text-muted-foreground gap-2">
              <Loader2 className="size-4 animate-spin" />
              <span>Loading document preview...</span>
            </div>
          ) : error ? (
            <div className="flex-1 flex flex-col items-center justify-center rounded-[6px] border border-status-error/30 bg-status-error-bg p-6 text-center gap-3">
              <p className="text-xs text-status-error-fg max-w-md">{error}</p>
              {onRetry ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-[4px] h-8 gap-1.5 text-xs"
                  onClick={onRetry}
                >
                  <RefreshCw className="size-3.5" />
                  <span>Retry Preview</span>
                </Button>
              ) : null}
            </div>
          ) : html ? (
            <iframe
              sandbox=""
              srcDoc={html}
              title={title}
              className="flex-1 w-full rounded-[6px] border border-border bg-white"
            />
          ) : (
            <div className="flex-1 flex items-center justify-center rounded-[6px] border border-border bg-card text-xs text-muted-foreground">
              No preview content available.
            </div>
          )}
        </div>

        <DialogFooter className="px-5 py-3 border-t border-border bg-card sm:justify-between">
          <span className="text-[11px] text-muted-foreground self-center">
            Rendered in isolated sandbox preview. Use Download PDF for archival or printing.
          </span>
          <Button
            variant="outline"
            size="sm"
            className="rounded-[4px] h-8 text-xs"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
