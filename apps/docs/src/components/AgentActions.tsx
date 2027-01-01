import { Check, Copy, ExternalLink, Sparkles } from "lucide-react";
import { useState } from "react";
import { buildAgentPrompt } from "../lib/markdown.js";
import { resolveDocsSiteUrl } from "../lib/runtime-config.js";

interface AgentActionsProps {
  title: string;
  markdownPath: string;
  kind: "guide" | "api-namespace" | "api-index";
  getMarkdown: () => string;
}

export function AgentActions({
  title,
  markdownPath,
  kind,
  getMarkdown,
}: AgentActionsProps) {
  const [copiedState, setCopiedState] = useState<"idle" | "md" | "prompt">("idle");

  const copyText = async (value: string, mode: "md" | "prompt") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedState(mode);
      window.setTimeout(() => setCopiedState("idle"), 1800);
    } catch {
      setCopiedState("idle");
    }
  };

  const handleCopyMarkdown = () => {
    void copyText(getMarkdown(), "md");
  };

  const handleCopyPrompt = () => {
    const docsUrl = resolveDocsSiteUrl().replace(/\/+$/, "");
    const prompt = buildAgentPrompt({
      title,
      markdownUrl: `${docsUrl}${markdownPath}`,
      docsUrl,
      kind,
    });
    void copyText(prompt, "prompt");
  };

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleCopyMarkdown}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--docs-border)] bg-[var(--docs-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--docs-text-secondary)] transition-colors hover:border-[var(--docs-accent)] hover:text-[var(--docs-text)]"
      >
        {copiedState === "md" ? (
          <Check className="h-3.5 w-3.5 text-emerald-500" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
        <span>{copiedState === "md" ? "Copied .md" : "Copy Markdown"}</span>
      </button>

      <button
        type="button"
        onClick={handleCopyPrompt}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--docs-border)] bg-[var(--docs-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--docs-text-secondary)] transition-colors hover:border-[var(--docs-accent)] hover:text-[var(--docs-text)]"
      >
        {copiedState === "prompt" ? (
          <Check className="h-3.5 w-3.5 text-emerald-500" />
        ) : (
          <Sparkles className="h-3.5 w-3.5 text-[var(--docs-accent)]" />
        )}
        <span>{copiedState === "prompt" ? "Prompt Copied" : "Copy Agent Prompt"}</span>
      </button>

      <a
        href={markdownPath}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--docs-border)] bg-[var(--docs-surface)] px-2.5 py-1.5 font-mono text-xs font-medium text-[var(--docs-text-secondary)] transition-colors hover:border-[var(--docs-accent)] hover:text-[var(--docs-text)]"
      >
        <span>View .md</span>
        <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}
