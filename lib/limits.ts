export const MAX_FILE_BYTES = 1_000_000;
export const MAX_FILES_PER_PROJECT = 500;
export const MAX_TITLE = 80;
export const MAX_DESCRIPTION = 500;

export const emailOk = (value: string) => /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(value);

export const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
