import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CITY_KEY, CITIES, cityById, isCity, type CityId } from "@/lib/cities";
import { LINE_SLOTS, lineAt, premiumLine } from "@/lib/classifieds";
import { classifiedAdInfo } from "@/lib/ad-info";
import { useAdInfo } from "@/components/ad-info-box";
import { SiteLinks } from "@/components/site-links";
import { useViewportHeight } from "@/lib/use-viewport-height";

export const Route = createFileRoute("/classifieds")({
  component: Classifieds,
});

function useBoxSize() {
  const ref = useRef<HTMLButtonElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      setSize({ w: Math.round(box.width), h: Math.round(box.height) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, size };
}

function Spot({
  city,
  note,
  line,
  large = false,
}: {
  city: CityId;
  note: string;
  line: string;
  large?: boolean;
}) {
  const open = useAdInfo();
  const { ref, size } = useBoxSize();
  const label = size.w > 0 ? `${size.w}×${size.h}` : "sizing";
  return (
    <button
      type="button"
      ref={ref}
      className={large ? "ad-slot classifieds-slot is-large" : "ad-slot classifieds-slot"}
      aria-haspopup="dialog"
      aria-label={`Ad space ${label}, ${note}. Placeholder. ${line}`}
      onClick={(event) => {
        event.stopPropagation();
        open(classifiedAdInfo(city, note, line), event.currentTarget.getBoundingClientRect());
      }}
    >
      <span className="ad-slot-kicker">Ad space · {note}</span>
      <span className="ad-slot-size">{label}</span>
      <span className="classifieds-line">Placeholder · {line}</span>
    </button>
  );
}

function Classifieds() {
  useViewportHeight();
  const [city, setCity] = useState<CityId>("rock-river");
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  const origin = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(CITY_KEY);
    if (isCity(stored)) setCity(stored);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function choose(next: CityId) {
    setCity(next);
    try {
      localStorage.setItem(CITY_KEY, next);
    } catch {
      /* storage blocked */
    }
  }

  function advance() {
    setTick((value) => (value + 1) % 2);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button, a")) return;
    origin.current = { x: event.clientX, y: event.clientY };
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!origin.current) return;
    const dx = event.clientX - origin.current.x;
    origin.current = null;
    if (Math.abs(dx) >= 28) advance();
  }

  const here = cityById(city);
  const small = LINE_SLOTS.map((slot) => ({
    ...slot,
    line: lineAt(city, slot.category, tick + slot.offset),
  }));

  return (
    <main className="classifieds">
      <header className="classifieds-mast">
        <div>
          <p className="classifieds-kicker">The Midwest Dial</p>
          <h1 className="classifieds-title">Classifieds</h1>
        </div>
        <button type="button" className="classifieds-place" onClick={() => setOpen(true)}>
          Place an ad
        </button>
      </header>
      <p className="classifieds-edition">
        {here.name} edition
        <button type="button" className="classifieds-more" onClick={advance}>
          More
        </button>
      </p>
      <SiteLinks current="/classifieds" />
      <div className="classifieds-cities" role="group" aria-label="City edition">
        {CITIES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === city}
            onClick={() => choose(item.id)}
          >
            {item.short}
          </button>
        ))}
      </div>
      <div
        className="classifieds-board"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          origin.current = null;
        }}
      >
        <div className="classifieds-row">
          <Spot city={city} large note="Featured" line={premiumLine(city, "featured", tick)} />
          <div className="classifieds-stack">
            <Spot city={city} note={small[0]!.label} line={small[0]!.line} />
            <Spot city={city} note={small[1]!.label} line={small[1]!.line} />
          </div>
        </div>
        <div className="classifieds-row is-right">
          <div className="classifieds-stack">
            <Spot city={city} note={small[2]!.label} line={small[2]!.line} />
            <Spot city={city} note={small[3]!.label} line={small[3]!.line} />
          </div>
          <Spot city={city} large note="Display" line={premiumLine(city, "display", tick)} />
        </div>
        <div className="classifieds-row">
          <Spot city={city} large note="Spotlight" line={premiumLine(city, "spotlight", tick)} />
          <div className="classifieds-stack">
            <Spot city={city} note={small[4]!.label} line={small[4]!.line} />
            <Spot city={city} note={small[5]!.label} line={small[5]!.line} />
          </div>
        </div>
      </div>
      <p className="classifieds-hint">Tap More or swipe the page. Pricing is not open.</p>
      {open ? (
        <div className="classifieds-shade" role="dialog" aria-modal="true" aria-labelledby="place-ad-title">
          <div className="classifieds-sheet">
            <h2 id="place-ad-title">Place an ad</h2>
            <p>Paid spots in the city edition on the dial. Pricing: TBD.</p>
            <p>
              The large boxes are the featured banner, the display ad, and the front-page spotlight.
              The small boxes are line ads: For Sale, Services, Help Wanted, Events, and Shout-outs.
            </p>
            <p>Payment is not open. Nothing on this page is submitted.</p>
            <button type="button" className="classifieds-place" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
