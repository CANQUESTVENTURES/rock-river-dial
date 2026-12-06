import { CITIES, type CityId } from "@/lib/cities";
import { APP_NAME } from "@/lib/app-meta";
import { TonightCard, TitleMark } from "@/components/sponsor-slots";
import { IntroSound } from "@/components/intro-sound";

type Props = {
  current: CityId | null;
  onChoose: (city: CityId) => void;
  onClose?: () => void;
};

/** Full-screen city choice. The load bar stays underneath, along the bottom. */
export function CityPicker({ current, onChoose, onClose }: Props) {
  return (
    <div className="city-picker" role="dialog" aria-label="Choose a city">
      <div className="city-picker-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-cyan">Midwest</p>
            <h1 className="wordmark text-2xl text-chrome">{APP_NAME}</h1>
          </div>
          <IntroSound />
        </div>
        <TitleMark onLoad />
        <p className="mt-3 text-sm text-steel">Pick a city. The rest of the dial is shared.</p>
        <div className="city-grid">
          {CITIES.map((city) => (
            <button
              key={city.id}
              type="button"
              className="city-choice"
              aria-pressed={current === city.id}
              onClick={() => onChoose(city.id)}
            >
              <span className="font-display text-sm tracking-wide">{city.name}</span>
              <span className="block text-xs text-steel">{city.places}</span>
            </button>
          ))}
        </div>
        <TonightCard city={current} />
        {onClose ? (
          <button type="button" className="city-dismiss" onClick={onClose}>
            Keep this city
          </button>
        ) : null}
      </div>
    </div>
  );
}
