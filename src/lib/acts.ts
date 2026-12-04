import { INCLUDE_UNCLEARED } from "./flags.ts";

/**
 * Every archived act in the Jam and Archive tabs.
 *
 * kind:
 * - relisten: live shows from the Live Music Archive, through the Relisten API
 * - show:     whole shows or sets on archive.org, listed in archive-index.json; the tracks are read when played
 * - index:    single-file episodes on archive.org, listed in archive-index.json
 * - scripture: LibriVox recordings played section by section, in order
 * - phc:      A Prairie Home Companion, from the public-radio archive
 */
export type ActKind = "relisten" | "show" | "index" | "scripture" | "phc";

type ActDef = { id: string; name: string; kind: ActKind; slug?: string };

const relisten = (id: string, name: string, slug: string) =>
  ({ id, name, kind: "relisten", slug }) as const;
const show = (id: string, name: string) => ({ id, name, kind: "show" }) as const;
const index = (id: string, name: string) => ({ id, name, kind: "index" }) as const;
const scripture = (id: string, name: string) => ({ id, name, kind: "scripture" }) as const;

export const ACT_DEFS = [
  // Jam Bands
  relisten("phish", "Phish", "phish"),
  relisten("dead", "Grateful Dead", "grateful-dead"),
  relisten("kglw", "King Gizzard", "kgatlw"),
  relisten("ween", "Ween", "ween"),
  relisten("papadosio", "Papadosio", "papadosio"),
  // Indie Bands
  relisten("animal", "Animal Collective", "animal-collective"),
  relisten("mmj", "My Morning Jacket", "mmj"),
  relisten("mogwai", "Mogwai", "mogwai"),
  relisten("bts", "Built to Spill", "built-to-spill"),
  show("low", "Low"),
  relisten("andrewbird", "Andrew Bird", "andrew-bird"),
  relisten("decemberists", "The Decemberists", "the-decemberists"),
  relisten("spoon", "Spoon", "spoon"),
  // More Jam
  relisten("biscuits", "Disco Biscuits", "disco-biscuits"),
  relisten("sts9", "STS9", "sts9"),
  relisten("lotus", "Lotus", "lotus"),
  show("particle", "Particle"),
  show("eoto", "EOTO"),
  show("biggigantic", "Big Gigantic"),
  relisten("sci", "String Cheese Incident", "sci"),
  relisten("moe", "moe.", "moe"),
  relisten("umphreys", "Umphrey's McGee", "umphreys"),
  relisten("wsp", "Widespread Panic", "wsp"),
  relisten("yonder", "Yonder Mountain", "yonder"),
  relisten("salmon", "Leftover Salmon", "leftover-salmon"),
  relisten("railroad", "Railroad Earth", "railroad-earth"),
  relisten("keller", "Keller Williams", "keller-williams"),
  relisten("dso", "Dark Star Orchestra", "dark-star-orchestra"),
  relisten("tlg", "Tea Leaf Green", "tea-leaf-green"),
  relisten("ratdog", "Ratdog", "ratdog"),
  // Electronic (fan uploads, test build only)
  show("prydz", "Eric Prydz"),
  show("tipper", "Tipper"),
  show("ott", "Ott"),
  show("desertdwellers", "Desert Dwellers"),
  // Archive
  { id: "phc", name: "Prairie Home", kind: "phc" },
  index("artbell", "Art Bell"),
  index("shadow", "The Shadow"),
  index("xminus", "X Minus One"),
  index("dragnet", "Dragnet"),
  index("lightsout", "Lights Out"),
  index("bobray", "Bob and Ray"),
  index("shepherd", "Jean Shepherd"),
  index("apollo", "Apollo"),
  scripture("kjv", "King James Bible"),
  scripture("quran", "Quran"),
  scripture("gita", "Bhagavad Gita"),
  scripture("tao", "Tao Te Ching"),
  scripture("dhammapada", "Dhammapada"),
  scripture("mormon", "Book of Mormon"),
] as const satisfies readonly ActDef[];

export type TapeAct = (typeof ACT_DEFS)[number]["id"];

const DEFS: readonly ActDef[] = ACT_DEFS;

/** Fan uploads and other material whose rights are not cleared. Switched off together by INCLUDE_UNCLEARED. */
export const UNCLEARED_ACTS: readonly TapeAct[] = [
  "artbell",
  "shepherd",
  "bobray",
  "prydz",
  "tipper",
  "ott",
  "desertdwellers",
];

const enabled = (def: ActDef) =>
  INCLUDE_UNCLEARED || !(UNCLEARED_ACTS as readonly string[]).includes(def.id);

/** Acts that are switched on in this build. */
export const ACTS = DEFS.filter(enabled).map((def) => def.id) as TapeAct[];

export const ACT_NAME = Object.fromEntries(ACT_DEFS.map((def) => [def.id, def.name])) as Record<
  TapeAct,
  string
>;

export function isAct(value: string): value is TapeAct {
  return (ACTS as string[]).includes(value);
}

export function kindOf(act: TapeAct): ActKind {
  return DEFS.find((def) => def.id === act)!.kind;
}

/** Live-music acts served from the Live Music Archive through Relisten. */
export const RELISTEN_SLUG: Partial<Record<TapeAct, string>> = Object.fromEntries(
  DEFS.filter((def) => def.kind === "relisten").map((def) => [def.id, def.slug!]),
);

/** Acts whose episodes are listed in src/lib/archive-index.json (archive.org). */
export const INDEX_ACTS = ACTS.filter((act) => ["index", "show"].includes(kindOf(act)));

export const SCRIPTURE_ACTS = ACTS.filter((act) => kindOf(act) === "scripture");
