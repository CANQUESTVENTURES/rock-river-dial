import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RadioFace } from "@/components/radio-face";
import { LinkDock } from "@/components/link-screen";
import { StageVisualizer } from "@/components/visualizer";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import type { ShowPick } from "@/lib/show-pick";
import { radio, type AirStatus } from "@/lib/radio-engine";
import { noteHeard, readHeard, type HeardShow } from "@/lib/heard";
import { cachedLive, seedLive } from "@/lib/health";
import { useMediaSession } from "@/lib/media-session";
import { useNowPlaying } from "@/lib/use-now-playing";
import { useInstall } from "@/lib/use-install";
import { useViewportHeight } from "@/lib/use-viewport-height";
import {
  airLabel,
  formatFreq,
  matchStation,
  quantizeFreq,
  stationById,
  stationsOn,
  type Band,
} from "@/lib/stations";

export const Route = createFileRoute("/")({ component: Home });

const STORE_KEY = "rock-river-dial";

type Prefs = { band: Band; freq: number; volume: number; hiss: boolean };

function readPrefs(): Partial<Prefs> {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}") as Partial<Prefs>;
  } catch {
    return {};
  }
}

function Home() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const memory = useRef({ fm: 103.1, am: 720 });
  const lockRef = useRef<string | null>(null);
  const powerRef = useRef(false);
  const liveRef = useRef<ReadonlySet<string>>(seedLive());
  const reduced = useReducedMotion();
  const [power, setPower] = useState(false);
  const [band, setBand] = useState<Band>("fm");
  const [freq, setFreq] = useState(103.1);
  const [volume, setVolume] = useState(0.85);
  const [hiss, setHiss] = useState(false);
  const [status, setStatus] = useState<AirStatus>("off");
  const [ready, setReady] = useState(false);
  const [webId, setWebId] = useState<string | null>(null);
  const [heard, setHeard] = useState<HeardShow[]>([]);
  const [live, setLive] = useState<ReadonlySet<string>>(seedLive);
  const [linking, setLinking] = useState(false);
  const [cue, setCue] = useState<{ id: string; title: string; artist: string } | null>(null);
  const tapeTitles = useRef<string[]>([]);
  const install = useInstall();
  useViewportHeight();

  const dialStation = matchStation(band, freq);
  const webStation = webId ? stationById(webId) : undefined;
  const station = webStation ?? dialStation;
  const polled = useNowPlaying(power && station ? station.id : null);
  // A picked show already knows its own title; the cue lookup only has to cover live stations.
  const now = station?.tape && cue?.id === station.id ? cue : polled;

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    radio.attach(el);
    radio.onStatus = setStatus;
    radio.onTrack = (index) => {
      const title = tapeTitles.current[index];
      if (title) setCue((current) => (current ? { ...current, title } : current));
    };
    return () => {
      radio.onStatus = null;
      radio.onTrack = null;
      radio.detach();
    };
  }, []);

  useEffect(() => {
    radio.setHissReduction(hiss);
  }, [hiss]);

  useEffect(() => {
    radio.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    const prefs = readPrefs();
    if (prefs.band === "fm" || prefs.band === "am") setBand(prefs.band);
    if (typeof prefs.freq === "number") {
      setFreq(prefs.freq);
      if (prefs.band === "fm" || prefs.band === "am") memory.current[prefs.band] = prefs.freq;
    }
    if (typeof prefs.volume === "number") setVolume(Math.min(1, Math.max(0, prefs.volume)));
    if (typeof prefs.hiss === "boolean") setHiss(prefs.hiss);
    setHeard(readHeard());
    const cached = cachedLive();
    if (cached) {
      liveRef.current = cached;
      setLive(cached);
    } else {
      setLinking(true);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const prefs: Prefs = { band, freq, volume, hiss };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
    } catch {
      /* storage blocked */
    }
  }, [ready, band, freq, volume, hiss]);

  function tune(nextBand: Band, nextFreq: number, engage: boolean) {
    setWebId(null);
    const q = quantizeFreq(nextBand, nextFreq);
    memory.current[nextBand] = q;
    setBand(nextBand);
    setFreq(q);
    if (!powerRef.current && !engage) return;
    if (engage) {
      powerRef.current = true;
      setPower(true);
    }
    const hit = matchStation(nextBand, q);
    const liveHit = hit && liveRef.current.has(hit.id) ? hit : null;
    if (liveHit) {
      if (lockRef.current !== liveHit.id || radio.status === "lost" || radio.status === "off") {
        lockRef.current = liveHit.id;
        radio.play(liveHit.id);
      }
    } else if (lockRef.current !== null || radio.status !== "static") {
      lockRef.current = null;
      radio.seek(nextBand);
    }
  }

  const onPower = useCallback(() => {
    if (powerRef.current) {
      powerRef.current = false;
      lockRef.current = null;
      setWebId(null);
      setPower(false);
      radio.stop();
      return;
    }
    tune(band, freq, true);
  }, [band, freq]);

  function onStation(id: string, pick?: ShowPick) {
    const next = stationById(id);
    if (!next) return;
    if (next.tape) {
      powerRef.current = true;
      setPower(true);
      setWebId(next.id);
      lockRef.current = next.id;
      radio.unlock();
      const params = new URLSearchParams({ act: next.tape });
      if (pick?.ref) params.set("ref", pick.ref);
      else if (pick?.date) params.set("date", pick.date);
      else if (pick?.year !== undefined) {
        params.set("year", String(pick.year));
        if (pick.month) params.set("month", String(pick.month));
      }
      void (async () => {
        try {
          const res = await fetch(`/api/pick?${params}`);
          if (!res.ok) throw new Error("down");
          const body = (await res.json()) as {
            token?: string;
            count?: number;
            date?: string;
            ref?: string;
            titles?: string[];
            title?: string;
            artist?: string;
          };
          if (!body.token || !body.count) throw new Error("down");
          tapeTitles.current = body.titles ?? [];
          radio.playTape(body.token, body.count, next.id);
          if (body.title) setCue({ id: next.id, title: body.title, artist: body.artist ?? "" });
          if (body.title) {
            setHeard(
              noteHeard({
                act: next.tape!,
                date: body.date ?? "",
                ref: body.ref,
                title: body.title,
                artist: body.artist ?? "",
              }),
            );
          }
        } catch {
          radio.unavailable();
        }
      })();
      return;
    }
    if (next.web) {
      powerRef.current = true;
      setPower(true);
      setWebId(next.id);
      lockRef.current = next.id;
      radio.play(next.id);
      return;
    }
    tune(next.band, next.freq, true);
  }

  function onSeek(direction: -1 | 1) {
    const ordered = stationsOn(band).filter((item) => liveRef.current.has(item.id));
    if (ordered.length === 0) return;
    const index = station ? ordered.findIndex((item) => item.id === station.id) : -1;
    if (index >= 0) {
      const next = ordered[(index + direction + ordered.length) % ordered.length]!;
      tune(band, next.freq, false);
      return;
    }
    const next =
      direction > 0
        ? ordered.find((item) => item.freq > freq)
        : ordered.reduce<(typeof ordered)[number] | undefined>(
            (hit, item) => (item.freq < freq ? item : hit),
            undefined,
          );
    tune(band, (next ?? ordered[direction > 0 ? 0 : ordered.length - 1]!).freq, false);
  }

  const seekRef = useRef(onSeek);
  seekRef.current = onSeek;

  useMediaSession({
    power,
    station,
    label: station ? airLabel(station) : `${formatFreq(band, freq)} ${band.toUpperCase()}`,
    now,
    onPlay: () => {
      if (!powerRef.current) onPower();
    },
    onPause: () => {
      if (powerRef.current) onPower();
    },
    onSeek: (direction) => seekRef.current(direction),
  });

  return (
    <main className="stage">
      <StageVisualizer reduced={reduced} />
      <div className="stage-scroll">
        <RadioFace
          power={power}
          hiss={hiss}
          volume={volume}
          band={band}
          freq={freq}
          status={status}
          station={station}
          live={live}
          heard={heard}
          now={now}
          onInstall={install}
          onPower={onPower}
          onHiss={() => setHiss((value) => !value)}
          onVolume={setVolume}
          onBand={(next) => {
            memory.current[band] = freq;
            tune(next, memory.current[next], false);
          }}
          onFreq={(next, dragging) => {
            tune(band, next, false);
            if (!dragging && powerRef.current && !matchStation(band, next)) radio.seek(band);
          }}
          onSeek={onSeek}
          onStation={onStation}
        />
      </div>
      {linking ? (
        <LinkDock
          onReady={(up) => {
            liveRef.current = up;
            setLive(up);
            window.setTimeout(() => setLinking(false), 1400);
          }}
        />
      ) : null}
      <p className="sr-only" aria-live="polite">
        {power ? `${station?.name ?? "Static"} ${status}` : "Radio off"}
      </p>
      <audio ref={audioRef} playsInline preload="none" className="hidden" />
    </main>
  );
}
