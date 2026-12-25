import type { Station } from "./stations.ts";
import type { TapeAct } from "./acts.ts";
import { MAX_FEED, episodeFromFeed, sampleIndexUrls, scriptureSections } from "./tapes.ts";
import { fetchPublic, textUpTo } from "./safe-fetch.ts";
import { INDEX_ACTS, RELISTEN_SLUG, SCRIPTURE_ACTS } from "./acts.ts";

const UA = "Mozilla/5.0 (compatible; RockRiverDial/1.0)";

export type ProbeMode = "quick" | "deep";

export type ProbeResult = { ok: boolean; reason: string; detail?: string };

const ok = (detail?: string): ProbeResult => ({ ok: true, reason: "ok", detail });
const bad = (reason: string): ProbeResult => ({ ok: false, reason });

function typeOf(res: Response): string {
  return (res.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

function audioish(status: number, type: string, icy: boolean): boolean {
  if (status !== 200 && status !== 206) return false;
  if (type.includes("text/html") || type.includes("json") || type.includes("xml")) return false;
  if (
    type.startsWith("audio/") ||
    type.includes("mpegurl") ||
    type.includes("ogg") ||
    type === "application/octet-stream" ||
    type === "application/aacp"
  ) {
    return true;
  }
  return icy || type === "";
}

/** True when the first bytes look like MP3, AAC/ADTS, Ogg, MP4 or FLAC audio. */
export function looksLikeAudio(head: Uint8Array): boolean {
  if (head.length < 4) return false;
  const [a = 0, b = 0, c = 0, d = 0] = head;
  if (a === 0x49 && b === 0x44 && c === 0x33) return true;
  if (a === 0xff && (b & 0xe0) === 0xe0) return true;
  if (a === 0x4f && b === 0x67 && c === 0x67 && d === 0x53) return true;
  if (a === 0x66 && b === 0x4c && c === 0x61 && d === 0x43) return true;
  if (
    head.length >= 8 &&
    head[4] === 0x66 &&
    head[5] === 0x74 &&
    head[6] === 0x79 &&
    head[7] === 0x70
  )
    return true;
  return false;
}

async function once(
  url: string,
  timeout: number,
  ranged: boolean,
): Promise<true | false | "again"> {
  const headers: Record<string, string> = { "User-Agent": UA, Accept: "*/*", "Icy-MetaData": "0" };
  if (ranged) headers.Range = "bytes=0-1";
  const res = await fetchPublic(url, {
    headers,
    signal: AbortSignal.timeout(timeout),
  });
  if (res.status === 416) {
    await res.body?.cancel().catch(() => {});
    return "again";
  }
  const icy = Boolean(res.headers.get("icy-name") || res.headers.get("icy-metaint"));
  const verdict = audioish(res.status, typeOf(res), icy);
  await res.body?.cancel().catch(() => {});
  return verdict;
}

async function quickAudio(url: string, timeout = 6000): Promise<ProbeResult> {
  try {
    const first = await once(url, timeout, true);
    const verdict = first === "again" ? await once(url, timeout, false) : first;
    return verdict === true ? ok() : bad("not audio");
  } catch (err) {
    return bad(err instanceof Error && err.name === "TimeoutError" ? "timeout" : "unreachable");
  }
}

/** Reads real audio bytes, like the player does, and sniffs the container. */
export function probeAudioUrl(url: string, selfHost = ""): Promise<ProbeResult> {
  return deepAudio(url, 12000, 8000, selfHost);
}

async function deepAudio(
  url: string,
  timeout = 12000,
  minBytes = 16000,
  selfHost = "",
): Promise<ProbeResult> {
  try {
    const res = await fetchPublic(
      url,
      {
        headers: { "User-Agent": UA, Accept: "*/*", "Icy-MetaData": "0" },
        signal: AbortSignal.timeout(timeout),
      },
      selfHost,
    );
    if (res.status !== 200 && res.status !== 206) {
      await res.body?.cancel().catch(() => {});
      return bad(`HTTP ${res.status}`);
    }
    const type = typeOf(res);
    if (type.includes("html") || type.includes("json") || type.includes("xml")) {
      await res.body?.cancel().catch(() => {});
      return bad(`content-type ${type}`);
    }
    const reader = res.body?.getReader();
    if (!reader) return bad("no body");
    let total = 0;
    let head = new Uint8Array(0);
    try {
      while (total < minBytes) {
        const { value, done } = await reader.read();
        if (done || !value) break;
        if (head.length === 0) head = value.slice(0, 16);
        total += value.length;
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    if (total < minBytes) return bad(`only ${total} bytes`);
    if (!looksLikeAudio(head) && !type.startsWith("audio/")) return bad("bytes are not audio");
    const name = res.headers.get("icy-name");
    return ok([type, name].filter(Boolean).join(" · "));
  } catch (err) {
    return bad(err instanceof Error && err.name === "TimeoutError" ? "timeout" : "unreachable");
  }
}

async function readFeed(url: string): Promise<string | null> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, text/xml, */*" },
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    return null;
  }
  return textUpTo(res, MAX_FEED);
}

async function probeFeed(station: Station, mode: ProbeMode): Promise<ProbeResult> {
  try {
    const xml = await readFeed(station.feed ?? "");
    if (!xml) return bad("feed unreachable");
    const episode = episodeFromFeed(xml, station.name);
    if (!episode) return bad("feed has no audio episode");
    return mode === "deep" ? await deepAudio(episode.url, 15000, 8000) : ok();
  } catch {
    return bad("feed unreachable");
  }
}

function phcUrl(day: Date): string {
  const y = day.getUTCFullYear();
  const m = String(day.getUTCMonth() + 1).padStart(2, "0");
  const d = String(day.getUTCDate()).padStart(2, "0");
  return `https://play.publicradio.org/api-2.0.1/o/phc/${y}/${m}/${d}/phc_${y}${m}${d}_128.mp3`;
}

async function probePhc(mode: ProbeMode): Promise<ProbeResult> {
  const end = Date.UTC(2016, 5, 25);
  for (const weeks of [0, 1, 2, 3]) {
    const url = phcUrl(new Date(end - weeks * 7 * 86400000));
    const result =
      mode === "deep" ? await deepAudio(url, 12000, 8000) : await quickAudio(url, 7000);
    if (result.ok) return result;
  }
  return bad("no recent Saturday answered");
}

type RelistenShow = { sources?: { sets?: { tracks?: { mp3_url?: string }[] }[] }[] };

function firstMp3(show: RelistenShow): string | null {
  for (const source of show.sources ?? []) {
    for (const set of source.sets ?? []) {
      for (const track of set.tracks ?? []) {
        const url = track.mp3_url ?? "";
        if (
          url.startsWith("https://archive.org/download/") ||
          url.startsWith("https://phish.in/blob/")
        )
          return url;
      }
    }
  }
  return null;
}

async function probeRelisten(slug: string, mode: ProbeMode): Promise<ProbeResult> {
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(`https://api.relisten.net/api/v2/artists/${slug}/shows/random`, {
        headers: { "User-Agent": UA, Accept: "application/json" },
        redirect: "follow",
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) continue;
      const url = firstMp3((await res.json()) as RelistenShow);
      if (!url) continue;
      const result =
        mode === "deep" ? await deepAudio(url, 15000, 8000) : await quickAudio(url, 8000);
      if (result.ok) return result;
    }
    return bad("no show answered");
  } catch {
    return bad("show list unreachable");
  }
}

/** Archive.org acts: a few random episodes from the bundled index must answer with audio. */
async function probeIndex(act: TapeAct, mode: ProbeMode): Promise<ProbeResult> {
  const urls = await sampleIndexUrls(act, 4);
  if (urls.length === 0) return bad("empty index");
  for (const url of urls) {
    const result =
      mode === "deep" ? await deepAudio(url, 20000, 8000) : await quickAudio(url, 8000);
    if (result.ok) return result;
  }
  return bad("no sampled episode answered");
}

/** Scripture texts: the first, a middle, and the last section of the text must stream. */
async function probeScripture(act: TapeAct, mode: ProbeMode): Promise<ProbeResult> {
  const sections = scriptureSections(act);
  if (sections.length === 0) return bad("empty index");
  const picks = [sections[0]!, sections[Math.floor(sections.length / 2)]!, sections.at(-1)!];
  let last: ProbeResult = bad("no section answered");
  for (const section of picks) {
    last =
      mode === "deep"
        ? await deepAudio(section.url, 25000, 8000)
        : await quickAudio(section.url, 8000);
    if (!last.ok) return bad(`section "${section.title}": ${last.reason}`);
  }
  return last;
}

/** Does this station's stream, feed, or archive answer with audio right now? */
export async function checkStation(
  station: Station,
  mode: ProbeMode = "quick",
): Promise<ProbeResult> {
  if (station.tape === "phc") return probePhc(mode);
  if (station.tape && RELISTEN_SLUG[station.tape])
    return probeRelisten(RELISTEN_SLUG[station.tape]!, mode);
  if (station.tape && INDEX_ACTS.includes(station.tape)) return probeIndex(station.tape, mode);
  if (station.tape && SCRIPTURE_ACTS.includes(station.tape))
    return probeScripture(station.tape, mode);
  if (station.feed) return probeFeed(station, mode);
  if (station.stream)
    return mode === "deep" ? deepAudio(station.stream) : quickAudio(station.stream);
  return bad("no source");
}

export async function probeStation(station: Station): Promise<boolean> {
  return (await checkStation(station, "quick")).ok;
}
