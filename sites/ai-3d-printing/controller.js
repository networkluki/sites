// Toy closed-loop control: the same disturbances hit an open-loop printer (fixed command) and
// a closed-loop one (a PI controller acting on a noisy, slightly delayed sensor signal).
// All plant numbers are illustrative, chosen to make the behaviour visible – not printer data.

import { clamp, gaussian, makeRng } from "./rng.js";

export const MODES = {
  temperature: {
    unit: "°C",
    setpoint: 210,
    duration: 120,
    dt: 0.05,
    sensorLag: 2, // s, thermistor
    noise: 0.5, // °C standard deviation
    uRange: [0, 1], // heater duty cycle
    kp: { min: 0, max: 0.3, step: 0.01, initial: 0.05 },
    ki: { min: 0, max: 0.03, step: 0.001, initial: 0.005 },
    disturbances: ["fan", "speedup"],
  },
  flow: {
    unit: "%",
    setpoint: 100,
    duration: 60,
    dt: 0.02,
    sensorLag: 0.3, // s, e.g. a camera measuring the line width
    noise: 1.5, // % standard deviation
    uRange: [0.5, 1.5], // extrusion multiplier
    kp: { min: 0, max: 0.05, step: 0.001, initial: 0.01 },
    ki: { min: 0, max: 0.1, step: 0.002, initial: 0.03 },
    disturbances: ["diameter", "clog"],
  },
};
export const MODE_IDS = Object.keys(MODES);

// Temperature plant: C·dT/dt = P·u − h·(T − Tamb) − losses.
const HEATER_W = 40;
const HEAT_CAP = 2; // J/K
const LOSS = 0.08; // W/K
const AMBIENT = 25;
const FAN_LOSS = 0.01; // W/K extra when the part-cooling fan is on
const SPEEDUP_W = 2; // W extra to melt more plastic when printing faster
// Flow plant: dF/dt = (100·u·area·clog − F)/τ.
const MELT_TAU = 0.5;

export function normalizeParams(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const mode = MODE_IDS.includes(src.mode) ? src.mode : "temperature";
  const m = MODES[mode];
  const on = (key) => (src.disturbances && typeof src.disturbances === "object" ? Boolean(src.disturbances[key]) : true);
  return {
    mode,
    kp: clamp(src.kp ?? m.kp.initial, m.kp.min, m.kp.max),
    ki: clamp(src.ki ?? m.ki.initial, m.ki.min, m.ki.max),
    disturbances: Object.fromEntries(m.disturbances.map((d) => [d, on(d)])),
    noise: src.noise === undefined ? true : Boolean(src.noise),
    seed: Math.trunc(clamp(src.seed ?? 7, 1, 1e9)),
  };
}

/** Disturbance inputs at time t (shared by both loops so the comparison is fair). */
export function disturbanceAt(mode, d, t) {
  if (mode === "temperature") {
    return { fan: d.fan && t >= 30 ? 1 : 0, speedup: d.speedup && t >= 75 ? 1 : 0 };
  }
  // ±2 % filament diameter ripple → about ±4 % cross-section; a partial clog from 20 s.
  const area = d.diameter ? (1 + 0.02 * Math.sin((2 * Math.PI * t) / 12)) ** 2 : 1;
  const clog = d.clog && t >= 20 ? 0.8 : 1;
  return { area, clog };
}

/** Feed-forward command that holds the setpoint when nothing is disturbed. */
export function nominalCommand(mode) {
  if (mode === "temperature") return (LOSS * (MODES.temperature.setpoint - AMBIENT)) / HEATER_W;
  return 1;
}

function derivative(mode, value, u, dist) {
  if (mode === "temperature") {
    const loss = LOSS * (value - AMBIENT) + dist.fan * FAN_LOSS * (value - AMBIENT) + dist.speedup * SPEEDUP_W;
    return (HEATER_W * u - loss) / HEAT_CAP;
  }
  return (100 * u * dist.area * dist.clog - value) / MELT_TAU;
}

/**
 * Simulate both loops. Returns sampled series (every `every` steps) and error statistics
 * computed on the true value (not the noisy sensor).
 */
export function simulate(input, { every = 5 } = {}) {
  const p = normalizeParams(input);
  const m = MODES[p.mode];
  const rng = makeRng(p.seed);
  const steps = Math.round(m.duration / m.dt);
  const u0 = nominalCommand(p.mode);
  const [umin, umax] = m.uRange;
  let open = m.setpoint;
  let closed = m.setpoint;
  let sensorOpen = m.setpoint;
  let sensorClosed = m.setpoint;
  let integral = 0;
  let u = u0;
  const t = [];
  const openS = [];
  const closedS = [];
  const command = [];
  let sqOpen = 0;
  let sqClosed = 0;
  let maxOpen = 0;
  let maxClosed = 0;
  for (let i = 0; i <= steps; i += 1) {
    const time = i * m.dt;
    const dist = disturbanceAt(p.mode, p.disturbances, time);
    // Sensors: first-order lag plus noise.
    const a = m.dt / (m.sensorLag + m.dt);
    sensorOpen += a * (open - sensorOpen);
    sensorClosed += a * (closed - sensorClosed);
    const measured = sensorClosed + (p.noise ? gaussian(rng) * m.noise : 0);
    // PI controller with conditional integration (anti-windup).
    const error = m.setpoint - measured;
    const unclamped = u0 + p.kp * error + p.ki * (integral + error * m.dt);
    u = Math.min(umax, Math.max(umin, unclamped));
    if (u === unclamped) integral += error * m.dt;
    if (i % every === 0) {
      t.push(time);
      openS.push(open);
      closedS.push(closed);
      command.push(u);
    }
    const eo = open - m.setpoint;
    const ec = closed - m.setpoint;
    sqOpen += eo * eo;
    sqClosed += ec * ec;
    maxOpen = Math.max(maxOpen, Math.abs(eo));
    maxClosed = Math.max(maxClosed, Math.abs(ec));
    open += derivative(p.mode, open, u0, dist) * m.dt;
    closed += derivative(p.mode, closed, u, dist) * m.dt;
  }
  return {
    params: p,
    setpoint: m.setpoint,
    unit: m.unit,
    t,
    open: openS,
    closed: closedS,
    command,
    rmsOpen: Math.sqrt(sqOpen / (steps + 1)),
    rmsClosed: Math.sqrt(sqClosed / (steps + 1)),
    maxOpen,
    maxClosed,
  };
}
