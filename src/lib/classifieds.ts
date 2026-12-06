import { cityById, type CityId } from "./cities";

export type ClassifiedCategory = "sale" | "services" | "help" | "events" | "shout";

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

export function lineAt(city: CityId, category: ClassifiedCategory, index: number): string {
  const pair = LINES[category][city];
  return pair[index % pair.length] ?? pair[0];
}

export function premiumLine(city: CityId, kind: "featured" | "display" | "spotlight", index: number): string {
  const name = cityById(city).name;
  const sets = {
    featured: [`Featured in ${name}`, `Top of ${name}`],
    display: [`Display in ${name}`, `Big box · ${name}`],
    spotlight: [`Spotlight · ${name}`, `Front page · ${name}`],
  } as const;
  const pair = sets[kind];
  return pair[index % pair.length] ?? pair[0];
}
