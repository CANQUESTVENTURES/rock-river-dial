import { fetchPublic, textUpTo } from "./safe-fetch.ts";

export type NowPlaying = {
  title: string;
  artist: string;
};

function clean(value: string): string {
  return value
    .replaceAll("\u0026amp;", "\u0026")
    .replaceAll("\u0026apos;", "'")
    .replaceAll("\u0026#39;", "'")
    .replaceAll("\u0026quot;", '"')
    .replaceAll("\u0026lt;", "<")
    .replaceAll("\u0026gt;", ">")
    .trim();
}

function tritonMount(stream: string): string | null {
  const match = stream.match(/livestream-redirect\/([A-Za-z0-9]+)\./);
  return match?.[1] ?? null;
}

function cdata(xml: string, name: string): string {
  const match = xml.match(new RegExp(`<property name="${name}"><!\\[CDATA\\[([\\s\\S]*?)\\]\\]>`));
  return match?.[1]?.trim() ?? "";
}

export function fromTriton(xml: string): NowPlaying | null {
  const title = clean(cdata(xml, "cue_title"));
  const artist = clean(cdata(xml, "track_artist_name"));
  if (!title && !artist) return null;
  if (/commercial break/i.test(title)) return null;
  return { title: title || artist, artist: title ? artist : "" };
}

export function fromIcy(meta: string): NowPlaying | null {
  const key = "StreamTitle='";
  const start = meta.indexOf(key);
  if (start < 0) return null;
  const rest = meta.slice(start + key.length);
  const end = rest.indexOf("';");
  const raw = clean((end >= 0 ? rest.slice(0, end) : rest).replace(/\0/g, ""));
  if (!raw || /commercial break|^ad\|/i.test(raw)) return null;
  return splitCue(raw);
}

function splitCue(raw: string): NowPlaying {
  if (raw.includes(" | ")) {
    const [show, rest] = raw.split(/\s+\|\s+/, 2);
    const by = rest.split(/\s+by\s+/i);
    if (by.length >= 2) {
      return {
        title: by[0]?.trim() || rest.trim(),
        artist: (by[1]?.split(/\s+from\s+/i)[0] ?? show).trim(),
      };
    }
    return { title: rest.trim(), artist: show.trim() };
  }
  const parts = raw
    .split(" - ")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 2) return { title: parts[1] ?? raw, artist: parts[0] ?? "" };
  return { title: raw, artist: "" };
}

async function readTriton(mount: string, signal: AbortSignal): Promise<NowPlaying | null> {
  const url = `https://np.tritondigital.com/public/nowplaying?mountName=${encodeURIComponent(mount)}&numberToFetch=1&eventType=track`;
  const res = await fetch(url, { signal, headers: { Accept: "application/xml,text/xml,*/*" } });
  if (!res.ok) return null;
  return fromTriton((await textUpTo(res, 256_000)) ?? "");
}

async function readIcy(stream: string, signal: AbortSignal): Promise<NowPlaying | null> {
  const res = await fetchPublic(stream, {
    headers: {
      "Icy-MetaData": "1",
      "User-Agent": "Mozilla/5.0 (compatible; RockRiverDial/1.0)",
      Accept: "*/*",
    },
    signal,
  });
  if (!res.ok || !res.body) {
    await res.body?.cancel().catch(() => undefined);
    return null;
  }
  const interval = Number(res.headers.get("icy-metaint"));
  if (!Number.isFinite(interval) || interval <= 0 || interval > 64000) {
    await res.body.cancel().catch(() => undefined);
    return null;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const need = interval + 1 + 4080;
  try {
    while (total < need) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      total += value.length;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const buf = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buf.set(chunk, offset);
    offset += chunk.length;
  }
  if (buf.length < interval + 1) return null;
  const length = (buf[interval] ?? 0) * 16;
  if (length <= 0 || buf.length < interval + 1 + length) return null;
  const text = new TextDecoder("latin1").decode(buf.subarray(interval + 1, interval + 1 + length));
  return fromIcy(text);
}

export async function readNowPlaying(
  stream: string,
  signal: AbortSignal,
): Promise<NowPlaying | null> {
  const mount = tritonMount(stream);
  if (mount) {
    try {
      const track = await readTriton(mount, signal);
      if (track) return track;
    } catch {
      /* fall through to the stream's own cue */
    }
  }
  return readIcy(stream, signal);
}
