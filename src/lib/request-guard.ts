import { textUpTo } from "./safe-fetch.ts";

/** True when another site's page sent this request. Browsers set both headers; page scripts cannot. */
export function fromOtherSite(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

/** A small JSON object from a POST body, or null when it is the wrong type, too big, or malformed. */
export async function readJson(
  request: Request,
  max: number,
): Promise<Record<string, unknown> | null> {
  const type = (request.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") return null;
  try {
    const body: unknown = JSON.parse((await textUpTo(request, max)) ?? "null");
    return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * A per-visitor cap held in isolate memory. It slows one noisy client; it is not a global limit, because
 * Workers spreads traffic over many isolates. A Cloudflare rate limiting rule is the real ceiling.
 */
export function createLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { count: number; until: number }>();
  return (request: Request, now = Date.now()): boolean => {
    const key = request.headers.get("cf-connecting-ip") ?? "unknown";
    const entry = hits.get(key);
    if (entry && entry.until > now) {
      entry.count += 1;
      return entry.count <= limit;
    }
    if (hits.size >= 2000) hits.clear();
    hits.set(key, { count: 1, until: now + windowMs });
    return true;
  };
}
