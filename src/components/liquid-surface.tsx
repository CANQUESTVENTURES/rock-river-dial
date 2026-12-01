import { useEffect, useRef } from "react";
import { type ColorMapId } from "@/components/fluid-surface";
import { radio } from "@/lib/radio-engine";

const MAP_INDEX: Record<ColorMapId, number> = {
  amber: 0,
  phosphor: 1,
  glacier: 2,
  ink: 3,
  thermal: 4,
};

const VERT = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const WAVE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uCurr;
uniform sampler2D uPrev;
uniform vec2 uTexel;
uniform float uDamp;
uniform float uSpeed;
uniform vec4 uImp[16];
uniform int uCount;

void main() {
  vec2 uv = vUv;
  float hC = texture(uCurr, uv).r;
  float hP = texture(uPrev, uv).r;
  float L = texture(uCurr, uv + vec2(-uTexel.x, 0.0)).r;
  float R = texture(uCurr, uv + vec2(uTexel.x, 0.0)).r;
  float U = texture(uCurr, uv + vec2(0.0, uTexel.y)).r;
  float D = texture(uCurr, uv + vec2(0.0, -uTexel.y)).r;
  float propagated = (L + R + U + D) * 0.5 - hP;
  float h = mix(hC, propagated, uSpeed);
  h *= uDamp;
  for (int i = 0; i < 16; i++) {
    if (i >= uCount) break;
    vec2 d = uv - uImp[i].xy;
    h += uImp[i].z * exp(-dot(d, d) * uImp[i].w);
  }
  float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  h *= mix(0.88, 1.0, smoothstep(0.0, 0.06, edge));
  frag = vec4(clamp(h, -1.4, 1.4), 0.0, 0.0, 1.0);
}`;

const CLEAR = `#version 300 es
precision highp float;
out vec4 frag;
void main() { frag = vec4(0.0); }`;

const DRAW = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 frag;
uniform sampler2D uCurr;
uniform vec2 uTexel;
uniform float uTime;
uniform int uMap;

vec3 gradient(int mapId, float t) {
  vec3 a;
  vec3 b;
  vec3 c;
  if (mapId == 1) {
    a = vec3(0.05, 1.0, 0.25);
    b = vec3(1.0, 0.92, 0.05);
    c = vec3(1.0, 0.28, 0.0);
  } else if (mapId == 2) {
    a = vec3(0.1, 0.35, 1.0);
    b = vec3(0.55, 0.15, 1.0);
    c = vec3(1.0, 0.2, 0.85);
  } else if (mapId == 3) {
    a = vec3(1.0, 0.05, 0.45);
    b = vec3(1.0, 0.35, 0.05);
    c = vec3(1.0, 0.85, 0.15);
  } else if (mapId == 4) {
    a = vec3(0.15, 1.0, 0.35);
    b = vec3(0.95, 0.1, 1.0);
    c = vec3(0.2, 0.45, 1.0);
  } else {
    a = vec3(1.0, 0.05, 0.55);
    b = vec3(0.15, 0.85, 1.0);
    c = vec3(0.45, 0.1, 1.0);
  }
  return mix(mix(a, b, smoothstep(0.0, 0.55, t)), c, smoothstep(0.4, 1.0, t));
}

void main() {
  vec2 uv = vUv;
  float h = texture(uCurr, uv).r;
  float hL = texture(uCurr, uv + vec2(-uTexel.x, 0.0)).r;
  float hR = texture(uCurr, uv + vec2(uTexel.x, 0.0)).r;
  float hD = texture(uCurr, uv + vec2(0.0, -uTexel.y)).r;
  float hU = texture(uCurr, uv + vec2(0.0, uTexel.y)).r;
  vec3 n = normalize(vec3((hL - hR) * 3.2, (hD - hU) * 3.2, 0.12));
  float shade = clamp(dot(n, normalize(vec3(-0.25, 0.55, 0.8))), 0.0, 1.0);
  float fres = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.1);
  float crest = clamp(abs(h) * 2.4, 0.0, 1.0);
  vec3 col = vec3(0.96, 0.99, 1.0) * (0.7 + shade * 1.15);
  col += vec3(1.0) * pow(fres, 1.2) * 1.25;
  col += vec3(1.0) * crest * 0.9;
  float body = clamp(0.34 + crest * 1.15 + fres * 0.9, 0.0, 0.94);
  frag = vec4(min(col, vec3(1.2)), body);
}`;

type Props = {
  viscosity: number;
  ripple: number;
  mapId: ColorMapId;
  sound: boolean;
};

type PointerTrail = { x: number; y: number };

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

function program(gl: WebGL2RenderingContext, frag: string) {
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, frag);
  const prog = gl.createProgram();
  if (!prog) throw new Error("program");
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) ?? "link");
  }
  return prog;
}

export function LiquidSurface({ viscosity, ripple, mapId, sound }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef({ viscosity, ripple, mapId, sound });
  propsRef.current = { viscosity, ripple, mapId, sound };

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

    const floatExt = gl.getExtension("EXT_color_buffer_float");
    const internal = floatExt ? gl.RGBA16F : gl.RGBA8;
    const texType = floatExt ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

    let waveProg: WebGLProgram;
    let clearProg: WebGLProgram;
    let drawProg: WebGLProgram;
    try {
      waveProg = program(gl, WAVE);
      clearProg = program(gl, CLEAR);
      drawProg = program(gl, DRAW);
    } catch (error) {
      console.error(error);
      return;
    }

    const tri = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tri);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const targets: { tex: WebGLTexture; fbo: WebGLFramebuffer }[] = [];
    let simW = 2;
    let simH = 2;
    let prev = 0;
    let curr = 1;
    let next = 2;

    function makeTarget(w: number, h: number) {
      const tex = gl!.createTexture()!;
      gl!.bindTexture(gl!.TEXTURE_2D, tex);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, internal, w, h, 0, gl!.RGBA, texType, null);
      const fbo = gl!.createFramebuffer()!;
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, fbo);
      gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, tex, 0);
      return { tex, fbo };
    }

    function zeroAll() {
      gl!.useProgram(clearProg);
      gl!.viewport(0, 0, simW, simH);
      for (const target of targets) {
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, target.fbo);
        gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      }
    }

    function alloc(w: number, h: number) {
      for (const target of targets) {
        gl!.deleteTexture(target.tex);
        gl!.deleteFramebuffer(target.fbo);
      }
      targets.length = 0;
      simW = w;
      simH = h;
      for (let i = 0; i < 3; i++) targets.push(makeTarget(w, h));
      prev = 0;
      curr = 1;
      next = 2;
      zeroAll();
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const w = Math.max(2, Math.floor(canvas!.clientWidth * dpr));
      const h = Math.max(2, Math.floor(canvas!.clientHeight * dpr));
      if (canvas!.width !== w || canvas!.height !== h) {
        canvas!.width = w;
        canvas!.height = h;
      }
      const longest = Math.max(canvas!.clientWidth, canvas!.clientHeight);
      const scale = Math.min(0.42, 360 / Math.max(1, longest));
      const sw = Math.max(160, Math.round(canvas!.clientWidth * scale));
      const sh = Math.max(160, Math.round(canvas!.clientHeight * scale));
      if (sw !== simW || sh !== simH) alloc(sw, sh);
    }

    const impulses = new Float32Array(16 * 4);
    const pointers = new Map<number, PointerTrail>();
    let count = 0;
    function push(x: number, y: number, amp: number, sharp: number) {
      if (count >= 16 || amp === 0) return;
      const i = count * 4;
      impulses[i] = x;
      impulses[i + 1] = y;
      impulses[i + 2] = amp;
      impulses[i + 3] = sharp;
      count += 1;
    }

    const waveLoc = {
      curr: gl.getUniformLocation(waveProg, "uCurr"),
      prev: gl.getUniformLocation(waveProg, "uPrev"),
      texel: gl.getUniformLocation(waveProg, "uTexel"),
      damp: gl.getUniformLocation(waveProg, "uDamp"),
      speed: gl.getUniformLocation(waveProg, "uSpeed"),
      count: gl.getUniformLocation(waveProg, "uCount"),
      imp: gl.getUniformLocation(waveProg, "uImp[0]"),
    };
    const drawLoc = {
      curr: gl.getUniformLocation(drawProg, "uCurr"),
      texel: gl.getUniformLocation(drawProg, "uTexel"),
      time: gl.getUniformLocation(drawProg, "uTime"),
      map: gl.getUniformLocation(drawProg, "uMap"),
    };

    function pointerUv(event: PointerEvent) {
      const rect = canvas!.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) / Math.max(1, rect.width),
        y: 1 - (event.clientY - rect.top) / Math.max(1, rect.height),
      };
    }

    function addStroke(id: number, x: number, y: number) {
      const strength = 0.85 + propsRef.current.ripple * 1.7;
      const prevPt = pointers.get(id);
      if (!prevPt) {
        push(x, y, 0.72 * strength, 12);
        pointers.set(id, { x, y });
        return;
      }
      const dx = x - prevPt.x;
      const dy = y - prevPt.y;
      const dist = Math.hypot(dx, dy);
      const steps = Math.min(10, Math.max(1, Math.ceil(dist / 0.012)));
      for (let s = 1; s <= steps; s++) {
        push(prevPt.x + (dx * s) / steps, prevPt.y + (dy * s) / steps, 0.55 * strength, 16);
      }
      pointers.set(id, { x, y });
    }

    function onDown(event: PointerEvent) {
      canvas!.setPointerCapture(event.pointerId);
      const point = pointerUv(event);
      addStroke(event.pointerId, point.x, point.y);
    }
    function onMove(event: PointerEvent) {
      if (!pointers.has(event.pointerId)) return;
      const list = event.getCoalescedEvents?.() ?? [event];
      for (const sample of list) {
        const point = pointerUv(sample);
        addStroke(event.pointerId, point.x, point.y);
      }
    }
    function onUp(event: PointerEvent) {
      pointers.delete(event.pointerId);
    }

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);

    resize();
    const resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(canvas);

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let simTime = 0;
    const stepMs = 1000 / 60;

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(48, now - last);
      last = now;
      if (document.hidden || gl!.isContextLost()) return;
      acc += dt;
      let steps = 0;
      const { viscosity: thick, ripple: waveStrength, mapId: map, sound: audible } = propsRef.current;
      const damp = 0.985 - thick * 0.06;
      const speed = 1 - thick * 0.45;
      const bass = audible ? radio.bass() : 0;

      while (acc >= stepMs && steps < 2) {
        acc -= stepMs;
        steps += 1;
        simTime += stepMs / 1000;
        count = 0;
        if (bass > 0.02) {
          push(0.5, 0.55, bass * waveStrength * 0.08, 26);
        }
        gl!.useProgram(waveProg);
        gl!.viewport(0, 0, simW, simH);
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, targets[next]!.fbo);
        gl!.activeTexture(gl!.TEXTURE0);
        gl!.bindTexture(gl!.TEXTURE_2D, targets[curr]!.tex);
        gl!.activeTexture(gl!.TEXTURE1);
        gl!.bindTexture(gl!.TEXTURE_2D, targets[prev]!.tex);
        gl!.uniform1i(waveLoc.curr, 0);
        gl!.uniform1i(waveLoc.prev, 1);
        gl!.uniform2f(waveLoc.texel, 1 / simW, 1 / simH);
        gl!.uniform1f(waveLoc.damp, damp);
        gl!.uniform1f(waveLoc.speed, speed);
        gl!.uniform1i(waveLoc.count, count);
        if (waveLoc.imp) gl!.uniform4fv(waveLoc.imp, impulses);
        gl!.drawArrays(gl!.TRIANGLES, 0, 3);
        prev = curr;
        curr = next;
        next = (next + 1) % 3;
      }

      gl!.useProgram(drawProg);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
      gl!.viewport(0, 0, canvas!.width, canvas!.height);
      gl!.activeTexture(gl!.TEXTURE0);
      gl!.bindTexture(gl!.TEXTURE_2D, targets[curr]!.tex);
      gl!.uniform1i(drawLoc.curr, 0);
      gl!.uniform2f(drawLoc.texel, 1 / simW, 1 / simH);
      gl!.uniform1f(drawLoc.time, simTime);
      gl!.uniform1i(drawLoc.map, MAP_INDEX[map]);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    }

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      gl.deleteProgram(waveProg);
      gl.deleteProgram(clearProg);
      gl.deleteProgram(drawProg);
      gl.deleteBuffer(tri);
      for (const target of targets) {
        gl.deleteTexture(target.tex);
        gl.deleteFramebuffer(target.fbo);
      }
    };
  }, []);

  return (
    <canvas ref={canvasRef} className="absolute inset-0 z-[1] h-full w-full touch-none" aria-hidden="true" />
  );
}
