import { useEffect, useRef, useState } from "react";
import { GENRES, genreLabel, type GenreId } from "@/lib/genres";
import type { CityId } from "@/lib/cities";
import { useDialogFocus } from "@/lib/use-dialog-focus";
import { newUserId, type UserStation } from "@/lib/user-stations";

type Draft = {
  id: string | null;
  name: string;
  source: string;
  genre: GenreId | "";
  icon: string;
};

const empty = (): Draft => ({ id: null, name: "", source: "", genre: "", icon: "" });

type Props = {
  city: CityId;
  stations: UserStation[];
  playingId: string | null;
  onClose: () => void;
  onPlay: (station: UserStation) => void;
  onSave: (station: UserStation) => void;
  onDelete: (id: string) => void;
};

export function MyStations({
  city,
  stations,
  playingId,
  onClose,
  onPlay,
  onSave,
  onDelete,
}: Props) {
  const [draft, setDraft] = useState<Draft>(empty);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  useDialogFocus(sheetRef);
  const mine = stations.filter((item) => item.city === city);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function edit(item: UserStation) {
    setError("");
    setDraft({
      id: item.id,
      name: item.name,
      source: item.source,
      genre: item.genre ?? "",
      icon: item.icon,
    });
  }

  async function save() {
    const name = draft.name.trim();
    const source = draft.source.trim();
    if (!name) {
      setError("Add a name.");
      return;
    }
    if (!source) {
      setError("Add a stream link.");
      return;
    }
    const icon = draft.icon.trim();
    if (icon && !/^https:\/\//.test(icon) && [...icon].length > 2) {
      setError("The icon should be an emoji or an https image link.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/check-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: source }),
      });
      const body = (await res.json()) as { ok?: boolean; stream?: string; error?: string };
      if (!res.ok || !body.ok || !body.stream) {
        setError(body.error || "That link did not return audio.");
        return;
      }
      const previous = stations.find((item) => item.id === draft.id);
      onSave({
        id: draft.id ?? newUserId(),
        name,
        source,
        stream: body.stream,
        genre: draft.genre || null,
        icon,
        city,
        created: previous?.created ?? Date.now(),
      });
      setDraft(empty());
    } catch {
      setError("Could not check that link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={sheetRef} tabIndex={-1} className="mine-sheet" role="dialog" aria-label="Favorites">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg tracking-wide text-chrome">Favorites</h2>
        <button type="button" className="city-dismiss" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="mt-1 text-xs text-steel">
        You are responsible for having the rights to anything you add.
      </p>
      <form
        className="mine-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label>
          Name
          <input
            value={draft.name}
            maxLength={60}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </label>
        <label>
          Stream or archive.org link
          <input
            value={draft.source}
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="https://"
            onChange={(event) => setDraft({ ...draft, source: event.target.value })}
          />
        </label>
        <label>
          Genre
          <select
            value={draft.genre}
            onChange={(event) => setDraft({ ...draft, genre: event.target.value as GenreId | "" })}
          >
            <option value="">Optional</option>
            {GENRES.map((genre) => (
              <option key={genre.id} value={genre.id}>
                {genreLabel(genre.id)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Icon
          <input
            value={draft.icon}
            placeholder="Emoji or https image"
            onChange={(event) => setDraft({ ...draft, icon: event.target.value })}
          />
        </label>
        {error ? (
          <p className="mine-error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="city-choice" disabled={busy}>
          {busy ? "Checking audio…" : draft.id ? "Save changes" : "Add station"}
        </button>
      </form>
      <div className="mine-list">
        {mine.length === 0 ? (
          <p className="scan-note">No stations saved in this city yet.</p>
        ) : null}
        {mine.map((item) => (
          <div key={item.id} className="mine-row">
            <button
              type="button"
              className="station-pick"
              aria-current={playingId === item.id ? "true" : undefined}
              onClick={() => onPlay(item)}
            >
              <span className="truncate font-display text-sm tracking-wide">
                {item.icon && !item.icon.startsWith("http") ? `${item.icon} ` : ""}
                {item.name}
              </span>
              <span className="eyebrow shrink-0 text-cyan">Yours</span>
            </button>
            <div className="mine-actions">
              <button type="button" aria-label={`Edit ${item.name}`} onClick={() => edit(item)}>
                Edit
              </button>
              <button
                type="button"
                aria-label={`Delete ${item.name}`}
                onClick={() => {
                  onDelete(item.id);
                  // The row, and the button that had focus, is about to go.
                  sheetRef.current?.focus({ preventScroll: true });
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
