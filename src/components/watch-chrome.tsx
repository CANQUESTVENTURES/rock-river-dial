import { useEffect } from "react";
import { Pause, Play } from "lucide-react";
import { AdSlot } from "@/components/sponsor-slots";
import { adInfo } from "@/lib/ad-info";
import type { CityId } from "@/lib/cities";

type Props = {
  power: boolean;
  name: string;
  city: CityId;
  onToggle: () => void;
  onRadio: () => void;
};

/** Full-screen visuals. The canvas behind this frame keeps drawing; audio is untouched. */
export function VisualizerScreen({ power, name, city, onToggle, onRadio }: Props) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onRadio();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onRadio]);

  return (
    <div className="viz-screen">
      <header className="viz-bar">
        <button
          type="button"
          className="mini-btn"
          aria-label={power ? "Pause" : "Play"}
          onClick={onToggle}
        >
          {power ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <p className="viz-station">{name}</p>
        <button type="button" className="mini-text" onClick={onRadio}>
          Radio
        </button>
      </header>
      <div className="viz-fill" />
      <div className="viz-ad">
        <AdSlot fluid width={320} height={52} note="Banner" info={adInfo(city, "visual")} />
      </div>
    </div>
  );
}
