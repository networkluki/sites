// Toy topology optimisation on a coarse 2D grid, after Sigmund's educational "99 line"
// SIMP code (2001): linear-elastic plane stress, square 4-node elements, density-based
// material with penalisation, a sensitivity filter and the optimality-criteria update.
// Simplified on purpose: coarse grid, one material, point loads, no manufacturing rules.

export const GRID = { nelx: 32, nely: 16 };
export const PENAL = 3;
export const RMIN = 1.5;
export const XMIN = 0.001;
export const MOVE = 0.2;
export const MAX_ITER = 60;
export const TOLERANCE = 0.01;
export const VOLUME = { min: 0.3, max: 0.8, step: 0.05, initial: 0.4 };
export const TOOLS = ["support", "load", "erase"];

/** Element stiffness matrix for a unit square, E = 1, ν = 0.3 (as in the 99-line code). */
export const KE = (() => {
  const nu = 0.3;
  const k = [
    1 / 2 - nu / 6,
    1 / 8 + nu / 8,
    -1 / 4 - nu / 12,
    -1 / 8 + (3 * nu) / 8,
    -1 / 4 + nu / 12,
    -1 / 8 - nu / 8,
    nu / 6,
    1 / 8 - (3 * nu) / 8,
  ];
  const map = [
    [0, 1, 2, 3, 4, 5, 6, 7],
    [1, 0, 7, 6, 5, 4, 3, 2],
    [2, 7, 0, 5, 6, 3, 4, 1],
    [3, 6, 5, 0, 7, 2, 1, 4],
    [4, 5, 6, 7, 0, 1, 2, 3],
    [5, 4, 3, 2, 1, 0, 7, 6],
    [6, 3, 4, 1, 2, 7, 0, 5],
    [7, 2, 1, 4, 3, 6, 5, 0],
  ];
  const f = 1 / (1 - nu * nu);
  return map.map((row) => row.map((i) => f * k[i]));
})();

export const nodeIndex = (ix, iy, nely = GRID.nely) => (nely + 1) * ix + iy;
export const nodeXY = (node, nely = GRID.nely) => [Math.floor(node / (nely + 1)), node % (nely + 1)];

function edofs(ex, ey, nely) {
  const n1 = (nely + 1) * ex + ey;
  const n2 = (nely + 1) * (ex + 1) + ey;
  return [2 * n1, 2 * n1 + 1, 2 * n2, 2 * n2 + 1, 2 * n2 + 2, 2 * n2 + 3, 2 * n1 + 2, 2 * n1 + 3];
}

/** Ready-made load cases. Nodes are (ix, iy) with iy = 0 at the top edge. */
export function preset(id, grid = GRID) {
  const { nelx, nely } = grid;
  const n = (ix, iy) => nodeIndex(ix, iy, nely);
  const midY = Math.round(nely / 2);
  if (id === "bridge") {
    return { supports: [n(0, nely), n(1, nely), n(nelx - 1, nely), n(nelx, nely)], loads: [n(Math.round(nelx / 2), 0)] };
  }
  if (id === "shelf") {
    const supports = [];
    for (let iy = 0; iy <= 3; iy += 1) supports.push(n(0, iy));
    for (let iy = nely - 3; iy <= nely; iy += 1) supports.push(n(0, iy));
    return { supports, loads: [n(nelx, 0)] };
  }
  // cantilever: the whole left edge is clamped, a load hangs at the middle of the right edge
  const supports = [];
  for (let iy = 0; iy <= nely; iy += 1) supports.push(n(0, iy));
  return { supports, loads: [n(nelx, midY)] };
}
export const PRESETS = ["cantilever", "bridge", "shelf"];

/** Apply a tool to a node. A node is either a support, a load or nothing. Returns new sets. */
export function applyTool(problem, tool, node) {
  const total = (problem.grid.nelx + 1) * (problem.grid.nely + 1);
  if (!Number.isInteger(node) || node < 0 || node >= total || !TOOLS.includes(tool)) return problem;
  const supports = problem.supports.filter((s) => s !== node);
  const loads = problem.loads.filter((l) => l !== node);
  if (tool === "support") supports.push(node);
  if (tool === "load") loads.push(node);
  return { ...problem, supports, loads };
}

export function createProblem({ grid = GRID, supports = [], loads = [], volfrac = VOLUME.initial } = {}) {
  const total = (grid.nelx + 1) * (grid.nely + 1);
  const valid = (list) => [...new Set(list.filter((n) => Number.isInteger(n) && n >= 0 && n < total))];
  const v = Number(volfrac);
  const fixed = valid(supports);
  return {
    grid,
    supports: fixed,
    // A load on a supported node would go straight into the support: drop it.
    loads: valid(loads).filter((n) => !fixed.includes(n)),
    volfrac: Number.isFinite(v) ? Math.min(VOLUME.max, Math.max(VOLUME.min, v)) : VOLUME.initial,
  };
}

/** Problems that would make the stiffness matrix singular or the task empty. */
export function validate(problem) {
  const errors = [];
  if (problem.supports.length < 2) errors.push("needSupports");
  if (problem.loads.length < 1) errors.push("needLoad");
  return errors;
}

// --- finite elements ------------------------------------------------------------------------

/** Assemble the global stiffness matrix in banded upper storage: A[i*bw + (j-i)], j >= i. */
export function assemble(problem, x, penal = PENAL) {
  const { nelx, nely } = problem.grid;
  const n = 2 * (nelx + 1) * (nely + 1);
  const bw = 2 * (nely + 1) + 4;
  const band = new Float64Array(n * bw);
  for (let ex = 0; ex < nelx; ex += 1) {
    for (let ey = 0; ey < nely; ey += 1) {
      const e = ex * nely + ey;
      const scale = x[e] ** penal;
      const dofs = edofs(ex, ey, nely);
      for (let a = 0; a < 8; a += 1) {
        for (let b = 0; b < 8; b += 1) {
          const i = dofs[a];
          const j = dofs[b];
          if (j >= i) band[i * bw + (j - i)] += scale * KE[a][b];
        }
      }
    }
  }
  return { n, bw, band };
}

export function forceVector(problem) {
  const n = 2 * (problem.grid.nelx + 1) * (problem.grid.nely + 1);
  const f = new Float64Array(n);
  const each = problem.loads.length ? 1 / problem.loads.length : 0;
  for (const node of problem.loads) f[2 * node + 1] += each; // +y dof points down the screen
  return f;
}

export function fixedDofs(problem) {
  return problem.supports.flatMap((node) => [2 * node, 2 * node + 1]);
}

/** Band matrix–vector product (symmetric), used by the tests to check residuals. */
export function bandMultiply({ n, bw, band }, u) {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    out[i] += band[i * bw] * u[i];
    for (let d = 1; d < bw && i + d < n; d += 1) {
      const v = band[i * bw + d];
      if (v === 0) continue;
      out[i] += v * u[i + d];
      out[i + d] += v * u[i];
    }
  }
  return out;
}

/** Solve K u = f with fixed dofs (u = 0 there) by banded Cholesky. Returns null if singular. */
export function solve(problem, x, penal = PENAL) {
  const K = assemble(problem, x, penal);
  const { n, bw, band } = K;
  const f = forceVector(problem);
  for (const d of fixedDofs(problem)) {
    for (let k = 1; k < bw; k += 1) {
      if (d + k < n) band[d * bw + k] = 0;
      if (d - k >= 0) band[(d - k) * bw + k] = 0;
    }
    band[d * bw] = 1;
    f[d] = 0;
  }
  // In-place banded Cholesky: band becomes U with A = Uᵀ U.
  for (let i = 0; i < n; i += 1) {
    const jmax = Math.min(n - 1, i + bw - 1);
    for (let j = i; j <= jmax; j += 1) {
      let s = band[i * bw + (j - i)];
      for (let k = Math.max(0, j - bw + 1); k < i; k += 1) s -= band[k * bw + (i - k)] * band[k * bw + (j - k)];
      if (j === i) {
        if (!(s > 1e-14)) return null;
        band[i * bw] = Math.sqrt(s);
      } else band[i * bw + (j - i)] = s / band[i * bw];
    }
  }
  const y = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    let s = f[i];
    for (let k = Math.max(0, i - bw + 1); k < i; k += 1) s -= band[k * bw + (i - k)] * y[k];
    y[i] = s / band[i * bw];
  }
  const u = new Float64Array(n);
  for (let i = n - 1; i >= 0; i -= 1) {
    let s = y[i];
    for (let j = i + 1; j <= Math.min(n - 1, i + bw - 1); j += 1) s -= band[i * bw + (j - i)] * u[j];
    u[i] = s / band[i * bw];
  }
  return u;
}

/** Compliance (lower = stiffer) and its sensitivities for densities x. */
export function analyse(problem, x, penal = PENAL) {
  const u = solve(problem, x, penal);
  if (!u) return null;
  const { nelx, nely } = problem.grid;
  const dc = new Float64Array(nelx * nely);
  let c = 0;
  for (let ex = 0; ex < nelx; ex += 1) {
    for (let ey = 0; ey < nely; ey += 1) {
      const e = ex * nely + ey;
      const dofs = edofs(ex, ey, nely);
      let energy = 0;
      for (let a = 0; a < 8; a += 1) {
        let row = 0;
        for (let b = 0; b < 8; b += 1) row += KE[a][b] * u[dofs[b]];
        energy += u[dofs[a]] * row;
      }
      c += x[e] ** penal * energy;
      dc[e] = -penal * x[e] ** (penal - 1) * energy;
    }
  }
  return { u, compliance: c, dc };
}

/** Mesh-independency filter from the 99-line code. */
export function filterSensitivities(grid, x, dc, rmin = RMIN) {
  const { nelx, nely } = grid;
  const out = new Float64Array(dc.length);
  const r = Math.floor(rmin);
  for (let ex = 0; ex < nelx; ex += 1) {
    for (let ey = 0; ey < nely; ey += 1) {
      let sum = 0;
      let acc = 0;
      for (let kx = Math.max(ex - r, 0); kx <= Math.min(ex + r, nelx - 1); kx += 1) {
        for (let ky = Math.max(ey - r, 0); ky <= Math.min(ey + r, nely - 1); ky += 1) {
          const fac = rmin - Math.hypot(ex - kx, ey - ky);
          if (fac <= 0) continue;
          sum += fac;
          acc += fac * x[kx * nely + ky] * dc[kx * nely + ky];
        }
      }
      const e = ex * nely + ey;
      out[e] = acc / (x[e] * sum);
    }
  }
  return out;
}

/** Optimality-criteria update with bisection on the volume constraint. */
export function ocUpdate(x, dc, volfrac, move = MOVE) {
  const target = volfrac * x.length;
  let l1 = 0;
  let l2 = 1e9;
  let xnew = new Float64Array(x.length);
  while ((l2 - l1) / (l1 + l2) > 1e-4) {
    const lmid = 0.5 * (l1 + l2);
    let sum = 0;
    for (let e = 0; e < x.length; e += 1) {
      const be = x[e] * Math.sqrt(Math.max(0, -dc[e]) / lmid);
      const v = Math.max(XMIN, Math.max(x[e] - move, Math.min(1, Math.min(x[e] + move, be))));
      xnew[e] = v;
      sum += v;
    }
    if (sum > target) l1 = lmid;
    else l2 = lmid;
  }
  return xnew;
}

export function createState(problem) {
  const nel = problem.grid.nelx * problem.grid.nely;
  return { x: new Float64Array(nel).fill(problem.volfrac), iter: 0, change: 1, compliance: Number.NaN, done: false, error: null };
}

/** One optimisation step. Returns a new state; never throws. */
export function step(problem, state) {
  const errors = validate(problem);
  if (errors.length) return { ...state, error: errors[0], done: true };
  const result = analyse(problem, state.x);
  if (!result) return { ...state, error: "singular", done: true };
  const dcn = filterSensitivities(problem.grid, state.x, result.dc);
  const xnew = ocUpdate(state.x, dcn, problem.volfrac);
  let change = 0;
  for (let e = 0; e < xnew.length; e += 1) change = Math.max(change, Math.abs(xnew[e] - state.x[e]));
  const iter = state.iter + 1;
  return { x: xnew, iter, change, compliance: result.compliance, done: change < TOLERANCE || iter >= MAX_ITER, error: null };
}

export function compliance(problem, x) {
  return analyse(problem, x)?.compliance ?? Number.NaN;
}

/** Stiffness of a design relative to a solid block (same loads and supports). */
export function stiffnessShare(problem, x) {
  const solid = compliance(problem, new Float64Array(x.length).fill(1));
  const design = compliance(problem, x);
  return solid / design;
}

/**
 * The printable version of a grey design: the densest cells become solid, the rest empty,
 * keeping the same amount of material.
 */
export function printable(x, volfrac) {
  const n = Math.round(Math.min(1, Math.max(0, volfrac)) * x.length);
  const order = [...x.keys()].sort((a, b) => x[b] - x[a] || a - b);
  const out = new Float64Array(x.length).fill(XMIN);
  for (let i = 0; i < n; i += 1) out[order[i]] = 1;
  return out;
}

export function volumeShare(x) {
  let s = 0;
  for (const v of x) s += v;
  return s / x.length;
}
