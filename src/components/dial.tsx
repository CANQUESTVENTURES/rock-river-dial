import { useRef } from "react";
import { bandLimits, freqToRatio, ratioToFreq, type Band, type Station } from "@/lib/stations";
import { DialSpectrum } from "@/components/visualizer";

function ticks(band: Band) {
  const { min, max } = bandLimits(band);
  const marks: { ratio: number; label?: string }[] = [];
  if (band === "fm") {
    for (let f = 88; f <= 108; f += 1) {
      marks.push({ ratio: (f - min) / (max - min), label: f % 4 === 0 ? String(f) : undefined });
    }
  } else {
    for (let f = 600; f <= 1600; f += 100) {
      marks.push({ ratio: (f - min) / (max - min), label: f % 300 === 0 ? String(f) : undefined });
    }
  }
  return marks;
}

type Props = {
  band: Band;
  freq: number;
  station: Station | null;
  stations: Station[];
  reduced: boolean;
  valueText: string;
  onFreq: (freq: number, dragging: boolean) => void;
};

export function Dial({ band, freq, station, stations, reduced, valueText, onFreq }: Props) {
  const dialRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const { min, max, step } = bandLimits(band);
  const ratio = freqToRatio(band, freq);

  function fromClient(clientX: number) {
    const rect = dialRef.current?.getBoundingClientRect();
    if (!rect) return freq;
    return ratioToFreq(band, (clientX - rect.left) / rect.width);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    dragging.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    onFreq(fromClient(event.clientX), true);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (dragging.current) onFreq(fromClient(event.clientX), true);
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragging.current) return;
    dragging.current = false;
    onFreq(fromClient(event.clientX), false);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const move = event.shiftKey ? step * 5 : step;
    const jump = { PageUp: freq + step * 10, PageDown: freq - step * 10, Home: min, End: max }[
      event.key
    ];
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      onFreq(ratioToFreq(band, freqToRatio(band, freq + move)), false);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      onFreq(ratioToFreq(band, freqToRatio(band, freq - move)), false);
    } else if (jump !== undefined) {
      event.preventDefault();
      onFreq(ratioToFreq(band, freqToRatio(band, jump)), false);
    }
  }

  return (
    <div
      ref={dialRef}
      className="dial touch-none"
      role="slider"
      tabIndex={0}
      aria-label={band === "fm" ? "FM tuner" : "AM tuner"}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={freq}
      aria-valuetext={valueText}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
    >
      <DialSpectrum reduced={reduced} />
      <div className="pointer-events-none absolute inset-x-3 top-2.5 flex justify-between">
        <span className="eyebrow text-cyan-deep">{band === "fm" ? "FM MHz" : "AM kHz"}</span>
        <span className="eyebrow text-cyan-deep">Slide to tune</span>
      </div>
      <div className="absolute inset-x-2 bottom-6 top-8">
        {ticks(band).map((mark) => (
          <span
            key={mark.ratio}
            className="absolute bottom-0 top-0 w-px bg-cyan-deep/50"
            style={{ left: `${mark.ratio * 100}%`, opacity: mark.label ? 0.9 : 0.4 }}
          />
        ))}
        {stations.map((item) => (
          <span
            key={item.id}
            className={`dial-dot ${station?.id === item.id ? "is-on" : ""}`}
            style={{ left: `${freqToRatio(band, item.freq) * 100}%` }}
          />
        ))}
        <div className="needle" style={{ left: `${ratio * 100}%` }}>
          <span className="needle-head" />
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-1.5 flex justify-between font-display text-xs text-cyan">
        {ticks(band)
          .filter((mark) => mark.label)
          .map((mark) => (
            <span key={mark.label} className="dial-label">
              {mark.label}
            </span>
          ))}
      </div>
      <div className="dial-glass" />
    </div>
  );
}
