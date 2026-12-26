import { Button } from '@scace/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import { Download, Loader2, RefreshCw } from 'lucide-react';
import { DOCUMENT_TEMPLATE_OPTIONS, type DocumentTemplateId } from '@/lib/document-templates';
import { cn } from '@/lib/utils';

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
  template?: DocumentTemplateId;
  defaultTemplate?: DocumentTemplateId;
  onTemplateChange?: (next: DocumentTemplateId) => void;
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
  template,
  defaultTemplate,
  onTemplateChange,
}: HtmlDocumentPreviewDialogProps) {
  const activeTemplate = template ?? defaultTemplate ?? 'classic';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-5xl h-[88vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 py-3.5 border-b border-border flex-col sm:flex-row sm:items-center justify-between gap-3 space-y-0">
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
          <div className="flex flex-wrap items-center gap-2 shrink-0 sm:mr-6">
            {onTemplateChange ? (
              <div
                className="inline-flex items-center rounded-[4px] border border-border bg-muted/40 p-0.5 shrink-0"
                role="tablist"
                aria-label="Document template"
              >
                {DOCUMENT_TEMPLATE_OPTIONS.map((opt) => {
                  const selected = activeTemplate === opt.id;
                  const isDefault = defaultTemplate === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      disabled={loading || downloadingPdf}
                      onClick={() => {
                        if (!selected) {
                          onTemplateChange(opt.id);
                        }
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-[3px] px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors',
                        selected
                          ? 'bg-card text-foreground shadow-xs border border-border'
                          : 'text-muted-foreground hover:text-foreground',
                        (loading || downloadingPdf) && 'opacity-60 cursor-not-allowed',
                      )}
                      title={isDefault ? `${opt.label} (Organization default)` : opt.label}
                    >
                      <span>{opt.label}</span>
                      {isDefault ? (
                        <span
                          className="size-1.5 rounded-full bg-primary shrink-0"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
            {onDownloadPdf ? (
              <Button
                size="sm"
                className="rounded-[4px] h-8 gap-1.5 text-xs whitespace-nowrap shrink-0"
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
          </div>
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
