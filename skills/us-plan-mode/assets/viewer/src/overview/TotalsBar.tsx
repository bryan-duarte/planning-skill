import type { ReactNode } from "react";
import { LineCounts, formatCount } from "../components/Counts";
import type { PlanModel } from "../model/types";

const PERCENT = 100;

function estimateShare(model: PlanModel): number {
  const changedLines = model.totals.adds + model.totals.dels;
  return changedLines === 0 ? 0 : Math.round((model.totals.estimatedLines / changedLines) * PERCENT);
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="stat">
      <span className="stat-value">{children}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

export function TotalsBar({ model }: { model: PlanModel }) {
  const { totals, tasks } = model;
  const hasEstimates = totals.estimated > 0;
  return (
    <div className="totals-bar">
      <Stat label="files">{formatCount(totals.files)}</Stat>
      <Stat label="changed lines">
        <LineCounts adds={totals.adds} dels={totals.dels} estimated={hasEstimates} />
      </Stat>
      <Stat label="modules">{totals.modules}</Stat>
      <Stat label={totals.risks === 1 ? "risk" : "risks"}>
        <span className={totals.risks > 0 ? "stat-warning" : undefined}>{totals.risks}</span>
      </Stat>
      <Stat label="tasks done">
        {tasks.done}/{tasks.total}
      </Stat>
      <Stat label="lines estimated">
        <span className="is-muted">~{estimateShare(model)}%</span>
      </Stat>
    </div>
  );
}
