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
  onCommit: (index: number) => void;
  onGesture: () => void;
};

/** Cities sit on a round tuner. Dragging turns the needle; a tap picks the city under it. */
function CityDial({ index, onPreview, onCommit, onGesture }: DialProps) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; deg: number; aim: number; moved: boolean } | null>(
    null,
  );
  const aimRef = useRef(index * STEP);
  const [live, setLive] = useState<number | null>(null);
  const rotation = live ?? index * STEP;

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
    const aim = live ?? index * STEP;
    aimRef.current = aim;
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      deg: degAt(event.clientX, event.clientY),
      aim,
      moved: false,
    };
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state) return;
    if (Math.hypot(event.clientX - state.x, event.clientY - state.y) > 8) state.moved = true;
    let delta = degAt(event.clientX, event.clientY) - state.deg;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const aim = wrap(state.aim + delta);
    aimRef.current = aim;
    setLive(aim);
    onPreview(nearest(aim));
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    setLive(null);
    const picked = state.moved ? nearest(aimRef.current) : nearest(degAt(event.clientX, event.clientY));
    onPreview(picked);
    onCommit(picked);
  }

  function onPointerCancel() {
    drag.current = null;
    setLive(null);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      onPreview((index + 1) % CITIES.length);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      onPreview((index + CITIES.length - 1) % CITIES.length);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onCommit(index);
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
      <span className="city-needle" style={{ transform: `translateX(-50%) rotate(${rotation}deg)` }} />
      <span className="city-hub" />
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
  current: CityId | null;
  onChoose: (city: CityId) => void;
  onGesture: () => void;
};

/** Title screen. A round dial picks the city; ads sit in rows that fit the phone. */
export function CityPicker({ current, onChoose, onGesture }: Props) {
  const start = Math.max(
    0,
    CITIES.findIndex((city) => city.id === current),
  );
  const [index, setIndex] = useState(start);
  const city = CITIES[index] ?? CITIES[0]!;
  const commit = (next: number) => onChoose(CITIES[next]!.id);

  return (
    <div className="city-picker" role="dialog" aria-label={APP_NAME}>
      <div className="city-picker-card title-card">
        <h1 className="wordmark title-wordmark text-chrome">{APP_NAME}</h1>
        <AdSlot fluid width={320} height={34} note="Banner" />
        <div className="city-stage" role="radiogroup" aria-label="Cities">
          <div className="city-col">
            {[0, 1, 2].map((item) => (
              <CityLabel key={item} index={item} current={index} onChoose={commit} />
            ))}
          </div>
          <CityDial index={index} onPreview={setIndex} onCommit={commit} onGesture={onGesture} />
          <div className="city-col">
            {[3, 4, 5].map((item) => (
              <CityLabel key={item} index={item} current={index} onChoose={commit} />
            ))}
          </div>
        </div>
        <p className="city-dial-caption">Turn the dial or tap a city.</p>
        <div className="ad-row">
          <AdSlot fluid width={160} height={52} note="House" />
          <AdSlot fluid width={160} height={52} note={`Tonight · ${city.short}`} />
        </div>
      </div>
    </div>
  );
}
