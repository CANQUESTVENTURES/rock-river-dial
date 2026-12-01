import { useEffect, useRef, useState } from "react";
import { STATIONS, stationById } from "@/lib/stations";

const BATCH = 8;

async function checkBatch(ids: string[]): Promise<{ up: string[]; down: string[] }> {
  const res = await fetch(`/api/links?ids=${encodeURIComponent(ids.join(","))}`);
  if (!res.ok) return { up: [], down: ids };
  const body = (await res.json()) as { up?: string[]; down?: string[] };
  return { up: body.up ?? [], down: body.down ?? ids };
}

export function LinkDock({ onReady }: { onReady: (ids: string[]) => void }) {
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState(0);
  const [call, setCall] = useState("Dial");
  const [quiet, setQuiet] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const total = STATIONS.length;
  const ratio = total === 0 ? 0 : Math.min(1, done / total);

  useEffect(() => {
    let stop = false;
    const ids = STATIONS.map((station) => station.id);
    setDone(0);
    setQuiet(null);
    setFailed(false);
    setCall("Dial");

    void (async () => {
      const up = new Set<string>();
      let pending = ids.slice();
      for (let pass = 0; pass < 2 && pending.length > 0; pass++) {
        const again: string[] = [];
        const batches: string[][] = [];
        for (let index = 0; index < pending.length; index += BATCH) batches.push(pending.slice(index, index + BATCH));
        let cursor = 0;
        const workers = Math.min(2, batches.length);
        await Promise.all(
          Array.from({ length: workers }, async () => {
            while (!stop) {
              const batch = batches[cursor];
              cursor += 1;
              if (!batch) return;
              setCall(pass === 0 ? (stationById(batch[0] ?? "")?.call ?? "Dial") : "Retry");
              const result = await checkBatch(batch).catch(() => ({ up: [] as string[], down: batch }));
              if (stop) return;
              for (const id of result.up) up.add(id);
              if (pass === 0) {
                again.push(...result.down);
                setDone((current) => Math.min(total, current + batch.length));
              }
            }
          }),
        );
        pending = again.filter((id) => !up.has(id));
      }
      if (stop) return;
      if (up.size === 0) {
        setFailed(true);
        return;
      }
      setQuiet(ids.length - up.size);
      setDone(total);
      setCall("Dial set");
      readyRef.current([...up]);
    })();

    return () => {
      stop = true;
    };
  }, [attempt, total]);

  return (
    <div className="link-dock">
      <div className="mx-auto flex w-full max-w-xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="eyebrow text-cyan">{failed ? "No carrier" : quiet === null ? "Linking the dial" : "Dial set"}</p>
            <p className="eyebrow shrink-0 text-steel">
              {quiet === null ? `${done} / ${total}` : `${total - quiet} live${quiet > 0 ? ` · ${quiet} quiet` : ""}`}
            </p>
          </div>
          <div className="boot-bar mt-1.5" aria-hidden="true">
            <i style={{ transform: `scaleX(${failed ? 1 : ratio})` }} />
          </div>
          <p className="mt-1 truncate font-display text-xs tracking-wide text-chrome">{failed ? "Nothing answered" : call}</p>
        </div>
        {failed ? (
          <button type="button" className="scan-listen shrink-0" onClick={() => setAttempt((value) => value + 1)}>
            Retry
          </button>
        ) : null}
      </div>
    </div>
  );
}
