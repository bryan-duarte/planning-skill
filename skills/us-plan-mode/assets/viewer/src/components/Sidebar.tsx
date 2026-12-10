import { useMemo, useState } from "react";
import { type CopyStatus, useCopyFeedback } from "../clipboard";
import { useComments } from "../comments/useComments";
import { planFolderName } from "../model/parsePlan";
import type { PlanModel } from "../model/types";
import { type TreeNode, buildTree } from "../overview/buildTree";
import { type Route, docHref, fileHref } from "../routing";
import { LineCounts } from "./Counts";

const NUMERIC_PREFIX = /^\d+-/;
const SPEC_FILE = /implementation\/[^/]+\/spec\.md$/;
const TASKS_FILE = /^(\d+-)?tasks\.md$/;
const PATH_COPY_FEEDBACK_MS = 1200;
const PATH_COPY_ICONS: Record<CopyStatus, string> = { idle: "⧉", copied: "✓", failed: "×" };
const LEFT_TO_RIGHT_MARK = "\u200E";

function docLabel(path: string): string {
  const fileName = path.split("/").at(-1) ?? path;
  const words = fileName.replace(NUMERIC_PREFIX, "").replace(/\.md$/, "").replace(/[-_]/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function FileTreeNode({ node, isFiltering }: { node: TreeNode; isFiltering: boolean }) {
  if (node.impact) {
    return (
      <a className="sidebar-file" href={fileHref(node.path)} title={node.path}>
        <span className="sidebar-file-name">{node.name}</span>
        <LineCounts adds={node.adds} dels={node.dels} estimated={node.estimated} />
      </a>
    );
  }
  return (
    <details className="sidebar-folder" open={isFiltering || undefined}>
      <summary>
        {node.name}/ <span className="is-muted">({node.fileCount})</span>
      </summary>
      <div className="sidebar-folder-children">
        {node.children.map((child) => (
          <FileTreeNode key={child.path} node={child} isFiltering={isFiltering} />
        ))}
      </div>
    </details>
  );
}

function PlanPathChip({ path }: { path: string }) {
  const { copyStatus, copy } = useCopyFeedback(PATH_COPY_FEEDBACK_MS);
  return (
    <button
      type="button"
      className={`path-chip${copyStatus === "copied" ? " is-copied" : ""}`}
      onClick={() => void copy(path)}
      title={`Copy the plan path: ${path}`}
    >
      <span className="path-chip-text">
        {LEFT_TO_RIGHT_MARK}
        {path}
      </span>
      <span className="path-chip-icon" aria-hidden="true">
        {PATH_COPY_ICONS[copyStatus]}
      </span>
    </button>
  );
}

interface SidebarProps {
  model: PlanModel;
  docPaths: string[];
  route: Route;
  isLive: boolean;
  onToggleTheme: () => void;
}

export function Sidebar({ model, docPaths, route, isLive, onToggleTheme }: SidebarProps) {
  const { comments, isPanelOpen, setPanelOpen } = useComments();
  const [fileQuery, setFileQuery] = useState("");
  const normalizedQuery = fileQuery.trim().toLowerCase();
  const moduleIndexBySlug = useMemo(() => new Map(model.modules.map((module) => [module.slug, module.index])), [model.modules]);
  const fileTree = useMemo(
    () =>
      buildTree(
        model.impacts.filter((impact) => impact.path.toLowerCase().includes(normalizedQuery)),
        moduleIndexBySlug,
      ),
    [model.impacts, normalizedQuery, moduleIndexBySlug],
  );
  const topLevelDocs = docPaths.filter((path) => !SPEC_FILE.test(path));
  const activeDocPath = route.view === "doc" ? route.path : null;

  return (
    <nav className="sidebar" aria-label="Plan navigation">
      <header className="sidebar-header">
        <span className="sidebar-title" title={model.path}>
          {planFolderName(model.path)}
        </span>
        <button type="button" className="icon-button" onClick={onToggleTheme} aria-label="Toggle the theme" title="Toggle the theme">
          ◐
        </button>
        <button
          type="button"
          className={`icon-button${isPanelOpen ? " is-selected" : ""}`}
          onClick={() => setPanelOpen(!isPanelOpen)}
          aria-label="Show the comments"
          title="Review comments"
        >
          ✎{comments.length > 0 && <span className="icon-count">{comments.length}</span>}
        </button>
      </header>
      <PlanPathChip path={model.path} />
      <input
        type="search"
        className="search-input"
        placeholder="⌕ Filter files"
        value={fileQuery}
        onChange={(event) => setFileQuery(event.target.value)}
        aria-label="Filter files"
      />
      <a className={`sidebar-link${route.view === "overview" ? " is-active" : ""}`} href="#/">
        ● Overview
      </a>

      <p className="sidebar-heading">Docs</p>
      {topLevelDocs.map((path) => (
        <a key={path} className={`sidebar-link${activeDocPath === path ? " is-active" : ""}`} href={docHref(path)}>
          <span>{docLabel(path)}</span>
          {TASKS_FILE.test(path) && (
            <span className="is-muted">
              {model.tasks.done}/{model.tasks.total}
            </span>
          )}
        </a>
      ))}

      <p className="sidebar-heading">Modules</p>
      {model.modules.map((module) => (
        <a
          key={module.slug}
          className={`sidebar-link sidebar-module${activeDocPath === module.specPath ? " is-active" : ""}`}
          href={docHref(module.specPath)}
          title={module.title}
        >
          <span className="module-index">{String(module.index).padStart(2, "0")}</span>
          <span className="sidebar-module-title">{module.title}</span>
          <LineCounts adds={module.adds} dels={module.dels} estimated={module.files.some((file) => file.estimated)} />
        </a>
      ))}

      <p className="sidebar-heading">Files</p>
      <div className="sidebar-files">
        {fileTree.children.map((child) => (
          <FileTreeNode key={child.path} node={child} isFiltering={normalizedQuery !== ""} />
        ))}
        {fileTree.children.length === 0 && <p className="empty-note">No file matches.</p>}
      </div>

      <footer className="sidebar-footer">
        <span className={`status-dot${isLive ? " is-live" : ""}`} />
        {isLive ? "Live: reloads on save" : "Snapshot"} · press [ to hide
      </footer>
    </nav>
  );
}
