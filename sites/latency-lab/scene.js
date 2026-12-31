// Users, cache, queue and servers, with a dot for every request on its way.
import { dice } from "./paint.js?v=20e3c90364";

export const INK = Object.freeze({ stage: "#12131f", box: "#22243a", line: "#4c5078", text: "#f3f3fb", dim: "#b4b8d4", edge: "#0b0c14", fresh: "#7cc4ff", again: "#ffb65c", dead: "#7d8199", ok: "#76dba4", bad: "#ff7f78", hot: "#ff8f5c" });
const FLIGHT = 0.4; // seconds of flight
const jitter = dice(3);
export function layout(p) {
  const wide = p.w > 620;
  const top = 44;
  const h = p.h - top - 40;
  const x = (k) => k * p.w;
  return {
    users: { x: x(0.02), y: top, w: x(wide ? 0.1 : 0.13), h },
    cache: { x: x(wide ? 0.19 : 0.2), y: top, w: x(wide ? 0.11 : 0.14), h },
    queue: { x: x(wide ? 0.37 : 0.4), y: top, w: x(wide ? 0.34 : 0.3), h },
    servers: { x: x(wide ? 0.78 : 0.76), y: top, w: x(wide ? 0.2 : 0.22), h },
  };
}
const colour = (a) => (a.dead ? INK.dead : a.request.tries > 1 ? INK.again : INK.fresh);
/** Turns what happened in the model into flying dots. */
export function launch(flying, shown, now) {
  for (const e of shown) {
    const route = {
      hit: ["users", "cache", "users"], queue: ["users", "queue"], ok: e.server >= 0 ? ["servers", "users"] : null, refused: ["users", "queue", "users"], wasted: ["servers", "out"],
    }[e.kind];
    if (!route || flying.length > 260) continue;
    flying.push({ route, born: now, y: 0.12 + 0.76 * jitter(), server: e.server, colour: { hit: INK.ok, ok: INK.ok, refused: INK.bad, wasted: INK.dead, queue: e.tried > 1 ? INK.again : INK.fresh }[e.kind] });
  }
}
/** view: { service, flying, now } */
export function drawService(p, { service: s, flying, now }, w) {
  const at = layout(p);
  p.clear(INK.stage);
  const size = Math.min(p.font, p.w < 520 ? 12 : 15);
  const box = (id, on = true) => {
    const b = at[id];
    p.rect(b.x, b.y, b.w, b.h, { fill: INK.box, stroke: INK.line, r: 10, alpha: on ? 1 : 0.45 });
    p.label(w[id], b.x + b.w / 2, b.y - 14, { color: on ? INK.text : INK.dim, size, bold: true });
  };
  box("users");
  box("cache", s.set.cache > 0);
  box("queue");
  box("servers");
  for (let i = 0; i < 5; i += 1) {
    const [cx, cy] = [at.users.x + at.users.w / 2, at.users.y + (at.users.h * (i + 0.7)) / 5];
    p.circle(cx, cy - 9, 6, { fill: INK.dim });
    p.path([[cx - 9, cy + 10], [cx - 7, cy + 1], [cx + 7, cy + 1], [cx + 9, cy + 10]], { fill: INK.dim, close: true });
  }
  const c = at.cache;
  const full = s.set.cache * s.warm;
  p.rect(c.x + 5, c.y + 5 + (c.h - 10) * (1 - full), c.w - 10, (c.h - 10) * full, { fill: INK.ok, alpha: 0.3, r: 6 });
  p.label(s.set.cache > 0 ? `${Math.round(full * 100)} %` : w.off, c.x + c.w / 2, c.y + c.h / 2, { color: INK.text, edge: INK.edge, size });
  // The queue: the first one stands closest to the servers.
  const q = at.queue;
  const step = p.w < 520 ? 10 : 14;
  const cols = Math.max(3, Math.floor((q.w - 12) / step));
  const rows = Math.max(3, Math.floor((q.h - 12) / step));
  s.queue.slice(0, cols * rows).forEach((a, i) => {
    p.circle(q.x + q.w - 6 - (Math.floor(i / rows) + 0.5) * step, q.y + 6 + ((i % rows) + 0.5) * step, step * 0.36, { fill: colour(a), alpha: a.dead ? 0.7 : 1 });
  });
  p.label(w.waiting.replace("{n}", s.queue.length) + (s.set.limit ? ` / ${s.set.limit}` : ""), q.x + q.w / 2, q.y + q.h + 24, { color: s.queue.length > 60 ? INK.hot : INK.dim, size });
  const v = at.servers;
  const n = s.set.servers;
  const each = Math.min(54, (v.h - 10) / n);
  const top = v.y + (v.h - each * n) / 2;
  const taken = new Map(s.busy.map((a) => [a.server, a]));
  const slow = s.now < s.slowUntil;
  for (let i = 0; i < Math.max(n, ...[...taken.keys()].map((k) => k + 1)); i += 1) {
    const a = taken.get(i);
    const y = top + i * each;
    p.rect(v.x + 6, y + 2, v.w - 12, each - 5, { fill: "#171829", stroke: slow ? INK.hot : INK.line, r: 5 });
    if (a) p.rect(v.x + 8, y + 4, Math.max(3, (v.w - 16) * Math.min(1, (s.now - a.started) / a.time)), each - 9, { fill: colour(a), r: 4, alpha: a.dead ? 0.6 : 0.95 });
  }
  p.label(slow ? w.slow : w.busy.replace("{n}", s.busy.length).replace("{all}", n), v.x + v.w / 2, v.y + v.h + 24, { color: slow ? INK.hot : INK.dim, size });
  const spot = (id, f) => {
    if (id === "out") return [v.x + v.w / 2, p.h + 10];
    if (id === "servers") return [v.x + 6, top + (Math.min(f.server, n - 1) + 0.5) * each];
    const b = at[id];
    return [id === "users" ? b.x + b.w : b.x + (id === "queue" ? 4 : b.w / 2), b.y + b.h * f.y];
  };
  for (let i = flying.length - 1; i >= 0; i -= 1) {
    const f = flying[i];
    const t = (now - f.born) / FLIGHT;
    if (t >= 1 || t < 0) {
      flying.splice(i, 1);
      continue;
    }
    const legs = f.route.length - 1;
    const leg = Math.min(legs - 1, Math.floor(t * legs));
    const part = t * legs - leg;
    const [[ax, ay], [bx, by]] = [spot(f.route[leg], f), spot(f.route[leg + 1], f)];
    p.circle(ax + (bx - ax) * part, ay + (by - ay) * part, p.w < 520 ? 3.5 : 5, { fill: f.colour, stroke: INK.edge, width: 1 });
  }
}
