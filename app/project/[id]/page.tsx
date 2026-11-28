"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, CloudOff, Download, Eye, FilePlus2, FolderPlus, KanbanSquare, Loader2, Share2, Sparkles, TerminalSquare, X } from "lucide-react";
import Editor, { type EditorHandle, type Peer } from "@/components/Editor";
import AIChat from "@/components/AIChat";
import FileTree, { type FileItem } from "@/components/FileTree";
import Terminal from "@/components/Terminal";
import SharePanel, { Avatar } from "@/components/SharePanel";
import { GithubSync } from "@/components/GithubPanel";
import { ThemeToggle } from "@/components/PrefsBar";
import { LangSwitcher } from "@/components/PrefsBar";
import { useI18n } from "@/components/I18nProvider";
import { useToast } from "@/components/Toast";
import { cn } from "@/lib/utils";
import { HIDDEN_FILE, isHiddenFile, normalizePath } from "@/lib/paths";

interface ProjectData {
  id: string;
  title: string;
  description: string;
  repo: string | null;
  branch: string | null;
  access: "owner" | "editor" | "viewer";
  files: FileItem[];
}

type SaveState = "saved" | "saving" | "error";

const languageByExtension: Record<string, string> = {
  ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript", mjs: "javascript", json: "json",
  css: "css", scss: "scss", html: "html", py: "python", md: "markdown", sql: "sql", java: "java", go: "go",
  rs: "rust", yml: "yaml", yaml: "yaml", sh: "shell", php: "php", rb: "ruby", c: "c", cpp: "cpp", cs: "csharp", xml: "xml"
};
const getLanguage = (name: string) => languageByExtension[name.split(".").pop()?.toLowerCase() ?? ""] ?? "plaintext";
const firstVisibleId = (files: FileItem[]) => files.find((file) => !isHiddenFile(file.name))?.id ?? null;

export default function ProjectPage({ params }: { params: { id: string } }) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const { status, data: session } = useSession();
  const [project, setProject] = useState<ProjectData | null>(null);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [peers, setPeers] = useState<Peer[]>([]);
  const [online, setOnline] = useState(true);
  const editorRef = useRef<EditorHandle>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pending = useRef(new Map<string, string>());

  const access = project?.access ?? "viewer";
  const canEdit = access !== "viewer";

  useEffect(() => {
    if (status === "unauthenticated") router.push(`/login?callbackUrl=${encodeURIComponent(`/project/${params.id}`)}`);
  }, [status, router, params.id]);

  useEffect(() => {
    if (status !== "authenticated") return;
    (async () => {
      const response = await fetch(`/api/projects/${params.id}`);
      if (!response.ok) return router.push("/dashboard");
      const data = (await response.json()) as ProjectData;
      setProject(data);
      setFiles(data.files);
      const first = firstVisibleId(data.files);
      setActiveId(first);
      setFresh(new Set(first ? [first] : []));
      setLoading(false);
    })();
  }, [status, params.id, router]);

  const activeFile = useMemo(() => files.find((file) => file.id === activeId) ?? null, [files, activeId]);
  const visibleFiles = useMemo(() => files.filter((file) => !isHiddenFile(file.name)), [files]);

  // ---- сохранение: отдельный таймер на каждый файл, повтор при ошибке ----
  const flush = useCallback(async (fileId: string) => {
    const content = pending.current.get(fileId);
    if (content === undefined) return;
    setSaveState("saving");
    const res = await fetch(`/api/files/${fileId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content })
    }).catch(() => null);
    if (res?.ok) {
      if (pending.current.get(fileId) === content) pending.current.delete(fileId);
      if (pending.current.size === 0) setSaveState("saved");
    } else {
      setSaveState("error");
      if (res && (res.status === 403 || res.status === 404 || res.status === 413)) {
        pending.current.delete(fileId);
        toast(t(res.status === 413 ? "editor.tooLarge" : "editor.noRights"), "error");
      } else {
        timers.current.set(fileId, setTimeout(() => void flush(fileId), 3000));
      }
    }
  }, [toast, t]);

  const flushAll = useCallback(() => {
    timers.current.forEach((timer) => clearTimeout(timer));
    timers.current.clear();
    pending.current.forEach((_, id) => void flush(id));
  }, [flush]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (pending.current.size > 0) {
        flushAll();
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        flushAll();
      }
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("keydown", onKey);
    const map = timers.current;
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("keydown", onKey);
      flushAll();
      map.clear();
    };
  }, [flushAll]);

  const handleChange = (content: string, remote: boolean) => {
    if (!activeId) return;
    const fileId = activeId;
    setFiles((prev) => prev.map((file) => (file.id === fileId ? { ...file, content } : file)));
    if (remote || !canEdit) return;
    pending.current.set(fileId, content);
    setSaveState("saving");
    const previous = timers.current.get(fileId);
    if (previous) clearTimeout(previous);
    timers.current.set(fileId, setTimeout(() => void flush(fileId), 600));
  };

  // При открытии файла берём свежую версию с сервера: за это время его мог изменить коллега
  const selectFile = useCallback(async (id: string) => {
    if (id === activeId) return;
    setPeers([]);
    setActiveId(id);
    if (fresh.has(id)) return;
    const res = await fetch(`/api/files/${id}`).catch(() => null);
    if (res?.ok && !pending.current.has(id)) {
      const file = (await res.json()) as FileItem;
      setFiles((prev) => prev.map((item) => (item.id === id ? { ...item, content: file.content } : item)));
    }
    setFresh((prev) => new Set(prev).add(id));
  }, [activeId, fresh]);

  const createFile = async (name: string) => {
    const response = await fetch("/api/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, projectId: params.id })
    });
    if (response.status === 409) return void setFileError(t("tree.exists"));
    if (!response.ok) return void setFileError(t("tree.createFailed"));
    const file = (await response.json()) as FileItem;
    setFiles((prev) => [...prev, file]);
    setFresh((prev) => new Set(prev).add(file.id));
    return file;
  };

  const handleAddFile = async (event: React.FormEvent) => {
    event.preventDefault();
    setFileError("");
    const name = normalizePath(newFileName);
    if (!name) return setFileError(t("tree.enterName"));
    const file = await createFile(name);
    if (!file) return;
    setActiveId(file.id);
    setNewFileName("");
  };

  const handleAddFolder = async () => {
    setFileError("");
    const path = normalizePath(newFileName);
    if (!path) return setFileError(t("tree.enterFolder"));
    if (await createFile(`${path}/${HIDDEN_FILE}`)) setNewFileName("");
  };

  const dropFiles = (removed: FileItem[]) => {
    const ids = new Set(removed.map((file) => file.id));
    ids.forEach((id) => {
      pending.current.delete(id);
      const timer = timers.current.get(id);
      if (timer) clearTimeout(timer);
    });
    const remaining = files.filter((file) => !ids.has(file.id));
    setFiles(remaining);
    if (activeId && ids.has(activeId)) setActiveId(firstVisibleId(remaining));
  };

  const handleDeleteFile = async (file: FileItem) => {
    if (!window.confirm(t("tree.confirmFile", { name: file.name }))) return;
    const response = await fetch(`/api/files/${file.id}`, { method: "DELETE" });
    if (response.ok) dropFiles([file]);
  };

  const handleDeleteFolder = async (path: string) => {
    const targets = files.filter((file) => file.name.startsWith(`${path}/`));
    const count = targets.filter((file) => !isHiddenFile(file.name)).length;
    if (!window.confirm(t("tree.confirmFolder", { name: path, n: count }))) return;
    const results = await Promise.all(targets.map((file) => fetch(`/api/files/${file.id}`, { method: "DELETE" })));
    if (results.every((response) => response.ok)) dropFiles(targets);
  };

  const handleRename = async (file: FileItem, newName: string) => {
    setFileError("");
    const path = normalizePath(newName);
    if (!path) return setFileError(t("tree.badName"));
    const response = await fetch(`/api/files/${file.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: path })
    });
    if (response.status === 409) return setFileError(t("tree.exists"));
    if (!response.ok) return setFileError(t("tree.renameFailed"));
    setFiles((prev) => prev.map((item) => (item.id === file.id ? { ...item, name: path } : item)));
  };

  const handleDownload = async () => {
    if (!project) return;
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    const safeName = project.title.replace(/[\\/:*?"<>|\s]+/g, "-").replace(/^-+|-+$/g, "") || "project";
    const root = zip.folder(safeName);
    if (!root) return;
    for (const file of files) {
      if (isHiddenFile(file.name)) {
        const folder = file.name.split("/").slice(0, -1).join("/");
        if (folder) root.folder(folder);
      } else root.file(file.name, file.content);
    }
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeName}.zip`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading || !project) {
    return (
      <main className="flex h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-fg/70" />
      </main>
    );
  }

  const btn = "flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition";
  const idle = "border-fg/30 text-fg hover:border-fg";
  const on = "border-fg bg-fg text-base";
  const others = peers.filter((p) => p.id !== session?.user?.id);

  return (
    <main className="flex h-screen flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-fg/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/dashboard" aria-label={t("nav.dashboard")} className="rounded-xl p-2 text-fg/70 transition hover:bg-fg/10 hover:text-fg">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate font-display text-sm font-semibold">{project.title}</h1>
            <p className="flex items-center gap-2 truncate text-xs text-fg/50">
              {activeFile?.name ?? t("editor.noFile")}
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={saveState} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className={cn("flex items-center gap-1", saveState === "error" ? "text-rose-300" : saveState === "saving" ? "text-amber-300" : "text-emerald-400")}>
                  {saveState === "saving" ? <Loader2 size={11} className="animate-spin" /> : saveState === "error" ? <CloudOff size={11} /> : <Check size={11} />}
                  {t(saveState === "saving" ? "editor.saving" : saveState === "error" ? "editor.saveError" : "editor.saved")}
                </motion.span>
              </AnimatePresence>
              {!canEdit && <span className="flex items-center gap-1 text-sky-300"><Eye size={11} />{t("editor.readOnly")}</span>}
              {!online && <span className="text-rose-300">· {t("editor.offline")}</span>}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-1 flex -space-x-2">
            <AnimatePresence>
              {others.map((peer) => (
                <motion.span key={peer.id} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="rounded-full ring-2 ring-[rgb(var(--bg))]" title={peer.name}>
                  <Avatar name={peer.name} size={28} />
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
          {access === "owner" && <GithubSync projectId={project.id} repo={project.repo} branch={project.branch} onChanged={(patch, reload) => { setProject((p) => (p ? { ...p, ...patch } : p)); if (reload) window.location.reload(); }} />}
          <Link href={`/dashboard?tab=board&project=${project.id}`} className={cn(btn, idle)}>
            <KanbanSquare className="h-4 w-4" />
            <span className="hidden xl:inline">{t("dash.board")}</span>
          </Link>
          <button onClick={() => setShareOpen(true)} className={cn(btn, idle)}>
            <Share2 className="h-4 w-4" />
            <span className="hidden xl:inline">{t("share.title")}</span>
          </button>
          <button onClick={handleDownload} className={cn(btn, idle)}>
            <Download className="h-4 w-4" />
            <span className="hidden xl:inline">{t("editor.download")}</span>
          </button>
          <button onClick={() => setTerminalOpen((p) => !p)} className={cn(btn, terminalOpen ? on : idle)}>
            <TerminalSquare className="h-4 w-4" />
            <span className="hidden xl:inline">{t("term.title")}</span>
          </button>
          <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }} onClick={() => setChatOpen((p) => !p)} className={cn(btn, chatOpen ? on : idle)}>
            <Sparkles className="h-4 w-4" />
            <span className="hidden xl:inline">{t("ai.title")}</span>
          </motion.button>
          <LangSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-64 shrink-0 flex-col border-r border-fg/10">
          <div className="flex-1 overflow-y-auto p-3">
            <p className="mb-3 px-2 text-xs uppercase tracking-widest text-fg/40">{t("tree.files")}</p>
            <FileTree
              files={files}
              activeId={activeId}
              onSelect={(id) => void selectFile(id)}
              onDeleteFile={canEdit ? handleDeleteFile : () => undefined}
              onDeleteFolder={canEdit ? handleDeleteFolder : () => undefined}
              onRename={canEdit ? handleRename : async () => undefined}
              onAddInFolder={(path) => { setNewFileName(`${path}/`); inputRef.current?.focus(); }}
            />
          </div>

          {canEdit && (
            <form onSubmit={handleAddFile} className="border-t border-fg/10 p-3">
              <div className="flex items-center gap-2">
                <input ref={inputRef} value={newFileName} onChange={(e) => setNewFileName(e.target.value)} placeholder="src/new-file.ts" maxLength={200} className="min-w-0 flex-1 rounded-xl border border-fg/20 bg-transparent px-3 py-2 text-sm placeholder:text-fg/40 focus:border-fg" />
                <motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.92 }} type="submit" aria-label={t("tree.newFile")} title={t("tree.newFile")} className="rounded-xl bg-fg p-2 text-base">
                  <FilePlus2 className="h-4 w-4" />
                </motion.button>
                <motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.92 }} type="button" onClick={handleAddFolder} aria-label={t("tree.newFolder")} title={t("tree.newFolder")} className="rounded-xl border border-fg/30 p-2">
                  <FolderPlus className="h-4 w-4" />
                </motion.button>
              </div>
              <AnimatePresence>{fileError && <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-2 text-xs text-rose-300">{fileError}</motion.p>}</AnimatePresence>
            </form>
          )}
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1">
            <AnimatePresence mode="wait" initial={false}>
              {activeFile && fresh.has(activeFile.id) ? (
                <motion.div key={activeFile.id} className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                  <Editor
                    ref={editorRef}
                    fileId={activeFile.id}
                    language={getLanguage(activeFile.name)}
                    initialValue={activeFile.content}
                    readOnly={!canEdit}
                    onChange={handleChange}
                    onPresence={setPeers}
                    onConnection={setOnline}
                  />
                </motion.div>
              ) : activeFile ? (
                <div key="loading" className="flex h-full items-center justify-center"><Loader2 className="animate-spin text-fg/60" /></div>
              ) : (
                <div key="empty" className="flex h-full items-center justify-center text-sm text-fg/50">{t("editor.createToStart")}</div>
              )}
            </AnimatePresence>
          </div>

          <AnimatePresence>
            {terminalOpen && (
              <motion.div initial={{ height: 0 }} animate={{ height: 260 }} exit={{ height: 0 }} transition={{ type: "spring", stiffness: 300, damping: 34 }} className="shrink-0 overflow-hidden">
                <Terminal files={visibleFiles} projectId={project.id} projectTitle={project.title} projectDescription={project.description} userName={session?.user?.name ?? ""} onClose={() => setTerminalOpen(false)} />
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <AnimatePresence>
          {chatOpen && (
            <motion.div initial={{ width: 0, opacity: 0 }} animate={{ width: 460, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 34 }} className="shrink-0 overflow-hidden border-l border-fg/10">
              <AIChat code={activeFile?.content ?? ""} fileId={activeFile?.id ?? ""} onApply={(content) => editorRef.current?.replaceContent(content)} fileName={activeFile?.name ?? ""} onClose={() => setChatOpen(false)} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {shareOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-base/70 px-4 backdrop-blur-sm" onClick={() => setShareOpen(false)}>
            <motion.div role="dialog" aria-label={t("share.title")} initial={{ opacity: 0, y: 30, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: 0.95 }} transition={{ type: "spring", stiffness: 340, damping: 30 }} onClick={(e) => e.stopPropagation()} className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-fg/10 bg-raised p-6 shadow-2xl">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">{t("share.title")}</h2>
                <button onClick={() => setShareOpen(false)} aria-label={t("common.close")} className="rounded-full p-1.5 text-fg/50 hover:bg-fg/10 hover:text-fg"><X size={16} /></button>
              </div>
              <SharePanel projectId={project.id} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
