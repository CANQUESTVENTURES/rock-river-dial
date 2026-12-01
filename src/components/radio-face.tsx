import { useEffect, useRef, useState } from "react";
import { AudioLines, ChevronLeft, ChevronRight, Power } from "lucide-react";
import {
  bandLimits,
  CATEGORIES,
  formatFreq,
  freqToRatio,
  airLabel,
  PLACES,
  ratioToFreq,
  stationsIn,
  stationsOn,
  type Band,
  type CategoryId,
  type Station,
} from "@/lib/stations";
import { radio, type AirStatus } from "@/lib/radio-engine";
import type { HeardShow } from "@/lib/heard";
import type { TapeAct } from "@/lib/tapes";

const scanCache = new Map<string, string>();

function prefetchScan(feed: string): Promise<string | null> {
  const hit = scanCache.get(feed);
  if (hit) return Promise.resolve(hit);
  return fetch(`/api/scan?feed=${encodeURIComponent(feed)}`)
    .then(async (res) => {
      if (!res.ok) return null;
      const body = (await res.json()) as { url?: string };
      if (!body.url) return null;
      scanCache.set(feed, body.url);
      return body.url;
    })
    .catch(() => null);
}

type ScanPhase = "idle" | "wait" | "ready" | "live" | "down";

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
  onHiss: () => void;
  band: Band;
  freq: number;
  status: AirStatus;
  station: Station | null;
  onPower: () => void;
  onBand: (band: Band) => void;
  onFreq: (freq: number, dragging: boolean) => void;
  onStation: (id: string, pick?: { date?: string; year?: number; month?: number }) => void;
  heard: HeardShow[];
  live: ReadonlySet<string>;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const ACT_NAME: Record<TapeAct, string> = {
  phc: "Prairie Home",
  phish: "Phish",
  dead: "Grateful Dead",
};

function ShowBrowser({
  act,
  heard,
  onPlay,
}: {
  act: TapeAct;
  heard: HeardShow[];
  onPlay: (pick?: { date?: string; year?: number; month?: number }) => void;
}) {
  const [year, setYear] = useState<number | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const [years, setYears] = useState<number[]>([]);
  const [shows, setShows] = useState<{ date: string; label: string }[]>([]);
  const [down, setDown] = useState(false);
  const mine = heard.filter((item) => item.act === act);
  const months = [...new Set(shows.map((show) => Number(show.date.slice(5, 7))))].sort((a, b) => a - b);
  const monthShows = month ? shows.filter((show) => Number(show.date.slice(5, 7)) === month) : [];
  const heardDates = new Set(mine.map((item) => item.date));
  const heardYears = new Set(mine.map((item) => Number(item.date.slice(0, 4))));
  const heardMonths = new Set(
    mine.filter((item) => !year || Number(item.date.slice(0, 4)) === year).map((item) => Number(item.date.slice(5, 7))),
  );

  useEffect(() => {
    let dead = false;
    setDown(false);
    fetch(`/api/shows?act=${act}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("down");
        return (await res.json()) as { years?: number[] };
      })
      .then((body) => {
        if (!dead) setYears(body.years ?? []);
      })
      .catch(() => {
        if (!dead) setDown(true);
      });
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
    fetch(`/api/shows?act=${act}&year=${year}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("down");
        return (await res.json()) as { shows?: { date: string; label: string }[] };
      })
      .then((body) => {
        if (!dead) setShows(body.shows ?? []);
      })
      .catch(() => {
        if (!dead) setDown(true);
      });
    return () => {
      dead = true;
    };
  }, [act, year]);

  const shuffleLabel = month ? `Shuffle ${MONTHS[month - 1]}` : year ? `Shuffle ${year}` : "Shuffle";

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
        <div className="show-list" role="listbox" aria-label="Shows">
          {monthShows.map((show) => (
            <button
              key={show.date}
              type="button"
              className="station-pick"
              data-heard={heardDates.has(show.date) ? "1" : undefined}
              onClick={() => onPlay({ date: show.date })}
            >
              <span className="truncate text-sm">{show.label}</span>
              <span className="eyebrow shrink-0 text-cyan">{heardDates.has(show.date) ? "Heard" : show.date.slice(8)}</span>
            </button>
          ))}
        </div>
      ) : null}
      {mine.length > 0 ? (
        <div className="show-list" role="list" aria-label={`${ACT_NAME[act]} heard`}>
          <p className="eyebrow text-magenta">Heard · tap again</p>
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
      {down ? <p className="scan-note">That list did not answer. Shuffle still tries a show.</p> : null}
    </div>
  );
}

function ticks(band: Band) {
  const { min, max } = bandLimits(band);
  const marks: { ratio: number; label?: string }[] = [];
  if (band === "fm") {
    for (let f = 88; f <= 108; f += 1) {
      marks.push({ ratio: (f - min) / (max - min), label: f % 4 === 0 ? String(f) : undefined });
    }
  } else {
    for (let f = 600; f <= 1600; f += 100) {
      marks.push({
        ratio: (f - min) / (max - min),
        label: f % 300 === 0 ? String(f) : undefined,
      });
    }
  }
  return marks;
}

function PlaceRow({
  category,
  place,
  onPlace,
}: {
  category: keyof typeof PLACES;
  place: string | null;
  onPlace: (id: string) => void;
}) {
  return (
    <div className="place-row">
      {PLACES[category].map((item) => (
        <button
          key={item.id}
          type="button"
          className="place-chip"
          aria-pressed={place === item.id}
          onClick={() => onPlace(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function RadioFace({
  power,
  hiss,
  onHiss,
  band,
  freq,
  status,
  station,
  onPower,
  onBand,
  onFreq,
  onStation,
  heard,
  live,
}: Props) {
  const dialRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef(false);
  const barsRef = useRef<HTMLDivElement>(null);
  const scanAudioRef = useRef<HTMLAudioElement>(null);
  const hlsRef = useRef<{ destroy: () => void } | null>(null);
  const wantFeed = useRef("");
  const [open, setOpen] = useState<CategoryId | null>(null);
  const [place, setPlace] = useState<string | null>(null);
  const [shelf, setShelf] = useState<TapeAct | null>(null);
  const [scanPhase, setScanPhase] = useState<ScanPhase>("idle");
  const [now, setNow] = useState<{ title: string; artist: string } | null>(null);
  const ratio = freqToRatio(band, freq);
  const marks = ticks(band);
  const list = stationsOn(band).filter((item) => live.has(item.id));
  const grouped = open === "world" || open === "pods";
  const picks = open
    ? stationsIn(open)
        .filter((item) => live.has(item.id))
        .filter((item) => !grouped || item.place === place)
        .slice()
        .sort((a, b) => Number(Boolean(b.tape)) - Number(Boolean(a.tape)))
    : [];

  useEffect(() => {
    if (open !== "scanner") return;
    for (const item of stationsIn("scanner")) {
      if (item.scan && live.has(item.id)) void prefetchScan(item.scan);
    }
  }, [open, live]);

  useEffect(() => {
    if (power && station?.scan) {
      radio.duck(true);
      return;
    }
    wantFeed.current = "";
    hlsRef.current?.destroy();
    hlsRef.current = null;
    const audio = scanAudioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
    }
    setScanPhase("idle");
    radio.duck(false);
  }, [power, station?.scan]);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const root = barsRef.current;
      if (!root || document.hidden) return;
      const level = radio.level();
      const cells = root.children;
      const n = cells.length;
      for (let i = 0; i < n; i++) {
        const el = cells[i] as HTMLElement;
        const need = (i + 1) / n;
        const fill = Math.min(1, level / Math.max(0.12, need * 0.72));
        el.style.transform = `scaleY(${fill})`;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (!power || !station) {
      setNow(null);
      return;
    }
    const id = station.id;
    setNow(null);
    const ctrl = new AbortController();
    let timer = 0;
    const pull = async () => {
      try {
        const res = await fetch(`/api/now?id=${encodeURIComponent(id)}`, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { title?: string; artist?: string };
        if (data.title) setNow({ title: data.title, artist: data.artist ?? "" });
      } catch {
        /* station changed or the cue request failed */
      }
    };
    void pull();
    const soon = window.setTimeout(() => void pull(), 2500);
    timer = window.setInterval(() => void pull(), 12000);
    return () => {
      ctrl.abort();
      window.clearTimeout(soon);
      window.clearInterval(timer);
    };
  }, [power, station?.id]);

  function freqFromClient(clientX: number) {
    const rect = dialRef.current?.getBoundingClientRect();
    if (!rect) return freq;
    return ratioToFreq(band, (clientX - rect.left) / rect.width);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    dragRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    onFreq(freqFromClient(event.clientX), true);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    onFreq(freqFromClient(event.clientX), true);
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    dragRef.current = false;
    onFreq(freqFromClient(event.clientX), false);
  }

  function seek(direction: -1 | 1) {
    const ordered = list;
    if (ordered.length === 0) return;
    const index = station ? ordered.findIndex((item) => item.id === station.id) : -1;
    if (index >= 0) {
      onFreq(ordered[(index + direction + ordered.length) % ordered.length]!.freq, false);
      return;
    }
    const next =
      direction > 0
        ? ordered.find((item) => item.freq > freq)
        : ordered.reduce<Station | undefined>((hit, item) => (item.freq < freq ? item : hit), undefined);
    onFreq((next ?? ordered[direction > 0 ? 0 : ordered.length - 1])!.freq, false);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const { step } = bandLimits(band);
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      onFreq(ratioToFreq(band, freqToRatio(band, freq + step)), false);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      onFreq(ratioToFreq(band, freqToRatio(band, freq - step)), false);
    }
  }

  function pickCategory(category: CategoryId, active: boolean) {
    setPlace(null);
    setShelf(null);
    setOpen(active ? null : category);
  }

  function stopScanAudio() {
    wantFeed.current = "";
    hlsRef.current?.destroy();
    hlsRef.current = null;
    const audio = scanAudioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
    }
  }

  function playFeed(feed: string, url: string) {
    const audio = scanAudioRef.current;
    if (!audio || wantFeed.current !== feed) return;
    hlsRef.current?.destroy();
    hlsRef.current = null;
    if (audio.canPlayType("application/vnd.apple.mpegurl")) {
      audio.src = url;
      void audio.play().then(() => setScanPhase("live")).catch(() => setScanPhase("ready"));
      return;
    }
    void import("hls.js").then(async ({ default: Hls }) => {
      if (wantFeed.current !== feed || !scanAudioRef.current) return;
      if (!Hls.isSupported()) {
        setScanPhase("down");
        return;
      }
      const hls = new Hls();
      hls.loadSource(url);
      hls.attachMedia(scanAudioRef.current);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          scanCache.delete(feed);
          setScanPhase("down");
        }
      });
      hlsRef.current = hls;
      try {
        await scanAudioRef.current.play();
        if (wantFeed.current === feed) setScanPhase("live");
      } catch {
        if (wantFeed.current === feed) setScanPhase("ready");
      }
    });
  }

  function pickScan(item: Station) {
    const feed = item.scan;
    if (!feed) return;
    wantFeed.current = feed;
    onStation(item.id);
    const cached = scanCache.get(feed);
    if (cached) {
      playFeed(feed, cached);
      return;
    }
    setScanPhase("wait");
    void prefetchScan(feed).then((url) => {
      if (wantFeed.current !== feed) return;
      if (!url) {
        setScanPhase("down");
        return;
      }
      playFeed(feed, url);
    });
  }

  function pickAir(id: string, pick?: { date?: string; year?: number; month?: number }) {
    stopScanAudio();
    setScanPhase("idle");
    onStation(id, pick);
  }

  function listenAgain() {
    if (!station?.scan) return;
    scanCache.delete(station.scan);
    pickScan(station);
  }

  const airStatus = !power
    ? "Off"
    : station?.scan
      ? scanPhase === "live"
        ? "Dispatch"
        : scanPhase === "down"
          ? "No carrier"
          : scanPhase === "ready"
            ? "Ready"
            : "Linking"
      : STATUS_LABEL[status];

  const heardHere = heard.filter((item) => picks.some((station) => station.tape === item.act));

  const stationList = open ? (
    <div className="station-sheet" role="listbox" aria-label={`${open} stations`}>
      {open === "world" || open === "pods" ? (
        <PlaceRow
          category={open}
          place={place}
          onPlace={(id) => setPlace(place === id ? null : id)}
        />
      ) : null}
      {open === "scanner" ? (
        <p className="scan-note">
          Rockton, Roscoe, and Beloit, then the five US cities with the highest 2024 violent-crime rates.
        </p>
      ) : null}
      {open && picks.length === 0 && (!grouped || place) ? (
        <p className="scan-note">Nothing answering on this band.</p>
      ) : null}
      {heardHere.length > 0 ? (
        <div className="heard-strip" role="list" aria-label="Heard shows">
          <p className="eyebrow text-magenta">Heard</p>
          <div className="year-row">
            {heardHere.slice(0, 12).map((item) => (
              <button
                key={`${item.act}-${item.date}`}
                type="button"
                className="place-chip heard-chip"
                onClick={() => {
                  setShelf(item.act);
                  pickAir(item.act, { date: item.date });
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
          role="option"
          className="station-pick"
          aria-selected={power && station?.id === item.id}
          aria-expanded={item.tape ? shelf === item.tape : undefined}
          onClick={() => {
            if (item.tape) {
              setShelf((current) => (current === item.tape ? null : item.tape!));
              return;
            }
            setShelf(null);
            if (item.scan) pickScan(item);
            else pickAir(item.id);
          }}
        >
          <span className="truncate font-display text-sm tracking-wide">{item.name}</span>
          <span className="eyebrow shrink-0 text-cyan">{item.tape ? "Shows" : airLabel(item)}</span>
        </button>
      ))}
      {shelf && picks.some((item) => item.tape === shelf) ? (
        <ShowBrowser key={shelf} act={shelf} heard={heard} onPlay={(pick) => pickAir(shelf, pick)} />
      ) : null}
      {power && station?.scan && (scanPhase === "ready" || scanPhase === "down") ? (
        <button type="button" className="scan-listen" onClick={listenAgain}>
          {scanPhase === "down" ? "Try again" : "Listen"}
        </button>
      ) : null}
    </div>
  ) : null;

  return (
    <section className="safe-top px-3 pt-3 pb-6">
      <div className="cabinet mx-auto w-full max-w-xl px-3 py-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="wordmark text-xl text-chrome">Rock River</h1>
            <p className="eyebrow mt-1 text-cyan">Millennium · Beloit</p>
          </div>
          <div className="head-controls flex shrink-0 items-center gap-2">
            <button
              type="button"
              className="power grid place-items-center"
              aria-pressed={hiss}
              aria-label={hiss ? "Hiss reduction on" : "Hiss reduction off"}
              onClick={onHiss}
            >
              <AudioLines size={16} strokeWidth={2.25} />
            </button>
            <button
              type="button"
              className="power grid place-items-center"
              aria-pressed={power}
              aria-label={power ? "Power off" : "Power on"}
              onClick={onPower}
            >
              <Power size={16} strokeWidth={2.25} />
            </button>
          </div>
        </div>

        <div
              ref={dialRef}
              className="dial mt-3 touch-none"
              role="slider"
              tabIndex={0}
              aria-label={band === "fm" ? "FM tuner" : "AM tuner"}
              aria-valuemin={bandLimits(band).min}
              aria-valuemax={bandLimits(band).max}
              aria-valuenow={freq}
              aria-valuetext={`${formatFreq(band, freq)} ${band.toUpperCase()}`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={onKeyDown}
            >
              <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-between">
                <span className="eyebrow text-cyan-deep">{band === "fm" ? "FM MHz" : "AM kHz"}</span>
                <span className="eyebrow text-cyan-deep">Slide to seek</span>
              </div>
              <div className="absolute inset-x-2 bottom-6 top-9">
                {marks.map((mark) => (
                  <span
                    key={mark.ratio}
                    className="absolute bottom-0 top-0 w-px bg-cyan-deep/50"
                    style={{ left: `${mark.ratio * 100}%`, opacity: mark.label ? 0.9 : 0.45 }}
                  />
                ))}
                {list.map((item) => (
                  <span
                    key={item.id}
                    className={`absolute top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full ${
                      station?.id === item.id ? "bg-magenta" : "bg-cyan-deep"
                    }`}
                    style={{ left: `${freqToRatio(band, item.freq) * 100}%` }}
                  />
                ))}
                <div className="needle" style={{ left: `${ratio * 100}%` }}>
                  <span className="needle-head" />
                </div>
              </div>
              <div className="pointer-events-none absolute inset-x-3 bottom-1.5 flex justify-between font-display text-xs text-cyan">
                {marks
                  .filter((mark) => mark.label)
                  .map((mark) => (
                    <span key={mark.label}>{mark.label}</span>
                  ))}
              </div>
              <div className="dial-glass" />
            </div>

            <div className="mt-3 grid grid-cols-[auto_1fr] items-center gap-3">
              <div className={`led px-3 py-2 ${status === "tuning" ? "is-tuning" : ""}`}>
                <div className="font-mono text-3xl leading-none tabular-nums">
                  {power ? formatFreq(band, freq) : "----"}
                </div>
                <div className="eyebrow mt-1 text-magenta">{airStatus}</div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-display text-lg leading-none tracking-wide text-chrome">
                    {station ? station.name : "Open channel"}
                  </p>
                  <div ref={barsRef} className="meter shrink-0" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
                <p className="mt-1 truncate text-sm text-steel">
                  {station
                    ? `${station.call} · ${station.city} · ${station.format}`
                    : "Noise until the seek locks a station"}
                </p>
                <p className="detail-line mt-1 line-clamp-2 text-xs leading-snug text-cyan-deep">
                  {station?.detail ?? "College, NPR, Rockford, and the Chicago signals that reach Beloit."}
                </p>
              </div>
            </div>

        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="band-switch w-28 shrink-0" role="group" aria-label="Band">
            {(["fm", "am"] as const).map((item) => (
              <button key={item} type="button" aria-pressed={band === item} onClick={() => onBand(item)}>
                {item.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-2" role="group" aria-label="Seek">
            <button type="button" className="seek" aria-label="Seek down" onClick={() => seek(-1)}>
              <ChevronLeft size={18} />
            </button>
            <span className="eyebrow text-steel">Seek</span>
            <button type="button" className="seek" aria-label="Seek up" onClick={() => seek(1)}>
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="cats mt-3" role="group" aria-label="Station categories">
          {CATEGORIES.map((category) => {
            const active = open === category.id;
            const live = Boolean(power && station?.categories.includes(category.id));
            return (
              <button
                key={category.id}
                type="button"
                className={live && !active ? "cat is-live" : "cat"}
                aria-expanded={active}
                aria-pressed={active}
                onClick={() => pickCategory(category.id, active)}
              >
                {category.label}
              </button>
            );
          })}
        </div>
        {stationList}
        <audio ref={scanAudioRef} className="pointer-events-none absolute h-0 w-0 opacity-0" preload="none" />
        <p className="now-play" aria-live="polite">
          {power && now?.title ? (
            <>
              <span className="eyebrow shrink-0 text-cyan">Now</span>
              <span className="now-title truncate">{now.title}</span>
              {now.artist ? <span className="now-artist truncate">{now.artist}</span> : null}
            </>
          ) : null}
        </p>
      </div>
    </section>
  );
}
