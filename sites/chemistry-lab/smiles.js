// Reads the small part of the SMILES notation that molecules.js uses: atoms (two-letter metals in
// brackets), - = # bonds, branches and ring numbers. Hydrogens are filled in by the valence rules.
import { isPart } from "./elements.js?v=40013b9cc0";
import { addAtom, completeWithHydrogen, setBond } from "./molecule.js?v=40013b9cc0";

const TOKEN = /\[([A-Z][a-z]?)\]|(Cl|Br|[HCNOFPSI])|([-=#])|([()])|(\d)/y;
export function heavyFromSmiles(text) {
  let mol = { atoms: [], bonds: [] };
  let last = null;
  let order = 1;
  const stack = [];
  const open = new Map();
  const bond = (a, b, n) => {
    mol = setBond(mol, a, b, n);
    if (mol.error) throw new SyntaxError(`bond in ${text}`);
  };
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const m = TOKEN.exec(text);
    if (!m) throw new SyntaxError(`unknown part in ${text}`);
    const el = m[1] ?? m[2];
    if (el) {
      if (!isPart(el)) throw new SyntaxError(`unknown atom in ${text}`);
      mol = addAtom(mol, el);
      const at = mol.atoms.length - 1;
      if (last !== null) bond(last, at, order);
      last = at;
      order = 1;
    } else if (m[3]) order = { "-": 1, "=": 2, "#": 3 }[m[3]];
    else if (m[4] === "(") stack.push(last);
    else if (m[4] === ")") last = stack.pop();
    else if (open.has(m[5])) {
      const start = open.get(m[5]);
      open.delete(m[5]);
      bond(start.at, last, Math.max(order, start.order));
      order = 1;
    } else {
      open.set(m[5], { at: last, order });
      order = 1;
    }
  }
  if (open.size || stack.length) throw new SyntaxError(`unfinished ${text}`);
  return mol;
}
export const fromSmiles = (text) => completeWithHydrogen(heavyFromSmiles(text));
