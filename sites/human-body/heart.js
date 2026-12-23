// The heart lab: a schematic, deterministic model of one heartbeat. Pure functions, no DOM.
//
// Timing. One beat lasts T = 60 / rate. Both the QT interval and the pumping phase (from the first
// deflection of the QRS to the closing of the aortic valve, "QS2") get shorter as the pulse rises, but less than the pause
// between the beats does. The model lets them follow the square root of T (the shape known as
// Bazett's formula): QT = 0.39·√T and QS2 = 0.405·√T seconds. The unit tests compare that with the straight
// lines measured by Boudoulas and others (1981) at resting rates.
// Simplified on purpose: pressures and the stroke volume do not change with the rate, and the curves
// are smooth shapes with textbook levels, not a simulation of flow.
export const RATE = Object.freeze({ min: 40, max: 200, step: 1, def: 70 });
export const STROKE = Object.freeze({ min: 40, max: 150, step: 5, def: 70 });
export const EJECTION_FRACTION = 0.6;

/** A whole number inside the limits, or null. */
export function clampTo(limits, value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(limits.max, Math.max(limits.min, Math.round(value / limits.step) * limits.step));
}
const need = (value, limits) => {
  if (!(value >= limits.min && value <= limits.max)) throw new RangeError("outside the limits");
};

/** Litres a minute: rate (beats/min) × stroke volume (ml) / 1000. */
export const cardiacOutput = (rate, stroke) => (rate * stroke) / 1000;
/** Seconds for a volume of blood (litres) to be pumped once. */
export const turnoverTime = (litres, output) => (output > 0 && litres >= 0 ? (litres / output) * 60 : 0);

/** Lengths in seconds for one beat at a rate. PR shortens from 0.16 s at rest to 0.12 s. */
export function timing(rate) {
  need(rate, RATE);
  const period = 60 / rate;
  const root = Math.sqrt(period);
  const pr = Math.min(0.17, Math.max(0.12, 0.16 - (rate - 60) * 0.0004));
  const qrs = 0.09;
  const qt = 0.39 * root;
  const qs2 = 0.405 * root;
  const isovolumic = 0.05 * Math.min(1, root); // valves closed while the pressure builds up
  const electromechanical = 0.045; // from the first wave of the QRS to the closing of the mitral valve
  const relaxation = 0.07 * Math.min(1, period);
  const refill = qs2 + relaxation;
  return { period, pr, qrs, qt, qs2, close: electromechanical, open: electromechanical + isovolumic, shut: qs2, refill, atrial: Math.max(refill + 0.01, period - pr + 0.06) };
}

const mod = (t, T) => ((t % T) + T) % T;
const bump = (t, at, width) => Math.exp(-(((t - at) / width) ** 2) / 2);
const ease = (x) => { const v = Math.min(1, Math.max(0, x)); return v * v * (3 - 2 * v); };

/** The schematic ECG (lead II, millivolts) t seconds after the QRS begins. */
export function ecg(t, rate) {
  const { period, pr, qt } = timing(rate);
  const u = mod(t, period);
  let sum = 0;
  for (const shift of [-period, 0, period]) {
    const v = u + shift;
    sum += 0.15 * bump(v, 0.045 - pr, 0.02) - 0.1 * bump(v, 0.012, 0.006) + 1.1 * bump(v, 0.035, 0.011) - 0.22 * bump(v, 0.062, 0.009) + 0.3 * bump(v, qt - 0.075 * Math.min(1, Math.sqrt(period)), 0.036 * Math.min(1, Math.sqrt(period)));
  }
  return sum;
}

export const PHASES = Object.freeze(["filling", "atria", "squeeze", "eject", "relax"]);
/** Which part of the beat it is. */
export function phase(t, rate) {
  const m = timing(rate);
  const u = mod(t, m.period);
  if (u < m.close) return "atria";
  if (u < m.open) return "squeeze";
  if (u < m.shut) return "eject";
  if (u < m.refill) return "relax";
  return u >= m.atrial ? "atria" : "filling";
}

/** Volume of the left ventricle (ml): full at the end of the atrial beat, stroke volume lower when emptied. */
export function volume(t, rate, stroke) {
  need(stroke, STROKE);
  const m = timing(rate);
  const u = mod(t, m.period);
  const full = stroke / EJECTION_FRACTION;
  const low = full - stroke;
  if (u < m.open) return full;
  if (u < m.shut) return full - stroke * ease(((u - m.open) / (m.shut - m.open)) ** 0.8);
  if (u < m.refill) return low;
  // Early quick filling brings about four fifths, the beat of the atria the rest.
  const first = 0.8 * ease((u - m.refill) / Math.min(0.28, m.period - m.refill));
  const second = 0.2 * ease((u - m.atrial) / (m.period - m.atrial));
  return low + stroke * (first + second);
}

/** Schematic pressures in mmHg: { ventricle, aorta }. The aorta moves between 80 and 120. */
export function pressure(t, rate) {
  const m = timing(rate);
  const u = mod(t, m.period);
  const notch = 98;
  const peak = 0.55;
  const during = (x) => (x < peak ? 80 + 40 * Math.sin((x / peak) * (Math.PI / 2)) : 120 - (120 - notch) * ((x - peak) / (1 - peak)) ** 1.6);
  let aorta;
  if (u >= m.open && u < m.shut) aorta = during((u - m.open) / (m.shut - m.open));
  else {
    // Falls evenly on a logarithmic scale from the closing of the valve to the next opening.
    const x = mod(u - m.shut, m.period) / (m.period - m.shut + m.open);
    aorta = notch * (80 / notch) ** x + 3 * Math.exp(-(((x - 0.09) / 0.05) ** 2) / 2);
  }
  let ventricle;
  if (u < m.close) ventricle = 9;
  else if (u < m.open) ventricle = 9 + 71 * ease((u - m.close) / (m.open - m.close));
  else if (u < m.shut) ventricle = during((u - m.open) / (m.shut - m.open));
  else if (u < m.refill) ventricle = 4 + (notch - 4) * (1 - ease((u - m.shut) / (m.refill - m.shut)));
  else ventricle = 4 + 2 * ease((u - m.refill) / (m.atrial - m.refill)) + 3 * ease((u - m.atrial) / (m.period - m.atrial));
  return { ventricle, aorta };
}

/** How full the atria are, 0–1 (only for the drawing). */
export function atrium(t, rate) {
  const m = timing(rate);
  const u = mod(t, m.period);
  if (u >= m.atrial) return 0.75 - 0.55 * ease((u - m.atrial) / (m.period - m.atrial));
  if (u < m.refill) return 0.2 + 0.8 * ease(u / m.refill);
  return 1 - 0.25 * ease((u - m.refill) / (m.atrial - m.refill));
}
/** Valves: the ones between the chambers and the ones to the arteries. */
export const valves = (t, rate) => { const p = phase(t, rate); return { inlet: p === "filling" || p === "atria", outlet: p === "eject" }; };
/** The share of a beat in which the heart muscle pumps (squeezing and emptying). */
export function pumpingShare(rate) {
  const m = timing(rate);
  return (m.shut - m.close) / m.period;
}

/** Carries the place in the beat over to a new rate, so that the curve does not jump. */
export const rescale = (t, from, to) => (mod(t, 60 / from) / (60 / from)) * (60 / to);

// --- Counting your own pulse -------------------------------------------------------------------------
export const TAPS = Object.freeze({ min: 5, keep: 13, shortest: 200, longest: 3000 });
/** Adds a tap (ms). Too fast is a bounce and is ignored; after a long pause the count starts again. */
export function addTap(taps, time) {
  if (typeof time !== "number" || !Number.isFinite(time)) return taps;
  const last = taps.at(-1);
  if (last === undefined) return [time];
  if (time - last < TAPS.shortest) return taps;
  if (time - last > TAPS.longest) return [time];
  return [...taps, time].slice(-TAPS.keep);
}
/** Beats a minute from the middle (median) interval between the taps, or null when there are too few. */
export function tapRate(taps) {
  if (taps.length < TAPS.min) return null;
  const gaps = taps.slice(1).map((t, i) => t - taps[i]).sort((a, b) => a - b);
  const mid = gaps.length >> 1;
  const median = gaps.length % 2 ? gaps[mid] : (gaps[mid - 1] + gaps[mid]) / 2;
  return Math.round(60000 / median);
}
