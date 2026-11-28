"use client";

import { useEffect, useMemo, useState } from "react";
import { signIn } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { Github, Loader2, Lock, Search, Star, X } from "lucide-react";
import { useI18n } from "@/components/I18nProvider";
import { useToast } from "@/components/Toast";
import type { Key } from "@/lib/i18n/dict";

export const GH_ERR: Record<string, Key> = {
  github_not_found: "gh.err.notFound",
  github_rate: "gh.err.rate",
  github_forbidden: "gh.err.forbidden",
  github_token: "gh.err.token",
  github_network: "err.network",
  github_scope: "gh.err.scope",
  github_not_connected: "gh.err.notConnected",
  empty_repo: "gh.err.empty",
  rate_limit: "err.rate",
  repo: "gh.err.repo",
  not_linked: "gh.err.notLinked"
};

export const ghError = (code?: string): Key => GH_ERR[code ?? ""] ?? "gh.err.generic";

interface Status {
  configured: boolean;
  connected: boolean;
  login: string;
  canWrite: boolean;
  repos?: { fullName: string; description: string; private: boolean; branch: string; stars: number }[];
}

/** Модальное окно: импорт репозитория GitHub в новый проект */
export function GithubImportModal({ onClose, onImported }: { onClose: () => void; onImported: (id: string) => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [status, setStatus] = useState<Status | null>(null);
  const [url, setUrl] = useState("");
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    fetch("/api/github?repos=1")
      .then((r) => r.json())
      .then((s: Status) => setStatus(s))
      .catch(() => setStatus({ configured: false, connected: false, login: "", canWrite: false }));
  }, []);

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (status?.repos ?? []).filter((r) => !q || r.fullName.toLowerCase().includes(q));
  }, [status, filter]);

  const run = async (repo: string, branch?: string) => {
    if (!repo.trim() || busy) return;
    setBusy(repo);
    const res = await fetch("/api/github/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo, branch })
    }).catch(() => null);
    setBusy("");
    const data = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) return toast(t(ghError(data.error ?? "github_network")), "error");
    toast(t("gh.imported", { n: data.files }), "success");
    onImported(data.id);
  };

  return (
    <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-base/70 px-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        role="dialog"
        aria-label={t("gh.importTitle")}
        initial={{ opacity: 0, y: 30, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.95 }}
        transition={{ type: "spring", stiffness: 340, damping: 30 }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-3xl border border-fg/10 bg-raised p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Github size={18} /> {t("gh.importTitle")}
          </h2>
          <button onClick={onClose} aria-label={t("common.close")} className="rounded-full p-1.5 text-fg/50 hover:bg-fg/10 hover:text-fg">
            <X size={16} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(url);
          }}
          className="flex gap-2"
        >
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="owner/repo  или  https://github.com/…" className="min-w-0 flex-1 rounded-xl border border-fg/15 bg-fg/5 px-4 py-2.5 text-sm placeholder:text-fg/40 focus:border-violet-400/70" />
          <button type="submit" disabled={!url.trim() || !!busy} className="rounded-xl bg-fg px-4 py-2.5 text-sm font-semibold text-base disabled:opacity-50">
            {busy === url ? <Loader2 size={16} className="animate-spin" /> : t("gh.import")}
          </button>
        </form>
        <p className="mt-2 text-xs text-fg/40">{t("gh.publicHint")}</p>

        <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
          {!status && <div className="skeleton h-40 rounded-2xl" />}

          {status && !status.connected && status.configured && (
            <button onClick={() => signIn("github", { callbackUrl: "/dashboard?github=1" })} className="flex w-full items-center justify-center gap-2 rounded-xl border border-fg/20 py-3 text-sm font-semibold transition hover:bg-fg/10">
              <Github size={16} /> {t("gh.connect")}
            </button>
          )}
          {status && !status.configured && <p className="rounded-xl border border-dashed border-fg/15 p-4 text-xs text-fg/45">{t("gh.notConfigured")}</p>}

          {status?.connected && (
            <>
              <div className="relative mb-3">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg/40" />
                <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("gh.search", { login: status.login })} className="w-full rounded-xl border border-fg/10 bg-fg/5 py-2 pl-9 pr-3 text-sm placeholder:text-fg/40" />
              </div>
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {visible.map((repo, i) => (
                    <motion.li key={repo.fullName} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { delay: Math.min(i, 8) * 0.03 } }} exit={{ opacity: 0 }}>
                      <button onClick={() => void run(repo.fullName, repo.branch)} disabled={!!busy} className="flex w-full items-start gap-3 rounded-xl border border-fg/10 bg-fg/[.03] p-3 text-left transition hover:border-violet-400/50 hover:bg-fg/[.07] disabled:opacity-60">
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                            {repo.private && <Lock size={12} className="text-amber-300" />} {repo.fullName}
                          </p>
                          {repo.description && <p className="mt-0.5 line-clamp-1 text-xs text-fg/45">{repo.description}</p>}
                        </div>
                        {busy === repo.fullName ? <Loader2 size={15} className="animate-spin" /> : <span className="flex items-center gap-1 text-xs text-fg/40"><Star size={12} />{repo.stars}</span>}
                      </button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              {visible.length === 0 && <p className="py-6 text-center text-sm text-fg/40">{t("gh.noRepos")}</p>}
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

/** Выпадающее меню в проекте: привязка, pull и push */
export function GithubSync({ projectId, repo, branch, onChanged }: { projectId: string; repo: string | null; branch: string | null; onChanged: (patch: { repo: string | null; branch: string | null }, reload?: boolean) => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");

  const call = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(action);
    const res = await fetch(`/api/projects/${projectId}/github`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra })
    }).catch(() => null);
    setBusy("");
    const data = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) {
      if (data?.error === "github_scope" || data?.error === "github_not_connected") {
        toast(t(ghError(data.error)), "error");
        void signIn("github", { callbackUrl: window.location.pathname }, { scope: "read:user user:email repo" });
      } else toast(t(ghError(data?.error ?? "github_network")), "error");
      return null;
    }
    return data as Record<string, unknown>;
  };

  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 rounded-xl border border-fg/30 px-3 py-2 text-sm font-medium transition hover:border-fg" aria-expanded={open}>
        <Github size={15} /> <span className="hidden lg:inline">{repo ?? "GitHub"}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.96 }} className="absolute right-0 top-12 z-40 w-80 origin-top-right rounded-2xl border border-fg/10 bg-raised p-4 shadow-2xl">
            {repo ? (
              <div className="space-y-3">
                <p className="text-xs text-fg/50">{t("gh.linked")}</p>
                <a href={`https://github.com/${repo}/tree/${branch ?? ""}`} target="_blank" rel="noreferrer" className="block truncate text-sm font-semibold hover:underline">{repo} · {branch}</a>
                <input value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t("gh.commitMessage")} maxLength={200} className="w-full rounded-xl border border-fg/15 bg-fg/5 px-3 py-2 text-sm placeholder:text-fg/40" />
                <div className="grid grid-cols-2 gap-2">
                  <button disabled={!!busy} onClick={async () => {
                    const r = await call("push", { message });
                    if (r) toast(r.changed ? t("gh.pushed") : t("gh.nothing"), r.changed ? "success" : "info");
                  }} className="rounded-xl bg-fg py-2 text-sm font-semibold text-base disabled:opacity-60">
                    {busy === "push" ? <Loader2 size={14} className="mx-auto animate-spin" /> : t("gh.push")}
                  </button>
                  <button disabled={!!busy} onClick={async () => {
                    if (!window.confirm(t("gh.pullConfirm"))) return;
                    const r = await call("pull");
                    if (r) { toast(t("gh.pulled", { n: String(r.files) }), "success"); onChanged({ repo, branch }, true); }
                  }} className="rounded-xl border border-fg/25 py-2 text-sm font-semibold hover:bg-fg/10 disabled:opacity-60">
                    {busy === "pull" ? <Loader2 size={14} className="mx-auto animate-spin" /> : t("gh.pull")}
                  </button>
                </div>
                <button onClick={async () => { if (await call("unlink")) onChanged({ repo: null, branch: null }); }} className="text-xs text-rose-300 hover:underline">{t("gh.unlink")}</button>
              </div>
            ) : (
              <form onSubmit={async (e) => { e.preventDefault(); const r = await call("link", { repo: input }); if (r) onChanged({ repo: r.repo as string, branch: r.branch as string }); }} className="space-y-3">
                <p className="text-sm font-medium">{t("gh.linkTitle")}</p>
                <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="owner/repo" className="w-full rounded-xl border border-fg/15 bg-fg/5 px-3 py-2 text-sm placeholder:text-fg/40" />
                <button disabled={!input.trim() || !!busy} className="w-full rounded-xl bg-fg py-2 text-sm font-semibold text-base disabled:opacity-60">{t("gh.link")}</button>
              </form>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
