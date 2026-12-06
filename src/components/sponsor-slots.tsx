import { daypartAt, featuredStationId, SPONSORS } from "@/lib/sponsors";
import { stationById, type CategoryId } from "@/lib/stations";
import type { CityId } from "@/lib/cities";

type SlotProps = {
  width: number;
  height: number;
  /** Short line under the size. Shown in full when the box is tall enough. */
  note?: string;
};

/** Outlined house placeholder. The label is the slot's real pixel size. */
export function AdSlot({ width, height, note }: SlotProps) {
  if (!SPONSORS.enabled) return null;
  const size = `${width}×${height}`;
  const tight = height <= 40;
  return (
    <span
      className={tight ? "ad-slot is-tight" : "ad-slot"}
      style={{ width, height }}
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
  header: [320, 50],
  watch: [120, 32],
  mini: [160, 32],
  link: [240, 32],
} as const;

export function TitleMark({ place = "header" }: { place?: keyof typeof MARK }) {
  const [width, height] = MARK[place];
  return <AdSlot width={width} height={height} />;
}

export function DaypartCard({ city, onTune }: { city: CityId; onTune: (id: string) => void }) {
  if (!SPONSORS.enabled) return null;
  const part = daypartAt();
  const id = featuredStationId(city);
  const station = id ? stationById(id) : undefined;
  if (!station) return null;
  return (
    <button type="button" className="ad-hit" onClick={() => onTune(station.id)}>
      <AdSlot width={320} height={100} note={`${part.label} · ${station.call}`} />
    </button>
  );
}

export function TabSponsor({ category }: { category: CategoryId }) {
  if (!SPONSORS.enabled) return null;
  const line = SPONSORS.tabs[category];
  if (!line) return null;
  return <AdSlot width={320} height={50} note={line} />;
}
