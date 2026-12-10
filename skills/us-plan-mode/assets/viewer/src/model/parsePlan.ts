import type { Code, Heading, List, ListItem, Root, RootContent, Table, TableCell, TableRow } from "mdast";
import type { PlanData } from "../data/planData";
import { assignHeadingIds, calloutKind, headingId, nodeText, parseMarkdown, walk } from "../markdown/mdast";
import { parseCount } from "./parseCount";
import { parseUnifiedDiff } from "./parseUnifiedDiff";
import {
  CHANGE_KINDS,
  type ChangeKind,
  type FileImpact,
  type ParsedDiff,
  type PlanModel,
  type PlanModule,
  type PlanProblem,
  type PlannedFile,
} from "./types";

const SPEC_PATH = /^(?:\d+-)?implementation\/(?:(\d+)-)?([^/]+)\/spec\.md$/;
const PROPOSAL_PATH = /^(?:\d+-)?proposal\.md$/;
const TASKS_PATH = /^(?:\d+-)?tasks\.md$/;
const SPEC_LINK = /(?:^|\/)((?:\d+-)?[^/]+)\/spec\.md$/;
const FILES_HEADING = /^files\b/i;
const LEGACY_NEW_MARKER = /\(new\)|^files to create$/i;
const LEGACY_DELETE_MARKER = /\(delete[d]?\)/i;
const LEGACY_SUMMARY_SEPARATOR = /\s+[-–—]\s+/;
const COUNT_HEADER = /\+\s*\/\s*[−-]/;
const LEADING_PATH_NOISE = /^(\.\/|[ab]\/)/;
const KIND_PRECEDENCE: readonly ChangeKind[] = ["DELETE", "NEW", "EDIT"];

interface FencedDiff {
  diff: ParsedDiff;
  anchor: string;
}

interface FilesTable {
  rows: PlannedFile[];
  tableAnchor: string;
}

interface ColumnIndexes {
  file: number;
  change: number;
  count: number;
  summary: number;
}

interface ModuleParse {
  module: PlanModule;
  problems: PlanProblem[];
}

function normalizePath(rawPath: string): string {
  return rawPath.replaceAll("`", "").trim().replace(LEADING_PATH_NOISE, "");
}

function cellText(cell: TableCell | undefined): string {
  return cell ? nodeText(cell).trim() : "";
}

function firstHeadingText(tree: Root, depth: Heading["depth"]): string | null {
  const heading = tree.children.find((node): node is Heading => node.type === "heading" && node.depth === depth);
  return heading ? nodeText(heading).trim() : null;
}

function findColumns(headerRow: TableRow): ColumnIndexes | null {
  const headers = headerRow.children.map((cell) => cellText(cell).toLowerCase());
  const file = headers.findIndex((header) => header.includes("file"));
  const change = headers.findIndex((header) => header.includes("change"));
  if (file === -1 || change === -1) return null;
  const count = headers.findIndex((header) => COUNT_HEADER.test(header));
  const summaryIndex = headers.findIndex((header) => header.includes("what") || header.includes("description"));
  return { file, change, count, summary: summaryIndex === -1 ? headers.length - 1 : summaryIndex };
}

function readKind(rawKind: string): ChangeKind | null {
  const kind = rawKind.replaceAll("`", "").trim().toUpperCase();
  return CHANGE_KINDS.find((candidate) => candidate === kind) ?? null;
}

function emptyPlannedFile(path: string, kind: ChangeKind, summary: string, moduleSlug: string, anchor: string): PlannedFile {
  return {
    path,
    kind,
    summary,
    moduleSlug,
    adds: 0,
    dels: 0,
    source: "none",
    estimated: false,
    mismatch: false,
    tableCount: null,
    hunks: [],
    anchor,
  };
}

function readTableRows(table: Table, moduleSlug: string, specPath: string, anchor: string, problems: PlanProblem[]): PlannedFile[] {
  const [headerRow, ...bodyRows] = table.children;
  const columns = headerRow ? findColumns(headerRow) : null;
  if (!columns) {
    problems.push({ specPath, message: 'The "## Files" table has no "File" and "Change" columns.' });
    return [];
  }
  return bodyRows.flatMap((row): PlannedFile[] => {
    const path = normalizePath(cellText(row.children[columns.file]));
    if (!path) return [];
    const rawKind = cellText(row.children[columns.change]);
    const kind = readKind(rawKind);
    if (!kind) problems.push({ specPath, message: `Unknown change "${rawKind}" for ${path}. Read as EDIT.` });
    const count = columns.count === -1 ? parseCount("") : parseCount(cellText(row.children[columns.count]));
    const plannedFile = emptyPlannedFile(path, kind ?? "EDIT", cellText(row.children[columns.summary]), moduleSlug, anchor);
    if (!count.isPresent) return [plannedFile];
    return [{ ...plannedFile, adds: count.adds, dels: count.dels, source: "table", estimated: count.estimated, tableCount: count }];
  });
}

function legacyListKind(itemText: string, headingText: string): ChangeKind {
  if (LEGACY_DELETE_MARKER.test(itemText)) return "DELETE";
  if (LEGACY_NEW_MARKER.test(itemText) || LEGACY_NEW_MARKER.test(headingText)) return "NEW";
  return "EDIT";
}

function readLegacyListRows(list: List, headingText: string, moduleSlug: string, anchor: string): PlannedFile[] {
  return list.children.flatMap((item: ListItem): PlannedFile[] => {
    const pathNode =
      item.children[0]?.type === "paragraph" ? item.children[0].children.find((child) => child.type === "inlineCode") : undefined;
    if (pathNode?.type !== "inlineCode") return [];
    const itemText = nodeText(item).trim();
    const summary = itemText.split(LEGACY_SUMMARY_SEPARATOR).slice(1).join(" - ");
    return [emptyPlannedFile(normalizePath(pathNode.value), legacyListKind(itemText, headingText), summary, moduleSlug, anchor)];
  });
}

function sectionNodes(tree: Root, headingIndex: number): RootContent[] {
  const nextSectionOffset = tree.children.slice(headingIndex + 1).findIndex((node) => node.type === "heading" && node.depth <= 2);
  const sectionEnd = nextSectionOffset === -1 ? tree.children.length : headingIndex + 1 + nextSectionOffset;
  return tree.children.slice(headingIndex + 1, sectionEnd);
}

function readFilesTable(tree: Root, moduleSlug: string, specPath: string, problems: PlanProblem[]): FilesTable {
  const headingIndex = tree.children.findIndex(
    (node) => node.type === "heading" && node.depth === 2 && FILES_HEADING.test(nodeText(node).trim()),
  );
  const filesHeading = tree.children[headingIndex];
  if (filesHeading?.type !== "heading") {
    problems.push({ specPath, message: 'No "## Files" section.' });
    return { rows: [], tableAnchor: "" };
  }
  const tableAnchor = headingId(filesHeading);
  const section = sectionNodes(tree, headingIndex);
  const table = section.find((node): node is Table => node.type === "table");
  if (table) return { rows: readTableRows(table, moduleSlug, specPath, tableAnchor, problems), tableAnchor };

  const legacyLists = section.filter((node): node is List => node.type === "list");
  if (legacyLists.length === 0) {
    problems.push({ specPath, message: 'The "## Files" section has no table.' });
    return { rows: [], tableAnchor };
  }
  const headingText = nodeText(filesHeading).trim();
  const rows = legacyLists.flatMap((list) => readLegacyListRows(list, headingText, moduleSlug, tableAnchor));
  return { rows, tableAnchor };
}

function headingPath(heading: Heading): string | null {
  const codeNode = heading.children.find((child) => child.type === "inlineCode");
  return codeNode?.type === "inlineCode" ? normalizePath(codeNode.value) : null;
}

function readFencedDiffs(tree: Root, specPath: string, problems: PlanProblem[]): FencedDiff[] {
  const fenced: FencedDiff[] = [];
  let sectionPath: string | null = null;
  let sectionAnchor = "";
  walk(tree, (node) => {
    if (node.type === "heading") {
      sectionPath = node.depth >= 3 ? headingPath(node) : null;
      sectionAnchor = headingId(node);
      return;
    }
    const isDiffFence = node.type === "code" && (node as Code).lang === "diff";
    if (!isDiffFence) return;
    const parse = parseUnifiedDiff((node as Code).value);
    for (const message of parse.problems) problems.push({ specPath, message });
    for (const diff of parse.diffs) {
      const path = diff.path ? normalizePath(diff.path) : sectionPath;
      if (!path) {
        problems.push({ specPath, message: "A diff fence names no file. Add --- a/ and +++ b/ headers." });
        continue;
      }
      fenced.push({ diff: { ...diff, path }, anchor: sectionAnchor });
    }
  });
  return fenced;
}

function findTableRow(rows: PlannedFile[], fencePath: string): PlannedFile | undefined {
  const exactRow = rows.find((row) => row.path === fencePath);
  if (exactRow) return exactRow;
  const suffixMatches = rows.filter((row) => row.path.endsWith(`/${fencePath}`) || fencePath.endsWith(`/${row.path}`));
  return suffixMatches.length === 1 ? suffixMatches[0] : undefined;
}

export function findPlannedFile(files: PlannedFile[], rawPath: string): PlannedFile | undefined {
  return files.find((file) => file.path === rawPath) ?? findTableRow(files, normalizePath(rawPath));
}

function joinFencesToRows(
  table: FilesTable,
  fenced: FencedDiff[],
  moduleSlug: string,
  specPath: string,
  problems: PlanProblem[],
): PlannedFile[] {
  const fencesByRow = new Map<PlannedFile, FencedDiff[]>();
  const extraFiles: PlannedFile[] = [];

  for (const fence of fenced) {
    const fencePath = fence.diff.path ?? "";
    const row = findTableRow(table.rows, fencePath);
    if (row) {
      fencesByRow.set(row, [...(fencesByRow.get(row) ?? []), fence]);
      continue;
    }
    problems.push({ specPath, message: `${fencePath} has a diff but no row in the Files table.` });
    extraFiles.push({
      path: fencePath,
      kind: fence.diff.kind,
      summary: "",
      moduleSlug,
      adds: fence.diff.adds,
      dels: fence.diff.dels,
      source: "diff",
      estimated: false,
      mismatch: false,
      tableCount: null,
      hunks: fence.diff.hunks,
      anchor: fence.anchor,
    });
  }

  const joinedRows = table.rows.map((row): PlannedFile => {
    const rowFences = fencesByRow.get(row);
    if (!rowFences) return row;
    const hunks = rowFences.flatMap((fence) => fence.diff.hunks);
    const anchor = rowFences[0]?.anchor ?? row.anchor;
    const isPartialFence = row.tableCount?.estimated === true;
    if (isPartialFence) return { ...row, hunks, anchor };

    const adds = rowFences.reduce((sum, fence) => sum + fence.diff.adds, 0);
    const dels = rowFences.reduce((sum, fence) => sum + fence.diff.dels, 0);
    const countsDiffer = row.tableCount !== null && (row.tableCount.adds !== adds || row.tableCount.dels !== dels);
    return { ...row, adds, dels, source: "diff", estimated: false, mismatch: countsDiffer, hunks, anchor };
  });
  return [...joinedRows, ...extraFiles];
}

function readChangeCard(tree: Root): { card: Record<string, string>; dependsOn: string[] } {
  const cardTable = tree.children.find((node): node is Table => node.type === "table" && (node.children[0]?.children.length ?? 0) === 2);
  const card: Record<string, string> = {};
  const dependsOn: string[] = [];
  for (const row of cardTable?.children.slice(1) ?? []) {
    const label = cellText(row.children[0]);
    if (!label) continue;
    card[label] = cellText(row.children[1]);
    if (!/depends on/i.test(label) || !row.children[1]) continue;
    walk(row.children[1], (node) => {
      const linkedSlug = node.type === "link" ? SPEC_LINK.exec(node.url)?.[1] : undefined;
      if (linkedSlug) dependsOn.push(linkedSlug);
    });
  }
  return { card, dependsOn };
}

function countWarnings(tree: Root): number {
  let warnings = 0;
  walk(tree, (node) => {
    if (node.type === "blockquote" && calloutKind(node) === "warning") warnings += 1;
  });
  return warnings;
}

function parseModule(specPath: string, markdown: string, position: number): ModuleParse {
  const problems: PlanProblem[] = [];
  const match = SPEC_PATH.exec(specPath);
  const folderName = specPath.split("/").at(-2) ?? specPath;
  const slug = folderName;
  const index = match?.[1] ? Number(match[1]) : position + 1;
  const tree = parseMarkdown(markdown);
  assignHeadingIds(tree);

  const table = readFilesTable(tree, slug, specPath, problems);
  const files = joinFencesToRows(table, readFencedDiffs(tree, specPath, problems), slug, specPath, problems);
  const { card, dependsOn } = readChangeCard(tree);
  const module: PlanModule = {
    slug,
    index,
    title: firstHeadingText(tree, 1) ?? match?.[2] ?? folderName,
    specPath,
    card,
    dependsOn,
    files,
    adds: files.reduce((sum, file) => sum + file.adds, 0),
    dels: files.reduce((sum, file) => sum + file.dels, 0),
    risks: countWarnings(tree),
  };
  return { module, problems };
}

function safeParseModule(specPath: string, markdown: string, position: number): ModuleParse {
  try {
    return parseModule(specPath, markdown, position);
  } catch (cause) {
    const slug = specPath.split("/").at(-2) ?? specPath;
    const module: PlanModule = {
      slug,
      index: position + 1,
      title: slug,
      specPath,
      card: {},
      dependsOn: [],
      files: [],
      adds: 0,
      dels: 0,
      risks: 0,
    };
    return { module, problems: [{ specPath, message: `The spec cannot be read: ${String(cause)}` }] };
  }
}

function strongestKind(entries: PlannedFile[]): ChangeKind {
  return KIND_PRECEDENCE.find((kind) => entries.some((entry) => entry.kind === kind)) ?? "EDIT";
}

function groupImpacts(files: PlannedFile[]): FileImpact[] {
  const entriesByPath = new Map<string, PlannedFile[]>();
  for (const file of files) entriesByPath.set(file.path, [...(entriesByPath.get(file.path) ?? []), file]);
  return [...entriesByPath.entries()]
    .map(([path, entries]) => ({
      path,
      kind: strongestKind(entries),
      adds: entries.reduce((sum, entry) => sum + entry.adds, 0),
      dels: entries.reduce((sum, entry) => sum + entry.dels, 0),
      estimated: entries.some((entry) => entry.estimated),
      entries,
    }))
    .sort((left, right) => left.path.localeCompare(right.path));
}

function readEpigraph(proposal: Root | null): string | null {
  const quote = proposal?.children.find((node) => node.type === "blockquote" && calloutKind(node) === null);
  if (quote?.type !== "blockquote") return null;
  return quote.children
    .map((child) => nodeText(child).trim())
    .filter(Boolean)
    .join(" — ");
}

function countTasks(tasks: Root | null): { done: number; total: number } {
  let done = 0;
  let total = 0;
  if (!tasks) return { done, total };
  walk(tasks, (node) => {
    if (node.type !== "listItem" || node.checked == null) return;
    total += 1;
    if (node.checked) done += 1;
  });
  return { done, total };
}

function findMarkdown(data: PlanData, pattern: RegExp): Root | null {
  const path = Object.keys(data.files).find((candidate) => pattern.test(candidate));
  return path === undefined ? null : parseMarkdown(data.files[path] ?? "");
}

export function planFolderName(planPath: string): string {
  return planPath.split(/[\\/]/).filter(Boolean).at(-1) ?? planPath;
}

export function parsePlan(data: PlanData): PlanModel {
  const proposal = findMarkdown(data, PROPOSAL_PATH);
  const specPaths = Object.keys(data.files)
    .filter((path) => SPEC_PATH.test(path))
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
  const parses = specPaths.map((specPath, position) => safeParseModule(specPath, data.files[specPath] ?? "", position));
  const modules = parses.map((parse) => parse.module).sort((left, right) => left.index - right.index);
  const files = modules.flatMap((module) => module.files).sort((left, right) => left.path.localeCompare(right.path));
  const impacts = groupImpacts(files);
  const estimatedFiles = files.filter((file) => file.estimated);

  return {
    title: (proposal && firstHeadingText(proposal, 1)) ?? planFolderName(data.path),
    epigraph: readEpigraph(proposal),
    path: data.path,
    modules,
    files,
    impacts,
    totals: {
      files: impacts.length,
      adds: files.reduce((sum, file) => sum + file.adds, 0),
      dels: files.reduce((sum, file) => sum + file.dels, 0),
      modules: modules.length,
      risks: modules.reduce((sum, module) => sum + module.risks, 0) + (proposal ? countWarnings(proposal) : 0),
      estimated: estimatedFiles.length,
      estimatedLines: estimatedFiles.reduce((sum, file) => sum + file.adds + file.dels, 0),
    },
    tasks: countTasks(findMarkdown(data, TASKS_PATH)),
    problems: parses.flatMap((parse) => parse.problems),
  };
}
