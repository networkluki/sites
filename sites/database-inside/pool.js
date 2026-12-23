// The buffer pool: a few pages in memory, many on disk, and a rule for which one has to go. Pure.
//
// "lru" throws out the page that has been unused longest. "clock" is the cheaper relative used by
// PostgreSQL: a hand goes round, takes one from each page's counter, and stops at the first page
// whose counter is 0. Every use adds one, up to 5 (BM_MAX_USAGE_COUNT).
export const POLICIES = Object.freeze(["lru", "clock"]);
export const MAX_USE = 5;
export const TABLE_PAGES = 100;

export function createPool(policy, size) {
  if (!POLICIES.includes(policy) || !Number.isInteger(size) || size < 1) throw new RangeError("pool");
  return { policy, frames: Array.from({ length: size }, () => null), where: new Map(), hand: 0, time: 0, hits: 0, reads: 0 };
}

function victim(pool) {
  const empty = pool.frames.indexOf(null);
  if (empty >= 0) return empty;
  if (pool.policy === "lru") return pool.frames.reduce((oldest, frame, i) => (frame.used < pool.frames[oldest].used ? i : oldest), 0);
  for (;;) {
    const at = pool.hand;
    pool.hand = (pool.hand + 1) % pool.frames.length;
    if (pool.frames[at].count === 0) return at;
    pool.frames[at].count -= 1;
  }
}

/** Asks for a page. Returns { hit, frame, out }: `out` is the page that had to leave, or null. */
export function request(pool, page) {
  pool.time += 1;
  const at = pool.where.get(page);
  if (at !== undefined) {
    pool.hits += 1;
    const frame = pool.frames[at];
    frame.used = pool.time;
    frame.count = Math.min(MAX_USE, frame.count + 1);
    return { hit: true, frame: at, out: null };
  }
  pool.reads += 1;
  const frame = victim(pool);
  const out = pool.frames[frame]?.page ?? null;
  if (out !== null) pool.where.delete(out);
  pool.frames[frame] = { page, used: pool.time, count: 1 };
  pool.where.set(page, frame);
  return { hit: false, frame, out };
}
export const hitRate = (pool) => (pool.hits + pool.reads ? pool.hits / (pool.hits + pool.reads) : 0);

export const WORKLOADS = Object.freeze(["hot", "scan", "mixed"]);
/**
 * The page numbers (0…99) that a workload asks for, `count` in all. hot: four of five requests go
 * to a fifth of the pages. scan: the whole table from beginning to end, again and again. mixed:
 * hot, with a full scan every 250 requests.
 */
export function workload(kind, count, random) {
  if (!WORKLOADS.includes(kind)) throw new RangeError("workload");
  const hot = () => (random() < 0.8 ? Math.floor(random() * 20) * 5 : Math.floor(random() * TABLE_PAGES));
  const out = [];
  while (out.length < count) {
    if (kind === "scan") out.push(out.length % TABLE_PAGES);
    else {
      if (kind === "mixed" && out.length % 350 === 250) for (let i = 0; i < TABLE_PAGES; i += 1) out.push(i);
      else out.push(hot());
    }
  }
  return out.slice(0, count);
}
/** The hit rate of a whole workload for a policy and a size. */
export function rate(policy, size, requests) {
  const pool = createPool(policy, size);
  for (const page of requests) request(pool, page);
  return hitRate(pool);
}
