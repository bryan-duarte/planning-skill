import { nodeText, parseMarkdown, walk } from "../markdown/mdast";

const LEADING_PATH_NOISE = /^(\.\/|[ab]\/)/;

export function diffSectionPaths(markdown: string): Map<number, string> {
  const pathsByOffset = new Map<number, string>();
  let sectionPath: string | null = null;
  walk(parseMarkdown(markdown), (node) => {
    if (node.type === "heading") {
      const codeNode = node.depth >= 3 ? node.children.find((child) => child.type === "inlineCode") : undefined;
      sectionPath = codeNode ? nodeText(codeNode).trim().replace(LEADING_PATH_NOISE, "") : null;
      return;
    }
    const offset = node.position?.start.offset;
    const isDiffFence = node.type === "code" && node.lang === "diff";
    if (isDiffFence && sectionPath && offset !== undefined) pathsByOffset.set(offset, sectionPath);
  });
  return pathsByOffset;
}
