import type { CityId } from "./cities";
import {
  cantrellsAd,
  franksPizzaAd,
  habanerosAd,
  hungryHoboAd,
  maidRiteAd,
  mcCustomsAd,
  powellsAd,
  whiteysAd,
  type AdInfo,
} from "./ad-info";

/**
 * Sold (or demo) creatives, keyed by city and slot.
 * Leave a slot out, or set it to null, and the outline stays empty.
 *
 * Quad Cities is the only city with sample ads. Every other city is empty
 * until a real sponsor is dropped in here. Layout does not change.
 */
export type AdSlotId =
  | "homeLeft"
  | "homeRight"
  | "homeFeatured"
  | "homeBanner"
  | "homeSponsor"
  | "homeLocal"
  | "header1"
  | "header2"
  | "header3"
  | "header4"
  | "header"
  | "daypart"
  | "tab"
  | "visual"
  | "link";

export const CITY_ADS: Record<CityId, Partial<Record<AdSlotId, AdInfo | null>>> = {
  "quad-cities": {
    homeLeft: whiteysAd(),
    homeRight: hungryHoboAd(),
    homeFeatured: cantrellsAd(),
    homeBanner: franksPizzaAd(),
    homeSponsor: powellsAd(),
    homeLocal: habanerosAd(),
    header1: maidRiteAd(),
    header2: mcCustomsAd(),
  },
  "rock-river": {},
  "des-moines": {},
  madison: {},
  "twin-cities": {},
  chicago: {},
};

export function cityAd(city: CityId, slot: AdSlotId): AdInfo | undefined {
  const info = CITY_ADS[city]?.[slot];
  return info ?? undefined;
}

/** Quad Cities player uses four header tiles. Other cities keep the outline header. */
export function usesHeaderTiles(city: CityId): boolean {
  return city === "quad-cities";
}
