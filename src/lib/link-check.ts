import type { Station } from "@/lib/stations";

const UA = "Mozilla/5.0 (compatible; RockRiverDial/1.0; +https://grok.com)";

const SCAN_PAGES: Record<string, string> = {
  "25473": "https://www.broadcastify.com/listen/feed/25473",
  "38965": "https://www.broadcastify.com/listen/feed/38965",
  "215": "https://www.broadcastify.com/listen/feed/215",
  "45038": "https://www.broadcastify.com/listen/feed/45038",
  "13671": "https://www.broadcastify.com/listen/feed/13671",
  "18094": "https://www.broadcastify.com/listen/feed/18094",
  "40593": "https://www.broadcastify.com/listen/feed/40593",
};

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
  if (icy) return true;
  return type === "";
}

async function once(url: string, timeout: number, ranged: boolean): Promise<true | false | "again"> {
  const headers: Record<string, string> = {
    "User-Agent": UA,
    Accept: "*/*",
    "Icy-MetaData": "0",
  };
  if (ranged) headers.Range = "bytes=0-1";
  const res = await fetch(url, {
    headers,
    redirect: "follow",
    signal: AbortSignal.timeout(timeout),
  });
  if (res.status === 416) {
    await res.body?.cancel().catch(() => {});
    return "again";
  }
  const type = (res.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  const icy = Boolean(res.headers.get("icy-name") || res.headers.get("icy-metaint"));
  await res.body?.cancel().catch(() => {});
  return audioish(res.status, type, icy);
}

async function probeAudio(url: string, timeout = 6000): Promise<boolean> {
  const ranged = await once(url, timeout, true);
  if (ranged === "again") return (await once(url, timeout, false)) === true;
  return ranged === true;
}

async function probeFeed(url: string): Promise<boolean> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      Accept: "application/rss+xml, application/xml, text/xml, */*",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
  const type = (res.headers.get("content-type") ?? "").toLowerCase();
  await res.body?.cancel().catch(() => {});
  if (!res.ok) return false;
  return (
    type.includes("xml") ||
    type.includes("rss") ||
    type.includes("text") ||
    type.includes("octet-stream") ||
    type === ""
  );
}

async function probeScan(feed: string): Promise<boolean> {
  const page = SCAN_PAGES[feed];
  if (!page) return false;
  const res = await fetch(page, {
    headers: {
      "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15",
      Accept: "text/html",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return false;
  const html = await res.text();
  return /hlsUrl:\s*"/.test(html);
}

function phcUrl(day: Date): string {
  const y = day.getUTCFullYear();
  const m = String(day.getUTCMonth() + 1).padStart(2, "0");
  const d = String(day.getUTCDate()).padStart(2, "0");
  return `https://play.publicradio.org/api-2.0.1/o/phc/${y}/${m}/${d}/phc_${y}${m}${d}_128.mp3`;
}

async function probePhc(): Promise<boolean> {
  const end = Date.UTC(2016, 5, 25);
  for (const weeks of [0, 1, 2, 3]) {
    try {
      if (await probeAudio(phcUrl(new Date(end - weeks * 7 * 86400000)), 7000)) return true;
    } catch {
      /* try an earlier Saturday */
    }
  }
  return false;
}

function firstMp3(show: {
  sources?: { sets?: { tracks?: { mp3_url?: string }[] }[] }[];
}): string | null {
  for (const source of show.sources ?? []) {
    for (const set of source.sets ?? []) {
      for (const track of set.tracks ?? []) {
        const url = track.mp3_url ?? "";
        if (url.startsWith("https://archive.org/download/") || url.startsWith("https://phish.in/")) return url;
      }
    }
  }
  return null;
}

async function probeRelisten(slug: "phish" | "grateful-dead"): Promise<boolean> {
  const res = await fetch(`https://api.relisten.net/api/v2/artists/${slug}/shows/random`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    redirect: "follow",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return false;
  const url = firstMp3((await res.json()) as { sources?: { sets?: { tracks?: { mp3_url?: string }[] }[] }[] });
  if (!url) return false;
  return probeAudio(url, 8000);
}

/** True when this station's stream, feed, show archive, or scanner page answers. */
export async function probeStation(station: Station): Promise<boolean> {
  try {
    if (station.tape === "phc") return await probePhc();
    if (station.tape === "phish") return await probeRelisten("phish");
    if (station.tape === "dead") return await probeRelisten("grateful-dead");
    if (station.feed) return await probeFeed(station.feed);
    if (station.scan) return await probeScan(station.scan);
    if (station.stream) return await probeAudio(station.stream);
    return false;
  } catch {
    return false;
  }
}
