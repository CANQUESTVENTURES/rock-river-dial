import type { HeardShow } from "@/lib/heard";

export type ShowPick = { date?: string; year?: number; month?: number; ref?: string };

/** What it takes to play a heard show again. */
export function pickFor(item: HeardShow): ShowPick {
  return item.ref ? { ref: item.ref } : { date: item.date };
}
