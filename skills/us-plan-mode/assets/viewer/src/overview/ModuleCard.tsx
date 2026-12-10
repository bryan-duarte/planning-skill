import { LineCounts } from "../components/Counts";
import type { PlanModule, PlannedFile } from "../model/types";
import { docHref } from "../routing";

const TOP_FILE_COUNT = 3;
const WHAT_CHANGES_LABEL = /what changes/i;

function changedLines(file: PlannedFile): number {
  return file.adds + file.dels;
}

function fileName(path: string): string {
  return path.split("/").at(-1) ?? path;
}

function cardSummary(module: PlanModule): string {
  const summaryLabel = Object.keys(module.card).find((label) => WHAT_CHANGES_LABEL.test(label));
  return summaryLabel ? (module.card[summaryLabel] ?? "") : "";
}

interface ModuleCardProps {
  module: PlanModule;
  modulesBySlug: Map<string, PlanModule>;
}

export function ModuleCard({ module, modulesBySlug }: ModuleCardProps) {
  const topFiles = [...module.files].sort((left, right) => changedLines(right) - changedLines(left)).slice(0, TOP_FILE_COUNT);
  const otherFileCount = module.files.length - topFiles.length;
  const isEstimated = module.files.some((file) => file.estimated);
  const specLink = docHref(module.specPath);

  return (
    <article className="module-card">
      <header className="module-card-header">
        <span className="module-index">{String(module.index).padStart(2, "0")}</span>
        <a className="module-card-title" href={specLink}>
          {module.title}
        </a>
        <LineCounts adds={module.adds} dels={module.dels} estimated={isEstimated} />
      </header>
      {cardSummary(module) && <p className="module-card-summary">{cardSummary(module)}</p>}
      <ul className="module-card-files">
        {topFiles.map((file) => (
          <li key={file.path}>
            <a href={docHref(module.specPath, file.anchor || undefined)} title={file.path}>
              {fileName(file.path)}
            </a>
            <LineCounts adds={file.adds} dels={file.dels} estimated={file.estimated} />
          </li>
        ))}
        {otherFileCount > 0 && (
          <li className="is-muted">
            {otherFileCount} other {otherFileCount === 1 ? "file" : "files"}
          </li>
        )}
      </ul>
      <footer className="module-card-footer">
        <span className="is-muted">Depends on:</span>
        {module.dependsOn.length === 0 && <span className="is-muted">nothing</span>}
        {module.dependsOn.map((slug) => {
          const dependency = modulesBySlug.get(slug);
          if (!dependency)
            return (
              <span key={slug} className="chip">
                {slug}
              </span>
            );
          return (
            <a key={slug} className="chip" href={docHref(dependency.specPath)} title={dependency.title}>
              {String(dependency.index).padStart(2, "0")} {dependency.title}
            </a>
          );
        })}
        {module.risks > 0 && (
          <span className="chip chip-warning">
            {module.risks} {module.risks === 1 ? "risk" : "risks"}
          </span>
        )}
      </footer>
    </article>
  );
}
