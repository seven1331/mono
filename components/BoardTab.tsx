"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { io, type Socket } from "socket.io-client";
import { Check, Clock, GripVertical, Plus, Sparkles, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import ModelSelect from "@/components/ModelSelect";
import { useGeminiModel } from "@/components/useGeminiModel";
import { useI18n } from "@/components/I18nProvider";
import { useToast } from "@/components/Toast";
import { Counter } from "@/components/fx";
import { PRIORITIES, applyChanges, type BoardChange, type Priority, type Status, type Task } from "@/lib/board";
import type { Key } from "@/lib/i18n/dict";

type ProposalStatus = "pending" | "applied" | "rejected";

const STATUS_KEY: Record<Status, Key> = { Планы: "board.planned", "В работе": "board.doing", Готово: "board.done" };
const PRIORITY_KEY: Record<Priority, Key> = { Обычный: "board.normal", Высокий: "board.high" };

const columns: { name: Status; dot: string; badge: string; border: string }[] = [
  { name: "Планы", dot: "bg-sky-400", badge: "bg-sky-400/10 text-sky-200", border: "border-l-sky-400" },
  { name: "В работе", dot: "bg-amber-400", badge: "bg-amber-400/10 text-amber-200", border: "border-l-amber-400" },
  { name: "Готово", dot: "bg-emerald-400", badge: "bg-emerald-400/10 text-emerald-200", border: "border-l-emerald-400" }
];

const pad = (value: number) => String(value).padStart(2, "0");
const nowLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const dueTone = (task: Task) => {
  if (!task.due || task.status === "Готово") return "text-fg/55 border-fg/10";
  const diff = new Date(task.due).getTime() - Date.now();
  if (diff < 0) return "text-rose-200 border-rose-400/40 bg-rose-400/10";
  if (diff < 24 * 60 * 60 * 1000) return "text-amber-200 border-amber-400/40 bg-amber-400/10";
  return "text-fg/55 border-fg/10";
};

const FIELD_KEY: Record<string, Key> = { title: "board.fTitle", detail: "board.fDetail", status: "board.fStatus", priority: "board.fPriority", due: "board.fDue" };

function ChangesPreview({ changes, tasks, fmt }: { changes: BoardChange[]; tasks: Task[]; fmt: (v: string) => string }) {
  const { t } = useI18n();
  const shown = (field: string, value: string) => {
    if (field === "due") return value ? fmt(value) : t("board.noDue");
    if (field === "status" && value in STATUS_KEY) return t(STATUS_KEY[value as Status]);
    if (field === "priority" && value in PRIORITY_KEY) return t(PRIORITY_KEY[value as Priority]);
    return value || t("board.empty");
  };

  return (
    <div className="space-y-2">
      {changes.map((change, index) => {
        if (change.action === "add") {
          return (
            <div key={index} className="rounded-xl border border-emerald-400/25 bg-emerald-400/5 p-3">
              <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-[10px] text-emerald-200">{t("board.chAdd")}</span>
              <p className="mt-2 text-sm">{change.title}</p>
              {change.detail && <p className="mt-1 text-xs text-fg/45">{change.detail}</p>}
              <p className="mt-2 text-[11px] text-fg/50">
                {t(STATUS_KEY[change.status])} · {t(PRIORITY_KEY[change.priority])}
                {change.due ? ` · ${fmt(change.due)}` : ""}
              </p>
            </div>
          );
        }
        const task = tasks.find((item) => item.id === change.id);
        if (change.action === "delete") {
          return (
            <div key={index} className="rounded-xl border border-rose-400/25 bg-rose-400/5 p-3">
              <span className="rounded-full bg-rose-400/10 px-2 py-0.5 text-[10px] text-rose-200">{t("board.chDelete")}</span>
              <p className="mt-2 text-sm line-through decoration-rose-300/60">{task?.title ?? t("board.notFound")}</p>
            </div>
          );
        }
        const fields = Object.keys(change).filter((key) => key !== "action" && key !== "id");
        return (
          <div key={index} className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-3">
            <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200">{t("board.chEdit")}</span>
            <p className="mt-2 text-sm">{task?.title ?? t("board.notFound")}</p>
            <ul className="mt-2 space-y-1 text-[11px] text-fg/55">
              {fields.map((field) => (
                <li key={field}>
                  {FIELD_KEY[field] ? t(FIELD_KEY[field]) : field}: <span className="text-fg/35">{task ? shown(field, String(task[field as keyof Task] ?? "")) : "—"}</span> →{" "}
                  <span className="text-fg/85">{shown(field, String(change[field as keyof typeof change] ?? ""))}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

export default function BoardTab({ projectId }: { projectId: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [canEdit, setCanEdit] = useState(true);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [priority, setPriority] = useState<Priority>("Обычный");
  const [due, setDue] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<Status | null>(null);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiReply, setAiReply] = useState("");
  const [aiChanges, setAiChanges] = useState<BoardChange[]>([]);
  const [aiStatus, setAiStatus] = useState<ProposalStatus>("pending");
  const [aiLoading, setAiLoading] = useState(false);
  const gemini = useGeminiModel();
  const socketRef = useRef<Socket | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);

  const fmt = useCallback(
    (value: string) => new Date(value).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
    [locale]
  );

  const pull = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/board`);
    if (!res.ok) return null;
    const data = (await res.json()) as { tasks: Task[]; access: string };
    setCanEdit(data.access !== "viewer");
    return data.tasks;
  }, [projectId]);

  const push = useCallback(
    async (next: Task[]) => {
      const res = await fetch(`/api/projects/${projectId}/board`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tasks: next })
      }).catch(() => null);
      dirty.current = false;
      if (!res?.ok) return toast(t("board.saveError"), "error");
      socketRef.current?.emit("board-changed", projectId);
    },
    [projectId, toast, t]
  );

  // Загрузка + разовый перенос старой локальной доски (localStorage) на сервер
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const remote = await pull();
      if (cancelled || !remote) return;
      let initial = remote;
      try {
        const key = `mono-board:${projectId}`;
        const local = JSON.parse(localStorage.getItem(key) || "[]") as Task[];
        if (remote.length === 0 && local.length > 0) {
          initial = local.map((task) => ({ ...task, due: task.due ?? "" }));
          await push(initial);
          toast(t("board.migrated"), "success");
        }
        localStorage.removeItem(key);
      } catch {
        /* localStorage недоступен */
      }
      setTasks(initial);
      setLoaded(true);
    })();

    const socket = io();
    socketRef.current = socket;
    socket.on("connect", () => socket.emit("join-project", projectId));
    socket.on("board-changed", async () => {
      if (dirty.current) return;
      const remote = await pull();
      if (remote) setTasks(remote);
    });
    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (next: Task[]) => {
    if (!canEdit) return;
    setTasks(next);
    dirty.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void push(next), 350);
  };

  const addTask = (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    save([...tasks, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, title: title.trim(), detail: detail.trim(), status: "Планы", priority, due }]);
    setTitle("");
    setDetail("");
    setDue("");
  };

  const move = (id: string, status: Status) => save(tasks.map((task) => (task.id === id ? { ...task, status } : task)));
  const setTaskDue = (id: string, value: string) => save(tasks.map((task) => (task.id === id ? { ...task, due: value } : task)));
  const remove = (id: string) => save(tasks.filter((task) => task.id !== id));

  const sorted = useMemo(
    () => [...tasks].sort((a, b) => (a.due && b.due ? a.due.localeCompare(b.due) : a.due ? -1 : b.due ? 1 : 0)),
    [tasks]
  );

  const doneCount = tasks.filter((task) => task.status === "Готово").length;
  const progress = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;

  const askAi = async () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiReply("");
    setAiChanges([]);
    setAiStatus("pending");
    try {
      const response = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "board", model: gemini.model, prompt: aiPrompt, tasks, now: nowLocal() })
      });
      const data = (await response.json()) as { answer?: string; error?: string; model?: string; changes?: BoardChange[] };
      if (data.model && data.model !== gemini.model) gemini.setModel(data.model);
      setAiReply(data.answer ?? data.error ?? t("ai.unavailable"));
      setAiChanges(data.changes ?? []);
    } catch {
      setAiReply(t("err.network"));
    } finally {
      setAiLoading(false);
    }
  };

  const confirmAi = () => {
    save(applyChanges(tasks, aiChanges));
    setAiStatus("applied");
  };

  const input = "rounded-xl border border-fg/10 bg-fg/[.04] px-4 py-3 text-sm placeholder:text-fg/40 focus:border-fg/50";

  return (
    <div>
      <div className="mb-6 rounded-2xl border border-fg/10 bg-fg/[.03] p-4">
        <div className="mb-2 flex items-center justify-between text-xs text-fg/55">
          <span>{t("board.progress")}</span>
          <span>
            <Counter value={progress} />% · {doneCount}/{tasks.length}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-fg/10">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-400" initial={false} animate={{ width: `${progress}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
        </div>
      </div>

      <div className="mb-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <form onSubmit={addTask} className={cn("rounded-2xl border border-fg/10 bg-fg/[.03] p-5", !canEdit && "pointer-events-none opacity-50")}>
          <h2 className="mb-4 font-display font-semibold">{t("board.newTask")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("board.titlePh")} className={input} />
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className={`${input} bg-transparent`}>
              {PRIORITIES.map((item) => (
                <option key={item} value={item}>{t(PRIORITY_KEY[item])}</option>
              ))}
            </select>
          </div>
          <input value={detail} maxLength={1000} onChange={(e) => setDetail(e.target.value)} placeholder={t("board.detailPh")} className={`mt-3 w-full ${input}`} />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 rounded-xl border border-fg/10 bg-fg/[.04] px-3 py-2 text-sm text-fg/60">
              <Clock className="h-4 w-4" />
              <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className="bg-transparent text-sm text-fg" />
            </label>
            <motion.button whileTap={{ scale: 0.95 }} type="submit" className="rounded-xl bg-fg px-4 py-2.5 text-sm font-semibold text-base">
              <Plus className="mr-1 inline h-4 w-4" />
              {t("board.add")}
            </motion.button>
          </div>
        </form>

        <div className="rounded-2xl border border-fg/10 bg-fg/[.03] p-5">
          <h2 className="flex items-center gap-2 font-display font-semibold">
            <Sparkles className="h-4 w-4 text-indigo-300" />
            {t("board.aiTitle")}
          </h2>
          <div className="mt-3">
            <ModelSelect models={gemini.models} value={gemini.model} onChange={gemini.setModel} loading={gemini.loading} error={gemini.error} />
          </div>
          <textarea value={aiPrompt} maxLength={4000} onChange={(e) => setAiPrompt(e.target.value)} rows={3} placeholder={t("board.aiPh")} className="mt-3 w-full resize-y rounded-xl border border-fg/10 bg-fg/[.04] px-3 py-3 text-sm placeholder:text-fg/40 focus:border-fg/50" />
          <button disabled={aiLoading || !aiPrompt.trim() || !canEdit} onClick={askAi} className="mt-2 w-full rounded-xl border border-indigo-400/30 bg-indigo-400/10 px-3 py-2.5 text-sm hover:bg-indigo-400/20 disabled:opacity-50">
            {aiLoading ? t("ai.thinking") : t("board.aiSend")}
          </button>

          <AnimatePresence>
            {aiReply && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-3 space-y-3 overflow-hidden">
                <p className="whitespace-pre-wrap rounded-xl bg-fg/[.05] p-3 text-xs leading-5 text-fg/75">{aiReply}</p>
                {aiChanges.length > 0 && (
                  <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
                    <ChangesPreview changes={aiChanges} tasks={tasks} fmt={fmt} />
                  </div>
                )}
                {aiChanges.length > 0 && aiStatus === "pending" && (
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={confirmAi} className="flex items-center justify-center gap-2 rounded-xl bg-fg py-2.5 text-sm font-semibold text-base">
                      <Check className="h-4 w-4" />
                      {t("ai.confirm")}
                    </button>
                    <button onClick={() => setAiStatus("rejected")} className="flex items-center justify-center gap-2 rounded-xl border border-fg/25 py-2.5 text-sm hover:bg-fg/10">
                      <X className="h-4 w-4" />
                      {t("ai.reject")}
                    </button>
                  </div>
                )}
                {aiStatus === "applied" && (
                  <p className="flex items-center gap-2 text-xs text-emerald-200">
                    <Check className="h-3.5 w-3.5" />
                    {t("board.applied")}
                  </p>
                )}
                {aiStatus === "rejected" && <p className="text-xs text-fg/45">{t("ai.rejected")}</p>}
              </motion.div>
            )}
          </AnimatePresence>
          <p className="mt-3 text-xs text-fg/35">{canEdit ? t("board.synced") : t("board.readOnly")}</p>
        </div>
      </div>

      <p className="mb-3 text-xs text-fg/40">{t("board.dragHint")}</p>
      <div className="grid gap-4 md:grid-cols-3">
        {columns.map((col, index) => {
          const items = sorted.filter((task) => task.status === col.name);
          const isOver = dragId !== null && overCol === col.name;
          return (
            <motion.div key={col.name} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.07 }}>
              <section
                onDragOver={(event) => {
                  if (!canEdit) return;
                  event.preventDefault();
                  if (overCol !== col.name) setOverCol(col.name);
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverCol(null);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const id = event.dataTransfer.getData("text/plain") || dragId;
                  if (id) move(id, col.name);
                  setDragId(null);
                  setOverCol(null);
                }}
                className={cn("min-h-64 rounded-2xl border p-4 transition-colors", isOver ? "border-violet-400/60 bg-violet-500/[.07]" : "border-fg/10 bg-fg/[.025]")}
              >
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-display text-sm font-semibold">
                    <span className={cn("h-2.5 w-2.5 rounded-full", col.dot)} />
                    {t(STATUS_KEY[col.name])}
                  </h2>
                  <motion.span key={items.length} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className={cn("rounded-full px-2.5 py-1 text-xs", col.badge)}>
                    {items.length}
                  </motion.span>
                </div>

                <div className="space-y-3">
                  {!loaded && [0, 1].map((i) => <div key={i} className="skeleton h-24 rounded-xl" />)}
                  <AnimatePresence initial={false} mode="popLayout">
                    {items.map((task) => (
                      <motion.div key={task.id} layout initial={{ opacity: 0, scale: 0.9, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.85 }} transition={{ type: "spring", stiffness: 420, damping: 34 }}>
                        <article
                          draggable={canEdit}
                          onDragStart={(event) => {
                            event.dataTransfer.setData("text/plain", task.id);
                            event.dataTransfer.effectAllowed = "move";
                            setDragId(task.id);
                          }}
                          onDragEnd={() => {
                            setDragId(null);
                            setOverCol(null);
                          }}
                          className={cn("rounded-xl border border-l-4 border-fg/10 bg-raised/70 p-4 transition-shadow hover:shadow-lg", canEdit && "cursor-grab active:cursor-grabbing", col.border, dragId === task.id && "opacity-40")}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-start gap-1.5">
                              <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-fg/30" />
                              <h3 className="break-words text-sm font-medium">{task.title}</h3>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {task.priority === "Высокий" && <span className="rounded-full bg-rose-400/10 px-2 py-1 text-[10px] text-rose-200">{t("board.important")}</span>}
                              <span className={cn("rounded-full px-2 py-1 text-[10px]", col.badge)}>{t(STATUS_KEY[col.name])}</span>
                            </div>
                          </div>
                          {task.detail && <p className="mt-2 pl-[22px] text-xs leading-5 text-fg/45">{task.detail}</p>}
                          <div className="mt-3 flex items-center justify-between pl-[22px]">
                            {editingId === task.id ? (
                              <input autoFocus type="datetime-local" value={task.due} onChange={(e) => setTaskDue(task.id, e.target.value)} onBlur={() => setEditingId(null)} className="rounded-lg border border-fg/20 bg-base px-2 py-1 text-xs text-fg" />
                            ) : (
                              <button disabled={!canEdit} onClick={() => setEditingId(task.id)} className={cn("flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px]", dueTone(task))}>
                                <Clock className="h-3 w-3" />
                                {task.due ? fmt(task.due) : t("board.pickTime")}
                              </button>
                            )}
                            {canEdit && (
                              <button onClick={() => remove(task.id)} aria-label={t("board.delete")} className="rounded-lg p-1.5 text-fg/35 transition hover:text-rose-300">
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </article>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>

                {loaded && items.length === 0 && (
                  <p className="rounded-xl border border-dashed border-fg/10 p-5 text-center text-xs text-fg/30">{isOver ? t("board.dropHere") : t("board.noTasks")}</p>
                )}
              </section>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
