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
    <div className="city-picker" role="dialog" aria-label={APP_NAME}>
      <div className="city-picker-card title-card">
        <img className="title-logo" src="/icon-512.png" alt="" width={112} height={112} />
        <h1 className="wordmark text-3xl text-chrome">{APP_NAME}</h1>
        <TitleMark onLoad />
        <div className="title-tools">
          <IntroSound />
        </div>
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
