import { Button, buttonVariants } from '@scace/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@scace/ui/dialog';
import { Label } from '@scace/ui/label';
import { createFileRoute } from '@tanstack/react-router';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Maximize2,
  Monitor,
  RotateCcw,
  Sparkles,
  Tablet,
} from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';

export const Route = createFileRoute('/pos-demo')({
  component: PosDemoPage,
});

type ViewportMode = 'fullscreen' | 'desktop' | 'tablet';
type DemoScenario = 'retail_items' | 'empty';
type SnippetTab = 'html' | 'react' | 'url';

function PosDemoPage() {
  const [viewport, setViewport] = React.useState<ViewportMode>('fullscreen');
  const [scenario, setScenario] = React.useState<DemoScenario>('retail_items');
  const [frameKey, setFrameKey] = React.useState(0);
  const [embedOpen, setEmbedOpen] = React.useState(false);
  const [snippetTab, setSnippetTab] = React.useState<SnippetTab>('html');
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [origin, setOrigin] = React.useState('https://app.scace.io');

  React.useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const demoSrc =
    scenario === 'empty'
      ? '/pos/?demo=true&embedded=true&scenario=empty'
      : '/pos/?demo=true&embedded=true';
  const standaloneHref =
    scenario === 'empty' ? '/pos/?demo=true&scenario=empty' : '/pos/?demo=true';
  const absoluteEmbedUrl = `${origin}${demoSrc}`;
  const absoluteStandaloneUrl = `${origin}${standaloneHref}`;

  const htmlSnippet = `<iframe\n  src="${absoluteEmbedUrl}"\n  title="Scace POS Interactive Demo"\n  style="width:100%;height:760px;border:1px solid #e5e7eb;border-radius:8px;background:#fff;"\n  loading="lazy"\n  allow="clipboard-write"\n></iframe>`;

  const reactSnippet = `export function ScacePosDemo() {\n  return (\n    <iframe\n      src="${absoluteEmbedUrl}"\n      title="Scace POS Interactive Demo"\n      className="w-full h-[760px] rounded-lg border border-neutral-200 bg-white"\n      loading="lazy"\n      allow="clipboard-write"\n    />\n  );\n}`;

  const copyText = (text: string, key: string, label: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    toast.success(`${label} copied to clipboard`);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  const frameWrapperClass =
    viewport === 'fullscreen'
      ? 'w-full h-full'
      : viewport === 'desktop'
        ? 'w-full max-w-[1280px] h-full rounded-sm border border-border shadow-lg overflow-hidden bg-background'
        : 'w-full max-w-[900px] h-full rounded-sm border border-border shadow-lg overflow-hidden bg-background';

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-muted/40 text-foreground">
      <header className="shrink-0 h-12 px-4 border-b border-border bg-background flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="size-7 rounded-sm bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <Sparkles className="size-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-xs font-semibold tracking-tight truncate">
                Scace POS Interactive Demo
              </h1>
              <span className="hidden sm:inline-block text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded-sm border border-border bg-muted text-muted-foreground">
                Sandbox
              </span>
            </div>
            <p className="hidden md:block text-[11px] text-muted-foreground truncate">
              Clickable offline register — try Cash, Split Tender, M-Pesa STK simulation, Z-Reports
              &amp; promo code <span className="font-mono font-medium text-foreground">DEMO10</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden lg:flex items-center border border-border rounded-sm p-0.5 bg-muted/40">
            <button
              type="button"
              onClick={() => setScenario('retail_items')}
              className={`px-2 py-1 text-[10px] font-medium rounded-sm transition-colors ${
                scenario === 'retail_items'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Preloaded Cart
            </button>
            <button
              type="button"
              onClick={() => setScenario('empty')}
              className={`px-2 py-1 text-[10px] font-medium rounded-sm transition-colors ${
                scenario === 'empty'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Empty Cart
            </button>
          </div>

          <div className="hidden sm:flex items-center border border-border rounded-sm p-0.5 bg-muted/40">
            <button
              type="button"
              onClick={() => setViewport('fullscreen')}
              title="Fullscreen"
              className={`p-1 rounded-sm transition-colors ${
                viewport === 'fullscreen'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Maximize2 className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              title="Desktop Frame (1280px)"
              className={`p-1 rounded-sm transition-colors ${
                viewport === 'desktop'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Monitor className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport('tablet')}
              title="Tablet Frame (900px)"
              className={`p-1 rounded-sm transition-colors ${
                viewport === 'tablet'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Tablet className="size-3.5" />
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-[11px] gap-1"
            onClick={() => setFrameKey((k) => k + 1)}
          >
            <RotateCcw className="size-3" />
            <span className="hidden sm:inline">Reset</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-[11px] gap-1"
            onClick={() => setEmbedOpen(true)}
          >
            <Code2 className="size-3" />
            <span>Embed Code</span>
          </Button>

          <a
            href={standaloneHref}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ size: 'sm', className: 'h-7 px-2.5 text-[11px] gap-1' })}
          >
            <ExternalLink className="size-3" />
            <span className="hidden md:inline">Standalone</span>
          </a>
        </div>
      </header>

      <main
        className={`flex-1 min-h-0 w-full flex items-center justify-center ${
          viewport === 'fullscreen' ? 'p-0' : 'p-4'
        }`}
      >
        <div className={frameWrapperClass}>
          <iframe
            key={`${scenario}-${frameKey}`}
            src={demoSrc}
            title="Scace POS Interactive Demo"
            className="w-full h-full border-0 bg-background"
            allow="clipboard-write"
          />
        </div>
      </main>

      <Dialog open={embedOpen} onOpenChange={setEmbedOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm">
              <Code2 className="size-4 text-primary" />
              Add This POS Demo to Your Marketing Site
            </DialogTitle>
            <DialogDescription className="text-xs">
              Embed the live, offline-ready Scace POS sandbox anywhere using an iframe — no user
              login or backend credentials required.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-center gap-1 border-b border-border">
              {(
                [
                  { id: 'html', label: 'HTML iFrame' },
                  { id: 'react', label: 'React / Next.js' },
                  { id: 'url', label: 'Direct Links' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSnippetTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors ${
                    snippetTab === tab.id
                      ? 'border-primary text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {snippetTab === 'html' && (
              <div className="space-y-2">
                <Label className="text-[11px]">
                  Paste into Webflow, Framer, WordPress, or HTML
                </Label>
                <pre className="rounded-sm border border-border bg-muted/60 p-3 text-[11px] font-mono overflow-x-auto leading-relaxed">
                  {htmlSnippet}
                </pre>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 text-xs gap-1.5"
                    onClick={() => copyText(htmlSnippet, 'html', 'HTML embed snippet')}
                  >
                    {copiedKey === 'html' ? (
                      <Check className="size-3.5" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                    {copiedKey === 'html' ? 'Copied' : 'Copy HTML'}
                  </Button>
                </div>
              </div>
            )}

            {snippetTab === 'react' && (
              <div className="space-y-2">
                <Label className="text-[11px]">Drop-in React / Next.js component</Label>
                <pre className="rounded-sm border border-border bg-muted/60 p-3 text-[11px] font-mono overflow-x-auto leading-relaxed">
                  {reactSnippet}
                </pre>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 text-xs gap-1.5"
                    onClick={() => copyText(reactSnippet, 'react', 'React component')}
                  >
                    {copiedKey === 'react' ? (
                      <Check className="size-3.5" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                    {copiedKey === 'react' ? 'Copied' : 'Copy JSX'}
                  </Button>
                </div>
              </div>
            )}

            {snippetTab === 'url' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-[11px]">Embedded iframe URL (banner hidden)</Label>
                  <div className="flex items-center gap-2 rounded-sm border border-border bg-muted/50 px-2.5 py-1.5 text-[11px] font-mono">
                    <span className="truncate flex-1">{absoluteEmbedUrl}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[10px]"
                      onClick={() => copyText(absoluteEmbedUrl, 'embed-url', 'Embed URL')}
                    >
                      {copiedKey === 'embed-url' ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Standalone link (with sandbox toolbar)</Label>
                  <div className="flex items-center gap-2 rounded-sm border border-border bg-muted/50 px-2.5 py-1.5 text-[11px] font-mono">
                    <span className="truncate flex-1">{absoluteStandaloneUrl}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[10px]"
                      onClick={() =>
                        copyText(absoluteStandaloneUrl, 'standalone-url', 'Standalone URL')
                      }
                    >
                      {copiedKey === 'standalone-url' ? 'Copied' : 'Copy'}
                    </Button>
                  </div>
                </div>
                <div className="rounded-sm border border-border bg-muted/30 p-2.5 text-[11px] text-muted-foreground space-y-1">
                  <p className="font-medium text-foreground">Supported Query Parameters</p>
                  <p>
                    <code className="font-mono text-foreground">?demo=true</code> — Launch sandbox
                    with sample catalog &amp; preloaded cart.
                  </p>
                  <p>
                    <code className="font-mono text-foreground">&amp;embedded=true</code> — Hide the
                    top sandbox toolbar for seamless embeds.
                  </p>
                  <p>
                    <code className="font-mono text-foreground">&amp;scenario=empty</code> — Start
                    with an empty cart instead of sample items.
                  </p>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setEmbedOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
