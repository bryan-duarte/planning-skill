import { useContext, useEffect, useId, useState } from "react";
import { CodeBlock } from "../code/CodeBlock";
import { type Theme, ThemeContext } from "../theme";
import { type MermaidDiffColors, buildMermaidDiffSource, stripDiffMarkers } from "./mermaidDiffSource";

const MERMAID_URL = "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs";

const DIFF_COLORS: Record<Theme, MermaidDiffColors> = {
  dark: { removed: "#f85149", added: "#3fb950", removedFill: "#3c1618", addedFill: "#12321d" },
  light: { removed: "#cf222e", added: "#1a7f37", removedFill: "#ffebe9", addedFill: "#dafbe1" },
};

interface MermaidApi {
  initialize: (config: Record<string, unknown>) => void;
  render: (id: string, source: string) => Promise<{ svg: string }>;
}

let mermaidLoader: Promise<MermaidApi> | null = null;

function loadMermaid(): Promise<MermaidApi> {
  if (mermaidLoader) return mermaidLoader;
  const loader = import(/* @vite-ignore */ MERMAID_URL).then((module: { default: MermaidApi }) => module.default);
  loader.catch(() => {
    mermaidLoader = null;
  });
  mermaidLoader = loader;
  return loader;
}

type RenderState = { status: "loading" } | { status: "ready"; svg: string } | { status: "failed"; error: string };

async function renderDiagram(renderId: string, source: string, theme: Theme): Promise<string> {
  const mermaid = await loadMermaid();
  mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: theme === "dark" ? "dark" : "default" });
  try {
    const { svg } = await mermaid.render(renderId, source);
    return svg;
  } finally {
    document.getElementById(`d${renderId}`)?.remove();
  }
}

interface MermaidDiffProps {
  source: string;
  isDiff: boolean;
  title?: string;
}

export function MermaidDiff({ source, isDiff, title }: MermaidDiffProps) {
  const theme = useContext(ThemeContext);
  const renderId = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [renderState, setRenderState] = useState<RenderState>({ status: "loading" });
  const diagramSource = isDiff ? buildMermaidDiffSource(source, DIFF_COLORS[theme]) : source;

  useEffect(() => {
    let isCancelled = false;
    setRenderState({ status: "loading" });
    renderDiagram(renderId, diagramSource, theme)
      .then((svg) => {
        if (!isCancelled) setRenderState({ status: "ready", svg });
      })
      .catch((cause: unknown) => {
        if (!isCancelled) setRenderState({ status: "failed", error: String(cause) });
      });
    return () => {
      isCancelled = true;
    };
  }, [renderId, diagramSource, theme]);

  if (renderState.status === "failed") {
    const plainSource = isDiff ? stripDiffMarkers(source) : source;
    return <CodeBlock code={plainSource} language="mermaid" title={title} error={renderState.error} />;
  }
  return (
    <figure className="mermaid-figure">
      {(isDiff || title) && (
        <figcaption className="fence-caption">
          <span className="fence-kind">{isDiff ? "Flow change" : "Diagram"}</span>
          {title && <span className="fence-title">{title}</span>}
          {isDiff && (
            <span className="fence-legend">
              <span className="legend-removed">removed</span>
              <span className="legend-added">added</span>
            </span>
          )}
        </figcaption>
      )}
      {renderState.status === "loading" ? (
        <div className="mermaid-loading">Loading the diagram…</div>
      ) : (
        // biome-ignore lint/security/noDangerouslySetInnerHtml: Mermaid sanitizes the SVG with securityLevel "strict".
        <div className="mermaid-diagram" dangerouslySetInnerHTML={{ __html: renderState.svg }} />
      )}
    </figure>
  );
}
