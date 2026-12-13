// Optional generated sound (Web Audio, no audio files). Off by default: the AudioContext
// is only created when the reader turns sound on. Everything is quiet by design: the
// master gain never exceeds MAX_GAIN, and the implosion is a soft, low thump with a
// gradual attack instead of a bang.
//
// The AudioContext constructor and timers are injected so the engine can be unit-tested
// with fakes in Node.

import { MAX_DEPTH, clampDepth } from "./depth.js";

export const MAX_GAIN = 0.22; // master gain at volume 1
export const SONAR_ZONE = Object.freeze({ from: 1000, to: 4000 }); // the midnight zone
const RAMP = 0.25; // s, time constant for smooth parameter changes
const SURF_GAIN = 0.3; // surf level at the surface, before the master gain

// Drone low-pass cutoff in Hz: bright near the surface, dark and muffled at depth.
export function droneCutoff(depth) {
  const d = clampDepth(depth);
  return 90 + 900 * Math.exp(-d / 1200);
}

// Drone base pitch in Hz, sinking slightly with depth.
export function droneFrequency(depth) {
  return 55 - 14 * (clampDepth(depth) / MAX_DEPTH);
}

export function inSonarZone(depth) {
  const d = clampDepth(depth);
  return d >= SONAR_ZONE.from && d < SONAR_ZONE.to;
}

// Zone ambience: lapping surf near the surface that fades out by SURF_DEPTH, and a
// slower, shallower wobble of the drone in the hadal zone.
export const SURF_DEPTH = 60; // m
export const HADAL_FROM = 6000; // m
export function ambience(depth) {
  const d = clampDepth(depth);
  const hadal = d >= HADAL_FROM;
  return {
    surf: Math.max(0, 1 - d / SURF_DEPTH) ** 2,
    lfoRate: hadal ? 0.035 : 0.08,
    lfoDepth: hadal ? 18 : 30,
  };
}

export class OceanSound {
  #Ctor;
  #setTimeout;
  #clearTimeout;
  #random;
  #ctx = null;
  #nodes = null;
  #enabled = false;
  #hidden = false;
  #volume = 0.5;
  #depth = 0;
  #tunedDepth = -Infinity;
  #status = "ok";
  #sonarTimer = 0;
  #creakTimer = 0;

  // Timer defaults are wrapped: browsers throw "Illegal invocation" if setTimeout is
  // called as a method of another object.
  constructor({
    AudioContext: Ctor,
    setTimeout: st = (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: ct = (id) => globalThis.clearTimeout(id),
    random = Math.random,
  } = {}) {
    this.#Ctor = typeof Ctor === "function" ? Ctor : null;
    this.#setTimeout = st;
    this.#clearTimeout = ct;
    this.#random = random;
  }

  get supported() {
    return this.#Ctor !== null;
  }

  get enabled() {
    return this.#enabled;
  }

  get created() {
    return this.#ctx !== null;
  }

  get volume() {
    return this.#volume;
  }

  // Turn sound on. Must be called from a user gesture so the browser allows playback.
  enable() {
    if (!this.supported) return false;
    if (!this.#ctx) {
      try {
        this.#build();
      } catch {
        this.#ctx = null;
        this.#nodes = null;
        return false;
      }
    }
    this.#enabled = true;
    this.#apply();
    return true;
  }

  disable() {
    this.#enabled = false;
    this.#apply();
  }

  setVolume(volume) {
    const v = Number(volume);
    this.#volume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : this.#volume;
    if (this.#ctx) this.#setMaster();
  }

  setHidden(hidden) {
    this.#hidden = Boolean(hidden);
    if (this.#ctx) this.#apply();
  }

  setDepth(depth) {
    const d = clampDepth(depth);
    const moved = Math.abs(d - this.#tunedDepth) >= 1;
    this.#depth = d;
    if (!this.#ctx) return;
    this.#schedule();
    if (!moved) return; // scroll frames arrive often; retune only when the depth really changed
    this.#tunedDepth = d;
    const now = this.#ctx.currentTime;
    this.#nodes.filter.frequency.setTargetAtTime(droneCutoff(this.#depth), now, RAMP);
    this.#nodes.osc1.frequency.setTargetAtTime(droneFrequency(this.#depth), now, RAMP);
    this.#nodes.osc2.frequency.setTargetAtTime(droneFrequency(this.#depth) * 1.5, now, RAMP);
    const amb = ambience(this.#depth);
    this.#nodes.surfGain.gain.setTargetAtTime(amb.surf * SURF_GAIN, now, RAMP);
    this.#nodes.lfo.frequency.setTargetAtTime(amb.lfoRate, now, 2);
    this.#nodes.lfoGain.gain.setTargetAtTime(amb.lfoDepth, now, 2);
  }

  // A ping from the sonar panel, then its echoes: [delay in s, peak gain] pairs, delays
  // already sped up for listening. Plays only while sound is on; returns whether it did.
  ping(echoes = []) {
    if (!this.#ctx || !this.#audible()) return false;
    this.#ping(0, 0.2);
    for (const [delay, peak] of echoes) {
      if (Number.isFinite(delay) && delay >= 0 && delay <= 10) this.#ping(delay, Math.min(0.2, Math.max(0.01, Number(peak) || 0.05)));
    }
    return true;
  }

  setStatus(status) {
    const previous = this.#status;
    this.#status = status;
    if (!this.#ctx) return;
    if (status === "lost" && previous !== "lost" && this.#audible()) this.#thump();
    this.#schedule();
  }

  // --- internals ---------------------------------------------------------------

  #audible() {
    return this.#enabled && !this.#hidden;
  }

  #build() {
    const ctx = new this.#Ctor();
    this.#ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = droneCutoff(this.#depth);
    filter.Q.value = 0.7;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.5;
    filter.connect(droneGain);
    droneGain.connect(master);

    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.value = droneFrequency(this.#depth);
    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.value = droneFrequency(this.#depth) * 1.5;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.35;
    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);

    // A slow wobble of the filter keeps the drone from sounding static.
    const amb = ambience(this.#depth);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = amb.lfoRate;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = amb.lfoDepth;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    // Two seconds of white noise, reused for every hull creak and looped for the surf.
    const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = this.#random() * 2 - 1;

    // Surf: low-passed noise whose level swells slowly like waves, faded out with depth.
    const surf = ctx.createBufferSource();
    surf.buffer = noise;
    surf.loop = true;
    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = "lowpass";
    surfFilter.frequency.value = 550;
    const waves = ctx.createGain();
    waves.gain.value = 0.55;
    const wavesLfo = ctx.createOscillator();
    wavesLfo.frequency.value = 0.12;
    const wavesDepth = ctx.createGain();
    wavesDepth.gain.value = 0.4;
    wavesLfo.connect(wavesDepth);
    wavesDepth.connect(waves.gain);
    const surfGain = ctx.createGain();
    surfGain.gain.value = amb.surf * SURF_GAIN;
    surf.connect(surfFilter);
    surfFilter.connect(waves);
    waves.connect(surfGain);
    surfGain.connect(master);

    osc1.start();
    osc2.start();
    lfo.start();
    wavesLfo.start();
    surf.start();
    this.#nodes = { master, filter, osc1, osc2, noise, lfo, lfoGain, surfGain };
  }

  #setMaster() {
    const target = this.#audible() ? this.#volume * MAX_GAIN : 0;
    this.#nodes.master.gain.setTargetAtTime(target, this.#ctx.currentTime, 0.08);
  }

  #apply() {
    this.#setMaster();
    if (this.#audible()) {
      if (this.#ctx.state !== "running") this.#ctx.resume?.()?.catch?.(() => {});
    } else if (this.#ctx.state === "running") {
      this.#ctx.suspend?.()?.catch?.(() => {});
    }
    this.#schedule();
  }

  // Start or stop the sonar and creak loops to match the depth, status and visibility.
  #schedule() {
    const sonar = this.#audible() && inSonarZone(this.#depth);
    if (sonar && !this.#sonarTimer) this.#sonarTimer = this.#setTimeout(() => this.#sonarTick(), 600);
    if (!sonar && this.#sonarTimer) {
      this.#clearTimeout(this.#sonarTimer);
      this.#sonarTimer = 0;
    }
    const creak = this.#audible() && this.#status === "strain";
    if (creak && !this.#creakTimer) this.#creakTimer = this.#setTimeout(() => this.#creakTick(), 300);
    if (!creak && this.#creakTimer) {
      this.#clearTimeout(this.#creakTimer);
      this.#creakTimer = 0;
    }
  }

  #sonarTick() {
    this.#sonarTimer = 0;
    if (!(this.#audible() && inSonarZone(this.#depth))) return;
    this.#ping(0, 0.22);
    this.#ping(0.45, 0.07); // faint echo
    this.#sonarTimer = this.#setTimeout(() => this.#sonarTick(), 5000 + this.#random() * 2500);
  }

  #creakTick() {
    this.#creakTimer = 0;
    if (!(this.#audible() && this.#status === "strain")) return;
    this.#creak();
    this.#creakTimer = this.#setTimeout(() => this.#creakTick(), 1200 + this.#random() * 2000);
  }

  #envelope(gain, start, peak, attack, decay) {
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
  }

  #ping(delay, peak) {
    const ctx = this.#ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 1150;
    const gain = ctx.createGain();
    this.#envelope(gain, start, peak, 0.01, 1.1);
    osc.connect(gain);
    gain.connect(this.#nodes.master);
    osc.start(start);
    osc.stop(start + 1.2);
  }

  #creak() {
    const ctx = this.#ctx;
    const start = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.#nodes.noise;
    source.playbackRate.value = 0.6 + this.#random() * 0.4;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.setValueAtTime(180 + this.#random() * 240, start);
    band.frequency.linearRampToValueAtTime(120 + this.#random() * 120, start + 0.5);
    band.Q.value = 9;
    const gain = ctx.createGain();
    this.#envelope(gain, start, 0.35, 0.06, 0.5);
    source.connect(band);
    band.connect(gain);
    gain.connect(this.#nodes.master);
    source.start(start);
    source.stop(start + 0.6);
  }

  // A muted, low thump: soft 60 ms attack, falling pitch, low-pass filtered.
  #thump() {
    const ctx = this.#ctx;
    const start = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(60, start);
    osc.frequency.exponentialRampToValueAtTime(28, start + 0.9);
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 160;
    const gain = ctx.createGain();
    this.#envelope(gain, start, 0.55, 0.06, 1.6);
    osc.connect(low);
    low.connect(gain);
    gain.connect(this.#nodes.master);
    osc.start(start);
    osc.stop(start + 1.8);
  }
}
