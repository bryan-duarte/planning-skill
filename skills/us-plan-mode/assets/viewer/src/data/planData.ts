export interface PlanData {
  path: string;
  version: string;
  files: Record<string, string>;
}

function isRecord(candidate: unknown): candidate is Record<string, unknown> {
  return typeof candidate === "object" && candidate !== null && !Array.isArray(candidate);
}

export function parsePlanData(payload: unknown): PlanData | null {
  if (!isRecord(payload) || !isRecord(payload.files)) return null;
  const { path, version, files } = payload;
  if (typeof path !== "string" || typeof version !== "string") return null;

  const markdownFiles: Record<string, string> = {};
  for (const [filePath, markdown] of Object.entries(files)) {
    if (typeof markdown !== "string") return null;
    markdownFiles[filePath] = markdown;
  }
  return { path, version, files: markdownFiles };
}
