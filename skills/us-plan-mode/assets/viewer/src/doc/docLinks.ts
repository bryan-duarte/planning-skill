import { docHref, safeDecodeURIComponent } from "../routing";

const EXTERNAL_LINK = /^([a-z][a-z\d+.-]*:|\/\/)/i;
const MARKDOWN_EXTENSION = ".md";

export function isExternalLink(href: string): boolean {
  return EXTERNAL_LINK.test(href);
}

function joinRelative(currentDocPath: string, relativePath: string): string {
  const segments = currentDocPath.split("/").slice(0, -1);
  for (const segment of relativePath.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") segments.pop();
    else segments.push(segment);
  }
  return segments.join("/");
}

export function resolveDocLink(currentDocPath: string, href: string): string {
  if (isExternalLink(href)) return href;
  const [encodedPath = "", encodedAnchor] = href.split("#", 2);
  const anchor = encodedAnchor ? safeDecodeURIComponent(encodedAnchor) : undefined;
  if (href.startsWith("#")) return docHref(currentDocPath, anchor);
  const relativePath = safeDecodeURIComponent(encodedPath);
  if (!relativePath.endsWith(MARKDOWN_EXTENSION)) return href;
  return docHref(joinRelative(currentDocPath, relativePath), anchor);
}
