import { useMemo } from "react";
import { TokenLine } from "./TokenLine";
import { languageForFence, tokenizeLines } from "./highlight";

interface CodeBlockProps {
  code: string;
  language: string;
  title?: string;
  error?: string;
}

export function CodeBlock({ code, language, title, error }: CodeBlockProps) {
  const lines = useMemo(() => tokenizeLines(code, languageForFence(language)), [code, language]);
  const hasHeader = Boolean(title || error || language);
  return (
    <figure className="code-block">
      {hasHeader && (
        <figcaption className="code-block-header">
          <span className="code-block-title">{title ?? language}</span>
          {error && (
            <span className="chip chip-danger" title={error}>
              Cannot render: {error}
            </span>
          )}
        </figcaption>
      )}
      <pre>
        <code>
          {lines.map((tokens, lineIndex) => (
            <div key={lineIndex} className="code-line">
              <TokenLine tokens={tokens} />
            </div>
          ))}
        </code>
      </pre>
    </figure>
  );
}
