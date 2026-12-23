// A log-structured merge tree: new entries wait in memory (memtable), go to the disk as sorted
// tables that are never changed (SSTables), and are merged in the background (compaction). Each
// table has a Bloom filter that says "certainly not here" or "perhaps". Pure and deterministic.
//
// Compaction here is "tiered": when a level holds `fan` tables, they become one table on the next
// level. Real systems (RocksDB, Cassandra, LevelDB) have more elaborate plans.
export const BITS_PER_KEY = 10;
export const HASHES = 7; // about 0.7 · bits per key is best
export const BLOCK = 16; // entries that are read at once
const GONE = null; // a deleted key leaves a tombstone

/** Two independent 32-bit hashes of a whole number; the others follow from them (h1 + i · h2). */
function hashes(key) {
  let a = Math.imul(key ^ 0x9e3779b9, 0x85ebca6b);
  a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35);
  a ^= a >>> 16;
  let b = Math.imul(key + 0x7f4a7c15, 0xcc9e2d51);
  b = Math.imul(b ^ (b >>> 15), 0x1b873593);
  b ^= b >>> 14;
  return [a >>> 0, (b | 1) >>> 0];
}
export function createBloom(keys, bitsPerKey = BITS_PER_KEY) {
  const size = Math.max(8, Math.ceil(keys.length * bitsPerKey));
  const bits = new Uint8Array(size);
  for (const key of keys) for (const at of places(key, size)) bits[at] = 1;
  return bits;
}
const places = (key, size) => {
  const [a, b] = hashes(key);
  return Array.from({ length: HASHES }, (_, i) => (a + i * b) % size);
};
/** False: certainly not in the table. True: perhaps. */
export const mayContain = (bits, key) => places(key, bits.length).every((at) => bits[at] === 1);
/** The share of wrong "perhaps" to expect: (1 − e^(−kn/m))^k. */
export const falseRate = (bitsPerKey = BITS_PER_KEY, k = HASHES) => (1 - Math.exp(-k / bitsPerKey)) ** k;

export function createLsm({ memory = 8, fan = 4 } = {}) {
  if (!(memory >= 2) || !(fan >= 2)) throw new RangeError("lsm");
  return { memory, fan, mem: new Map(), levels: [], nextId: 1, puts: 0, written: 0, flushes: 0, merges: 0 };
}
function makeTable(lsm, entries) {
  const table = { id: lsm.nextId, entries, bloom: createBloom(entries.map(([key]) => key)) };
  lsm.nextId += 1;
  lsm.written += entries.length;
  return table;
}
const byKey = (a, b) => a[0] - b[0];

/** Writes a key. Returns the events: put, flush, merge. */
export function put(lsm, key, value) {
  const events = [{ type: "put", key, gone: value === GONE }];
  lsm.mem.set(key, value);
  lsm.puts += 1;
  if (lsm.mem.size >= lsm.memory) {
    const table = makeTable(lsm, [...lsm.mem].sort(byKey));
    lsm.mem = new Map();
    lsm.flushes += 1;
    (lsm.levels[0] ??= []).unshift(table); // the newest first
    events.push({ type: "flush", table: table.id, n: table.entries.length });
    for (let level = 0; lsm.levels[level]?.length >= lsm.fan; level += 1) events.push(merge(lsm, level));
  }
  return events;
}
export const remove = (lsm, key) => put(lsm, key, GONE);

function merge(lsm, level) {
  const tables = lsm.levels[level];
  const merged = new Map();
  for (const table of [...tables].reverse()) for (const [key, value] of table.entries) merged.set(key, value); // newer over older
  // A tombstone may go only when nothing older can lie below.
  const last = lsm.levels.slice(level + 1).every((list) => !list?.length);
  const entries = [...merged].filter(([, value]) => !last || value !== GONE).sort(byKey);
  lsm.levels[level] = [];
  lsm.merges += 1;
  const table = makeTable(lsm, entries);
  const next = (lsm.levels[level + 1] ??= []);
  if (entries.length) next.unshift(table);
  return { type: "merge", level, tables: tables.map((x) => x.id), table: table.id, n: entries.length };
}

export const tablesOf = (lsm) => lsm.levels.flatMap((tables, level) => (tables ?? []).map((table) => ({ level, table })));

/** Looks a key up, newest first: { value, found, steps, reads }. A step: { table, level, bloom, hit }. */
export function get(lsm, key) {
  if (lsm.mem.has(key)) return { value: lsm.mem.get(key), found: lsm.mem.get(key) !== GONE, steps: [{ table: null, hit: true }], reads: 0 };
  const steps = [{ table: null, hit: false }];
  let reads = 0;
  for (const { level, table } of tablesOf(lsm)) {
    if (!mayContain(table.bloom, key)) {
      steps.push({ table: table.id, level, bloom: false, hit: false });
      continue;
    }
    reads += 1; // the list of blocks is in memory: one block is enough
    const entry = table.entries.find(([k]) => k === key);
    steps.push({ table: table.id, level, bloom: true, hit: Boolean(entry) });
    if (entry) return { value: entry[1], found: entry[1] !== GONE, steps, reads };
  }
  return { value: undefined, found: false, steps, reads };
}

/** All living keys from `from` to `to`: { keys, reads }. Every table has to be looked into. */
export function scan(lsm, from, to) {
  const seen = new Map();
  let reads = 0;
  for (const { table } of tablesOf(lsm).reverse()) {
    const part = table.entries.filter(([key]) => key >= from && key <= to);
    reads += Math.max(1, Math.ceil(part.length / BLOCK));
    for (const [key, value] of part) seen.set(key, value);
  }
  for (const [key, value] of lsm.mem) if (key >= from && key <= to) seen.set(key, value);
  return { keys: [...seen].filter(([, value]) => value !== GONE).map(([key]) => key).sort((a, b) => a - b), reads };
}
/** Entries written to the disk per entry put in (the log is not counted). */
export const writeAmplification = (lsm) => (lsm.puts ? lsm.written / lsm.puts : 0);
