// A piece of tissue under attack. Lengths are units of a 160 × 90 field, times are seconds of play; DAY seconds are a day.
import { dice, TAU } from "./paint.js?v=1cfc0ba0ed";

export const W = 160;
export const H = 90;
export const DAY = 8;
const STEP = 1 / 30;
const MOST = { virus: 260, bacterium: 200, antibody: 160 };
/** What the player can call. wait: needs the messenger's report first. */
export const TOOLS = Object.freeze({
  neutrophil: { cost: 20 }, warn: { cost: 20 }, messenger: { cost: 10 }, killer: { cost: 25, wait: true }, plasma: { cost: 30, wait: true },
});
export const CASES = Object.freeze({
  cut: { bacteria: 28 },
  cold: { virus: 5 },
  again: { virus: 5, memory: true },
  flu: { virus: 11, choice: true },
  resist: { bacteria: 40, resistant: 5 },
  double: { virus: 5, later: { at: 3 * DAY, bacteria: 20 } },
});
/** Days from the messenger's return until killer cells and antibodies are ready. */
export const LEARN = Object.freeze({ first: 3, memory: 0.6 });
const LIFE = { neutrophil: 1.6 * DAY, killer: 4 * DAY, plasma: 3 * DAY, macrophage: Infinity };
const SPEED = { neutrophil: 13, killer: 14, macrophage: 7, messenger: 16 };
const EAT = { neutrophil: 0.8, macrophage: 1.8, killer: 0.8 };

export function makeBody(id, { seed = 5, vaccine = false } = {}) {
  const now = CASES[id];
  const random = dice(seed);
  const w = {
    id, time: 0, energy: 60, cells: [], virus: [], bacteria: [], immune: [], antibodies: [], flag: null, fever: false,
    memory: Boolean(now.memory || (now.choice && vaccine)), vaccine: Boolean(now.choice && vaccine), learn: null, ready: false,
    warned: 0, dose: 0, doses: 3, over: null, came: !now.later, events: [], count: { eaten: 0, killed: 0, caught: 0, burst: 0, treated: 0, lost: 0 },
  };
  const around = (s) => (random() - 0.5) * 2 * s;
  for (let r = 0; r < 8; r += 1) for (let c = 0; c < 14; c += 1) w.cells.push({ x: 6 + c * 11 + (r % 2) * 5.5, y: 7 + r * 10.8, state: "healthy", hp: 1, since: 0 });
  const total = w.cells.length;
  /** The cells within reach of p. They stand in rows, so only the closest rows and columns are looked at. */
  const beside = (p, reach) => {
    const out = [];
    const row = Math.round((p.y - 7) / 10.8);
    for (let i = Math.max(0, row - 1); i <= Math.min(7, row + 1); i += 1) {
      const col = Math.round((p.x - 6 - (i % 2) * 5.5) / 11);
      for (let k = Math.max(0, col - 1); k <= Math.min(13, col + 1); k += 1) {
        const c = w.cells[i * 14 + k];
        if (Math.hypot(c.x - p.x, c.y - p.y) < reach) out.push(c);
      }
    }
    return out;
  };
  const drop = (kind, n, x, y, strong = 0) => {
    for (let i = 0; i < n; i += 1) {
      const p = { x: x + around(9), y: y + around(9), a: random() * TAU, age: 0, tag: 0 };
      if (kind === "virus") w.virus.push(p);
      else w.bacteria.push({ ...p, strong: i < strong, next: DAY * (0.3 + random() * 0.6) });
    }
  };
  if (now.virus) drop("virus", now.virus, 34, 45);
  if (now.bacteria) drop("bacteria", now.bacteria, 118, 40, now.resistant);
  const call = (kind, x = random() * W, y = random() < 0.5 ? 0 : H) => w.immune.push({ kind, x, y, age: 0, busy: 0, full: 0, a: random() * TAU, prey: null });
  for (const x of [50, 110]) call("macrophage", x, 45);

  w.share = () => w.cells.reduce((s, c) => s + (c.state !== "dead"), 0) / total;
  w.enemies = () => w.virus.length + w.bacteria.length + w.cells.reduce((s, c) => s + (c.state === "infected"), 0);
  w.can = (tool) => !w.over && w.energy >= TOOLS[tool].cost && (!TOOLS[tool].wait || w.ready) && (tool !== "messenger" || (!w.learn && !w.ready && !w.immune.some((m) => m.kind === "messenger")));
  w.use = (tool) => {
    if (!w.can(tool)) return false;
    w.energy -= TOOLS[tool].cost;
    if (tool === "warn") w.warned = w.time + 1.6 * DAY;
    else if (tool === "neutrophil") for (let i = 0; i < 3; i += 1) call("neutrophil");
    else if (tool === "killer") for (let i = 0; i < 2; i += 1) call("killer");
    else if (tool === "plasma") call("plasma", 20 + random() * 120, random() < 0.5 ? 5 : H - 5);
    else call("messenger", W / 2, 0);
    return true;
  };
  /** Antibiotics: a day of bad times for every bacterium that has no protection. Viruses do not notice. */
  w.treat = () => {
    if (w.over || !w.doses || w.time < w.dose) return false;
    w.doses -= 1;
    w.dose = w.time + DAY;
    return true;
  };

  const near = (list, m, ok = () => true) => {
    let best = null;
    let least = Infinity;
    for (const p of list) {
      if (!ok(p)) continue;
      const d = Math.hypot(p.x - m.x, p.y - m.y) + (w.flag ? 0.8 * Math.hypot(p.x - w.flag[0], p.y - w.flag[1]) : 0);
      if (d < least) [best, least] = [p, d];
    }
    return best;
  };
  const drift = (p, speed, dt) => {
    p.a += around(3) * dt * 3;
    p.x += Math.cos(p.a) * speed * dt;
    p.y += Math.sin(p.a) * speed * dt;
    if (p.x < 2 || p.x > W - 2 || p.y < 2 || p.y > H - 2) p.a += Math.PI + around(0.5);
    p.x = Math.min(W - 2, Math.max(2, p.x));
    p.y = Math.min(H - 2, Math.max(2, p.y));
  };
  const seen = (c) => c.state === "infected" && w.time - c.since > 0.25 * DAY;
  const kill = (c) => {
    if (c.state === "dead") return;
    c.state = "dead";
    c.since = w.time;
    w.count.lost += 1;
  };

  function tick(dt) {
    w.time += dt;
    const slow = w.fever ? 0.55 : 1;
    w.energy = Math.max(0, Math.min(100, w.energy + (w.fever ? 1.2 : 4) * dt));
    if (w.fever && w.energy === 0) w.fever = false;
    if (!w.came && w.time >= now.later.at) {
      w.came = true;
      drop("bacteria", now.later.bacteria, 118, 40);
      w.events.push("bacteria");
    }
    // The viruses drift until they find a cell to go into.
    const warned = w.time < w.warned;
    for (const v of w.virus) {
      v.age += dt;
      drift(v, 9, dt);
      if (v.age < 0.5) continue;
      for (const c of beside(v, 4)) if (c.state === "healthy" && random() < (warned ? 0.3 : 1.5) * slow * dt) {
        c.state = "infected";
        c.since = w.time;
        v.age = Infinity;
        break;
      }
    }
    w.virus = w.virus.filter((v) => v.age < 1.1 * DAY);
    for (const c of w.cells) if (c.state === "infected" && w.time - c.since > (1.3 / slow) * DAY) {
      kill(c);
      w.count.burst += 1;
      for (let i = 0; i < 5 && w.virus.length < MOST.virus; i += 1) w.virus.push({ x: c.x + around(3), y: c.y + around(3), a: random() * TAU, age: 0, tag: 0 });
    }
    // The bacteria live between the cells, divide and wear the cells down.
    const treated = w.time < w.dose;
    const born = [];
    for (const b of w.bacteria) {
      b.age += dt;
      drift(b, 2.2, dt);
      if (treated && !b.strong && random() < (3.2 / DAY) * dt) {
        b.gone = true;
        w.count.treated += 1;
        continue;
      }
      if (b.age > b.next / slow && w.bacteria.length + born.length < MOST.bacterium) {
        Object.assign(b, { age: 0, next: DAY * (0.45 + random() * 0.4) });
        born.push({ ...b, a: random() * TAU, x: b.x + around(2), y: b.y + around(2), tag: 0, strong: b.strong || random() < 0.004 });
      }
      for (const c of beside(b, 6)) if (c.state !== "dead") {
        c.hp -= (0.13 / DAY) * dt * 4;
        if (c.hp <= 0) kill(c);
      }
    }
    w.bacteria = w.bacteria.filter((b) => !b.gone).concat(born);
    // The body's own.
    for (const m of w.immune) {
      m.age += dt;
      if (m.kind === "plasma") {
        m.full += 4.5 * dt;
        while (m.full >= 1) {
          m.full -= 1;
          if (w.antibodies.length < MOST.antibody) w.antibodies.push({ x: m.x, y: m.y, a: random() * TAU, age: 0 });
        }
        continue;
      }
      if (m.busy > 0) {
        m.busy -= dt;
        continue;
      }
      if (m.kind === "messenger") {
        if (!m.prey) {
          const goal = near(w.bacteria, m) ?? near(w.cells, m, (c) => c.state === "infected") ?? near(w.virus, m);
          if (goal && go(m, goal, dt) < 4) m.prey = true;
        } else if (go(m, { x: W / 2, y: -4 }, dt) < 3) {
          m.age = Infinity;
          w.learn = w.time + (w.memory ? LEARN.memory : LEARN.first) * DAY;
          w.events.push("report");
        }
        continue;
      }
      const goal = m.kind === "killer" ? near(w.cells, m, seen) : m.kind === "neutrophil" ? near(w.bacteria, m) : near([...w.bacteria, ...w.virus], m);
      if (!goal) {
        drift(m, SPEED[m.kind] * 0.4, dt);
        continue;
      }
      if (go(m, goal, dt) > 3.2) continue;
      if (m.kind === "killer") {
        kill(goal);
        w.count.killed += 1;
        m.busy = EAT.killer;
        continue;
      }
      goal.gone = true;
      w.count.eaten += 1;
      m.full += 1;
      m.busy = EAT[m.kind] * (goal.tag ? 0.35 : 1);
      if (m.kind === "neutrophil" && m.full >= 6) m.age = Infinity;
    }
    for (const m of w.immune) if (m.kind === "neutrophil" && m.age >= LIFE.neutrophil) for (const c of beside(m, 6)) if (c.state === "healthy") c.hp -= 0.12; // they leave some harm behind
    w.immune = w.immune.filter((m) => m.age < (LIFE[m.kind] ?? 6 * DAY));
    // Antibodies: hold viruses fast and mark bacteria.
    for (const a of w.antibodies) {
      a.age += dt;
      let best = null;
      let least = 26;
      for (const p of w.virus) if (!p.gone) {
        const d = Math.hypot(p.x - a.x, p.y - a.y);
        if (d < least) [best, least] = [p, d];
      }
      for (const p of w.bacteria) if (!p.tag && !p.gone) {
        const d = Math.hypot(p.x - a.x, p.y - a.y);
        if (d < least) [best, least] = [p, d];
      }
      if (!best) drift(a, 9, dt);
      else if (go(a, best, dt, 13) < 2) {
        a.age = Infinity;
        w.count.caught += 1;
        if (w.virus.includes(best)) best.gone = true;
        else best.tag = 1;
      }
    }
    w.antibodies = w.antibodies.filter((a) => a.age < 1.6 * DAY);
    w.virus = w.virus.filter((v) => !v.gone);
    w.bacteria = w.bacteria.filter((b) => !b.gone);
    for (const c of w.cells) if (c.hp <= 0) kill(c);
    if (w.learn && w.time >= w.learn && !w.ready) {
      w.ready = true;
      w.events.push("ready");
    }
    if (w.share() < 0.5) w.over = "lost";
    else if (w.came && w.enemies() === 0) w.over = "won";
    if (w.over) w.events.push(w.over);
  }
  function go(m, to, dt, speed = SPEED[m.kind]) {
    const d = Math.hypot(to.x - m.x, to.y - m.y);
    const s = Math.min(1, (speed * dt) / (d || 1));
    m.x += (to.x - m.x) * s;
    m.y += (to.y - m.y) * s;
    m.a = Math.atan2(to.y - m.y, to.x - m.x);
    return d;
  }
  let left = 0;
  w.step = (dt) => {
    left += dt;
    while (left >= STEP - 1e-9 && !w.over) {
      left -= STEP;
      tick(STEP);
    }
  };
  w.stars = () => (w.over !== "won" ? 0 : w.share() >= 0.85 ? 3 : w.share() >= 0.7 ? 2 : 1);
  return w;
}
