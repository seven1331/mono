export type CodeEdit =
  | { action: "add"; afterLine: number; text: string }
  | { action: "change"; startLine: number; endLine: number; text: string }
  | { action: "delete"; startLine: number; endLine: number };

const toInt = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : null;

const toText = (value: unknown) => (typeof value === "string" ? value : "");

const splitText = (text: string) => {
  if (text === "") return [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
};

export function normalizeEdits(raw: unknown, lineCount: number): CodeEdit[] {
  if (!Array.isArray(raw)) return [];

  const result: CodeEdit[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;

    if (entry.action === "add") {
      const afterLine = toInt(entry.afterLine);
      const text = toText(entry.text);
      if (afterLine === null || afterLine < 0 || afterLine > lineCount || !text) continue;
      result.push({ action: "add", afterLine, text });
      continue;
    }

    if (entry.action === "change" || entry.action === "delete") {
      const startLine = toInt(entry.startLine);
      const endLine = toInt(entry.endLine) ?? startLine;
      if (startLine === null || endLine === null) continue;
      if (startLine < 1 || endLine < startLine || endLine > lineCount) continue;

      if (entry.action === "delete") {
        result.push({ action: "delete", startLine, endLine });
      } else {
        result.push({ action: "change", startLine, endLine, text: toText(entry.text) });
      }
    }
  }

  const ranged = result
    .filter((edit) => edit.action !== "add")
    .sort((a, b) => (a as { startLine: number }).startLine - (b as { startLine: number }).startLine);

  const accepted: CodeEdit[] = [];
  let lastEnd = 0;
  for (const edit of ranged) {
    const range = edit as { startLine: number; endLine: number };
    if (range.startLine <= lastEnd) continue;
    lastEnd = range.endLine;
    accepted.push(edit);
  }

  const adds = result.filter(
    (edit) =>
      edit.action === "add" &&
      !accepted.some((range) => {
        const { startLine, endLine } = range as { startLine: number; endLine: number };
        return edit.afterLine >= startLine && edit.afterLine < endLine;
      })
  );
  return [...accepted, ...adds].sort((a, b) => anchorOf(a) - anchorOf(b));
}

const anchorOf = (edit: CodeEdit) =>
  edit.action === "add" ? edit.afterLine + 0.5 : edit.startLine;

export function applyEdits(code: string, edits: CodeEdit[]): string {
  const lines = code.split("\n");

  const ordered = [...edits].sort((a, b) => anchorOf(b) - anchorOf(a));

  for (const edit of ordered) {
    if (edit.action === "add") {
      lines.splice(edit.afterLine, 0, ...splitText(edit.text));
    } else if (edit.action === "change") {
      lines.splice(edit.startLine - 1, edit.endLine - edit.startLine + 1, ...splitText(edit.text));
    } else {
      lines.splice(edit.startLine - 1, edit.endLine - edit.startLine + 1);
    }
  }

  return lines.join("\n");
}

export const editLines = (text: string) => splitText(text);

export function numberCode(code: string): string {
  return code
    .split("\n")
    .map((line, index) => `${index + 1}| ${line}`)
    .join("\n");
}
