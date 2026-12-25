import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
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
import { useKeepFocus } from "@/lib/use-keep-focus";
import { useViewportHeight } from "@/lib/use-viewport-height";
import {
  airLabel,
  formatFreq,
  matchStation,
  quantizeFreq,
  isWebStation,
  stationById,
  stationsOn,
  type Band,
  type Library,
} from "@/lib/stations";
import { CITY_KEY, HOME_KEY, WEB_ARCHIVE_ID, cityById, isCity, type CityId, type PickerId } from "@/lib/cities";
import { cityFromZip, geoPermission, locateCity, type LocateResult } from "@/lib/zip-city";
import { APP_NAME } from "@/lib/app-meta";
import {
  isUserId,
  readUserStations,
  toStation,
  writeUserStations,
  type UserStation,
} from "@/lib/user-stations";
import { CityPicker } from "@/components/city-picker";
import { MyStations } from "@/components/my-stations";
import { VisualizerScreen } from "@/components/watch-chrome";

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
  const mainRef = useRef<HTMLElement>(null);
  const armed = useRef(false);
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
  const [city, setCity] = useState<CityId | null>(null);
  const [home, setHome] = useState<CityId | null>(null);
  const [pickerCity, setPickerCity] = useState<PickerId | null>(null);
  const [library, setLibrary] = useState<Library>("city");
  const [gate, setGate] = useState(false);
  const [locating, setLocating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [homeStamp, setHomeStamp] = useState(0);
  const [zipNote, setZipNote] = useState<string | null>(null);
  const [picking, setPicking] = useState(true);
  const [watch, setWatch] = useState<"radio" | "visual">("radio");
  const [pickSeq, setPickSeq] = useState(0);
  const [mineOpen, setMineOpen] = useState(false);
  const [users, setUsers] = useState<UserStation[]>([]);
  const cityRef = useRef<CityId>("rock-river");
  const libraryRef = useRef<Library>("city");
  const locateGen = useRef(0);
  const stopGesture = useRef<() => void>(() => {});
  const usersRef = useRef<UserStation[]>([]);
  const [cue, setCue] = useState<{ id: string; title: string; artist: string } | null>(null);
  const tapeTitles = useRef<string[]>([]);
  const install = useInstall();
  useKeepFocus(mainRef, picking ? `intro-${pickerCity}` : watch);
  useViewportHeight();

  const dialStation = city ? matchStation(band, freq, city) : null;
  const webStation = webId ? stationById(webId) : undefined;
  const userHit = webId && isUserId(webId) ? users.find((item) => item.id === webId) : undefined;
  const station = userHit ? toStation(userHit) : (webStation ?? dialStation);
  cityRef.current = city ?? home ?? "rock-river";
  libraryRef.current = library;
  usersRef.current = users;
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
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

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
    setUsers(readUserStations());
    const stored = localStorage.getItem(CITY_KEY);
    const saved = isCity(stored) ? stored : null;
    const storedHome = localStorage.getItem(HOME_KEY);
    const savedHome = isCity(storedHome) ? storedHome : null;
    setCity(saved);
    setHome(savedHome);
    setPickerCity(savedHome ?? saved);
    setPicking(true);
    let cancelled = false;
    if (!savedHome) {
      const gen = ++locateGen.current;
      const apply = (found: CityId) => {
        if (cancelled || gen !== locateGen.current) return;
        setLocating(false);
        try {
          localStorage.setItem(HOME_KEY, found);
        } catch {
          /* storage blocked */
        }
        setHome(found);
        setPickerCity(found);
        setGate(false);
        setZipNote(null);
        setHomeStamp((n) => n + 1);
        setToast(`Home set to ${cityById(found).name}`);
      };
      const fail = () => {
        if (cancelled || gen !== locateGen.current) return;
        if (isCity(localStorage.getItem(HOME_KEY))) return;
        setLocating(false);
        setGate(true);
      };
      const take = (result: LocateResult) => {
        if (cancelled || gen !== locateGen.current) return;
        if (isCity(localStorage.getItem(HOME_KEY))) {
          setLocating(false);
          return;
        }
        if (result.city) {
          apply(result.city);
          return;
        }
        if (result.reason === "needs-gesture") {
          setLocating(false);
          const onGesture = (event: Event) => {
            const target = event.target;
            if (target instanceof Element && target.closest(".set-home-locate")) return;
            stopGesture.current();
            if (cancelled || gen !== locateGen.current) return;
            if (isCity(localStorage.getItem(HOME_KEY))) return;
            setLocating(true);
            void locateCity().then((second) => {
              if (cancelled || gen !== locateGen.current) return;
              if (second.city) apply(second.city);
              else fail();
            });
          };
          window.addEventListener("click", onGesture, true);
          window.addEventListener("keydown", onGesture, true);
          stopGesture.current = () => {
            window.removeEventListener("click", onGesture, true);
            window.removeEventListener("keydown", onGesture, true);
          };
          return;
        }
        fail();
      };
      setLocating(true);
      void geoPermission().then((state) => {
        if (cancelled || gen !== locateGen.current) return;
        if (state === "denied") {
          fail();
          return;
        }
        void locateCity().then(take);
      });
    }
    const cached = cachedLive();
    if (cached) {
      liveRef.current = cached;
      setLive(cached);
    } else {
      setLinking(true);
    }
    setReady(true);
    return () => {
      cancelled = true;
      stopGesture.current();
    };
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

  function armAudio(startingStation = false) {
    if (armed.current) return;
    armed.current = true;
    if (!startingStation && !powerRef.current) radio.unlock();
  }

  function tune(nextBand: Band, nextFreq: number, engage: boolean) {
    if (libraryRef.current === "web") return;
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
    const hit = matchStation(nextBand, q, cityRef.current);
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
    armAudio(true);
    tune(band, freq, true);
  }, [band, freq]);

  function saveHome(next: CityId) {
    setHome(next);
    setGate(false);
    setZipNote(null);
    setHomeStamp((n) => n + 1);
    try {
      localStorage.setItem(HOME_KEY, next);
    } catch {
      /* storage blocked */
    }
  }

  function useMyLocation() {
    stopGesture.current();
    const gen = ++locateGen.current;
    setLocating(true);
    setZipNote(null);
    void locateCity().then((result) => {
      if (gen !== locateGen.current) return;
      setLocating(false);
      if (result.city) {
        saveHome(result.city);
        setPickerCity(result.city);
        setToast(`Home set to ${cityById(result.city).name}`);
        return;
      }
      if (result.reason === "needs-gesture") {
        setZipNote("Tap Use my location again to allow it.");
        return;
      }
      setZipNote("Location isn't available. Enter a ZIP.");
      if (!isCity(localStorage.getItem(HOME_KEY))) setGate(true);
    });
  }

  function submitZip(zip: string) {
    const found = cityFromZip(zip);
    if (!found) {
      setZipNote("That zip is outside these cities.");
      return;
    }
    saveHome(found);
    setPickerCity(found);
  }

  function chooseCity(next: PickerId) {
    armAudio(powerRef.current);
    if (next === WEB_ARCHIVE_ID) {
      libraryRef.current = "web";
      setLibrary("web");
      setPicking(false);
      setWatch("radio");
      if (station && !isWebStation(station)) {
        powerRef.current = false;
        lockRef.current = null;
        setWebId(null);
        setPower(false);
        radio.stop();
      }
      return;
    }
    const leavingWeb = libraryRef.current === "web";
    libraryRef.current = "city";
    setLibrary("city");
    const same = city === next;
    cityRef.current = next;
    setCity(next);
    setPicking(false);
    setWatch("radio");
    try {
      localStorage.setItem(CITY_KEY, next);
    } catch {
      /* storage blocked */
    }
    if (same && !leavingWeb) return;
    const anchor = cityById(next).anchor;
    memory.current.fm = anchor.fm;
    memory.current.am = anchor.am;
    tune("fm", anchor.fm, powerRef.current);
  }

  function onStation(id: string, pick?: ShowPick) {
    setMineOpen(false);
    setPickSeq((n) => n + 1);
    if (isUserId(id)) {
      const item = usersRef.current.find((entry) => entry.id === id);
      if (!item) return;
      powerRef.current = true;
      setPower(true);
      setWebId(item.id);
      lockRef.current = item.id;
      setMineOpen(false);
      radio.playUser(item.id, item.stream);
      return;
    }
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
    if (libraryRef.current === "web") return;
    const ordered = stationsOn(band, cityRef.current).filter((item) =>
      liveRef.current.has(item.id),
    );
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
    onSeek: (direction) => {
      if (radio.nudgeTape(direction)) return;
      seekRef.current(direction);
    },
  });

  useEffect(() => {
    const session = navigator as Navigator & { audioSession?: { type: string } };
    if (session.audioSession) session.audioSession.type = "playback";
  }, []);

  return (
    <main
      ref={mainRef}
      tabIndex={-1}
      className="stage"
      data-screen={picking ? "intro" : watch}
    >
      <StageVisualizer reduced={reduced} />
      <div className="stage-scroll">
        {ready && !picking && watch === "radio" ? (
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
              armAudio(powerRef.current);
              if (libraryRef.current === "web") return;
              tune(band, next, false);
              if (!dragging && powerRef.current && !matchStation(band, next, cityRef.current))
                radio.seek(band);
            }}
            onSeek={onSeek}
            onStation={onStation}
            city={city ?? home ?? "rock-river"}
            library={library}
            onCity={() => {
              setPickerCity(libraryRef.current === "web" ? WEB_ARCHIVE_ID : cityRef.current);
              setPicking(true);
            }}
            onMine={() => setMineOpen((open) => !open)}
            onVisualize={() => {
              setMineOpen(false);
              setWatch("visual");
            }}
            pickSeq={pickSeq}
            showSponsor={!mineOpen}
            extras={users.map(toStation)}
          />
        ) : (
          <div className="safe-top" />
        )}
        {mineOpen && city && watch === "radio" ? (
          <div className="mx-auto w-full max-w-xl px-3">
            <MyStations
              city={city}
              stations={users}
              playingId={power ? (station?.id ?? null) : null}
              onClose={() => setMineOpen(false)}
              onPlay={(item) => onStation(item.id)}
              onSave={(item) => {
                const next = [item, ...users.filter((entry) => entry.id !== item.id)].slice(0, 40);
                setUsers(next);
                writeUserStations(next);
              }}
              onDelete={(id) => {
                const next = users.filter((entry) => entry.id !== id);
                setUsers(next);
                writeUserStations(next);
                if (webId === id) {
                  setWebId(null);
                  radio.stop();
                  setPower(false);
                  powerRef.current = false;
                }
              }}
            />
          </div>
        ) : null}
      </div>
      {ready && picking ? (
        <CityPicker
          key={pickerCity ?? "none"}
          initial={pickerCity}
          sponsorCity={city ?? home}
          gated={gate}
          locating={locating}
          zipNote={zipNote}
          toast={toast}
          homeStamp={homeStamp}
          onLaunch={chooseCity}
          onZip={submitZip}
          onLocate={useMyLocation}
          onGesture={() => armAudio(powerRef.current)}
        />
      ) : null}
      {!picking && watch === "visual" ? (
        <VisualizerScreen
          power={power}
          name={station?.name ?? APP_NAME}
          city={city ?? "rock-river"}
          onToggle={onPower}
          onRadio={() => setWatch("radio")}
        />
      ) : null}
      {!picking && watch === "radio" ? (
        <Link to="/about" className="about-corner">
          About
        </Link>
      ) : null}
      {linking ? (
        <LinkDock
          city={city ?? home ?? "rock-river"}
          mark={!picking && watch === "radio"}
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
