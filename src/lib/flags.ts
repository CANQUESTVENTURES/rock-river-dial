/**
 * One switch for everything whose rights are not cleared: fan uploads of Art Bell, Jean Shepherd, Bob and Ray,
 * and the Electronic sets (Eric Prydz, Tipper, Ott, Desert Dwellers). See UNCLEARED_ACTS in acts.ts and the rights
 * table in NOTES.md.
 *
 * The test build ships them. For a public launch build with `VITE_INCLUDE_UNCLEARED=false` (scripts can use
 * `INCLUDE_UNCLEARED=false`); the acts disappear from the lists, search, genres, the station check, and the API.
 */
const raw =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_INCLUDE_UNCLEARED ??
  (typeof process !== "undefined" ? process.env?.INCLUDE_UNCLEARED : undefined);

export const INCLUDE_UNCLEARED = raw !== "false" && raw !== "0";
