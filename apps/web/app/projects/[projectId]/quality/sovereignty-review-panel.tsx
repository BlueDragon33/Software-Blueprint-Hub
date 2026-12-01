"use client";
import { useActionState } from "react";
import type { HubSovereigntyReviewPacket } from "@blueprint-os/application";
import { recordSovereigntyDeferralAction } from "./recorder-actions";

export function SovereigntyReviewPanel({ packet }: { readonly packet: HubSovereigntyReviewPacket }) {
  const [result, action, pending] = useActionState(recordSovereigntyDeferralAction, { ok: false, message: "" });
  return (
    <details className="canonical-disclosure quality-disclosure">
      <summary>Dependency sovereignty — six-requirement human review <span>Acceptance blocked</span></summary>
      <div className="canonical-disclosure-body">
        <p>Historical/fixture evidence only where indicated. All six dispositions are open; this packet cannot approve the gate or release.</p>
        <p>Runtime build: {packet.runtimeRevision} · Gate version: {packet.gateVersion}</p>
        <p>Evidence basis: {packet.basisRevision} · Packet digest: {packet.packetDigest}</p>
        <ul>{packet.rows.map(row => <li key={row.requirement}>
          <strong>{row.requirement} — OPEN</strong>
          <p>{row.observed} · <a href={row.source}>Source and limitations</a></p>
          <p>Missing: {row.missing}</p>
        </li>)}</ul>
        <p>{packet.linkedEvidence.length} linked canonical records in this exact packet. Source/revision is not proof of acceptance.</p>
        <form action={action} className="workspace-empty-inline">
          <input type="hidden" name="version" value={packet.gateVersion} />
          <input type="hidden" name="packetDigest" value={packet.packetDigest} />
          <input type="hidden" name="decision" value="defer" />
          <label><input type="checkbox" name="confirm" required disabled={pending} /> I reviewed this exact incomplete packet and defer acceptance.</label>
          <button type="submit" disabled={pending}>{pending ? "Recording…" : "Record review deferral"}</button>
          {result.message ? <p role="status">{result.message}</p> : null}
        </form>
      </div>
    </details>
  );
}
