// A rocket that climbs, sheds its stages and tries to reach orbit. Metres, seconds, kilograms and newtons.

export const R = 6.371e6; // radius of the Earth
export const MU = 3.986e14; // strength of its gravity
export const G0 = 9.80665;
export const SPIN = 465; // speed of the ground at the equator
export const SPACE = 100e3;
export const LOW = 200e3; // the orbit the autopilot aims for
export const FLOOR = 150e3; // lower than this and the air soon brings it down
export const QMAX = 45e3; // pressure of the air that breaks the rocket
const GLIMIT = 5; // the engines are turned down above this many g
const EASY = 28e3; // and when the air presses harder than this, down to WEAK
const WEAK = 0.4;
export const ATMOS = 8500; // the air thins by a factor e for every such step
const STEP = 0.1;

/** Rounded from real engines of the same size. push and isp: at sea level and in vacuum. tank: weight of the tank per weight of fuel. */
export const ENGINES = Object.freeze({
  small: { push: [845e3, 914e3], isp: [282, 311], mass: 470, tank: 0.04, wide: 0.9 },
  vacuum: { push: [420e3, 934e3], isp: [156, 348], mass: 500, tank: 0.04, wide: 2.5 },
  big: { push: [6770e3, 7770e3], isp: [263, 304], mass: 8400, tank: 0.04, wide: 3.7 },
  hydrogen: { push: [486e3, 1033e3], isp: [198, 421], mass: 1800, tank: 0.07, wide: 2.1 },
  gentle: { push: [20e3, 110e3], isp: [84, 462], mass: 300, tank: 0.07, wide: 2.2 },
});
const PER_CUBE = { small: 1030, vacuum: 1030, big: 1030, hydrogen: 360, gentle: 360 }; // kg of fuel in a cubic metre
export const FUEL = Object.freeze([1, 2, 3, 5, 7, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 2500]); // tonnes
export const PAYLOAD = Object.freeze([0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 20, 30, 45]); // tonnes
export const MOST = Object.freeze({ stages: 4, engines: 9 });
const BONES = 0.01; // frame, wiring and couplings, as a part of the fuel

export const dry = (s) => s.engines * ENGINES[s.engine].mass + s.fuel * 1000 * (ENGINES[s.engine].tank + BONES);
export const full = (s) => dry(s) + s.fuel * 1000;
/** Everything that can be worked out before launch: weight, change of speed and lift of every stage. */
export function sums(rocket) {
  let above = rocket.payload * 1000;
  const stages = [];
  for (let i = rocket.stages.length - 1; i >= 0; i -= 1) {
    const s = rocket.stages[i];
    const e = ENGINES[s.engine];
    const start = above + full(s);
    const place = i === 0 ? 0 : 1;
    stages.unshift({ start, end: above + dry(s), dv: e.isp[1] * G0 * Math.log(start / (above + dry(s))), lift: (s.engines * e.push[place]) / (start * G0), burn: (s.fuel * 1000 * e.isp[1] * G0) / (s.engines * e.push[1]) });
    above = start;
  }
  return { mass: above, dv: stages.reduce((a, s) => a + s.dv, 0), stages };
}
/** Sizes for the picture and for the drag, in metres. All stages share the width of the widest need. */
export function shape(rocket) {
  const wide = Math.min(10, Math.max(1.2, 0.42 * Math.cbrt(rocket.stages.reduce((a, s) => a + (s.fuel * 1000) / PER_CUBE[s.engine], 0)) * 1.0));
  const area = Math.PI * (wide / 2) ** 2;
  const parts = rocket.stages.map((s) => ({ tall: Math.max(1.5, (s.fuel * 1000) / PER_CUBE[s.engine] / area), bell: ENGINES[s.engine].wide }));
  return { wide, area, parts, nose: wide * 2.2 };
}
/** Height of the highest and lowest point if nothing more is done, above the ground. */
export function orbit(x, y, vx, vy) {
  const r = Math.hypot(x, y);
  const v2 = vx * vx + vy * vy;
  const energy = v2 / 2 - MU / r;
  const spin = x * vy - y * vx;
  const e = Math.sqrt(Math.max(0, 1 + (2 * energy * spin * spin) / (MU * MU)));
  const p = (spin * spin) / MU;
  return { low: p / (1 + e) - R, high: energy < 0 ? (-MU / (2 * energy)) * (1 + e) - R : Infinity, e };
}
export const MISSIONS = Object.freeze({
  space: { payload: 0.1, goal: "space", need: 2500, light: [8, 25] },
  orbit: { payload: 1, goal: "orbit", need: 9500, light: [35, 80] },
  station: { payload: 10, goal: "orbit", need: 9500, light: [300, 600] },
  tv: { payload: 5, goal: "high", high: 35786e3, need: 12000, light: [300, 650] },
  moon: { payload: 5, goal: "high", high: 384400e3, need: 12600, light: [320, 700] },
  apollo: { payload: 45, goal: "high", high: 384400e3, need: 12900, light: [2600, 3500] },
});
/** Three stars for a light rocket, one for any rocket that gets there. light: tonnes at launch. */
export const stars = (rocket, mission) => {
  const tonnes = sums(rocket).mass / 1000;
  return MISSIONS[mission].light.findLastIndex((x) => tonnes > x) === -1 ? 3 : tonnes > MISSIONS[mission].light[1] ? 1 : 2;
};
/**
 * One flight. turn (0 to 1) says how early the rocket leans over. steer "self" follows angle, in radians above the horizon.
 * The planet does not turn in the picture; the ground's own speed is given to the rocket from the start.
 */
export function launch(rocket, { mission = "orbit", turn = 0.5, steer = "auto" } = {}) {
  const goal = MISSIONS[mission];
  const body = shape(rocket);
  const w = { x: 0, y: R, vx: SPIN, vy: 0, time: 0, stage: 0, fuel: rocket.stages.map((s) => s.fuel * 1000), angle: Math.PI / 2, steer, burning: true, over: null, wait: 0, up: false, top: 0, g: 1, gTop: 0, q: 0, qTop: 0, push: 0, dropped: [], path: [[0, R]], events: [], reached: null, lost: { gravity: 0, drag: 0 }, spent: 0, cut: false };
  const mass = () => rocket.payload * 1000 + rocket.stages.reduce((a, s, i) => a + (i < w.stage ? 0 : dry(s) + w.fuel[i]), 0);
  w.mass = mass;
  w.height = () => Math.hypot(w.x, w.y) - R;
  w.orbit = () => orbit(w.x, w.y, w.vx, w.vy);
  /** Against the ground, as shown on the dial. */
  w.speed = () => {
    const r = Math.hypot(w.x, w.y);
    return Math.hypot(w.vx - (SPIN * w.y) / R, w.vy + (SPIN * w.x) / R) * (r > 0 ? 1 : 0);
  };
  let left = 0;
  const pilot = (up, side, r, pushing) => {
    const h = r - R;
    if (h < 45e3) {
      // Straight up at first, then more and more to the side.
      const from = 300;
      const to = 45e3 + 75e3 * (1 - turn);
      return (Math.PI / 2) * (1 - Math.max(0, Math.min(1, (h - from) / to)) ** (0.42 + 0.28 * (1 - turn)));
    }
    // Above most of the air: climb softly to the orbit and put the rest into speed sideways.
    if (side * side > MU / r) return Math.atan2(up, side);
    const want = Math.max(-25, Math.min(25, 0.0022 * (LOW - h) - 0.11 * up));
    const need = MU / (r * r) - (side * side) / r + want;
    return Math.asin(Math.max(-0.35, Math.min(0.85, need / Math.max(0.1, pushing))));
  };
  const tick = (dt) => {
    const r = Math.hypot(w.x, w.y);
    const [ux, uy] = [w.x / r, w.y / r];
    const h = r - R;
    const up = w.vx * ux + w.vy * uy;
    const side = w.vx * uy - w.vy * ux;
    const air = h < 140e3 ? Math.exp(-Math.max(0, h) / ATMOS) : 0;
    const [ax, ay] = [w.vx - SPIN * uy * (r / R), w.vy + SPIN * ux * (r / R)];
    const wind = Math.hypot(ax, ay);
    w.q = 0.5 * 1.225 * air * wind * wind;
    w.qTop = Math.max(w.qTop, w.q);
    const m = mass();
    const s = rocket.stages[w.stage];
    let push = 0;
    if (w.wait > 0) w.wait -= dt;
    else if (s && w.burning && w.fuel[w.stage] > 0) {
      const e = ENGINES[s.engine];
      const at = (pair) => pair[1] + (pair[0] - pair[1]) * air;
      push = Math.min(s.engines * at(e.push) * Math.max(WEAK, Math.min(1, 1 - (w.q - EASY) / 12e3)), m * G0 * GLIMIT);
      const use = Math.min(w.fuel[w.stage], (push / (at(e.isp) * G0)) * dt);
      push = (use / dt) * at(e.isp) * G0;
      w.fuel[w.stage] -= use;
    }
    if (w.steer === "auto") w.angle = pilot(up, side, r, push / m);
    const lean = [Math.cos(w.angle), Math.sin(w.angle)];
    const [dx, dy] = [uy * lean[0] + ux * lean[1], -ux * lean[0] + uy * lean[1]];
    // A rocket that flies askew through the air gets more of it against its side.
    const along = wind > 1 ? Math.abs((ax * dx + ay * dy) / wind) : 1;
    const drag = w.q * body.area * (0.3 + 3 * (1 - along));
    const [px, py] = [(push * dx - (wind > 1 ? (drag * ax) / wind : 0)) / m, (push * dy - (wind > 1 ? (drag * ay) / wind : 0)) / m];
    const pull = MU / (r * r);
    w.push = push;
    w.g = Math.hypot(px, py) / G0;
    if (!w.up) {
      if (push / m <= pull) {
        w.g = 1;
        if (w.fuel[w.stage] <= 0 || w.time > 8) w.over = "heavy";
        w.time += dt;
        return;
      }
      w.up = true;
      w.events.push("up");
    }
    w.gTop = Math.max(w.gTop, w.g);
    if (push) {
      const v = Math.hypot(w.vx, w.vy);
      w.spent += (push / m) * dt;
      w.lost.gravity += Math.max(0, (pull * up) / Math.max(v, 1)) * dt;
      w.lost.drag += (drag / m) * dt;
    }
    w.vx += (px - pull * ux) * dt;
    w.vy += (py - pull * uy) * dt;
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    w.time += dt;
    const now = w.height();
    w.top = Math.max(w.top, now);
    const o = w.orbit();
    if (now < 0) {
      w.over = "ground";
      return;
    }
    if (!w.burning && up < 0 && now < SPACE && o.low < FLOOR) {
      w.over = "fell";
      return;
    }
    if (w.q > QMAX * (along > 0.9 ? 1 : 0.35)) {
      w.over = "broke";
      return;
    }
    if (h < SPACE && now >= SPACE) w.events.push("space");
    if (s && w.fuel[w.stage] <= 0) {
      if (w.stage < rocket.stages.length - 1) {
        w.dropped.push({ stage: w.stage, x: w.x, y: w.y, time: w.time });
        w.stage += 1;
        w.wait = 2;
        w.events.push("stage");
      } else if (w.burning) {
        w.burning = false;
        w.events.push("empty");
      }
    }
    if (goal.goal === "space" && now >= SPACE) w.reached = "space";
    if (o.low >= FLOOR && !w.cut) {
      w.cut = true;
      w.events.push("orbit");
    }
    if (o.low >= FLOOR && goal.goal === "orbit") w.reached = "orbit";
    if (o.low >= FLOOR && goal.goal === "high" && o.high >= goal.high) w.reached = "high";
    if (w.reached) {
      w.over = "won";
      w.burning = false;
      w.push = 0;
    } else if (!w.burning && o.low >= FLOOR) w.over = "low";
    else if (!w.burning && o.low >= SPACE) w.over = "skim";
  };
  w.step = (dt) => {
    left += dt;
    while (left >= STEP - 1e-9 && !w.over) {
      tick(STEP);
      left -= STEP;
      const [lx, ly] = w.path.at(-1);
      if (Math.hypot(w.x - lx, w.y - ly) > 4000 + w.height() / 60) w.path.push([w.x, w.y]);
    }
    if (w.over) left = 0;
  };
  return w;
}
const stage = (engine, engines, fuel) => ({ engine, engines, fuel });
export const PRESETS = Object.freeze({
  probe: { payload: 0.1, stages: [stage("small", 1, 40)] },
  single: { payload: 1, stages: [stage("small", 9, 400)] },
  little: { payload: 1, stages: [stage("small", 1, 40), stage("gentle", 1, 5)] },
  double: { payload: 10, stages: [stage("small", 9, 400), stage("vacuum", 1, 100)] },
  triple: { payload: 45, stages: [stage("big", 5, 2000), stage("hydrogen", 5, 500), stage("hydrogen", 1, 150)] },
});
