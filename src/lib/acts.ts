/** Every archived act in the Archive tab. Relisten acts are live shows; the rest come from the bundled archive.org index. */
export type TapeAct =
  | "phish"
  | "dead"
  | "kglw"
  | "phc"
  | "artbell"
  | "shadow"
  | "xminus"
  | "dragnet"
  | "lightsout"
  | "bobray"
  | "shepherd"
  | "apollo";

export const ACT_NAME: Record<TapeAct, string> = {
  phish: "Phish",
  dead: "Grateful Dead",
  kglw: "King Gizzard",
  phc: "Prairie Home",
  artbell: "Art Bell",
  shadow: "The Shadow",
  xminus: "X Minus One",
  dragnet: "Dragnet",
  lightsout: "Lights Out",
  bobray: "Bob and Ray",
  shepherd: "Jean Shepherd",
  apollo: "Apollo",
};

export const ACTS = Object.keys(ACT_NAME) as TapeAct[];

export function isAct(value: string): value is TapeAct {
  return (ACTS as string[]).includes(value);
}

/** Live-music acts served from the Live Music Archive through Relisten. */
export const RELISTEN_SLUG: Partial<Record<TapeAct, string>> = {
  phish: "phish",
  dead: "grateful-dead",
  kglw: "kgatlw",
};

/** Acts whose episodes are listed in src/lib/archive-index.json (archive.org). */
export const INDEX_ACTS: TapeAct[] = [
  "artbell",
  "shadow",
  "xminus",
  "dragnet",
  "lightsout",
  "bobray",
  "shepherd",
  "apollo",
];
