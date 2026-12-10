import type { ReactNode } from "react";

export function TodayProposed({ children }: { children: ReactNode }) {
  return <section className="today-proposed">{children}</section>;
}
