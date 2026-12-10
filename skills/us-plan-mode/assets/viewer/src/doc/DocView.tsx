import { type ComponentPropsWithoutRef, useCallback, useEffect, useMemo, useRef } from "react";
import Markdown, { type Components, type ExtraProps } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useCommentMarks } from "../comments/useCommentMarks";
import { useComments } from "../comments/useComments";
import { KindBadge, LineCounts } from "../components/Counts";
import { Callout, isCalloutKind } from "../fences/Callout";
import { TodayProposed } from "../fences/TodayProposed";
import { remarkPlanDocument } from "../markdown/mdast";
import { usePlanModel } from "../model/ModelContext";
import { findPlannedFile } from "../model/parsePlan";
import { CHANGE_KINDS, type PlanModule, type PlannedFile } from "../model/types";
import { docHref, fileHref } from "../routing";
import { type Fence, FenceBoundary, renderFence } from "./codeRouter";
import { diffSectionPaths } from "./diffSections";
import { isExternalLink, resolveDocLink } from "./docLinks";

type HastElement = NonNullable<ExtraProps["node"]>;
type HeadingTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";

const REMARK_PLUGINS = [remarkGfm, remarkPlanDocument];
const LANGUAGE_CLASS_PREFIX = "language-";
const HEADING_TAGS: readonly HeadingTag[] = ["h1", "h2", "h3", "h4", "h5", "h6"];

function hastText(node: HastElement["children"][number]): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map(hastText).join("");
  return "";
}

function readFence(preNode: HastElement | undefined, sectionPaths: Map<number, string>): Fence | null {
  const codeNode = preNode?.children[0];
  if (codeNode?.type !== "element" || codeNode.tagName !== "code") return null;
  const classNames = codeNode.properties.className;
  const languageClass = Array.isArray(classNames)
    ? classNames.map(String).find((className) => className.startsWith(LANGUAGE_CLASS_PREFIX))
    : undefined;
  const meta = (codeNode.data as { meta?: unknown } | undefined)?.meta;
  const offset = preNode?.position?.start.offset;
  return {
    language: languageClass?.slice(LANGUAGE_CLASS_PREFIX.length) ?? "",
    meta: typeof meta === "string" ? meta : "",
    source: codeNode.children.map(hastText).join("").replace(/\n$/, ""),
    sectionPath: offset === undefined ? null : (sectionPaths.get(offset) ?? null),
  };
}

function headingComponent(tag: HeadingTag, docPath: string) {
  return function DocHeading({ node: _node, id, children, ...props }: ComponentPropsWithoutRef<HeadingTag> & ExtraProps) {
    const Tag = tag;
    return (
      <Tag id={id} {...props}>
        <span className="heading-text">{children}</span>
        {id && (
          <a className="heading-anchor" href={docHref(docPath, id)} aria-label="Link to this section">
            #
          </a>
        )}
      </Tag>
    );
  };
}

function SpecHeader({ module }: { module: PlanModule }) {
  const isEstimated = module.files.some((file) => file.estimated);
  return (
    <div className="spec-header">
      <span className="module-index">{String(module.index).padStart(2, "0")}</span>
      <LineCounts adds={module.adds} dels={module.dels} estimated={isEstimated} />
      <span className="spec-header-meta">
        {module.files.length} files · {module.risks} {module.risks === 1 ? "risk" : "risks"}
      </span>
    </div>
  );
}

interface DocViewProps {
  docPath: string;
  markdown: string;
  anchor?: string;
}

export function DocView({ docPath, markdown, anchor }: DocViewProps) {
  const model = usePlanModel();
  const rootRef = useRef<HTMLElement>(null);
  const module = model?.modules.find((candidate) => candidate.specPath === docPath);
  const sectionPaths = useMemo(() => diffSectionPaths(markdown), [markdown]);
  const plannedPaths = useMemo(() => new Set(model?.impacts.map((impact) => impact.path)), [model]);
  const { comments, focusedCommentId } = useComments();
  const hasPendingCommentFocus = comments.some((comment) => comment.id === focusedCommentId && comment.docPath === docPath);
  useCommentMarks(rootRef, docPath, markdown);

  const findFile = useCallback(
    (path: string): PlannedFile | undefined => findPlannedFile(module?.files ?? [], path) ?? findPlannedFile(model?.files ?? [], path),
    [model, module],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new docPath or anchor scrolls; a pending comment focus owns that scroll instead.
  useEffect(() => {
    if (hasPendingCommentFocus) return;
    if (!anchor) {
      window.scrollTo({ top: 0 });
      return;
    }
    document.getElementById(anchor)?.scrollIntoView({ block: "start" });
  }, [docPath, anchor]);

  const components = useMemo<Components>(() => {
    const headings = Object.fromEntries(HEADING_TAGS.map((tag) => [tag, headingComponent(tag, docPath)]));
    return {
      ...headings,
      pre: ({ node, children }) => {
        const fence = readFence(node, sectionPaths);
        if (!fence) return <pre>{children}</pre>;
        return <FenceBoundary fence={fence}>{renderFence(fence, findFile)}</FenceBoundary>;
      },
      code: ({ node: _node, className, children, ...props }) => {
        const inlineText = typeof children === "string" ? children : null;
        const changeKind = CHANGE_KINDS.find((kind) => kind === inlineText);
        if (changeKind) return <KindBadge kind={changeKind} />;
        const isPlannedPath = inlineText !== null && plannedPaths.has(inlineText);
        if (!isPlannedPath)
          return (
            <code className={className} {...props}>
              {children}
            </code>
          );
        return (
          <a className="file-link" href={fileHref(inlineText)} title="Open the predicted change of this file">
            <code className={className}>{children}</code>
          </a>
        );
      },
      a: ({ node: _node, href = "", children, ...props }) => {
        const isExternal = isExternalLink(href);
        const target = isExternal ? "_blank" : undefined;
        const rel = isExternal ? "noopener noreferrer" : undefined;
        return (
          <a {...props} href={resolveDocLink(docPath, href)} target={target} rel={rel}>
            {children}
          </a>
        );
      },
      aside: ({ node, children }) => {
        const kind = node?.properties.dataCallout;
        return isCalloutKind(kind) ? <Callout kind={kind}>{children}</Callout> : <aside>{children}</aside>;
      },
      section: ({ node, children }) => {
        const isTodayProposed = node?.properties.dataBlock === "today-proposed";
        return isTodayProposed ? <TodayProposed>{children}</TodayProposed> : <section>{children}</section>;
      },
      table: ({ node: _node, children, ...props }) => (
        <div className="table-wrap">
          <table {...props}>{children}</table>
        </div>
      ),
    };
  }, [docPath, sectionPaths, findFile, plannedPaths]);

  return (
    <article className="doc" ref={rootRef} data-doc-root="" data-doc-path={docPath}>
      {module && <SpecHeader module={module} />}
      <Markdown remarkPlugins={REMARK_PLUGINS} components={components}>
        {markdown}
      </Markdown>
    </article>
  );
}
