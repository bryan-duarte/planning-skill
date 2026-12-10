import { useEffect, useMemo } from "react";
import { CommentsPanel } from "./comments/CommentsPanel";
import { SelectionPopover } from "./comments/SelectionPopover";
import { CommentsProvider, useComments } from "./comments/useComments";
import { Layout } from "./components/Layout";
import { Sidebar } from "./components/Sidebar";
import type { PlanData } from "./data/planData";
import { usePlanSource } from "./data/source";
import { DocView } from "./doc/DocView";
import { ModelContext } from "./model/ModelContext";
import { parsePlan } from "./model/parsePlan";
import type { PlanModel } from "./model/types";
import { FileView } from "./overview/FileView";
import { Overview } from "./overview/Overview";
import { type Route, useHashRoute } from "./routing";
import { ThemeContext, useTheme } from "./theme";

function sortedDocPaths(data: PlanData): string[] {
  return Object.keys(data.files).sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
}

function RouteView({ route, data, model }: { route: Route; data: PlanData; model: PlanModel }) {
  if (route.view === "file") return <FileView path={route.path} model={model} />;
  if (route.view === "overview") return <Overview model={model} />;
  const markdown = data.files[route.path];
  if (markdown === undefined) {
    return (
      <div className="page">
        <h1>Document not found</h1>
        <p className="empty-note">{route.path} is not part of this plan.</p>
      </div>
    );
  }
  return <DocView docPath={route.path} markdown={markdown} anchor={route.anchor} />;
}

interface PlanScreenProps {
  data: PlanData;
  model: PlanModel;
  route: Route;
  isLive: boolean;
  onToggleTheme: () => void;
}

function PlanScreen({ data, model, route, isLive, onToggleTheme }: PlanScreenProps) {
  const { isPanelOpen } = useComments();
  const docPaths = useMemo(() => sortedDocPaths(data), [data]);
  const sidebar = <Sidebar model={model} docPaths={docPaths} route={route} isLive={isLive} onToggleTheme={onToggleTheme} />;
  const openDocPath = route.view === "doc" ? route.path : null;
  const aside = isPanelOpen ? <CommentsPanel planTitle={model.title} planPath={model.path} openDocPath={openDocPath} /> : undefined;
  return (
    <>
      <Layout sidebar={sidebar} aside={aside}>
        <RouteView route={route} data={data} model={model} />
      </Layout>
      <SelectionPopover />
    </>
  );
}

export function App() {
  const source = usePlanSource();
  const route = useHashRoute();
  const { theme, toggleTheme } = useTheme();
  const data = source.status === "ready" ? source.data : null;
  const model = useMemo(() => (data ? parsePlan(data) : null), [data]);

  useEffect(() => {
    if (model) document.title = model.title;
  }, [model]);

  if (source.status === "error") return <div className="splash splash-error">{source.error}</div>;
  if (!data || !model) return <div className="splash">Loading the plan…</div>;

  return (
    <ThemeContext.Provider value={theme}>
      <ModelContext.Provider value={model}>
        <CommentsProvider planPath={model.path}>
          <PlanScreen
            data={data}
            model={model}
            route={route}
            isLive={source.status === "ready" && source.isLive}
            onToggleTheme={toggleTheme}
          />
        </CommentsProvider>
      </ModelContext.Provider>
    </ThemeContext.Provider>
  );
}
