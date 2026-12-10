import { useMemo, useState } from "react";
import { useCopyFeedback } from "../clipboard";
import { TokenLine } from "../code/TokenLine";
import { languageForPath, tokenizeLines } from "../code/highlight";
import { KindBadge, LineCounts } from "../components/Counts";
import type { DiffLine, Hunk, ParsedDiff, PlannedFile } from "../model/types";

const COLLAPSIBLE_CONTEXT_RUN = 8;
const CONTEXT_KEPT_AT_EDGES = 3;
const PATH_COPY_FEEDBACK_MS = 1200;
const LINE_MARKERS: Record<DiffLine["type"], string> = { add: "+", del: "−", ctx: " " };

type HunkRow =
  | { type: "line"; line: DiffLine; lineIndex: number }
  | { type: "gap"; gapKey: string; hiddenRows: { line: DiffLine; lineIndex: number }[] };

function contextRunEnd(lines: DiffLine[], start: number): number {
  let end = start;
  while (end < lines.length && lines[end]?.type === "ctx") end += 1;
  return end;
}

function buildHunkRows(hunk: Hunk, hunkIndex: number): HunkRow[] {
  const rows: HunkRow[] = [];
  let lineIndex = 0;
  while (lineIndex < hunk.lines.length) {
    const runEnd = contextRunEnd(hunk.lines, lineIndex);
    const runLength = runEnd - lineIndex;
    if (runLength <= COLLAPSIBLE_CONTEXT_RUN) {
      const stop = Math.max(runEnd, lineIndex + 1);
      for (let index = lineIndex; index < stop; index += 1) {
        const line = hunk.lines[index];
        if (line) rows.push({ type: "line", line, lineIndex: index });
      }
      lineIndex = stop;
      continue;
    }
    const keepBefore = lineIndex === 0 ? 0 : CONTEXT_KEPT_AT_EDGES;
    const keepAfter = runEnd === hunk.lines.length ? 0 : CONTEXT_KEPT_AT_EDGES;
    const hiddenStart = lineIndex + keepBefore;
    const hiddenEnd = runEnd - keepAfter;
    const toRow = (index: number) => ({ line: hunk.lines[index] as DiffLine, lineIndex: index });
    for (let index = lineIndex; index < hiddenStart; index += 1) rows.push({ type: "line", ...toRow(index) });
    const hiddenRows = Array.from({ length: hiddenEnd - hiddenStart }, (_, offset) => toRow(hiddenStart + offset));
    rows.push({ type: "gap", gapKey: `${hunkIndex}:${hiddenStart}`, hiddenRows });
    for (let index = hiddenEnd; index < runEnd; index += 1) rows.push({ type: "line", ...toRow(index) });
    lineIndex = runEnd;
  }
  return rows;
}

function hunkHeader(hunk: Hunk): string {
  const hasLineNumbers = hunk.oldStart !== null && hunk.newStart !== null;
  if (!hasLineNumbers) return hunk.symbol ? `(${hunk.symbol})` : "Snippet, no line numbers";
  const oldCount = hunk.lines.filter((line) => line.type !== "add").length;
  const newCount = hunk.lines.filter((line) => line.type !== "del").length;
  return `@@ -${hunk.oldStart},${oldCount} +${hunk.newStart},${newCount} @@`;
}

function DiffRow({ line, tokens }: { line: DiffLine; tokens: Parameters<typeof TokenLine>[0]["tokens"] }) {
  return (
    <div className={`diff-row diff-${line.type}`}>
      <span className="diff-gutter">{line.oldNo ?? ""}</span>
      <span className="diff-gutter">{line.newNo ?? ""}</span>
      <span className="diff-marker">{LINE_MARKERS[line.type]}</span>
      <code className="diff-code">
        <TokenLine tokens={tokens} />
      </code>
    </div>
  );
}

interface HunkViewProps {
  hunk: Hunk;
  hunkIndex: number;
  language: string;
}

function HunkView({ hunk, hunkIndex, language }: HunkViewProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [expandedGaps, setExpandedGaps] = useState<ReadonlySet<string>>(new Set());
  const rows = useMemo(() => buildHunkRows(hunk, hunkIndex), [hunk, hunkIndex]);
  const tokenLines = useMemo(() => tokenizeLines(hunk.lines.map((line) => line.text).join("\n"), language), [hunk, language]);

  const expandGap = (gapKey: string): void => setExpandedGaps((current) => new Set(current).add(gapKey));

  return (
    <div className={`diff-hunk${hunk.oldStart === null ? " has-no-line-numbers" : ""}`}>
      <button type="button" className="diff-hunk-header" onClick={() => setIsCollapsed((current) => !current)} aria-expanded={!isCollapsed}>
        <span className="chevron">{isCollapsed ? "▸" : "▾"}</span>
        <span className="diff-hunk-range">{hunkHeader(hunk)}</span>
        {hunk.symbol && hunk.oldStart !== null && <span className="diff-hunk-symbol">{hunk.symbol}</span>}
      </button>
      {!isCollapsed &&
        rows.map((row) => {
          if (row.type === "line") {
            return <DiffRow key={row.lineIndex} line={row.line} tokens={tokenLines[row.lineIndex]} />;
          }
          if (expandedGaps.has(row.gapKey)) {
            return row.hiddenRows.map((hidden) => (
              <DiffRow key={hidden.lineIndex} line={hidden.line} tokens={tokenLines[hidden.lineIndex]} />
            ));
          }
          return (
            <button key={row.gapKey} type="button" className="diff-gap" onClick={() => expandGap(row.gapKey)}>
              ⋯ {row.hiddenRows.length} unchanged lines
            </button>
          );
        })}
    </div>
  );
}

interface DiffCardProps {
  diff: ParsedDiff;
  file?: PlannedFile;
}

export function DiffCard({ diff, file }: DiffCardProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const { copyStatus, copy } = useCopyFeedback(PATH_COPY_FEEDBACK_MS);
  const path = diff.path ?? file?.path ?? "unknown file";
  const language = languageForPath(path);

  return (
    <section className="diff-card">
      <header className="diff-card-header">
        <button type="button" className="diff-card-path" onClick={() => void copy(path)} title="Copy the path">
          {path}
          {copyStatus === "copied" && <span className="copied-note">copied</span>}
        </button>
        <KindBadge kind={file?.kind ?? diff.kind} />
        <LineCounts adds={diff.adds} dels={diff.dels} />
        {file?.mismatch && file.tableCount && (
          <span className="chip chip-danger" title="The fence count and the Files table count differ">
            count mismatch · table +{file.tableCount.adds} −{file.tableCount.dels}
          </span>
        )}
        <button
          type="button"
          className="icon-button"
          onClick={() => setIsCollapsed((current) => !current)}
          aria-label={isCollapsed ? "Expand the diff" : "Collapse the diff"}
        >
          {isCollapsed ? "▸" : "▾"}
        </button>
      </header>
      {!isCollapsed && (
        <div className="diff-body">
          {diff.hunks.map((hunk, hunkIndex) => (
            <HunkView key={hunkIndex} hunk={hunk} hunkIndex={hunkIndex} language={language} />
          ))}
        </div>
      )}
    </section>
  );
}
