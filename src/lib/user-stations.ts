import type { CityId } from "./cities.ts";
import type { GenreId } from "./genres.ts";
import type { Station } from "./stations.ts";

const KEY = "midwest-dial-mine";

export type UserStation = {
  id: string;
  name: string;
  /** The page or stream the listener typed. */
  source: string;
  /** The audio URL that actually plays, after a check. */
  stream: string;
  genre: GenreId | null;
  /** An https image, or a short emoji. */
  icon: string;
  city: CityId;
  created: number;
};

export function readUserStations(): UserStation[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as UserStation[];
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item) => item && typeof item.id === "string" && typeof item.stream === "string",
    );
  } catch {
    return [];
  }
}

export function writeUserStations(list: UserStation[]) {
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, 40)));
}

export function newUserId(): string {
  return `user-${Math.random().toString(36).slice(2, 10)}`;
}

export function toStation(item: UserStation): Station {
  return {
    id: item.id,
    band: "fm",
    freq: 0,
    call: "MINE",
    name: item.name,
    city: "Your station",
    format: "User added",
    detail: "A station you added on this device. You are responsible for the rights.",
    categories: ["music"],
    genres: item.genre ? [item.genre] : ["eclectic"],
    market: item.city,
    stream: item.stream,
    web: true,
    tag: "YOURS",
    userAdded: true,
    icon: /^https:\/\//.test(item.icon) ? item.icon : undefined,
  };
}

export function isUserId(id: string): boolean {
  return id.startsWith("user-");
}

export function encodeUserStream(url: string): string {
  const bytes = new TextEncoder().encode(url);
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function decodeUserStream(token: string): string | null {
  try {
    const pad = token.replaceAll("-", "+").replaceAll("_", "/");
    const bin = atob(pad);
    const bytes = Uint8Array.from(bin, (char) => char.charCodeAt(0));
    const url = new TextDecoder().decode(bytes);
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.username || parsed.password) return null;
    if (url.length > 500) return null;
    return url;
  } catch {
    return null;
  }
}
