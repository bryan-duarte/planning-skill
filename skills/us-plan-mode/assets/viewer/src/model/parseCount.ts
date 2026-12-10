import type { ParsedCount } from "./types";

const ADDED_LINES = /\+\s*([\d,]+)/;
const DELETED_LINES = /[−-]\s*([\d,]+)/;
const ESTIMATE_MARKER = "~";

const EMPTY_COUNT: ParsedCount = { adds: 0, dels: 0, estimated: false, isPresent: false };

function readNumber(cell: string, pattern: RegExp): number | null {
  const digits = pattern.exec(cell)?.[1];
  return digits ? Number.parseInt(digits.replaceAll(",", ""), 10) : null;
}

export function parseCount(rawCell: string): ParsedCount {
  const cell = rawCell.replaceAll("`", "").trim();
  const adds = readNumber(cell, ADDED_LINES);
  const dels = readNumber(cell, DELETED_LINES);
  if (adds === null && dels === null) return EMPTY_COUNT;
  return { adds: adds ?? 0, dels: dels ?? 0, estimated: cell.startsWith(ESTIMATE_MARKER), isPresent: true };
}
