import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CITIES, cityById, type CityId } from "@/lib/cities";
import { APP_NAME } from "@/lib/app-meta";
import { homeLines } from "@/lib/classifieds";
import { adInfo, cantrellsAd, franksPizzaAd, habanerosAd, mcCustomsAd, qcTireKingAd, whiteysAd } from "@/lib/ad-info";
import { AdSlot } from "@/components/sponsor-slots";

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

type DialProps = {
  index: number;
  angles: number[];
  dialRef: (node: HTMLDivElement | null) => void;
  onPreview: (index: number) => void;
  onGesture: () => void;
  onLaunch: () => void;
};

/** The needle rests on a city. Turning or tapping selects that city and stays on this screen. */
function CityDial({ index, angles, dialRef, onPreview, onGesture, onLaunch }: DialProps) {
  const ref = useRef<HTMLDivElement>(null);
  const setRef = (node: HTMLDivElement | null) => {
    ref.current = node;
    dialRef(node);
  };
  const drag = useRef<{ x: number; y: number } | null>(null);

  function degAt(clientX: number, clientY: number): number {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return 0;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    return wrap((Math.atan2(dy, dx) * 180) / Math.PI + 90);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button")) return;
    onGesture();
    drag.current = { x: event.clientX, y: event.clientY };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* Move events still update the city while the pointer stays on the dial. */
    }
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state) return;
    if (Math.hypot(event.clientX - state.x, event.clientY - state.y) <= 6) return;
    if (angles.length === CITIES.length) onPreview(nearest(degAt(event.clientX, event.clientY), angles));
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    drag.current = null;
    if (angles.length === CITIES.length) onPreview(nearest(degAt(event.clientX, event.clientY), angles));
  }

  function onPointerCancel() {
    drag.current = null;
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (angles.length !== CITIES.length) return;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      onPreview(stepClockwise(index, angles, 1));
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      onPreview(stepClockwise(index, angles, -1));
    }
  }

  return (
    <div
      ref={setRef}
      className="city-dial"
      aria-label="City dial"
      tabIndex={0}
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
        data-angle={angles[index] ?? ""}
        style={{ transform: `translateX(-50%) rotate(${angles[index] ?? 0}deg)` }}
      />
      <button type="button" className="city-launch" onClick={onLaunch}>
        Launch
      </button>
    </div>
  );
}

function CityLabel({
  index,
  current,
  onChoose,
  buttonRef,
}: {
  index: number;
  current: number;
  onChoose: (index: number) => void;
  buttonRef: (node: HTMLButtonElement | null) => void;
}) {
  const city = CITIES[index]!;
  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      className="city-side"
      aria-checked={index === current}
      onClick={() => onChoose(index)}
    >
      {city.name}
    </button>
  );
}

type Props = {
  initial: CityId | null;
  home: CityId | null;
  askZip: boolean;
  zipNote: string | null;
  onLaunch: (city: CityId) => void;
  onSaveHome: (city: CityId) => void;
  onZip: (zip: string) => void;
  onEditZip: () => void;
  onGesture: () => void;
};

/** Title screen. The dial picks a city; Launch opens that city's player. */
export function CityPicker({
  initial,
  home,
  askZip,
  zipNote,
  onLaunch,
  onSaveHome,
  onZip,
  onEditZip,
  onGesture,
}: Props) {
  const start = Math.max(
    0,
    CITIES.findIndex((city) => city.id === initial),
  );
  const [index, setIndex] = useState(start);
  const [angles, setAngles] = useState<number[]>([]);
  const dialNode = useRef<HTMLDivElement | null>(null);
  const labelNodes = useRef<(HTMLButtonElement | null)[]>(CITIES.map(() => null));
  const city = CITIES[index] ?? CITIES[0]!;
  const featured = city.id === "quad-cities" ? cantrellsAd() : adInfo(city.id, "featured");
  const quadSmall =
    city.id === "quad-cities"
      ? { banner: mcCustomsAd(), sponsor: qcTireKingAd(), local: habanerosAd() }
      : null;
  const saved = home === city.id;
  const [zip, setZip] = useState("");
  const lines = home ? homeLines(home) : [];
  const homeName = home ? cityById(home).short : "";
  const select = (next: number) => {
    onGesture();
    setIndex(next);
  };

  useLayoutEffect(() => {
    const measure = () => {
      const dial = dialNode.current;
      if (!dial) return;
      const box = dial.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      const next = CITIES.map((_, item) => {
        const label = labelNodes.current[item];
        if (!label) return 0;
        const rect = label.getBoundingClientRect();
        const dx = rect.left + rect.width / 2 - cx;
        const dy = rect.top + rect.height / 2 - cy;
        return wrap((Math.atan2(dy, dx) * 180) / Math.PI + 90);
      });
      if (next.some((angle) => Number.isNaN(angle))) return;
      setAngles((current) =>
        current.length === next.length && current.every((angle, item) => gap(angle, next[item]!) < 0.4)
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

  return (
    <div className="city-picker" role="dialog" aria-label={APP_NAME}>
      <div className="city-picker-card title-card">
        <h1 className="wordmark title-wordmark text-chrome">{APP_NAME}</h1>
        <div className="intro-links">
          <Link to="/classifieds" className="classifieds-banner">
            <span className="classifieds-banner-kicker">Classifieds</span>
            <span className="classifieds-banner-lines">
              {lines.length > 0 ? `${homeName} · ${lines.map((ad) => ad.text).join(" · ")}` : "Set a home city"}
            </span>
          </Link>
          <Link to="/about" search={{ panel: "about", topic: "" }} className="intro-about">
            About
          </Link>
        </div>
        <div className="city-stage" role="radiogroup" aria-label="Cities">
          <div className="city-col">
            {[0, 1, 2].map((item) => (
              <CityLabel
                key={item}
                index={item}
                current={index}
                onChoose={select}
                buttonRef={(node) => {
                  labelNodes.current[item] = node;
                }}
              />
            ))}
          </div>
          <CityDial
            index={index}
            angles={angles}
            dialRef={(node) => {
              dialNode.current = node;
            }}
            onPreview={setIndex}
            onGesture={onGesture}
            onLaunch={() => onLaunch(city.id)}
          />
          <div className="city-col">
            {[3, 4, 5].map((item) => (
              <CityLabel
                key={item}
                index={item}
                current={index}
                onChoose={select}
                buttonRef={(node) => {
                  labelNodes.current[item] = node;
                }}
              />
            ))}
          </div>
        </div>
        <p className="city-dial-caption">{zipNote ?? "Turn the dial or tap a city, then launch."}</p>
        {askZip ? (
          <form
            className="zip-row"
            onSubmit={(event) => {
              event.preventDefault();
              onZip(zip);
            }}
          >
            <label className="zip-label">
              Zip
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
              Set home
            </button>
          </form>
        ) : (
          <div className="zip-row">
            <button
              type="button"
              className="home-save"
              aria-pressed={saved}
              onClick={() => onSaveHome(city.id)}
            >
              {saved ? "Home station" : "Save as home station"}
            </button>
            <button type="button" className="home-save" onClick={onEditZip}>
              Zip
            </button>
          </div>
        )}
        <div className={quadSmall ? "ad-row is-lead" : "ad-row"}>
          {quadSmall ? (
            <AdSlot fluid largeTile width={220} height={88} info={whiteysAd()} />
          ) : (
            <AdSlot fluid width={160} height={52} note="House" info={adInfo(city.id, "house")} />
          )}
          {quadSmall ? (
            <AdSlot fluid width={120} height={88} info={franksPizzaAd()} />
          ) : (
            <AdSlot fluid width={160} height={52} note={`Tonight · ${city.short}`} info={adInfo(city.id, "tonight")} />
          )}
        </div>
        <div className="ad-feature">
          <AdSlot fluid width={320} height={72} note="Featured" info={featured} logo={featured.logo} />
        </div>
        <div className="ad-row ad-row-top">
          <AdSlot fluid width={120} height={84} note="Banner" info={quadSmall?.banner ?? adInfo(city.id, "banner")} />
          <AdSlot fluid width={120} height={84} note="Sponsor" info={quadSmall?.sponsor ?? adInfo(city.id, "sponsor")} />
          <AdSlot fluid width={120} height={84} note="Local" info={quadSmall?.local ?? adInfo(city.id, "local")} />
        </div>
      </div>
    </div>
  );
}
