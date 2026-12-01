import { useEffect, useRef } from "react";
import { radio } from "@/lib/radio-engine";

export const COLOR_MAPS = [
  { id: "amber", label: "Plasma" },
  { id: "phosphor", label: "Laser" },
  { id: "glacier", label: "Ion" },
  { id: "ink", label: "Flare" },
  { id: "thermal", label: "Acid" },
] as const;

export type ColorMapId = (typeof COLOR_MAPS)[number]["id"];

const MAP_INDEX: Record<ColorMapId, number> = {
  amber: 0,
  phosphor: 1,
  glacier: 2,
  ink: 3,
  thermal: 4,
};

const BINS = 128;
const F_MIN = 30;
const F_MAX = 16000;

function hexRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  if (!Number.isFinite(n)) return [0.24, 0.91, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const VERT = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const DRAW = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uPrev;
uniform sampler2D uSpec;
uniform vec2 uTouch;
uniform float uTouchAmp;
uniform float uDecay;
uniform float uSpread;
uniform float uGlow;
uniform float uLive;
uniform float uHalf;
uniform vec3 uLine;
uniform int uMap;

vec3 gradient(int mapId, float t) {
  vec3 a;
  vec3 b;
  vec3 c;
  if (mapId == 1) {
    a = vec3(0.1, 1.0, 0.3);
    b = vec3(1.0, 0.95, 0.1);
    c = vec3(1.0, 0.3, 0.0);
  } else if (mapId == 2) {
    a = vec3(0.15, 0.4, 1.0);
    b = vec3(0.6, 0.15, 1.0);
    c = vec3(1.0, 0.25, 0.9);
  } else if (mapId == 3) {
    a = vec3(1.0, 0.08, 0.5);
    b = vec3(1.0, 0.4, 0.05);
    c = vec3(1.0, 0.9, 0.2);
  } else if (mapId == 4) {
    a = vec3(0.2, 1.0, 0.4);
    b = vec3(1.0, 0.1, 0.95);
    c = vec3(0.25, 0.5, 1.0);
  } else {
    a = vec3(1.0, 0.05, 0.6);
    b = vec3(0.15, 0.9, 1.0);
    c = vec3(0.5, 0.1, 1.0);
  }
  return mix(mix(a, b, smoothstep(0.0, 0.55, t)), c, smoothstep(0.45, 1.0, t));
}

float specAt(float x) {
  return texture(uSpec, vec2(clamp(x, 0.0, 1.0), 0.5)).r;
}
float kickAt(float x) {
  return texture(uSpec, vec2(clamp(x, 0.0, 1.0), 0.5)).g;
}

void main() {
  if (uHalf > 0.5 && vUv.y > 0.5) {
    frag = vec4(0.0);
    return;
  }
  vec3 history = texture(uPrev, vUv).rgb * uDecay;
  float x = vUv.x;
  float bleed = mix(0.0, 0.028, uSpread);
  float spec = max(specAt(x), max(specAt(x - bleed), specAt(x + bleed)) * 0.8);
  float kick = max(kickAt(x), max(kickAt(x - bleed), kickAt(x + bleed)));
  float origin = mix(0.5, 0.25, uHalf);
  float y = abs(vUv.y - origin) * mix(2.0, 4.0, uHalf);
  float reach = spec * mix(0.45, 1.35, uSpread);
  float column = smoothstep(reach + 0.015, reach * 0.12, y) * spec;
  float spine = exp(-pow(y * 8.0, 2.0)) * spec;
  float guide = exp(-pow(y * 16.0, 2.0)) * 0.45;
  float flash = kick * exp(-y * y * mix(22.0, 2.2, clamp(kick, 0.0, 1.0)));
  float streak = kick * exp(-pow(y * 14.0, 2.0));
  vec3 tint = uLine;
  vec3 white = mix(vec3(1.0), uLine, 0.45);
  vec3 col = history;
  if (uLive > 0.5) {
    col += uLine * guide;
    col += tint * column * 0.85;
    col += white * spine * 1.35;
    col += mix(white, tint, 0.35) * (flash * 0.55 + streak * 0.35);
  }
  float luma = max(col.r, max(col.g, col.b));
  frag = vec4(min(col, vec3(1.15)), clamp(luma, 0.0, 0.88));
}`;

type SurfaceProps = {
  sound: boolean;
  half?: boolean;
  line?: string;
};

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? "";
    gl.deleteShader(shader);
    throw new Error(log || "shader compile failed");
  }
  return shader;
}

export function FluidSurface({ sound, half = false, line = "#3de7ff" }: SurfaceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef({ sound, half, line });
  propsRef.current = { sound, half, line };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
    });
    if (!gl || gl.isContextLost()) return;

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, DRAW);
    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(prog));
      return;
    }

    const tri = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tri);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const specTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, specTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, BINS, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    function makeTarget(w: number, h: number) {
      const tex = gl!.createTexture()!;
      gl!.bindTexture(gl!.TEXTURE_2D, tex);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, w, h, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
      const fbo = gl!.createFramebuffer()!;
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, fbo);
      gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, tex, 0);
      return { tex, fbo };
    }

    let viewW = 2;
    let viewH = 2;
    let targets = [makeTarget(2, 2), makeTarget(2, 2)];
    let curr = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const w = Math.max(2, Math.floor(canvas!.clientWidth * dpr));
      const h = Math.max(2, Math.floor(canvas!.clientHeight * dpr));
      if (canvas!.width !== w || canvas!.height !== h) {
        canvas!.width = w;
        canvas!.height = h;
      }
      if (w === viewW && h === viewH) return;
      for (const target of targets) {
        gl!.deleteTexture(target.tex);
        gl!.deleteFramebuffer(target.fbo);
      }
      viewW = w;
      viewH = h;
      targets = [makeTarget(w, h), makeTarget(w, h)];
      curr = 0;
      clear();
    }

    function clear() {
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
      gl!.viewport(0, 0, viewW, viewH);
      gl!.clearColor(0, 0, 0, 0);
      for (const target of targets) {
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, target.fbo);
        gl!.clear(gl!.COLOR_BUFFER_BIT);
      }
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    }

    const loc = {
      prev: gl.getUniformLocation(prog, "uPrev"),
      spec: gl.getUniformLocation(prog, "uSpec"),
      touch: gl.getUniformLocation(prog, "uTouch"),
      touchAmp: gl.getUniformLocation(prog, "uTouchAmp"),
      decay: gl.getUniformLocation(prog, "uDecay"),
      spread: gl.getUniformLocation(prog, "uSpread"),
      glow: gl.getUniformLocation(prog, "uGlow"),
      live: gl.getUniformLocation(prog, "uLive"),
      half: gl.getUniformLocation(prog, "uHalf"),
      line: gl.getUniformLocation(prog, "uLine"),
      map: gl.getUniformLocation(prog, "uMap"),
    };

    const raw = new Uint8Array(2048);
    const env = new Float32Array(BINS);
    const pixels = new Uint8Array(BINS * 4);

    resize();
    const resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(canvas);

    let raf = 0;
    function frame() {
      raf = requestAnimationFrame(frame);
      if (document.hidden || gl!.isContextLost()) return;
      const { sound: audible, half: halfOn, line: lineHex } = propsRef.current;
      const rgb = hexRgb(lineHex);
      const { bins, rate } = audible ? radio.copySpectrum(raw) : { bins: 0, rate: 48000 };
      const hz = rate / Math.max(2, bins * 2);
      for (let i = 0; i < BINS; i++) {
        let shaped = 0;
        if (bins > 8) {
          const f0 = F_MIN * Math.pow(F_MAX / F_MIN, i / BINS);
          const f1 = F_MIN * Math.pow(F_MAX / F_MIN, (i + 1) / BINS);
          let b0 = Math.max(1, Math.floor(f0 / hz));
          let b1 = Math.min(bins - 1, Math.ceil(f1 / hz));
          if (b1 <= b0) b1 = Math.min(bins - 1, b0 + 1);
          let sum = 0;
          let count = 0;
          for (let b = b0; b <= b1; b++) {
            sum += raw[b] ?? 0;
            count += 1;
          }
          shaped = Math.pow(count ? sum / count / 255 : 0, 0.6);
        }
        const prev = env[i] ?? 0;
        env[i] = prev + (shaped - prev) * 0.045;
        const kick = Math.max(0, (env[i] ?? 0) - prev);
        const o = i * 4;
        pixels[o] = Math.min(255, Math.round((env[i] ?? 0) * 255));
        pixels[o + 1] = Math.min(255, Math.round(kick * 900));
        pixels[o + 2] = 0;
        pixels[o + 3] = 255;
      }

      gl!.bindTexture(gl!.TEXTURE_2D, specTex);
      gl!.texSubImage2D(gl!.TEXTURE_2D, 0, 0, 0, BINS, 1, gl!.RGBA, gl!.UNSIGNED_BYTE, pixels);

      const next = curr ^ 1;
      gl!.disable(gl!.BLEND);
      gl!.useProgram(prog);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, targets[next]!.fbo);
      gl!.viewport(0, 0, viewW, viewH);
      gl!.activeTexture(gl!.TEXTURE0);
      gl!.bindTexture(gl!.TEXTURE_2D, targets[curr]!.tex);
      gl!.activeTexture(gl!.TEXTURE1);
      gl!.bindTexture(gl!.TEXTURE_2D, specTex);
      gl!.uniform1i(loc.prev, 0);
      gl!.uniform1i(loc.spec, 1);
      gl!.uniform2f(loc.touch, 0.5, 0.5);
      gl!.uniform1f(loc.touchAmp, 0);
      gl!.uniform1f(loc.decay, 0.08);
      gl!.uniform1f(loc.spread, 0);
      gl!.uniform1f(loc.glow, 1);
      gl!.uniform1f(loc.live, 1);
      gl!.uniform1f(loc.half, halfOn ? 1 : 0);
      gl!.uniform3f(loc.line, rgb[0], rgb[1], rgb[2]);
      gl!.uniform1i(loc.map, 0);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);

      gl!.disable(gl!.BLEND);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
      gl!.viewport(0, 0, canvas!.width, canvas!.height);
      gl!.activeTexture(gl!.TEXTURE0);
      gl!.bindTexture(gl!.TEXTURE_2D, targets[next]!.tex);
      gl!.uniform1i(loc.prev, 0);
      gl!.uniform1f(loc.decay, 1);
      gl!.uniform1f(loc.live, 0);
      gl!.uniform1f(loc.touchAmp, 0);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      curr = next;
    }

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      gl.deleteProgram(prog);
      gl.deleteTexture(specTex);
      gl.deleteBuffer(tri);
      for (const target of targets) {
        gl.deleteTexture(target.tex);
        gl.deleteFramebuffer(target.fbo);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-[2] h-full w-full"
      aria-hidden="true"
    />
  );
}
