import { isHiddenFile } from "@/lib/paths";
import type { Task } from "@/lib/board";
import type { Key } from "@/lib/i18n/dict";

// Переводчик текущего вызова runCommand (команды выполняются синхронно)
let tr: (key: Key, vars?: Record<string, string | number>) => string = (key) => key;
let loc: string = "ru-RU";

export interface TerminalContext {
  files: { name: string; content: string }[];
  projectTitle: string;
  projectDescription: string;
  userName: string;
  tasks: Task[];
  t: (key: Key, vars?: Record<string, string | number>) => string;
  locale: string;
}

export interface TerminalResult {
  lines: string[];
  error?: boolean;
  clear?: boolean;
}

const ok = (lines: string[]): TerminalResult => ({ lines });
const fail = (text: string): TerminalResult => ({ lines: [text], error: true });

const tokenize = (input: string) => {
  const tokens: string[] = [];
  const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match = pattern.exec(input);
  while (match !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
    match = pattern.exec(input);
  }
  return tokens;
};

const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} ${tr("term.b")}`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${tr("term.kb")}`;
  return `${(bytes / 1024 / 1024).toFixed(1)} ${tr("term.mb")}`;
};

const cleanPath = (value: string) => value.replace(/^\.?\/+/, "").replace(/\/+$/, "");

const visibleFiles = (ctx: TerminalContext) =>
  ctx.files.filter((file) => !isHiddenFile(file.name));

const findFile = (ctx: TerminalContext, arg: string) => {
  const files = visibleFiles(ctx);
  const clean = cleanPath(arg);
  const exact = files.find((file) => file.name === clean);
  if (exact) return exact;
  const byBase = files.filter((file) => file.name.split("/").pop() === clean);
  return byBase.length === 1 ? byBase[0] : null;
};

const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

const formatDue = (value: string) =>
  new Date(value).toLocaleString(loc, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });

const listDir = (ctx: TerminalContext, arg: string): TerminalResult => {
  const path = cleanPath(arg);
  const prefix = path ? `${path}/` : "";
  const folders = new Set<string>();
  const files: string[] = [];
  let exists = path === "";

  for (const file of ctx.files) {
    if (!file.name.startsWith(prefix)) continue;
    exists = true;
    const rest = file.name.slice(prefix.length);
    const slash = rest.indexOf("/");
    if (slash >= 0) folders.add(rest.slice(0, slash));
    else if (!isHiddenFile(file.name)) files.push(rest);
  }

  if (!exists) return fail(tr("term.lsNoDir", { path }));

  const entries = [...Array.from(folders).sort().map((name) => `${name}/`), ...files.sort()];
  return ok(entries.length ? entries : [tr("term.empty")]);
};

interface TreeNode {
  children: Map<string, TreeNode>;
  isFile: boolean;
}

const printTree = (node: TreeNode, prefix: string, lines: string[]) => {
  const entries = Array.from(node.children.entries()).sort(([aName, a], [bName, b]) => {
    if (a.isFile !== b.isFile) return a.isFile ? 1 : -1;
    return aName.localeCompare(bName);
  });

  entries.forEach(([name, child], index) => {
    const last = index === entries.length - 1;
    lines.push(`${prefix}${last ? "└── " : "├── "}${name}${child.isFile ? "" : "/"}`);
    printTree(child, prefix + (last ? "    " : "│   "), lines);
  });
};

const tree = (ctx: TerminalContext): TerminalResult => {
  const root: TreeNode = { children: new Map(), isFile: false };

  for (const file of ctx.files) {
    const parts = file.name.split("/");
    let node = root;
    parts.forEach((part, index) => {
      const last = index === parts.length - 1;
      if (last && isHiddenFile(file.name)) return;
      let child = node.children.get(part);
      if (!child) {
        child = { children: new Map(), isFile: last };
        node.children.set(part, child);
      }
      node = child;
    });
  }

  const lines = [`${ctx.projectTitle}/`];
  printTree(root, "", lines);
  return ok(lines.length > 1 ? lines : [...lines, tr("term.empty")]);
};

const info = (ctx: TerminalContext): TerminalResult => {
  const files = visibleFiles(ctx);
  const folders = new Set<string>();
  for (const file of ctx.files) {
    const parts = file.name.split("/").slice(0, -1);
    parts.forEach((_, index) => folders.add(parts.slice(0, index + 1).join("/")));
  }

  const encoder = new TextEncoder();
  const bytes = files.reduce((sum, file) => sum + encoder.encode(file.content).length, 0);
  const lineCount = files.reduce(
    (sum, file) => sum + (file.content ? file.content.split("\n").length : 0),
    0
  );

  const languages = new Map<string, number>();
  for (const file of files) {
    const base = file.name.split("/").pop() ?? "";
    const extension = base.includes(".") ? (base.split(".").pop() ?? "").toLowerCase() : tr("term.noExt");
    languages.set(extension, (languages.get(extension) ?? 0) + 1);
  }

  return ok([
    `${tr("term.project")} ${ctx.projectTitle}`,
    `${tr("term.description")} ${ctx.projectDescription || tr("term.none")}`,
    `${tr("term.files")} ${files.length}`,
    `${tr("term.folders")} ${folders.size}`,
    `${tr("term.lines")} ${lineCount}`,
    `${tr("term.size")} ${formatSize(bytes)}`,
    `${tr("term.types")} ${
      Array.from(languages.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => `${name} (${count})`)
        .join(", ") || tr("term.none")
    }`
  ]);
};

const tasksReport = (ctx: TerminalContext): TerminalResult => {
  if (ctx.tasks.length === 0) return ok([tr("term.noTasks")]);

  const lines: string[] = [];
  for (const status of ["Планы", "В работе", "Готово"]) {
    const items = ctx.tasks.filter((task) => task.status === status);
    lines.push(`${status} (${items.length})`);
    for (const task of items) {
      lines.push(`  • ${task.title}${task.due ? ` — ${formatDue(task.due)}` : ""}`);
    }
  }
  return ok(lines);
};

const helpLines = () => tr("term.help").split("\n");

export function runCommand(input: string, ctx: TerminalContext): TerminalResult {
  tr = ctx.t;
  loc = ctx.locale;
  const [command, ...args] = tokenize(input);
  if (!command) return ok([]);

  switch (command.toLowerCase()) {
    case "help":
      return ok(helpLines());
    case "clear":
      return { lines: [], clear: true };
    case "whoami":
      return ok([ctx.userName || "guest"]);
    case "date":
      return ok([new Date().toLocaleString(loc)]);
    case "echo":
      return ok([args.join(" ")]);
    case "info":
      return info(ctx);
    case "tasks":
      return tasksReport(ctx);
    case "tree":
      return tree(ctx);
    case "ls":
      return listDir(ctx, args[0] ?? "");
    case "cat": {
      if (!args[0]) return fail(tr("term.catUsage"));
      const file = findFile(ctx, args[0]);
      if (!file) return fail(tr("term.catNotFound", { name: args[0] }));
      const lines = file.content.split("\n");
      return ok(
        lines.length > 200
          ? [...lines.slice(0, 200), tr("term.moreLines", { n: lines.length - 200 })]
          : lines
      );
    }
    case "wc": {
      const describe = (name: string, content: string) =>
        `${content ? content.split("\n").length : 0} ${tr("term.wcLines")}  ${countWords(content)} ${tr("term.wcWords")}  ${content.length} ${tr("term.wcChars")}  ${name}`;
      if (args[0]) {
        const file = findFile(ctx, args[0]);
        if (!file) return fail(tr("term.wcNotFound", { name: args[0] }));
        return ok([describe(file.name, file.content)]);
      }
      const files = visibleFiles(ctx);
      if (files.length === 0) return ok([tr("term.noFiles")]);
      return ok([
        ...files.map((file) => describe(file.name, file.content)),
        describe(tr("term.total"), files.map((file) => file.content).join("\n"))
      ]);
    }
    case "grep": {
      const query = args.join(" ").toLowerCase();
      if (!query) return fail(tr("term.grepUsage"));
      const matches: string[] = [];
      for (const file of visibleFiles(ctx)) {
        file.content.split("\n").forEach((line, index) => {
          if (line.toLowerCase().includes(query)) {
            matches.push(`${file.name}:${index + 1}: ${line.trim()}`);
          }
        });
      }
      if (matches.length === 0) return ok([tr("term.nothing")]);
      return ok(
        matches.length > 50
          ? [...matches.slice(0, 50), tr("term.moreMatches", { n: matches.length - 50 })]
          : matches
      );
    }
    case "find": {
      const query = args.join(" ").toLowerCase();
      if (!query) return fail(tr("term.findUsage"));
      const found = visibleFiles(ctx)
        .map((file) => file.name)
        .filter((name) => name.toLowerCase().includes(query));
      return ok(found.length ? found : [tr("term.nothing")]);
    }
    default:
      return fail(tr("term.unknown", { command }));
  }
}
