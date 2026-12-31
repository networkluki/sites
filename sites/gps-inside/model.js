// A slice through the Earth in true scale. In a slice there are two directions (along the ground and up), so a phone
// that also has to find the time needs three satellites. In real space it is four. Metres, seconds, radians.
import { dice } from "./paint.js?v=848fff53ac";

export const C = 299792458;
const GM = 3.986004418e14;
export const EARTH = 6371000;
export const ORBIT = 26561750;
export const MOST = 10; // satellites
const DAY = 86400;
/** The circle speed of the orbit, and how it and gravity change the satellites' clocks (part of the time itself). */
export const SPEED = Math.sqrt(GM / ORBIT);
export const SLOWER = -(SPEED ** 2) / (2 * C * C);
export const FASTER = (62636856 - GM / ORBIT) / (C * C); // 62 636 856 m²/s²: gravity and rotation at sea level
/** Seen from the ground a satellite is back after one turn of the Earth relative to the stars. */
export const TURN = 86164.1;
export const NOISE = 1.2; // metres, the scatter of one measurement
const TAU = Math.PI * 2;
export const wrap = (a) => a - TAU * Math.round(a / TAU);
export const rad = (deg) => (deg * Math.PI) / 180;
export const phone = Object.freeze([0, EARTH]);
export const satellite = (angle) => [ORBIT * Math.sin(angle), ORBIT * Math.cos(angle)];
/** How high above the horizon the phone sees a satellite. */
export function elevation(angle) {
  const [x, y] = satellite(angle);
  return Math.atan2(y - EARTH, Math.abs(x));
}
export const AIRS = Object.freeze({ none: 1, model: 0.4, two: 0 }); // the part of the air's delay that is left
/** Extra metres through the air: little straight above, more when the signal comes in low. */
export const air = (high) => 8 / Math.sqrt(1 - (0.94 * Math.cos(high)) ** 2);
/** The walls of the city: signals lower than this do not come straight in. */
export const WALLS = Object.freeze({ left: rad(58), right: rad(42) });
export const start = () => ({ sats: [-50, -8, 40].map(rad), hours: 0, clock: 0, solve: true, air: "two", city: false, echo: true, speed: true, gravity: true, mixed: false });

/** What the phone hears from every satellite. */
export function listen(s) {
  return s.sats.map((base, i) => {
    const angle = wrap(base + (TAU * s.hours * 3600) / TURN);
    const at = satellite(angle);
    const high = elevation(angle);
    const real = Math.hypot(at[0] - phone[0], at[1] - phone[1]);
    const behind = high < rad(5); // the Earth or the horizon is in the way
    const walled = s.city && high < (angle < 0 ? WALLS.left : WALLS.right);
    // An echo goes to the other wall and back, here 25 m away.
    const echo = walled && s.echo ? 50 * Math.cos(high) : 0;
    const age = s.hours * 3600 + (s.mixed ? (i % 5) * 0.7 * DAY : 0);
    const ahead = age * ((s.speed ? 0 : SLOWER) + (s.gravity ? 0 : FASTER));
    const heard = !behind && (!walled || s.echo);
    return { i, angle, at, high, real, heard, why: behind ? "low" : walled ? "wall" : "", echo, ahead, measured: real + C * (s.clock - ahead) + echo + air(high) * AIRS[s.air] };
  });
}

/** Solves A·x = b for a small square A. Null when there is no single answer. */
function solve(A, b) {
  const n = b.length;
  const m = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c += 1) {
    let best = c;
    for (let r = c + 1; r < n; r += 1) if (Math.abs(m[r][c]) > Math.abs(m[best][c])) best = r;
    if (Math.abs(m[best][c]) < 1e-9) return null;
    [m[c], m[best]] = [m[best], m[c]];
    for (let r = 0; r < n; r += 1) if (r !== c) {
      const f = m[r][c] / m[c][c];
      for (let k = c; k <= n; k += 1) m[r][k] -= f * m[c][k];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}
const normal = (rows) => rows[0].map((_, i) => rows[0].map((__, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)));
const times = (rows, v) => rows[0].map((_, i) => rows.reduce((s, r, k) => s + r[i] * v[k], 0));

/**
 * The place where the rings fit together best. Begins in the middle of the Earth and improves the guess, like real
 * receivers do. fix is null when the satellites are too few or lie so that nothing can be worked out.
 */
export function locate(heard, findTime) {
  const need = findTime ? 3 : 2;
  if (heard.length < need) return { need, fix: null, why: "few" };
  let [x, y, b] = [0, 0, 0];
  let rows = [];
  for (let k = 0; k < 40; k += 1) {
    const left = [];
    rows = heard.map((s) => {
      const [dx, dy] = [x - s.at[0], y - s.at[1]];
      const d = Math.hypot(dx, dy);
      left.push(s.measured - d - b);
      return findTime ? [dx / d, dy / d, 1] : [dx / d, dy / d];
    });
    const step = solve(normal(rows), times(rows, left));
    if (!step || !step.every(Number.isFinite) || Math.hypot(step[0], step[1]) > 1e9) return { need, fix: null, why: "shape" };
    x += step[0];
    y += step[1];
    b += step[2] ?? 0;
    if (Math.hypot(...step) < 1e-5) break;
  }
  const spread = [0, 1].map((i) => solve(normal(rows), rows[0].map((_, j) => (i === j ? 1 : 0))));
  if (spread.some((r) => !r)) return { need, fix: null, why: "shape" };
  const miss = Math.sqrt(heard.reduce((s, h) => s + (h.measured - b - Math.hypot(x - h.at[0], y - h.at[1])) ** 2, 0) / heard.length);
  return { need, fix: [x, y], time: b / C, rows, miss, side: Math.sqrt(spread[0][0]), up: Math.sqrt(spread[1][1]) };
}
/** Many measurements after each other, each a little wrong: how far from the middle every answer lands. */
export function scatter(found, n = 70) {
  if (!found.fix) return [];
  const roll = dice(11);
  const bell = () => Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(TAU * roll());
  const N = normal(found.rows);
  return Array.from({ length: n }, () => {
    const e = found.rows.map(() => bell() * NOISE);
    return solve(N, times(found.rows, e)).slice(0, 2);
  });
}
/** Everything the page shows. */
export function look(s) {
  const all = listen(s);
  const heard = all.filter((h) => h.heard);
  const found = locate(heard, s.solve);
  const off = found.fix ? [found.fix[0] - phone[0], found.fix[1] - phone[1]] : null;
  return { all, heard, found, off, wrong: off ? Math.hypot(...off) : null, blur: found.fix ? NOISE * Math.hypot(found.side, found.up) : null, late: found.fix && s.solve ? found.time - s.clock : null, dots: scatter(found) };
}
/** A place for one more satellite: the middle of the largest gap in the sky. */
export function room(sats) {
  if (!sats.length) return 0;
  const limit = rad(70);
  const seen = [-limit, ...sats.map(wrap).filter((a) => Math.abs(a) < limit).sort((a, b) => a - b), limit];
  let best = 0;
  for (let i = 1; i + 1 < seen.length; i += 1) if (seen[i + 1] - seen[i] > seen[best + 1] - seen[best]) best = i;
  return (seen[best] + seen[best + 1]) / 2;
}

const ring = Array.from({ length: MOST }, (_, i) => wrap(((i * 36 - 18) * Math.PI) / 180));
/** Situations to begin with. */
export const CASES = Object.freeze({
  rings: { sats: [-50, 40].map(rad), solve: false },
  clock: { sats: [-50, -8, 40].map(rad), clock: 0.004, solve: false },
  shape: { sats: [4, 9, 14, 19].map(rad) },
  city: { sats: [-52, -30, 6, 34, 55].map(rad), city: true },
  time: { sats: ring, gravity: false, speed: false, solve: false },
});
export const GOALS = Object.freeze([
  { id: "two", test: (s, v) => v.heard.length === 2 && !s.solve && v.wrong !== null && v.wrong < 50 },
  { id: "clock", test: (s, v) => Math.abs(s.clock) >= 0.001 && v.wrong !== null && v.wrong < 50 },
  { id: "shape", test: (s, v) => v.heard.length >= 3 && v.blur > 60 },
  { id: "city", test: (s, v) => s.city && v.wrong !== null && Math.hypot(v.wrong, v.blur) < 8 },
  { id: "time", test: (s, v) => s.solve && s.hours >= 24 && v.wrong > 5000 },
]);
