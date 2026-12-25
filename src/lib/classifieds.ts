import type { CityId } from "./cities";

export type ClassifiedCategory = "sale" | "services" | "help" | "events" | "shout";
export type ClassifiedKind = "line" | "featured" | "display" | "spotlight";

export type ClassifiedAd = {
  city: CityId;
  category: ClassifiedCategory;
  label: string;
  text: string;
  kind: ClassifiedKind;
};

export type LineSlot = {
  category: ClassifiedCategory;
  label: string;
  /** Which of the two placeholder lines to show before the page is flipped. */
  offset: number;
};

/** Six small spots. The sixth repeats For Sale so both sample lines can show. */
export const LINE_SLOTS: LineSlot[] = [
  { category: "sale", label: "For Sale", offset: 0 },
  { category: "services", label: "Services", offset: 0 },
  { category: "help", label: "Help Wanted", offset: 0 },
  { category: "events", label: "Events", offset: 0 },
  { category: "shout", label: "Shout-outs", offset: 0 },
  { category: "sale", label: "For Sale", offset: 1 },
];

const LABELS: Record<ClassifiedCategory, string> = {
  sale: "For Sale",
  services: "Services",
  help: "Help Wanted",
  events: "Events",
  shout: "Shout-outs",
};

const LINES: Record<ClassifiedCategory, Record<CityId, [string, string]>> = {
  sale: {
    "rock-river": ["Porch rocker", "Push mower"],
    "quad-cities": ["Workbench", "Bicycle"],
    "des-moines": ["Dining table", "Snow blower"],
    madison: ["Bookshelf", "Lamp"],
    "twin-cities": ["Writing desk", "Parka"],
    chicago: ["Coat rack", "Record crate"],
  },
  services: {
    "rock-river": ["Piano tuning", "Gutter cleaning"],
    "quad-cities": ["Odd jobs", "Window washing"],
    "des-moines": ["Lawn care", "Moving help"],
    madison: ["Bike repair", "Snow shoveling"],
    "twin-cities": ["House painting", "Dog walking"],
    chicago: ["Locksmith", "Furniture moving"],
  },
  help: {
    "rock-river": ["Counter help", "Weekend cashier"],
    "quad-cities": ["Dishwasher", "Stock clerk"],
    "des-moines": ["Delivery driver", "Office aide"],
    madison: ["Barista", "Tutor"],
    "twin-cities": ["Retail associate", "Line cook"],
    chicago: ["Host", "Warehouse hand"],
  },
  events: {
    "rock-river": ["Rummage sale", "Band at the park"],
    "quad-cities": ["Farmers market", "Church supper"],
    "des-moines": ["Art fair", "Friday fish fry"],
    madison: ["Block party", "Campus concert"],
    "twin-cities": ["Street fest", "Lake picnic"],
    chicago: ["Neighborhood tour", "Jazz night"],
  },
  shout: {
    "rock-river": ["Happy birthday, Ana", "Good luck, seniors"],
    "quad-cities": ["Welcome home, Joe", "Congrats, graduates"],
    "des-moines": ["Thank you, coaches", "Happy anniversary"],
    madison: ["Go team", "Miss you, roommates"],
    "twin-cities": ["Happy retirement", "Proud of you"],
    chicago: ["Shout-out to night shift", "Welcome, neighbors"],
  },
};

function buildAds(): ClassifiedAd[] {
  const ads: ClassifiedAd[] = [];
  // Quad Cities is the demo edition. Other cities keep empty slots until a listing is sold.
  const demo: CityId = "quad-cities";
  (Object.keys(LINES) as ClassifiedCategory[]).forEach((category) => {
    const [first, second] = LINES[category][demo];
    ads.push({ city: demo, category, label: LABELS[category], text: first, kind: "line" });
    ads.push({ city: demo, category, label: LABELS[category], text: second, kind: "line" });
  });
  const spots: Array<[ClassifiedKind, string, string]> = [
    ["featured", "Featured", "Featured · Quad Cities"],
    ["featured", "Featured", "Top of the Quad Cities"],
    ["display", "Display", "Display · Quad Cities"],
    ["display", "Display", "Big box · Quad Cities"],
    ["spotlight", "Spotlight", "Spotlight · Quad Cities"],
    ["spotlight", "Spotlight", "Front page · Quad Cities"],
  ];
  spots.forEach(([kind, label, text]) => {
    ads.push({ city: demo, category: "events", label, text, kind });
  });
  return ads;
}

/** Sample classifieds for the Quad Cities demo. Other cities have none. */
export const CLASSIFIEDS: readonly ClassifiedAd[] = buildAds();

export function adsFor(city: CityId): ClassifiedAd[] {
  return CLASSIFIEDS.filter((ad) => ad.city === city);
}

/** Two line ads for the home-city banner. Other cities are left out. */
export function homeLines(city: CityId): ClassifiedAd[] {
  return adsFor(city)
    .filter((ad) => ad.kind === "line")
    .slice(0, 2);
}

export function lineAt(city: CityId, category: ClassifiedCategory, index: number): string {
  const lines = adsFor(city).filter((ad) => ad.kind === "line" && ad.category === category);
  return lines[index % lines.length]?.text ?? lines[0]?.text ?? "";
}

export function premiumLine(
  city: CityId,
  kind: "featured" | "display" | "spotlight",
  index: number,
): string {
  const lines = adsFor(city).filter((ad) => ad.kind === kind);
  return lines[index % lines.length]?.text ?? lines[0]?.text ?? "";
}
