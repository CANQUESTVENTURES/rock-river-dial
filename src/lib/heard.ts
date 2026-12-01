import type { TapeAct } from "@/lib/tapes";

export type HeardShow = {
  act: TapeAct;
  date: string;
  title: string;
  artist: string;
};

const KEY = "rock-river-heard";

export function readHeard(): HeardShow[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HeardShow[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        (item.act === "phish" || item.act === "dead" || item.act === "phc") &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
        typeof item.title === "string",
    );
  } catch {
    return [];
  }
}

export function noteHeard(item: HeardShow): HeardShow[] {
  const next = [item, ...readHeard().filter((heard) => !(heard.act === item.act && heard.date === item.date))].slice(
    0,
    36,
  );
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked */
  }
  return next;
}
