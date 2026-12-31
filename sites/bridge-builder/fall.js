// What happens when the bridge can no longer stand: points pulled down by gravity, held together by the bars that are left.
import { CELL, deck, fixed, key, lengthOf, TRUCK } from "./model.js?v=c14febd510";

const G = 9.81;
const DT = 1 / 240;
/** at: where it broke, in metres. The road is torn off there; otherwise it would hold the bridge up like a tight rope. */
export function startFall(level, bars, x, at) {
  const held = fixed(level);
  const nodes = new Map();
  const node = (p) => {
    const id = key(p);
    if (!nodes.has(id)) nodes.set(id, { x: p[0] * CELL, y: p[1] * CELL, px: p[0] * CELL, py: p[1] * CELL, held: held.has(id) });
    return nodes.get(id);
  };
  const torn = Math.max(0, Math.min(level.span - 1, Math.floor(at / CELL)));
  const left = [...deck(level).filter((_, i) => i !== torn && !bars.noRoad?.has(i)), ...bars];
  const links = left.map((m) => ({ a: node(m.a), b: node(m.b), L: lengthOf(m), kind: m.kind }));
  const wheel = (at) => ({ x: at, y: 0.02, px: at - 0.02, py: 0.02, held: false });
  const truck = x === null ? null : { rear: wheel(x - TRUCK.length), front: wheel(x) };
  return { nodes: [...nodes.values()], links, truck, time: 0, bottom: (level.rows[0] - 1.4) * CELL, end: level.span * CELL };
}
const pull = (a, b, L, cable = false) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const d = Math.hypot(dx, dy) || 1e-9;
  if (cable && d <= L) return;
  const k = (d - L) / d / ((a.held ? 0 : 1) + (b.held ? 0 : 1) || 1);
  if (!a.held) Object.assign(a, { x: a.x + dx * k, y: a.y + dy * k });
  if (!b.held) Object.assign(b, { x: b.x - dx * k, y: b.y - dy * k });
};
/** The banks and the bottom stop everything. What is moved also loses its speed in that direction. */
const ground = (f, p) => {
  if ((p.x <= 0 || p.x >= f.end) && p.y < 0) {
    if (p.y > -1.2) p.y = p.py = 0;
    else p.x = p.px = p.x <= 0 ? 0.01 : f.end - 0.01;
  }
  if (p.y < f.bottom) {
    p.y = p.py = f.bottom;
    p.px = p.x - (p.x - p.px) * 0.5;
  }
};
/** A wheel rests on the road under it, and presses it down. */
const rest = (f, w) => {
  for (const l of f.links) {
    if (l.kind !== "deck") continue;
    const [a, b] = l.a.x <= l.b.x ? [l.a, l.b] : [l.b, l.a];
    if (w.x < a.x || w.x > b.x || b.x - a.x < 0.5) continue;
    const s = (w.x - a.x) / (b.x - a.x);
    const over = a.y + (b.y - a.y) * s - w.y;
    if (over <= 0 || over > 1) continue;
    w.y += over * 0.3;
    w.py += over * 0.25;
    if (!a.held) a.y -= over * 0.7 * (1 - s);
    if (!b.held) b.y -= over * 0.7 * s;
  }
};
export function stepFall(f, dt) {
  for (let left = dt; left > 1e-9; left -= DT) {
    const step = Math.min(DT, left);
    f.time += step;
    const all = f.truck ? [...f.nodes, f.truck.rear, f.truck.front] : f.nodes;
    for (const p of all) {
      if (p.held) continue;
      const [vx, vy] = [(p.x - p.px) * 0.999, (p.y - p.py) * 0.999];
      Object.assign(p, { px: p.x, py: p.y, x: p.x + vx, y: p.y + vy - G * step * step });
    }
    for (let i = 0; i < 12; i += 1) {
      for (const l of f.links) pull(l.a, l.b, l.L, l.kind === "cable");
      if (f.truck) {
        rest(f, f.truck.rear);
        rest(f, f.truck.front);
        pull(f.truck.rear, f.truck.front, TRUCK.length);
      }
    }
    for (const p of all) if (!p.held) ground(f, p);
  }
  return f;
}
