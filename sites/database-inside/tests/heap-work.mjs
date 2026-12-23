// Random inserts, deletes and vacuums for the page model, from a seed. Used for the recording and
// for the comparison in pages.spec.mjs.
import { below, makeRandom } from "../prng.js";
import { createHeap, deleteRow, insertRow, vacuumHeap } from "../pages.js";

/** { fillFactor, ops } */
export function heapWork(seed) {
  const random = makeRandom(seed);
  const fillFactor = [100, 100, 90, 70, 50][below(random, 5)];
  const heap = createHeap({ fillFactor });
  const ops = [];
  for (let i = 0; i < 90; i += 1) {
    const live = heap.pages.flatMap((page, p) => page.items.flatMap((item, slot) => (item && !item.dead ? [[p, slot]] : [])));
    const dice = random();
    if (dice < 0.62 || !live.length) ops.push(["i", random() < 0.6 ? below(random, 300) : random() < 0.8 ? 300 + below(random, 1700) : 2000 + below(random, 9000)]);
    else if (dice < 0.93) ops.push(["d", ...live[below(random, live.length)]]);
    else ops.push(["v"]);
    apply(heap, ops.at(-1));
  }
  return { fillFactor, ops };
}
export function apply(heap, [kind, ...args]) {
  if (kind === "i") insertRow(heap, args[0]);
  else if (kind === "d") deleteRow(heap, args[0], args[1]);
  else vacuumHeap(heap);
}
/** The pages as text: "lower-upper slot:offset/length …" per page, "-" for a free line pointer. */
export const heapText = (heap) => heap.pages.map((page) => [`${page.lower}-${page.upper}`, ...page.items.map((item) => (item ? `${item.offset}/${item.length}${item.dead ? "x" : ""}` : "-"))].join(" ")).join("|");
