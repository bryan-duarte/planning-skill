import { useCopyFeedback } from "../clipboard";
import { docHref } from "../routing";
import { type ReviewComment, useComments } from "./useComments";

const COPY_FEEDBACK_MS = 1500;

function quoteBlock(quote: string): string {
  return quote
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
}

function groupByDocument(comments: ReviewComment[]): [string, ReviewComment[]][] {
  const commentsByDoc = new Map<string, ReviewComment[]>();
  for (const comment of comments) commentsByDoc.set(comment.docPath, [...(commentsByDoc.get(comment.docPath) ?? []), comment]);
  return [...commentsByDoc.entries()];
}

export function formatCommentsMarkdown(planTitle: string, planPath: string, comments: ReviewComment[]): string {
  const sections = groupByDocument(comments).flatMap(([docPath, docComments]) =>
    docComments.map((comment) => `### ${docPath} › ${comment.headingText}\n${quoteBlock(comment.quote)}\n${comment.body}`),
  );
  return [`## Review comments: ${planTitle}`, `Plan: ${planPath}`, ...sections].join("\n\n");
}

interface CommentsPanelProps {
  planTitle: string;
  planPath: string;
  openDocPath: string | null;
}

export function CommentsPanel({ planTitle, planPath, openDocPath }: CommentsPanelProps) {
  const { comments, removeComment, clearComments, setPanelOpen, requestFocus } = useComments();
  const { copyStatus, copy } = useCopyFeedback(COPY_FEEDBACK_MS);

  const confirmClear = (): void => {
    const isConfirmed = window.confirm("Delete every comment? They exist only in this browser.");
    if (isConfirmed) clearComments();
  };

  const openComment = (comment: ReviewComment): void => {
    requestFocus(comment.id);
    const isCommentDocOpen = comment.docPath === openDocPath;
    if (!isCommentDocOpen) window.location.hash = docHref(comment.docPath, comment.headingId || undefined);
  };

  return (
    <aside className="comments-panel" aria-label="Review comments">
      <header className="comments-panel-header">
        <h2>Comments ({comments.length})</h2>
        <button
          type="button"
          className="is-primary"
          onClick={() => void copy(formatCommentsMarkdown(planTitle, planPath, comments))}
          disabled={comments.length === 0}
        >
          {copyStatus === "copied" ? "Copied" : copyStatus === "failed" ? "Copy failed" : "Copy comments"}
        </button>
        <button type="button" className="icon-button" onClick={() => setPanelOpen(false)} aria-label="Close the comments">
          ×
        </button>
      </header>
      {comments.length === 0 ? (
        <p className="comments-empty">Select text in a document, then click Comment.</p>
      ) : (
        groupByDocument(comments).map(([docPath, docComments]) => (
          <section key={docPath} className="comments-group">
            <h3>{docPath}</h3>
            {docComments.map((comment) => (
              <article key={comment.id} className="comment-item">
                <button type="button" className="comment-open" onClick={() => openComment(comment)}>
                  <span className="comment-section">{comment.headingText}</span>
                  <span className="comment-quote">“{comment.quote}”</span>
                  <span className="comment-body">{comment.body}</span>
                </button>
                <button type="button" className="icon-button" onClick={() => removeComment(comment.id)} aria-label="Delete the comment">
                  ×
                </button>
              </article>
            ))}
          </section>
        ))
      )}
      {comments.length > 0 && (
        <footer className="comments-panel-footer">
          <button type="button" className="is-danger" onClick={confirmClear}>
            Clear all
          </button>
        </footer>
      )}
    </aside>
  );
}
