"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { FolderGit2, Github, KanbanSquare, Loader2, LogOut, Plus, Search, ShoppingBag, Trash2, Users, X } from "lucide-react";
import Logo from "@/components/Logo";
import PrefsBar from "@/components/PrefsBar";
import BoardTab from "@/components/BoardTab";
import SharePanel, { Avatar } from "@/components/SharePanel";
import { GithubImportModal } from "@/components/GithubPanel";
import { Counter, SpotlightCard } from "@/components/fx";
import { openPalette } from "@/components/CommandPalette";
import { useI18n } from "@/components/I18nProvider";
import { useToast } from "@/components/Toast";
import { cn } from "@/lib/utils";
import type { Key } from "@/lib/i18n/dict";

interface ProjectItem {
  id: string;
  title: string;
  description: string;
  ownerId: string;
  repo: string | null;
  updatedAt: string;
  owner: { name: string };
  access: "owner" | "editor" | "viewer";
  _count: { files: number; members: number };
}

type Tab = "projects" | "board" | "team";
type Filter = "all" | "mine" | "shared";

const TABS: { id: Tab; label: Key; icon: typeof FolderGit2 }[] = [
  { id: "projects", label: "dash.projects", icon: FolderGit2 },
  { id: "board", label: "dash.board", icon: KanbanSquare },
  { id: "team", label: "dash.team", icon: Users }
];

const ACCESS_KEY: Record<string, Key> = { owner: "share.owner", editor: "share.editor", viewer: "share.viewer" };

function Dashboard() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const { status, data: session } = useSession();

  const initialTab = params.get("tab");
  const [tab, setTab] = useState<Tab>(initialTab === "board" || initialTab === "team" ? initialTab : "projects");
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(params.get("github") === "1");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState<ProjectItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [boardProjectId, setBoardProjectId] = useState(params.get("project") ?? "");
  const [teamProjectId, setTeamProjectId] = useState("");

  useEffect(() => {
    if (status === "unauthenticated") router.push("/login");
  }, [status, router]);

  useEffect(() => {
    if (status !== "authenticated") return;
    fetch("/api/projects")
      .then(async (res) => res.ok && setProjects((await res.json()) as ProjectItem[]))
      .finally(() => setLoading(false));
  }, [status]);

  const userId = session?.user?.id;
  const owned = useMemo(() => projects.filter((p) => p.access === "owner"), [projects]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter === "mine" && p.ownerId !== userId) return false;
      if (filter === "shared" && p.ownerId === userId) return false;
      return !q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    });
  }, [projects, query, filter, userId]);

  const activeBoardId = projects.some((p) => p.id === boardProjectId) ? boardProjectId : (projects[0]?.id ?? "");
  const activeTeamId = owned.some((p) => p.id === teamProjectId) ? teamProjectId : (owned[0]?.id ?? "");

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setCreating(true);
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description })
    }).catch(() => null);
    setCreating(false);
    if (!res?.ok) return setError(t(res?.status === 429 ? "dash.limit" : "err.generic"));
    const project = (await res.json()) as { id: string };
    router.push(`/project/${project.id}`);
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    const res = await fetch(`/api/projects/${toDelete.id}`, { method: "DELETE" }).catch(() => null);
    setDeleting(false);
    if (!res?.ok) return toast(t("err.generic"), "error");
    setProjects((prev) => prev.filter((p) => p.id !== toDelete.id));
    setToDelete(null);
    toast(t("dash.deleted"), "success");
  };

  const filters: { id: Filter; label: Key }[] = [
    { id: "all", label: "dash.fAll" },
    { id: "mine", label: "dash.fMine" },
    { id: "shared", label: "dash.fShared" }
  ];

  if (status !== "authenticated") {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-fg/70" />
      </main>
    );
  }

  const totalFiles = projects.reduce((sum, p) => sum + p._count.files, 0);
  const sharedCount = projects.filter((p) => p._count.members > 0 || p.ownerId !== userId).length;

  return (
    <main className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-fg/10 bg-base/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-6 py-4">
          <Logo className="text-xl" />
          <div className="flex items-center gap-2 sm:gap-3">
            <button onClick={openPalette} className="hidden items-center gap-2 rounded-full border border-fg/15 px-3 py-2 text-xs text-fg/55 transition hover:border-fg/40 hover:text-fg sm:flex">
              <Search size={13} /> {t("cmd.open")} <kbd className="rounded border border-fg/20 px-1">⌘K</kbd>
            </button>
            <Link href="/marketplace" className="flex items-center gap-2 rounded-full border border-fg/20 px-4 py-2 text-sm transition hover:border-fg/60">
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">{t("nav.market")}</span>
            </Link>
            <PrefsBar />
            <div className="hidden items-center gap-2 md:flex" title={session.user.email ?? ""}>
              <Avatar name={session.user.name ?? "?"} image={session.user.image} size={32} />
              <span className="max-w-[9rem] truncate text-sm text-fg/70">{session.user.name}</span>
            </div>
            <button onClick={() => signOut({ callbackUrl: "/" })} aria-label={t("cmd.signOut")} title={t("cmd.signOut")} className="rounded-full border border-fg/20 p-2 text-fg/70 transition hover:border-fg/60 hover:text-fg">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="font-display text-3xl font-bold">
              {t("dash.hello", { name: session.user.name?.split(" ")[0] ?? "" })}
            </motion.h1>
            <p className="mt-1 text-sm text-fg/50">{t("dash.subtitle")}</p>
          </div>
          {tab === "projects" && (
            <div className="flex gap-2">
              <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} onClick={() => setImportOpen(true)} className="flex items-center gap-2 rounded-full border border-fg/25 px-5 py-2.5 text-sm font-semibold transition hover:border-fg/60">
                <Github className="h-4 w-4" />
                {t("gh.import")}
              </motion.button>
              <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} onClick={() => setCreateOpen(true)} className="flex items-center gap-2 rounded-full bg-fg px-5 py-2.5 text-sm font-semibold text-base">
                <Plus className="h-4 w-4" />
                {t("dash.newProject")}
              </motion.button>
            </div>
          )}
        </div>

        <div className="mb-8 grid gap-3 sm:grid-cols-3">
          {[
            { label: "dash.statProjects" as Key, value: projects.length },
            { label: "dash.statFiles" as Key, value: totalFiles },
            { label: "dash.statShared" as Key, value: sharedCount }
          ].map((stat, i) => (
            <motion.div key={stat.label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }} className="rounded-2xl border border-fg/10 bg-fg/[.03] px-5 py-4">
              <p className="font-display text-3xl font-bold text-gradient">
                <Counter key={stat.value} value={stat.value} />
              </p>
              <p className="mt-1 text-xs text-fg/45">{t(stat.label)}</p>
            </motion.div>
          ))}
        </div>

        <div className="mb-8 flex gap-1 border-b border-fg/10">
          {TABS.map((item) => (
            <button key={item.id} onClick={() => setTab(item.id)} className={cn("relative flex items-center gap-2 px-4 py-3 text-sm transition", tab === item.id ? "text-fg" : "text-fg/50 hover:text-fg")}>
              <item.icon className="h-4 w-4" />
              {t(item.label)}
              {tab === item.id && <motion.span layoutId="dash-tab" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
            {tab === "projects" && (
              <>
                <div className="mb-5 flex flex-wrap items-center gap-3">
                  <div className="relative min-w-[200px] flex-1">
                    <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fg/40" />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("dash.search")} className="w-full rounded-full border border-fg/15 bg-fg/5 py-2.5 pl-10 pr-4 text-sm placeholder:text-fg/40 focus:border-violet-400/60" />
                  </div>
                  <div className="relative flex rounded-full border border-fg/15 bg-fg/5 p-1">
                    {filters.map((f) => (
                      <button key={f.id} onClick={() => setFilter(f.id)} className={cn("relative z-10 rounded-full px-4 py-1.5 text-xs font-medium transition", filter === f.id ? "text-base" : "text-fg/60 hover:text-fg")}>
                        {filter === f.id && <motion.span layoutId="dash-filter" className="absolute inset-0 -z-10 rounded-full bg-fg" transition={{ type: "spring", stiffness: 450, damping: 34 }} />}
                        {t(f.label)}
                      </button>
                    ))}
                  </div>
                </div>

                {loading ? (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-44 rounded-2xl" />)}</div>
                ) : visible.length === 0 ? (
                  <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="rounded-3xl border border-dashed border-fg/20 py-20 text-center">
                    <motion.div animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }} className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/30 to-cyan-400/20">
                      <FolderGit2 />
                    </motion.div>
                    <p className="text-sm text-fg/55">{projects.length === 0 ? t("dash.empty") : t("dash.nothingFound")}</p>
                  </motion.div>
                ) : (
                  <motion.div layout className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    <AnimatePresence mode="popLayout" initial={false}>
                      {visible.map((project, index) => (
                        <motion.div key={project.id} layout initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1, transition: { delay: Math.min(index, 8) * 0.045 } }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: "spring", stiffness: 350, damping: 30 }}>
                          <SpotlightCard whileHover={{ y: -4 }} className="h-full">
                            <Link href={`/project/${project.id}`} className="block p-6">
                              <div className="flex items-start justify-between gap-3">
                                <h2 className="font-display text-lg font-semibold">{project.title}</h2>
                                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[10px] font-medium", project.access === "owner" ? "bg-violet-500/15 text-violet-200" : project.access === "editor" ? "bg-emerald-500/15 text-emerald-200" : "bg-fg/10 text-fg/60")}>
                                  {t(ACCESS_KEY[project.access])}
                                </span>
                              </div>
                              <p className="mt-2 line-clamp-2 min-h-[2.5rem] text-sm text-fg/55">{project.description || t("dash.noDescription")}</p>
                              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg/40">
                                <span>{t("dash.files", { n: project._count.files })}</span>
                                {project.repo && <span className="flex items-center gap-1"><Github size={11} />{project.repo}</span>}
                                <span>{new Date(project.updatedAt).toLocaleDateString(locale)}</span>
                                {project.ownerId !== userId && <span>{project.owner.name}</span>}
                              </div>
                            </Link>
                            {project.access === "owner" && (
                              <button onClick={() => setToDelete(project)} aria-label={t("dash.delete")} title={t("dash.delete")} className="absolute right-3 bottom-3 rounded-full p-2 text-fg/30 opacity-0 transition hover:bg-rose-500/15 hover:text-rose-300 focus:opacity-100 group-hover:opacity-100">
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </SpotlightCard>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </motion.div>
                )}
              </>
            )}

            {tab === "board" &&
              (projects.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-fg/20 py-16 text-center text-sm text-fg/55">{t("dash.boardEmpty")}</p>
              ) : (
                <div>
                  <div className="mb-6 flex flex-wrap items-center gap-3">
                    <span className="text-sm text-fg/55">{t("dash.boardOf")}</span>
                    <select value={activeBoardId} onChange={(e) => setBoardProjectId(e.target.value)} className="min-w-[220px] rounded-xl border border-fg/15 bg-transparent px-4 py-2.5 text-sm">
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>{p.title}</option>
                      ))}
                    </select>
                  </div>
                  <BoardTab key={activeBoardId} projectId={activeBoardId} />
                </div>
              ))}

            {tab === "team" &&
              (owned.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-fg/20 py-16 text-center text-sm text-fg/55">{t("dash.teamEmpty")}</p>
              ) : (
                <div className="max-w-2xl">
                  <div className="mb-6 flex flex-wrap items-center gap-3">
                    <span className="text-sm text-fg/55">{t("dash.teamOf")}</span>
                    <select value={activeTeamId} onChange={(e) => setTeamProjectId(e.target.value)} className="min-w-[220px] rounded-xl border border-fg/15 bg-transparent px-4 py-2.5 text-sm">
                      {owned.map((p) => (
                        <option key={p.id} value={p.id}>{p.title}</option>
                      ))}
                    </select>
                  </div>
                  <SharePanel key={activeTeamId} projectId={activeTeamId} />
                </div>
              ))}
          </motion.div>
        </AnimatePresence>
      </section>

      <AnimatePresence>
        {createOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-base/70 px-6 backdrop-blur-sm" onClick={() => setCreateOpen(false)}>
            <motion.form role="dialog" aria-label={t("dash.newProject")} initial={{ opacity: 0, y: 30, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: 0.95 }} transition={{ type: "spring", stiffness: 340, damping: 30 }} onClick={(e) => e.stopPropagation()} onSubmit={handleCreate} className="w-full max-w-md rounded-3xl border border-fg/10 bg-raised p-7 shadow-2xl">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-display text-xl font-semibold">{t("dash.newProject")}</h2>
                <button type="button" onClick={() => setCreateOpen(false)} aria-label={t("common.close")} className="rounded-full p-1.5 text-fg/50 hover:bg-fg/10 hover:text-fg"><X className="h-4 w-4" /></button>
              </div>
              <input autoFocus required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("dash.titlePh")} className="w-full rounded-xl border border-fg/15 bg-fg/5 px-4 py-3 text-sm placeholder:text-fg/40 focus:border-violet-400/60" />
              <textarea value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder={t("dash.descPh")} className="mt-3 w-full resize-none rounded-xl border border-fg/15 bg-fg/5 px-4 py-3 text-sm placeholder:text-fg/40 focus:border-violet-400/60" />
              {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}
              <button disabled={creating} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-fg py-3 text-sm font-semibold text-base disabled:opacity-60">
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                {t("dash.create")}
              </button>
            </motion.form>
          </motion.div>
        )}

        {importOpen && <GithubImportModal onClose={() => setImportOpen(false)} onImported={(id) => router.push(`/project/${id}`)} />}

        {toDelete && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-base/70 px-6 backdrop-blur-sm" onClick={() => !deleting && setToDelete(null)}>
            <motion.div role="alertdialog" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: "spring", stiffness: 380, damping: 28 }} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-3xl border border-fg/10 bg-raised p-7 text-center shadow-2xl">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-300"><Trash2 /></div>
              <h2 className="font-display text-lg font-semibold">{t("dash.deleteTitle", { title: toDelete.title })}</h2>
              <p className="mt-2 text-sm text-fg/55">{t("dash.deleteText")}</p>
              <div className="mt-6 grid grid-cols-2 gap-2">
                <button disabled={deleting} onClick={() => setToDelete(null)} className="rounded-xl border border-fg/20 py-2.5 text-sm hover:bg-fg/10">{t("common.cancel")}</button>
                <button disabled={deleting} onClick={handleDelete} className="flex items-center justify-center gap-2 rounded-xl bg-rose-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                  {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t("dash.delete")}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-fg/70" /></main>}>
      <Dashboard />
    </Suspense>
  );
}
