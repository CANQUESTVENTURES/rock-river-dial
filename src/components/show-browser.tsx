import { useEffect, useState } from "react";
import { heardKey, type HeardShow } from "@/lib/heard";
import { pickFor, type ShowPick } from "@/lib/show-pick";
import { ACT_NAME, type TapeAct } from "@/lib/acts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Show = { date: string; label: string; ref?: string };

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("down");
  return (await res.json()) as T;
}

const monthOf = (show: Show) => (show.date.length >= 7 ? Number(show.date.slice(5, 7)) : 0);

/** Year / month / show picker for the archived acts, with a memory of what was heard. */
export function ShowBrowser({
  act,
  heard,
  onPlay,
}: {
  act: TapeAct;
  heard: HeardShow[];
  onPlay: (pick?: ShowPick) => void;
}) {
  const [year, setYear] = useState<number | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const [years, setYears] = useState<number[]>([]);
  const [shows, setShows] = useState<Show[]>([]);
  const [down, setDown] = useState(false);

  const mine = heard.filter((item) => item.act === act);
  const heardKeys = new Set(mine.map(heardKey));
  const keyOf = (show: Show) => show.ref ?? show.date;
  const months = [...new Set(shows.map(monthOf).filter((m) => m > 0))].sort((a, b) => a - b);
  const hasLoose = shows.some((show) => monthOf(show) === 0);
  const showMonths = months.length > 0;
  const monthShows =
    year === null
      ? []
      : !showMonths
        ? shows
        : month === null
          ? []
          : shows.filter((show) => monthOf(show) === month);
  const yearOf = (item: HeardShow) => (item.date ? Number(item.date.slice(0, 4)) : 0);
  const heardYears = new Set(mine.map(yearOf));
  const heardMonths = new Set(
    mine
      .filter((item) => year === null || yearOf(item) === year)
      .map((item) => (item.date.length >= 7 ? Number(item.date.slice(5, 7)) : 0)),
  );

  useEffect(() => {
    let dead = false;
    setDown(false);
    getJson<{ years?: number[] }>(`/api/shows?act=${act}`)
      .then((body) => !dead && setYears(body.years ?? []))
      .catch(() => !dead && setDown(true));
    return () => {
      dead = true;
    };
  }, [act]);

  useEffect(() => {
    if (year === null) {
      setShows([]);
      return;
    }
    let dead = false;
    setDown(false);
    getJson<{ shows?: Show[] }>(`/api/shows?act=${act}&year=${year}`)
      .then((body) => !dead && setShows(body.shows ?? []))
      .catch(() => !dead && setDown(true));
    return () => {
      dead = true;
    };
  }, [act, year]);

  const shuffleLabel = month
    ? `Shuffle ${MONTHS[month - 1]} ${year}`
    : year !== null
      ? year === 0
        ? "Shuffle other sets"
        : `Shuffle ${year}`
      : "Shuffle any episode";

  return (
    <div className="show-browser">
      <button
        type="button"
        className="show-shuffle"
        onClick={() => onPlay(year !== null ? { year, month: month || undefined } : undefined)}
      >
        {shuffleLabel}
      </button>
      {years.length === 0 && !down ? <p className="scan-note">Loading years</p> : null}
      <div className="year-row" role="group" aria-label="Year">
        {years.map((item) => (
          <button
            key={item}
            type="button"
            className="place-chip"
            data-heard={heardYears.has(item) ? "1" : undefined}
            aria-pressed={year === item}
            onClick={() => {
              setMonth(null);
              setYear(year === item ? null : item);
            }}
          >
            {item === 0 ? "Other" : item}
            {heardYears.has(item) ? <span className="heard-dot" aria-hidden="true" /> : null}
          </button>
        ))}
      </div>
      {year !== null && showMonths ? (
        <div className="place-row" role="group" aria-label="Month">
          {months.map((item) => (
            <button
              key={item}
              type="button"
              className="place-chip"
              data-heard={heardMonths.has(item) ? "1" : undefined}
              aria-pressed={month === item}
              onClick={() => setMonth(month === item ? null : item)}
            >
              {MONTHS[item - 1]}
              {heardMonths.has(item) ? <span className="heard-dot" aria-hidden="true" /> : null}
            </button>
          ))}
          {hasLoose ? (
            <button
              type="button"
              className="place-chip"
              aria-pressed={month === 0}
              onClick={() => setMonth(month === 0 ? null : 0)}
            >
              Undated
            </button>
          ) : null}
        </div>
      ) : null}
      {monthShows.length > 0 ? (
        <div className="show-list" role="group" aria-label="Episodes">
          {monthShows.map((show) => (
            <button
              key={keyOf(show)}
              type="button"
              className="station-pick"
              data-heard={heardKeys.has(keyOf(show)) ? "1" : undefined}
              onClick={() => onPlay(show.ref ? { ref: show.ref } : { date: show.date })}
            >
              <span className="truncate text-sm">{show.label}</span>
              <span className="eyebrow shrink-0 text-cyan">
                {heardKeys.has(keyOf(show))
                  ? "Heard"
                  : show.date.length === 10
                    ? show.date.slice(8)
                    : ""}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {mine.length > 0 ? (
        <div className="show-list" role="group" aria-label={`${ACT_NAME[act]} heard`}>
          <p className="eyebrow text-magenta">Heard · tap to replay</p>
          {mine.slice(0, 8).map((item) => (
            <button
              key={`${item.act}-${heardKey(item)}`}
              type="button"
              className="station-pick"
              data-heard="1"
              onClick={() => onPlay(pickFor(item))}
            >
              <span className="truncate text-sm">{item.title}</span>
              <span className="eyebrow shrink-0 text-magenta">Again</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="scan-note">Pick a year, then a month. Anything you play stays under Heard.</p>
      )}
      {down ? (
        <p className="scan-note" role="alert">
          That list did not answer. Shuffle still tries one.
        </p>
      ) : null}
    </div>
  );
}
