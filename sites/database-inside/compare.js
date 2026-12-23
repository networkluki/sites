// The same work on a B+tree, a hash index and an LSM tree, counted in pages. Pure.
import { createTree, insert, lookup, range, stats, touched } from "./btree.js?v=f84f24b8a6";
import * as hash from "./hashindex.js?v=f84f24b8a6";
import * as lsm from "./lsm.js?v=f84f24b8a6";
import { below, makeRandom, shuffled } from "./prng.js?v=f84f24b8a6";

export const SIZES = Object.freeze([1000, 5000, 20000]);
const PER_PAGE = 16; // keys in a page, the same for all three; the LSM tree reads blocks of 16
const LOOKUPS = 400;
const SPAN = 200; // keys in the range asked for

/** Average pages per operation: { tree, hash, lsm }, each { point, missing, range, write, pages }. */
export function measure(n, seed = 11) {
  const random = makeRandom(seed);
  const keys = shuffled(n, random).map((k) => k * 2); // even numbers, so that odd ones are missing
  const tree = createTree(PER_PAGE + 1);
  const index = hash.createHash();
  const log = lsm.createLsm({ memory: 256, fan: 4 });
  let treeWrites = 0;
  let hashWrites = 0;
  for (const key of keys) {
    const events = [];
    insert(tree, key, (e) => events.push(e));
    treeWrites += touched(events).written.length;
    const before = index.splits;
    hash.insert(index, key);
    hashWrites += index.splits > before ? 3 : 1; // a split writes the old and the new bucket
    lsm.put(log, key, key);
  }
  const ask = (offset) => Array.from({ length: LOOKUPS }, () => 2 * (1 + below(random, n)) + offset);
  const average = (list, reads) => list.reduce((sum, key) => sum + reads(key), 0) / list.length;
  const count = (action) => {
    const events = [];
    action((e) => events.push(e));
    return touched(events).read.length;
  };
  const there = ask(0);
  const missing = ask(1);
  const from = 2 * Math.floor(n / 3);
  const to = from + 2 * SPAN - 1;
  const found = [range(tree, from, to), hash.range(index, from, to).keys, lsm.scan(log, from, to).keys];
  return {
    n, span: SPAN, same: found.every((keysOf) => keysOf.join() === found[0].join()),
    tree: { point: average(there, (key) => count((emit) => lookup(tree, key, emit))), missing: average(missing, (key) => count((emit) => lookup(tree, key, emit))), range: count((emit) => range(tree, from, to, emit)), write: treeWrites / n, pages: stats(tree).pages },
    hash: { point: average(there, (key) => hash.lookup(index, key).reads), missing: average(missing, (key) => hash.lookup(index, key).reads), range: hash.range(index, from, to).reads, write: hashWrites / n, pages: hash.pages(index) },
    lsm: { point: average(there, (key) => lsm.get(log, key).reads), missing: average(missing, (key) => lsm.get(log, key).reads), range: lsm.scan(log, from, to).reads, write: log.written / PER_PAGE / n, pages: lsm.tablesOf(log).reduce((sum, { table }) => sum + Math.ceil(table.entries.length / PER_PAGE), 0) },
  };
}
