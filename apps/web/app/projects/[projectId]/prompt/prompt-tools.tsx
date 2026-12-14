"use client";

import type { PromptProjection } from "@blueprint-os/contracts";
import { ActionGroup } from "@blueprint-os/ui";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { regeneratePromptAction, readCurrentPromptForHandoffAction } from "./actions";

interface PromptToolsProps {
  readonly projectId: string;
  readonly projection: PromptProjection | null;
  readonly currentSourceRevision: string;
}

function exportFilename(projection: PromptProjection): string {
  const timestamp = projection.generatedAt
    .replaceAll(":", "-")
    .replaceAll(".", "-");
  return `blueprint-prompt-${timestamp}.md`;
}

export function PromptTools({
  projectId,
  projection,
  currentSourceRevision
}: PromptToolsProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [handoffPending, setHandoffPending] = useState(false);
  const stale = !!projection && projection.sourceRevision !== currentSourceRevision;
  const busy = pending || handoffPending;

  async function currentHandoff(): Promise<string | null> {
    if (!projection || stale) return null;
    const result = await readCurrentPromptForHandoffAction({projectId,projectionId:projection.id,sourceRevision:projection.sourceRevision,contentHash:projection.contentHash});
    if (!result.ok) { setFeedback(result.message); router.refresh(); return null; }
    return result.content;
  }

  async function copyPrompt(): Promise<void> {
    if (!projection || stale || busy) return;
    setHandoffPending(true);
    try {
      const content = await currentHandoff();
      if (content === null) return;
      await navigator.clipboard.writeText(content);
      setFeedback("Prompt copied to clipboard.");
    } catch {
      setFeedback("Clipboard or source verification unavailable. Refresh and try again.");
    } finally { setHandoffPending(false); }
  }

  async function exportPrompt(): Promise<void> {
    if (!projection || stale || busy) return;
    setHandoffPending(true);
    try {
    const content = await currentHandoff();
    if (content === null) return;
    const blob = new Blob([content], {
      type: "text/markdown;charset=utf-8"
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = exportFilename(projection);
    anchor.click();
    URL.revokeObjectURL(url);
    setFeedback("Prompt exported as Markdown.");
    } catch { setFeedback("Export or source verification unavailable."); }
    finally { setHandoffPending(false); }
  }

  function regenerate(): void {
    setFeedback(null);
    startTransition(async () => {
      const result = await regeneratePromptAction(projectId);
      if (!result.ok) {
        setFeedback(result.message);
        return;
      }
      setFeedback("New Prompt Projection snapshot recorded.");
      router.refresh();
    });
  }

  return (
    <ActionGroup className="prompt-workspace-tools">
      <button
        type="button"
        className="primary-button"
        onClick={regenerate}
        disabled={busy}
      >
        {pending ? "Regenerating…" : projection ? "Regenerate" : "Generate prompt"}
      </button>
      <button
        type="button"
        className="secondary-button"
        onClick={copyPrompt}
        disabled={!projection || stale || busy}
      >
        Copy
      </button>
      <button
        type="button"
        className="secondary-button"
        onClick={exportPrompt}
        disabled={!projection || stale || busy}
      >
        Export .md
      </button>
      {stale ? <span role="status">Source changed. Regenerate before copying or exporting.</span> : null}
      {feedback ? (
        <span className="prompt-tool-feedback" role="status">{feedback}</span>
      ) : null}
    </ActionGroup>
  );
}
