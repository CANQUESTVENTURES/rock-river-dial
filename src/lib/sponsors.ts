import type { CityId } from "./cities.ts";

/**
 * House placements only. No ad network, no outside creatives.
 * Set `enabled` to false and every sponsor slot disappears.
 * Each slot renders as an outlined box at its pixel size so the layout can be checked.
 * Slots stay in the page flow: they never cover the player and never interrupt audio.
 */
export const SPONSORS = {
  enabled: true,
  title: {
    enabled: true,
    line: "Brought to you by",
    name: "House",
  },
  tonight: {
    enabled: true,
    body: "A house card for shows, games, and local listings. Nothing is sold here yet.",
  },
  tabs: {
    news: "House · news",
    music: "House · music",
    sports: "House · sports",
    world: "House · world",
    pods: "House · pods",
    jam: "House · jam",
    archive: "House · archive",
    scripture: "House · scripture",
  } as Record<string, string>,
  /** Real station ids, one per daypart, so the card tunes a station that exists. */
  featured: {
    "rock-river": { morning: "wrok", midday: "wzok", afternoon: "wxrx", night: "wnta" },
    "quad-cities": { morning: "woc", midday: "wvik", afternoon: "wllr", night: "wfxn" },
    "des-moines": { morning: "who", midday: "woi", afternoon: "kioa", night: "kxno" },
    madison: { morning: "wiba-am", midday: "wern", afternoon: "wjjo", night: "wtso" },
    "twin-cities": { morning: "wcco", midday: "mpr-news", afternoon: "kqrs", night: "kfan" },
    chicago: { morning: "wgn", midday: "wbez", afternoon: "wxrt", night: "wscr-fm" },
  } satisfies Record<CityId, Record<DaypartId, string>>,
};

export type DaypartId = "morning" | "midday" | "afternoon" | "night";

const DAYPARTS: { id: DaypartId; label: string; from: number; to: number }[] = [
  { id: "morning", label: "6–10a", from: 6, to: 10 },
  { id: "midday", label: "10a–3p", from: 10, to: 15 },
  { id: "afternoon", label: "3–7p", from: 15, to: 19 },
  { id: "night", label: "7p–12a", from: 19, to: 24 },
];

export function daypartAt(date = new Date()): (typeof DAYPARTS)[number] {
  const hour = date.getHours();
  return DAYPARTS.find((part) => hour >= part.from && hour < part.to) ?? DAYPARTS[3]!;
}

export function featuredStationId(city: CityId, date = new Date()): string | null {
  if (!SPONSORS.enabled) return null;
  const part = daypartAt(date);
  return SPONSORS.featured[city][part.id] ?? null;
}
