import { useEffect } from "react";
import { Pause, Play, SkipForward } from "lucide-react";
import { TitleMark } from "@/components/sponsor-slots";

type Mode = "mini" | "full";

type Props = {
  mode: Mode;
  power: boolean;
  name: string;
  detail: string;
  onToggle: () => void;
  onNext: () => void;
  onRadio: () => void;
  onFull: () => void;
};

/** Full-screen visuals. Audio is untouched: this only covers or shrinks the controls. */
export function WatchChrome({
  mode,
  power,
  name,
  detail,
  onToggle,
  onNext,
  onRadio,
  onFull,
}: Props) {
  useEffect(() => {
    if (mode !== "full") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onRadio();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, onRadio]);

  if (mode === "full") {
    return (
      <button type="button" className="watch-full" aria-label="Show the dial" onClick={onRadio}>
        <span className="watch-title">
          <TitleMark place="watch" />
        </span>
        <span className="watch-hint">Tap for the dial</span>
      </button>
    );
  }

  return (
    <div className="mini-player" role="region" aria-label="Mini player">
      <button
        type="button"
        className="mini-btn"
        aria-label={power ? "Pause" : "Play"}
        onClick={onToggle}
      >
        {power ? <Pause size={18} /> : <Play size={18} />}
      </button>
      <div className="mini-copy">
        <p className="truncate font-display text-sm tracking-wide text-chrome">{name}</p>
        <p className="truncate text-xs text-steel">{detail}</p>
        <TitleMark place="mini" />
      </div>
      <button type="button" className="mini-btn" aria-label="Next station" onClick={onNext}>
        <SkipForward size={18} />
      </button>
      <button type="button" className="mini-text" onClick={onFull}>
        Hide
      </button>
      <button type="button" className="mini-text" onClick={onRadio}>
        Dial
      </button>
    </div>
  );
}
