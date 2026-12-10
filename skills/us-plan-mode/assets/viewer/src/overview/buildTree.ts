import type { ChangeKind, FileImpact } from "../model/types";

export interface TreeNode {
  name: string;
  path: string;
  children: TreeNode[];
  impact?: FileImpact;
  adds: number;
  dels: number;
  fileCount: number;
  estimated: boolean;
  kinds: ReadonlySet<ChangeKind>;
  moduleIndexes: number[];
}

function createFolder(name: string, path: string): TreeNode {
  return { name, path, children: [], adds: 0, dels: 0, fileCount: 0, estimated: false, kinds: new Set(), moduleIndexes: [] };
}

function insertImpact(root: TreeNode, impact: FileImpact, moduleIndexBySlug: Map<string, number>): void {
  const segments = impact.path.split("/");
  const fileName = segments.pop() ?? impact.path;
  let folder = root;
  for (const segment of segments) {
    const folderPath = folder.path ? `${folder.path}/${segment}` : segment;
    let child = folder.children.find((candidate) => candidate.path === folderPath && !candidate.impact);
    if (!child) {
      child = createFolder(segment, folderPath);
      folder.children.push(child);
    }
    folder = child;
  }
  const moduleIndexes = [...new Set(impact.entries.map((entry) => moduleIndexBySlug.get(entry.moduleSlug) ?? 0))];
  folder.children.push({
    ...createFolder(fileName, impact.path),
    impact,
    adds: impact.adds,
    dels: impact.dels,
    fileCount: 1,
    estimated: impact.estimated,
    kinds: new Set([impact.kind]),
    moduleIndexes,
  });
}

function summarize(node: TreeNode): TreeNode {
  if (node.impact) return node;
  const children = node.children.map(summarize).sort((left, right) => {
    const isLeftFolder = !left.impact;
    const isRightFolder = !right.impact;
    if (isLeftFolder !== isRightFolder) return isLeftFolder ? -1 : 1;
    return left.name.localeCompare(right.name);
  });
  return {
    ...node,
    children,
    adds: children.reduce((sum, child) => sum + child.adds, 0),
    dels: children.reduce((sum, child) => sum + child.dels, 0),
    fileCount: children.reduce((sum, child) => sum + child.fileCount, 0),
    estimated: children.some((child) => child.estimated),
    kinds: new Set(children.flatMap((child) => [...child.kinds])),
    moduleIndexes: [...new Set(children.flatMap((child) => child.moduleIndexes))].sort((left, right) => left - right),
  };
}

function mergeSingleChildFolders(node: TreeNode): TreeNode {
  const children = node.children.map(mergeSingleChildFolders);
  const onlyChild = children[0];
  const isChainLink = children.length === 1 && onlyChild !== undefined && !onlyChild.impact && node.path !== "";
  if (isChainLink) return { ...onlyChild, name: `${node.name}/${onlyChild.name}` };
  return { ...node, children };
}

export function buildTree(impacts: FileImpact[], moduleIndexBySlug: Map<string, number>): TreeNode {
  const root = createFolder("", "");
  for (const impact of impacts) insertImpact(root, impact, moduleIndexBySlug);
  return mergeSingleChildFolders(summarize(root));
}

export function largestFileChange(impacts: FileImpact[]): number {
  return impacts.reduce((largest, impact) => Math.max(largest, impact.adds + impact.dels), 0);
}

export function folderPaths(node: TreeNode): string[] {
  if (node.impact) return [];
  return [node.path, ...node.children.flatMap(folderPaths)];
}
