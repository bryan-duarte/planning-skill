import { createContext, useContext } from "react";
import type { PlanModel } from "./types";

export const ModelContext = createContext<PlanModel | null>(null);

export function usePlanModel(): PlanModel | null {
  return useContext(ModelContext);
}
