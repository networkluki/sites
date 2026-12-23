// Is it the same molecule? Two drawings are the same when their graphs are isomorphic: the atoms can
// be paired so that elements and bonds agree. Pure.
import { countAtoms, hillFormula, neighbours } from "./molecule.js?v=40013b9cc0";

/** Bond orders as text, with alternating six-rings of C and N as "a" (both ways to draw them are one). */
function orders(mol) {
  const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const out = new Map(mol.bonds.map(({ a, b, n }) => [key(a, b), String(n)]));
  const near = mol.atoms.map((_, i) => neighbours(mol, i).map((x) => x.i));
  const rings = [];
  const walk = (path) => {
    const at = path[path.length - 1];
    for (const next of near[at]) {
      if (!["C", "N"].includes(mol.atoms[next].el)) continue;
      if (path.length === 6) {
        if (next === path[0] && path[1] < path[5]) rings.push([...path]);
      } else if (next > path[0] && !path.includes(next)) walk([...path, next]);
    }
  };
  mol.atoms.forEach(({ el }, i) => ["C", "N"].includes(el) && walk([i]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const ring of rings) {
      const edges = ring.map((a, k) => key(a, ring[(k + 1) % 6]));
      const fits = (first) => edges.every((edge, k) => out.get(edge) === "a" || out.get(edge) === (k % 2 === first ? "2" : "1"));
      if (edges.some((edge) => out.get(edge) !== "a") && (fits(0) || fits(1))) {
        for (const edge of edges) out.set(edge, "a");
        changed = true;
      }
    }
  }
  return near.map((list, i) => new Map(list.map((j) => [j, out.get(key(i, j))])));
}

/** A label for every atom that is the same for atoms that may be paired (colour refinement). */
function labels(mol, links) {
  let label = mol.atoms.map(({ el }) => el);
  for (let round = 0; round < mol.atoms.length; round += 1) {
    const next = label.map((own, i) => `${own}(${[...links[i]].map(([j, order]) => order + label[j]).sort().join(",")})`);
    // Short names, given in the order of the alphabet, keep the labels small and comparable.
    const names = [...new Set(next)].sort();
    if (names.length === new Set(label).size && round > 0) return next;
    label = next.map((text) => (text.length > 60 ? hash(text) : text));
  }
  return label;
}
/** A 53-bit text hash (cyrb53); a clash would only cost time, because the pairing itself is checked. */
function hash(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `#${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}

export function isSameMolecule(p, q) {
  const size = p.atoms.length;
  if (size !== q.atoms.length || p.bonds.length !== q.bonds.length || hillFormula(countAtoms(p)) !== hillFormula(countAtoms(q))) return false;
  const [linksP, linksQ] = [orders(p), orders(q)];
  const [labelP, labelQ] = [labels(p, linksP), labels(q, linksQ)];
  if ([...labelP].sort().join("|") !== [...labelQ].sort().join("|")) return false;
  // Pair the atoms along the bonds, so that a wrong guess is seen at once.
  const order = [];
  const seen = new Set();
  for (let i = 0; i < size; i += 1) {
    if (seen.has(i)) continue;
    const queue = [i];
    seen.add(i);
    while (queue.length) {
      const at = queue.shift();
      order.push(at);
      for (const j of linksP[at].keys()) if (!seen.has(j)) {
        seen.add(j);
        queue.push(j);
      }
    }
  }
  const pair = new Array(size).fill(-1);
  const used = new Array(size).fill(false);
  let budget = 200000; // far more than any molecule of 48 atoms needs
  const place = (k) => {
    if (k === size) return true;
    const i = order[k];
    for (let j = 0; j < size; j += 1) {
      if (used[j] || labelP[i] !== labelQ[j] || (budget -= 1) < 0) continue;
      let ok = true;
      for (const [near, text] of linksP[i]) if (pair[near] !== -1 && linksQ[j].get(pair[near]) !== text) {
        ok = false;
        break;
      }
      if (!ok) continue;
      pair[i] = j;
      used[j] = true;
      if (place(k + 1)) return true;
      pair[i] = -1;
      used[j] = false;
    }
    return false;
  };
  return place(0);
}
