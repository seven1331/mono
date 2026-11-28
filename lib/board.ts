export type Status = "Планы" | "В работе" | "Готово";
export type Priority = "Обычный" | "Высокий";

export interface Task {
  id: string;
  title: string;
  detail: string;
  status: Status;
  priority: Priority;
  due: string;
}

export type BoardChange =
  | {
      action: "add";
      title: string;
      detail: string;
      status: Status;
      priority: Priority;
      due: string;
    }
  | {
      action: "change";
      id: string;
      title?: string;
      detail?: string;
      status?: Status;
      priority?: Priority;
      due?: string;
    }
  | { action: "delete"; id: string };

export const STATUSES: Status[] = ["Планы", "В работе", "Готово"];
export const PRIORITIES: Priority[] = ["Обычный", "Высокий"];

const DUE_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

const asStatus = (value: unknown): Status | undefined =>
  STATUSES.find((status) => status === value);

const asPriority = (value: unknown): Priority | undefined =>
  PRIORITIES.find((priority) => priority === value);

const asDue = (value: unknown): string | undefined => {
  if (value === "") return "";
  if (typeof value === "string" && DUE_PATTERN.test(value)) return value;
  return undefined;
};

const asString = (value: unknown): string | undefined =>
  typeof value === "string" ? value.trim() : undefined;

export function normalizeChanges(raw: unknown, tasks: Task[]): BoardChange[] {
  if (!Array.isArray(raw)) return [];

  const ids = new Set(tasks.map((task) => task.id));
  const result: BoardChange[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;

    if (entry.action === "add") {
      const title = asString(entry.title);
      if (!title) continue;
      result.push({
        action: "add",
        title,
        detail: asString(entry.detail) ?? "",
        status: asStatus(entry.status) ?? "Планы",
        priority: asPriority(entry.priority) ?? "Обычный",
        due: asDue(entry.due) ?? ""
      });
      continue;
    }

    const id = typeof entry.id === "string" ? entry.id : "";
    if (!ids.has(id)) continue;

    if (entry.action === "delete") {
      result.push({ action: "delete", id });
      continue;
    }

    if (entry.action === "change") {
      const change: BoardChange = { action: "change", id };
      const title = asString(entry.title);
      const detail = asString(entry.detail);
      const status = asStatus(entry.status);
      const priority = asPriority(entry.priority);
      const due = asDue(entry.due);
      if (title) change.title = title;
      if (detail !== undefined) change.detail = detail;
      if (status) change.status = status;
      if (priority) change.priority = priority;
      if (due !== undefined) change.due = due;
      if (Object.keys(change).length > 2) result.push(change);
    }
  }

  return result;
}

export function applyChanges(tasks: Task[], changes: BoardChange[]): Task[] {
  let next = [...tasks];

  changes.forEach((change, index) => {
    if (change.action === "add") {
      next.push({
        id: `${Date.now()}-${index}`,
        title: change.title,
        detail: change.detail,
        status: change.status,
        priority: change.priority,
        due: change.due
      });
    } else if (change.action === "delete") {
      next = next.filter((task) => task.id !== change.id);
    } else {
      next = next.map((task) =>
        task.id === change.id
          ? {
              ...task,
              ...(change.title !== undefined && { title: change.title }),
              ...(change.detail !== undefined && { detail: change.detail }),
              ...(change.status !== undefined && { status: change.status }),
              ...(change.priority !== undefined && { priority: change.priority }),
              ...(change.due !== undefined && { due: change.due })
            }
          : task
      );
    }
  });

  return next;
}

/** Серверная валидация доски: ограничивает размер и чистит поля. */
export function sanitizeTasks(raw: unknown): Task[] | null {
  if (!Array.isArray(raw) || raw.length > 500) return null;
  const result: Task[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const e = item as Record<string, unknown>;
    const title = asString(e.title)?.slice(0, 200);
    if (!title) continue;
    result.push({
      id: typeof e.id === "string" && e.id.length <= 64 ? e.id : `${Date.now()}-${result.length}`,
      title,
      detail: asString(e.detail)?.slice(0, 1000) ?? "",
      status: asStatus(e.status) ?? "Планы",
      priority: asPriority(e.priority) ?? "Обычный",
      due: asDue(e.due) ?? ""
    });
  }
  return result;
}
