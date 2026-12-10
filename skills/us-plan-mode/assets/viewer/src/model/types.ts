export type ChangeKind = "NEW" | "EDIT" | "DELETE";

export const CHANGE_KINDS: readonly ChangeKind[] = ["NEW", "EDIT", "DELETE"];

export interface DiffLine {
  type: "add" | "del" | "ctx";
  text: string;
  oldNo: number | null;
  newNo: number | null;
}

export interface Hunk {
  oldStart: number | null;
  newStart: number | null;
  symbol: string | null;
  lines: DiffLine[];
}

export interface ParsedDiff {
  path: string | null;
  kind: ChangeKind;
  hunks: Hunk[];
  adds: number;
  dels: number;
}

export interface ParsedCount {
  adds: number;
  dels: number;
  estimated: boolean;
  isPresent: boolean;
}

export type CountSource = "diff" | "table" | "none";

export interface PlannedFile {
  path: string;
  kind: ChangeKind;
  summary: string;
  moduleSlug: string;
  adds: number;
  dels: number;
  source: CountSource;
  estimated: boolean;
  mismatch: boolean;
  tableCount: ParsedCount | null;
  hunks: Hunk[];
  anchor: string;
}

export interface FileImpact {
  path: string;
  kind: ChangeKind;
  adds: number;
  dels: number;
  estimated: boolean;
  entries: PlannedFile[];
}

export interface PlanModule {
  slug: string;
  index: number;
  title: string;
  specPath: string;
  card: Record<string, string>;
  dependsOn: string[];
  files: PlannedFile[];
  adds: number;
  dels: number;
  risks: number;
}

export interface PlanProblem {
  specPath: string;
  message: string;
}

export interface PlanTotals {
  files: number;
  adds: number;
  dels: number;
  modules: number;
  risks: number;
  estimated: number;
  estimatedLines: number;
}

export interface PlanModel {
  title: string;
  epigraph: string | null;
  path: string;
  modules: PlanModule[];
  files: PlannedFile[];
  impacts: FileImpact[];
  totals: PlanTotals;
  tasks: { done: number; total: number };
  problems: PlanProblem[];
}
