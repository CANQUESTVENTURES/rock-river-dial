import { useRef, useState } from "react";
import { CITIES, type CityId } from "@/lib/cities";
import { APP_NAME } from "@/lib/app-meta";
import { AdSlot } from "@/components/sponsor-slots";

const STEP = 360 / CITIES.length;

function wrap(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function nearest(deg: number): number {
  return Math.round(deg / STEP) % CITIES.length;
}

type DialProps = {
  index: number;
  onPreview: (index: number) => void;
  onGesture: () => void;
  onLaunch: () => void;
};

/** The needle rests on a city. Turning or tapping selects that city and stays on this screen. */
function CityDial({ index, onPreview, onGesture, onLaunch }: DialProps) {
  const ref = useRef<HTMLDivElement>(null);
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
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state) return;
    if (Math.hypot(event.clientX - state.x, event.clientY - state.y) <= 6) return;
    onPreview(nearest(degAt(event.clientX, event.clientY)));
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    drag.current = null;
    onPreview(nearest(degAt(event.clientX, event.clientY)));
  }

  function onPointerCancel() {
    drag.current = null;
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      onPreview((index + 1) % CITIES.length);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      onPreview((index + CITIES.length - 1) % CITIES.length);
    }
  }

  return (
    <div
      ref={ref}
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
        style={{ transform: `translateX(-50%) rotate(${index * STEP}deg)` }}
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
}: {
  index: number;
  current: number;
  onChoose: (index: number) => void;
}) {
  const city = CITIES[index]!;
  return (
    <button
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
  onLaunch: (city: CityId) => void;
  onSaveHome: (city: CityId) => void;
  onGesture: () => void;
};

/** Title screen. The dial picks a city; Launch opens that city's player. */
export function CityPicker({ initial, home, onLaunch, onSaveHome, onGesture }: Props) {
  const start = Math.max(
    0,
    CITIES.findIndex((city) => city.id === initial),
  );
  const [index, setIndex] = useState(start);
  const city = CITIES[index] ?? CITIES[0]!;
  const saved = home === city.id;
  const select = (next: number) => {
    onGesture();
    setIndex(next);
  };

  return (
    <div className="city-picker" role="dialog" aria-label={APP_NAME}>
      <div className="city-picker-card title-card">
        <h1 className="wordmark title-wordmark text-chrome">{APP_NAME}</h1>
        <div className="ad-row ad-row-top">
          <AdSlot fluid width={180} height={84} note="Banner" />
          <AdSlot fluid width={180} height={84} note="Sponsor" />
        </div>
        <div className="city-stage" role="radiogroup" aria-label="Cities">
          <div className="city-col">
            {[0, 1, 2].map((item) => (
              <CityLabel key={item} index={item} current={index} onChoose={select} />
            ))}
          </div>
          <CityDial
            index={index}
            onPreview={setIndex}
            onGesture={onGesture}
            onLaunch={() => onLaunch(city.id)}
          />
          <div className="city-col">
            {[3, 4, 5].map((item) => (
              <CityLabel key={item} index={item} current={index} onChoose={select} />
            ))}
          </div>
        </div>
        <p className="city-dial-caption">Turn the dial or tap a city, then launch.</p>
        <button
          type="button"
          className="home-save"
          aria-pressed={saved}
          onClick={() => onSaveHome(city.id)}
        >
          {saved ? "Home station" : "Save as home station"}
        </button>
        <div className="ad-row">
          <AdSlot fluid width={160} height={52} note="House" />
          <AdSlot fluid width={160} height={52} note={`Tonight · ${city.short}`} />
        </div>
        <div className="ad-feature">
          <AdSlot fluid width={320} height={104} note="Featured" />
        </div>
      </div>
    </div>
  );
}
