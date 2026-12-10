import type { BlockContent, Blockquote, Data, Heading, Nodes, Parent, Root } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

export interface TodayProposedNode extends Parent {
  type: "todayProposed";
  children: BlockContent[];
  data?: Data;
}

declare module "mdast" {
  interface RootContentMap {
    todayProposed: TodayProposedNode;
  }
}

export type CalloutKind = "note" | "warning" | "decision";

const CALLOUT_MARKER = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION|DECISION)\][ \t]*\n?/i;
const CALLOUT_KIND_BY_MARKER: Record<string, CalloutKind> = {
  NOTE: "note",
  TIP: "note",
  IMPORTANT: "note",
  WARNING: "warning",
  CAUTION: "warning",
  DECISION: "decision",
};
const TODAY_PROPOSED_HEADING = /^today\s*(→|->)\s*proposed$/i;
const FALLBACK_SLUG = "section";

const markdownProcessor = unified().use(remarkParse).use(remarkGfm);

export function parseMarkdown(markdown: string): Root {
  return markdownProcessor.parse(markdown);
}

export function nodeText(node: Nodes): string {
  if (node.type === "text" || node.type === "inlineCode") return node.value;
  if ("children" in node) return node.children.map((child) => nodeText(child as Nodes)).join("");
  return "";
}

export function walk(node: Nodes, visit: (node: Nodes) => void): void {
  visit(node);
  if (!("children" in node)) return;
  for (const child of node.children) walk(child as Nodes, visit);
}

function slugBase(text: string): string {
  const slug = text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
  return slug || FALLBACK_SLUG;
}

export function createSlugger(): (text: string) => string {
  const occurrences = new Map<string, number>();
  return (text) => {
    const base = slugBase(text);
    const seen = occurrences.get(base) ?? 0;
    occurrences.set(base, seen + 1);
    return seen === 0 ? base : `${base}-${seen}`;
  };
}

export function assignHeadingIds(tree: Root): void {
  const slug = createSlugger();
  walk(tree, (node) => {
    if (node.type !== "heading") return;
    node.data = { ...node.data, hProperties: { ...node.data?.hProperties, id: slug(nodeText(node)) } };
  });
}

export function headingId(heading: Heading): string {
  const id = heading.data?.hProperties?.id;
  return typeof id === "string" ? id : "";
}

export function calloutKind(blockquote: Blockquote): CalloutKind | null {
  const firstParagraph = blockquote.children[0];
  if (firstParagraph?.type !== "paragraph") return null;
  const firstText = firstParagraph.children[0];
  if (firstText?.type !== "text") return null;
  const marker = CALLOUT_MARKER.exec(firstText.value)?.[1];
  return marker ? (CALLOUT_KIND_BY_MARKER[marker.toUpperCase()] ?? null) : null;
}

function convertCallout(blockquote: Blockquote): void {
  const kind = calloutKind(blockquote);
  const firstParagraph = blockquote.children[0];
  if (!kind || firstParagraph?.type !== "paragraph") return;
  const firstText = firstParagraph.children[0];
  if (firstText?.type !== "text") return;

  firstText.value = firstText.value.replace(CALLOUT_MARKER, "");
  if (firstText.value === "") firstParagraph.children.shift();
  const firstBreak = firstParagraph.children[0];
  if (firstBreak?.type === "break") firstParagraph.children.shift();
  if (firstParagraph.children.length === 0) blockquote.children.shift();
  blockquote.data = { ...blockquote.data, hName: "aside", hProperties: { dataCallout: kind } };
}

function isTodayProposedHeading(node: Nodes): boolean {
  return node.type === "heading" && TODAY_PROPOSED_HEADING.test(nodeText(node).trim());
}

function wrapTodayProposed(tree: Root): void {
  const headingIndex = tree.children.findIndex(isTodayProposedHeading);
  if (headingIndex === -1) return;
  const firstBodyIndex = headingIndex + 1;
  let endIndex = firstBodyIndex;
  while (endIndex < tree.children.length && tree.children[endIndex]?.type === "paragraph") endIndex += 1;
  if (endIndex === firstBodyIndex) return;

  const paragraphs = tree.children.slice(firstBodyIndex, endIndex) as BlockContent[];
  const wrapper: TodayProposedNode = {
    type: "todayProposed",
    children: paragraphs,
    data: { hName: "section", hProperties: { dataBlock: "today-proposed" } },
  };
  tree.children.splice(firstBodyIndex, paragraphs.length, wrapper);
}

export function remarkPlanDocument() {
  return (tree: Root): void => {
    assignHeadingIds(tree);
    walk(tree, (node) => {
      if (node.type === "blockquote") convertCallout(node);
    });
    wrapTodayProposed(tree);
  };
}
