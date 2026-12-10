import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { readStored, writeStored } from "../storage";

export interface ReviewComment {
  id: string;
  docPath: string;
  headingId: string;
  headingText: string;
  quote: string;
  body: string;
  createdAt: string;
}

export type CommentDraft = Omit<ReviewComment, "id" | "createdAt">;

interface CommentsApi {
  comments: ReviewComment[];
  addComment: (draft: CommentDraft) => void;
  removeComment: (id: string) => void;
  clearComments: () => void;
  isPanelOpen: boolean;
  setPanelOpen: (isOpen: boolean) => void;
  focusedCommentId: string | null;
  requestFocus: (id: string | null) => void;
}

const COMMENTS_STORAGE_PREFIX = "plan-viewer:comments:";
const COMMENT_FIELDS = ["id", "docPath", "headingId", "headingText", "quote", "body", "createdAt"] as const;

const CommentsContext = createContext<CommentsApi | null>(null);

function isReviewComment(candidate: unknown): candidate is ReviewComment {
  if (typeof candidate !== "object" || candidate === null) return false;
  const fields = candidate as Record<string, unknown>;
  return COMMENT_FIELDS.every((field) => typeof fields[field] === "string");
}

function loadComments(storageKey: string): ReviewComment[] {
  const serialized = readStored(storageKey);
  if (!serialized) return [];
  try {
    const stored: unknown = JSON.parse(serialized);
    return Array.isArray(stored) ? stored.filter(isReviewComment) : [];
  } catch {
    return [];
  }
}

function newCommentId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function CommentsProvider({ planPath, children }: { planPath: string; children: ReactNode }) {
  const storageKey = `${COMMENTS_STORAGE_PREFIX}${planPath}`;
  const [comments, setComments] = useState<ReviewComment[]>(() => loadComments(storageKey));
  const [loadedKey, setLoadedKey] = useState(storageKey);
  const [isPanelOpen, setPanelOpen] = useState(false);
  const [focusedCommentId, requestFocus] = useState<string | null>(null);

  if (loadedKey !== storageKey) {
    setLoadedKey(storageKey);
    setComments(loadComments(storageKey));
  }

  useEffect(() => {
    writeStored(storageKey, JSON.stringify(comments));
  }, [storageKey, comments]);

  const addComment = useCallback((draft: CommentDraft) => {
    const comment: ReviewComment = { ...draft, id: newCommentId(), createdAt: new Date().toISOString() };
    setComments((current) => [...current, comment]);
    setPanelOpen(true);
  }, []);

  const removeComment = useCallback((id: string) => {
    setComments((current) => current.filter((comment) => comment.id !== id));
  }, []);

  const clearComments = useCallback(() => setComments([]), []);

  const api = useMemo<CommentsApi>(
    () => ({ comments, addComment, removeComment, clearComments, isPanelOpen, setPanelOpen, focusedCommentId, requestFocus }),
    [comments, addComment, removeComment, clearComments, isPanelOpen, focusedCommentId],
  );
  return <CommentsContext.Provider value={api}>{children}</CommentsContext.Provider>;
}

export function useComments(): CommentsApi {
  const api = useContext(CommentsContext);
  if (!api) throw new Error("useComments must be called inside <CommentsProvider>.");
  return api;
}
