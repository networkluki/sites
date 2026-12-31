// Air as lattice Boltzmann: every cell holds nine small streams of air that move one cell per step and collide.
// Collisions are regularised and have a Smagorinsky model for the eddies that are too small for the grid.
export const NX = 240;
export const NY = 112; // the first and last row are mirrors: walls without friction
export const WIND = 0.1; // cells per step
const N = NX * NY;
const CX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
const CY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
const OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];
const MIRROR = [0, 1, 4, 3, 2, 8, 7, 6, 5];
const EDDY = 0.04; // Smagorinsky's constant squared

export function makeFlow() {
  let f = Array.from({ length: 9 }, () => new Float32Array(N));
  let g = Array.from({ length: 9 }, () => new Float32Array(N));
  const rho = new Float32Array(N).fill(1);
  const ux = new Float32Array(N);
  const uy = new Float32Array(N);
  const solid = new Uint8Array(N);
  const near = new Uint8Array(N);
  const sponge = new Float32Array(NX);
  const plain = new Float64Array(NX);
  const flow = { NX, NY, rho, ux, uy, solid, steps: 0, force: [0, 0], tau: 0.52, spin: 0, centre: [0, 0], reset, step, shape, speed };

  const equal = (i, r, u, v) => {
    const cu = 3 * (CX[i] * u + CY[i] * v);
    return W[i] * r * (1 + cu + 0.5 * cu * cu - 1.5 * (u * u + v * v));
  };
  const still = Array.from({ length: 9 }, (_, i) => equal(i, 1, WIND, 0));
  // Near the outlet the air is made thicker, so that eddies leave without an echo.
  for (let x = 0; x < NX; x += 1) sponge[x] = Math.max(0, (x - (NX - 30)) / 30) * 0.5;

  function reset() {
    for (let i = 0; i < 9; i += 1) f[i].fill(still[i]);
    rho.fill(1);
    ux.fill(WIND);
    uy.fill(0);
    for (let k = 0; k < N; k += 1) if (solid[k]) ux[k] = 0;
    flow.steps = 0;
    flow.force = [0, 0];
  }
  /** inside(x, y) says which cells are solid. The air keeps moving; cells that open up start with the wind. */
  function shape(inside) {
    for (let y = 1; y < NY - 1; y += 1) for (let x = 0; x < NX; x += 1) {
      const k = y * NX + x;
      const now = x > 1 && x < NX - 34 && inside(x, y) ? 1 : 0;
      if (!now && solid[k]) {
        for (let i = 0; i < 9; i += 1) f[i][k] = W[i];
        rho[k] = 1;
      }
      if (now) ux[k] = uy[k] = 0;
      solid[k] = now;
    }
    // Where something stands on the ground, the mirror below it is solid too.
    for (let x = 0; x < NX; x += 1) {
      solid[x] = solid[NX + x];
      solid[(NY - 1) * NX + x] = solid[(NY - 2) * NX + x];
    }
    near.fill(0);
    for (let y = 1; y < NY - 1; y += 1) for (let x = 1; x < NX - 1; x += 1) {
      const k = y * NX + x;
      if (solid[k]) continue;
      for (let i = 1; i < 9; i += 1) if (solid[k + CX[i] + CY[i] * NX]) near[k] = 1;
    }
  }
  function speed(x, y) {
    const i = Math.max(0, Math.min(NX - 2, Math.floor(x)));
    const j = Math.max(1, Math.min(NY - 3, Math.floor(y)));
    const [s, t] = [Math.max(0, Math.min(1, x - i)), Math.max(0, Math.min(1, y - j))];
    const k = j * NX + i;
    const at = (a) => (a[k] * (1 - s) + a[k + 1] * s) * (1 - t) + (a[k + NX] * (1 - s) + a[k + NX + 1] * s) * t;
    return [at(ux), at(uy)];
  }
  const at = new Float64Array(9);
  function step() {
    // Mirrors along the top and the bottom.
    for (let i = 0; i < 9; i += 1) {
      const from = f[MIRROR[i]];
      f[i].set(from.subarray(NX, 2 * NX), 0);
      f[i].set(from.subarray((NY - 2) * NX, (NY - 1) * NX), (NY - 1) * NX);
    }
    const [s0, s1, s2, s3, s4, s5, s6, s7, s8] = f;
    const [g0, g1, g2, g3, g4, g5, g6, g7, g8] = g;
    let fx = 0;
    let fy = 0;
    const { spin, tau } = flow;
    const [mx, my] = flow.centre;
    for (let x = 0; x < NX; x += 1) plain[x] = 4.5 - 4.5 / (tau + sponge[x]);
    for (let y = 1; y < NY - 1; y += 1) {
      for (let x = 1; x < NX - 1; x += 1) {
        const k = y * NX + x;
        if (solid[k]) continue;
        const f0 = s0[k];
        let f1 = s1[k - 1];
        let f2 = s2[k - NX];
        let f3 = s3[k + 1];
        let f4 = s4[k + NX];
        let f5 = s5[k - 1 - NX];
        let f6 = s6[k + 1 - NX];
        let f7 = s7[k + 1 + NX];
        let f8 = s8[k - 1 + NX];
        if (near[k]) {
          at[0] = f0; at[1] = f1; at[2] = f2; at[3] = f3; at[4] = f4; at[5] = f5; at[6] = f6; at[7] = f7; at[8] = f8;
          for (let i = 1; i < 9; i += 1) {
            if (!solid[k - CX[i] - CY[i] * NX]) continue;
            // What flew towards the wall comes back, pushed along by the wall if it turns.
            const out = f[OPP[i]][k];
            const wx = -spin * (y - CY[i] / 2 - my);
            const wy = spin * (x - CX[i] / 2 - mx);
            const back = out + 6 * W[i] * (spin ? CX[i] * wx + CY[i] * wy : 0);
            at[i] = back;
            const push = out + back - 2 * W[i]; // more than still air gives
            fx -= CX[i] * push;
            fy -= CY[i] * push;
          }
          f1 = at[1]; f2 = at[2]; f3 = at[3]; f4 = at[4]; f5 = at[5]; f6 = at[6]; f7 = at[7]; f8 = at[8];
        }
        const r = f0 + f1 + f2 + f3 + f4 + f5 + f6 + f7 + f8;
        const d = r - 1;
        const inv = 1 - d * (1 - d * (1 - d)); // 1 / r, as r is always close to 1
        const u = (f1 + f5 + f8 - f3 - f6 - f7) * inv;
        const v = (f2 + f5 + f6 - f4 - f7 - f8) * inv;
        rho[k] = r;
        ux[k] = u;
        uy[k] = v;
        // How far the streams are from rest: the stress, and from it the thickness of small eddies.
        const pxx = f1 + f3 + f5 + f6 + f7 + f8 - r * (1 / 3 + u * u);
        const pyy = f2 + f4 + f5 + f6 + f7 + f8 - r * (1 / 3 + v * v);
        const pxy = f5 - f6 + f7 - f8 - r * u * v;
        const stress = pxx * pxx + pyy * pyy + 2 * pxy * pxy;
        let keep = plain[x];
        if (stress > 1e-7) {
          const t0 = tau + sponge[x];
          keep = 4.5 - 9 / (t0 + Math.sqrt(t0 * t0 + 25.4558 * EDDY * Math.sqrt(stress) * inv));
        }
        const base = 1 - 1.5 * (u * u + v * v);
        const third = (pxx + pyy) / 3;
        const ax = (keep / 9) * (pxx - third);
        const ay = (keep / 9) * (pyy - third);
        const w1 = r / 9;
        const w5 = r / 36;
        const uu = 4.5 * u * u;
        const vv = 4.5 * v * v;
        g0[k] = 4 * w1 * base - (4 / 9) * keep * third;
        g1[k] = w1 * (base + 3 * u + uu) + ax;
        g3[k] = w1 * (base - 3 * u + uu) + ax;
        g2[k] = w1 * (base + 3 * v + vv) + ay;
        g4[k] = w1 * (base - 3 * v + vv) + ay;
        const a = u + v;
        const b = v - u;
        const pa = (keep / 36) * (pxx + pyy + 2 * pxy - third);
        const pb = (keep / 36) * (pxx + pyy - 2 * pxy - third);
        g5[k] = w5 * (base + 3 * a + 4.5 * a * a) + pa;
        g7[k] = w5 * (base - 3 * a + 4.5 * a * a) + pa;
        g6[k] = w5 * (base + 3 * b + 4.5 * b * b) + pb;
        g8[k] = w5 * (base - 3 * b + 4.5 * b * b) + pb;
      }
      // The wind comes in on the left and leaves on the right with whatever speed it has.
      const [l, e] = [y * NX, y * NX + NX - 1];
      for (let i = 0; i < 9; i += 1) {
        g[i][l] = still[i];
        g[i][e] = equal(i, 1, ux[e - 1], uy[e - 1]);
      }
      ux[l] = WIND;
      ux[e] = ux[e - 1];
      uy[e] = uy[e - 1];
    }
    [f, g] = [g, f];
    flow.force = [fx, fy];
    flow.steps += 1;
  }
  reset();
  return flow;
}
/** The relaxation time for air with this viscosity (cells² per step). Below about 0.005 the small objects make the air unstable. */
export const relaxation = (viscosity) => 0.5 + 3 * viscosity;
export const reynolds = (viscosity, size) => (WIND * size) / viscosity;
/** Drag and lift as numbers without units: force divided by what the wind could give on that size. */
export const coefficients = ([fx, fy], size) => [fx, fy].map((v) => v / (0.5 * WIND * WIND * size));
