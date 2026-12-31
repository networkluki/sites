// Draws one map on one canvas and knows what is under the pointer.
import { circle, COUNTRIES, EDGE, edge, frame, invert, lonLat, MAPS, pieces, rad, turn, vec } from "./geo.js?v=82c229e525";
import { CITIES, join, NAMED, route, shift, view } from "./model.js?v=82c229e525";

export const INK = Object.freeze({ stage: "#0c2233", sea: "#17415d", rim: "#7fb0cf", grid: "#3c6b8a", land: ["#7fae8b", "#93b87f", "#8fb3a0", "#a7b87a", "#79a690"], border: "#1f3f3a", chosen: "#ffffff", moved: "#ffb86b", ghost: "#4f7566", spot: "#ff7f9f", way: "#ffe066", line: "#ffffff", text: "#ffffff" });
const back = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const named = new Set(NAMED);

export function makeMap(p) {
  const it = { p, key: "", paths: new Map(), at: null, scale: 1, map: null };
  const fit = (map) => {
    const [w, h] = frame(map);
    return Math.min((p.w - 16) / 2 / w, (p.h - 16) / 2 / h);
  };
  const on = (map, k) => (l, f) => {
    const [x, y] = map.at(l, f);
    return [p.w / 2 + x * k, p.h / 2 - y * k];
  };
  /** Closed pieces to fill, and the same without the lines along the cut. */
  const trace = (rings, m, skip) => {
    const fill = new Path2D();
    const line = new Path2D();
    let any = false;
    for (const ring of rings) for (const part of pieces(ring, m)) {
      if (skip && part.every(([l, f]) => Math.cos(f) * Math.cos(l) <= 0)) continue;
      any = true;
      part.forEach(([l, f, cut], i) => {
        const [x, y] = it.at(l, f);
        if (i) fill.lineTo(x, y);
        else fill.moveTo(x, y);
        const before = part[(i || part.length) - 1];
        if (cut && before[2]) line.moveTo(x, y);
        else if (i) line.lineTo(x, y);
        else line.moveTo(x, y);
      });
      const [l, f, cut] = part[0];
      if (!(cut && part.at(-1)[2])) line.lineTo(...it.at(l, f));
      fill.closePath();
    }
    return any ? { fill, line } : null;
  };
  /** A line over the ground, broken where the map ends. */
  const stroke = (points, m, look) => {
    let run = [];
    const runs = [run];
    let last = null;
    for (const v of points) {
      const [l, f] = lonLat(turn(m, v));
      if ((last !== null && Math.abs(l - last) > Math.PI) || (it.map.half && Math.cos(f) * Math.cos(l) < 0)) runs.push(run = []);
      last = l;
      if (!(it.map.half && Math.cos(f) * Math.cos(l) < 0)) run.push(it.at(l, f));
    }
    for (const r of runs) p.path(r, look);
  };
  const paint = (path, fill, line, width, alpha = 1) => {
    if (!path) return;
    const { g } = p;
    g.globalAlpha = alpha;
    g.lineJoin = "round";
    if (fill) {
      g.fillStyle = fill;
      g.fill(path.fill, "evenodd");
    }
    if (line) {
      g.strokeStyle = line;
      g.lineWidth = width;
      g.stroke(path.line);
    }
    g.globalAlpha = 1;
  };
  /** s: the state. from and t: the map that is turning into this one, and how far it has come (0–1). */
  it.draw = (s, { name = s.map, centre = s.centre, from = null, t = 1, title = () => "", city = () => "" } = {}) => {
    const map = MAPS[name];
    const m = view({ ...s, centre });
    it.map = map;
    it.m = m;
    it.scale = fit(map);
    const goal = on(map, it.scale);
    const old = from && t < 1 ? on(MAPS[from], fit(MAPS[from])) : null;
    const ease = t * t * (3 - 2 * t);
    it.at = old ? (l, f) => {
      const [[a, b], [c, d]] = [old(l, f), goal(l, f)];
      return [a + (c - a) * ease, b + (d - b) * ease];
    } : goal;
    const skip = !old && map.half;
    const key = [name, centre, p.w, p.h, old ? t : 1].join();
    if (it.key !== key) {
      it.key = key;
      it.paths = new Map(COUNTRIES.map((c) => [c.code, trace(c.rings, m, skip)]));
      it.rim = edge(map).map(([x, y]) => [p.w / 2 + x * it.scale, p.h / 2 - y * it.scale]);
      if (old) {
        const k = fit(MAPS[from]);
        const e = edge(MAPS[from]);
        it.rim = it.rim.map(([x, y], i) => [(p.w / 2 + e[i % EDGE][0] * k) * (1 - ease) + x * ease, (p.h / 2 - e[i % EDGE][1] * k) * (1 - ease) + y * ease]);
      }
    }
    p.clear(INK.stage);
    p.path(it.rim, { fill: INK.sea, width: 0, close: true });
    if (s.grid) {
      for (let l = -180; l < 180; l += 30) stroke(Array.from({ length: 57 }, (_, i) => vec(rad(l), rad(-84 + i * 3))), m, { stroke: INK.grid, width: 1 });
      for (let f = -60; f <= 60; f += 30) stroke(Array.from({ length: 121 }, (_, i) => vec(rad(-180 + i * 3), rad(f))), m, { stroke: INK.grid, width: f ? 1 : 2 });
    }
    COUNTRIES.forEach((c, i) => paint(it.paths.get(c.code), s.moved[c.code] ? INK.ghost : INK.land[i % INK.land.length], INK.border, 0.8));
    if (!s.moved[s.chosen]) paint(it.paths.get(s.chosen), null, INK.chosen, 2.5);
    if (s.circles) for (let f = -60; f <= 60; f += 30) for (let l = -150; l <= 180; l += 60) paint(trace([circle([rad(l), rad(f)], 700)], m, map.half), INK.spot, INK.spot, 1.5, 0.55);
    it.moved = new Map(Object.keys(s.moved).map((code) => [code, trace(COUNTRIES.find((c) => c.code === code).rings, join(m, shift(s, code)), map.half)]));
    for (const [code, path] of it.moved) paint(path, INK.moved, code === s.chosen ? INK.chosen : INK.border, code === s.chosen ? 2.5 : 1, 0.85);
    for (const code of Object.keys(s.moved)) {
      const [l, f] = lonLat(turn(m, vec(...s.moved[code].map(rad))));
      if (!(map.half && Math.cos(f) * Math.cos(l) < 0)) p.label(title(code), it.at(l, f)[0], it.at(l, f)[1] + 24, { color: INK.text, edge: INK.stage, size: 13, bold: true });
    }
    if (s.route && t >= 1) {
      const w = route({ ...s, map: name, centre });
      stroke(w.way.map((g) => vec(...g)), [1, 0, 0, 0, 1, 0, 0, 0, 1], { stroke: INK.way, width: 3 });
      if (w.line) p.path(w.line.map(([x, y]) => [p.w / 2 + x * it.scale, p.h / 2 - y * it.scale]), { stroke: INK.line, width: 2, dash: [6, 5] });
      for (const id of [s.from, s.to]) {
        const [l, f] = lonLat(turn(m, vec(...CITIES[id].map(rad))));
        if (map.half && Math.cos(f) * Math.cos(l) < 0) continue;
        const [x, y] = it.at(l, f);
        p.circle(x, y, 5, { fill: INK.way, stroke: INK.stage, width: 1.5 });
        p.label(city(id), x, y - 15, { color: INK.way, edge: INK.stage, size: 13, bold: true });
      }
    }
    p.path(it.rim, { stroke: INK.rim, width: 1.5, close: true });
  };
  /** The country at a place on the canvas. Those that have been moved lie on top. */
  it.pick = (x, y) => {
    const dpr = p.g.getTransform().a;
    const under = ([code, path]) => path && named.has(code) && p.g.isPointInPath(path.fill, x * dpr, y * dpr, "evenodd");
    return [...(it.moved ?? [])].findLast(under)?.[0] ?? [...it.paths].find(under)?.[0] ?? null;
  };
  /** Longitude and latitude in radians at a place on the canvas, or null outside the map. */
  it.place = (x, y) => {
    const g = invert(it.map, (x - p.w / 2) / it.scale, (p.h / 2 - y) / it.scale);
    return g && lonLat(turn(back(it.m), vec(...g)));
  };
  return it;
}
