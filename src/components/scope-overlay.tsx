import { useEffect, useRef } from "react";
import { radio } from "@/lib/radio-engine";

type Props = {
  sound: boolean;
  expanded?: boolean;
  sensitivity?: number;
  decay?: number;
  spread?: number;
  glow?: number;
  line?: string;
};

const COLS = 96;
const F_MIN = 30;
const F_MAX = 16000;

function lineRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  if (!Number.isFinite(n)) return [61, 231, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Log-frequency EQ, Ableton Spectrum style: bass left, mids center, highs right. */
export function ScopeOverlay({
  sound,
  expanded = false,
  sensitivity = 0.72,
  decay = 0.4,
  spread = 0.62,
  glow = 0.65,
  line = "#3de7ff",
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const soundRef = useRef(sound);
  const expandedRef = useRef(expanded);
  const lookRef = useRef({ sensitivity, decay, spread, glow, line });
  soundRef.current = sound;
  expandedRef.current = expanded;
  lookRef.current = { sensitivity, decay, spread, glow, line };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const raw = new Uint8Array(2048);
    const levels = new Float32Array(COLS);
    const history: Float32Array[] = [];
    let raf = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(2, Math.floor(canvas!.clientWidth * dpr));
      const h = Math.max(2, Math.floor(canvas!.clientHeight * dpr));
      if (canvas!.width !== w || canvas!.height !== h) {
        canvas!.width = w;
        canvas!.height = h;
      }
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();

    function frame() {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      resize();
      const w = canvas!.width;
      const h = canvas!.height;
      ctx!.setTransform(1, 0, 0, 1, 0, 0);
      ctx!.clearRect(0, 0, w, h);
      const { sensitivity: sense, decay: trail, spread: curve, glow: glowAmt, line: lineHex } = lookRef.current;
      const rgb = lineRgb(lineHex);
      const ink = `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;
      const expanded = expandedRef.current;
      const pad = w * (expanded ? 0.04 : 0.1);
      const inner = w - pad * 2;
      const graphH = h * (expanded ? 0.46 : 0.24);
      const floor = h * (expanded ? 0.96 : 0.93);

      const xAt = (freq: number) => {
        const t = Math.log(freq / F_MIN) / Math.log(F_MAX / F_MIN);
        return pad + Math.min(1, Math.max(0, t)) * inner;
      };

      const audible = soundRef.current;
      if (!audible) history.length = 0;

      if (audible) {
      const { bins, rate } = radio.copySpectrum(raw);
      if (bins >= 8) {
      const hzPerBin = rate / (bins * 2);
      const expanded = expandedRef.current;
      const pad = w * (expanded ? 0.04 : 0.1);
      const inner = w - pad * 2;
      const graphH = h * (expanded ? 0.46 : 0.24);
      const floor = h * (expanded ? 0.96 : 0.93);
      const gain = 0.55 + sense * 1.15;

      const xAt = (freq: number) => {
        const t = Math.log(freq / F_MIN) / Math.log(F_MAX / F_MIN);
        return pad + Math.min(1, Math.max(0, t)) * inner;
      };

      for (let i = 0; i < COLS; i++) {
        const f0 = F_MIN * Math.pow(F_MAX / F_MIN, i / COLS);
        const f1 = F_MIN * Math.pow(F_MAX / F_MIN, (i + 1) / COLS);
        let b0 = Math.max(1, Math.floor(f0 / hzPerBin));
        let b1 = Math.min(bins - 1, Math.ceil(f1 / hzPerBin));
        if (b1 <= b0) b1 = Math.min(bins - 1, b0 + 1);
        let sum = 0;
        let count = 0;
        for (let b = b0; b <= b1; b++) {
          sum += raw[b] ?? 0;
          count += 1;
        }
        const mag = count ? sum / count / 255 : 0;
        const db = 20 * Math.log10(Math.max(mag, 0.0012));
        const norm = Math.min(1, Math.max(0, (db + 58) / 58) * gain);
        const prev = levels[i] ?? 0;
        levels[i] = prev + (norm - prev) * 0.18;
      }

      const draw = new Float32Array(COLS);
      const blur = 0.35 + curve * 0.55;
      for (let i = 0; i < COLS; i++) {
        const a = levels[Math.max(0, i - 2)] ?? 0;
        const b = levels[Math.max(0, i - 1)] ?? 0;
        const c = levels[i] ?? 0;
        const d = levels[Math.min(COLS - 1, i + 1)] ?? 0;
        const e = levels[Math.min(COLS - 1, i + 2)] ?? 0;
        draw[i] = c * (1 - blur) + ((a + b + d + e) / 4) * blur;
      }

      const toPoints = (src: Float32Array) => {
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i < COLS; i++) {
          pts.push({
            x: pad + ((i + 0.5) / COLS) * inner,
            y: floor - (src[i] ?? 0) * graphH,
          });
        }
        return pts;
      };

      const strokeCurve = (pts: { x: number; y: number }[]) => {
        const first = pts[0];
        if (!first) return;
        ctx!.beginPath();
        ctx!.moveTo(first.x, first.y);
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[Math.max(0, i - 1)]!;
          const p1 = pts[i]!;
          const p2 = pts[i + 1]!;
          const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
          ctx!.bezierCurveTo(
            p1.x + (p2.x - p0.x) / 6,
            p1.y + (p2.y - p0.y) / 6,
            p2.x - (p3.x - p1.x) / 6,
            p2.y - (p3.y - p1.y) / 6,
            p2.x,
            p2.y,
          );
        }
        ctx!.stroke();
      };

      const ghosts = 3 + Math.round(trail * 7);
      history.unshift(Float32Array.from(draw));
      if (history.length > ghosts) history.length = ghosts;

      ctx!.lineJoin = "round";
      ctx!.lineCap = "round";
      for (let g = history.length - 1; g >= 1; g--) {
        const ghost = history[g];
        if (!ghost) continue;
        const fade = (1 - g / history.length) * (0.05 + trail * 0.16);
        ctx!.strokeStyle = `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]} / ${fade})`;
        ctx!.lineWidth = Math.max(1, h * 0.0016);
        ctx!.shadowBlur = 0;
        strokeCurve(toPoints(ghost));
      }

      const live = toPoints(draw);
      const liveFirst = live[0];
      const liveLast = live[live.length - 1];
      if (liveFirst && liveLast) {
        ctx!.beginPath();
        ctx!.moveTo(liveFirst.x, floor);
        for (let i = 0; i < live.length - 1; i++) {
          const p0 = live[Math.max(0, i - 1)]!;
          const p1 = live[i]!;
          const p2 = live[i + 1]!;
          const p3 = live[Math.min(live.length - 1, i + 2)]!;
          if (i === 0) ctx!.lineTo(p1.x, p1.y);
          ctx!.bezierCurveTo(
            p1.x + (p2.x - p0.x) / 6,
            p1.y + (p2.y - p0.y) / 6,
            p2.x - (p3.x - p1.x) / 6,
            p2.y - (p3.y - p1.y) / 6,
            p2.x,
            p2.y,
          );
        }
        ctx!.lineTo(liveLast.x, floor);
        ctx!.closePath();
        ctx!.fillStyle = `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]} / 0.16)`;
        ctx!.fill();
      }

      ctx!.shadowColor = ink;
      ctx!.shadowBlur = 8 + glowAmt * (expanded ? 28 : 16);
      ctx!.strokeStyle = ink;
      ctx!.lineWidth = Math.max(1.4, h * (expanded ? 0.0045 : 0.0026));
      strokeCurve(live);
      ctx!.shadowBlur = 0;

      ctx!.strokeStyle = "rgba(255,255,255,0.22)";
      ctx!.lineWidth = 1;
      for (const freq of [700]) {
        const x = xAt(freq);
        ctx!.beginPath();
        ctx!.moveTo(x, floor);
        ctx!.lineTo(x, floor - graphH);
        ctx!.stroke();
      }

      ctx!.fillStyle = `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]} / 0.8)`;
      ctx!.font = `${Math.max(11, Math.round(h * (expanded ? 0.028 : 0.016)))}px "Share Tech Mono", ui-monospace, monospace`;
      ctx!.textAlign = "center";
      ctx!.textBaseline = "bottom";
      const labelY = floor - 4;
      ctx!.fillText("LO", (xAt(30) + xAt(700)) / 2, labelY);
      ctx!.fillText("HI", (xAt(700) + xAt(16000)) / 2, labelY);
      }
      }
    }

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-[3] h-full w-full"
      aria-hidden="true"
    />
  );
}
