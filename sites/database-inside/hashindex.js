// A hash index that grows one bucket at a time (linear hashing, Litwin 1980, which PostgreSQL's
// hash index follows too). Pure and deterministic.
export const BUCKET = 16; // keys in one page
const FULL = 0.75; // a bucket is split when the index is fuller than this

const hash = (key) => {
  let x = Math.imul(key ^ (key >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
};
export const createHash = () => ({ buckets: [[]], size: 0, splits: 0 });

/** The bucket of a key: the lowest bits of its hash, one bit fewer where a bucket does not exist yet. */
export function bucketOf(index, key) {
  const n = index.buckets.length;
  const bits = Math.ceil(Math.log2(n));
  const at = hash(key) % 2 ** bits;
  return at < n ? at : at - 2 ** (bits - 1);
}
/** A bucket with too many keys goes on in overflow pages. */
const pagesIn = (bucket) => Math.max(1, Math.ceil(bucket.length / BUCKET));

export function insert(index, key) {
  const bucket = index.buckets[bucketOf(index, key)];
  if (bucket.includes(key)) return false;
  bucket.push(key);
  index.size += 1;
  if (index.size > FULL * BUCKET * index.buckets.length) split(index);
  return true;
}
/** One new bucket takes about half the keys of the one it belongs to. */
function split(index) {
  const n = index.buckets.length;
  const old = n - 2 ** Math.floor(Math.log2(n));
  index.buckets.push([]);
  index.splits += 1;
  const keys = index.buckets[old];
  index.buckets[old] = [];
  for (const key of keys) index.buckets[bucketOf(index, key)].push(key);
}
/** { found, reads }: one bucket, and its overflow pages. */
export function lookup(index, key) {
  const bucket = index.buckets[bucketOf(index, key)];
  const at = bucket.indexOf(key);
  return { found: at >= 0, reads: at >= 0 ? Math.floor(at / BUCKET) + 1 : pagesIn(bucket) };
}
export const pages = (index) => index.buckets.reduce((sum, bucket) => sum + pagesIn(bucket), 0);
/** The keys of a range are spread over all buckets: every page has to be read. */
export const range = (index, from, to) => ({ keys: index.buckets.flat().filter((key) => key >= from && key <= to).sort((a, b) => a - b), reads: pages(index) });
