import snapshot from "./station-health.json";
import { STATIONS } from "./stations";

const CACHE_KEY = "rock-river-links";
const CACHE_MS = 20 * 60 * 1000;
const BATCH = 8;

/** Stations the last `npm run check:stations --write` found silent. They never appear. */
const KNOWN_DEAD = new Set((snapshot.dead as { id: string }[]).map((entry) => entry.id));

const ALL_IDS = STATIONS.map((station) => station.id);

/**
 * Jam, Archive, and other picked acts are not probed on every visit: each probe is a search or a show lookup,
 * and `npm run check:stations` already vets them (a dead act lands in station-health.json). A show that fails
 * at play time simply reports itself unavailable.
 */
const ACT_IDS = new Set(STATIONS.filter((station) => station.tape).map((station) => station.id));
const PROBE_IDS = ALL_IDS.filter((id) => !ACT_IDS.has(id));

/** How many of these answered a real probe (the picked acts are taken on trust, see above). */
export function probedCount(up: ReadonlySet<string>): number {
  return PROBE_IDS.filter((id) => up.has(id)).length;
}

export function seedLive(): ReadonlySet<string> {
  return new Set(ALL_IDS.filter((id) => !KNOWN_DEAD.has(id)));
}

export function cachedLive(): ReadonlySet<string> | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; up?: string[] };
    if (
      typeof parsed.at !== "number" ||
      Date.now() - parsed.at > CACHE_MS ||
      !Array.isArray(parsed.up)
    )
      return null;
    const known = new Set(ALL_IDS);
    const up = parsed.up.filter((id) => known.has(id));
    return up.length > 0 ? new Set(up) : null;
  } catch {
    return null;
  }
}

function saveLive(up: Iterable<string>) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), up: [...up] }));
  } catch {
    /* storage blocked */
  }
}

async function checkBatch(
  ids: string[],
  signal: AbortSignal,
): Promise<{ up: string[]; down: string[] }> {
  try {
    const res = await fetch(`/api/links?ids=${encodeURIComponent(ids.join(","))}`, { signal });
    if (!res.ok) return { up: [], down: ids };
    const body = (await res.json()) as { up?: string[]; down?: string[] };
    return { up: body.up ?? [], down: body.down ?? ids };
  } catch {
    return { up: [], down: ids };
  }
}

/**
 * Probes every station through the same proxy that will play it: two workers,
 * then one retry pass for whatever missed. Resolves with the stations that answered.
 */
export async function checkAll(
  onProgress: (done: number, total: number, call: string) => void,
  signal: AbortSignal,
): Promise<ReadonlySet<string>> {
  const up = new Set<string>(ALL_IDS.filter((id) => ACT_IDS.has(id) && !KNOWN_DEAD.has(id)));
  let pending = PROBE_IDS.slice();
  let done = 0;
  for (let pass = 0; pass < 2 && pending.length > 0; pass++) {
    const batches: string[][] = [];
    for (let i = 0; i < pending.length; i += BATCH) batches.push(pending.slice(i, i + BATCH));
    const retry: string[] = [];
    let cursor = 0;
    await Promise.all(
      Array.from({ length: Math.min(2, batches.length) }, async () => {
        while (!signal.aborted) {
          const batch = batches[cursor++];
          if (!batch) return;
          const result = await checkBatch(batch, signal);
          for (const id of result.up) up.add(id);
          retry.push(...result.down);
          if (pass === 0) {
            done += batch.length;
            onProgress(done, PROBE_IDS.length, STATIONS.find((s) => s.id === batch[0])?.call ?? "");
          }
        }
      }),
    );
    pending = retry.filter((id) => !up.has(id));
  }
  if (probedCount(up) > 0 && !signal.aborted) saveLive(up);
  return up;
}
