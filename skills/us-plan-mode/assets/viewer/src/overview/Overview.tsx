import { useMemo, useState } from "react";
import { CHANGE_KINDS, type PlanModel } from "../model/types";
import { ImpactTree, type KindFilter } from "./ImpactTree";
import { ModuleCard } from "./ModuleCard";
import { TotalsBar } from "./TotalsBar";

const KIND_FILTERS: readonly KindFilter[] = ["ALL", ...CHANGE_KINDS];

function ProblemsPanel({ model }: { model: PlanModel }) {
  if (model.problems.length === 0) return null;
  return (
    <details className="problems-panel">
      <summary>
        {model.problems.length} parse {model.problems.length === 1 ? "problem" : "problems"}
      </summary>
      <ul>
        {model.problems.map((problem, problemIndex) => (
          <li key={problemIndex}>
            <code>{problem.specPath}</code> {problem.message}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function Overview({ model }: { model: PlanModel }) {
  const [filter, setFilter] = useState<KindFilter>("ALL");
  const [query, setQuery] = useState("");
  const modulesBySlug = useMemo(() => new Map(model.modules.map((module) => [module.slug, module])), [model.modules]);

  return (
    <div className="page overview">
      <header className="page-header">
        <h1>{model.title}</h1>
        {model.epigraph && <p className="epigraph">{model.epigraph}</p>}
      </header>
      <TotalsBar model={model} />

      <section className="overview-section">
        <div className="section-toolbar">
          <h2>Changed files</h2>
          <div className="segmented">
            {KIND_FILTERS.map((kind) => (
              <button key={kind} type="button" className={filter === kind ? "is-selected" : undefined} onClick={() => setFilter(kind)}>
                {kind === "ALL" ? "All" : kind}
              </button>
            ))}
          </div>
          <input
            type="search"
            className="search-input"
            placeholder="Search paths"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search paths"
          />
        </div>
        {model.impacts.length === 0 ? (
          <p className="empty-note">The specs list no files.</p>
        ) : (
          <ImpactTree impacts={model.impacts} modules={model.modules} filter={filter} query={query} />
        )}
      </section>

      <section className="overview-section">
        <h2>Modules</h2>
        <div className="module-grid">
          {model.modules.map((module) => (
            <ModuleCard key={module.slug} module={module} modulesBySlug={modulesBySlug} />
          ))}
        </div>
      </section>

      <ProblemsPanel model={model} />
    </div>
  );
}
