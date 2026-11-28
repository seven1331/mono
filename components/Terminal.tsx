"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { runCommand } from "@/lib/terminal";
import type { Task } from "@/lib/board";
import { useI18n } from "@/components/I18nProvider";

interface TerminalProps {
  files: { name: string; content: string }[];
  projectId: string;
  projectTitle: string;
  projectDescription: string;
  userName: string;
  onClose: () => void;
}

interface Line {
  kind: "cmd" | "out" | "err";
  text: string;
}


export default function Terminal({
  files,
  projectId,
  projectTitle,
  projectDescription,
  userName,
  onClose
}: TerminalProps) {
  const { t, locale } = useI18n();
  const [lines, setLines] = useState<Line[]>(() => [{ kind: "out", text: t("term.welcome") }]);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [lines]);

  const loadTasks = async (): Promise<Task[]> => {
    try {
      const res = await fetch(`/api/projects/${projectId}/board`);
      return res.ok ? ((await res.json()) as { tasks: Task[] }).tasks : [];
    } catch {
      return [];
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const command = input.trim();
    setInput("");
    setCursor(null);
    if (!command) return;

    setHistory((prev) => [...prev, command]);

    const result = runCommand(command, {
      files,
      projectTitle,
      projectDescription,
      userName,
      tasks: command.split(/\s+/)[0] === "tasks" ? await loadTasks() : [],
      t,
      locale
    });

    if (result.clear) {
      setLines([]);
      return;
    }

    setLines((prev) => [
      ...prev,
      { kind: "cmd", text: command },
      ...result.lines.map((text): Line => ({ kind: result.error ? "err" : "out", text }))
    ]);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    if (history.length === 0) return;

    if (event.key === "ArrowUp") {
      const next = cursor === null ? history.length - 1 : Math.max(0, cursor - 1);
      setCursor(next);
      setInput(history[next]);
      return;
    }

    if (cursor === null) return;
    const next = cursor + 1;
    if (next >= history.length) {
      setCursor(null);
      setInput("");
    } else {
      setCursor(next);
      setInput(history[next]);
    }
  };

  const prompt = `mono@${projectTitle}:~$`;

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className="flex h-full flex-col border-t border-fg/10 bg-base font-mono text-xs"
    >
      <div className="flex items-center justify-between border-b border-fg/10 px-4 py-2">
        <span className="font-sans text-xs uppercase tracking-widest text-fg/40">
          {t("term.title")}
        </span>
        <button
          onClick={onClose}
          aria-label={t("common.close")}
          className="rounded-lg p-1 text-fg/50 hover:bg-fg/10 hover:text-fg"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 leading-5">
        {lines.map((line, index) => (
          <div
            key={index}
            className={cn(
              "whitespace-pre-wrap break-words",
              line.kind === "cmd" && "text-fg",
              line.kind === "out" && "text-fg/70",
              line.kind === "err" && "text-rose-300"
            )}
          >
            {line.kind === "cmd" && <span className="mr-2 text-emerald-300">{prompt}</span>}
            {line.text || " "}
          </div>
        ))}

        <form onSubmit={submit} className="flex items-center gap-2">
          <span className="shrink-0 text-emerald-300">{prompt}</span>
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-fg"
          />
        </form>
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
