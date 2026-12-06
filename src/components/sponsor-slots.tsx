import { useEffect, useRef, useState } from "react";
import { daypartAt, featuredStationId, SPONSORS } from "@/lib/sponsors";
import { stationById, type CategoryId } from "@/lib/stations";
import type { CityId } from "@/lib/cities";

type SlotProps = {
  width: number;
  height: number;
  /** Short line under the size. Shown in full when the box is tall enough. */
  note?: string;
  /** Fill the row cell and label the measured size. */
  fluid?: boolean;
};

/** Outlined house placeholder. The label is the slot's real pixel size. */
export function AdSlot({ width, height, note, fluid = false }: SlotProps) {
  const ref = useRef<HTMLSpanElement>(null);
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
  return (
    <span
      ref={ref}
      className={tight ? "ad-slot is-tight is-fluid" : fluid ? "ad-slot is-fluid" : "ad-slot"}
      style={fluid ? { width: "100%", height } : { width, height }}
      role="img"
      aria-label={note ? `Ad space ${size}, ${note}` : `Ad space ${size}`}
    >
      {tight ? (
        <span className="ad-slot-size">Ad space {size}</span>
      ) : (
        <>
          <span className="ad-slot-kicker">Ad space{note && height < 80 ? ` · ${note}` : ""}</span>
          <span className="ad-slot-size">{size}</span>
          {note && height >= 80 ? <span className="ad-slot-note">{note}</span> : null}
        </>
      )}
    </span>
  );
}

const MARK = {
  header: [160, 44],
  watch: [120, 32],
  mini: [160, 32],
  link: [240, 32],
} as const;

export function TitleMark({ place = "header" }: { place?: keyof typeof MARK }) {
  const [width, height] = MARK[place];
  return <AdSlot width={width} height={height} fluid={place === "header"} />;
}

export function DaypartCard({ city, onTune }: { city: CityId; onTune: (id: string) => void }) {
  if (!SPONSORS.enabled) return null;
  const part = daypartAt();
  const id = featuredStationId(city);
  const station = id ? stationById(id) : undefined;
  if (!station) return null;
  return (
    <button type="button" className="ad-hit" onClick={() => onTune(station.id)}>
      <AdSlot fluid width={160} height={44} note={`${part.label} · ${station.call}`} />
    </button>
  );
}

export function TabSponsor({ category }: { category: CategoryId }) {
  if (!SPONSORS.enabled) return null;
  const line = SPONSORS.tabs[category];
  if (!line) return null;
  return <AdSlot fluid width={160} height={44} note={line} />;
}
