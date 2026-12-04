import { useState } from "react";
import { airLabel, PLACES, stationsIn, type CategoryId, type Station } from "@/lib/stations";
import type { HeardShow } from "@/lib/heard";
import { ACT_NAME, type TapeAct } from "@/lib/acts";
import { ShowBrowser, type ShowPick } from "@/components/show-browser";

type Props = {
  category: CategoryId;
  live: ReadonlySet<string>;
  playingId: string | null;
  heard: HeardShow[];
  initialShelf?: TapeAct | null;
  onStation: (id: string, pick?: ShowPick) => void;
};

/** The station list under the category row. Dead stations are filtered out before they get here. */
export function StationSheet({
  category,
  live,
  playingId,
  heard,
  initialShelf = null,
  onStation,
}: Props) {
  const [place, setPlace] = useState<string | null>(null);
  const [shelf, setShelf] = useState<TapeAct | null>(initialShelf);

  const all = stationsIn(category).filter((item) => live.has(item.id));
  const grouped = category === "world" || category === "pods";
  const places = grouped
    ? PLACES[category].filter((item) => all.some((s) => s.place === item.id))
    : [];
  const picks = all
    .filter((item) => !grouped || item.place === place)
    .slice()
    .sort((a, b) => Number(Boolean(b.tape)) - Number(Boolean(a.tape)));
  const heardHere = heard.filter((item) => picks.some((s) => s.tape === item.act));

  function choose(item: Station) {
    if (item.tape) {
      setShelf((current) => (current === item.tape ? null : item.tape!));
      return;
    }
    setShelf(null);
    onStation(item.id);
  }

  return (
    <div className="station-sheet" role="group" aria-label={`${category} stations`}>
      {grouped ? (
        <div className="place-row">
          {places.map((item) => (
            <button
              key={item.id}
              type="button"
              className="place-chip"
              aria-pressed={place === item.id}
              onClick={() => setPlace(place === item.id ? null : item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      {grouped && !place ? <p className="scan-note">Pick a place to see what is on.</p> : null}
      {heardHere.length > 0 ? (
        <div className="heard-strip">
          <p className="eyebrow text-magenta">Heard</p>
          <div className="year-row">
            {heardHere.slice(0, 12).map((item) => (
              <button
                key={`${item.act}-${item.date}`}
                type="button"
                className="place-chip heard-chip"
                onClick={() => {
                  setShelf(item.act);
                  onStation(item.act, { date: item.date });
                }}
              >
                {ACT_NAME[item.act]} · {item.date.slice(0, 7)}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {picks.map((item) => (
        <button
          key={item.id}
          type="button"
          className="station-pick"
          aria-current={playingId === item.id ? "true" : undefined}
          aria-expanded={item.tape ? shelf === item.tape : undefined}
          onClick={() => choose(item)}
        >
          <span className="truncate font-display text-sm tracking-wide">{item.name}</span>
          <span className="eyebrow shrink-0 text-cyan">{item.tape ? "Shows" : airLabel(item)}</span>
        </button>
      ))}
      {shelf && picks.some((item) => item.tape === shelf) ? (
        <ShowBrowser
          key={shelf}
          act={shelf}
          heard={heard}
          onPlay={(pick) => onStation(shelf, pick)}
        />
      ) : null}
    </div>
  );
}
