import { stationById, type Band } from "@/lib/stations";

const HOLD =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

export type AirStatus = "off" | "tuning" | "live" | "static" | "lost";

type StatusHandler = (status: AirStatus) => void;

/**
 * One audio graph for the whole radio: station audio (same-origin proxy so
 * the analyser can see it) mixed with analog hiss between stations.
 */
export class RadioEngine {
  private audio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private master: GainNode | null = null;
  private staticGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private freq = new Uint8Array(0);
  private time = new Uint8Array(0);
  private env = new Float32Array(32);
  private bassEnv = 0;
  private generation = 0;
  private playGen = 0;
  private retries = 0;
  private retryTimer = 0;
  private stationId: string | null = null;
  private volume = 0.85;
  private hissReduction = false;
  private staticTarget = 0;
  private hissShelf: BiquadFilterNode | null = null;
  private program: GainNode | null = null;
  private mediaGain: GainNode | null = null;
  private noise: AudioBufferSourceNode | null = null;
  private tape: { token: string; index: number; count: number } | null = null;
  private bound = false;
  status: AirStatus = "off";
  onStatus: StatusHandler | null = null;

  attach(audio: HTMLAudioElement) {
    this.detach();
    this.audio = audio;
    audio.preload = "none";
    audio.crossOrigin = "anonymous";
    const onPlaying = () => {
      if (!this.stationId) return;
      this.retries = 0;
      this.setStatic(0.012);
      this.setStatus("live");
    };
    const onWaiting = () => {
      if (this.stationId && this.status !== "off") this.setStatus("tuning");
    };
    const onError = () => {
      if (this.playGen !== this.generation) return;
      if (!this.stationId) return;
      this.retry(this.stationId);
    };
    const onEnded = () => {
      if (this.playGen !== this.generation) return;
      if (this.tape && this.audio && this.tape.index + 1 < this.tape.count) {
        this.tape.index += 1;
        this.retries = 0;
        this.playGen = ++this.generation;
        this.audio.loop = false;
        this.audio.src = this.tapeSrc();
        void this.audio.play().catch(() => {
          if (this.playGen !== this.generation) return;
          if (this.stationId) this.retry(this.stationId);
        });
        return;
      }
      if (this.tape) {
        this.setStatic(0);
        this.setStatus("live");
        return;
      }
      if (this.stationId) this.retry(this.stationId);
    };
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("error", onError);
    audio.addEventListener("ended", onEnded);
    this.bound = true;
    this.unbind = () => {
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("error", onError);
      audio.removeEventListener("ended", onEnded);
      this.bound = false;
    };
  }

  private unbind: () => void = () => {};

  detach() {
    this.generation += 1;
    window.clearTimeout(this.retryTimer);
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
    }
    this.unbind();
    this.audio = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.analyser = null;
    this.master = null;
    this.staticGain = null;
    this.hissShelf = null;
    this.program = null;
    this.mediaGain = null;
    this.noise = null;
    this.filter = null;
    this.stationId = null;
    this.setStatus("off");
  }

  private ensureGraph() {
    if (this.ctx || !this.audio) return;
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0;
    const master = ctx.createGain();
    master.gain.value = this.volume;
    const mediaGain = ctx.createGain();
    mediaGain.gain.value = 1;
    const staticGain = ctx.createGain();
    staticGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2200;
    filter.Q.value = 0.55;

    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x1234567;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    noise.connect(filter);
    filter.connect(staticGain);
    staticGain.connect(analyser);

    const hissShelf = ctx.createBiquadFilter();
    hissShelf.type = "highshelf";
    hissShelf.frequency.value = 5200;
    hissShelf.gain.value = 0;

    const program = ctx.createGain();
    program.gain.value = 1;
    const element = ctx.createMediaElementSource(this.audio);
    element.connect(mediaGain);
    mediaGain.connect(hissShelf);
    hissShelf.connect(program);
    program.connect(analyser);
    analyser.connect(master);
    master.connect(ctx.destination);
    noise.start();

    this.ctx = ctx;
    this.analyser = analyser;
    this.master = master;
    this.staticGain = staticGain;
    this.filter = filter;
    this.hissShelf = hissShelf;
    this.program = program;
    this.mediaGain = mediaGain;
    this.noise = noise;
    this.freq = new Uint8Array(analyser.frequencyBinCount);
    this.time = new Uint8Array(analyser.fftSize);
    this.applyHiss();
  }

  private setStatus(status: AirStatus) {
    if (this.status === status) return;
    this.status = status;
    this.onStatus?.(status);
  }

  private tuneFilter(band: Band) {
    if (!this.filter || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freq = band === "fm" ? 2800 : 1300;
    const q = band === "fm" ? 0.45 : 0.7;
    this.filter.frequency.setTargetAtTime(freq, now, 0.08);
    this.filter.Q.setTargetAtTime(q, now, 0.08);
  }

  private setStatic(level: number) {
    this.staticTarget = level;
    this.applyStatic();
  }

  private applyStatic() {
    if (!this.staticGain || !this.ctx) return;
    const level = this.hissReduction ? this.staticTarget * 0.18 : this.staticTarget;
    const now = this.ctx.currentTime;
    this.staticGain.gain.cancelScheduledValues(now);
    this.staticGain.gain.setTargetAtTime(Math.max(0, level), now, 0.06);
  }

  private applyHiss() {
    if (!this.hissShelf || !this.ctx) return;
    this.hissShelf.gain.setTargetAtTime(this.hissReduction ? -16 : 0, this.ctx.currentTime, 0.05);
  }

  setHissReduction(on: boolean) {
    this.hissReduction = on;
    this.applyHiss();
    this.applyStatic();
  }

  /** Silence the station while an outside player, like a scanner page, has the speakers. */
  duck(on: boolean) {
    if (!this.ctx || !this.program) return;
    this.program.gain.setValueAtTime(on ? 0 : 1, this.ctx.currentTime);
  }

  setVolume(volume: number) {
    this.volume = Math.min(1, Math.max(0, volume));
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
  }

  /** User gesture. Starts a station and the audio graph. */
  play(id: string) {
    if (!this.audio) return;
    this.tape = null;
    window.clearTimeout(this.retryTimer);
    this.ensureGraph();
    this.duck(false);
    void this.ctx?.resume();
    this.stationId = id;
    this.retries = 0;
    this.playGen = ++this.generation;
    const station = stationById(id);
    this.tuneFilter(station?.band ?? "fm");
    this.setStatic(0.15);
    this.setStatus("tuning");
    this.audio.loop = false;
    this.audio.src = `/api/air?id=${encodeURIComponent(id)}&t=${Date.now()}`;
    void this.audio.play().catch(() => {
      if (this.playGen !== this.generation) return;
      this.retry(id);
    });
  }

  /** Between stations: hiss only. */
  seek(band: Band) {
    if (!this.audio) return;
    this.tape = null;
    this.ensureGraph();
    this.duck(false);
    void this.ctx?.resume();
    window.clearTimeout(this.retryTimer);
    this.playGen = ++this.generation;
    this.stationId = null;
    this.retries = 0;
    this.audio?.pause();
    this.tuneFilter(band);
    this.setStatic(0.22);
    this.setStatus("static");
  }

  stop() {
    this.duck(false);
    window.clearTimeout(this.retryTimer);
    this.playGen = ++this.generation;
    this.stationId = null;
    this.tape = null;
    this.retries = 0;
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute("src");
      try {
        this.audio.load();
      } catch {
        /* ignore */
      }
    }
    this.setStatic(0);
    this.setStatus("off");
    this.env.fill(0);
  }

  /** User gesture. Keeps iOS audio awake while a show is still being chosen. */
  unlock() {
    if (!this.audio) return;
    this.ensureGraph();
    void this.ctx?.resume();
    const audio = this.audio;
    if (audio.paused || !audio.getAttribute("src")) {
      audio.loop = true;
      audio.src = HOLD;
      void audio.play().catch(() => {});
      return;
    }
    void audio.play().catch(() => {});
  }

  /** A picked archive show. Tracks advance when each file ends. */
  playTape(token: string, count: number, stationId: string) {
    if (!this.audio || count < 1) return;
    window.clearTimeout(this.retryTimer);
    this.ensureGraph();
    this.duck(false);
    void this.ctx?.resume();
    this.tape = { token, index: 0, count };
    this.stationId = stationId;
    this.retries = 0;
    this.playGen = ++this.generation;
    this.tuneFilter("fm");
    this.setStatic(0.08);
    this.setStatus("tuning");
    this.audio.loop = false;
    this.audio.src = this.tapeSrc();
    void this.audio.play().catch(() => {
      if (this.playGen !== this.generation) return;
      this.retry(stationId);
    });
  }

  unavailable() {
    window.clearTimeout(this.retryTimer);
    this.playGen = ++this.generation;
    this.tape = null;
    this.setStatic(0.2);
    this.setStatus("lost");
  }

  private tapeSrc() {
    const tape = this.tape;
    if (!tape) return "";
    return `/api/air?tape=${encodeURIComponent(tape.token)}&n=${tape.index}&t=${Date.now()}`;
  }

  private retry(id: string) {
    if (this.retries >= 2) {
      this.setStatic(0.2);
      this.setStatus("lost");
      return;
    }
    this.retries += 1;
    const wait = 500 * this.retries;
    const gen = this.generation;
    this.retryTimer = window.setTimeout(() => {
      if (gen !== this.generation) return;
      if (!this.audio) return;
      this.setStatus("tuning");
      this.audio.src = this.tape
        ? this.tapeSrc()
        : `/api/air?id=${encodeURIComponent(id)}&t=${Date.now()}`;
      void this.audio.play().catch(() => {
        if (gen !== this.generation) return;
        this.retry(id);
      });
    }, wait);
  }

  /** Smoothed 0–1 spectrum for the fluid. Safe to call every frame. */
  fillBands(out: Float32Array) {
    if (!this.analyser || this.status === "off") {
      for (let i = 0; i < out.length; i++) out[i] = this.env[i] * 0.9;
      return;
    }
    this.analyser.getByteFrequencyData(this.freq);
    const bins = this.freq.length;
    for (let i = 0; i < out.length; i++) {
      const index = Math.min(bins - 1, ((i + 0.5) * bins) / out.length) | 0;
      const raw = Math.pow((this.freq[index] ?? 0) / 255, 0.55);
      const prev = this.env[i] ?? 0;
      const next = raw > prev ? prev + (raw - prev) * 0.72 : prev * 0.82 + raw * 0.18;
      this.env[i] = next;
      out[i] = next;
    }
  }

  /** Raw spectrum, no envelope. The white scope wants every transient. */
  fillSpectrum(out: Float32Array) {
    if (!this.analyser || this.status === "off") {
      out.fill(0);
      return;
    }
    this.analyser.getByteFrequencyData(this.freq);
    const bins = this.freq.length;
    for (let i = 0; i < out.length; i++) {
      const span = Math.max(8, Math.floor(bins * 0.36));
      const index = Math.min(bins - 1, (((i + 0.5) * span) / out.length) | 0);
      out[i] = (this.freq[index] ?? 0) / 255;
    }
  }

  /** Time-domain waveform, −1…1, unsmoothed. */
  fillWave(out: Float32Array) {
    if (!this.analyser || this.status === "off") {
      out.fill(0);
      return;
    }
    this.analyser.getByteTimeDomainData(this.time);
    const step = this.time.length / out.length;
    for (let i = 0; i < out.length; i++) {
      const sample = this.time[Math.min(this.time.length - 1, (i * step) | 0)] ?? 128;
      out[i] = (sample - 128) / 128;
    }
  }

  /** Low-end only, fast attack. The pool listens to this and nothing else. */
  bass(): number {
    if (!this.analyser || this.status === "off") {
      this.bassEnv *= 0.85;
      return this.bassEnv;
    }
    this.analyser.getByteFrequencyData(this.freq);
    let sum = 0;
    const n = Math.min(5, this.freq.length - 1);
    for (let i = 1; i <= n; i++) sum += this.freq[i] ?? 0;
    const raw = Math.pow(sum / (n * 255), 0.65);
    this.bassEnv = raw > this.bassEnv ? this.bassEnv + (raw - this.bassEnv) * 0.85 : this.bassEnv * 0.8;
    return this.bassEnv;
  }

  /** Raw FFT bytes plus the sample rate, for the log spectrum. */
  copySpectrum(target: Uint8Array): { bins: number; rate: number } {
    if (!this.analyser || this.status === "off") return { bins: 0, rate: this.ctx?.sampleRate ?? 48000 };
    this.analyser.getByteFrequencyData(this.freq);
    const bins = Math.min(target.length, this.freq.length);
    target.set(this.freq.subarray(0, bins));
    return { bins: this.freq.length, rate: this.ctx?.sampleRate ?? 48000 };
  }

  level(): number {
    if (!this.analyser || this.status === "off") return 0;
    this.analyser.getByteTimeDomainData(this.time);
    let sum = 0;
    for (let i = 0; i < this.time.length; i++) {
      const v = ((this.time[i] ?? 128) - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / this.time.length) * 4);
  }

  get running(): boolean {
    return this.bound;
  }
}

export const radio = new RadioEngine();
