import { useEffect } from "react";
import { spectrum } from "@/lib/spectrum";

/** Drives the cabinet glow, LED pulse, and needle flare without re-rendering React. */
export function usePulse(targetRef: React.RefObject<HTMLElement | null>, reduced: boolean) {
  useEffect(() => {
    let raf = 0;
    let last = -1;
    const frame = (stamp: number) => {
      raf = requestAnimationFrame(frame);
      const el = targetRef.current;
      if (!el || document.hidden) return;
      spectrum.update(stamp);
      const pulse = reduced
        ? spectrum.energy * 0.5
        : Math.min(1, spectrum.bass * 0.8 + spectrum.beat * 0.45);
      const quantized = Math.round(pulse * 60) / 60;
      if (quantized === last) return;
      last = quantized;
      el.style.setProperty("--pulse", quantized.toFixed(3));
      el.style.setProperty("--hue", String(Math.round(spectrum.hue)));
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [targetRef, reduced]);
}
