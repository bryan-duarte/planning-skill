import { type ReactNode, useEffect, useState } from "react";

const TOGGLE_SIDEBAR_KEY = "[";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

interface LayoutProps {
  sidebar: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}

export function Layout({ sidebar, aside, children }: LayoutProps) {
  const [isSidebarHidden, setIsSidebarHidden] = useState(false);

  useEffect(() => {
    const toggleOnKey = (event: KeyboardEvent): void => {
      const isToggleKey = event.key === TOGGLE_SIDEBAR_KEY && !event.metaKey && !event.ctrlKey && !event.altKey;
      if (!isToggleKey || isTypingTarget(event.target)) return;
      setIsSidebarHidden((current) => !current);
    };
    window.addEventListener("keydown", toggleOnKey);
    return () => window.removeEventListener("keydown", toggleOnKey);
  }, []);

  const layoutClasses = ["layout", isSidebarHidden ? "is-sidebar-hidden" : "", aside ? "has-aside" : ""].filter(Boolean).join(" ");
  return (
    <div className={layoutClasses}>
      {!isSidebarHidden && sidebar}
      <main className="main">{children}</main>
      {aside}
    </div>
  );
}
