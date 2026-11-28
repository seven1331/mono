/** Простой in-memory лимитер. Для нескольких инстансов замените на Redis/Upstash. */
const hits = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = hits.get(key);

  if (!entry || entry.reset < now) {
    hits.set(key, { count: 1, reset: now + windowMs });
    if (hits.size > 5000) {
      hits.forEach((value, k) => {
        if (value.reset < now) hits.delete(k);
      });
    }
    return true;
  }

  entry.count += 1;
  return entry.count <= limit;
}

export const clientIp = (headers: Headers | Record<string, unknown> | undefined): string => {
  if (!headers) return "unknown";
  const raw =
    headers instanceof Headers
      ? headers.get("x-forwarded-for")
      : (headers["x-forwarded-for"] as string | undefined);
  return raw?.split(",")[0]?.trim() || "unknown";
};
