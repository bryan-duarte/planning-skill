import { Component, type ReactNode } from "react";
import { CodeBlock } from "../code/CodeBlock";
import { CallStack } from "../fences/CallStack";
import { DiffCard } from "../fences/DiffCard";
import { MermaidDiff } from "../fences/MermaidDiff";
import { ServicesPlayer } from "../fences/services/ServicesPlayer";
import { parseUnifiedDiff } from "../model/parseUnifiedDiff";
import type { PlannedFile } from "../model/types";

export interface Fence {
  language: string;
  meta: string;
  source: string;
  sectionPath: string | null;
}

const FENCE_TITLE = /\[(.+)\]/;
const MERMAID_DIFF_META = /^diff\b/;

function fenceTitle(meta: string): string | undefined {
  return FENCE_TITLE.exec(meta)?.[1]?.trim();
}

function DiffFence({ fence, findFile }: { fence: Fence; findFile: (path: string) => PlannedFile | undefined }) {
  const { diffs, problems } = parseUnifiedDiff(fence.source);
  const namedDiffs = diffs.map((diff) => ({ ...diff, path: diff.path ?? fence.sectionPath }));
  const hasUnnamedDiff = namedDiffs.length === 0 || namedDiffs.some((diff) => diff.path === null);
  if (hasUnnamedDiff) {
    const error = problems[0] ?? "No file path. Add --- a/ and +++ b/ headers.";
    return <CodeBlock code={fence.source} language="diff" error={error} />;
  }
  return (
    <>
      {namedDiffs.map((diff, diffIndex) => (
        <DiffCard key={diffIndex} diff={diff} file={diff.path ? findFile(diff.path) : undefined} />
      ))}
    </>
  );
}

export function renderFence(fence: Fence, findFile: (path: string) => PlannedFile | undefined): ReactNode {
  const title = fenceTitle(fence.meta);
  switch (fence.language) {
    case "diff":
      return <DiffFence fence={fence} findFile={findFile} />;
    case "callstack":
      return <CallStack source={fence.source} title={title} />;
    case "mermaid":
      return <MermaidDiff source={fence.source} isDiff={MERMAID_DIFF_META.test(fence.meta)} title={title} />;
    case "services":
      return <ServicesPlayer source={fence.source} />;
    default:
      return <CodeBlock code={fence.source} language={fence.language} title={title} />;
  }
}

interface FenceBoundaryProps {
  fence: Fence;
  children: ReactNode;
}

interface FenceBoundaryState {
  error: string | null;
}

export class FenceBoundary extends Component<FenceBoundaryProps, FenceBoundaryState> {
  state: FenceBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): FenceBoundaryState {
    return { error: String(error) };
  }

  componentDidUpdate(previousProps: FenceBoundaryProps): void {
    const hasNewSource = previousProps.fence.source !== this.props.fence.source;
    if (hasNewSource && this.state.error !== null) this.setState({ error: null });
  }

  render() {
    if (this.state.error === null) return this.props.children;
    const { fence } = this.props;
    return <CodeBlock code={fence.source} language={fence.language} error={this.state.error} />;
  }
}
