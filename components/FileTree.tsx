"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  FolderOpen,
  Pencil,
  Plus,
  Trash2
} from "lucide-react";
import { useI18n } from "@/components/I18nProvider";
import { cn } from "@/lib/utils";
import { isHiddenFile } from "@/lib/paths";

export interface FileItem {
  id: string;
  name: string;
  content: string;
}

interface TreeNode {
  name: string;
  path: string;
  file?: FileItem;
  children: TreeNode[];
}

interface FileTreeProps {
  files: FileItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onDeleteFile: (file: FileItem) => void;
  onDeleteFolder: (path: string) => void;
  onRename: (file: FileItem, newName: string) => void;
  onAddInFolder: (path: string) => void;
}

const sortNodes = (nodes: TreeNode[]) => {
  nodes.sort((a, b) => {
    if (Boolean(a.file) !== Boolean(b.file)) return a.file ? 1 : -1;
    return a.name.localeCompare(b.name);
  });
  nodes.forEach((node) => sortNodes(node.children));
};

const buildTree = (files: FileItem[]): TreeNode[] => {
  const root: TreeNode = { name: "", path: "", children: [] };

  for (const file of files) {
    const parts = file.name.split("/");
    let node = root;

    parts.forEach((part, index) => {
      const path = parts.slice(0, index + 1).join("/");
      const last = index === parts.length - 1;

      if (last) {
        if (!isHiddenFile(file.name)) {
          node.children.push({ name: part, path, file, children: [] });
        }
        return;
      }

      let child = node.children.find((item) => !item.file && item.name === part);
      if (!child) {
        child = { name: part, path, children: [] };
        node.children.push(child);
      }
      node = child;
    });
  }

  sortNodes(root.children);
  return root.children;
};

export default function FileTree({
  files,
  activeId,
  onSelect,
  onDeleteFile,
  onDeleteFolder,
  onRename,
  onAddInFolder
}: FileTreeProps) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const nodes = useMemo(() => buildTree(files), [files]);

  const toggle = (path: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const startRename = (file: FileItem) => {
    setRenamingId(file.id);
    setRenameValue(file.name);
  };

  const finishRename = (file: FileItem) => {
    setRenamingId(null);
    if (renameValue.trim() && renameValue.trim() !== file.name) {
      onRename(file, renameValue);
    }
  };

  const renderNodes = (list: TreeNode[], depth: number): React.ReactNode =>
    list.map((node) => {
      const indent = { paddingLeft: 8 + depth * 14 };

      if (!node.file) {
        const isCollapsed = collapsed.has(node.path);
        return (
          <div key={`d:${node.path}`}>
            <div
              style={indent}
              className="group flex items-center rounded-xl py-1.5 pr-1.5 text-sm text-fg/80 hover:bg-fg/10"
            >
              <button
                onClick={() => toggle(node.path)}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              >
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
                {isCollapsed ? (
                  <Folder className="h-4 w-4 shrink-0" />
                ) : (
                  <FolderOpen className="h-4 w-4 shrink-0" />
                )}
                <span className="truncate">{node.name}</span>
              </button>
              <button
                onClick={() => onAddInFolder(node.path)}
                aria-label={t("tree.newInFolder")}
                className="rounded-lg p-1 text-fg/50 opacity-0 hover:text-fg group-hover:opacity-100"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => onDeleteFolder(node.path)}
                aria-label={t("tree.deleteFolder")}
                className="rounded-lg p-1 text-fg/50 opacity-0 hover:text-rose-300 group-hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            {!isCollapsed && renderNodes(node.children, depth + 1)}
          </div>
        );
      }

      const file = node.file;
      const active = file.id === activeId;

      if (renamingId === file.id) {
        return (
          <div key={file.id} style={indent} className="py-1 pr-1.5">
            <input
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onBlur={() => finishRename(file)}
              onKeyDown={(e) => {
                if (e.key === "Enter") finishRename(file);
                if (e.key === "Escape") setRenamingId(null);
              }}
              className="w-full rounded-lg border border-fg/30 bg-base px-2 py-1.5 text-sm focus:border-fg"
            />
          </div>
        );
      }

      return (
        <div
          key={file.id}
          style={indent}
          className={cn(
            "group flex items-center rounded-xl py-1.5 pr-1.5 text-sm transition",
            active ? "bg-fg text-base" : "text-fg/70 hover:bg-fg/10 hover:text-fg"
          )}
        >
          <button
            onClick={() => onSelect(file.id)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <FileCode2 className="h-4 w-4 shrink-0" />
            <span className="truncate">{node.name}</span>
          </button>
          <button
            onClick={() => startRename(file)}
            aria-label={t("tree.rename")}
            className={cn(
              "rounded-lg p-1 opacity-0 group-hover:opacity-100",
              active ? "text-base/60 hover:text-base" : "text-fg/50 hover:text-fg"
            )}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => onDeleteFile(file)}
            aria-label={t("tree.deleteFile")}
            className={cn(
              "rounded-lg p-1 opacity-0 group-hover:opacity-100",
              active ? "text-base/60 hover:text-rose-600" : "text-fg/50 hover:text-rose-300"
            )}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      );
    });

  if (nodes.length === 0) {
    return <p className="px-2 text-xs text-fg/40">{t("tree.empty")}</p>;
  }

  return <div className="space-y-0.5">{renderNodes(nodes, 0)}</div>;
}
