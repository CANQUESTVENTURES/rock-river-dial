import { useRef, useState } from "react";
import { CITIES, type CityId } from "@/lib/cities";
import { APP_NAME } from "@/lib/app-meta";
import { AdSlot } from "@/components/sponsor-slots";
import { IntroSound } from "@/components/intro-sound";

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
};

/** Cities sit on a round tuner. Dragging turns the needle; a tap picks the city under it. */
function CityDial({ index, onPreview, onCommit }: DialProps) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; deg: number; aim: number; moved: boolean } | null>(
    null,
  );
  const aimRef = useRef(index * STEP);
  const [live, setLive] = useState<number | null>(null);
  const city = CITIES[index] ?? CITIES[0]!;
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
      role="radiogroup"
      aria-label="Cities"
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
      <span className="city-hub">
        <span className="city-hub-kicker">City</span>
        <span className="city-hub-name">{city.short}</span>
      </span>
      {CITIES.map((item, i) => {
        const rad = ((i * STEP - 90) * Math.PI) / 180;
        const radius = 47;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            className="city-pip"
            aria-checked={i === index}
            style={{
              left: `${50 + Math.cos(rad) * radius}%`,
              top: `${50 + Math.sin(rad) * radius}%`,
            }}
            onClick={() => {
              onPreview(i);
              onCommit(i);
            }}
          >
            {item.name}
          </button>
        );
      })}
    </div>
  );
}

type Props = {
  current: CityId | null;
  onChoose: (city: CityId) => void;
  onClose?: () => void;
};

/** Title screen. A round dial picks the city; the open space under it is ad layout. */
export function CityPicker({ current, onChoose, onClose }: Props) {
  const start = Math.max(
    0,
    CITIES.findIndex((city) => city.id === current),
  );
  const [index, setIndex] = useState(start);
  const city = CITIES[index] ?? CITIES[0]!;

  return (
    <div className="city-picker" role="dialog" aria-label={APP_NAME}>
      <div className="city-picker-card title-card">
        <div className="title-lockup">
          <img className="title-logo" src="/icon-512.png" alt="" width={48} height={48} />
          <div className="title-copy">
            <h1 className="wordmark text-xl text-chrome">{APP_NAME}</h1>
            <IntroSound />
          </div>
        </div>
        <AdSlot width={320} height={50} />
        <CityDial
          index={index}
          onPreview={setIndex}
          onCommit={(next) => onChoose(CITIES[next]!.id)}
        />
        <p className="city-dial-caption">Turn the dial or tap a city. Shared stations stay with you.</p>
        <AdSlot width={300} height={250} note="House placeholder" />
        <AdSlot width={320} height={100} note={`Tonight in ${city.name}`} />
        {onClose ? (
          <button type="button" className="city-dismiss" onClick={onClose}>
            Keep this city
          </button>
        ) : null}
      </div>
    </div>
  );
}
