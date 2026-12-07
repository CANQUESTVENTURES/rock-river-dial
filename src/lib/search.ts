import { CATEGORIES, formatFreq, PLACES, type Station } from "./stations.ts";
import type { HeardShow } from "./heard.ts";
import { ACT_NAME } from "./acts.ts";

export type SearchHit =
  | { kind: "station"; station: Station; rank: number }
  | { kind: "show"; show: HeardShow; rank: number };

const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label.toLowerCase()]));

const PLACE_LABEL = Object.fromEntries(
  Object.values(PLACES)
    .flat()
    .map((place) => [place.id, place.label.toLowerCase()]),
);

const flat = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/** What a listener can search a station by: name, call letters, city, format, dial position, category. */
function fields(station: Station) {
  const dial = station.web ? "" : `${formatFreq(station.band, station.freq)} ${station.band}`;
  return {
    name: station.name.toLowerCase(),
    call: station.call.toLowerCase(),
    rest: [
      station.city,
      station.format,
      station.tag ?? "",
      dial,
      ...station.genres,
      PLACE_LABEL[station.place ?? ""] ?? "",
      ...station.categories.map((c) => CATEGORY_LABEL[c] ?? ""),
    ]
      .join(" ")
      .toLowerCase(),
    dial,
  };
}

function tokensOf(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

function has(text: string, token: string): boolean {
  if (text.includes(token)) return true;
  const squashed = flat(token);
  return squashed.length > 1 && flat(text).includes(squashed);
}

/** Live results: every token must hit somewhere. Name and call matches float to the top. */
export function searchAll(
  query: string,
  stations: readonly Station[],
  heard: readonly HeardShow[],
  limit = 60,
): SearchHit[] {
  const tokens = tokensOf(query);
  if (tokens.length === 0) return [];
  const hits: SearchHit[] = [];

  for (const station of stations) {
    const f = fields(station);
    const all = `${f.name} ${f.call} ${f.rest}`;
    if (!tokens.every((token) => has(all, token))) continue;
    const first = tokens[0]!;
    let rank = 4;
    if (f.name === query.trim().toLowerCase() || f.call === first) rank = 0;
    else if (f.name.startsWith(first)) rank = 1;
    else if (f.call.startsWith(first)) rank = 2;
    else if (f.dial.startsWith(first)) rank = 3;
    hits.push({ kind: "station", station, rank });
  }

  for (const show of heard) {
    const text = `${ACT_NAME[show.act]} ${show.title} ${show.artist} ${show.date}`.toLowerCase();
    if (tokens.every((token) => has(text, token))) hits.push({ kind: "show", show, rank: 5 });
  }

  return hits
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      const an = a.kind === "station" ? a.station.name : a.show.title;
      const bn = b.kind === "station" ? b.station.name : b.show.title;
      return an.localeCompare(bn);
    })
    .slice(0, limit);
}
