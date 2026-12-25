import { SPONSORS } from "@/lib/sponsors";
import type { CategoryId } from "@/lib/stations";
import type { CityId } from "@/lib/cities";
import type { AdInfo } from "@/lib/ad-info";
import { cityAd, type AdSlotId } from "@/lib/city-ads";
import { AdLogo, useAdInfo } from "@/components/ad-info-box";

type SlotProps = {
  width: number;
  height: number;
  /** Fill the row cell and label the measured size. */
  fluid?: boolean;
  /** Opens this card in place. Empty slots omit this and stay blank. */
  info?: AdInfo;
  /** Replaces the outline label. Kept at the slot size with object-fit contain. */
  logo?: { webp: string; png: string };
  /** Full-width text tile. Larger type than the small spots. */
  largeTile?: boolean;
};

/** Outlined ad spot. Empty when no creative is configured. */
export function AdSlot({ width, height, fluid = false, info, logo, largeTile = false }: SlotProps) {
  const open = useAdInfo();
  if (!SPONSORS.enabled) return null;
  const art = logo ?? info?.logo;
  const filled = Boolean(art || info?.tile);
  const className = [
    "ad-slot",
    fluid ? "is-fluid" : "",
    filled ? "" : "is-empty",
    art ? "has-logo" : "",
    !art && info?.tile ? "has-tile" : "",
    art && info?.tileTone === "cream" ? "is-cream" : "",
    art && info?.tileTone === "white" ? "is-white" : "",
    art && info?.tileTone === "black" ? "is-black" : "",
    largeTile ? "is-billboard" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const style = fluid ? { width: "100%", height } : { width, height };
  if (!filled) {
    return <div className={className} style={style} aria-hidden="true" />;
  }
  return (
    <button
      type="button"
      className={className}
      style={style}
      aria-haspopup="dialog"
      aria-label={info?.name ?? "Ad"}
      onClick={(event) => {
        event.stopPropagation();
        if (!info) return;
        open(info, event.currentTarget.getBoundingClientRect());
      }}
    >
      {art ? (
        <AdLogo logo={art} />
      ) : (
        <span className="ad-tile">
          <span className="ad-tile-name">{info!.name}</span>
          <span className="ad-tile-tag">{info!.description}</span>
        </span>
      )}
    </button>
  );
}

const MARK = {
  header: [160, 44],
  watch: [120, 32],
  mini: [160, 32],
  link: [240, 32],
} as const;

function slotForPlace(place: keyof typeof MARK): AdSlotId {
  if (place === "link") return "link";
  if (place === "watch" || place === "mini") return "visual";
  return "header";
}

export function TitleMark({ place = "header", city }: { place?: keyof typeof MARK; city: CityId }) {
  const [width, height] = MARK[place];
  const info = cityAd(city, slotForPlace(place));
  return (
    <AdSlot
      width={width}
      height={height}
      fluid={place === "header" || place === "link"}
      info={info}
    />
  );
}

export function DaypartCard({ city }: { city: CityId }) {
  if (!SPONSORS.enabled) return null;
  return <AdSlot fluid width={160} height={44} info={cityAd(city, "daypart")} />;
}

export function TabSponsor({ city, category }: { city: CityId; category: CategoryId }) {
  if (!SPONSORS.enabled) return null;
  void category;
  return <AdSlot fluid width={160} height={44} info={cityAd(city, "tab")} />;
}
