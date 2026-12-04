import { useEffect, useState } from "react";
import type { HeardShow } from "@/lib/heard";
import { ACT_NAME, type TapeAct } from "@/lib/acts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type ShowPick = { date?: string; year?: number; month?: number };

type Show = { date: string; label: string };

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("down");
  return (await res.json()) as T;
}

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
  const months = [...new Set(shows.map((show) => Number(show.date.slice(5, 7))))].sort(
    (a, b) => a - b,
  );
  const monthShows = month ? shows.filter((show) => Number(show.date.slice(5, 7)) === month) : [];
  const heardDates = new Set(mine.map((item) => item.date));
  const heardYears = new Set(mine.map((item) => Number(item.date.slice(0, 4))));
  const heardMonths = new Set(
    mine
      .filter((item) => !year || Number(item.date.slice(0, 4)) === year)
      .map((item) => Number(item.date.slice(5, 7))),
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
    if (!year) {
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
    : year
      ? `Shuffle ${year}`
      : "Shuffle any show";

  return (
    <div className="show-browser">
      <button
        type="button"
        className="show-shuffle"
        onClick={() => onPlay(year ? { year, month: month ?? undefined } : undefined)}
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
            {item}
            {heardYears.has(item) ? <span className="heard-dot" aria-hidden="true" /> : null}
          </button>
        ))}
      </div>
      {year && months.length > 0 ? (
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
        </div>
      ) : null}
      {month ? (
        <div className="show-list" role="group" aria-label="Shows">
          {monthShows.map((show) => (
            <button
              key={show.date}
              type="button"
              className="station-pick"
              data-heard={heardDates.has(show.date) ? "1" : undefined}
              onClick={() => onPlay({ date: show.date })}
            >
              <span className="truncate text-sm">{show.label}</span>
              <span className="eyebrow shrink-0 text-cyan">
                {heardDates.has(show.date) ? "Heard" : show.date.slice(8)}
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
              key={`${item.act}-${item.date}`}
              type="button"
              className="station-pick"
              data-heard="1"
              onClick={() => onPlay({ date: item.date })}
            >
              <span className="truncate text-sm">{item.title}</span>
              <span className="eyebrow shrink-0 text-magenta">Again</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="scan-note">Pick a year, then a month. Shows you play stay under Heard.</p>
      )}
      {down ? (
        <p className="scan-note">That list did not answer. Shuffle still tries a show.</p>
      ) : null}
    </div>
  );
}
