import { useEffect, useRef } from "react";
import { BAND_COUNT, spectrum } from "@/lib/spectrum";

type Size = { w: number; h: number; dpr: number };

/** Keeps a canvas matched to its box. Phones are capped below 2x to hold the frame rate. */
function useCanvasSize(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
): React.RefObject<Size> {
  const size = useRef<Size>({ w: 0, h: 0, dpr: 1 });
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const fit = () => {
      const rect = canvas.getBoundingClientRect();
      const cap = rect.width * rect.height > 400_000 ? 1.5 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, cap);
      size.current = { w: Math.max(1, rect.width), h: Math.max(1, rect.height), dpr };
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [canvasRef]);
  return size;
}

const hsl = (h: number, s: number, l: number, a: number) =>
  `hsla(${Math.round(h % 360)},${s}%,${l}%,${a})`;

type Ring = { born: number; hue: number };

/**
 * Full-screen reactive stage behind the cabinet: glowing mirrored spectrum bars
 * with peak caps, a bass aura, and shock rings on each beat. Trails give the
 * glow its persistence without any blur filters.
 */
export function StageVisualizer({ reduced }: { reduced: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvasRef);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;
    const rings: Ring[] = [];
    let raf = 0;
    let quiet = 0;
    let drewIdle = false;
    spectrum.calm = reduced;

    const frame = (stamp: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      spectrum.update(stamp);
      const { w, h, dpr } = size.current;
      const energetic = spectrum.level > 0.004 || spectrum.bass > 0.01;
      quiet = energetic ? 0 : quiet + 1;
      if (quiet > 90 && drewIdle) return;
      drewIdle = quiet > 90;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = reduced ? "#070814" : `rgba(7,8,20,${0.46 - spectrum.energy * 0.12})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      const { bands, peaks, bass, beat, hue } = spectrum;
      const scale = reduced ? 0.55 : 1;
      const aura = Math.max(w, h) * (0.32 + bass * 0.5 * scale);
      const glow = ctx.createRadialGradient(w / 2, h * 0.82, 0, w / 2, h * 0.82, aura);
      glow.addColorStop(0, hsl(hue, 100, 50, 0.08 + bass * 0.34 * scale));
      glow.addColorStop(0.5, hsl(hue + 70, 100, 50, 0.05 + bass * 0.16 * scale));
      glow.addColorStop(1, hsl(hue + 140, 100, 40, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const top = ctx.createRadialGradient(
        w * 0.1,
        0,
        0,
        w * 0.1,
        0,
        Math.max(w, h) * (0.4 + spectrum.level * 0.5),
      );
      top.addColorStop(0, hsl(hue + 190, 100, 55, 0.06 + spectrum.level * 0.3 * scale));
      top.addColorStop(1, hsl(hue + 190, 100, 40, 0));
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, w, h);

      const slot = w / BAND_COUNT;
      const barW = Math.max(2, slot * 0.72);
      const maxH = h * 0.62 * scale;
      for (let i = 0; i < BAND_COUNT; i++) {
        const v = bands[i]!;
        if (v < 0.01 && peaks[i]! < 0.02) continue;
        const x = i * slot + (slot - barW) / 2;
        const barHue = hue + (i / BAND_COUNT) * 170;
        const bh = v * maxH;
        // Soft halo adds light; the core is drawn over it so colours stay saturated instead of burning to white.
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = hsl(barHue, 100, 50, 0.1 + v * 0.1);
        ctx.fillRect(x - barW * 0.6, h - bh - 10, barW * 2.2, bh + 10);
        ctx.fillRect(x - barW * 0.15, 0, barW * 1.3, v * maxH * 0.3);
        ctx.globalCompositeOperation = "source-over";
        const grad = ctx.createLinearGradient(0, h, 0, h - bh);
        grad.addColorStop(0, hsl(barHue, 100, 50, 0.9));
        grad.addColorStop(1, hsl(barHue + 40, 100, 62, 0.75));
        ctx.fillStyle = grad;
        ctx.fillRect(x, h - bh, barW, bh);
        ctx.fillStyle = hsl(barHue + 20, 100, 82, 0.95);
        ctx.fillRect(x, h - peaks[i]! * maxH - 5, barW, 3);
      }
      ctx.globalCompositeOperation = "lighter";

      if (!reduced) {
        if (beat > 0.97) {
          rings.push({ born: stamp, hue: hue + 30 });
          if (rings.length > 4) rings.shift();
        }
        const cx = w / 2;
        const cy = Math.min(h * 0.32, 260);
        for (let i = rings.length - 1; i >= 0; i--) {
          const age = (stamp - rings[i]!.born) / 900;
          if (age >= 1) {
            rings.splice(i, 1);
            continue;
          }
          ctx.lineWidth = 3 + (1 - age) * 7;
          ctx.strokeStyle = hsl(rings[i]!.hue, 100, 62, (1 - age) * 0.55);
          ctx.beginPath();
          ctx.arc(cx, cy, 30 + age * Math.max(w, h) * 0.7, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = "source-over";
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reduced, size]);

  return <canvas ref={canvasRef} className="stage-canvas" aria-hidden="true" />;
}

/** The spectrum drawn inside the dial glass, behind the tick marks so the scale stays readable. */
export function DialSpectrum({ reduced }: { reduced: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const size = useCanvasSize(canvasRef);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let raf = 0;
    let cleared = false;
    const frame = (stamp: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      spectrum.update(stamp);
      const { w, h, dpr } = size.current;
      if (spectrum.level < 0.004) {
        if (!cleared) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);
          cleared = true;
        }
        return;
      }
      cleared = false;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      const slot = w / BAND_COUNT;
      const barW = Math.max(1.5, slot * 0.66);
      const maxH = h * 0.74 * (reduced ? 0.6 : 1);
      const base = h - 2;
      for (let i = 0; i < BAND_COUNT; i++) {
        const v = spectrum.bands[i]!;
        const x = i * slot + (slot - barW) / 2;
        const hue = spectrum.hue + (i / BAND_COUNT) * 150;
        const bh = Math.max(1, v * maxH);
        const grad = ctx.createLinearGradient(0, base, 0, base - bh);
        grad.addColorStop(0, hsl(hue, 100, 55, 0.78));
        grad.addColorStop(1, hsl(hue + 50, 100, 72, 0.35 + v * 0.5));
        ctx.fillStyle = grad;
        ctx.fillRect(x, base - bh, barW, bh);
        ctx.fillStyle = hsl(hue, 100, 88, 0.9);
        ctx.fillRect(x, base - spectrum.peaks[i]! * maxH - 3, barW, 2);
      }
      ctx.globalCompositeOperation = "source-over";
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reduced, size]);

  return <canvas ref={canvasRef} className="dial-spectrum" aria-hidden="true" />;
}
