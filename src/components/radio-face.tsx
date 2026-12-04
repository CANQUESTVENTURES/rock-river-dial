import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Download,
  Power,
  Search,
  Volume2,
  X,
} from "lucide-react";
import {
  CATEGORIES,
  formatFreq,
  STATIONS,
  stationsIn,
  stationsOn,
  type Band,
  type CategoryId,
  type Station,
} from "@/lib/stations";
import type { TapeAct } from "@/lib/acts";
import type { AirStatus } from "@/lib/radio-engine";
import type { HeardShow } from "@/lib/heard";
import type { Now } from "@/lib/use-now-playing";
import { Dial } from "@/components/dial";
import { SearchPanel } from "@/components/search-panel";
import { StationSheet } from "@/components/station-sheet";
import type { ShowPick } from "@/components/show-browser";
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
}: Props) {
  const cabinetRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const tabsRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<CategoryId | null>(null);
  const [shelf, setShelf] = useState<TapeAct | null>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  usePulse(cabinetRef, reduced);

  // With the on-screen keyboard up there is little room: bring the tab row to the top of the visible area.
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
    setSearching(false);
    setQuery("");
    if (backToTop) {
      (document.activeElement as HTMLElement | null)?.blur();
      cabinetRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }

  const onDial = stationsOn(band).filter((item) => live.has(item.id));
  const categories = CATEGORIES.filter((category) =>
    stationsIn(category.id).some((item) => live.has(item.id)),
  );
  const searchable = STATIONS.filter((item) => live.has(item.id));
  const airStatus = power ? STATUS_LABEL[status] : "Tap power";
  const name = station ? station.name : power ? "Open channel" : "Rock River Dial";
  const meta = station
    ? `${station.call} · ${station.city} · ${station.format}`
    : power
      ? "Noise until the seek locks a station"
      : "Beloit, Rockford, Chicago, Milwaukee, Madison";

  return (
    <section className="safe-top px-3 pt-3 pb-8">
      <div ref={cabinetRef} className="cabinet mx-auto w-full max-w-xl px-3 py-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="wordmark text-xl text-chrome">Rock River</h1>
            <p className="eyebrow mt-1 text-cyan">Millennium · Beloit</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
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
                "College, NPR, Rockford, and the Chicago signals that reach Beloit."}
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

        <div ref={tabsRef} className="tab-row mt-2">
          <div className="cats" role="group" aria-label="Station categories">
            {categories.map((category) => {
              const active = !searching && open === category.id;
              const here = Boolean(power && station?.categories.includes(category.id));
              return (
                <button
                  key={category.id}
                  type="button"
                  className={here && !active ? "cat is-live" : "cat"}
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
          <button
            type="button"
            className="seek search-toggle"
            aria-label={searching ? "Close search" : "Search stations and shows"}
            aria-expanded={searching}
            aria-pressed={searching}
            onClick={() => (searching ? closeSearch(false) : setSearching(true))}
          >
            {searching ? <X size={18} /> : <Search size={18} />}
          </button>
        </div>

        {searching ? (
          <SearchPanel
            query={query}
            onQuery={setQuery}
            stations={searchable}
            heard={heard}
            playingId={power ? (station?.id ?? null) : null}
            onClose={() => closeSearch(false)}
            onStation={(item) => {
              if (item.tape) {
                closeSearch(false);
                setOpen("archive");
                setShelf(item.tape);
                return;
              }
              closeSearch(true);
              onStation(item.id);
            }}
            onShow={(show) => {
              closeSearch(true);
              onStation(show.act, { date: show.date });
            }}
          />
        ) : open ? (
          <StationSheet
            key={open}
            category={open}
            live={live}
            playingId={power ? (station?.id ?? null) : null}
            heard={heard}
            initialShelf={shelf}
            onStation={onStation}
          />
        ) : null}
      </div>
    </section>
  );
}
