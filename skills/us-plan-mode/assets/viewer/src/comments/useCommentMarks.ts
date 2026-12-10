import { type RefObject, useEffect } from "react";
import { findQuoteRange } from "./findQuoteRange";
import { useComments } from "./useComments";

const HIGHLIGHT_NAME = "review-comment";

function supportsHighlights(): boolean {
  return typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";
}

export function useCommentMarks(rootRef: RefObject<HTMLElement>, docPath: string, renderKey: string): void {
  const { comments, focusedCommentId, requestFocus } = useComments();

  // biome-ignore lint/correctness/useExhaustiveDependencies: renderKey re-runs the marks after the markdown re-renders.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const docComments = comments.filter((comment) => comment.docPath === docPath);
    const rangesById = new Map(docComments.map((comment) => [comment.id, findQuoteRange(root, comment.quote)]));

    const focusedComment = docComments.find((comment) => comment.id === focusedCommentId);
    if (focusedComment) {
      const focusTarget =
        rangesById.get(focusedComment.id)?.startContainer.parentElement ?? document.getElementById(focusedComment.headingId);
      focusTarget?.scrollIntoView({ block: "center", behavior: "smooth" });
      requestFocus(null);
    }

    if (!supportsHighlights()) return;
    const ranges = [...rangesById.values()].filter((range): range is Range => range !== null);
    CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...ranges));
    return () => {
      CSS.highlights.delete(HIGHLIGHT_NAME);
    };
  }, [rootRef, docPath, renderKey, comments, focusedCommentId, requestFocus]);
}
