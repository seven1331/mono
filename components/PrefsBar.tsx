"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useI18n } from "@/components/I18nProvider";
import { useTheme } from "@/components/ThemeProvider";
import { LANG_NAMES, type Lang } from "@/lib/i18n/dict";

export function ThemeToggle() {
  const { resolved, setTheme } = useTheme();
  const { t } = useI18n();
  const light = resolved === "light";

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.85, rotate: 20 }}
      onClick={() => setTheme(light ? "dark" : "light")}
      aria-label={t("prefs.theme")}
      title={t("prefs.theme")}
      className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-fg/15 text-fg/80 transition hover:border-fg/40 hover:text-fg"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.svg
          key={light ? "sun" : "moon"}
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ rotate: -90, opacity: 0, scale: 0.4 }}
          animate={{ rotate: 0, opacity: 1, scale: 1 }}
          exit={{ rotate: 90, opacity: 0, scale: 0.4 }}
          transition={{ duration: 0.22 }}
        >
          {light ? (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </>
          ) : (
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
          )}
        </motion.svg>
      </AnimatePresence>
    </motion.button>
  );
}

export function LangSwitcher() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const esc = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <motion.button
        type="button"
        whileTap={{ scale: 0.92 }}
        onClick={() => setOpen((v) => !v)}
        aria-label={t("prefs.language")}
        aria-expanded={open}
        className="flex h-9 items-center gap-1.5 rounded-full border border-fg/15 px-3 text-xs font-semibold uppercase tracking-wide text-fg/80 transition hover:border-fg/40 hover:text-fg"
      >
        {lang}
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="text-[9px]">▼</motion.span>
      </motion.button>
      <AnimatePresence>
        {open && (
          <motion.ul
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-11 z-50 w-40 origin-top-right overflow-hidden rounded-2xl border border-fg/10 bg-raised p-1 shadow-2xl"
          >
            {(Object.keys(LANG_NAMES) as Lang[]).map((code) => (
              <li key={code}>
                <button
                  type="button"
                  onClick={() => {
                    setLang(code);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition hover:bg-fg/10 ${code === lang ? "text-fg" : "text-fg/60"}`}
                >
                  {LANG_NAMES[code]}
                  {code === lang && <span className="text-xs">✓</span>}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function PrefsBar() {
  return (
    <div className="flex items-center gap-2">
      <LangSwitcher />
      <ThemeToggle />
    </div>
  );
}
