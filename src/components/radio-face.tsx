import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Power,
  Volume2,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import {
  CATEGORIES,
  formatFreq,
  stationsFor,
  stationsIn,
  stationsOn,
  type Band,
  type CategoryId,
  type Library,
  type Station,
} from "@/lib/stations";
import { cityById, type CityId } from "@/lib/cities";
import { APP_NAME } from "@/lib/app-meta";
import { AdSlot, DaypartCard, TabSponsor, TitleMark } from "@/components/sponsor-slots";
import { cityAd, usesHeaderTiles } from "@/lib/city-ads";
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
  library: Library;
  onCity: () => void;
  onMine: () => void;
  onVisualize: () => void;
  pickSeq: number;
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
  library,
  onCity,
  onMine,
  onVisualize,
  pickSeq,
  showSponsor,
  extras,
}: Props) {
  const cabinetRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const tabsRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<CategoryId | null>(null);
  const [shelf, setShelf] = useState<TapeAct | null>(null);
  const [focused, setFocused] = useState(false);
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
    const timer = window.setTimeout(() => bring(reduced ? "auto" : "smooth"), 60);
    const onResize = () => bring("auto");
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(timer);
      viewport?.removeEventListener("resize", onResize);
    };
  }, [searching, reduced]);

  useEffect(() => {
    setOpen(null);
    setShelf(null);
    setQuery("");
    setGenre(null);
    setFocused(false);
  }, [pickSeq]);

  function closeSearch(backToTop: boolean) {
    setQuery("");
    setGenre(null);
    setFocused(false);
    (document.activeElement as HTMLElement | null)?.blur();
    if (backToTop)
      cabinetRef.current?.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
  }

  /** Tabbing between the field and its results is still searching; leaving both is not. */
  function onSearchBlur(event: React.FocusEvent) {
    const next = event.relatedTarget as HTMLElement | null;
    if (!next?.closest(".search-cell, .search-results")) setFocused(false);
  }

  function pickStationItem(item: Station) {
    if (item.tape) {
      closeSearch(false);
      setOpen(item.categories[0] ?? "archive");
      setShelf(item.tape);
      return;
    }
    playStation(item.id);
  }

  function playStation(id: string, pick?: ShowPick) {
    setOpen(null);
    setShelf(null);
    closeSearch(false);
    onStation(id, pick);
  }

  function pickHit(hit: SearchHit) {
    if (hit.kind === "show") {
      playStation(hit.show.act, pickFor(hit.show));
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
    stationsIn(category.id, city, library).some((item) => live.has(item.id)),
  );
  const searchable = useMemo(
    () => [
      ...stationsFor(city, library).filter((item) => live.has(item.id)),
      ...extras.filter((item) => library === "city" && item.market === city),
    ],
    [live, city, library, extras],
  );
  const hits = useMemo(() => searchAll(query, searchable, heard), [query, searchable, heard]);
  const suggestions = useMemo(() => suggestGenres(query, searchable), [query, searchable]);
  const groups = useMemo(
    () => (genre ? genreResults(genre, searchable, city, library) : []),
    [genre, searchable, city, library],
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
            <p className="mast-city">{library === "web" ? "Web Archive" : here.name}</p>
          </div>
          <div className="header-actions">
            <button type="button" className="city-chip" onClick={onCity}>
              Home
            </button>
            <button
              type="button"
              className="power"
              aria-label="Favorites"
              aria-haspopup="dialog"
              onClick={onMine}
            >
              <Heart size={16} strokeWidth={2.25} />
            </button>
            <button type="button" className="city-chip" onClick={onVisualize}>
              Visualizer
            </button>
            <Link to="/classifieds" className="header-link">
              Classifieds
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
              aria-label="Hiss reduction"
              onClick={onHiss}
            >
              <AudioLines size={16} strokeWidth={2.25} />
            </button>
            <button
              type="button"
              className="power"
              aria-pressed={power}
              aria-label="Power"
              onClick={onPower}
            >
              <Power size={16} strokeWidth={2.25} />
            </button>
          </div>
        </div>
        {!searching ? (
          <div className={usesHeaderTiles(city) ? "ad-row is-header-tiles" : "ad-row"}>
            {usesHeaderTiles(city) ? (
              <>
                <AdSlot fluid width={80} height={56} info={cityAd(city, "header1")} />
                <AdSlot fluid width={80} height={56} info={cityAd(city, "header2")} />
                <AdSlot fluid width={80} height={56} info={cityAd(city, "header3")} />
                <AdSlot fluid width={80} height={56} info={cityAd(city, "header4")} />
              </>
            ) : (
              <>
                <TitleMark place="header" city={city} />
                {showSponsor && !open ? <DaypartCard city={city} /> : null}
                {showSponsor && open ? <TabSponsor city={city} category={open} /> : null}
              </>
            )}
          </div>
        ) : null}

        <Dial
          band={band}
          freq={freq}
          station={station}
          stations={onDial}
          reduced={reduced}
          valueText={`${formatFreq(band, freq)} ${band.toUpperCase()}${station && !station.web ? `, ${station.name}` : ""}`}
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
                (library === "web"
                  ? "Web Archive. Internet stations, shows, and texts."
                  : `Local stations for ${here.name}.`)}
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
            aria-valuetext={`${Math.round(volume * 100)}%`}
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
            onBlur={onSearchBlur}
            onEnter={onEnter}
            onEscape={() => closeSearch(false)}
          />
        </div>

        {searching ? (
          <SearchPanel
            onBlur={onSearchBlur}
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
              library={library}
              live={live}
              playingId={power ? (station?.id ?? null) : null}
              heard={heard}
              initialShelf={shelf}
              onStation={playStation}
            />
          </>
        ) : null}
      </div>
    </section>
  );
}
