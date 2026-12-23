// What the order of new keys does to a B+tree: keys in order, random keys (like UUID version 4) and
// keys that begin with the time (like UUID version 7). Pure.
import { allKeys, createTree, insert, stats } from "./btree.js?v=f84f24b8a6";
import { createPool, hitRate, request } from "./pool.js?v=f84f24b8a6";
import { makeRandom, shuffled } from "./prng.js?v=f84f24b8a6";

export const KEY_ORDERS = Object.freeze(["sequence", "uuid7", "uuid4"]);
export const KEYS = 5000;
const ORDER = 65; // 64 keys in a leaf: far fewer than in a real page, so that a small run shows it
const GROUP = 8; // keys made in the same millisecond come in random order

/** The keys 1…n in the order in which they arrive. */
export function arrival(kind, n = KEYS, seed = 7) {
  const random = makeRandom(seed);
  if (kind === "uuid4") return shuffled(n, random);
  const keys = Array.from({ length: n }, (_, i) => i + 1);
  if (kind !== "uuid7") return keys;
  return Array.from({ length: Math.ceil(n / GROUP) }, (_, g) => keys.slice(g * GROUP, (g + 1) * GROUP).map((key) => [random(), key]).sort((a, b) => a[0] - b[0]).map(([, key]) => key)).flat();
}

/**
 * Inserts all keys one by one. Returns the pages, how full the leaves are, how often a page was
 * split, and how often the page needed was already in a buffer pool of `frames` pages.
 */
export function growth(kind, { frames = 20, n = KEYS } = {}) {
  const tree = createTree(ORDER, { rightFill: 0.9 });
  const pool = createPool("clock", frames);
  for (const key of arrival(kind, n)) {
    insert(tree, key, (event) => {
      if (event.type === "read") request(pool, event.page);
      else if (event.type === "split") request(pool, event.right);
    });
  }
  const { leaves, levels, fill, pages } = stats(tree);
  return { kind, leaves, levels, fill, pages, splits: tree.splits, hits: hitRate(pool), reads: pool.reads, sorted: allKeys(tree).length === n };
}
