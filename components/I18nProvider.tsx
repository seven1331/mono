"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { dict, LOCALES, type Key, type Lang } from "@/lib/i18n/dict";

interface I18n {
  lang: Lang;
  locale: string;
  setLang: (lang: Lang) => void;
  t: (key: Key, vars?: Record<string, string | number>) => string;
}

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    document.cookie = `mono-lang=${next}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next;
  }, []);

  const value = useMemo<I18n>(
    () => ({
      lang,
      locale: LOCALES[lang],
      setLang,
      t: (key, vars) => {
        const text = dict[lang][key] ?? dict.ru[key] ?? key;
        return vars ? text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? "")) : text;
      }
    }),
    [lang, setLang]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n вне I18nProvider");
  return ctx;
}
