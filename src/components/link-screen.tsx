import { useEffect, useRef, useState } from "react";
import { checkAll, probedCount } from "@/lib/health";
import { TitleMark } from "@/components/sponsor-slots";
import { IntroSound } from "@/components/intro-sound";

/**
 * A strip along the bottom that checks every station in the background and then
 * hands back the ones that answered. The radio never waits on it.
 */
export function LinkDock({
  onReady,
  sound = false,
  mark = true,
}: {
  onReady: (live: ReadonlySet<string>) => void;
  sound?: boolean;
  mark?: boolean;
}) {
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState({ done: 0, total: 1, call: "Dial" });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    setFailed(false);
    setProgress({ done: 0, total: 1, call: "Dial" });
    void checkAll((done, total, call) => setProgress({ done, total, call }), ctrl.signal).then(
      (up) => {
        if (ctrl.signal.aborted) return;
        if (probedCount(up) === 0) setFailed(true);
        else readyRef.current(up);
      },
    );
    return () => ctrl.abort();
  }, [attempt]);

  return (
    <div className="link-dock" role="status">
      <div className="mx-auto flex w-full max-w-xl items-center gap-3">
        {sound ? <IntroSound /> : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="eyebrow text-cyan">{failed ? "No carrier" : "Linking the dial"}</p>
            <p className="eyebrow shrink-0 text-steel">
              {failed ? "" : `${progress.done} / ${progress.total}`}
            </p>
          </div>
          <div className="boot-bar mt-1.5" aria-hidden="true">
            <i
              style={{
                transform: `scaleX(${failed ? 1 : Math.min(1, progress.done / progress.total)})`,
              }}
            />
          </div>
          <p className="mt-1 truncate font-display text-xs tracking-wide text-chrome">
            {failed ? "Nothing answered. Check the connection." : progress.call}
          </p>
          {mark ? <TitleMark place="link" /> : null}
        </div>
        {failed ? (
          <button type="button" className="retry" onClick={() => setAttempt((value) => value + 1)}>
            Retry
          </button>
        ) : null}
      </div>
    </div>
  );
}
