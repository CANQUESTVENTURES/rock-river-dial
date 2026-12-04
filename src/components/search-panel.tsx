import { useEffect, useMemo, useRef } from "react";
import { Search, X } from "lucide-react";
import { airLabel, type Station } from "@/lib/stations";
import { searchAll, type SearchHit } from "@/lib/search";
import type { HeardShow } from "@/lib/heard";
import { ACT_NAME } from "@/lib/acts";

type Props = {
  query: string;
  onQuery: (query: string) => void;
  stations: readonly Station[];
  heard: HeardShow[];
  playingId: string | null;
  onStation: (station: Station) => void;
  onShow: (show: HeardShow) => void;
  onClose: () => void;
};

/** Live search over stations and heard shows. Enter picks the top result. */
export function SearchPanel({
  query,
  onQuery,
  stations,
  heard,
  playingId,
  onStation,
  onShow,
  onClose,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => searchAll(query, stations, heard), [query, stations, heard]);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  function choose(hit: SearchHit) {
    if (hit.kind === "station") onStation(hit.station);
    else onShow(hit.show);
  }

  return (
    <div className="search-panel" role="search">
      <div className="search-field">
        <Search size={16} className="shrink-0 text-cyan-deep" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          inputMode="search"
          enterKeyHint="go"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Name, call, 103.1, city"
          aria-label="Search stations and shows"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
            if (event.key === "Enter" && hits[0]) {
              event.preventDefault();
              choose(hits[0]);
            }
          }}
        />
        {query ? (
          <button
            type="button"
            className="search-clear"
            aria-label="Clear search"
            onClick={() => {
              onQuery("");
              inputRef.current?.focus({ preventScroll: true });
            }}
          >
            <X size={14} />
          </button>
        ) : null}
      </div>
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
                onClick={() => choose(hit)}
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
                key={`${hit.show.act}-${hit.show.date}`}
                type="button"
                role="option"
                aria-selected={false}
                className="station-pick search-hit"
                data-heard="1"
                onClick={() => choose(hit)}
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
    </div>
  );
}
