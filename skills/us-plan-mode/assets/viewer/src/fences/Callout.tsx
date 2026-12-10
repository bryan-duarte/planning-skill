import type { ReactNode } from "react";
import type { CalloutKind } from "../markdown/mdast";

const CALLOUT_LABELS: Record<CalloutKind, { title: string; icon: string }> = {
  note: { title: "Note", icon: "i" },
  warning: { title: "Watch out", icon: "!" },
  decision: { title: "Decision", icon: "◆" },
};

export function isCalloutKind(candidate: unknown): candidate is CalloutKind {
  return candidate === "note" || candidate === "warning" || candidate === "decision";
}

export function Callout({ kind, children }: { kind: CalloutKind; children: ReactNode }) {
  const label = CALLOUT_LABELS[kind];
  return (
    <aside className={`callout callout-${kind}`}>
      <p className="callout-title">
        <span className="callout-icon" aria-hidden="true">
          {label.icon}
        </span>
        {label.title}
      </p>
      <div className="callout-body">{children}</div>
    </aside>
  );
}
