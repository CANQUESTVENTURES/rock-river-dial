import { stationById } from "./stations.ts";
import { ACT_NAME, INDEX_ACTS, RELISTEN_SLUG, type TapeAct } from "./acts.ts";
import archiveIndex from "./archive-index.json" with { type: "json" };

export type { TapeAct };

export type ShowHit = { date: string; label: string; ref?: string };

export type TapeQuery = { date?: string; year?: number; month?: number; ref?: string };

export type Tape = {
  token: string;
  title: string;
  artist: string;
  date: string;
  ref?: string;
  tracks: string[];
};

const cues = new Map<string, { title: string; artist: string }>();
const episodes = new Map<string, { url: string; title: string; artist: string; at: number }>();
const yearsCache = new Map<TapeAct, number[]>();
const showsCache = new Map<string, ShowHit[]>();

const UA = "Mozilla/5.0 (compatible; RockRiverDial/1.0)";

function playableTrack(url: string): boolean {
  return (
    url.startsWith("https://archive.org/download/") || url.startsWith("https://phish.in/blob/")
  );
}

function remember(tape: Tape, stationId: string) {
  cues.set(stationId, { title: tape.title, artist: tape.artist });
}

export function cueFor(id: string): { title: string; artist: string } | null {
  return cues.get(id) ?? null;
}

/**
 * Tape tokens carry their own track list (base64url JSON) instead of pointing
 * at isolate memory: on Workers the pick request and the later audio requests
 * can land on different isolates. Every URL is re-checked against the allowlist
 * when it is played, so a forged token cannot make the proxy fetch anything else.
 */
function encodeTracks(tracks: string[]): string {
  const bytes = new TextEncoder().encode(JSON.stringify(tracks));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeTracks(token: string): string[] | null {
  if (!/^[A-Za-z0-9_-]{1,12000}$/.test(token)) return null;
  try {
    const bin = atob(token.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const list: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(list) || list.length > 200) return null;
    return list.every((item) => typeof item === "string") ? (list as string[]) : null;
  } catch {
    return null;
  }
}

export function trackUrl(token: string, index: number): string | null {
  const url = decodeTracks(token)?.[index];
  if (!url) return null;
  const allowed = playableTrack(url) || url.startsWith("https://play.publicradio.org/");
  if (!allowed) return null;
  return url;
}

async function rangedAudio(url: string): Promise<boolean> {
  const res = await fetch(url, {
    headers: { Range: "bytes=0-200", "User-Agent": UA, Accept: "*/*" },
    redirect: "follow",
    signal: AbortSignal.timeout(8000),
  });
  const type = (res.headers.get("content-type") ?? "").toLowerCase();
  await res.body?.cancel().catch(() => {});
  return (res.status === 200 || res.status === 206) && type.includes("audio");
}

function iso(day: Date): string {
  const y = day.getUTCFullYear();
  const m = String(day.getUTCMonth() + 1).padStart(2, "0");
  const d = String(day.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function phcDays(year?: number, month?: number): Date[] {
  const start = Date.UTC(1996, 0, 6);
  const end = Date.UTC(2016, 5, 25);
  const days: Date[] = [];
  for (let t = start; t <= end; t += 7 * 86400000) {
    const day = new Date(t);
    if (year && day.getUTCFullYear() !== year) continue;
    if (month && day.getUTCMonth() + 1 !== month) continue;
    days.push(day);
  }
  return days;
}

function shuffle<T>(list: T[]): T[] {
  const next = list.slice();
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = next[i]!;
    next[i] = next[j]!;
    next[j] = swap;
  }
  return next;
}

type IndexEntry = { act: TapeAct; ref: string; url: string; date: string; title: string };

type IndexFile = {
  acts: Record<string, { items: string[]; e: [number, string, string, string][] }>;
};

const indexCache = new Map<TapeAct, IndexEntry[]>();

function isIndexAct(act: TapeAct): boolean {
  return INDEX_ACTS.includes(act);
}

/** Short stable id for an episode, so "heard" survives an index rebuild. */
function refOf(item: string, file: string): string {
  let hash = 0x811c9dc5;
  for (const char of `${item}/${file}`)
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return hash.toString(36);
}

export function archiveUrl(item: string, file: string): string {
  return `https://archive.org/download/${item}/${encodeURIComponent(file)}`;
}

function entriesOf(act: TapeAct): IndexEntry[] {
  const cached = indexCache.get(act);
  if (cached) return cached;
  const data = (archiveIndex as unknown as IndexFile).acts[act];
  const entries = (data?.e ?? []).map(([itemAt, file, date, title]) => {
    const item = data!.items[itemAt]!;
    return {
      act,
      ref: refOf(item, file),
      url: archiveUrl(item, file),
      date,
      title: title || file.replace(/\.mp3$/i, ""),
    };
  });
  indexCache.set(act, entries);
  return entries;
}

function showLabel(entry: IndexEntry): string {
  const when =
    entry.date.length === 10
      ? new Date(`${entry.date}T00:00:00Z`).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        })
      : entry.date.length === 7
        ? new Date(`${entry.date}-01T00:00:00Z`).toLocaleDateString("en-US", {
            month: "short",
            timeZone: "UTC",
          })
        : "";
  return when ? `${when} · ${entry.title}` : entry.title;
}

/** A few episode URLs of an archive.org act, for the station health check. */
export function sampleIndexUrls(act: TapeAct, count: number): string[] {
  return shuffle(entriesOf(act))
    .slice(0, count)
    .map((entry) => entry.url);
}

async function pickIndex(act: TapeAct, query: TapeQuery): Promise<Tape> {
  let pool = entriesOf(act);
  if (query.ref) pool = pool.filter((entry) => entry.ref === query.ref);
  else if (query.date) pool = pool.filter((entry) => entry.date === query.date);
  else if (query.year) {
    pool = pool.filter((entry) => entry.date.startsWith(String(query.year)));
    if (query.month) {
      const month = String(query.month).padStart(2, "0");
      pool = pool.filter((entry) => entry.date.slice(5, 7) === month);
    }
  }
  const tries = query.ref || query.date ? pool.slice(0, 3) : shuffle(pool).slice(0, 6);
  for (const entry of tries) {
    try {
      if (!(await rangedAudio(entry.url))) continue;
    } catch {
      continue;
    }
    const title = entry.date.length === 10 ? `${entry.date} · ${entry.title}` : entry.title;
    return {
      token: encodeTracks([entry.url]),
      title,
      artist: ACT_NAME[act],
      date: entry.date,
      ref: entry.ref,
      tracks: [entry.url],
    };
  }
  throw new Error("no episode");
}

export async function yearsFor(act: TapeAct): Promise<number[]> {
  const cached = yearsCache.get(act);
  if (cached) return cached;
  if (isIndexAct(act)) {
    const years = [
      ...new Set(
        entriesOf(act)
          .filter((entry) => entry.date)
          .map((entry) => Number(entry.date.slice(0, 4))),
      ),
    ].sort((a, b) => b - a);
    yearsCache.set(act, years);
    return years;
  }
  if (act === "phc") {
    const years = [...new Set(phcDays().map((day) => day.getUTCFullYear()))].sort((a, b) => b - a);
    yearsCache.set(act, years);
    return years;
  }
  const slug = RELISTEN_SLUG[act];
  if (!slug) throw new Error("no years");
  const res = await fetch(`https://api.relisten.net/api/v2/artists/${slug}/years`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error("no years");
  const body = (await res.json()) as { year?: string; show_count?: number }[];
  const years = body
    .filter((item) => (item.show_count ?? 0) > 0 && /^\d{4}$/.test(item.year ?? ""))
    .map((item) => Number(item.year))
    .sort((a, b) => b - a);
  yearsCache.set(act, years);
  return years;
}

export async function showsFor(act: TapeAct, year: number): Promise<ShowHit[]> {
  const key = `${act}:${year}`;
  const cached = showsCache.get(key);
  if (cached) return cached;
  if (isIndexAct(act)) {
    const shows = entriesOf(act)
      .filter((entry) => entry.date.startsWith(String(year)))
      .map((entry) => ({ date: entry.date, label: showLabel(entry), ref: entry.ref }));
    showsCache.set(key, shows);
    return shows;
  }
  if (act === "phc") {
    const shows = phcDays(year).map((day) => {
      const label = day.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
      return { date: iso(day), label };
    });
    showsCache.set(key, shows);
    return shows;
  }
  const slug = RELISTEN_SLUG[act];
  if (!slug) throw new Error("no shows");
  const res = await fetch(`https://api.relisten.net/api/v2/artists/${slug}/years/${year}`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error("no shows");
  const body = (await res.json()) as { shows?: RelistenShow[] };
  const shows = (body.shows ?? [])
    .map((show) => {
      const date = (show.date || show.display_date || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
      const when = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
      const venue = show.venue?.name?.trim();
      return { date, label: venue ? `${when} · ${venue}` : when };
    })
    .filter((show): show is ShowHit => Boolean(show))
    .sort((a, b) => a.date.localeCompare(b.date));
  showsCache.set(key, shows);
  return shows;
}
function phcUrl(day: Date): string {
  const y = day.getUTCFullYear();
  const m = String(day.getUTCMonth() + 1).padStart(2, "0");
  const d = String(day.getUTCDate()).padStart(2, "0");
  return `https://play.publicradio.org/api-2.0.1/o/phc/${y}/${m}/${d}/phc_${y}${m}${d}_128.mp3`;
}

async function pickPhc(query: TapeQuery): Promise<Tape> {
  let pool = phcDays(query.year, query.month);
  if (query.date) pool = pool.filter((day) => iso(day) === query.date);
  if (pool.length === 0) throw new Error("no episode");
  const tries = query.date ? pool : shuffle(pool).slice(0, 8);
  for (const day of tries) {
    const url = phcUrl(day);
    try {
      if (!(await rangedAudio(url))) continue;
    } catch {
      continue;
    }
    const title = day.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
    return {
      token: encodeTracks([url]),
      title,
      artist: "A Prairie Home Companion",
      date: iso(day),
      tracks: [url],
    };
  }
  throw new Error("no episode");
}

type RelistenTrack = { mp3_url?: string; track_position?: number };
type RelistenSet = { index?: number; tracks?: RelistenTrack[] };
type RelistenSource = { sets?: RelistenSet[] };
type RelistenShow = {
  date?: string;
  display_date?: string;
  venue?: { name?: string };
  sources?: RelistenSource[];
};

function tracksFrom(show: RelistenShow): string[] {
  let best: string[] = [];
  for (const source of show.sources ?? []) {
    const tracks: string[] = [];
    const sets = [...(source.sets ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    for (const set of sets) {
      const list = [...(set.tracks ?? [])].sort(
        (a, b) => (a.track_position ?? 0) - (b.track_position ?? 0),
      );
      for (const track of list) {
        if (track.mp3_url && playableTrack(track.mp3_url)) tracks.push(track.mp3_url);
      }
    }
    if (tracks.length > best.length) best = tracks;
  }
  return best;
}

function tapeFromShow(show: RelistenShow, artist: string): Tape | null {
  const tracks = tracksFrom(show);
  if (tracks.length < 4) return null;
  const date = (show.display_date || show.date || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const venue = show.venue?.name?.trim() || "";
  const title = [date, venue].filter(Boolean).join(" · ") || "Archived show";
  return { token: encodeTracks(tracks), title, artist, date, tracks };
}

async function showOn(slug: string, date: string): Promise<RelistenShow | null> {
  const res = await fetch(`https://api.relisten.net/api/v2/artists/${slug}/shows/${date}`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  return (await res.json()) as RelistenShow;
}

async function pickRelisten(act: TapeAct, query: TapeQuery): Promise<Tape> {
  const slug = RELISTEN_SLUG[act];
  if (!slug) throw new Error("no show");
  const artist = ACT_NAME[act];
  let dates: string[] = [];
  if (query.date) dates = [query.date];
  else if (query.year) {
    const shows = await showsFor(act, query.year);
    dates = shuffle(
      shows
        .filter((show) => !query.month || Number(show.date.slice(5, 7)) === query.month)
        .map((show) => show.date),
    ).slice(0, 4);
  }
  if (dates.length > 0) {
    for (const date of dates) {
      const show = await showOn(slug, date);
      if (!show) continue;
      const tape = tapeFromShow(show, artist);
      if (tape) return tape;
    }
    throw new Error("no show");
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`https://api.relisten.net/api/v2/artists/${slug}/shows/random`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) continue;
    const tape = tapeFromShow((await res.json()) as RelistenShow, artist);
    if (tape) return tape;
  }
  throw new Error("no show");
}

export async function pickAct(act: TapeAct, query: TapeQuery = {}): Promise<Tape> {
  const tape = isIndexAct(act)
    ? await pickIndex(act, query)
    : act === "phc"
      ? await pickPhc(query)
      : await pickRelisten(act, query);
  remember(tape, act);
  return tape;
}

function decode(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function seconds(raw: string | undefined): number | null {
  if (!raw) return null;
  const text = raw.trim();
  if (/^\d+$/.test(text)) return Number(text);
  const parts = text.split(":").map((part) => Number(part));
  if (parts.some((part) => Number.isNaN(part))) return null;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

export function episodeFromFeed(
  xml: string,
  artist: string,
): { url: string; title: string; artist: string } | null {
  const items = xml.split(/<item\b/i).slice(1);
  const found: { url: string; title: string; at: number; duration: number | null }[] = [];
  for (const item of items) {
    const enclosure = item.match(/<enclosure\b[^>]*>/i)?.[0] ?? "";
    const url = enclosure.match(/\burl=["']([^"']+)["']/i)?.[1];
    if (!url) continue;
    const clean = decode(url);
    const type = (enclosure.match(/\btype=["']([^"']+)["']/i)?.[1] ?? "").toLowerCase();
    const path = clean.split("?")[0]?.toLowerCase() ?? "";
    if (!type.includes("audio") && !path.endsWith(".mp3") && !path.endsWith(".m4a")) continue;
    if (/patreon\.com|plus\.npr\.org|funding/i.test(clean)) continue;
    const title = decode(item.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "Episode");
    const stamp = Date.parse(item.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? "");
    const duration = seconds(item.match(/<itunes:duration>([\s\S]*?)<\/itunes:duration>/i)?.[1]);
    found.push({ url: clean, title, at: Number.isNaN(stamp) ? 0 : stamp, duration });
  }
  let pool = found.filter((item) => item.duration === null || item.duration >= 8 * 60);
  if (pool.length === 0) pool = found;
  const serious = pool.filter((item) => !/introducing:|trailer|live event/i.test(item.title));
  if (serious.length > 0) pool = serious;
  pool.sort((a, b) => b.at - a.at);
  const pick = pool[0];
  if (!pick) return null;
  return { url: pick.url, title: pick.title, artist };
}

export async function episodeFor(id: string): Promise<string | null> {
  const station = stationById(id);
  if (!station?.feed) return null;
  const cached = episodes.get(id);
  if (cached && Date.now() - cached.at < 6 * 60 * 60 * 1000) {
    cues.set(id, { title: cached.title, artist: cached.artist });
    return cached.url;
  }
  const res = await fetch(station.feed, {
    headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml, */*" },
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return null;
  const xml = await res.text();
  const episode = episodeFromFeed(xml, station.name);
  if (!episode) return null;
  episodes.set(id, { ...episode, at: Date.now() });
  cues.set(id, { title: episode.title, artist: episode.artist });
  return episode.url;
}
