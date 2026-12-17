// Timeline of the impact animation: the entry streak, a soft flash, then rings that grow at the
// real speeds of the earthquake waves, the ejecta and the air blast, shown faster than real time
// by a fixed factor (the clock shows the real time). Pure, no DOM.
import { C, ejectaArrival } from "./physics.js?v=1838b64ad6";

export const ENTRY_SECONDS = 0.9;
export const FLASH_SECONDS = 0.6;
export const RING_SECONDS = 9; // animation time for the air blast to reach the target distance
export const MIN_TARGET = 50e3; // m

/**
 * Builds the timeline for an impact result and its zone radii. `extent` is the largest distance
 * (m) worth showing on the current map; the blast ring reaches min(extent, windows zone) at the end.
 */
export function timeline(res, zones, extent) {
  const zb = res.blastAltitude || 0;
  const target = Math.max(MIN_TARGET, Math.min(extent, Math.max(zones.windows * 1.15, MIN_TARGET)));
  const blastTime = Math.hypot(target, zb) / C.c0; // real seconds for the blast to reach `target`
  const speedup = Math.max(1, blastTime / RING_SECONDS);
  const ejecta = res.crater && res.surfaceEnergy / C.JPerMt >= 200; // ejecta reach beyond the fireball
  return {
    speedup,
    target,
    burstAltitude: zb,
    seismic: res.magnitude !== null && res.magnitude >= 2,
    ejecta,
    craterRadius: res.crater ? res.crater.diameter / 2 : 0,
    duration: ENTRY_SECONDS + FLASH_SECONDS + blastTime / speedup,
  };
}

/** Distance (m) that ballistic ejecta have reached after `t` real seconds (bisection on Eqs. 49–52). */
export function ejectaReach(t, maxDistance = Math.PI * C.RE) {
  if (!(t > 0)) return 0;
  if (ejectaArrival(maxDistance) <= t) return maxDistance;
  let lo = 0;
  let hi = maxDistance;
  for (let i = 0; i < 50; i += 1) {
    const mid = (lo + hi) / 2;
    if (ejectaArrival(Math.max(mid, 1)) <= t) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * The state of the animation `elapsed` seconds after it started:
 * { phase: "entry" | "flash" | "rings" | "done", entry (0–1), flash (0–1, opacity),
 *   time (real seconds since the impact), seismic, blast, ejecta (ring radii in m, 0 if none) }.
 */
export function frameAt(tl, elapsed) {
  const t = Math.max(0, elapsed);
  if (t < ENTRY_SECONDS) return { phase: "entry", entry: t / ENTRY_SECONDS, flash: 0, time: 0, seismic: 0, blast: 0, ejecta: 0 };
  const after = t - ENTRY_SECONDS;
  const flash = after < FLASH_SECONDS ? 0.6 * (1 - after / FLASH_SECONDS) : 0;
  const done = t >= tl.duration;
  const real = Math.min(after * tl.speedup, (tl.duration - ENTRY_SECONDS) * tl.speedup);
  const slant = C.c0 * real;
  const blast = slant > tl.burstAltitude ? Math.sqrt(slant * slant - tl.burstAltitude * tl.burstAltitude) : 0;
  return {
    phase: done ? "done" : after < FLASH_SECONDS ? "flash" : "rings",
    entry: 1,
    flash: done ? 0 : flash,
    time: real,
    seismic: tl.seismic ? Math.min(Math.PI * C.RE, C.vSeismic * real) : 0,
    blast,
    ejecta: tl.ejecta ? Math.max(tl.craterRadius, ejectaReach(real)) : 0,
  };
}
