import { useState } from "react";
import { airLabel, PLACES, stationsIn, type CategoryId, type Library, type Station } from "@/lib/stations";
import type { CityId } from "@/lib/cities";
import { heardKey, type HeardShow } from "@/lib/heard";
import { ACT_NAME, SCRIPTURE_ACTS, type TapeAct } from "@/lib/acts";
import { ScriptureBrowser } from "@/components/scripture-browser";
import { ShowBrowser } from "@/components/show-browser";
import { pickFor, type ShowPick } from "@/lib/show-pick";

type Props = {
  category: CategoryId;
  city: CityId;
  library: Library;
  live: ReadonlySet<string>;
  playingId: string | null;
  heard: HeardShow[];
  initialShelf?: TapeAct | null;
  onStation: (id: string, pick?: ShowPick) => void;
};

/** The station list under the tabs. Dead stations are filtered out before they get here. */
export function StationSheet({
  category,
  city,
  library,
  live,
  playingId,
  heard,
  initialShelf = null,
  onStation,
}: Props) {
  // Jam opens on Jam Bands and Scripture on Texts. Archive shows everything until a chip narrows it.
  const [place, setPlace] = useState<string | null>(
    category === "jam" ? "jam" : category === "scripture" ? "texts" : null,
  );
  const [shelf, setShelf] = useState<TapeAct | null>(initialShelf);

  const all = stationsIn(category, city, library).filter((item) => live.has(item.id));
  // World and Pods stay empty until a place is picked; Archive shows everything and the chips narrow it.
  const gated = category === "world" || category === "pods";
  const chipsFor =
    gated || category === "archive" || category === "jam" || category === "scripture"
      ? PLACES[category as keyof typeof PLACES]
      : [];
  const places = chipsFor.filter((item) => all.some((s) => s.place === item.id));
  const picks = all
    .filter((item) => (gated ? item.place === place : !place || item.place === place))
    .slice()
    .sort((a, b) => {
      const local = Number(b.market === city) - Number(a.market === city);
      if (local) return local;
      return Number(Boolean(b.tape)) - Number(Boolean(a.tape));
    });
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
      {places.length > 0 ? (
        <div className="place-row">
          {places.map((item) => (
            <button
              key={item.id}
              type="button"
              className="place-chip"
              aria-pressed={place === item.id}
              onClick={() => {
                setShelf(null);
                setPlace(place === item.id ? null : item.id);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      {gated && !place ? <p className="scan-note">Pick a place to see what is on.</p> : null}
      {heardHere.length > 0 ? (
        <div className="heard-strip">
          <p className="eyebrow text-magenta">Heard</p>
          <div className="year-row">
            {heardHere.slice(0, 12).map((item) => (
              <button
                key={`${item.act}-${heardKey(item)}`}
                type="button"
                className="place-chip heard-chip"
                onClick={() => {
                  setShelf(item.act);
                  onStation(item.act, pickFor(item));
                }}
              >
                {ACT_NAME[item.act]} · {item.date.slice(0, 7) || item.title.slice(0, 18)}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {picks.map((item) => (
        <div key={item.id} className="grid gap-[0.35rem]">
          <button
            type="button"
            className="station-pick"
            aria-current={playingId === item.id ? "true" : undefined}
            aria-expanded={item.tape ? shelf === item.tape : undefined}
            onClick={() => choose(item)}
          >
            <span className="truncate font-display text-sm tracking-wide">{item.name}</span>
            <span className="eyebrow shrink-0 text-cyan">
              {item.tape ? "Shows" : airLabel(item)}
            </span>
          </button>
          {item.tape && shelf === item.tape ? (
            SCRIPTURE_ACTS.includes(item.tape) ? (
              <ScriptureBrowser
                key={shelf}
                act={shelf}
                heard={heard}
                onPlay={(pick) => onStation(item.id, pick)}
              />
            ) : (
              <ShowBrowser
                key={shelf}
                act={shelf}
                heard={heard}
                onPlay={(pick) => onStation(item.id, pick)}
              />
            )
          ) : null}
        </div>
      ))}
    </div>
  );
}
