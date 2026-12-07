import { useEffect, useRef, useState } from "react";
import { daypartAt, featuredStationId, SPONSORS } from "@/lib/sponsors";
import { stationById, type CategoryId } from "@/lib/stations";
import type { CityId } from "@/lib/cities";
import type { AdInfo } from "@/lib/ad-info";
import { adInfo } from "@/lib/ad-info";
import { AdLogo, useAdInfo } from "@/components/ad-info-box";

type SlotProps = {
  width: number;
  height: number;
  /** Short line under the size. Shown in full when the box is tall enough. */
  note?: string;
  /** Fill the row cell and label the measured size. */
  fluid?: boolean;
  /** Opens this card in place. The spot itself does not navigate. */
  info?: AdInfo;
  /** Replaces the outline label. Kept at the slot size with object-fit contain. */
  logo?: { webp: string; png: string };
  /** Full-width text tile. Larger type than the small spots. */
  largeTile?: boolean;
};

/** Outlined house placeholder. The label is the slot's real pixel size. */
export function AdSlot({ width, height, note, fluid = false, info, logo, largeTile = false }: SlotProps) {
  const open = useAdInfo();
  const ref = useRef<HTMLButtonElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    if (!fluid) return;
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setBox({ w: Math.round(rect.width), h: Math.round(rect.height) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [fluid]);
  if (!SPONSORS.enabled) return null;
  const w = fluid && box ? box.w : width;
  const h = fluid && box ? box.h : height;
  const size = `${w}×${h}`;
  const tight = h <= 40;
  const art = logo ?? info?.logo;
  return (
    <button
      ref={ref}
      type="button"
      className={[
        "ad-slot",
        tight ? "is-tight" : "",
        fluid ? "is-fluid" : "",
        art ? "has-logo" : "",
        !art && info?.tile ? "has-tile" : "",
        art && info?.tileTone === "cream" ? "is-cream" : "",
        art && info?.tileTone === "white" ? "is-white" : "",
        art && info?.tileTone === "black" ? "is-black" : "",
        largeTile ? "is-billboard" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={fluid ? { width: "100%", height } : { width, height }}
      aria-haspopup="dialog"
      aria-label={info && (art || info.tile) ? info.name : note ? `Ad space ${size}, ${note}` : `Ad space ${size}`}
      onClick={(event) => {
        event.stopPropagation();
        if (!info) return;
        open(info, event.currentTarget.getBoundingClientRect());
      }}
    >
      {art ? (
        <AdLogo logo={art} />
      ) : info?.tile ? (
        <span className="ad-tile">
          <span className="ad-tile-name">{info.name}</span>
          <span className="ad-tile-tag">{info.description}</span>
        </span>
      ) : tight ? (
        <span className="ad-slot-size">Ad space {size}</span>
      ) : (
        <>
          <span className="ad-slot-kicker">Ad space{note && height < 80 ? ` · ${note}` : ""}</span>
          <span className="ad-slot-size">{size}</span>
          {note && height >= 80 ? <span className="ad-slot-note">{note}</span> : null}
        </>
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

export function TitleMark({ place = "header", city }: { place?: keyof typeof MARK; city: CityId }) {
  const [width, height] = MARK[place];
  const slot = place === "link" ? "link" : place === "watch" || place === "mini" ? "visual" : "header";
  return <AdSlot width={width} height={height} fluid={place === "header" || place === "link"} info={adInfo(city, slot)} />;
}

export function DaypartCard({ city }: { city: CityId }) {
  if (!SPONSORS.enabled) return null;
  const part = daypartAt();
  const id = featuredStationId(city);
  const station = id ? stationById(id) : undefined;
  if (!station) return null;
  return <AdSlot fluid width={160} height={44} note={`${part.label} · ${station.call}`} info={adInfo(city, "daypart")} />;
}

export function TabSponsor({ city, category }: { city: CityId; category: CategoryId }) {
  if (!SPONSORS.enabled) return null;
  const line = SPONSORS.tabs[category];
  if (!line) return null;
  return <AdSlot fluid width={160} height={44} note={line} info={adInfo(city, "tab")} />;
}
