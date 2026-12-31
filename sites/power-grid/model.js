// The power system: four areas in a row, three crossings, one frequency per island. Power in MW, time in seconds.
import { dice } from "./paint.js?v=f7d35752ae";

export const F0 = 50;
export const DAY = 24 * 60; // minutes
export const PACE = 5; // minutes on the clock per second of simulation
/** Rough sizes, close to Sweden in the middle of the 2020s. hydro N is steered, hydro S runs evenly. */
export const AREAS = Object.freeze([
  { id: "se1", load: 1300, hydro: 5300, wind: 3000, nuclear: 0, heat: 100, gas: 0, battery: 50 },
  { id: "se2", load: 1900, hydro: 8000, wind: 6000, nuclear: 0, heat: 200, gas: 0, battery: 150 },
  { id: "se3", load: 10300, hydro: 2600, wind: 4500, nuclear: 6870, heat: 800, gas: 600, battery: 500 },
  { id: "se4", load: 3300, hydro: 350, wind: 2500, nuclear: 0, heat: 300, gas: 600, battery: 300 },
]);
export const LINES = Object.freeze([{ id: "s1", max: 3300 }, { id: "s2", max: 7300 }, { id: "s4", max: 5600 }]);
export const REACTORS = Object.freeze([["O3", 1400], ["F3", 1170], ["R4", 1130], ["F2", 1100], ["R3", 1070], ["F1", 1000]]);
export const SHED = Object.freeze([48.8, 48.6, 48.4, 48.2, 48.0]);
export const BAND = 0.1;
export const NORTH = 13300; // hydro in SE1 and SE2 together
const SHED_PART = 0.07;
const DAMPING = 0.015; // consumption falls 1.5 % when the frequency falls 1 Hz
const INERTIA = { nuclear: 6, hydro: 3.5, heat: 4, gas: 4 }; // seconds
const lerp = (points, x) => {
  let i = 1;
  while (i < points.length - 1 && points[i][0] < x) i += 1;
  const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
  return y0 + (y1 - y0) * Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const toward = (x, to, by) => x + clamp(to - x, -by, by);

/** How much is used over the day, compared with the average. Hours. */
export const dayCurve = (hour) => lerp([[0, 0.88], [3, 0.84], [5, 0.87], [8, 1.09], [11, 1.05], [14, 1.02], [17, 1.1], [20, 1.03], [24, 0.88]], hour);

/** trade: import at midnight, minus is export. wind: [hour, share of all wind power that blows]. events: [hour, name]. */
export const SCENARIOS = Object.freeze({
  calm: { load: 1, wind: [[0, 0.3], [24, 0.3]], events: [] },
  wind: { load: 1, wind: [[0, 0.55], [8, 0.55], [14, 0.06], [24, 0.06]], events: [] },
  reactor: { load: 1, wind: [[0, 0.3], [24, 0.3]], events: [[9, "reactor"], [17, "reactor"]] },
  line: { load: 1.05, trade: -2500, wind: [[0, 0.2], [24, 0.2]], events: [[10, "line2"], [18, "mend2"]] },
  winter: { load: 1.35, trade: 500, wind: [[0, 0.3], [6, 0.12], [24, 0.1]], events: [[17, "reactor"]] },
  y2003: { load: 0.95, trade: 0, wind: [[0, 0.02], [24, 0.02]], events: [[12.5, "reactor"], [14, "horred"]] },
});

export function newGrid(scenario = "calm", seed = 1) {
  const sc = SCENARIOS[scenario];
  const trade = sc.trade ?? -3000;
  const g = {
    scenario, random: dice(seed), t: 0, minute: 0, noise: 0, gust: 0, windLoss: 0,
    reactors: REACTORS.map(() => true),
    set: { hydro: 0, trade, flex: 0, gas: false, reserve: 1400, battery: true, auto: false },
    now: { hydro: 0, trade, flex: 0, gas: 0, gasWait: 0 },
    areas: AREAS.map(() => ({ alive: true, f: F0, shed: 0, back: 1, wait: 0, fcr: 0, battery: 0 })),
    lines: LINES.map((l) => ({ on: true, limit: l.max, heat: 0, flow: 0 })),
    charge: 1, extra: 0, events: [...sc.events], log: [], history: [],
    inBand: 0, lost: 0, low: F0, high: F0, dark: false,
  };
  // Start in balance.
  const b = balance(g);
  g.set.hydro = g.now.hydro = Math.round(clamp(b.use - b.fixed, 0, NORTH));
  const left = b.use - b.fixed - g.now.hydro;
  if (Math.abs(left) > 1) g.set.trade = g.now.trade = clamp(trade + left, -5000, 5000);
  return g;
}
export const hour = (g) => g.minute / 60;
export const over = (g) => g.minute >= DAY || g.areas.every((a) => !a.alive);
export const windShare = (g) => clamp(lerp(SCENARIOS[g.scenario].wind, hour(g)) * (1 - g.windLoss) + g.gust, 0, 1);
export const nuclear = (g) => REACTORS.reduce((sum, [, mw], i) => sum + (g.reactors[i] ? mw : 0), 0);
const northShare = (i) => (i < 2 ? AREAS[i].hydro / NORTH : 0);

/** Production and consumption of one area right now, before the automatic reserves. */
export function area(g, i) {
  const a = AREAS[i];
  const s = g.areas[i];
  if (!s.alive) return { use: 0, hydro: 0, wind: 0, nuclear: 0, heat: 0, gas: 0, trade: 0, reserve: 0, battery: 0, made: 0 };
  const wanted = a.load * SCENARIOS[g.scenario].load * dayCurve(hour(g)) + (i === 2 ? g.extra - g.now.flex : 0) + (g.noise * a.load) / 16800;
  const use = Math.max(0, wanted) * (1 - s.shed * SHED_PART) * s.back * (1 + DAMPING * (s.f - F0));
  const p = {
    use,
    hydro: (i < 2 ? g.now.hydro * northShare(i) : a.hydro * 0.55) * s.back,
    wind: s.windOff ? 0 : a.wind * windShare(g) * s.back,
    nuclear: i === 2 ? nuclear(g) : 0,
    heat: a.heat * s.back,
    gas: a.gas * g.now.gas,
    trade: i > 1 ? g.now.trade / 2 * s.back : 0,
    reserve: s.fcr, battery: s.battery,
  };
  p.made = p.hydro + p.wind + p.nuclear + p.heat + p.gas + p.trade + p.reserve + p.battery;
  return p;
}
function balance(g) {
  const all = AREAS.map((_, i) => area(g, i));
  return { use: all.reduce((s, a) => s + a.use, 0), fixed: all.reduce((s, a) => s + a.made, 0) - g.now.hydro };
}
/** Energy in the spinning machines of an area, in MWs. Wind power and batteries give none here. */
export function spinning(g, i) {
  const s = g.areas[i];
  if (!s.alive) return 0;
  const p = area(g, i);
  return INERTIA.nuclear * p.nuclear + INERTIA.heat * p.heat + INERTIA.gas * p.gas + INERTIA.hydro * Math.max(0.12 * AREAS[i].hydro * s.back, (p.hydro + Math.max(0, p.reserve)) / 0.8);
}
/** Lists of areas that hang together. */
export function islands(g) {
  const out = [];
  for (let i = 0; i < AREAS.length; i += 1) {
    if (!g.areas[i].alive) continue;
    if (i > 0 && g.areas[i - 1].alive && g.lines[i - 1].on) out.at(-1).push(i);
    else out.push([i]);
  }
  return out;
}
const note = (g, id, values = {}) => {
  g.log.push({ minute: Math.round(g.minute), id, values });
  if (g.log.length > 60) g.log.shift();
};

// ---- Things that happen -----------------------------------------------------------------------------

export function cause(g, name) {
  if (name === "reactor") {
    const i = g.reactors.findIndex((on) => on);
    if (i < 0 || !g.areas[2].alive) return false;
    g.reactors[i] = false;
    note(g, "reactor", { name: REACTORS[i][0], mw: REACTORS[i][1] });
  } else if (name === "horred") {
    for (const i of [2, 4]) g.reactors[i] = false;
    g.lines[2].limit = Math.min(g.lines[2].limit, 2200);
    g.lines[1].limit = Math.min(g.lines[1].limit, 6000);
    note(g, "horred");
  } else if (name === "line2") {
    g.lines[1].limit = Math.min(g.lines[1].limit, 4300);
    note(g, "line2");
  } else if (name === "mend2") {
    g.lines[1].limit = LINES[1].max;
    note(g, "mend2");
  } else if (name === "gust") {
    g.windLoss = 1 - (1 - g.windLoss) * 0.5;
    note(g, "gust");
  } else if (name === "factory") {
    g.extra += 800;
    note(g, "factory");
  } else return false;
  return true;
}
function goDark(g, group) {
  for (const i of group) Object.assign(g.areas[i], { alive: false, f: 0, fcr: 0, battery: 0, shed: 0, back: 0 });
  if (group.includes(2)) g.reactors.fill(false); // a stopped reactor needs days, not hours
  g.dark = true;
  note(g, "dark", { areas: group });
}
/** Connects a crossing again. Works between two live islands in step, or from a live area to a dark one. */
export function canJoin(g, k) {
  const [a, b] = [g.areas[k], g.areas[k + 1]];
  if (!a.alive && !b.alive) return "dead";
  if (a.alive && b.alive) {
    if (g.lines[k].on) return "on";
    return Math.abs(a.f - b.f) <= 0.3 ? "ok" : "step";
  }
  return "start";
}
export function join(g, k) {
  const how = canJoin(g, k);
  if (how !== "ok" && how !== "start") return how;
  const line = g.lines[k];
  if (how === "start") {
    const [live, dark] = g.areas[k].alive ? [k, k + 1] : [k + 1, k];
    Object.assign(g.areas[dark], { alive: true, f: g.areas[live].f, back: 0.02, shed: 0, wait: 0, windOff: false });
  }
  Object.assign(line, { on: true, heat: 0 });
  note(g, how === "start" ? "started" : "joined", { line: k });
  return how;
}

// ---- One step ---------------------------------------------------------------------------------------

function machines(g, dt) {
  const { set, now } = g;
  now.hydro = toward(now.hydro, set.hydro, 450 * dt);
  now.trade = toward(now.trade, set.trade, 250 * dt);
  now.flex = toward(now.flex, set.flex, 200 * dt);
  now.gasWait = set.gas ? Math.min(4, now.gasWait + dt) : 0;
  now.gas = toward(now.gas, set.gas && now.gasWait >= 4 ? 1 : 0, 0.25 * dt);
  g.noise += (-g.noise * 0.4 + (g.random() - 0.5) * 260) * dt * 2;
  g.gust += (-g.gust * 0.15 + (g.random() - 0.5) * 0.02) * dt;
  // After a blackout consumers come back little by little, as long as the lines and the frequency can take it.
  g.areas.forEach((s, i) => {
    const full = g.lines.some((l, k) => l.on && (k === i || k === i - 1) && Math.abs(l.flow) > 0.85 * l.limit);
    if (s.alive && s.back < 1 && !full && s.f > 49.85) s.back = Math.min(1, s.back + 0.03 * dt);
  });
}
function reserves(g, group, dt) {
  const f = g.areas[group[0]].f;
  const want = clamp((F0 - f) / 0.5, -1, 1);
  const rooms = group.map((i) => {
    const a = AREAS[i];
    const p = area(g, i);
    return { up: Math.max(0, a.hydro * g.areas[i].back * 0.97 - p.hydro), down: Math.max(0, p.hydro) };
  });
  const all = rooms.reduce((s, r) => s + (want > 0 ? r.up : r.down), 0);
  // The reserve is spread over the hydro power of the whole country; an island only has its own part.
  const whole = AREAS.reduce((s, a) => s + a.hydro, 0);
  const own = group.reduce((s, i) => s + AREAS[i].hydro, 0);
  const size = Math.min(g.set.reserve * Math.min(1, (own / whole) * 1.6), all);
  let charging = 0;
  group.forEach((i, n) => {
    const s = g.areas[i];
    const room = want > 0 ? rooms[n].up : rooms[n].down;
    // Far too high: every water turbine closes, not only the ones that are paid to.
    const brake = f > 50.5 ? Math.min(1, (f - 50.5) / 0.8) * Math.max(0, room - size) : 0;
    const target = all > 0 ? (want * size * room) / all - brake : 0;
    s.fcr += (target - s.fcr) * Math.min(1, dt / 2.2);
    const quick = g.set.battery ? clamp((F0 - f - Math.sign(F0 - f) * 0.05) / 0.25, -1, 1) * (Math.abs(F0 - f) > 0.05 ? 1 : 0) : 0;
    const limit = quick > 0 ? Math.min(1, g.charge / 0.03) : Math.min(1, (1 - g.charge) / 0.03);
    s.battery += (AREAS[i].battery * quick * limit - s.battery) * Math.min(1, dt / 0.25);
    charging += s.battery;
  });
  return charging;
}
function steer(g, dt) {
  // The autopilot: slowly brings the frequency home with hydro power in the north.
  const north = g.areas[1].alive ? g.areas[1] : g.areas[0];
  if (!g.set.auto || !north.alive) return;
  const error = F0 - north.f;
  if (Math.abs(error) > 0.012) g.set.hydro = clamp(g.set.hydro + clamp(error * 2200, -420, 420) * dt, 0, NORTH);
}
function protect(g, group, dt) {
  const s = g.areas[group[0]];
  const steps = SHED.filter((limit) => s.f < limit).length;
  if (steps > Math.min(...group.map((i) => g.areas[i].shed))) {
    const wait = s.wait + dt;
    for (const i of group) g.areas[i].wait = wait;
    if (wait >= 0.2) {
      for (const i of group) {
        g.areas[i].shed = Math.max(g.areas[i].shed, Math.min(steps, g.areas[i].shed + 1));
        g.areas[i].wait = 0;
      }
      note(g, "shed", { areas: group });
    }
  } else for (const i of group) g.areas[i].wait = 0;
  if (s.f > 51.5 && group.some((i) => !g.areas[i].windOff && AREAS[i].wind * windShare(g) > 50)) {
    for (const i of group) g.areas[i].windOff = true;
    note(g, "windOff", { areas: group });
  }
  if (s.f < 47.5 || s.f > 52.8) goDark(g, group);
}
/** Consumers that were cut off come back one step at a time when the frequency is steady. */
export function reconnect(g) {
  let done = false;
  for (const s of g.areas) {
    if (s.alive && s.shed > 0 && s.f > 49.7) {
      s.shed -= 1;
      done = true;
    }
    if (s.alive && s.windOff && s.f < 50.2) {
      s.windOff = false;
      done = true;
    }
  }
  if (done) note(g, "back");
  return done;
}
export const waiting = (g) => g.areas.some((s) => s.alive && (s.shed > 0 || s.windOff));

export function step(g, dt) {
  if (over(g)) return;
  const before = g.log.length;
  g.t += dt;
  g.minute += dt * PACE;
  while (g.events.length && hour(g) >= g.events[0][0]) cause(g, g.events.shift()[1]);
  machines(g, dt);
  steer(g, dt);
  let charging = 0;
  for (const group of islands(g)) {
    charging += reserves(g, group, dt);
    const parts = group.map((i) => ({ i, ...area(g, i), energy: spinning(g, i) }));
    const energy = Math.max(400, parts.reduce((s, p) => s + p.energy, 0));
    const extra = parts.reduce((s, p) => s + p.made - p.use, 0);
    const f = g.areas[group[0]].f + ((F0 * extra) / (2 * energy)) * dt;
    for (const i of group) g.areas[i].f = f;
    // What crosses each line: everything left over north of it, minus what speeds up the machines there.
    let flow = 0;
    parts.forEach((p, n) => {
      flow += p.made - p.use - (extra * p.energy) / energy;
      if (n < parts.length - 1) g.lines[p.i].flow = flow;
    });
  }
  g.charge = clamp(g.charge - (charging * dt * PACE) / 60 / 1500, 0, 1);
  g.lines.forEach((l, k) => {
    if (!l.on || !g.areas[k].alive || !g.areas[k + 1].alive) {
      l.flow = 0;
      l.heat = 0;
      return;
    }
    const over1 = Math.abs(l.flow) / l.limit - 1;
    l.heat = Math.max(0, l.heat + (over1 > 0 ? over1 * 0.55 + 0.02 : -0.2) * dt);
    if (l.heat >= 1) {
      // Grid protection: water turbines north of the break stop at once, or their area would race away.
      if (l.flow > 0 && k < 2) g.set.hydro = g.now.hydro = Math.max(0, g.now.hydro - l.flow);
      Object.assign(l, { on: false, flow: 0, heat: 0 });
      note(g, "trip", { line: k });
    }
  });
  for (const group of islands(g)) protect(g, group, dt);
  score(g, dt);
  return g.log.length > before ? g.log.at(-1) : null;
}
/** The frequency that counts: the island with the most consumption. */
export function mainIsland(g) {
  let best = null;
  let most = -1;
  for (const group of islands(g)) {
    const use = group.reduce((s, i) => s + AREAS[i].load, 0);
    if (use > most) [best, most] = [group, use];
  }
  return best;
}
function score(g, dt) {
  const main = mainIsland(g);
  const f = main ? g.areas[main[0]].f : 0;
  if (main && main.length === 4 && Math.abs(f - F0) <= BAND) g.inBand += dt;
  if (main) {
    g.low = Math.min(g.low, f);
    g.high = Math.max(g.high, f);
  }
  AREAS.forEach((a, i) => {
    const s = g.areas[i];
    const wanted = a.load * SCENARIOS[g.scenario].load * dayCurve(hour(g));
    const cut = s.alive ? 1 - (1 - s.shed * SHED_PART) * s.back : 1;
    g.lost += (wanted * cut * dt * PACE) / 60;
  });
  const last = g.history.at(-1);
  if (!last || g.t - last[0] >= 0.1) {
    g.history.push([g.t, f]);
    if (g.history.length > 600) g.history.shift();
  }
}
/** 0-3 stars for a whole day. */
export function result(g) {
  const share = g.t > 0 ? g.inBand / g.t : 1;
  const stars = g.dark ? 0 : g.lost > 50 ? 1 : share >= 0.8 ? 3 : 2;
  return { share, stars, lost: g.lost, low: g.low };
}
export function totals(g) {
  const out = { use: 0, hydro: 0, wind: 0, nuclear: 0, heat: 0, gas: 0, trade: 0, reserve: 0, battery: 0, made: 0, energy: 0 };
  AREAS.forEach((_, i) => {
    for (const [k, v] of Object.entries(area(g, i))) out[k] += v;
    out.energy += spinning(g, i);
  });
  return out;
}
