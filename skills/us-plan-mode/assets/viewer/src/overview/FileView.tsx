import { KindBadge, LineCounts } from "../components/Counts";
import { DiffCard } from "../fences/DiffCard";
import type { FileImpact, PlanModel, PlannedFile } from "../model/types";
import { docHref } from "../routing";

function missingDiffNote(entry: PlannedFile): string {
  if (entry.source === "table") return "No predicted diff. Estimate from the Files table.";
  return "No predicted diff. The Files table gives no count.";
}

function FileEntry({ entry, model }: { entry: PlannedFile; model: PlanModel }) {
  const module = model.modules.find((candidate) => candidate.slug === entry.moduleSlug);
  return (
    <section className="file-entry">
      <header className="file-entry-header">
        {module ? (
          <a href={docHref(module.specPath, entry.anchor || undefined)}>
            {String(module.index).padStart(2, "0")} {module.title}
          </a>
        ) : (
          <span>{entry.moduleSlug}</span>
        )}
        <KindBadge kind={entry.kind} />
        <LineCounts adds={entry.adds} dels={entry.dels} estimated={entry.estimated} />
        {entry.mismatch && <span className="chip chip-danger">count mismatch</span>}
      </header>
      {entry.summary && <p className="file-entry-summary">{entry.summary}</p>}
      {entry.hunks.length > 0 ? (
        <DiffCard diff={{ path: entry.path, kind: entry.kind, hunks: entry.hunks, adds: entry.adds, dels: entry.dels }} file={entry} />
      ) : (
        <p className="empty-note">{missingDiffNote(entry)}</p>
      )}
    </section>
  );
}

export function FileView({ path, model }: { path: string; model: PlanModel }) {
  const impact: FileImpact | undefined = model.impacts.find((candidate) => candidate.path === path);
  if (!impact) {
    return (
      <div className="page">
        <h1>File not in this plan</h1>
        <p className="empty-note">{path} has no row in any Files table.</p>
      </div>
    );
  }
  return (
    <div className="page file-view">
      <header className="page-header">
        <h1 className="file-view-path">{impact.path}</h1>
        <div className="file-view-summary">
          <KindBadge kind={impact.kind} />
          <LineCounts adds={impact.adds} dels={impact.dels} estimated={impact.estimated} />
          <span className="is-muted">
            {impact.entries.length} {impact.entries.length === 1 ? "module" : "modules"}
          </span>
        </div>
      </header>
      {impact.entries.map((entry) => (
        <FileEntry key={entry.moduleSlug} entry={entry} model={model} />
      ))}
    </div>
  );
}
