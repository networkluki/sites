// Tracks, switches, signals and trains. Lengths are in squares of the map, times in seconds.

export const W = 40;
export const H = 20;
export const LONG = 3.6; // length of a train
const SPEED = 3;
const PULL = 1.6;
const BRAKE = 2.2;
const GAP = 1.3; // where a train stops in front of a signal or another train
const TOUCH = 0.85; // closer than this is a collision
const STEP = 1 / 30;
export const LATE = 75; // a train this late ends the game

/**
 * nodes: places. tracks: rows of places joined by rails. switches: [stem, first branch, second branch].
 * crossings: pairs that go straight through. signals: the place before it, which gives the direction it faces.
 * par: how late the trains are on average, in seconds, when the computer is in charge.
 * trains: [time, from, to, speed factor, places to pass]. Every end of the line is either a way in or a way out.
 */
export const LEVELS = Object.freeze([
  { id: "fork", par: 0, nodes: { I: [0, 10], s: [14, 10], a: [19, 5], A: [40, 5], b: [19, 15], B: [40, 15] }, tracks: ["I s a A", "s b B"], switches: { s: ["I", "a", "b"] }, signals: {}, trains: [[0, "I", "A"], [7, "I", "B"], [13, "I", "B"], [19, "I", "A"], [25, "I", "B"]] },
  { id: "three", par: 0, nodes: { I: [0, 10], s: [10, 10], a: [15, 5], A: [40, 5], t: [20, 10], B: [40, 10], c: [25, 15], C: [40, 15] }, tracks: ["I s t B", "s a A", "t c C"], switches: { s: ["I", "a", "t"], t: ["s", "B", "c"] }, signals: {}, trains: [[0, "I", "B"], [6, "I", "A"], [12, "I", "C"], [18, "I", "A"], [24, "I", "C"], [30, "I", "B"]] },
  { id: "merge", par: 8, nodes: { M: [0, 5], g: [11, 5], a: [16, 5], N: [0, 15], h: [11, 15], b: [16, 15], m: [21, 10], O: [40, 10] }, tracks: ["M g a m O", "N h b m"], switches: { m: ["O", "a", "b"] }, signals: { g: "M", h: "N" }, trains: [[0, "M", "O"], [0.5, "N", "O"], [8, "M", "O"], [9, "N", "O"], [17, "N", "O"], [17.5, "M", "O"]] },
  { id: "cross", par: 3, nodes: { M: [0, 10], g: [13, 10], x: [20, 10], O: [40, 10], N: [20, 0], h: [20, 4], P: [20, 20] }, tracks: ["M g x O", "N h x P"], switches: {}, crossings: { x: [["g", "O"], ["h", "P"]] }, signals: { g: "M", h: "N" }, trains: [[0, "M", "O"], [4, "N", "P"], [9, "M", "O"], [12, "N", "P"], [18, "N", "P"], [18, "M", "O"], [27, "M", "O"]] },
  { id: "knot", par: 16.5, nodes: { M: [0, 5], g: [8, 5], a: [11, 5], N: [0, 15], h: [8, 15], b: [11, 15], m: [16, 10], s: [24, 10], c: [29, 5], A: [40, 5], d: [29, 15], B: [40, 15] }, tracks: ["M g a m s c A", "N h b m", "s d B"], switches: { m: ["s", "a", "b"], s: ["m", "c", "d"] }, signals: { g: "M", h: "N" }, trains: [[0, "M", "B"], [1, "N", "A"], [9, "M", "A"], [10, "N", "B"], [18, "N", "B"], [19, "M", "B"], [27, "M", "A"], [28, "N", "A"]] },
  { id: "pass", par: 7.5, nodes: { I: [0, 10], e: [6, 10], s: [9, 10], a: [13, 6], g: [24, 6], c: [26, 6], b: [13, 14], h: [24, 14], d: [26, 14], m: [30, 10], O: [40, 10] }, tracks: ["I e s a g c m O", "s b h d m"], switches: { s: ["e", "a", "b"], m: ["O", "c", "d"] }, signals: { e: "I", g: "a", h: "b" }, trains: [[0, "I", "O", 0.55, ["a"]], [5, "I", "O", 1.5, ["b"]], [24, "I", "O", 0.55, ["a"]], [29, "I", "O", 1.5, ["b"]], [37, "I", "O", 1.5, ["b"]]] },
  { id: "single", par: 0.5, nodes: { M: [0, 7], e: [4, 7], a: [6, 7], Q: [0, 13], q: [6, 13], m: [9, 10], s: [14, 10], u: [17, 7], g: [22, 7], v: [24, 7], w: [17, 13], h: [19, 13], x: [24, 13], t: [27, 10], n: [31, 10], b: [34, 7], O: [40, 7], c: [34, 13], f: [36, 13], N: [40, 13] }, tracks: ["M e a m s u g v t n b O", "Q q m", "s w h x t", "n c f N"], switches: { m: ["s", "a", "q"], s: ["m", "u", "w"], t: ["n", "v", "x"], n: ["t", "b", "c"] }, signals: { e: "M", g: "u", h: "x", f: "N" }, trains: [[0, "M", "O", 1, ["u"]], [0, "N", "Q", 1, ["w"]], [14, "M", "O", 1, ["u"]], [15, "N", "Q", 1, ["w"]], [30, "N", "Q", 1, ["w"]], [31, "M", "O", 1, ["u"]]] },
  { id: "rush", par: 23, nodes: { M: [0, 3], e: [5, 3], a: [8, 3], N: [0, 10], f: [5, 10], K: [0, 17], k: [5, 17], b: [8, 17], m: [11, 6], r: [15, 10], s: [21, 10], c: [26, 5], A: [40, 5], t: [28, 10], B: [40, 10], d: [33, 15], C: [40, 15], p: [11, 14] }, tracks: ["M e a m r s t B", "N f p", "K k b p r", "s c A", "t d C"], switches: { p: ["r", "f", "b"], r: ["s", "m", "p"], s: ["r", "c", "t"], t: ["s", "B", "d"] }, signals: { e: "M", f: "N", k: "K" }, trains: [[0, "M", "A"], [1, "N", "C"], [2, "K", "B"], [15, "M", "C"], [16, "K", "A"], [17, "N", "B"], [30, "K", "C"], [31, "N", "A"], [32, "M", "B"]] },
]);

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function network(level) {
  const next = Object.fromEntries(Object.keys(level.nodes).map((n) => [n, []]));
  const edges = [];
  for (const row of level.tracks) {
    const list = row.split(" ");
    for (let i = 1; i < list.length; i += 1) {
      const [a, b] = [list[i - 1], list[i]];
      next[a].push(b);
      next[b].push(a);
      edges.push([a, b]);
    }
  }
  /** Every place a train may go to from b when it came from a. */
  const ways = (a, b) => {
    const s = level.switches[b];
    if (s) return a === s[0] ? [s[1], s[2]] : [s[0]];
    const x = level.crossings?.[b]?.find((pair) => pair.includes(a));
    if (x) return [x[0] === a ? x[1] : x[0]];
    return next[b].filter((n) => n !== a);
  };
  /** The way from the piece a–b to a place, through all places in via. */
  const route = (a, b, to, via = []) => {
    const queue = [[a, b]];
    const seen = new Set([`${a} ${b}`]);
    while (queue.length) {
      const path = queue.shift();
      const [p, q] = path.slice(-2);
      if (q === to) {
        if (via.every((v) => path.includes(v))) return path;
        continue;
      }
      for (const n of ways(p, q)) {
        if (via.length === 0 && seen.has(`${q} ${n}`)) continue;
        seen.add(`${q} ${n}`);
        if (path.length < 40) queue.push([...path, n]);
      }
    }
    return null;
  };
  const length = (path) => path.slice(1).reduce((s, n, i) => s + far(level.nodes[path[i]], level.nodes[n]), 0);
  return { next, edges, ways, route, length };
}

export function makeRailway(level) {
  const net = network(level);
  const at = level.nodes;
  const w = { level, time: 0, trains: [], over: null, set: {}, green: {}, computer: false, done: 0, late: 0, events: [], crash: null, wrong: null };
  for (const s of Object.keys(level.switches)) w.set[s] = 0;
  for (const g of Object.keys(level.signals)) w.green[g] = false;
  const waiting = level.trains.map(([time, from, to, fast = 1, via = []], i) => ({ id: i + 1, time, from, to, fast, via }));
  w.waiting = waiting;
  w.total = waiting.length;
  const faces = (a, b) => level.signals[b] === a;
  const spot = (t, back) => {
    // The point back squares behind the front, along the places it has passed.
    let left = back - t.s;
    let i = t.path.length - 2;
    if (left <= 0) return along(t.path[i], t.path[i + 1], t.s - back);
    while (i > 0) {
      const size = far(at[t.path[i - 1]], at[t.path[i]]);
      if (left <= size) return along(t.path[i - 1], t.path[i], size - left);
      left -= size;
      i -= 1;
    }
    return along(t.path[0], t.path[1], -left);
  };
  const along = (a, b, d) => {
    const size = far(at[a], at[b]);
    const [dx, dy] = [(at[b][0] - at[a][0]) / size, (at[b][1] - at[a][1]) / size];
    return [at[a][0] + dx * d, at[a][1] + dy * d, dx, dy];
  };
  w.spot = spot;
  w.body = (t) => [0, 0.6, 1.2, 1.8, 2.4, 3, LONG].map((d) => spot(t, d));
  /** Places ahead with their distance from the front, as the switches lie now. */
  const ahead = (t, reach) => {
    let [a, b] = t.path.slice(-2);
    let d = far(at[a], at[b]) - t.s;
    const out = [[a, b, d]];
    while (d < reach) {
      const ways = net.ways(a, b);
      if (!ways.length) break;
      const n = ways.length === 2 ? ways[w.set[b]] : ways[0];
      d += far(at[b], at[n]);
      [a, b] = [b, n];
      out.push([a, b, d]);
    }
    return out;
  };
  const room = (t) => {
    const reach = (t.v * t.v) / (2 * BRAKE) + 4;
    let free = Infinity;
    const list = ahead(t, reach);
    const stop = (t.v * t.v) / (2 * BRAKE);
    for (const [a, b, d] of list) if (faces(a, b) && !w.green[b] && d - GAP * 0.5 >= stop - 0.25 && d > 0.2) {
      free = Math.min(free, d - GAP * 0.5);
      break;
    }
    // Drivers see a train in front of them that goes the same way.
    for (const o of w.trains) if (o !== t) {
      const [x, y, dx, dy] = spot(o, LONG);
      for (const [a, b, d] of list) {
        const size = far(at[a], at[b]);
        const [ex, ey] = [(at[b][0] - at[a][0]) / size, (at[b][1] - at[a][1]) / size];
        const k = (x - at[a][0]) * ex + (y - at[a][1]) * ey;
        const off = Math.abs((x - at[a][0]) * ey - (y - at[a][1]) * ex);
        const gap = d - size + k;
        if (off < 0.3 && k >= -0.1 && k <= size && ex * dx + ey * dy > 0.6 && gap > 0) free = Math.min(free, gap - GAP);
      }
    }
    return free;
  };
  // The computer's way of working: a train owns the pieces up to its next signal, and nobody else gets them.
  const owned = new Map();
  const parts = (path, from) => {
    const out = [];
    // The end of a line needs no owner: trains only leave there, and drivers see the one in front.
    for (let i = from; i < path.length - 1; i += 1) {
      out.push(path[i]);
      if (i > from && faces(path[i - 1], path[i])) break;
    }
    return out;
  };
  const claim = (t, list) => {
    for (const [o, has] of owned) if (o !== t.id && list.some((n) => has.has(n))) return false;
    owned.set(t.id, new Set([...(owned.get(t.id) ?? []), ...list]));
    return true;
  };
  const command = () => {
    for (const g of Object.keys(w.green)) w.green[g] = false;
    for (const id of [...owned.keys()]) if (!w.trains.some((t) => t.id === id)) owned.delete(id);
    const plan = new Map(w.trains.map((t) => [t, net.route(...t.path.slice(-2), t.to, t.via.filter((v) => !t.path.includes(v))) ?? t.path.slice(-2)]));
    for (const t of w.trains) {
      // What it stands on and what it has been promised is kept, what it has left is given back.
      const path = plan.get(t);
      let back = LONG + 0.8 - t.s;
      // The next place is its own only if no train in front still has it.
      const under = [...owned].some(([o, has]) => o !== t.id && has.has(t.path.at(-1))) ? [] : [t.path.at(-1)];
      for (let i = t.path.length - 2; i >= 0 && back > 0; i -= 1) {
        under.push(t.path[i]);
        if (i > 0) back -= far(at[t.path[i - 1]], at[t.path[i]]);
      }
      const old = owned.get(t.id) ?? new Set();
      owned.set(t.id, new Set([...under, ...path.slice(1).filter((n) => old.has(n))]));
    }
    for (const t of [...w.trains].sort((a, b) => a.due - b.due)) {
      const path = plan.get(t);
      const i = path.findIndex((n, k) => k > 0 && faces(path[k - 1], n));
      const has = owned.get(t.id);
      if (i < 0 || path.slice(1, i + 1).every((n) => has.has(n)) || claim(t, path.slice(1, i + 1))) {
        for (let k = 1; k < path.length - 1 && has.has(path[k]) && (i < 0 || k <= i + 40); k += 1) {
          const s = level.switches[path[k]];
          if (s && path[k - 1] === s[0]) w.set[path[k]] = path[k + 1] === s[1] ? 0 : 1;
        }
      }
      if (i < 0) {
        claim(t, path.slice(1, -1));
        continue;
      }
      const beyond = parts(path, i).slice(1);
      if (beyond.every((n) => owned.get(t.id).has(n)) || claim(t, beyond)) w.green[path[i]] = true;
    }
  };
  const tick = (dt) => {
    w.time += dt;
    for (const o of [...waiting]) if (o.time <= w.time) {
      const b = net.next[o.from][0];
      const start = { ...o, path: [o.from, b], s: 0.01, v: SPEED * o.fast * 0.8 };
      const front = at[o.from];
      if (w.trains.some((t) => w.body(t).some((p) => far(p, front) < LONG + 2.5))) continue;
      const path = net.route(o.from, b, o.to, o.via);
      start.due = o.time + net.length(path) / (SPEED * o.fast);
      w.trains.push(start);
      waiting.splice(waiting.indexOf(o), 1);
    }
    if (w.computer) command();
    for (const t of w.trains) {
      const top = SPEED * t.fast;
      const free = room(t);
      const safe = free === Infinity ? top : Math.sqrt(2 * BRAKE * Math.max(0, free));
      const want = Math.min(top, safe);
      t.v = want > t.v ? Math.min(want, t.v + PULL * dt) : Math.max(want, t.v - 2.4 * BRAKE * dt);
      if (t.v < 0.03 && free < 0.1) t.v = 0;
      t.s += t.v * dt;
      let [a, b] = t.path.slice(-2);
      let size = far(at[a], at[b]);
      while (t.s >= size) {
        const ways = net.ways(a, b);
        if (!ways.length) {
          if (b === t.to) {
            t.gone = true;
            w.done += 1;
            const delay = Math.max(0, w.time - t.due);
            w.late += delay;
            w.events.push("arrived");
          } else {
            w.over = "wrong";
            w.wrong = { id: t.id, to: t.to, at: b };
          }
          break;
        }
        const s = level.switches[b];
        let n = ways[0];
        if (ways.length === 2) n = ways[w.set[b]];
        else if (s) w.set[b] = s[1] === a ? 0 : 1; // from behind, the wheels push the switch over
        t.s -= size;
        t.path.push(n);
        [a, b] = [b, n];
        size = far(at[a], at[b]);
      }
      if (t.v < 0.05) t.still = (t.still ?? 0) + dt;
      if (w.time - t.due > LATE) w.over ??= "late";
    }
    w.trains = w.trains.filter((t) => !t.gone);
    const bodies = w.trains.map((t) => w.body(t));
    for (let i = 0; i < bodies.length; i += 1) for (let j = 0; j < i; j += 1) for (const p of bodies[i]) for (const q of bodies[j]) if (!w.over && far(p, q) < TOUCH) {
      w.over = "crash";
      w.crash = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    }
    if (!w.over && w.done === w.total) w.over = "won";
  };
  /** A switch under a train cannot be moved. */
  w.locked = (id) => w.trains.some((t) => w.body(t).some((p) => far(p, at[id]) < 0.9));
  w.toggle = (id) => {
    if (w.over || w.computer) return false;
    if (Object.hasOwn(w.green, id)) w.green[id] = !w.green[id];
    else if (Object.hasOwn(w.set, id) && !w.locked(id)) w.set[id] = 1 - w.set[id];
    else return false;
    return true;
  };
  w.mean = () => (w.done ? w.late / w.done : 0);
  w.stars = () => (w.over !== "won" ? 0 : w.mean() <= level.par + 2 ? 3 : w.mean() <= 2 * level.par + 8 ? 2 : 1);
  let left = 0;
  w.step = (dt) => {
    left += dt;
    while (left >= STEP - 1e-9 && !w.over) {
      tick(STEP);
      left -= STEP;
    }
    if (w.over) left = 0;
  };
  return w;
}
