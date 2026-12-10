const TREE_PREFIX = /^[\s│├└─┬┼┤┐┘┌|`\\-]*/u;
const NOTE_SEPARATOR = /\s+#\s?/;

type CallStackChange = "removed" | "added" | "same";

interface CallStackRow {
  change: CallStackChange;
  treePrefix: string;
  content: string;
  note: string | null;
}

const CHANGE_BY_MARKER: Record<string, CallStackChange> = { "-": "removed", "+": "added" };

function parseCallStackRow(rawLine: string): CallStackRow {
  const change = CHANGE_BY_MARKER[rawLine[0] ?? ""] ?? "same";
  const hasMarker = rawLine[0] === "-" || rawLine[0] === "+" || rawLine[0] === " ";
  const body = hasMarker ? rawLine.slice(1) : rawLine;
  const treePrefix = TREE_PREFIX.exec(body)?.[0] ?? "";
  const [content = "", ...noteParts] = body.slice(treePrefix.length).split(NOTE_SEPARATOR);
  return { change, treePrefix, content, note: noteParts.length > 0 ? noteParts.join(" # ") : null };
}

export function parseCallStack(source: string): CallStackRow[] {
  return source
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map(parseCallStackRow);
}

export function CallStack({ source, title }: { source: string; title?: string }) {
  const rows = parseCallStack(source);
  return (
    <figure className="callstack">
      <figcaption className="fence-caption">
        <span className="fence-kind">Call stack</span>
        {title && <span className="fence-title">{title}</span>}
      </figcaption>
      <div className="callstack-rows">
        {rows.map((row, rowIndex) => (
          <div key={rowIndex} className={`callstack-row callstack-${row.change}`}>
            <span className="callstack-marker">{row.change === "removed" ? "−" : row.change === "added" ? "+" : ""}</span>
            <span className="callstack-tree">{row.treePrefix}</span>
            <span className="callstack-content">{row.content}</span>
            {row.note && <span className="callstack-note"># {row.note}</span>}
          </div>
        ))}
      </div>
    </figure>
  );
}
