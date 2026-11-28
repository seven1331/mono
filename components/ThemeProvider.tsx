"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type Theme = "system" | "light" | "dark";

interface ThemeCtx {
  theme: Theme;
  resolved: "light" | "dark";
  setTheme: (theme: Theme) => void;
}

const Ctx = createContext<ThemeCtx | null>(null);

const systemPrefersLight = () => window.matchMedia("(prefers-color-scheme: light)").matches;

export function ThemeProvider({ initial, children }: { initial: Theme; children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(initial);
  const [resolved, setResolved] = useState<"light" | "dark">(initial === "light" ? "light" : "dark");

  const apply = useCallback((value: Theme) => {
    const next = value === "system" ? (systemPrefersLight() ? "light" : "dark") : value;
    document.documentElement.classList.toggle("light", next === "light");
    setResolved(next);
  }, []);

  useEffect(() => {
    apply(theme);
    if (theme !== "system") return;
    const query = window.matchMedia("(prefers-color-scheme: light)");
    const listener = () => apply("system");
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }, [theme, apply]);

  const setTheme = useCallback((next: Theme) => {
    const root = document.documentElement;
    root.classList.add("theme-transition");
    window.setTimeout(() => root.classList.remove("theme-transition"), 450);
    document.cookie = `mono-theme=${next}; path=/; max-age=31536000; samesite=lax`;
    setThemeState(next);
  }, []);

  const value = useMemo(() => ({ theme, resolved, setTheme }), [theme, resolved, setTheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTheme вне ThemeProvider");
  return ctx;
}

/** Скрипт в <head>: ставит класс темы до первой отрисовки, чтобы не было вспышки */
export const themeScript = `(function(){try{var m=document.cookie.match(/mono-theme=(\\w+)/);var t=m?m[1]:"system";var l=t==="light"||(t==="system"&&window.matchMedia("(prefers-color-scheme: light)").matches);document.documentElement.classList.toggle("light",l)}catch(e){}})()`;
