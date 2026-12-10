import { useMemo, useState } from "react";
import { ChangeBar, KindBadge, LineCounts } from "../components/Counts";
import type { ChangeKind, FileImpact, PlanModule } from "../model/types";
import { fileHref } from "../routing";
import { type TreeNode, buildTree, folderPaths, largestFileChange } from "./buildTree";

export type KindFilter = ChangeKind | "ALL";

const AUTO_EXPAND_DEPTH = 2;
const AUTO_EXPAND_MAX_FILES = 12;

function shouldStartExpanded(node: TreeNode, depth: number): boolean {
  return depth < AUTO_EXPAND_DEPTH || node.fileCount <= AUTO_EXPAND_MAX_FILES;
}

function initialCollapsed(node: TreeNode, depth = 0): string[] {
  if (node.impact) return [];
  const ownPath = depth > 0 && !shouldStartExpanded(node, depth) ? [node.path] : [];
  return [...ownPath, ...node.children.flatMap((child) => initialCollapsed(child, depth + 1))];
}

function moduleChipLabel(index: number): string {
  return String(index).padStart(2, "0");
}

interface TreeRowsProps {
  node: TreeNode;
  depth: number;
  scale: number;
  collapsed: ReadonlySet<string>;
  isFiltering: boolean;
  onToggle: (path: string) => void;
}

function FolderBadge({ node }: { node: TreeNode }) {
  const [onlyKind] = node.kinds;
  if (node.kinds.size !== 1 || !onlyKind) return <span />;
  return <KindBadge kind={onlyKind} />;
}

function TreeRows({ node, depth, scale, collapsed, isFiltering, onToggle }: TreeRowsProps) {
  const isCollapsed = !isFiltering && collapsed.has(node.path);
  const indent = { paddingLeft: `${depth * 16 + 8}px` };
  const counts = <LineCounts adds={node.adds} dels={node.dels} estimated={node.estimated} />;
  const moduleChips = (
    <span className="module-chips">
      {node.moduleIndexes.map((index) => (
        <span key={index} className="module-chip">
          {moduleChipLabel(index)}
        </span>
      ))}
    </span>
  );

  if (node.impact) {
    return (
      <a className="tree-row tree-file" href={fileHref(node.path)} style={indent}>
        <span className="tree-chevron" />
        <span className="tree-name">{node.name}</span>
        <KindBadge kind={node.impact.kind} />
        {counts}
        <ChangeBar adds={node.adds} dels={node.dels} scale={scale} estimated={node.estimated} />
        {moduleChips}
      </a>
    );
  }
  return (
    <>
      <button
        type="button"
        className="tree-row tree-folder"
        style={indent}
        onClick={() => onToggle(node.path)}
        aria-expanded={!isCollapsed}
      >
        <span className="tree-chevron">{isCollapsed ? "▸" : "▾"}</span>
        <span className="tree-name">
          {node.name}/ {isCollapsed && <span className="tree-file-count">({node.fileCount} files)</span>}
        </span>
        <FolderBadge node={node} />
        {counts}
        <ChangeBar adds={node.adds} dels={node.dels} scale={scale} estimated={node.estimated} />
        {moduleChips}
      </button>
      {!isCollapsed &&
        node.children.map((child) => (
          <TreeRows
            key={child.path}
            node={child}
            depth={depth + 1}
            scale={scale}
            collapsed={collapsed}
            isFiltering={isFiltering}
            onToggle={onToggle}
          />
        ))}
    </>
  );
}

interface ImpactTreeProps {
  impacts: FileImpact[];
  modules: PlanModule[];
  filter: KindFilter;
  query: string;
}

function matchesFilter(impact: FileImpact, filter: KindFilter, normalizedQuery: string): boolean {
  const isKindMatch = filter === "ALL" || impact.entries.some((entry) => entry.kind === filter);
  return isKindMatch && impact.path.toLowerCase().includes(normalizedQuery);
}

export function ImpactTree({ impacts, modules, filter, query }: ImpactTreeProps) {
  const normalizedQuery = query.trim().toLowerCase();
  const isFiltering = filter !== "ALL" || normalizedQuery !== "";
  const moduleIndexBySlug = useMemo(() => new Map(modules.map((module) => [module.slug, module.index])), [modules]);
  const visibleImpacts = useMemo(
    () => impacts.filter((impact) => matchesFilter(impact, filter, normalizedQuery)),
    [impacts, filter, normalizedQuery],
  );
  const tree = useMemo(() => buildTree(visibleImpacts, moduleIndexBySlug), [visibleImpacts, moduleIndexBySlug]);
  const fullTree = useMemo(() => buildTree(impacts, moduleIndexBySlug), [impacts, moduleIndexBySlug]);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set(initialCollapsed(fullTree)));
  const scale = largestFileChange(impacts);

  const toggleFolder = (path: string): void => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  if (visibleImpacts.length === 0) return <p className="empty-note">No file matches the filter.</p>;
  const isFlatRoot = folderPaths(tree).length === 1;
  return (
    <div className="impact-tree">
      {tree.children.map((child) => (
        <TreeRows
          key={child.path}
          node={child}
          depth={0}
          scale={scale}
          collapsed={collapsed}
          isFiltering={isFiltering || isFlatRoot}
          onToggle={toggleFolder}
        />
      ))}
    </div>
  );
}
