export type AdLink = {
  label: string;
  href: string;
};

/** One sponsor card. Empty outline slots omit this entirely. */
export type AdInfo = {
  name: string;
  mark: string;
  /** Text tile in the spot. Outline slots omit this. */
  tile?: boolean;
  /** Creative shown in the spot and the card. */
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

/** Sample creative used only on the Quad Cities demo. */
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

export const MAID_RITE_LOGO = {
  webp: "/ads/maid-rite.webp",
  png: "/ads/maid-rite.png",
} as const;

export const POWELLS_LOGO = {
  webp: "/ads/powells.webp",
  png: "/ads/powells.png",
} as const;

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
    description: "Sample Quad Cities towing spot. Not a sold sponsorship.",
  };
}

/** Card for a Quad Cities classifieds sample line. */
export function classifiedAdInfo(label: string, line: string): AdInfo {
  return {
    name: line,
    mark: label.slice(0, 2).toUpperCase(),
    description: `Sample ${label.toLowerCase()} listing for the Quad Cities demo.`,
  };
}
