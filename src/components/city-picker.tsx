import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CITIES, PICKER, WEB_ARCHIVE_ID, cityById, type CityId, type PickerId } from "@/lib/cities";
import { APP_NAME } from "@/lib/app-meta";
import { AdSlot } from "@/components/sponsor-slots";
import { cityAd } from "@/lib/city-ads";
import { useDialogFocus } from "@/lib/use-dialog-focus";
import { radio } from "@/lib/radio-engine";

function wrap(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function gap(a: number, b: number): number {
  const d = Math.abs(wrap(a) - wrap(b));
  return Math.min(d, 360 - d);
}

/** Closest of the six label angles. Nothing between them, including 12 and 6 o'clock, is a rest. */
function nearest(deg: number, angles: number[]): number {
  let best = 0;
  let bestGap = 360;
  angles.forEach((angle, index) => {
    const distance = gap(deg, angle);
    if (distance < bestGap) {
      bestGap = distance;
      best = index;
    }
  });
  return best;
}

function stepClockwise(index: number, angles: number[], direction: 1 | -1): number {
  const here = angles[index] ?? 0;
  let best = index;
  let bestDelta = 360;
  angles.forEach((angle, item) => {
    if (item === index) return;
    const delta = direction > 0 ? wrap(angle - here) : wrap(here - angle);
    if (delta > 0 && delta < bestDelta) {
      bestDelta = delta;
      best = item;
    }
  });
  return best;
}

/** Click and a short buzz. The click plays only when audio is already running. */
function playDetent() {
  radio.tick();
  try {
    navigator.vibrate?.(10);
  } catch {
    /* this phone doesn't vibrate */
  }
}

type DialProps = {
  index: number;
  angles: number[];
  locked: boolean;
  dialRef: (node: HTMLDivElement | null) => void;
  onPreview: (index: number) => void;
  onGesture: () => void;
  onLaunch: () => void;
};

/** A real knob. The needle follows the finger, then rests on a city. */
function CityDial({ index, angles, locked, dialRef, onPreview, onGesture, onLaunch }: DialProps) {
  const ref = useRef<HTMLDivElement>(null);
  const setRef = (node: HTMLDivElement | null) => {
    ref.current = node;
    dialRef(node);
  };
  const drag = useRef<{
    x: number;
    y: number;
    last: number;
    moved: boolean;
    fromLaunch: boolean;
  } | null>(null);
  const suppressLaunch = useRef(false);
  const launchedFromPointer = useRef(false);
  const [turn, setTurn] = useState<number | null>(null);
  const anglesRef = useRef(angles);
  const indexRef = useRef(index);
  const lockedRef = useRef(locked);
  const onPreviewRef = useRef(onPreview);
  const onDetentRef = useRef(playDetent);
  anglesRef.current = angles;
  indexRef.current = index;
  lockedRef.current = locked;
  onPreviewRef.current = onPreview;

  function degAt(clientX: number, clientY: number): number {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return 0;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    return wrap((Math.atan2(dy, dx) * 180) / Math.PI + 90);
  }

  function sweep(from: number, to: number) {
    const list = anglesRef.current;
    if (list.length !== PICKER.length) return;
    let delta = to - from;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    if (Math.abs(delta) < 0.35) return;
    const dir = delta > 0 ? 1 : -1;
    const distance = Math.abs(delta);
    const hits: { i: number; ahead: number }[] = [];
    list.forEach((angle, item) => {
      const ahead = dir > 0 ? wrap(angle - from) : wrap(from - angle);
      if (ahead > 0.5 && ahead <= distance + 0.15) hits.push({ i: item, ahead });
    });
    hits.sort((a, b) => a.ahead - b.ahead);
    for (const hit of hits) {
      if (hit.i === indexRef.current) continue;
      indexRef.current = hit.i;
      onPreviewRef.current(hit.i);
      onDetentRef.current();
    }
  }

  function settle(clientX: number, clientY: number) {
    const list = anglesRef.current;
    if (list.length !== PICKER.length) return;
    const angle = degAt(clientX, clientY);
    const state = drag.current;
    if (state) sweep(state.last, angle);
    const hit = nearest(angle, list);
    if (hit !== indexRef.current) {
      indexRef.current = hit;
      onPreviewRef.current(hit);
      onDetentRef.current();
    }
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (lockedRef.current) return;
    if (event.button !== 0) return;
    onGesture();
    const fromLaunch = Boolean((event.target as HTMLElement).closest("button"));
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      last: degAt(event.clientX, event.clientY),
      moved: false,
      fromLaunch,
    };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || lockedRef.current) return;
    if (!state.moved && Math.hypot(event.clientX - state.x, event.clientY - state.y) <= 8) return;
    if (!state.moved) {
      state.moved = true;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* Move events still update the city while the pointer stays on the dial. */
      }
    }
    const angle = degAt(event.clientX, event.clientY);
    sweep(state.last, angle);
    state.last = angle;
    setTurn(angle);
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state) return;
    if (state.moved) {
      settle(event.clientX, event.clientY);
      if (state.fromLaunch) {
        suppressLaunch.current = true;
        window.setTimeout(() => {
          suppressLaunch.current = false;
        }, 0);
      }
    } else if (state.fromLaunch) {
      launchedFromPointer.current = true;
      onLaunch();
    }
    drag.current = null;
    setTurn(null);
  }

  function onPointerCancel() {
    const state = drag.current;
    if (state?.moved && anglesRef.current.length === PICKER.length) {
      const hit = nearest(state.last, anglesRef.current);
      if (hit !== indexRef.current) {
        indexRef.current = hit;
        onPreviewRef.current(hit);
        onDetentRef.current();
      }
    }
    drag.current = null;
    setTurn(null);
  }

  function onLaunchClick(event: React.MouseEvent<HTMLButtonElement>) {
    if (launchedFromPointer.current) {
      launchedFromPointer.current = false;
      event.preventDefault();
      return;
    }
    if (suppressLaunch.current) {
      suppressLaunch.current = false;
      event.preventDefault();
      return;
    }
    onLaunch();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (lockedRef.current || anglesRef.current.length !== PICKER.length) return;
    let direction: 1 | -1 | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") direction = 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") direction = -1;
    if (!direction) return;
    event.preventDefault();
    const next = stepClockwise(indexRef.current, anglesRef.current, direction);
    if (next === indexRef.current) return;
    indexRef.current = next;
    onGesture();
    onPreview(next);
    playDetent();
  }

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let pending = 0;
    const onWheel = (event: WheelEvent) => {
      if (lockedRef.current || anglesRef.current.length !== PICKER.length) return;
      event.preventDefault();
      pending += event.deltaY || event.deltaX;
      if (Math.abs(pending) < 28) return;
      const direction: 1 | -1 = pending > 0 ? 1 : -1;
      pending = 0;
      const next = stepClockwise(indexRef.current, anglesRef.current, direction);
      if (next === indexRef.current) return;
      indexRef.current = next;
      onGesture();
      onPreviewRef.current(next);
      onDetentRef.current();
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [onGesture]);

  const shown = turn ?? angles[index] ?? 0;
  const cityName = PICKER[index]?.name ?? "";

  return (
    <div
      ref={setRef}
      className="city-dial"
      data-city={PICKER[index]?.id ?? ""}
      data-turning={turn === null ? "false" : "true"}
      tabIndex={-1}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onKeyDown={onKeyDown}
    >
      <svg className="city-ticks" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="39" />
        <circle cx="50" cy="50" r="30" />
        {Array.from({ length: 60 }, (_, tick) => {
          const angle = (tick / 60) * Math.PI * 2 - Math.PI / 2;
          const inner = tick % 10 === 0 ? 30.5 : 34.2;
          return (
            <line
              key={tick}
              x1={50 + Math.cos(angle) * inner}
              y1={50 + Math.sin(angle) * inner}
              x2={50 + Math.cos(angle) * 38}
              y2={50 + Math.sin(angle) * 38}
            />
          );
        })}
      </svg>
      <span
        className="city-needle"
        role="slider"
        tabIndex={locked ? -1 : 0}
        aria-label="City dial"
        aria-valuemin={1}
        aria-valuemax={PICKER.length}
        aria-valuenow={index + 1}
        aria-valuetext={cityName}
        data-angle={shown}
        style={{ transform: `translateX(-50%) rotate(${shown}deg)` }}
      />
      <button type="button" className="city-launch" onClick={onLaunchClick}>
        Launch
      </button>
    </div>
  );
}

function CityLabel({
  index,
  current,
  onChoose,
  onStep,
  buttonRef,
}: {
  index: number;
  current: number;
  onChoose: (index: number) => void;
  onStep: (event: React.KeyboardEvent) => void;
  buttonRef: (node: HTMLButtonElement | null) => void;
}) {
  const city = PICKER[index]!;
  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      className="city-side"
      aria-checked={index === current}
      tabIndex={index === current ? 0 : -1}
      onKeyDown={onStep}
      onClick={() => onChoose(index)}
    >
      {city.name}
    </button>
  );
}

type Props = {
  initial: PickerId | null;
  /** Ads stay with this city while Web Archive is selected. */
  sponsorCity: CityId | null;
  gated: boolean;
  locating: boolean;
  zipNote: string | null;
  toast: string | null;
  homeStamp: number;
  onLaunch: (id: PickerId) => void;
  onZip: (zip: string) => void;
  onLocate: () => void;
  onGesture: () => void;
};

/** Title screen. The dial picks a city; Launch opens that city's player. */
export function CityPicker({
  initial,
  sponsorCity,
  gated,
  locating,
  zipNote,
  toast,
  homeStamp,
  onLaunch,
  onZip,
  onLocate,
  onGesture,
}: Props) {
  const start = Math.max(
    0,
    PICKER.findIndex((entry) => entry.id === initial),
  );
  const [index, setIndex] = useState(start);
  const [angles, setAngles] = useState<number[]>([]);
  const [open, setOpen] = useState(false);
  const [zip, setZip] = useState("");
  const [boxStyle, setBoxStyle] = useState<{ top: number; left: number; width: number } | null>(
    null,
  );
  const dialNode = useRef<HTMLDivElement | null>(null);
  const labelNodes = useRef<(HTMLButtonElement | null)[]>(PICKER.map(() => null));
  const homeBtn = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const entry = PICKER[index] ?? PICKER[0]!;
  const [sponsorId, setSponsorId] = useState<CityId>(
    initial && initial !== WEB_ARCHIVE_ID ? initial : (sponsorCity ?? CITIES[0]!.id),
  );
  if (entry.id !== WEB_ARCHIVE_ID && sponsorId !== entry.id) setSponsorId(entry.id);
  const city = cityById(sponsorId);
  const homeLeft = cityAd(city.id, "homeLeft");
  const homeRight = cityAd(city.id, "homeRight");
  const featured = cityAd(city.id, "homeFeatured");
  const homeBanner = cityAd(city.id, "homeBanner");
  const homeSponsor = cityAd(city.id, "homeSponsor");
  const homeLocal = cityAd(city.id, "homeLocal");
  const demoHeights = city.id === "quad-cities";
  const select = (next: number) => {
    onGesture();
    setIndex(next);
  };

  /** Arrow keys move through the city buttons, as in any radio group. */
  const step = (event: React.KeyboardEvent) => {
    const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
    if (!forward && event.key !== "ArrowUp" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const next = (index + (forward ? 1 : PICKER.length - 1)) % PICKER.length;
    select(next);
    labelNodes.current[next]?.focus();
  };

  useDialogFocus(boxRef, { open: open && boxStyle !== null });

  useLayoutEffect(() => {
    const measure = () => {
      const dial = dialNode.current;
      if (!dial) return;
      const box = dial.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      const next = PICKER.map((_, item) => {
        const label = labelNodes.current[item];
        if (!label) return 0;
        const rect = label.getBoundingClientRect();
        const dx = rect.left + rect.width / 2 - cx;
        const dy = rect.top + rect.height / 2 - cy;
        return wrap((Math.atan2(dy, dx) * 180) / Math.PI + 90);
      });
      if (next.some((angle) => Number.isNaN(angle))) return;
      setAngles((current) =>
        current.length === next.length &&
        current.every((angle, item) => gap(angle, next[item]!) < 0.4)
          ? current
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (dialNode.current) observer.observe(dialNode.current);
    labelNodes.current.forEach((node) => {
      if (node) observer.observe(node);
    });
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = homeBtn.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(248, window.innerWidth - 16);
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      setBoxStyle({ top: rect.bottom + 6, left, width });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [homeStamp]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function onPointer(event: PointerEvent) {
      const target = event.target as HTMLElement;
      if (target.closest(".set-home-box, .set-home, .home-shade, .classifieds-banner.is-dimmed"))
        return;
      setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div className="city-picker">
      <div className="city-picker-card title-card">
        <h1 className="wordmark title-wordmark text-chrome">{APP_NAME}</h1>
        {gated ? <p className="home-prompt">Start here: set your home city</p> : null}
        <div className="intro-links">
          <div className="home-set">
            <button
              ref={homeBtn}
              type="button"
              className={gated ? "set-home is-gate" : "set-home"}
              aria-expanded={open}
              aria-controls="set-home-box"
              onClick={() => setOpen((current) => !current)}
            >
              Set Home
            </button>
          </div>
          {gated ? (
            <button
              type="button"
              className="classifieds-banner is-dimmed"
              onClick={() => setOpen(true)}
            >
              Classifieds
            </button>
          ) : (
            <Link to="/classifieds" className="classifieds-banner">
              Classifieds
            </Link>
          )}
          <Link to="/about" className="intro-about">
            About
          </Link>
        </div>
        <div className={gated ? "home-lock is-gated" : "home-lock"}>
          <p className="city-dial-caption">Turn the dial or tap a city, then launch.</p>
          <div className="city-frame">
            <div className="city-maps" aria-hidden="true">
              {CITIES.map((item) => (
                <img
                  key={item.id}
                  className={item.id === entry.id ? "city-map is-on" : "city-map"}
                  src={`/maps/${item.id}.svg`}
                  alt=""
                  draggable={false}
                  // Every map loads up front for the cross-fade; the one on screen goes first.
                  fetchPriority={item.id === entry.id ? "high" : "low"}
                />
              ))}
              <img
                className={entry.id === WEB_ARCHIVE_ID ? "city-map is-on" : "city-map"}
                src="/maps/web-archive.svg"
                alt=""
                draggable={false}
                fetchPriority={entry.id === WEB_ARCHIVE_ID ? "high" : "low"}
              />
              <p className="city-map-credit">© OpenStreetMap contributors · Natural Earth</p>
            </div>
            <div className="city-stage">
              <div className="city-col" role="radiogroup" aria-label="Cities">
                {PICKER.map((item, itemIndex) => (
                  <CityLabel
                    key={item.id}
                    index={itemIndex}
                    current={index}
                    onChoose={select}
                    onStep={step}
                    buttonRef={(node) => {
                      labelNodes.current[itemIndex] = node;
                    }}
                  />
                ))}
              </div>
              <CityDial
                index={index}
                angles={angles}
                locked={gated}
                dialRef={(node) => {
                  dialNode.current = node;
                }}
                onPreview={setIndex}
                onGesture={onGesture}
                onLaunch={() => onLaunch(entry.id)}
              />
            </div>
          </div>
          <div className="ad-row">
            <AdSlot fluid width={160} height={demoHeights ? 76 : 52} info={homeLeft} />
            <AdSlot fluid width={160} height={demoHeights ? 76 : 52} info={homeRight} />
          </div>
          <div className="ad-feature">
            <AdSlot fluid width={320} height={72} info={featured} logo={featured?.logo} />
          </div>
          <div className="ad-row ad-row-bottom">
            <AdSlot fluid width={120} height={demoHeights ? 72 : 84} info={homeBanner} />
            <AdSlot fluid width={120} height={demoHeights ? 72 : 84} info={homeSponsor} />
            <AdSlot fluid width={120} height={demoHeights ? 72 : 84} info={homeLocal} />
          </div>
          {gated ? (
            <button
              type="button"
              className="home-shade"
              aria-label="Start here: set your home city"
              onClick={() => setOpen(true)}
            />
          ) : null}
        </div>
      </div>
      {open && boxStyle ? (
        <div
          id="set-home-box"
          ref={boxRef}
          tabIndex={-1}
          className="set-home-box"
          role="dialog"
          aria-label="Set home city"
          style={{ top: boxStyle.top, left: boxStyle.left, width: boxStyle.width }}
        >
          <button type="button" className="set-home-locate" onClick={onLocate} disabled={locating}>
            {locating ? "Locating…" : "Use my location"}
          </button>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onZip(zip);
            }}
          >
            <label className="zip-label">
              ZIP
              <input
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={5}
                pattern="[0-9]{5}"
                value={zip}
                aria-label="ZIP code"
                onChange={(event) => setZip(event.target.value.replace(/\D/g, "").slice(0, 5))}
              />
            </label>
            <button type="submit" className="home-save">
              Set
            </button>
          </form>
          {zipNote ? (
            <p className="set-home-note" role="alert">
              {zipNote}
            </p>
          ) : null}
        </div>
      ) : null}
      {toast ? (
        <p className="home-toast" role="status">
          {toast}
        </p>
      ) : null}
    </div>
  );
}
