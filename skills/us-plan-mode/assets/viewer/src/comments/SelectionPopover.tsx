import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { type CommentDraft, useComments } from "./useComments";

const DOC_ROOT_SELECTOR = "[data-doc-root]";
const HEADING_SELECTOR = "h1, h2, h3, h4, h5, h6";
const MAX_QUOTE_LENGTH = 400;
const POPOVER_OFFSET_PX = 8;

interface PopoverAnchor {
  top: number;
  left: number;
  target: Omit<CommentDraft, "body">;
}

function nearestHeadingAbove(root: Element, node: Node): HTMLElement | null {
  const headings = [...root.querySelectorAll<HTMLElement>(HEADING_SELECTOR)];
  const headingsAbove = headings.filter(
    (heading) => heading === node || (heading.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
  );
  return headingsAbove.at(-1) ?? null;
}

function headingLabel(heading: HTMLElement | null): string {
  return heading?.querySelector(".heading-text")?.textContent?.trim() ?? heading?.textContent?.trim() ?? "Top of the document";
}

function readSelectionAnchor(): PopoverAnchor | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const quote = selection.toString().trim();
  const startElement = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
  const docRoot = startElement?.closest<HTMLElement>(DOC_ROOT_SELECTOR);
  const docPath = docRoot?.dataset.docPath;
  if (!quote || !docRoot || !docPath || !docRoot.contains(range.endContainer)) return null;

  const heading = nearestHeadingAbove(docRoot, range.startContainer);
  const rect = range.getBoundingClientRect();
  return {
    top: rect.top - POPOVER_OFFSET_PX,
    left: rect.left + rect.width / 2,
    target: {
      docPath,
      headingId: heading?.id ?? "",
      headingText: headingLabel(heading),
      quote: quote.slice(0, MAX_QUOTE_LENGTH),
    },
  };
}

export function SelectionPopover() {
  const { addComment } = useComments();
  const [anchor, setAnchor] = useState<PopoverAnchor | null>(null);
  const [isWriting, setIsWriting] = useState(false);
  const [body, setBody] = useState("");
  const bodyInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isWriting) bodyInputRef.current?.focus();
  }, [isWriting]);

  useEffect(() => {
    if (isWriting) return;
    const syncAnchor = (): void => setAnchor(readSelectionAnchor());
    document.addEventListener("mouseup", syncAnchor);
    document.addEventListener("keyup", syncAnchor);
    window.addEventListener("scroll", syncAnchor, true);
    return () => {
      document.removeEventListener("mouseup", syncAnchor);
      document.removeEventListener("keyup", syncAnchor);
      window.removeEventListener("scroll", syncAnchor, true);
    };
  }, [isWriting]);

  if (!anchor) return null;

  const close = (): void => {
    setAnchor(null);
    setIsWriting(false);
    setBody("");
  };

  const save = (event: FormEvent): void => {
    event.preventDefault();
    const trimmedBody = body.trim();
    if (!trimmedBody) return;
    addComment({ ...anchor.target, body: trimmedBody });
    window.getSelection()?.removeAllRanges();
    close();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === "Escape") close();
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) save(event);
  };

  return (
    <div
      className={`selection-popover${isWriting ? " is-writing" : ""}`}
      style={{ top: anchor.top, left: anchor.left }}
      onMouseUp={(event) => event.stopPropagation()}
    >
      {isWriting ? (
        <form onSubmit={save}>
          <p className="selection-popover-quote">“{anchor.target.quote}”</p>
          <textarea
            ref={bodyInputRef}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Write a comment for Claude"
            rows={3}
          />
          <div className="selection-popover-actions">
            <button type="button" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="is-primary" disabled={!body.trim()}>
              Save
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="is-primary" onMouseDown={(event) => event.preventDefault()} onClick={() => setIsWriting(true)}>
          Comment
        </button>
      )}
    </div>
  );
}
