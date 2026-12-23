// The family tree: branches with children. Animals are hung on the branch named in animals.js.
// The words for every branch are in the text files under t.branches.
import { ANIMALS } from "./animals.js?v=f4486934cb";

const node = (id, ...children) => Object.freeze({ id, children: Object.freeze(children) });
const THEROPODS = [
  node("earlytheropods"), node("abelisaurs"),
  node("tetanurae", node("spinosaurs"), node("allosaurs"),
    node("coelurosaurs", node("tyrannosaurs"), node("compsognathids"), node("ostrichmimics"), node("therizinosaurs"), node("oviraptors"), node("raptors"), node("nearbirds"), node("birds"))),
];
const SAUROPODS = [node("early"), node("prosauropods"), node("sauropods", node("diplodocids"), node("brachiosaurs"), node("titanosaurs"))];
const ORNITHISCHIA = node("ornithischia",
  node("heterodontosaurs"), node("earlyornithischians"),
  node("thyreophora", node("stegosaurs"), node("ankylosaurs")),
  node("marginocephalia", node("domeheads"), node("earlyhorned"), node("horned")),
  node("ornithopods", node("iguanodonts"), node("hadrosaurs")));

export const TREES = Object.freeze({
  // The usual tree.
  classic: node("dinosaurs", node("saurischia", node("herrerasaurs"), node("theropods", ...THEROPODS), node("sauropodomorphs", ...SAUROPODS)), ORNITHISCHIA),
  // The proposal of 2017: Theropoda beside Ornithischia, and Herrerasaurus beside the long-necked ones.
  proposal: node("dinosaurs", node("ornithoscelida", node("theropods", ...THEROPODS), ORNITHISCHIA), node("saurischia2", node("herrerasaurs"), node("sauropodomorphs", ...SAUROPODS))),
});
export const TREE_IDS = Object.freeze(Object.keys(TREES));
export const flatten = (root) => [root, ...root.children.flatMap(flatten)];
export const animalsOn = (branch) => ANIMALS.filter((a) => a.dinosaur && a.branch === branch);
/** How many of our animals are on a branch and everything above it. */
export const countOn = (root) => flatten(root).reduce((sum, n) => sum + animalsOn(n.id).length, 0);
/** The chain of branches from the root to an animal's branch. */
export function pathTo(branch, root = TREES.classic) {
  if (root.id === branch) return [root.id];
  for (const child of root.children) {
    const found = pathTo(branch, child);
    if (found) return [root.id, ...found];
  }
  return null;
}
