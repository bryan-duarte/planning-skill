import { createContext, useCallback, useEffect, useState } from "react";
import { readStored, writeStored } from "./storage";

export type Theme = "dark" | "light";

const THEME_STORAGE_KEY = "plan-viewer:theme";

function initialTheme(): Theme {
  const storedTheme = readStored(THEME_STORAGE_KEY);
  if (storedTheme === "dark" || storedTheme === "light") return storedTheme;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const [theme, setTheme] = useState<Theme>(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === "dark" ? "light" : "dark";
      writeStored(THEME_STORAGE_KEY, next);
      return next;
    });
  }, []);

  return { theme, toggleTheme };
}

export const ThemeContext = createContext<Theme>("dark");
