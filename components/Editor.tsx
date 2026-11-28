"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import MonacoEditor, { type BeforeMount, type OnMount } from "@monaco-editor/react";
import { io, type Socket } from "socket.io-client";
import { Loader2 } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";

export interface Peer {
  id: string;
  name: string;
}

interface EditorProps {
  fileId: string;
  language: string;
  initialValue: string;
  readOnly: boolean;
  onChange: (value: string, remote: boolean) => void;
  onPresence: (users: Peer[]) => void;
  onConnection: (online: boolean) => void;
}

export interface EditorHandle {
  replaceContent: (content: string) => void;
  focus: () => void;
}

type MonacoEditorInstance = Parameters<OnMount>[0];
type MonacoApi = Parameters<OnMount>[1];

/** Применяет входящий текст минимальной правкой, чтобы не сбрасывать курсор и undo-стек */
function patchModel(editor: MonacoEditorInstance, monaco: MonacoApi, next: string) {
  const model = editor.getModel();
  if (!model) return;
  const prev = model.getValue();
  if (prev === next) return;

  const max = Math.min(prev.length, next.length);
  let start = 0;
  while (start < max && prev[start] === next[start]) start++;
  let end = 0;
  while (end < max - start && prev[prev.length - 1 - end] === next[next.length - 1 - end]) end++;

  const from = model.getPositionAt(start);
  const to = model.getPositionAt(prev.length - end);
  editor.executeEdits("sync", [
    {
      range: new monaco.Range(from.lineNumber, from.column, to.lineNumber, to.column),
      text: next.slice(start, next.length - end),
      forceMoveMarkers: true
    }
  ]);
}

const Editor = forwardRef<EditorHandle, EditorProps>(function Editor(
  { fileId, language, initialValue, readOnly, onChange, onPresence, onConnection },
  ref
) {
  const { resolved } = useTheme();
  const socketRef = useRef<Socket | null>(null);
  const editorRef = useRef<MonacoEditorInstance | null>(null);
  const monacoRef = useRef<MonacoApi | null>(null);
  const applyingRemote = useRef(false);
  const lastSent = useRef(initialValue);
  const cb = useRef({ onChange, onPresence, onConnection });
  cb.current = { onChange, onPresence, onConnection };

  useImperativeHandle(ref, () => ({
    replaceContent(content: string) {
      if (readOnly || !editorRef.current || !monacoRef.current) return;
      patchModel(editorRef.current, monacoRef.current, content);
    },
    focus: () => editorRef.current?.focus()
  }));

  useEffect(() => {
    const socket = io({ reconnectionDelayMax: 5000 });
    socketRef.current = socket;

    const join = () => {
      socket.emit("join-file", fileId, (res?: { ok: boolean }) => cb.current.onConnection(Boolean(res?.ok)));
    };
    socket.on("connect", join);
    socket.on("disconnect", () => cb.current.onConnection(false));
    socket.on("connect_error", () => cb.current.onConnection(false));

    socket.on("code-update", (payload: { fileId: string; content: string }) => {
      if (payload.fileId !== fileId || !editorRef.current || !monacoRef.current) return;
      applyingRemote.current = true;
      try {
        patchModel(editorRef.current, monacoRef.current, payload.content);
      } finally {
        applyingRemote.current = false;
      }
      lastSent.current = payload.content;
      cb.current.onChange(payload.content, true);
    });

    socket.on("presence", (payload: { fileId: string; users: Peer[] }) => {
      if (payload.fileId === fileId) cb.current.onPresence(payload.users);
    });

    return () => {
      socket.emit("leave-file", fileId);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [fileId]);

  const handleBeforeMount: BeforeMount = (monaco) => {
    monaco.editor.defineTheme("mono-dark", {
      base: "vs-dark",
      inherit: true,
      rules: [],
      colors: { "editor.background": "#08090d", "editorGutter.background": "#08090d", "minimap.background": "#08090d" }
    });
    monaco.editor.defineTheme("mono-light", {
      base: "vs",
      inherit: true,
      rules: [],
      colors: { "editor.background": "#f8f8fb", "editorGutter.background": "#f8f8fb", "minimap.background": "#f8f8fb" }
    });
  };

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
  };

  const handleChange = (next: string | undefined) => {
    const content = next ?? "";
    if (applyingRemote.current || content === lastSent.current) return;
    lastSent.current = content;
    cb.current.onChange(content, false);
    socketRef.current?.emit("code-change", { fileId, content });
  };

  return (
    <MonacoEditor
      height="100%"
      path={fileId}
      language={language}
      defaultValue={initialValue}
      theme={resolved === "light" ? "mono-light" : "mono-dark"}
      beforeMount={handleBeforeMount}
      onMount={handleMount}
      onChange={handleChange}
      loading={<Loader2 className="h-6 w-6 animate-spin text-fg/70" />}
      options={{
        readOnly,
        fontSize: 14,
        minimap: { enabled: false },
        padding: { top: 16 },
        scrollBeyondLastLine: false,
        automaticLayout: true,
        smoothScrolling: true,
        cursorSmoothCaretAnimation: "on",
        cursorBlinking: "smooth",
        fontLigatures: true,
        bracketPairColorization: { enabled: true }
      }}
    />
  );
});

export default Editor;
