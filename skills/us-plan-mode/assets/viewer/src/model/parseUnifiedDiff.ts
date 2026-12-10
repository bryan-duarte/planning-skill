import type { ChangeKind, DiffLine, Hunk, ParsedDiff } from "./types";

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/;
const LEGACY_MARKER_SPACE = /^([+-]) /;
const LEGACY_HEADER = /^\/\/ (\S+)(?: \((.+)\))?\s*$/;
const OLD_FILE_HEADER = "--- ";
const NEW_FILE_HEADER = "+++ ";
const NO_NEWLINE_MARKER = "\\";
const DEV_NULL = "/dev/null";
const GIT_SIDE_PREFIX = /^[ab]\//;
const GIT_EXTENDED_HEADER = /^(diff --git |index |(new|deleted) file mode|old mode|new mode|similarity index|rename (from|to) )/;

export interface UnifiedDiffParse {
  diffs: ParsedDiff[];
  problems: string[];
}

interface DiffBuilder {
  oldPath: string | null | undefined;
  newPath: string | null | undefined;
  hunks: Hunk[];
  nextOldNo: number | null;
  nextNewNo: number | null;
}

function createBuilder(): DiffBuilder {
  return { oldPath: undefined, newPath: undefined, hunks: [], nextOldNo: null, nextNewNo: null };
}

function headerPath(headerLine: string): string | null {
  const rawPath = headerLine.slice(OLD_FILE_HEADER.length).split("\t")[0]?.trim() ?? "";
  return rawPath === DEV_NULL ? null : rawPath.replace(GIT_SIDE_PREFIX, "");
}

function kindFromSides(builder: DiffBuilder): ChangeKind {
  if (builder.oldPath === null) return "NEW";
  if (builder.newPath === null) return "DELETE";
  return "EDIT";
}

function finishDiff(builder: DiffBuilder): ParsedDiff {
  const lines = builder.hunks.flatMap((hunk) => hunk.lines);
  return {
    path: builder.newPath ?? builder.oldPath ?? null,
    kind: kindFromSides(builder),
    hunks: builder.hunks,
    adds: lines.filter((line) => line.type === "add").length,
    dels: lines.filter((line) => line.type === "del").length,
  };
}

function hasContent(builder: DiffBuilder): boolean {
  return builder.hunks.length > 0 || builder.oldPath !== undefined || builder.newPath !== undefined;
}

function currentHunk(builder: DiffBuilder): Hunk {
  const lastHunk = builder.hunks.at(-1);
  if (lastHunk) return lastHunk;
  const implicitHunk: Hunk = { oldStart: null, newStart: null, symbol: null, lines: [] };
  builder.hunks.push(implicitHunk);
  return implicitHunk;
}

function appendLine(builder: DiffBuilder, rawLine: string): void {
  const marker = rawLine[0];
  const type: DiffLine["type"] = marker === "+" ? "add" : marker === "-" ? "del" : "ctx";
  const hasMarker = marker === "+" || marker === "-" || marker === " ";
  const text = hasMarker ? rawLine.slice(1) : rawLine;
  const oldNo = type === "add" ? null : builder.nextOldNo;
  const newNo = type === "del" ? null : builder.nextNewNo;
  if (oldNo !== null) builder.nextOldNo = oldNo + 1;
  if (newNo !== null) builder.nextNewNo = newNo + 1;
  currentHunk(builder).lines.push({ type, text, oldNo, newNo });
}

function startHunk(builder: DiffBuilder, match: RegExpExecArray): void {
  const oldStart = Number(match[1]);
  const newStart = Number(match[3]);
  builder.hunks.push({ oldStart, newStart, symbol: match[5]?.trim() || null, lines: [] });
  builder.nextOldNo = oldStart;
  builder.nextNewNo = newStart;
}

function parseLegacyDiff(lines: string[], legacyMatch: RegExpExecArray): ParsedDiff {
  const builder = createBuilder();
  builder.oldPath = legacyMatch[1] ?? null;
  builder.newPath = legacyMatch[1] ?? null;
  builder.hunks.push({ oldStart: null, newStart: null, symbol: legacyMatch[2] ?? null, lines: [] });
  for (const line of lines.slice(1)) appendLine(builder, line.replace(LEGACY_MARKER_SPACE, "$1"));
  return finishDiff(builder);
}

function trimBlankEdges(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]?.trim() === "") start += 1;
  while (end > start && lines[end - 1]?.trim() === "") end -= 1;
  return lines.slice(start, end);
}

export function parseUnifiedDiff(source: string): UnifiedDiffParse {
  const lines = trimBlankEdges(source.split("\n"));
  const legacyMatch = LEGACY_HEADER.exec(lines[0] ?? "");
  if (legacyMatch) return { diffs: [parseLegacyDiff(lines, legacyMatch)], problems: [] };

  const diffs: ParsedDiff[] = [];
  const problems: string[] = [];
  let builder = createBuilder();

  lines.forEach((line, lineIndex) => {
    const startsFileSection = line.startsWith(OLD_FILE_HEADER) && lines[lineIndex + 1]?.startsWith(NEW_FILE_HEADER);
    if (startsFileSection) {
      if (hasContent(builder)) diffs.push(finishDiff(builder));
      builder = createBuilder();
      builder.oldPath = headerPath(line);
      return;
    }
    const isNewFileHeader = line.startsWith(NEW_FILE_HEADER) && lines[lineIndex - 1]?.startsWith(OLD_FILE_HEADER);
    if (isNewFileHeader) {
      builder.newPath = headerPath(line);
      return;
    }
    if (line.startsWith("@@")) {
      const hunkMatch = HUNK_HEADER.exec(line);
      if (hunkMatch) startHunk(builder, hunkMatch);
      else problems.push(`Unreadable hunk header: ${line}`);
      return;
    }
    const isMetadataLine = line.startsWith(NO_NEWLINE_MARKER) || GIT_EXTENDED_HEADER.test(line);
    if (isMetadataLine) return;
    appendLine(builder, line);
  });

  if (hasContent(builder)) diffs.push(finishDiff(builder));
  return { diffs, problems };
}
