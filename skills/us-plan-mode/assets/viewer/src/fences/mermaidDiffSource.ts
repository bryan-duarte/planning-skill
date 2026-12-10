type LineChange = "removed" | "added" | "same";

interface MarkedLine {
  change: LineChange;
  text: string;
}

interface FlowStatement {
  nodeGroups: string[][];
  isReadable: boolean;
}

export interface MermaidDiffColors {
  removed: string;
  added: string;
  removedFill: string;
  addedFill: string;
}

const FLOWCHART_HEADER = /^\s*(flowchart|graph)\b/;
const COMMENT_LINE = /^\s*%%/;
const STATEMENT_KEYWORDS = /^\s*(flowchart|graph|subgraph|end|classDef|class|style|linkStyle|click|direction)\b/;
const QUOTED_TEXT = /"[^"]*"/g;
const INNERMOST_SHAPE_LABEL = /\[[^[\]]*\]|\([^()]*\)|@?\{[^{}]*\}|(?<=\w)>[^\]]*\]/g;
const LABELED_LINK = String.raw`--\s.*?-{2,}|==\s.*?={2,}|-\.\s.*?\.+-`;
const PLAIN_LINK = String.raw`-{2,}|={2,}|-\.+-`;
const FLOW_LINK = new RegExp(String.raw`(?:<|(?<!\w)[ox])?(?:${LABELED_LINK}|${PLAIN_LINK})[>ox]?(?:\s*\|[^|]*\|)?|~{3,}`, "g");
const CLASS_SHORTHAND = /:::[\w-]+/g;
const NODE_ID = /^\w[\w-]*$/;
const LINE_CHANGES: readonly LineChange[] = ["removed", "added", "same"];

function markLine(rawLine: string): MarkedLine {
  const marker = rawLine[0];
  if (marker === "-") return { change: "removed", text: rawLine.slice(1) };
  if (marker === "+") return { change: "added", text: rawLine.slice(1) };
  return { change: "same", text: marker === " " ? rawLine.slice(1) : rawLine };
}

function stripLabels(line: string): string {
  let stripped = line.replace(QUOTED_TEXT, "");
  let previous = "";
  while (stripped !== previous) {
    previous = stripped;
    stripped = stripped.replace(INNERMOST_SHAPE_LABEL, "");
  }
  return stripped;
}

function parseStatement(statement: string): FlowStatement {
  const nodeGroups = statement
    .split(FLOW_LINK)
    .map((segment) => segment.split("&").map((node) => node.replace(CLASS_SHORTHAND, "").trim()));
  const isReadable = nodeGroups.every((group) => group.every((node) => NODE_ID.test(node)));
  return { nodeGroups, isReadable };
}

function flowStatements(line: string): FlowStatement[] {
  if (COMMENT_LINE.test(line)) return [];
  return stripLabels(line)
    .split(";")
    .filter((statement) => statement.trim() !== "" && !STATEMENT_KEYWORDS.test(statement))
    .map(parseStatement);
}

function nodeIds(line: string): string[] {
  return flowStatements(line).flatMap((statement) => statement.nodeGroups.flat().filter((node) => NODE_ID.test(node)));
}

function edgeCount({ nodeGroups }: FlowStatement): number {
  return nodeGroups.slice(1).reduce((count, targets, linkIndex) => count + (nodeGroups[linkIndex]?.length ?? 0) * targets.length, 0);
}

function idsOnlyIn(change: LineChange, lines: MarkedLine[]): string[] {
  const idsByChange: Record<LineChange, Set<string>> = { removed: new Set(), added: new Set(), same: new Set() };
  for (const line of lines) for (const id of nodeIds(line.text)) idsByChange[line.change].add(id);
  const otherChanges = LINE_CHANGES.filter((other) => other !== change);
  return [...idsByChange[change]].filter((id) => otherChanges.every((other) => !idsByChange[other].has(id)));
}

function edgeIndexes(lines: MarkedLine[]): Record<LineChange, number[]> | null {
  const indexes: Record<LineChange, number[]> = { removed: [], added: [], same: [] };
  let nextEdgeIndex = 0;
  for (const line of lines) {
    for (const statement of flowStatements(line.text)) {
      if (!statement.isReadable) return null;
      for (let edge = 0; edge < edgeCount(statement); edge += 1) {
        indexes[line.change].push(nextEdgeIndex);
        nextEdgeIndex += 1;
      }
    }
  }
  return indexes;
}

export function stripDiffMarkers(source: string): string {
  return source
    .split("\n")
    .map((line) => markLine(line).text)
    .join("\n");
}

export function buildMermaidDiffSource(source: string, colors: MermaidDiffColors): string {
  const lines = source.split("\n").map(markLine);
  const plainSource = lines.map((line) => line.text).join("\n");
  if (!FLOWCHART_HEADER.test(plainSource)) return plainSource;

  const removedNodes = idsOnlyIn("removed", lines);
  const addedNodes = idsOnlyIn("added", lines);
  const edges = edgeIndexes(lines);
  const styling = [
    `classDef removed fill:${colors.removedFill},stroke:${colors.removed},stroke-width:2px,stroke-dasharray:5 4`,
    `classDef added fill:${colors.addedFill},stroke:${colors.added},stroke-width:2px`,
  ];
  if (removedNodes.length > 0) styling.push(`class ${removedNodes.join(",")} removed`);
  if (addedNodes.length > 0) styling.push(`class ${addedNodes.join(",")} added`);
  if (edges && edges.removed.length > 0) {
    styling.push(`linkStyle ${edges.removed.join(",")} stroke:${colors.removed},stroke-width:2px,stroke-dasharray:5 4`);
  }
  if (edges && edges.added.length > 0) styling.push(`linkStyle ${edges.added.join(",")} stroke:${colors.added},stroke-width:2px`);
  return [plainSource, ...styling].join("\n");
}
