import type { ChangeKind } from "../model/types";

const numberFormat = new Intl.NumberFormat("en-US");

export function formatCount(count: number): string {
  return numberFormat.format(count);
}

export function KindBadge({ kind }: { kind: ChangeKind }) {
  return <span className={`kind-badge kind-${kind.toLowerCase()}`}>{kind}</span>;
}

interface LineCountsProps {
  adds: number;
  dels: number;
  estimated?: boolean;
}

export function LineCounts({ adds, dels, estimated = false }: LineCountsProps) {
  const hasNoCount = adds === 0 && dels === 0;
  if (hasNoCount) return <span className="line-counts line-counts-empty">no count</span>;
  return (
    <span className={`line-counts${estimated ? " is-estimated" : ""}`} title={estimated ? "Estimate from the Files table" : undefined}>
      {estimated && <span className="estimate-mark">~</span>}
      {adds > 0 && <span className="count-add">+{formatCount(adds)}</span>}
      {dels > 0 && <span className="count-del">−{formatCount(dels)}</span>}
    </span>
  );
}

interface ChangeBarProps {
  adds: number;
  dels: number;
  scale: number;
  estimated?: boolean;
}

export function ChangeBar({ adds, dels, scale, estimated = false }: ChangeBarProps) {
  const safeScale = Math.max(scale, 1);
  return (
    <span className={`change-bar${estimated ? " is-estimated" : ""}`} aria-hidden="true">
      <span className="change-bar-add" style={{ width: `${(adds / safeScale) * 100}%` }} />
      <span className="change-bar-del" style={{ width: `${(dels / safeScale) * 100}%` }} />
    </span>
  );
}
