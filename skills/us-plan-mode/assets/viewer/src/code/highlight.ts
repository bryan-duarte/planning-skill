import { Prism, type Token, normalizeTokens } from "prism-react-renderer";

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: "tsx",
  tsx: "tsx",
  mts: "tsx",
  js: "jsx",
  jsx: "jsx",
  mjs: "jsx",
  cjs: "jsx",
  py: "python",
  json: "json",
  css: "css",
  html: "markup",
  xml: "markup",
  svg: "markup",
  plist: "markup",
  md: "markdown",
  yml: "yaml",
  yaml: "yaml",
  go: "go",
  rs: "rust",
  swift: "swift",
  kt: "kotlin",
  sql: "sql",
  c: "c",
  h: "c",
  cpp: "cpp",
  graphql: "graphql",
};

const LANGUAGE_ALIASES: Record<string, string> = {
  ts: "tsx",
  typescript: "tsx",
  js: "jsx",
  javascript: "jsx",
  py: "python",
  html: "markup",
  xml: "markup",
  md: "markdown",
  yml: "yaml",
};

export function languageForPath(path: string): string {
  const extension = path.split(".").at(-1)?.toLowerCase() ?? "";
  return LANGUAGE_BY_EXTENSION[extension] ?? "plain";
}

export function languageForFence(fenceLanguage: string): string {
  const normalized = fenceLanguage.toLowerCase();
  return LANGUAGE_ALIASES[normalized] ?? normalized;
}

export function tokenizeLines(code: string, language: string): Token[][] {
  const grammar = Prism.languages[language];
  if (!grammar) return code.split("\n").map((line) => [{ types: ["plain"], content: line }]);
  return normalizeTokens(Prism.tokenize(code, grammar));
}
