import { Search, X } from "lucide-react";
import { airLabel, type Station } from "@/lib/stations";
import { genreLabel, type GenreGroup, type GenreId } from "@/lib/genres";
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
        placeholder={active || span > 1 ? "Genre, name, call, 103.1" : "Find"}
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

type PanelProps = {
  query: string;
  genre: GenreId | null;
  /** Genre chips to offer: popular ones while the box is empty, matches while typing. */
  suggestions: GenreId[];
  groups: GenreGroup[];
  hits: SearchHit[];
  playingId: string | null;
  onGenre: (genre: GenreId) => void;
  onClearGenre: () => void;
  onPick: (hit: SearchHit) => void;
  onPickStation: (station: Station) => void;
};

function StationRow({
  station,
  playingId,
  onPick,
}: {
  station: Station;
  playingId: string | null;
  onPick: (station: Station) => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={playingId === station.id}
      className="station-pick search-hit"
      aria-current={playingId === station.id ? "true" : undefined}
      onClick={() => onPick(station)}
    >
      <span className="min-w-0">
        <span className="block truncate font-display text-sm tracking-wide">{station.name}</span>
        <span className="block truncate text-xs text-steel">
          {station.call} · {station.city} · {station.format}
        </span>
      </span>
      <span className="eyebrow shrink-0 text-cyan">
        {station.tape ? "Shows" : airLabel(station)}
      </span>
    </button>
  );
}

/**
 * Genre chips, then either a genre's stations (local first) or what matches the typed name, call letters,
 * frequency, or city.
 */
export function SearchPanel({
  query,
  genre,
  suggestions,
  groups,
  hits,
  playingId,
  onGenre,
  onClearGenre,
  onPick,
  onPickStation,
}: PanelProps) {
  const typing = query.trim() !== "";
  return (
    <div className="search-results" role="listbox" aria-label="Search results">
      {genre ? (
        <div className="genre-head">
          <span className="eyebrow text-magenta">Genre</span>
          <span className="font-display text-sm tracking-wide">{genreLabel(genre)}</span>
          <button type="button" className="genre-clear" onClick={onClearGenre}>
            Change
          </button>
        </div>
      ) : suggestions.length > 0 ? (
        <div className="genre-chips" role="group" aria-label="Genres">
          {suggestions.map((id) => (
            <button
              key={id}
              type="button"
              className="genre-chip"
              // Keep the field focused so the keyboard stays up while browsing suggestions.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onGenre(id)}
            >
              {genreLabel(id)}
            </button>
          ))}
        </div>
      ) : null}

      {genre ? (
        groups.length === 0 ? (
          <p className="scan-note">Nothing is answering in {genreLabel(genre)} right now.</p>
        ) : (
          groups.map((group) => (
            <div key={group.key} className="genre-group" role="group" aria-label={group.label}>
              <p className="eyebrow genre-group-title text-cyan">
                {group.label} <span className="text-steel">· {group.stations.length}</span>
              </p>
              {group.stations.map((station) => (
                <StationRow
                  key={station.id}
                  station={station}
                  playingId={playingId}
                  onPick={onPickStation}
                />
              ))}
            </div>
          ))
        )
      ) : !typing ? (
        <p className="scan-note">
          Pick a genre, or type a station, call letters, frequency, or city.
        </p>
      ) : hits.length === 0 && suggestions.length === 0 ? (
        <p className="scan-note">Nothing on the dial for “{query.trim()}”.</p>
      ) : (
        hits.map((hit) =>
          hit.kind === "station" ? (
            <StationRow
              key={hit.station.id}
              station={hit.station}
              playingId={playingId}
              onPick={() => onPick(hit)}
            />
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
