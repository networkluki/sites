// A light spring model that makes a web wobble when a thread is plucked. Every free node has a
// displacement from its rest position; it is pulled back to rest and towards the average
// displacement of its neighbours, with damping. Fixed nodes (anchors) never move. Pure: the
// app calls step() once per animation frame, and only while something is still moving.

const K_REST = 22; // pull back to the rest position
const K_LINK = 280; // pull towards the neighbours' average (scaled by the average, so stable for any degree)
const DAMPING = 4;
const STOP = 2e-7; // energy (relative to the picture's size) below which no movement is visible

export function createSim(web) {
  const n = web.x.length;
  const degree = new Int32Array(n);
  for (let e = 0; e < web.ea.length; e++) {
    degree[web.ea[e]]++;
    degree[web.eb[e]]++;
  }
  const offset = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) offset[i + 1] = offset[i] + degree[i];
  const fill = offset.slice(0, n);
  const adj = new Int32Array(offset[n]);
  for (let e = 0; e < web.ea.length; e++) {
    adj[fill[web.ea[e]]++] = web.eb[e];
    adj[fill[web.eb[e]]++] = web.ea[e];
  }
  const size = Math.min(web.width, web.height);
  return {
    web,
    n,
    offset,
    adj,
    size,
    maxD: size * 0.045,
    dx: new Float64Array(n),
    dy: new Float64Array(n),
    vx: new Float64Array(n),
    vy: new Float64Array(n),
    ax: new Float64Array(n),
    ay: new Float64Array(n),
    px: Float64Array.from(web.x),
    py: Float64Array.from(web.y),
    time: 0,
    grab: -1,
    gx: 0,
    gy: 0,
  };
}

/** Advances the model by dt seconds. `wind` is 0 (calm) to 1. Returns the remaining energy. */
export function step(sim, dt, wind = 0) {
  const { n, offset, adj, dx, dy, vx, vy, ax, ay, web } = sim;
  const fixed = web.fixed;
  sim.time += dt;
  const gust = wind ? wind * sim.size * 0.9 * (0.6 + 0.4 * Math.sin(sim.time * 0.7)) : 0;
  for (let i = 0; i < n; i++) {
    if (fixed[i]) continue;
    let fx = -K_REST * dx[i];
    let fy = -K_REST * dy[i];
    const from = offset[i];
    const to = offset[i + 1];
    if (to > from) {
      let sx = 0;
      let sy = 0;
      for (let k = from; k < to; k++) {
        sx += dx[adj[k]];
        sy += dy[adj[k]];
      }
      const count = to - from;
      fx += K_LINK * (sx / count - dx[i]);
      fy += K_LINK * (sy / count - dy[i]);
    }
    if (gust) {
      fx += gust * Math.sin(sim.time * 1.7 + web.y[i] * 0.004 + web.x[i] * 0.001);
      fy += gust * 0.45 * Math.cos(sim.time * 1.3 + web.x[i] * 0.003);
    }
    ax[i] = fx - DAMPING * vx[i];
    ay[i] = fy - DAMPING * vy[i];
  }
  let energy = 0;
  const max = sim.maxD;
  for (let i = 0; i < n; i++) {
    if (fixed[i]) continue;
    vx[i] += ax[i] * dt;
    vy[i] += ay[i] * dt;
    dx[i] += vx[i] * dt;
    dy[i] += vy[i] * dt;
    const d = Math.hypot(dx[i], dy[i]);
    if (d > max) {
      dx[i] *= max / d;
      dy[i] *= max / d;
      vx[i] *= 0.5;
      vy[i] *= 0.5;
    }
    energy += vx[i] * vx[i] + vy[i] * vy[i] + K_REST * (dx[i] * dx[i] + dy[i] * dy[i]);
  }
  if (sim.grab >= 0 && !fixed[sim.grab]) {
    dx[sim.grab] = sim.gx;
    dy[sim.grab] = sim.gy;
    vx[sim.grab] = 0;
    vy[sim.grab] = 0;
  }
  for (let i = 0; i < n; i++) {
    sim.px[i] = Math.min(web.width, Math.max(0, web.x[i] + dx[i]));
    sim.py[i] = Math.min(web.height, Math.max(0, web.y[i] + dy[i]));
  }
  return energy / (sim.size * sim.size);
}

export const isSettled = (energy) => energy < STOP;

/** Sets every node back to rest. */
export function settle(sim) {
  sim.dx.fill(0);
  sim.dy.fill(0);
  sim.vx.fill(0);
  sim.vy.fill(0);
  sim.px.set(sim.web.x);
  sim.py.set(sim.web.y);
  sim.grab = -1;
}

function kick(sim, node, ix, iy) {
  if (sim.web.fixed[node]) return;
  sim.vx[node] += ix;
  sim.vy[node] += iy;
}

/** Plucks one edge across its length, near parameter t (0..1). */
export function pluckEdge(sim, e, t = 0.5, strength = 1) {
  const { web } = sim;
  const a = web.ea[e];
  const b = web.eb[e];
  const ex = web.x[b] - web.x[a];
  const ey = web.y[b] - web.y[a];
  const len = Math.hypot(ex, ey) || 1;
  const v = sim.size * 0.45 * strength;
  kick(sim, a, (-ey / len) * v * (1 - t * 0.5), (ex / len) * v * (1 - t * 0.5));
  kick(sim, b, (-ey / len) * v * (0.5 + t * 0.5), (ex / len) * v * (0.5 + t * 0.5));
}

/** Plucks a whole thread, strongest in its middle. */
export function pluckThread(sim, threadIndex, strength = 1) {
  const thread = sim.web.threads[threadIndex];
  if (!thread) return;
  const count = thread.edges.length;
  thread.edges.forEach((e, k) => pluckEdge(sim, e, 0.5, strength * 0.55 * Math.sin((Math.PI * (k + 0.5)) / count) + 0.1));
}

/** Holds a node at a displacement (dragging); pass node -1 to let go. */
export function grab(sim, node, gx = 0, gy = 0) {
  if (node < 0 || sim.web.fixed[node]) {
    sim.grab = -1;
    return;
  }
  const d = Math.hypot(gx, gy);
  const k = d > sim.maxD ? sim.maxD / d : 1;
  sim.grab = node;
  sim.gx = gx * k;
  sim.gy = gy * k;
}
