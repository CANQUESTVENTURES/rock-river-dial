import { isAct, type TapeAct } from "@/lib/acts";

export type HeardShow = {
  act: TapeAct;
  /** YYYY-MM-DD, YYYY-MM, YYYY, or empty when the source has no date. */
  date: string;
  title: string;
  artist: string;
  /** Stable episode id for archive.org acts. */
  ref?: string;
};

const KEY = "rock-river-heard";

/** What identifies a heard show: its episode ref, or its date for the live-show acts. */
export function heardKey(item: { date: string; ref?: string }): string {
  return item.ref ?? item.date;
}

export function readHeard(): HeardShow[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HeardShow[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        isAct(item.act) &&
        /^(\d{4}(-\d{2}(-\d{2})?)?)?$/.test(item.date) &&
        typeof item.title === "string" &&
        (item.ref === undefined || /^[a-z0-9]{1,10}$/.test(item.ref)),
    );
  } catch {
    return [];
  }
}

export function noteHeard(item: HeardShow): HeardShow[] {
  const next = [
    item,
    ...readHeard().filter(
      (heard) => !(heard.act === item.act && heardKey(heard) === heardKey(item)),
    ),
  ].slice(0, 36);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked */
  }
  return next;
}
