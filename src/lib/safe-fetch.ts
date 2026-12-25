/** Server-side fetch for addresses a listener can choose. Nothing here reaches a private network. */

const MAX_URL = 500;
const MAX_HOPS = 8;

/** Databases, caches, and remote-login ports that never carry a radio stream. */
const CLOSED_PORTS = new Set([
  1433, 1521, 2049, 2375, 2376, 2379, 3306, 3389, 5432, 5900, 6379, 6443, 9200, 10250, 11211, 27017,
]);

const PRIVATE_SUFFIX = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|home\.arpa)$/;

function privateV4(a: number, b: number, c: number): boolean {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

/** Only global unicast (2000::/3) is public, minus the tunnels and documentation blocks inside it. */
function privateV6(host: string): boolean {
  const [first = "", second = ""] = host.split(":");
  const head = parseInt(first || "0", 16);
  const next = parseInt(second || "0", 16);
  if (head < 0x2000 || head > 0x3fff) return true;
  return head === 0x2002 || (head === 0x2001 && (next === 0 || next === 0xdb8));
}

/**
 * `new URL` has already turned decimal, hex, octal and short IPv4 forms into dotted quads, so these checks see
 * the real address. A public name that resolves to a private address is not caught here: Workers has no route
 * to private networks, which covers that case.
 */
function isPublic(url: URL, selfHost: string): boolean {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password) return false;
  const port = url.port === "" ? 0 : Number(url.port);
  if (port !== 0 && port !== 80 && port !== 443 && (port < 1024 || CLOSED_PORTS.has(port)))
    return false;
  const host = url.hostname.toLowerCase().replace(/\.+$/, "");
  if (host.startsWith("[")) return !privateV6(host.slice(1, -1));
  const quad = host.match(/^(\d+)\.(\d+)\.(\d+)\.\d+$/);
  if (quad) return !privateV4(Number(quad[1]), Number(quad[2]), Number(quad[3]));
  if (!host.includes(".") || PRIVATE_SUFFIX.test(host)) return false;
  // The dial must not be asked to proxy itself: one request would fan out into many.
  return !selfHost || host !== selfHost.toLowerCase();
}

/** The parsed address when it is a public http(s) URL a listener may use, or null. */
export function publicUrl(raw: string, selfHost = ""): URL | null {
  if (raw.length > MAX_URL) return null;
  try {
    const url = new URL(raw);
    return isPublic(url, selfHost) ? url : null;
  } catch {
    return null;
  }
}

/** Follows redirects one at a time, so a public address cannot hand the request to a private one. */
export async function fetchPublic(
  first: string,
  init: Omit<RequestInit, "redirect"> = {},
  selfHost = "",
): Promise<Response> {
  let url = new URL(first);
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    if (!isPublic(url, selfHost)) throw new Error("address not allowed");
    const res = await fetch(url.href, { ...init, redirect: "manual" });
    const location = [301, 302, 303, 307, 308].includes(res.status)
      ? res.headers.get("location")
      : null;
    if (!location) return res;
    await res.body?.cancel().catch(() => {});
    url = new URL(location, url);
  }
  throw new Error("too many redirects");
}

/** Reads a body as text, or null once it grows past `max` bytes. */
export async function textUpTo(body: Request | Response, max: number): Promise<string | null> {
  if (Number(body.headers.get("content-length") ?? 0) > max) {
    await body.body?.cancel().catch(() => {});
    return null;
  }
  const reader = body.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let total = 0;
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return text + decoder.decode();
    total += value.length;
    if (total > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}
