import { radio } from "@/lib/radio-engine";

export const BAND_COUNT = 48;

const LOW_HZ = 38;
const HIGH_HZ = 15000;
const BASS_HZ = 150;

/** Time constants in seconds. Fast attack so transients punch, slower release so bars glide down. */
const ATTACK = 0.022;
const RELEASE = 0.15;
const PEAK_HOLD = 0.32;
const PEAK_FALL = 1.6;
const BEAT_GAP = 0.17;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Turns the analyser's raw FFT into what the picture needs: log-spaced bands
 * with per-band auto gain (quiet streams still fill the screen), peak hold,
 * a bass envelope, and a beat pulse from low-end spectral flux.
 *
 * `update` is idempotent per frame stamp, so the background and the dial can
 * both call it from their own animation callbacks.
 */
export class Spectrum {
  readonly bands = new Float32Array(BAND_COUNT);
  readonly peaks = new Float32Array(BAND_COUNT);
  bass = 0;
  beat = 0;
  level = 0;
  /** 0-1, how much audio is actually moving right now. */
  energy = 0;
  hue = 320;

  private readonly hold = new Float32Array(BAND_COUNT);
  private readonly raw = new Float32Array(BAND_COUNT);
  private edges: Uint16Array | null = null;
  private edgesFor = "";
  private agc = 0.5;
  private bassAvg = 0;
  private bassPeak = 0.4;
  private sinceBeat = 1;
  private lastStamp = -1;
  private lastTime = 0;
  calm = false;

  private buildEdges(binCount: number, sampleRate: number) {
    const key = `${binCount}:${sampleRate}`;
    if (this.edges && this.edgesFor === key) return this.edges;
    const nyquist = sampleRate / 2;
    const hz = Math.min(HIGH_HZ, nyquist * 0.98);
    const edges = new Uint16Array(BAND_COUNT + 1);
    for (let i = 0; i <= BAND_COUNT; i++) {
      const f = LOW_HZ * Math.pow(hz / LOW_HZ, i / BAND_COUNT);
      edges[i] = Math.max(1, Math.min(binCount - 1, Math.round((f / nyquist) * binCount)));
    }
    for (let i = 1; i <= BAND_COUNT; i++) {
      if (edges[i]! <= edges[i - 1]!) edges[i] = Math.min(binCount - 1, edges[i - 1]! + 1);
    }
    this.edges = edges;
    this.edgesFor = key;
    return edges;
  }

  update(stamp: number) {
    if (stamp === this.lastStamp) return;
    this.lastStamp = stamp;
    const now = stamp / 1000;
    const dt = Math.min(0.05, Math.max(0.001, this.lastTime ? now - this.lastTime : 0.016));
    this.lastTime = now;

    const data = radio.frequencyData();
    const attack = 1 - Math.exp(-dt / (this.calm ? ATTACK * 3 : ATTACK));
    const release = 1 - Math.exp(-dt / (this.calm ? RELEASE * 1.8 : RELEASE));

    let frameMax = 0;
    let sum = 0;
    if (data) {
      const edges = this.buildEdges(data.length, radio.sampleRate);
      for (let i = 0; i < BAND_COUNT; i++) {
        const from = edges[i]!;
        const to = Math.max(from + 1, edges[i + 1]!);
        let peak = 0;
        let total = 0;
        for (let k = from; k < to; k++) {
          const v = data[k]!;
          total += v;
          if (v > peak) peak = v;
        }
        // Mix of peak and mean: peaks keep highs alive, the mean keeps lows steady.
        const mag = (peak * 0.6 + (total / (to - from)) * 0.4) / 255;
        // Treble tilt: music rolls off ~3-4 dB/octave, so lift the top to balance the picture.
        const tilted = mag * (0.85 + 0.9 * (i / BAND_COUNT));
        this.raw[i] = tilted;
        if (tilted > frameMax) frameMax = tilted;
      }
      // Auto gain: follow the loudest band, rise quickly, fall over a few seconds.
      this.agc =
        frameMax > this.agc
          ? this.agc + (frameMax - this.agc) * 0.35
          : Math.max(0.42, this.agc * (1 - dt * 0.35));
    } else {
      this.raw.fill(0);
      this.agc = Math.max(0.5, this.agc);
    }

    for (let i = 0; i < BAND_COUNT; i++) {
      const target = clamp01(Math.pow(clamp01(this.raw[i]! / this.agc), 1.55) * 1.08);
      const prev = this.bands[i]!;
      const next = prev + (target - prev) * (target > prev ? attack : release);
      this.bands[i] = next;
      sum += next;

      let held = this.hold[i]!;
      if (next >= this.peaks[i]!) {
        this.peaks[i] = next;
        held = PEAK_HOLD;
      } else if (held > 0) {
        held -= dt;
      } else {
        this.peaks[i] = Math.max(next, this.peaks[i]! - PEAK_FALL * dt * (0.4 + this.peaks[i]!));
      }
      this.hold[i] = held;
    }
    this.level = sum / BAND_COUNT;

    // Bass: low bins only, then flux against a slow average for the beat.
    let bassNow = 0;
    if (data) {
      const lastBin = Math.max(2, Math.round((BASS_HZ / (radio.sampleRate / 2)) * data.length));
      let total = 0;
      for (let k = 1; k <= lastBin; k++) total += data[k]!;
      const rawBass = total / (lastBin * 255);
      // Same trick as the bands: judge the low end against its own recent loudness.
      this.bassPeak =
        rawBass > this.bassPeak ? rawBass : Math.max(0.4, this.bassPeak * (1 - dt * 0.3));
      bassNow = Math.pow(rawBass / this.bassPeak, 3.2);
    }
    bassNow = clamp01(bassNow);
    this.bass +=
      (bassNow - this.bass) *
      (bassNow > this.bass ? 1 - Math.exp(-dt / 0.018) : 1 - Math.exp(-dt / 0.16));
    this.sinceBeat += dt;
    const flux = bassNow - this.bassAvg;
    this.bassAvg += (bassNow - this.bassAvg) * (1 - Math.exp(-dt / 0.45));
    if (flux > 0.1 && bassNow > 0.3 && this.sinceBeat > BEAT_GAP) {
      this.beat = 1;
      this.sinceBeat = 0;
    } else {
      this.beat *= Math.exp(-dt / 0.2);
    }

    this.energy += (clamp01(this.level * 3) - this.energy) * (1 - Math.exp(-dt / 0.3));
    // Hue drifts with time and gets shoved around by the beat.
    this.hue = (this.hue + dt * (14 + this.energy * 46) + this.beat * 2.2) % 360;
  }
}

export const spectrum = new Spectrum();
