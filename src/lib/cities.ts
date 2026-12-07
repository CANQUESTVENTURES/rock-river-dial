export type CityId =
  "rock-river" | "quad-cities" | "des-moines" | "madison" | "twin-cities" | "chicago";

export type City = {
  id: CityId;
  name: string;
  /** Shown under the name on the picker. */
  places: string;
  /** Compact header label. */
  short: string;
  /** Genre-results heading for this city's stations. */
  localLabel: string;
  /** A frequency that locks a real station in this city. */
  anchor: { fm: number; am: number };
};

export const CITIES: City[] = [
  {
    id: "rock-river",
    name: "Rock River",
    places: "Rockford, Beloit, Janesville",
    short: "Rockford",
    localLabel: "Rockford, Beloit, Janesville",
    anchor: { fm: 97.5, am: 1440 },
  },
  {
    id: "quad-cities",
    name: "Quad Cities",
    places: "Davenport, Moline, Rock Island, Bettendorf",
    short: "IL / IA",
    localLabel: "Davenport, Moline, Rock Island, Bettendorf",
    anchor: { fm: 90.3, am: 1420 },
  },
  {
    id: "des-moines",
    name: "Des Moines",
    places: "Des Moines",
    short: "DSM",
    localLabel: "Des Moines",
    anchor: { fm: 93.3, am: 1040 },
  },
  {
    id: "madison",
    name: "Madison",
    places: "Madison",
    short: "Madison",
    localLabel: "Madison",
    anchor: { fm: 89.9, am: 1310 },
  },
  {
    id: "twin-cities",
    name: "Minneapolis–St. Paul",
    places: "Minneapolis, St. Paul",
    short: "MSP",
    localLabel: "Minneapolis, St. Paul",
    anchor: { fm: 91.1, am: 830 },
  },
  {
    id: "chicago",
    name: "Chicago",
    places: "Chicago",
    short: "CHI",
    localLabel: "Chicago",
    anchor: { fm: 91.5, am: 720 },
  },
];

CITIES.sort((a, b) => a.name.localeCompare(b.name, "en"));

const BY_ID = new Map(CITIES.map((city) => [city.id, city]));

export const WEB_ARCHIVE_ID = "web-archive" as const;

export type PickerId = CityId | typeof WEB_ARCHIVE_ID;

export type PickerEntry = { id: PickerId; name: string };

/** Cities A–Z, then Web Archive. The dial stops follow this order. */
export const PICKER: PickerEntry[] = [
  ...CITIES.map((city) => ({ id: city.id, name: city.name })),
  { id: WEB_ARCHIVE_ID, name: "Web Archive" },
];

export function isCity(value: string | null | undefined): value is CityId {
  return Boolean(value && BY_ID.has(value as CityId));
}

export function cityById(id: CityId): City {
  return BY_ID.get(id)!;
}

export const CITY_KEY = "midwest-dial-city";
export const HOME_KEY = "midwest-dial-home";
