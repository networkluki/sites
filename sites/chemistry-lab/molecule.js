// A molecule as a graph: { atoms: [{ el, x, y }], bonds: [{ a, b, n }] }, where a and b are places in
// the list of atoms (a < b) and n is the bond order 1-3. Pure: every change gives a new molecule, or
// { error } with a reason when the valence rules or the limits say no.
import { PARTS, isPart, molarMass } from "./elements.js?v=40013b9cc0";

export const MAX_ATOMS = 48;
export const emptyMolecule = () => ({ atoms: [], bonds: [] });

export const findBond = (mol, a, b) => mol.bonds.find((bond) => (bond.a === a && bond.b === b) || (bond.a === b && bond.b === a)) ?? null;
export function neighbours(mol, i) {
  const out = [];
  for (const { a, b, n } of mol.bonds) {
    if (a === i) out.push({ i: b, n });
    else if (b === i) out.push({ i: a, n });
  }
  return out;
}
export const bondSum = (mol, i) => neighbours(mol, i).reduce((sum, x) => sum + x.n, 0);
const highest = (el) => PARTS[el].valences[PARTS[el].valences.length - 1];
/** How many more bonds the atom can take at most. */
export const room = (mol, i) => highest(mol.atoms[i].el) - bondSum(mol, i);
/** How many hydrogens are missing for the lowest valence that fits. Metals get none. */
export function missing(mol, i) {
  const { valences } = PARTS[mol.atoms[i].el];
  const sum = bondSum(mol, i);
  return (valences.find((v) => v >= sum) ?? sum) - sum;
}
/** Every atom has a valence that is used up, and there is something at all. */
export const isComplete = (mol) => mol.atoms.length > 0 && mol.atoms.every((_, i) => bondSum(mol, i) > 0 && missing(mol, i) === 0);

export function addAtom(mol, el, x = 0, y = 0) {
  if (!isPart(el)) return { error: "element" };
  if (mol.atoms.length >= MAX_ATOMS) return { error: "full" };
  return { atoms: [...mol.atoms, { el, x, y }], bonds: mol.bonds };
}
/** Sets the bond between two atoms to order n; 0 takes it away. */
export function setBond(mol, a, b, n) {
  const size = mol.atoms.length;
  if (a === b || ![a, b].every((i) => Number.isInteger(i) && i >= 0 && i < size)) return { error: "same" };
  if (![0, 1, 2, 3].includes(n)) return { error: "order" };
  const old = findBond(mol, a, b)?.n ?? 0;
  if (n - old > Math.min(room(mol, a), room(mol, b))) return { error: "valence", atom: room(mol, a) < n - old ? a : b };
  const bonds = mol.bonds.filter((bond) => !((bond.a === a && bond.b === b) || (bond.a === b && bond.b === a)));
  if (n) bonds.push({ a: Math.min(a, b), b: Math.max(a, b), n });
  return { atoms: mol.atoms, bonds };
}
export function removeAtom(mol, i) {
  if (!mol.atoms[i]) return mol;
  const move = (k) => (k > i ? k - 1 : k);
  return { atoms: mol.atoms.filter((_, k) => k !== i), bonds: mol.bonds.filter(({ a, b }) => a !== i && b !== i).map(({ a, b, n }) => ({ a: move(a), b: move(b), n })) };
}

/** Angles (radians) for `count` new neighbours of an atom, in the widest gaps between the old ones. */
export function freeAngles(mol, i, count) {
  const { x, y } = mol.atoms[i];
  const taken = neighbours(mol, i).map((k) => Math.atan2(mol.atoms[k.i].y - y, mol.atoms[k.i].x - x)).sort((p, q) => p - q);
  if (!taken.length) return Array.from({ length: count }, (_, k) => (2 * Math.PI * k) / count);
  const gaps = taken.map((from, k) => ({ from, size: k + 1 < taken.length ? taken[k + 1] - from : taken[0] + 2 * Math.PI - from, n: 0 }));
  for (let k = 0; k < count; k += 1) gaps.reduce((best, gap) => (gap.size / (gap.n + 1) > best.size / (best.n + 1) + 1e-9 ? gap : best)).n += 1;
  return gaps.flatMap(({ from, size, n }) => Array.from({ length: n }, (_, k) => from + (size * (k + 1)) / (n + 1)));
}
/** Adds an atom bonded to atom i, in the widest gap. Bond lengths on paper: 1, to hydrogen 0.75. */
export function attach(mol, i, el, n = 1) {
  if (!mol.atoms[i]) return { error: "same" };
  // A single new neighbour of a chain end is drawn at 120°, so that chains zigzag.
  const old = neighbours(mol, i);
  let [angle] = freeAngles(mol, i, 1);
  if (old.length === 1 && n + old[0].n < 4) {
    const p = mol.atoms[old[0].i];
    const back = Math.atan2(p.y - mol.atoms[i].y, p.x - mol.atoms[i].x);
    const before = neighbours(mol, old[0].i).find((k) => k.i !== i);
    let side = 1;
    if (before) {
      const q = mol.atoms[before.i];
      side = Math.sign((q.x - p.x) * (mol.atoms[i].y - p.y) - (q.y - p.y) * (mol.atoms[i].x - p.x)) || 1;
    }
    angle = back + side * ((2 * Math.PI) / 3);
  }
  const length = el === "H" || mol.atoms[i].el === "H" ? 0.75 : 1;
  const grown = addAtom(mol, el, mol.atoms[i].x + Math.cos(angle) * length, mol.atoms[i].y + Math.sin(angle) * length);
  return grown.error ? grown : setBond(grown, i, grown.atoms.length - 1, n);
}
/** Gives every atom except metals the hydrogens it still has room for. */
export function completeWithHydrogen(mol) {
  const total = mol.atoms.reduce((sum, atom, i) => sum + (PARTS[atom.el].metal ? 0 : missing(mol, i)), 0);
  if (mol.atoms.length + total > MAX_ATOMS) return { error: "full" };
  let out = mol;
  for (let i = 0; i < mol.atoms.length; i += 1) {
    if (PARTS[mol.atoms[i].el].metal) continue;
    const { x, y } = mol.atoms[i];
    for (const angle of freeAngles(mol, i, missing(mol, i))) {
      out = addAtom(out, "H", x + Math.cos(angle) * 0.75, y + Math.sin(angle) * 0.75);
      out = setBond(out, i, out.atoms.length - 1, 1);
    }
  }
  return out;
}

/** The connected parts, each as a molecule of its own. */
export function components(mol) {
  const group = new Array(mol.atoms.length).fill(-1);
  let count = 0;
  for (let start = 0; start < group.length; start += 1) {
    if (group[start] !== -1) continue;
    const queue = [start];
    group[start] = count;
    while (queue.length) for (const { i } of neighbours(mol, queue.pop())) if (group[i] === -1) {
      group[i] = count;
      queue.push(i);
    }
    count += 1;
  }
  return Array.from({ length: count }, (_, g) => {
    const places = group.map((x, i) => (x === g ? i : -1)).filter((i) => i !== -1);
    return { atoms: places.map((i) => mol.atoms[i]), bonds: mol.bonds.filter(({ a }) => group[a] === g).map(({ a, b, n }) => ({ a: places.indexOf(a), b: places.indexOf(b), n })) };
  });
}
export function countAtoms(mol) {
  const counts = {};
  for (const { el } of mol.atoms) counts[el] = (counts[el] ?? 0) + 1;
  return counts;
}
/** Hill order: carbon, hydrogen, then the alphabet; without carbon only the alphabet. */
export function hillFormula(counts) {
  const rest = Object.keys(counts).sort();
  const order = counts.C ? ["C", ...(counts.H ? ["H"] : []), ...rest.filter((el) => el !== "C" && el !== "H")] : rest;
  return order.map((el) => el + (counts[el] > 1 ? counts[el] : "")).join("");
}
const USUAL = ["K", "Na", "Ca", "Mg", "Si", "P", "N", "H", "S", "I", "Br", "Cl", "O", "F"];
/** The order formulas are usually written in: with carbon as above, otherwise the least electronegative element first. */
export function usualFormula(counts) {
  if (counts.C) return hillFormula(counts);
  return Object.keys(counts).sort((a, b) => USUAL.indexOf(a) - USUAL.indexOf(b)).map((el) => el + (counts[el] > 1 ? counts[el] : "")).join("");
}
export const massOf = (mol) => molarMass(countAtoms(mol));

/** The number of atoms in the smallest ring that holds the path a-i-b, or 0. */
export function ringSize(mol, a, i, b) {
  const seen = new Map([[a, 2]]);
  const queue = [a];
  while (queue.length) {
    const at = queue.shift();
    for (const next of neighbours(mol, at)) {
      if (next.i === i || seen.has(next.i)) continue;
      seen.set(next.i, seen.get(at) + 1);
      if (next.i === b) return seen.get(b);
      queue.push(next.i);
    }
  }
  return 0;
}
export const hasRing = (mol) => components(mol).some((part) => part.bonds.length >= part.atoms.length);
