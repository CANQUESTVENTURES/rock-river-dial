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
  description: string;
  phone?: string;
  address?: string;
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

function textAd(
  name: string,
  tag: string,
  extra?: Pick<AdInfo, "address" | "phone" | "hours" | "website" | "note">,
): AdInfo {
  return { name, mark: "", tile: true, description: tag, ...extra };
}

/** Quad Cities smaller spots only. Name and tag until a logo exists. */
export function mcCustomsAd(): AdInfo {
  return textAd("MC Customs", "Motorcycle shop • Quad Cities");
}

export function qcTireKingAd(): AdInfo {
  return textAd("QC Tire King", "Tires • Quad Cities");
}

export function habanerosAd(): AdInfo {
  return textAd("Habaneros Mexican Grill & Cantina", "Mexican • Geneseo", {
    address: "1225 S Oakwood Ave, Geneseo, IL 61254",
    phone: "(309) 944-4652",
    website: { label: "habanerosgeneseo.com", href: "https://habanerosgeneseo.com" },
  });
}

export function franksPizzaAd(): AdInfo {
  return textAd("Frank's Pizza", "Pizza • Silvis", {
    address: "711 1st Ave, Silvis, IL 61282",
    phone: "(309) 755-0625",
  });
}

export function whiteysAd(): AdInfo {
  return textAd("Whitey's Ice Cream", "The Best in the Midwest • Quad Cities since 1933", {
    address: "9 Quad Cities locations",
    hours: "Sun–Thu 10 AM–9 PM, Fri–Sat 10 AM–10 PM",
    website: {
      label: "whiteysicecream.com/locations",
      href: "https://www.whiteysicecream.com/locations/",
    },
  });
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
