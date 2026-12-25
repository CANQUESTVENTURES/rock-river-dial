import { useEffect, useRef, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CITY_KEY, HOME_KEY, cityById, isCity, type CityId } from "@/lib/cities";
import { LINE_SLOTS, lineAt, premiumLine } from "@/lib/classifieds";
import { classifiedAdInfo } from "@/lib/ad-info";

import { useAdInfo } from "@/components/ad-info-box";
import { SiteLinks } from "@/components/site-links";
import { useDialogFocus } from "@/lib/use-dialog-focus";
import { useViewportHeight } from "@/lib/use-viewport-height";
import { locateCity } from "@/lib/zip-city";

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

function Spot({ note, line, large = false }: { note: string; line: string; large?: boolean }) {
  const open = useAdInfo();
  const { ref } = useBoxSize();
  if (!line) {
    return (
      <div
        className={
          large ? "ad-slot classifieds-slot is-large is-empty" : "ad-slot classifieds-slot is-empty"
        }
        aria-hidden="true"
      />
    );
  }
  return (
    <button
      type="button"
      ref={ref}
      className={large ? "ad-slot classifieds-slot is-large" : "ad-slot classifieds-slot"}
      aria-haspopup="dialog"
      aria-label={`${note}. ${line}`}
      onClick={(event) => {
        event.stopPropagation();
        open(classifiedAdInfo(note, line), event.currentTarget.getBoundingClientRect());
      }}
    >
      <span className="classifieds-line">{line}</span>
    </button>
  );
}

function savedCity(): CityId | null {
  try {
    const home = localStorage.getItem(HOME_KEY);
    if (isCity(home)) return home;
    const selected = localStorage.getItem(CITY_KEY);
    if (isCity(selected)) return selected;
  } catch {
    /* storage blocked */
  }
  return null;
}

function Classifieds() {
  useViewportHeight();
  const [city, setCity] = useState<CityId | null>(null);
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  useDialogFocus(sheetRef, { open, modal: true });
  const origin = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const stored = savedCity();
    if (stored) {
      setCity(stored);
      setReady(true);
      return;
    }
    let cancelled = false;
    let onGesture: (() => void) | null = null;
    const stopGesture = () => {
      if (!onGesture) return;
      window.removeEventListener("click", onGesture, true);
      window.removeEventListener("keydown", onGesture, true);
      onGesture = null;
    };
    const apply = (found: CityId) => {
      try {
        localStorage.setItem(HOME_KEY, found);
      } catch {
        /* storage blocked */
      }
      setCity(found);
      setReady(true);
    };
    void locateCity().then((result) => {
      if (cancelled) return;
      if (result.city) {
        apply(result.city);
        return;
      }
      if (result.reason === "needs-gesture") {
        onGesture = () => {
          stopGesture();
          void locateCity().then((second) => {
            if (cancelled) return;
            if (second.city) apply(second.city);
            else setReady(true);
          });
        };
        window.addEventListener("click", onGesture, true);
        window.addEventListener("keydown", onGesture, true);
      }
      setReady(true);
    });
    return () => {
      cancelled = true;
      stopGesture();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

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

  if (!city) {
    return (
      <main className="classifieds">
        <header className="classifieds-mast">
          <div>
            <p className="classifieds-kicker">The Midwest Dial</p>
            <h1 className="classifieds-title">Classifieds</h1>
          </div>
        </header>
        <p className="classifieds-gate">
          {ready ? "Set your home city to see that city's classifieds." : "Finding your city…"}
        </p>
        <Link to="/" className="classifieds-place">
          Set Home
        </Link>
        <SiteLinks current="/classifieds" />
      </main>
    );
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
          <h1 className="classifieds-title">{here.name} Classifieds</h1>
        </div>
        <button
          type="button"
          className="classifieds-place"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          Place an ad
        </button>
      </header>
      <p className="classifieds-edition">
        This city’s edition
        <button type="button" className="classifieds-more" onClick={advance}>
          More
        </button>
      </p>
      <SiteLinks current="/classifieds" />
      <div
        className="classifieds-board"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          origin.current = null;
        }}
      >
        <div className="classifieds-row">
          <Spot large note="Featured" line={premiumLine(city, "featured", tick)} />
          <div className="classifieds-stack">
            <Spot note={small[0]!.label} line={small[0]!.line} />
            <Spot note={small[1]!.label} line={small[1]!.line} />
          </div>
        </div>
        <div className="classifieds-row is-right">
          <div className="classifieds-stack">
            <Spot note={small[2]!.label} line={small[2]!.line} />
            <Spot note={small[3]!.label} line={small[3]!.line} />
          </div>
          <Spot large note="Display" line={premiumLine(city, "display", tick)} />
        </div>
        <div className="classifieds-row">
          <Spot large note="Spotlight" line={premiumLine(city, "spotlight", tick)} />
          <div className="classifieds-stack">
            <Spot note={small[4]!.label} line={small[4]!.line} />
            <Spot note={small[5]!.label} line={small[5]!.line} />
          </div>
        </div>
      </div>
      <p className="classifieds-hint">Tap More or swipe the page. Pricing is not open.</p>
      {open ? (
        <div className="classifieds-shade">
          <div
            ref={sheetRef}
            tabIndex={-1}
            className="classifieds-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="place-ad-title"
          >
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
