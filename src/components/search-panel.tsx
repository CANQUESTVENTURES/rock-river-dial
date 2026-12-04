import { Search, X } from "lucide-react";
import { airLabel } from "@/lib/stations";
import type { SearchHit } from "@/lib/search";
import { ACT_NAME } from "@/lib/acts";

type BarProps = {
  query: string;
  active: boolean;
  /** Grid columns the bar fills while idle (the cells the tabs leave over). */
  span: number;
  onQuery: (query: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  onEnter: () => void;
  onEscape: () => void;
};

/**
 * The always-visible search field. It lives in the tab grid and fills the leftover cells;
 * while you type it widens to a full row so there is room to read what you typed.
 */
export function SearchBar({
  query,
  active,
  span,
  onQuery,
  onFocus,
  onBlur,
  onEnter,
  onEscape,
}: BarProps) {
  return (
    <label
      className="search-cell"
      data-active={active ? "1" : undefined}
      style={{ gridColumn: active ? "1 / -1" : `span ${span}` }}
    >
      <Search size={16} className="shrink-0 text-cyan-deep" aria-hidden="true" />
      <input
        type="search"
        inputMode="search"
        enterKeyHint="go"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={active || span > 1 ? "Name, call, 103.1, city" : "Find"}
        aria-label="Search stations and shows"
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={(event) => {
          if (event.key === "Escape") onEscape();
          if (event.key === "Enter") {
            event.preventDefault();
            onEnter();
          }
        }}
      />
      {query ? (
        <button
          type="button"
          className="search-clear"
          aria-label="Clear search"
          // Keep the field focused so the keyboard stays up.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onQuery("")}
        >
          <X size={14} />
        </button>
      ) : null}
    </label>
  );
}

type ResultsProps = {
  query: string;
  hits: SearchHit[];
  playingId: string | null;
  onPick: (hit: SearchHit) => void;
};

export function SearchResults({ query, hits, playingId, onPick }: ResultsProps) {
  return (
    <div className="search-results" role="listbox" aria-label="Search results">
      {query.trim() === "" ? (
        <p className="scan-note">
          Type a station, call letters, frequency, city, or a show you have heard.
        </p>
      ) : hits.length === 0 ? (
        <p className="scan-note">Nothing on the dial for “{query.trim()}”.</p>
      ) : (
        hits.map((hit) =>
          hit.kind === "station" ? (
            <button
              key={hit.station.id}
              type="button"
              role="option"
              aria-selected={playingId === hit.station.id}
              className="station-pick search-hit"
              aria-current={playingId === hit.station.id ? "true" : undefined}
              onClick={() => onPick(hit)}
            >
              <span className="min-w-0">
                <span className="block truncate font-display text-sm tracking-wide">
                  {hit.station.name}
                </span>
                <span className="block truncate text-xs text-steel">
                  {hit.station.call} · {hit.station.city} · {hit.station.format}
                </span>
              </span>
              <span className="eyebrow shrink-0 text-cyan">
                {hit.station.tape ? "Shows" : airLabel(hit.station)}
              </span>
            </button>
          ) : (
            <button
              key={`${hit.show.act}-${hit.show.ref ?? hit.show.date}`}
              type="button"
              role="option"
              aria-selected={false}
              className="station-pick search-hit"
              data-heard="1"
              onClick={() => onPick(hit)}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm">{hit.show.title}</span>
                <span className="block truncate text-xs text-steel">
                  {ACT_NAME[hit.show.act]} · heard
                </span>
              </span>
              <span className="eyebrow shrink-0 text-magenta">Again</span>
            </button>
          ),
        )
      )}
    </div>
  );
}
