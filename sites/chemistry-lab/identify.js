// Finds the name of a drawn molecule. The graphs of the known molecules are built when first needed.
import { isSameMolecule } from "./isomorphism.js?v=40013b9cc0";
import { countAtoms, hillFormula, isComplete } from "./molecule.js?v=40013b9cc0";
import { MOLECULES } from "./molecules.js?v=40013b9cc0";
import { fromSmiles } from "./smiles.js?v=40013b9cc0";

let index = null;
function known() {
  if (!index) {
    index = new Map();
    for (const entry of MOLECULES) {
      const mol = fromSmiles(entry.smiles);
      const key = hillFormula(countAtoms(mol));
      if (!index.has(key)) index.set(key, []);
      index.get(key).push({ entry, mol });
    }
  }
  return index;
}
/** The known molecules with the same formula (isomers among them), as entries. */
export const sameFormula = (mol) => (known().get(hillFormula(countAtoms(mol))) ?? []).map((x) => x.entry);
/** The entry in molecules.js for one connected, complete molecule, or null. */
export function identify(mol) {
  if (!isComplete(mol)) return null;
  return (known().get(hillFormula(countAtoms(mol))) ?? []).find((x) => isSameMolecule(x.mol, mol))?.entry ?? null;
}
