import { useEffect, useMemo, useRef, useState } from "react";
import { AudioLines, ChevronLeft, ChevronRight, Download, Power, Volume2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import {
  CATEGORIES,
  formatFreq,
  stationsFor,
  stationsIn,
  stationsOn,
  type Band,
  type CategoryId,
  type Station,
} from "@/lib/stations";
import { cityById, type CityId } from "@/lib/cities";
import { APP_NAME } from "@/lib/app-meta";
import { DaypartCard, TabSponsor, TitleMark } from "@/components/sponsor-slots";
import type { TapeAct } from "@/lib/acts";
import type { AirStatus } from "@/lib/radio-engine";
import type { HeardShow } from "@/lib/heard";
import type { Now } from "@/lib/use-now-playing";
import { Dial } from "@/components/dial";
import { SearchBar, SearchPanel } from "@/components/search-panel";
import { genreResults, suggestGenres, type GenreId } from "@/lib/genres";
import { searchAll, type SearchHit } from "@/lib/search";
import { StationSheet } from "@/components/station-sheet";
import { pickFor, type ShowPick } from "@/lib/show-pick";
import { usePulse } from "@/lib/use-pulse";
import { useReducedMotion } from "@/lib/use-reduced-motion";

const STATUS_LABEL: Record<AirStatus, string> = {
  off: "Standby",
  tuning: "Seeking",
  live: "Linked",
  static: "Static",
  lost: "No carrier",
};

type Props = {
  power: boolean;
  hiss: boolean;
  volume: number;
  band: Band;
  freq: number;
  status: AirStatus;
  station: Station | null;
  live: ReadonlySet<string>;
  heard: HeardShow[];
  now: Now | null;
  onInstall: (() => void) | null;
  onPower: () => void;
  onHiss: () => void;
  onVolume: (volume: number) => void;
  onBand: (band: Band) => void;
  onFreq: (freq: number, dragging: boolean) => void;
  onSeek: (direction: -1 | 1) => void;
  onStation: (id: string, pick?: ShowPick) => void;
  city: CityId;
  onCity: () => void;
  onMine: () => void;
  onWatch: (mode: "mini" | "full") => void;
  showSponsor: boolean;
  extras: Station[];
};

export function RadioFace({
  power,
  hiss,
  volume,
  band,
  freq,
  status,
  station,
  live,
  heard,
  now,
  onInstall,
  onPower,
  onHiss,
  onVolume,
  onBand,
  onFreq,
  onSeek,
  onStation,
  city,
  onCity,
  onMine,
  onWatch,
  showSponsor,
  extras,
}: Props) {
  const cabinetRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const tabsRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<CategoryId | null>(null);
  const [shelf, setShelf] = useState<TapeAct | null>(null);
  const [focused, setFocused] = useState(false);
  const [watchMenu, setWatchMenu] = useState(false);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState<GenreId | null>(null);
  const searching = focused || query.trim() !== "" || genre !== null;
  usePulse(cabinetRef, reduced);

  // With the on-screen keyboard up there is little room: bring the tab grid to the top of the visible area.
  useEffect(() => {
    if (!searching) return;
    const bring = (behavior: ScrollBehavior) => {
      const row = tabsRef.current;
      const scroller = row?.closest<HTMLElement>(".stage-scroll");
      if (!row || !scroller || scroller.clientHeight >= 760) return;
      const top =
        row.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop -
        8;
      scroller.scrollTo({ top, behavior });
    };
    const timer = window.setTimeout(() => bring("smooth"), 60);
    const onResize = () => bring("auto");
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(timer);
      viewport?.removeEventListener("resize", onResize);
    };
  }, [searching]);

  function closeSearch(backToTop: boolean) {
    setQuery("");
    setGenre(null);
    setFocused(false);
    (document.activeElement as HTMLElement | null)?.blur();
    if (backToTop) cabinetRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function pickStationItem(item: Station) {
    if (item.tape) {
      closeSearch(false);
      setOpen(item.categories[0] ?? "archive");
      setShelf(item.tape);
      return;
    }
    closeSearch(true);
    onStation(item.id);
  }

  function pickHit(hit: SearchHit) {
    if (hit.kind === "show") {
      closeSearch(true);
      onStation(hit.show.act, pickFor(hit.show));
      return;
    }
    pickStationItem(hit.station);
  }

  function chooseGenre(id: GenreId) {
    setGenre(id);
    setQuery("");
    setFocused(false);
    // Hide the keyboard so the whole list is in view.
    (document.activeElement as HTMLElement | null)?.blur();
  }

  function onQuery(value: string) {
    setQuery(value);
    if (value.trim() !== "") setGenre(null);
  }

  // Enter: a name or call-letter match wins, then the best genre suggestion, then any other match.
  function onEnter() {
    if (genre) {
      const first = groups[0]?.stations[0];
      if (first) pickStationItem(first);
      return;
    }
    const top = hits[0];
    if (top && top.rank <= 2) pickHit(top);
    else if (suggestions[0]) chooseGenre(suggestions[0]);
    else if (top) pickHit(top);
  }

  const onDial = stationsOn(band, city).filter((item) => live.has(item.id));
  const categories = CATEGORIES.filter((category) =>
    stationsIn(category.id, city).some((item) => live.has(item.id)),
  );
  const searchable = useMemo(
    () => [
      ...stationsFor(city).filter((item) => live.has(item.id)),
      ...extras.filter((item) => item.market === city),
    ],
    [live, city, extras],
  );
  const hits = useMemo(() => searchAll(query, searchable, heard), [query, searchable, heard]);
  const suggestions = useMemo(() => suggestGenres(query, searchable), [query, searchable]);
  const groups = useMemo(
    () => (genre ? genreResults(genre, searchable, city) : []),
    [genre, searchable, city],
  );
  const airStatus = power ? STATUS_LABEL[status] : "Tap power";
  const here = cityById(city);
  const name = station ? station.name : power ? "Open channel" : APP_NAME;
  const meta = station
    ? `${station.call} · ${station.city} · ${station.format}${station.userAdded ? " · user added" : ""}`
    : power
      ? "Noise until the seek locks a station"
      : here.places;

  return (
    <section className="safe-top px-3 pt-3 pb-8">
      <div ref={cabinetRef} className="cabinet mx-auto w-full max-w-xl px-3 py-3">
        <div className="mast">
          <div className="mast-lockup">
            <h1 className="wordmark mast-name text-chrome">{APP_NAME}</h1>
            <p className="mast-city">{here.name}</p>
          </div>
          <div className="header-actions">
            <button type="button" className="city-chip" onClick={onCity}>
              {here.short}
            </button>
            <button type="button" className="city-chip" onClick={onMine}>
              Mine
            </button>
            <div className="watch-slot">
              <button
                type="button"
                className="city-chip"
                aria-expanded={watchMenu}
                aria-haspopup="menu"
                onClick={() => setWatchMenu((open) => !open)}
              >
                Watch
              </button>
              {watchMenu ? (
                <div className="watch-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setWatchMenu(false);
                      onWatch("mini");
                    }}
                  >
                    Mini player
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setWatchMenu(false);
                      onWatch("full");
                    }}
                  >
                    Hide controls
                  </button>
                </div>
              ) : null}
            </div>
            <Link to="/classifieds" className="header-link">
              Classifieds
            </Link>
            <Link to="/about" className="header-link">
              About
            </Link>
            {onInstall ? (
              <button type="button" className="power" aria-label="Install app" onClick={onInstall}>
                <Download size={16} strokeWidth={2.25} />
              </button>
            ) : null}
            <button
              type="button"
              className="power"
              aria-pressed={hiss}
              aria-label={hiss ? "Hiss reduction on" : "Hiss reduction off"}
              onClick={onHiss}
            >
              <AudioLines size={16} strokeWidth={2.25} />
            </button>
            <button
              type="button"
              className="power"
              aria-pressed={power}
              aria-label={power ? "Power off" : "Power on"}
              onClick={onPower}
            >
              <Power size={16} strokeWidth={2.25} />
            </button>
          </div>
        </div>
        {!searching ? (
          <div className="ad-row">
            <TitleMark place="header" />
            {showSponsor && !open ? (
              <DaypartCard city={city} onTune={(id) => onStation(id)} />
            ) : null}
            {showSponsor && open ? <TabSponsor category={open} /> : null}
          </div>
        ) : null}

        <Dial
          band={band}
          freq={freq}
          station={station}
          stations={onDial}
          reduced={reduced}
          valueText={`${formatFreq(band, freq)} ${band.toUpperCase()}`}
          onFreq={onFreq}
        />

        <div className="mt-3 grid grid-cols-[auto_1fr] items-center gap-3">
          <div className={`led px-3 py-2 ${status === "tuning" && power ? "is-tuning" : ""}`}>
            <div className="font-mono text-3xl leading-none tabular-nums">
              {power ? (station?.web ? "WEB" : formatFreq(band, freq)) : "----"}
            </div>
            <div className="eyebrow mt-1 text-magenta">{airStatus}</div>
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-lg leading-none tracking-wide text-chrome">
              {name}
            </p>
            <p className="mt-1 truncate text-sm text-steel">{meta}</p>
            <p className="detail-line mt-1 line-clamp-2 text-xs leading-snug text-cyan-deep">
              {station?.detail ??
                `Local stations for ${here.name}. Jam, archive, scripture, and internet stations are shared.`}
            </p>
          </div>
        </div>

        <p className="now-play" aria-live="polite">
          {power && now?.title ? (
            <>
              <span className="eyebrow shrink-0 text-cyan">Now</span>
              <span className="now-title truncate">{now.title}</span>
              {now.artist ? <span className="now-artist truncate">{now.artist}</span> : null}
            </>
          ) : null}
        </p>

        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="band-switch w-28 shrink-0" role="group" aria-label="Band">
            {(["fm", "am"] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={band === item}
                onClick={() => onBand(item)}
              >
                {item.toUpperCase()}
              </button>
            ))}
          </div>
          <div
            className="flex min-w-0 flex-1 items-center justify-end gap-2"
            role="group"
            aria-label="Seek"
          >
            <button
              type="button"
              className="seek"
              aria-label="Seek down"
              onClick={() => onSeek(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            <span className="eyebrow text-steel">Seek</span>
            <button type="button" className="seek" aria-label="Seek up" onClick={() => onSeek(1)}>
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <label className="volume mt-2">
          <Volume2 size={16} className="shrink-0 text-cyan-deep" aria-hidden="true" />
          <span className="sr-only">Volume</span>
          <input
            type="range"
            className="slider"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(event) => onVolume(Number(event.target.value))}
          />
        </label>

        <div ref={tabsRef} className="mt-2">
          <div className="tabs" role="group" aria-label="Station categories">
            {categories.map((category) => {
              const active = !searching && open === category.id;
              const here = Boolean(power && station?.categories.includes(category.id));
              return (
                <button
                  key={category.id}
                  type="button"
                  className={here && !active ? "tab is-live" : "tab"}
                  aria-expanded={active}
                  aria-pressed={active}
                  onClick={() => {
                    if (searching) closeSearch(false);
                    setShelf(null);
                    setOpen(active ? null : category.id);
                  }}
                >
                  {category.label}
                </button>
              );
            })}
          </div>
          <SearchBar
            query={query}
            active={searching}
            onQuery={onQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onEnter={onEnter}
            onEscape={() => closeSearch(false)}
          />
        </div>

        {searching ? (
          <SearchPanel
            query={query}
            genre={genre}
            suggestions={suggestions}
            groups={groups}
            hits={hits}
            playingId={power ? (station?.id ?? null) : null}
            onGenre={chooseGenre}
            onClearGenre={() => {
              setGenre(null);
              setFocused(true);
              document
                .querySelector<HTMLInputElement>(".search-cell input")
                ?.focus({ preventScroll: true });
            }}
            onPick={pickHit}
            onPickStation={pickStationItem}
          />
        ) : open ? (
          <>
            <StationSheet
              key={open}
              category={open}
              city={city}
              live={live}
              playingId={power ? (station?.id ?? null) : null}
              heard={heard}
              initialShelf={shelf}
              onStation={onStation}
            />
          </>
        ) : null}
      </div>
    </section>
  );
}
