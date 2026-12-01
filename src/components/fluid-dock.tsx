import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";

type Props = {
  top: string;
  bottom: string;
  line: string;
  onTop: (value: string) => void;
  onBottom: (value: string) => void;
  onLine: (value: string) => void;
};

export function FluidDock({ top, bottom, line, onTop, onBottom, onLine }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="pool-dock safe-bot pointer-events-auto">
      {open ? (
        <section className="pool-panel" aria-label="Color controls">
          <div className="flex items-end justify-between gap-2">
            <Swatch label="Top" value={top} onChange={onTop} />
            <Swatch label="Bottom" value={bottom} onChange={onBottom} />
            <Swatch label="Spectrum" value={line} onChange={onLine} />
          </div>
        </section>
      ) : null}
      <button
        type="button"
        className="pool-toggle"
        aria-expanded={open}
        aria-label={open ? "Hide color controls" : "Color controls"}
        onClick={() => setOpen((value) => !value)}
      >
        <SlidersHorizontal size={18} />
      </button>
    </div>
  );
}

function Swatch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="chip">
      <input
        type="color"
        value={value}
        aria-label={`${label} color`}
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="eyebrow text-cyan">{label}</span>
    </label>
  );
}