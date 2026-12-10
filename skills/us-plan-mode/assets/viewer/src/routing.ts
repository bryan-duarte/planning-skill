import { useEffect, useState } from "react";

export type Route = { view: "overview" } | { view: "doc"; path: string; anchor?: string } | { view: "file"; path: string };

const DOC_PREFIX = "/doc/";
const FILE_PREFIX = "/file/";

export function safeDecodeURIComponent(encoded: string): string {
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

export function parseHash(hash: string): Route {
  const target = hash.replace(/^#/, "");
  if (target.startsWith(DOC_PREFIX)) {
    const [encodedPath = "", encodedAnchor] = target.slice(DOC_PREFIX.length).split("#", 2);
    const anchor = encodedAnchor ? safeDecodeURIComponent(encodedAnchor) : undefined;
    return { view: "doc", path: safeDecodeURIComponent(encodedPath), anchor };
  }
  if (target.startsWith(FILE_PREFIX)) {
    return { view: "file", path: safeDecodeURIComponent(target.slice(FILE_PREFIX.length)) };
  }
  return { view: "overview" };
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

export function routeHref(route: Route): string {
  if (route.view === "doc") {
    const anchorSuffix = route.anchor ? `#${encodeURIComponent(route.anchor)}` : "";
    return `#${DOC_PREFIX}${encodePath(route.path)}${anchorSuffix}`;
  }
  if (route.view === "file") return `#${FILE_PREFIX}${encodePath(route.path)}`;
  return "#/";
}

export function docHref(path: string, anchor?: string): string {
  return routeHref({ view: "doc", path, anchor });
}

export function fileHref(path: string): string {
  return routeHref({ view: "file", path });
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    const syncRoute = (): void => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", syncRoute);
    return () => window.removeEventListener("hashchange", syncRoute);
  }, []);

  return route;
}
