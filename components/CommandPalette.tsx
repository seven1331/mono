"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { useI18n } from "@/components/I18nProvider";
import { useTheme } from "@/components/ThemeProvider";
import { LANG_NAMES, type Key, type Lang } from "@/lib/i18n/dict";

interface Action {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

export const openPalette = () => window.dispatchEvent(new Event("mono:palette"));

export default function CommandPalette() {
  const { t, setLang } = useI18n();
  const { resolved, setTheme } = useTheme();
  const { status } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((v) => !v);
      }
    };
    const show = () => setOpen(true);
    window.addEventListener("keydown", toggle);
    window.addEventListener("mono:palette", show);
    return () => {
      window.removeEventListener("keydown", toggle);
      window.removeEventListener("mono:palette", show);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
      window.setTimeout(() => input.current?.focus(), 30);
    }
  }, [open]);

  const actions = useMemo<Action[]>(() => {
    const go = (path: string) => () => router.push(path);
    const list: Action[] = [
      { id: "home", label: t("cmd.home"), run: go("/") },
      { id: "market", label: t("cmd.market"), run: go("/marketplace") },
      { id: "theme", label: resolved === "light" ? t("cmd.themeDark") : t("cmd.themeLight"), run: () => setTheme(resolved === "light" ? "dark" : "light") },
      { id: "system", label: t("cmd.themeSystem"), run: () => setTheme("system") },
      ...(Object.keys(LANG_NAMES) as Lang[]).map((code) => ({
        id: `lang-${code}`,
        label: `${t("cmd.language")}: ${LANG_NAMES[code]}`,
        run: () => setLang(code)
      }))
    ];
    if (status === "authenticated") {
      list.unshift({ id: "dash", label: t("cmd.dashboard"), hint: "G", run: go("/dashboard") });
      list.push({ id: "out", label: t("cmd.signOut"), run: () => void signOut({ callbackUrl: "/" }) });
    } else if (status === "unauthenticated") {
      list.unshift({ id: "in", label: t("cmd.signIn"), run: go("/login") });
    }
    return list;
  }, [t, resolved, status, router, setTheme, setLang]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? actions.filter((a) => a.label.toLowerCase().includes(q)) : actions;
  }, [actions, query]);

  const run = (action?: Action) => {
    if (!action) return;
    setOpen(false);
    action.run();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[90] flex items-start justify-center bg-base/60 px-4 pt-[18vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={() => setOpen(false)}
        >
          <motion.div
            role="dialog"
            aria-label={t("cmd.title")}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-fg/10 bg-raised shadow-2xl"
            initial={{ opacity: 0, y: -20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <input
              ref={input}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setIndex(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setIndex((i) => (i + 1) % Math.max(filtered.length, 1));
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setIndex((i) => (i - 1 + filtered.length) % Math.max(filtered.length, 1));
                } else if (event.key === "Enter") {
                  run(filtered[index]);
                } else if (event.key === "Escape") {
                  setOpen(false);
                }
              }}
              placeholder={t("cmd.placeholder" as Key)}
              className="w-full border-b border-fg/10 bg-transparent px-5 py-4 text-sm text-fg placeholder:text-fg/40"
            />
            <ul className="max-h-72 overflow-y-auto p-2">
              {filtered.length === 0 && <li className="px-3 py-6 text-center text-sm text-fg/40">{t("cmd.empty")}</li>}
              {filtered.map((action, i) => (
                <li key={action.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => run(action)}
                    className="relative flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm text-fg/85"
                  >
                    {i === index && (
                      <motion.span layoutId="cmd-active" className="absolute inset-0 rounded-xl bg-fg/10" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                    )}
                    <span className="relative">{action.label}</span>
                    {action.hint && <kbd className="relative rounded border border-fg/15 px-1.5 text-[10px] text-fg/50">{action.hint}</kbd>}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
