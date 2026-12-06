import { useEffect, useRef } from "react";
import { APP_NAME } from "@/lib/app-meta";
import type { Station } from "@/lib/stations";
import type { Now } from "@/lib/use-now-playing";

type Controls = {
  power: boolean;
  station: Station | null;
  label: string;
  now: Now | null;
  onPlay: () => void;
  onPause: () => void;
  onSeek: (direction: -1 | 1) => void;
};

function artworkFor(station: Station | null): MediaImage[] {
  const generated = station
    ? `/api/art?id=${encodeURIComponent(station.id)}&call=${encodeURIComponent(station.call)}&name=${encodeURIComponent(station.name)}`
    : "/icon-512.png";
  const own =
    station?.icon && /^https:\/\//.test(station.icon)
      ? [{ src: station.icon, sizes: "512x512", type: "image/png" } satisfies MediaImage]
      : [];
  return [
    ...own,
    { src: generated, sizes: "512x512", type: "image/svg+xml" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
  ];
}

/** Lock-screen and headset controls, plus station info on the lock screen. */
export function useMediaSession(controls: Controls) {
  const latest = useRef(controls);
  latest.current = controls;

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => latest.current.onPlay()],
      ["pause", () => latest.current.onPause()],
      ["stop", () => latest.current.onPause()],
      ["previoustrack", () => latest.current.onSeek(-1)],
      ["nexttrack", () => latest.current.onSeek(1)],
    ];
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        /* action not supported here */
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          session.setActionHandler(action, null);
        } catch {
          /* ignore */
        }
      }
    };
  }, []);

  const { power, station, label, now } = controls;
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const session = navigator.mediaSession;
    session.playbackState = power ? "playing" : "paused";
    if (!power) return;
    const name = station?.name ?? "Between stations";
    session.metadata = new MediaMetadata({
      title: now?.title || name,
      artist: now?.artist || (station ? `${name} · ${label}` : label),
      album: now?.title ? `${name} · ${label}` : APP_NAME,
      artwork: artworkFor(station),
    });
  }, [power, station, label, now]);
}
