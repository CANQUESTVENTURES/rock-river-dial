import type { CityId } from "./cities.ts";
import { cityById } from "./cities.ts";
import type { Station } from "./stations.ts";

export type GenreId =
  | "rock"
  | "classic rock"
  | "alternative"
  | "indie"
  | "metal"
  | "jam"
  | "pop"
  | "adult contemporary"
  | "country"
  | "hip-hop"
  | "r&b"
  | "jazz"
  | "blues"
  | "folk"
  | "bluegrass"
  | "classical"
  | "electronic"
  | "ambient"
  | "dance"
  | "oldies"
  | "80s"
  | "lounge"
  | "eclectic"
  | "college"
  | "world"
  | "news"
  | "public radio"
  | "weather"
  | "talk"
  | "sports"
  | "comedy"
  | "storytelling"
  | "paranormal"
  | "philosophy"
  | "true crime"
  | "history"
  | "old-time radio"
  | "drama"
  | "mystery"
  | "horror"
  | "sci-fi"
  | "space"
  | "scripture"
  | "spoken word"
  | "religious"
  | "gospel"
  | "christian";

type Genre = {
  id: GenreId;
  label: string;
  /** More specific genres that also count as this one (rock includes classic rock). */
  children?: GenreId[];
  /** Other words a listener might type. */
  aliases?: string[];
};

export const GENRES: Genre[] = [
  { id: "rock", label: "Rock", children: ["classic rock", "alternative", "indie", "metal"] },
  { id: "classic rock", label: "Classic Rock", aliases: ["classic"] },
  { id: "country", label: "Country" },
  { id: "jazz", label: "Jazz" },
  {
    id: "talk",
    label: "Talk",
    children: ["paranormal", "storytelling", "philosophy", "true crime", "history"],
  },
  { id: "sports", label: "Sports", aliases: ["football", "baseball", "cubs", "bears", "packers"] },
  { id: "news", label: "News" },
  { id: "hip-hop", label: "Hip-Hop", aliases: ["hip hop", "hiphop", "rap"] },
  { id: "classical", label: "Classical", aliases: ["orchestra", "symphony"] },
  { id: "oldies", label: "Oldies", children: ["80s"], aliases: ["retro"] },
  { id: "jam", label: "Jam", aliases: ["jam bands", "jam band", "live"] },
  { id: "old-time radio", label: "Old-Time Radio", aliases: ["otr", "radio drama", "old time"] },
  { id: "comedy", label: "Comedy", aliases: ["funny"] },
  { id: "alternative", label: "Alternative", aliases: ["alt"] },
  { id: "indie", label: "Indie" },
  { id: "metal", label: "Metal" },
  { id: "pop", label: "Pop", children: ["adult contemporary"], aliases: ["top 40", "hits"] },
  { id: "adult contemporary", label: "Adult Contemporary", aliases: ["ac"] },
  { id: "r&b", label: "R&B", aliases: ["soul", "rnb"] },
  { id: "blues", label: "Blues" },
  { id: "folk", label: "Folk", children: ["bluegrass"] },
  { id: "bluegrass", label: "Bluegrass", aliases: ["newgrass", "string band"] },
  { id: "electronic", label: "Electronic", children: ["ambient", "dance"], aliases: ["edm"] },
  { id: "ambient", label: "Ambient", aliases: ["chill", "chillout"] },
  { id: "dance", label: "Dance" },
  { id: "80s", label: "80s", aliases: ["eighties"] },
  { id: "lounge", label: "Lounge" },
  { id: "eclectic", label: "Eclectic", aliases: ["freeform", "variety"] },
  { id: "college", label: "College", aliases: ["student"] },
  { id: "world", label: "World", aliases: ["international"] },
  { id: "public radio", label: "Public Radio", aliases: ["npr", "pbs"] },
  { id: "weather", label: "Weather", aliases: ["noaa", "storm"] },
  { id: "storytelling", label: "Storytelling", aliases: ["stories"] },
  { id: "paranormal", label: "Paranormal", aliases: ["ufo", "coast to coast", "art bell"] },
  { id: "philosophy", label: "Philosophy" },
  { id: "true crime", label: "True Crime", aliases: ["crime", "mystery"] },
  { id: "history", label: "History" },
  { id: "drama", label: "Drama", aliases: ["audio drama"] },
  { id: "mystery", label: "Mystery" },
  { id: "horror", label: "Horror", aliases: ["scary", "spooky"] },
  { id: "sci-fi", label: "Sci-Fi", aliases: ["science fiction", "scifi"] },
  { id: "space", label: "Space", aliases: ["nasa", "apollo"] },
  {
    id: "spoken word",
    label: "Spoken Word",
    children: ["scripture"],
    aliases: ["audiobook", "readings", "librivox"],
  },
  {
    id: "scripture",
    label: "Scripture",
    aliases: ["bible", "quran", "koran", "gita", "tao", "dhammapada", "mormon", "holy book"],
  },
  {
    id: "religious",
    label: "Religious",
    children: ["gospel", "christian", "scripture"],
    aliases: ["faith", "worship", "church", "religion"],
  },
  { id: "gospel", label: "Gospel", aliases: ["southern gospel"] },
  {
    id: "christian",
    label: "Christian",
    aliases: ["ccm", "contemporary christian", "worship music"],
  },
];

/** The chips shown when the search box is focused and empty. */
export const POPULAR: GenreId[] = [
  "rock",
  "classic rock",
  "country",
  "jazz",
  "talk",
  "sports",
  "news",
  "hip-hop",
  "classical",
  "oldies",
  "jam",
  "old-time radio",
  "comedy",
];

const BY_ID = new Map(GENRES.map((genre) => [genre.id, genre]));

export function genreLabel(id: GenreId): string {
  return BY_ID.get(id)?.label ?? id;
}

function withChildren(id: GenreId): Set<GenreId> {
  const out = new Set<GenreId>([id]);
  for (const child of BY_ID.get(id)?.children ?? []) out.add(child);
  return out;
}

export function hasGenre(station: Station, id: GenreId): boolean {
  const wanted = withChildren(id);
  return station.genres.some((tag) => wanted.has(tag));
}

const norm = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9& ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Genres worth suggesting for what has been typed, most relevant first. Genres nothing answers for are left out. */
export function suggestGenres(text: string, stations: readonly Station[], limit = 8): GenreId[] {
  const available = (id: GenreId) => stations.some((station) => hasGenre(station, id));
  const q = norm(text);
  if (q === "") return POPULAR.filter(available);
  const scored: { id: GenreId; rank: number }[] = [];
  for (const genre of GENRES) {
    const names = [genre.label, genre.id, ...(genre.aliases ?? [])].map(norm);
    let rank = -1;
    if (names.some((name) => name === q)) rank = 0;
    else if (names.some((name) => name.startsWith(q))) rank = 1;
    else if (names.some((name) => name.split(" ").some((word) => word.startsWith(q)))) rank = 2;
    else if (q.length >= 3 && names.some((name) => name.includes(q))) rank = 3;
    if (rank >= 0 && available(genre.id)) scored.push({ id: genre.id, rank });
  }
  return scored
    .sort((a, b) => a.rank - b.rank || POPULAR.indexOf(a.id) - POPULAR.indexOf(b.id))
    .slice(0, limit)
    .map((entry) => entry.id);
}

export type GenreGroup = { key: "local" | "more" | "acts"; label: string; stations: Station[] };

/** The chosen city's stations first, then shared stations, then shows and texts. */
export function genreResults(
  id: GenreId,
  stations: readonly Station[],
  city: CityId,
  library: "city" | "web" = "city",
): GenreGroup[] {
  const match = stations.filter((station) => hasGenre(station, id));
  const byName = (a: Station, b: Station) => a.name.localeCompare(b.name);
  const acts = match.filter((s) => s.tape).sort(byName);
  if (library === "web") {
    const rest = match.filter((s) => !s.tape).sort(byName);
    return [
      { key: "more" as const, label: "Web Archive", stations: rest },
      { key: "acts" as const, label: "Shows and texts", stations: acts },
    ].filter((group) => group.stations.length > 0);
  }
  const local = match
    .filter((s) => s.market === city && !s.tape)
    .sort((a, b) => a.freq - b.freq || byName(a, b));
  const rest = match
    .filter((s) => !s.market && !s.tape)
    .sort((a, b) => Number(Boolean(a.web)) - Number(Boolean(b.web)) || byName(a, b));
  return [
    { key: "local" as const, label: `Local · ${cityById(city).localLabel}`, stations: local },
    { key: "more" as const, label: "More stations", stations: rest },
    { key: "acts" as const, label: "Shows and texts", stations: acts },
  ].filter((group) => group.stations.length > 0);
}
