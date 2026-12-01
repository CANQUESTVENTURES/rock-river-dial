import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RadioFace } from "@/components/radio-face";
import { LinkDock } from "@/components/link-screen";
import { radio, type AirStatus } from "@/lib/radio-engine";
import { noteHeard, readHeard, type HeardShow } from "@/lib/heard";
import {
  matchStation,
  quantizeFreq,
  stationById,
  STATIONS,
  type Band,
} from "@/lib/stations";

export const Route = createFileRoute("/")({ component: Home });

const STORE_KEY = "rock-river-dial";

function isHex(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}

type Prefs = {
  band: Band;
  freq: number;
  volume: number;
  hiss: boolean;
  topColor: string;
  bottomColor: string;
  lineColor: string;
};

function Home() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const memory = useRef({ fm: 103.1, am: 720 });
  const lockRef = useRef<string | null>(null);
  const powerRef = useRef(false);
  const [power, setPower] = useState(false);
  const [band, setBand] = useState<Band>("fm");
  const [freq, setFreq] = useState(103.1);
  const [volume, setVolume] = useState(0.85);
  const [hiss, setHiss] = useState(false);
  const [topColor, setTopColor] = useState("#ff1493");
  const [bottomColor, setBottomColor] = useState("#7a3dff");
  const [lineColor, setLineColor] = useState("#3de7ff");
  const [status, setStatus] = useState<AirStatus>("off");
  const [ready, setReady] = useState(false);
  const [webId, setWebId] = useState<string | null>(null);
  const [heard, setHeard] = useState<HeardShow[]>([]);
  const [live, setLive] = useState<ReadonlySet<string>>(() => new Set(STATIONS.map((station) => station.id)));
  const [linking, setLinking] = useState(true);
  const liveRef = useRef<ReadonlySet<string>>(live);
  const dialStation = matchStation(band, freq);
  const webStation = webId ? stationById(webId) : undefined;
  const station = webStation?.web ? webStation : dialStation;

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    radio.attach(el);
    radio.onStatus = (next) => setStatus(next);
    return () => {
      radio.onStatus = null;
      radio.detach();
    };
  }, []);

  useEffect(() => {
    radio.setHissReduction(hiss);
  }, [hiss]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const prefs = JSON.parse(raw) as Partial<Prefs>;
        if (prefs.band === "fm" || prefs.band === "am") setBand(prefs.band);
        if (typeof prefs.freq === "number") {
          setFreq(prefs.freq);
          if (prefs.band === "fm" || prefs.band === "am") memory.current[prefs.band] = prefs.freq;
        }
        if (typeof prefs.volume === "number") {
          setVolume(prefs.volume);
          radio.setVolume(prefs.volume);
        }
        if (typeof prefs.hiss === "boolean") {
          setHiss(prefs.hiss);
          radio.setHissReduction(prefs.hiss);
        }
        if (isHex(prefs.topColor)) setTopColor(prefs.topColor);
        if (isHex(prefs.bottomColor)) setBottomColor(prefs.bottomColor);
        if (isHex(prefs.lineColor)) setLineColor(prefs.lineColor);
      }
    } catch {
      /* ignore broken prefs */
    }
    setReady(true);
    setHeard(readHeard());
  }, []);

  useEffect(() => {
    if (!ready) return;
    const prefs: Prefs = { band, freq, volume, hiss, topColor, bottomColor, lineColor };
    localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
  }, [ready, band, freq, volume, hiss, topColor, bottomColor, lineColor]);

  function tune(nextBand: Band, nextFreq: number, engage: boolean) {
    setWebId(null);
    radio.duck(false);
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

  function onPower() {
    if (powerRef.current) {
      powerRef.current = false;
      lockRef.current = null;
      setWebId(null);
      setPower(false);
      radio.stop();
      return;
    }
    tune(band, freq, true);
  }

  function onStation(id: string, pick?: { date?: string; year?: number; month?: number }) {
    const next = stationById(id);
    if (!next) return;
    if (next.scan) {
      powerRef.current = true;
      setPower(true);
      setWebId(next.id);
      lockRef.current = next.id;
      radio.unlock();
      radio.duck(true);
      return;
    }
    radio.duck(false);
    if (next.tape) {
      powerRef.current = true;
      setPower(true);
      setWebId(next.id);
      lockRef.current = next.id;
      radio.unlock();
      const params = new URLSearchParams({ act: next.tape });
      if (pick?.date) params.set("date", pick.date);
      else if (pick?.year) {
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
            title?: string;
            artist?: string;
          };
          if (!body.token || !body.count) throw new Error("down");
          radio.playTape(body.token, body.count, next.id);
          if (body.date && body.title) {
            setHeard(
              noteHeard({
                act: next.tape!,
                date: body.date,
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
    setWebId(null);
    tune(next.band, next.freq, true);
  }

  function openDial(ids: string[]) {
    const next = new Set(ids);
    liveRef.current = next;
    setLive(next);
    window.setTimeout(() => setLinking(false), 1600);
  }

  return (
    <main className="relative h-dvh overflow-hidden bg-void text-chrome">
      <div className="pointer-events-none relative z-10 h-dvh overflow-hidden">
        <div className={`pointer-events-auto h-dvh overflow-y-auto ${linking ? "pb-28" : ""}`}>
          <RadioFace
            power={power}
            hiss={hiss}
            onHiss={() => setHiss((value) => !value)}
            band={band}
            freq={freq}
            status={status}
            station={station}
            live={live}
            onPower={onPower}
            onBand={(next) => {
              memory.current[band] = freq;
              tune(next, memory.current[next], false);
            }}
            onFreq={(next, dragging) => {
              tune(band, next, false);
              if (!dragging && powerRef.current && !matchStation(band, next)) {
                radio.seek(band);
              }
            }}
            onStation={onStation}
            heard={heard}
          />
        </div>
      </div>
      {linking ? <LinkDock onReady={openDial} /> : null}
      <p className="sr-only" aria-live="polite">
        {power ? `${station?.name ?? "Static"} ${status}` : "Radio off"}
      </p>
      <audio ref={audioRef} playsInline preload="none" className="hidden" />
    </main>
  );
}
