// The equations: a SEIR model solved with the classical fourth-order Runge–Kutta method, for one
// population or for two towns with travel, and the formulas that follow from it. Pure.
//
//   dS/dt = −λS   dE/dt = λS − σE   dI/dt = σE − γI   dR/dt = (1−f)γI   dD/dt = fγI
//   λ = β · (infectious among the living), σ = 1/incubation, γ = 1/infectious period
//
// Protected by vaccine (V) stands beside: V does not change by itself.

/** Order of the values for each town in a state vector. */
export const PARTS = 6; // S, E, I, R, D, V
export const ISOLATED_CONTACTS = 0.2; // an isolated person keeps a fifth of the contacts

/** Rate of change of a state vector with one or two towns. p: { beta, sigma, gamma, fatality, travel } */
export function rates(y, p, out = new Float64Array(y.length)) {
  const towns = y.length / PARTS;
  const alive = (k) => y[k * PARTS] + y[k * PARTS + 1] + y[k * PARTS + 2] + y[k * PARTS + 3] + y[k * PARTS + 5];
  const ill = (k) => y[k * PARTS + 2];
  const away = towns === 2 ? p.travel : 0;
  // The share of infectious people among those who are in town k today.
  const share = (k) => {
    const n = (1 - away) * alive(k) + (away ? away * alive(1 - k) : 0);
    return n > 0 ? ((1 - away) * ill(k) + (away ? away * ill(1 - k) : 0)) / n : 0;
  };
  for (let k = 0; k < towns; k += 1) {
    const o = k * PARTS;
    const force = p.beta * ((1 - away) * share(k) + (away ? away * share(1 - k) : 0));
    const infected = force * y[o];
    const becomesIll = p.sigma * y[o + 1];
    const ends = p.gamma * y[o + 2];
    out[o] = -infected;
    out[o + 1] = infected - becomesIll;
    out[o + 2] = becomesIll - ends;
    out[o + 3] = (1 - p.fatality) * ends;
    out[o + 4] = p.fatality * ends;
    out[o + 5] = 0;
  }
  return out;
}

/** One step of dt days with RK4; returns a new state. */
export function rk4(y, p, dt) {
  const n = y.length;
  const at = (k, h) => y.map((v, i) => v + k[i] * h);
  const k1 = rates(y, p);
  const k2 = rates(at(k1, dt / 2), p);
  const k3 = rates(at(k2, dt / 2), p);
  const k4 = rates(at(k3, dt), p);
  const next = new Float64Array(n);
  for (let i = 0; i < n; i += 1) next[i] = y[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  return next;
}

/** Solves the plain model from fractions: { r0, incubation, infectious, s0, i0, days }. Returns daily [t, S, E, I, R]. */
export function curve({ r0, incubation, infectious, s0 = 0.999, i0 = 0.001, days = 200, stepsPerDay = 10 }) {
  const p = { beta: r0 / infectious, sigma: 1 / incubation, gamma: 1 / infectious, fatality: 0, travel: 0 };
  let y = Float64Array.from([s0, 0, i0, 0, 0, Math.max(0, 1 - s0 - i0)]);
  const out = [[0, y[0], y[1], y[2], y[3]]];
  for (let d = 1; d <= days; d += 1) {
    for (let k = 0; k < stepsPerDay; k += 1) y = rk4(y, p, 1 / stepsPerDay);
    out.push([d, y[0], y[1], y[2], y[3]]);
  }
  return out;
}

/** The share that must be immune for an outbreak to shrink: 1 − 1/R0 (0 when R0 is at most 1). */
export const threshold = (r0) => (r0 > 1 ? 1 - 1 / r0 : 0);

/**
 * The share of everyone who is infected in the end. s0: susceptible share at the start, i0:
 * infected share at the start. Solves s = s0·exp(−R0·(s0 + i0 − s)) for the share s that escapes.
 */
export function finalSize(r0, s0 = 1, i0 = 0) {
  if (!(r0 > 0) || !(s0 > 0)) return Math.max(0, i0);
  let low = 0;
  let high = Math.min(s0, 1 / r0);
  const f = (s) => s - s0 * Math.exp(-r0 * (s0 + i0 - s));
  if (i0 === 0 && r0 * s0 <= 1) return 0;
  for (let k = 0; k < 80; k += 1) {
    const mid = (low + high) / 2;
    if (f(mid) < 0) low = mid;
    else high = mid;
  }
  return s0 + i0 - (low + high) / 2;
}

/** Early growth rate per day, from (r + σ)(r + γ) = R·σγ. Negative when the outbreak shrinks. */
export function growthRate(r, incubation, infectious) {
  const s = 1 / incubation;
  const g = 1 / infectious;
  return (-(s + g) + Math.sqrt((s - g) ** 2 + 4 * Math.max(0, r) * s * g)) / 2;
}
/** Days to double at the growth rate r (negative: days to halve); null when nothing changes. */
export const doublingTime = (rate) => (Number.isFinite(rate) && Math.abs(rate) > 1e-9 ? Math.LN2 / rate : null);
