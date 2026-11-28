export const HIDDEN_FILE = ".gitkeep";

export function normalizePath(input: string): string | null {
  const parts = input
    .replace(/\\/g, "/")
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0) return null;
  if (parts.some((part) => part === ".." || part === ".")) return null;

  const path = parts.join("/");
  return path.length > 200 ? null : path;
}

export const isHiddenFile = (name: string) => name.split("/").pop() === HIDDEN_FILE;
