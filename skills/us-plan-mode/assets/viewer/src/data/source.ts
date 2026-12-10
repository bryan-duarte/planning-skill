import { useEffect, useState } from "react";
import { type PlanData, parsePlanData } from "./planData";

declare global {
  interface Window {
    __PLAN_DATA__: unknown;
  }
}

const VERSION_POLL_INTERVAL_MS = 1500;

export type PlanSource = { status: "loading" } | { status: "ready"; data: PlanData; isLive: boolean } | { status: "error"; error: string };

type FetchOutcome = { ok: true; data: PlanData } | { ok: false; error: string };

async function fetchPlan(): Promise<FetchOutcome> {
  try {
    const response = await fetch("/api/plan", { cache: "no-store" });
    if (!response.ok) return { ok: false, error: `GET /api/plan returned ${response.status}` };
    const data = parsePlanData(await response.json());
    return data ? { ok: true, data } : { ok: false, error: "GET /api/plan returned an unexpected payload" };
  } catch (cause) {
    return { ok: false, error: `Cannot reach the plan server: ${String(cause)}` };
  }
}

async function fetchVersion(): Promise<string | null> {
  try {
    const response = await fetch("/api/version", { cache: "no-store" });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    const hasVersion = typeof payload === "object" && payload !== null && "version" in payload;
    return hasVersion && typeof payload.version === "string" ? payload.version : null;
  } catch {
    return null;
  }
}

function readEmbeddedPlan(): PlanSource | null {
  if (window.__PLAN_DATA__ == null) return null;
  const data = parsePlanData(window.__PLAN_DATA__);
  return data ? { status: "ready", data, isLive: false } : { status: "error", error: "The embedded plan data is malformed." };
}

export function usePlanSource(): PlanSource {
  const [source, setSource] = useState<PlanSource>(() => readEmbeddedPlan() ?? { status: "loading" });
  const isEmbedded = window.__PLAN_DATA__ != null;

  useEffect(() => {
    if (isEmbedded) return;
    let isCancelled = false;
    let loadedVersion: string | null = null;

    const load = async (): Promise<void> => {
      const outcome = await fetchPlan();
      if (isCancelled) return;
      if (!outcome.ok) {
        const failure: PlanSource = { status: "error", error: outcome.error };
        setSource((current) => (current.status === "ready" ? current : failure));
        return;
      }
      loadedVersion = outcome.data.version;
      setSource({ status: "ready", data: outcome.data, isLive: true });
    };

    const pollVersion = async (): Promise<void> => {
      const currentVersion = await fetchVersion();
      const hasChanged = currentVersion !== null && currentVersion !== loadedVersion;
      if (!isCancelled && hasChanged) await load();
    };

    void load();
    const timer = window.setInterval(() => void pollVersion(), VERSION_POLL_INTERVAL_MS);
    return () => {
      isCancelled = true;
      window.clearInterval(timer);
    };
  }, [isEmbedded]);

  return source;
}
