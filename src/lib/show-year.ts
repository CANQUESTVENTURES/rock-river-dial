/** The first year any show on the dial was broadcast. */
const FIRST_YEAR = 1930;

/** True for a year a listener may browse, up to the current one. 0 stands for "date unknown". */
export function isShowYear(year: number, now = new Date()): boolean {
  return year === 0 || (year >= FIRST_YEAR && year <= now.getUTCFullYear());
}
