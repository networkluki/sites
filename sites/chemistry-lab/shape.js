// The shape of a molecule in space. VSEPR (electron pairs keep apart) gives the angles around every
// atom, covalent radii give the bond lengths, and a small relaxation finds places that fit both.
// A model for looking at, not a quantum calculation. Pure.
import { PARTS } from "./elements.js?v=40013b9cc0";
import { bondSum, neighbours, ringSize } from "./molecule.js?v=40013b9cc0";
import { bondDistances } from "./layout.js?v=40013b9cc0";
import { makeRandom } from "./prng.js?v=40013b9cc0";

const RAD = Math.PI / 180;
export const TETRAHEDRAL = Math.acos(-1 / 3) / RAD; // 109.47°
const between = (u, v) => Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) / RAD;
// Directions for five and six electron pairs; lone pairs take the first places in the list "lone".
const FIVE = { bonds: [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-0.5, Math.sqrt(3) / 2, 0], [-0.5, -Math.sqrt(3) / 2, 0]] };
const SIX = { bonds: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] };

export const lonePairs = (mol, i) => Math.max(0, Math.floor((PARTS[mol.atoms[i].el].outer - bondSum(mol, i)) / 2));
const hasDouble = (mol, i) => neighbours(mol, i).some((x) => x.n > 1);
/** Nitrogen next to a double bond (amides, caffeine) is nearly flat: its lone pair takes part in the bond. */
const flatNitrogen = (mol, i) => mol.atoms[i].el === "N" && neighbours(mol, i).length === 3 && neighbours(mol, i).some((x) => mol.atoms[x.i].el === "C" && hasDouble(mol, x.i));

/** { key, angle, pairs, near }: the name of the shape around an atom and its ideal angle, or null for an end. */
export function shapeAt(mol, i) {
  const near = neighbours(mol, i).length;
  if (near < 2 || PARTS[mol.atoms[i].el].metal) return null;
  const pairs = flatNitrogen(mol, i) ? 0 : lonePairs(mol, i);
  const table = {
    "2+0": ["linear", 180], "2+1": ["bent", 118], "2+2": ["bent", 104.5],
    "3+0": ["trigonal", 120], "3+1": ["pyramid", 107], "4+0": ["tetrahedral", TETRAHEDRAL],
    "4+1": ["seesaw", 90], "5+0": ["bipyramid", 90], "6+0": ["octahedral", 90],
  };
  const [key, angle] = table[`${near}+${pairs}`] ?? ["other", TETRAHEDRAL];
  return { key, angle, pairs, near };
}

export function bondLength(mol, a, b, n) {
  const factor = n === 3 ? 0.78 : n === 2 ? 0.87 : 1;
  return (PARTS[mol.atoms[a].el].radius + PARTS[mol.atoms[b].el].radius) * factor;
}

/** The wanted angle j-i-k in degrees for every pair of neighbours of atom i. */
function anglesAt(mol, i) {
  const near = neighbours(mol, i);
  const out = [];
  const shape = shapeAt(mol, i);
  if (near.length < 2) return out;
  const wide = shape?.key === "bipyramid" || shape?.key === "seesaw" ? FIVE.bonds : shape?.key === "octahedral" ? SIX.bonds : null;
  let fallback = shape?.angle ?? (near.length === 2 ? 180 : TETRAHEDRAL); // two neighbours of a metal: a straight line
  if (shape?.key === "other") fallback = TETRAHEDRAL;
  for (let p = 0; p < near.length; p += 1) for (let q = p + 1; q < near.length; q += 1) {
    const ring = ringSize(mol, near[p].i, i, near[q].i);
    const small = ring > 0 && ring <= 5;
    out.push({ j: near[p].i, k: near[q].i, ring: ring > 0 && ring <= 6 ? ring : 0, angle: wide ? between(wide[p], wide[q]) : small ? 180 - 360 / ring : fallback });
  }
  // Around a flat atom the three angles make 360°: what the rings take, the others get.
  if (shape?.key === "trigonal") {
    const fixed = out.filter((x) => x.ring);
    const free = out.filter((x) => !x.ring);
    if (fixed.some((x) => x.ring < 6) && free.length) for (const x of free) x.angle = (360 - fixed.reduce((sum, f) => sum + f.angle, 0)) / free.length;
  }
  return out;
}

/** Places in Å, centred: [{ x, y, z }]. The same molecule always gives the same places. */
export function embed(mol) {
  const size = mol.atoms.length;
  if (size === 0) return [];
  if (size === 1) return [{ x: 0, y: 0, z: 0 }];
  const steps = bondDistances(mol);
  const metals = mol.atoms.some(({ el }) => PARTS[el].metal);
  const fixed = mol.bonds.map(({ a, b, n }) => ({ i: a, j: b, d: bondLength(mol, a, b, n), w: 1 }));
  const length = (i, j) => fixed.find((f) => (f.i === i && f.j === j) || (f.i === j && f.j === i)).d;
  for (let i = 0; i < size; i += 1) for (const { j, k, angle } of anglesAt(mol, i)) {
    if (steps[j][k] === 1) continue; // a three-ring: the bond decides
    // A ring with a metal is only a way of drawing an ionic compound: the bond lengths come first.
    const loose = metals && ringSize(mol, j, i, k) > 0;
    const [p, q] = [length(i, j), length(i, k)];
    fixed.push({ i: j, j: k, d: Math.sqrt(p * p + q * q - 2 * p * q * Math.cos(angle * RAD)), w: loose ? 0.02 : 0.7 });
  }
  // Groups that lie in one plane: a double bond (or a flat nitrogen's bond) with everything next to it.
  const flat = [];
  const isFlat = (i) => ["trigonal", "bent"].includes(shapeAt(mol, i)?.key) && (hasDouble(mol, i) || flatNitrogen(mol, i));
  for (const { a, b, n } of mol.bonds) {
    if (!isFlat(a) || !isFlat(b) || (n === 1 && !flatNitrogen(mol, a) && !flatNitrogen(mol, b) && !ringOf(mol, a, b))) continue;
    flat.push([...new Set([a, b, ...neighbours(mol, a).map((x) => x.i), ...neighbours(mol, b).map((x) => x.i)])]);
  }
  for (let i = 0; i < size; i += 1) if (shapeAt(mol, i)?.key === "trigonal") flat.push([i, ...neighbours(mol, i).map((x) => x.i)]);
  const far = [];
  for (let i = 0; i < size; i += 1) for (let j = i + 1; j < size; j += 1) if (steps[i][j] > 2) {
    const light = (mol.atoms[i].el === "H") + (mol.atoms[j].el === "H");
    far.push({ i, j, least: steps[i][j] === 3 ? [2.75, 2.4, 2.15][light] : [3.1, 2.6, 2.2][light], apart: steps[i][j] === Infinity });
  }
  let best = null;
  // Good places are often found at the first start; only difficult molecules need them all.
  for (let seed = 1; seed <= 12 && !(best?.score < 0.02); seed += 1) {
    const random = makeRandom(seed * 104729);
    const spread = 1.6 * Math.cbrt(size);
    const at = mol.atoms.map(() => [0, 1, 2].map(() => (random() - 0.5) * spread));
    const pull = (i, j, want, w) => {
      const d = [0, 1, 2].map((k) => at[j][k] - at[i][k]);
      const r = Math.hypot(...d) || 1e-6;
      const f = (w * (r - want)) / r / 2;
      for (let k = 0; k < 3; k += 1) {
        at[i][k] += d[k] * f;
        at[j][k] -= d[k] * f;
      }
    };
    const rounds = size < 12 ? 1200 : 500;
    for (let round = 0; round < rounds; round += 1) {
      const late = round / rounds;
      if (late < 0.8) for (const { i, j, least, apart } of far) {
        const r = Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1], at[i][2] - at[j][2]);
        // Chains stretch out: a weak push at all distances that fades away, and a firm one when too close.
        if (r < least) pull(i, j, least, 0.25);
        else if (late < 0.5 && !apart) pull(i, j, r + 0.04, 1);
        else if (apart && r > 5) pull(i, j, 5, 0.02);
      }
      for (const { i, j, d, w } of fixed) pull(i, j, d, w);
      if (round % 2 === 0) for (const group of flat) flatten(at, group, late < 0.3 ? 0.4 : 0.9);
    }
    const strain = fixed.reduce((sum, { i, j, d }) => sum + (Math.hypot(...[0, 1, 2].map((k) => at[i][k] - at[j][k])) - d) ** 2, 0);
    const crowd = far.reduce((sum, { i, j, least }) => sum + Math.max(0, least - 0.1 - Math.hypot(...[0, 1, 2].map((k) => at[i][k] - at[j][k]))) ** 2, 0);
    const score = strain * 10 + crowd;
    if (!best || score < best.score - 1e-9) best = { score, at };
  }
  const middle = [0, 1, 2].map((k) => best.at.reduce((sum, p) => sum + p[k], 0) / size);
  return best.at.map((p) => ({ x: p[0] - middle[0], y: p[1] - middle[1], z: p[2] - middle[2] }));
}
/** Two neighbours that share a ring of at most six atoms. */
function ringOf(mol, a, b) {
  return neighbours(mol, b).some((x) => x.i !== a && ringSize(mol, a, b, x.i) > 0 && ringSize(mol, a, b, x.i) <= 6);
}
/** Moves a group of points towards the plane that fits them best. */
function flatten(at, group, w) {
  const n = group.length;
  const c = [0, 1, 2].map((k) => group.reduce((sum, i) => sum + at[i][k], 0) / n);
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const i of group) for (let p = 0; p < 3; p += 1) for (let q = 0; q < 3; q += 1) m[p][q] += (at[i][p] - c[p]) * (at[i][q] - c[q]);
  const normal = thinnest(m);
  for (const i of group) {
    const off = (at[i][0] - c[0]) * normal[0] + (at[i][1] - c[1]) * normal[1] + (at[i][2] - c[2]) * normal[2];
    for (let k = 0; k < 3; k += 1) at[i][k] -= off * normal[k] * w;
  }
}
/** The direction in which a cloud of points is thinnest: the smallest eigenvector, by repeated multiplication. */
export function thinnest(m) {
  const trace = m[0][0] + m[1][1] + m[2][2] || 1;
  let v = [0.48, 0.62, 0.62];
  for (let round = 0; round < 24; round += 1) {
    const next = [0, 1, 2].map((p) => trace * v[p] - (m[p][0] * v[0] + m[p][1] * v[1] + m[p][2] * v[2]));
    const size = Math.hypot(...next) || 1;
    v = next.map((x) => x / size);
  }
  return v;
}
/** The angle a-b-c in degrees between places. */
export function angleBetween(at, a, b, c) {
  const u = [at[a].x - at[b].x, at[a].y - at[b].y, at[a].z - at[b].z];
  const v = [at[c].x - at[b].x, at[c].y - at[b].y, at[c].z - at[b].z];
  return between(u.map((x) => x / Math.hypot(...u)), v.map((x) => x / Math.hypot(...v)));
}
