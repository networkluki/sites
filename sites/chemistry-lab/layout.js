// Puts a molecule neatly on paper (two dimensions, bond length 1). Every pair of atoms has a wanted
// distance that follows from the bonds between them; atoms are moved until the distances fit as
// well as they can. A few seeded starts are tried and the one with the fewest crossings wins. Pure.
import { neighbours, ringSize } from "./molecule.js?v=40013b9cc0";
import { makeRandom } from "./prng.js?v=40013b9cc0";

/** Numbers of bonds between all pairs of atoms (Infinity when they are in different parts). */
export function bondDistances(mol) {
  const near = mol.atoms.map((_, i) => neighbours(mol, i).map((x) => x.i));
  return near.map((_, start) => {
    const d = new Array(near.length).fill(Infinity);
    d[start] = 0;
    const queue = [start];
    while (queue.length) {
      const at = queue.shift();
      for (const j of near[at]) if (d[j] === Infinity) {
        d[j] = d[at] + 1;
        queue.push(j);
      }
    }
    return d;
  });
}
const lengthOf = (mol, a, b) => (mol.atoms[a].el === "H" || mol.atoms[b].el === "H" ? 0.75 : 1);

/** Pairs of bonds that cross each other without sharing an atom. */
export function crossings(atoms, bonds) {
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  let count = 0;
  for (let i = 0; i < bonds.length; i += 1) for (let j = i + 1; j < bonds.length; j += 1) {
    const [p, q] = [bonds[i], bonds[j]];
    if (p.a === q.a || p.a === q.b || p.b === q.a || p.b === q.b) continue;
    const [a, b, c, d] = [atoms[p.a], atoms[p.b], atoms[q.a], atoms[q.b]];
    if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) count += 1;
  }
  return count;
}
export function closest(atoms) {
  let least = Infinity;
  for (let i = 0; i < atoms.length; i += 1) for (let j = i + 1; j < atoms.length; j += 1) least = Math.min(least, Math.hypot(atoms[i].x - atoms[j].x, atoms[i].y - atoms[j].y));
  return least;
}

function targets(mol) {
  const steps = bondDistances(mol);
  const size = mol.atoms.length;
  const pairs = [];
  for (let i = 0; i < size; i += 1) for (let j = i + 1; j < size; j += 1) {
    const n = steps[i][j];
    if (n === Infinity) continue;
    let want;
    if (n === 1) want = lengthOf(mol, i, j);
    else if (n === 2) {
      const mid = neighbours(mol, i).find((x) => steps[x.i][j] === 1).i;
      const near = neighbours(mol, mid);
      const ring = ringSize(mol, i, mid, j);
      const straight = near.length === 2 && near.reduce((sum, x) => sum + x.n, 0) === 4;
      const angle = ring && ring <= 8 ? Math.PI - (2 * Math.PI) / ring : straight ? Math.PI : near.length > 3 ? Math.PI / 1.9 : (2 * Math.PI) / 3;
      const [p, q] = [lengthOf(mol, i, mid), lengthOf(mol, mid, j)];
      want = Math.sqrt(p * p + q * q - 2 * p * q * Math.cos(angle));
    } else want = 0.87 * n - 0.05;
    // Close neighbours count most; the four neighbours of a full atom may spread as they like.
    const loose = n === 2 && neighbours(mol, neighbours(mol, i).find((x) => steps[x.i][j] === 1).i).length > 3;
    pairs.push({ i, j, want, n, weight: loose ? 0.25 : n === 1 ? 4 : 1 / n ** 2 });
  }
  return pairs;
}

export function tidy(mol) {
  const size = mol.atoms.length;
  if (size < 2) return { atoms: mol.atoms.map((a) => ({ ...a, x: 0, y: 0 })), bonds: mol.bonds };
  const pairs = targets(mol);
  const joined = new Set(pairs.map(({ i, j }) => i * size + j));
  let best = null;
  for (let seed = 1; seed <= 24; seed += 1) {
    const random = makeRandom(seed * 7919);
    const spread = Math.sqrt(size) * 1.2;
    const at = mol.atoms.map(({ el }) => ({ el, x: (random() - 0.5) * spread * 2, y: (random() - 0.5) * spread }));
    const move = at.map(() => [0, 0, 0]);
    for (let round = 0; round < 260; round += 1) {
      for (const m of move) m[0] = m[1] = m[2] = 0;
      const push = (i, j, want, weight) => {
        const dx = at[j].x - at[i].x;
        const dy = at[j].y - at[i].y;
        const d = Math.hypot(dx, dy) || 1e-6;
        const k = (weight * (d - want)) / d / 2;
        move[i][0] += dx * k;
        move[i][1] += dy * k;
        move[j][0] -= dx * k;
        move[j][1] -= dy * k;
        move[i][2] += weight;
        move[j][2] += weight;
      };
      for (const { i, j, want, weight, n } of pairs) {
        const d = Math.hypot(at[j].x - at[i].x, at[j].y - at[i].y);
        if (n < 3 || round < 130 || d < 1.05) push(i, j, n < 3 || round < 130 ? want : 1.15, n < 3 || round < 130 ? weight : 0.6);
      }
      // Separate parts keep out of each other's way.
      for (let i = 0; i < size; i += 1) for (let j = i + 1; j < size; j += 1) {
        if (!joined.has(i * size + j) && Math.hypot(at[j].x - at[i].x, at[j].y - at[i].y) < 1.7) push(i, j, 1.7, 0.5);
      }
      move.forEach(([x, y, w], i) => {
        if (!w) return;
        at[i].x += (x / w) * 1.7;
        at[i].y += (y / w) * 1.7;
      });
    }
    const stress = pairs.reduce((sum, { i, j, want, weight }) => sum + weight * (Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y) - want) ** 2, 0);
    const score = crossings(at, mol.bonds) * 100 + Math.max(0, 0.62 - closest(at)) * 200 + stress;
    if (!best || score < best.score - 1e-9) best = { score, at };
  }
  // Wider than high, with the middle at the origin.
  const at = best.at;
  const cx = at.reduce((s, a) => s + a.x, 0) / size;
  const cy = at.reduce((s, a) => s + a.y, 0) / size;
  let [xx, xy, yy] = [0, 0, 0];
  for (const a of at) {
    xx += (a.x - cx) ** 2;
    xy += (a.x - cx) * (a.y - cy);
    yy += (a.y - cy) ** 2;
  }
  const turn = -0.5 * Math.atan2(2 * xy, xx - yy);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return { atoms: at.map(({ el, x, y }) => ({ el, x: (x - cx) * c - (y - cy) * s, y: (x - cx) * s + (y - cy) * c })), bonds: mol.bonds };
}
