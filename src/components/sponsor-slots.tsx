import { cityById, type CityId } from "@/lib/cities";
import { daypartAt, featuredStationId, SPONSORS } from "@/lib/sponsors";
import { stationById, type CategoryId } from "@/lib/stations";

export function TitleMark({ onLoad = false }: { onLoad?: boolean }) {
  if (!SPONSORS.enabled || !SPONSORS.title.enabled) return null;
  return (
    <p className={onLoad ? "sponsor-load" : "sponsor-mark"}>
      <span className="eyebrow text-steel">{SPONSORS.title.line}</span>{" "}
      <span className="text-chrome">{SPONSORS.title.name}</span>
    </p>
  );
}

export function TonightCard({ city }: { city: CityId | null }) {
  if (!SPONSORS.enabled || !SPONSORS.tonight.enabled) return null;
  const name = city ? cityById(city).name : "your city";
  return (
    <aside className="sponsor-card">
      <p className="eyebrow text-magenta">Tonight in {name}</p>
      <p className="text-sm text-chrome">{SPONSORS.tonight.body}</p>
    </aside>
  );
}

export function DaypartCard({ city, onTune }: { city: CityId; onTune: (id: string) => void }) {
  if (!SPONSORS.enabled) return null;
  const part = daypartAt();
  const id = featuredStationId(city);
  const station = id ? stationById(id) : undefined;
  if (!station) return null;
  return (
    <button
      type="button"
      className="sponsor-card sponsor-daypart"
      onClick={() => onTune(station.id)}
    >
      <span className="eyebrow text-magenta">House slot · {part.label}</span>
      <span className="block font-display text-sm tracking-wide text-chrome">{station.name}</span>
      <span className="block text-xs text-steel">
        {station.call} · {station.city}
      </span>
    </button>
  );
}

export function TabSponsor({ category }: { category: CategoryId }) {
  if (!SPONSORS.enabled) return null;
  const line = SPONSORS.tabs[category];
  if (!line) return null;
  return <p className="sponsor-tab eyebrow text-steel">{line}</p>;
}
