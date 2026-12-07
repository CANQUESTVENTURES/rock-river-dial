import { cityById, type CityId } from "./cities";

export type AdLink = {
  label: string;
  href: string;
};

/** Placeholder card for one ad spot. Swap these for real sponsors later. */
export type AdInfo = {
  name: string;
  mark: string;
  /** Text tile in the spot. Outline placeholders omit this. */
  tile?: boolean;
  /** Creative shown in the spot and the card. Omitted on outline placeholders. */
  logo?: { webp: string; png: string };
  /** Tile color behind a logo. Cream or white for a light mark, black for a black-backed mark. */
  tileTone?: "cream" | "white" | "black";
  description: string;
  phone?: string;
  address?: string;
  /** Several shops for one brand. Each phone is its own line. */
  places?: { address: string; phone: string }[];
  hours?: string;
  website?: AdLink;
  social?: AdLink[];
  /** Extra line, such as a family credit. Not a phone or a link. */
  note?: string;
  promo?: string;
};

/** Real creative. Used only by the Quad Cities featured spot. */
export const CANTRELLS_LOGO = {
  webp: "/ads/cantrells-towing-logo.webp",
  png: "/ads/cantrells-towing-logo.png",
} as const;

export const WHITEYS_LOGO = {
  webp: "/ads/whiteys.webp",
  png: "/ads/whiteys.png",
} as const;

export const HABANEROS_LOGO = {
  webp: "/ads/habaneros.webp",
  png: "/ads/habaneros.png",
} as const;

export const MC_CUSTOMS_LOGO = {
  webp: "/ads/mc-customs.webp",
  png: "/ads/mc-customs.png",
} as const;

export const FRANKS_LOGO = {
  webp: "/ads/franks.webp",
  png: "/ads/franks.png",
} as const;

/** Header logo from qcmaidrite.com, unchanged. */
export const MAID_RITE_LOGO = {
  webp: "/ads/maid-rite.webp",
  png: "/ads/maid-rite.png",
} as const;

/** Header logo from powellbarbershop.com, unchanged. */
export const POWELLS_LOGO = {
  webp: "/ads/powells.webp",
  png: "/ads/powells.png",
} as const;

/** Header logo from hungryhobo.com, unchanged. */
export const HUNGRY_HOBO_LOGO = {
  webp: "/ads/hungry-hobo.webp",
  png: "/ads/hungry-hobo.png",
} as const;

function textAd(
  name: string,
  tag: string,
  extra?: Pick<AdInfo, "address" | "phone" | "hours" | "website" | "note" | "social">,
): AdInfo {
  return { name, mark: "", tile: true, description: tag, ...extra };
}

/** Quad Cities player header. */
export function openHeaderSpot(): AdInfo {
  return {
    name: "Ad space",
    mark: "AD",
    description: "Open spot on the Quad Cities player.",
  };
}

export function mcCustomsAd(): AdInfo {
  return {
    ...textAd("MC Customs", "Motorcycle shop • Carbon Cliff", {
      address: "413 1st Ave, Carbon Cliff, IL 61239",
      phone: "(309) 738-3897",
      website: { label: "mccustomsqc.com", href: "https://www.mccustomsqc.com/" },
    }),
    logo: MC_CUSTOMS_LOGO,
    tileTone: "black",
  };
}

export function powellsAd(): AdInfo {
  return {
    ...textAd("Powell's Barber Shop", "Barber shop • Silvis", {
      address: "1009 1st Ave, Silvis, IL 61282",
      phone: "(309) 236-5296",
      hours: "Mon–Fri 9–7, Sat 9–5, Sun closed",
      website: { label: "powellbarbershop.com", href: "https://powellbarbershop.com/" },
      note: "Classic barbering, haircuts, beard trims and hot shaves from Josh Powell. Est. 2014.",
    }),
    logo: POWELLS_LOGO,
    tileTone: "white",
    social: [
      {
        label: "Book",
        href: "https://square.site/book/C9FFYNFSKCEHX/powell-s-barber-shop-silvis-il",
      },
      { label: "Facebook", href: "https://www.facebook.com/powellsbarbershop" },
    ],
  };
}

/** Quad Cities sandwich chain. Shops and hours live on the locations page. */
export function hungryHoboAd(): AdInfo {
  return {
    ...textAd("Hungry Hobo", "Sandwiches • Quad Cities", {
      website: { label: "hungryhobo.com/locations", href: "https://www.hungryhobo.com/locations/" },
      note: "Easy to Find, Hard to Resist!",
    }),
    logo: HUNGRY_HOBO_LOGO,
    tileTone: "black",
  };
}

/** The Quad Cities brand, not one store. */
export function maidRiteAd(): AdInfo {
  return {
    ...textAd("Maid-Rite", "Loose-meat sandwiches • 5 QC locations", {
      website: { label: "qcmaidrite.com/locations", href: "https://qcmaidrite.com/locations/" },
    }),
    logo: MAID_RITE_LOGO,
    places: [
      { address: "3708 N Division St, Davenport IA", phone: "563-386-4418" },
      { address: "2402 E 53rd St, Davenport IA", phone: "563-424-1450" },
      { address: "2306 16th St, Moline IL", phone: "309-764-1196" },
      { address: "689 42nd Ave, East Moline IL", phone: "309-755-6957" },
      { address: "205 1st Ave W, Milan IL", phone: "309-787-1201" },
    ],
  };
}

export function habanerosAd(): AdInfo {
  return {
    ...textAd("Habaneros Mexican Grill & Cantina", "Mexican • Geneseo", {
      address: "1225 S Oakwood Ave, Geneseo, IL 61254",
      phone: "(309) 944-4652",
      website: { label: "habanerosgeneseo.com", href: "https://habanerosgeneseo.com" },
    }),
    logo: HABANEROS_LOGO,
    tileTone: "white",
  };
}

export function franksPizzaAd(): AdInfo {
  return {
    ...textAd("Frank's Pizza", "Pizza • Silvis", {
      address: "711 1st Ave, Silvis, IL 61282",
      phone: "(309) 755-0625",
    }),
    logo: FRANKS_LOGO,
    tileTone: "white",
  };
}

export function whiteysAd(): AdInfo {
  return {
    ...textAd("Whitey's Ice Cream", "The Best in the Midwest • Quad Cities since 1933", {
      address: "9 Quad Cities locations",
      hours: "Sun–Thu 10 AM–9 PM, Fri–Sat 10 AM–10 PM",
      website: {
        label: "whiteysicecream.com/locations",
        href: "https://www.whiteysicecream.com/locations/",
      },
    }),
    logo: WHITEYS_LOGO,
  };
}

export function cantrellsAd(): AdInfo {
  return {
    name: "Cantrell's Towing",
    mark: "CT",
    logo: CANTRELLS_LOGO,
    description: "TODO",
    phone: "Phone: TODO",
    address: "Address: TODO",
    hours: "Hours: TODO",
    website: { label: "Website: TODO", href: "" },
    social: [{ label: "Social: TODO", href: "" }],
    promo: "Promo: TODO",
  };
}

const PLACE: Record<CityId, { phone: string; address: string }> = {
  "rock-river": { phone: "(815) 555-0148", address: "120 N Main St, Rockford, IL" },
  "quad-cities": { phone: "(563) 555-0174", address: "214 Brady St, Davenport, IA" },
  "des-moines": { phone: "(515) 555-0192", address: "400 Locust St, Des Moines, IA" },
  madison: { phone: "(608) 555-0133", address: "1 E Main St, Madison, WI" },
  "twin-cities": { phone: "(612) 555-0160", address: "250 Marquette Ave, Minneapolis, MN" },
  chicago: { phone: "(312) 555-0188", address: "233 S Wacker Dr, Chicago, IL" },
};

const SLOT: Record<string, { title: string; mark: string; line: string; promo?: string }> = {
  banner: { title: "Hardware", mark: "HW", line: "Tools, paint, and keys for the block.", promo: "Ask about the weekend special." },
  sponsor: { title: "Coffee", mark: "CF", line: "A cup and a seat by the window." },
  local: { title: "Bakery", mark: "BK", line: "Morning bread and afternoon cake.", promo: "A free coffee with a loaf." },
  house: { title: "Auto", mark: "AU", line: "Oil, tires, and a ride back home." },
  tonight: { title: "Diner", mark: "DN", line: "Supper after the late show.", promo: "Pie with the blue-plate special." },
  featured: { title: "Market", mark: "MK", line: "Groceries and the Saturday stand." },
  header: { title: "Radio Shop", mark: "RS", line: "Sets, repairs, and blank tape." },
  daypart: { title: "Daypart", mark: "DP", line: "This hour's neighborhood sponsor." },
  tab: { title: "Studio", mark: "ST", line: "A local name beside this tab." },
  visual: { title: "Stage", mark: "SG", line: "Keeping the lights on for the show." },
  link: { title: "Signal", mark: "SG", line: "On the air while the dial connects." },
};

/** Placeholder business for a sponsor spot in one city. */
export function adInfo(city: CityId, slot: string): AdInfo {
  const here = cityById(city);
  const place = PLACE[city];
  const kind = SLOT[slot] ?? SLOT.banner!;
  return {
    name: `${here.short} ${kind.title}`,
    mark: kind.mark,
    description: `${kind.line} A placeholder for ${here.name}.`,
    phone: place.phone,
    address: place.address,
    hours: "Mon–Fri 8–6, Sat 9–1",
    website: { label: "Website", href: "https://example.com" },
    social: [{ label: "Social", href: "https://example.com" }],
    promo: kind.promo,
  };
}

/** Placeholder card for one classified listing. */
export function classifiedAdInfo(city: CityId, label: string, line: string): AdInfo {
  const here = cityById(city);
  const place = PLACE[city];
  return {
    name: line,
    mark: label.slice(0, 2).toUpperCase(),
    description: `Placeholder ${label.toLowerCase()} listing in ${here.name}.`,
    phone: place.phone,
    address: place.address,
    hours: "By appointment",
    website: { label: "Website", href: "https://example.com" },
    social: [{ label: "Social", href: "https://example.com" }],
    promo: "Pricing TBD",
  };
}
