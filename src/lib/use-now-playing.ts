import { useEffect, useState } from "react";

export type Now = { title: string; artist: string };

/** Polls what the current station says it is playing. */
export function useNowPlaying(stationId: string | null): Now | null {
  const [now, setNow] = useState<Now | null>(null);
  useEffect(() => {
    setNow(null);
    if (!stationId || stationId.startsWith("user-")) return;
    const ctrl = new AbortController();
    const pull = async () => {
      try {
        const res = await fetch(`/api/now?id=${encodeURIComponent(stationId)}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { title?: string; artist?: string };
        if (data.title) setNow({ title: data.title, artist: data.artist ?? "" });
      } catch {
        /* station changed or the cue request failed */
      }
    };
    void pull();
    const soon = window.setTimeout(() => void pull(), 2500);
    const timer = window.setInterval(() => void pull(), 12000);
    return () => {
      ctrl.abort();
      window.clearTimeout(soon);
      window.clearInterval(timer);
    };
  }, [stationId]);
  return now;
}
