// How many levels does a B-tree index need? Computed from the page layout of PostgreSQL's nbtree
// (checked against real indexes in tests/btree.spec.mjs). Pure.
//
// A page of 8192 bytes has a header of 24 bytes and, in this index type, 16 bytes at the end for
// the links to the neighbours. Each entry is a 4-byte line pointer plus a tuple: 8 bytes of header
// and the key, rounded up to a multiple of 8. Every page but the last of its level also holds one
// extra entry, the upper limit of the page (the "high key").
export const PAGE_SIZE = 8192;
const PAGE_HEADER = 24;
const SPECIAL = 16;
const LINE_POINTER = 4;
const TUPLE_HEADER = 8;
export const LEAF_FILL = 90; // per cent; the default fillfactor of a B-tree index
export const INNER_FILL = 70; // fixed in PostgreSQL for the pages above the leaves
const align = (n) => Math.ceil(n / 8) * 8;

/** The key types to choose from, with the bytes one key takes in the index. */
export const KEY_TYPES = Object.freeze({ bigint: 8, uuid: 16, text36: 37 }); // a short text has one byte for its length
export const MAX_ROWS = 1e13;

/** Rows that fit in one page when an index is built and pages are filled to `fill` per cent. */
export function entriesPerPage(keyBytes, fill, inner = false) {
  const entry = align(TUPLE_HEADER + keyBytes) + LINE_POINTER;
  const reserve = Math.floor((PAGE_SIZE * (100 - fill)) / 100);
  // The builder goes on while that much is left before the next entry (and its line pointer). The
  // high key takes the last place. The first entry of an inner page needs no key at all.
  const room = PAGE_SIZE - PAGE_HEADER - SPECIAL - LINE_POINTER - reserve;
  return inner ? Math.floor((room - TUPLE_HEADER - LINE_POINTER) / entry) + 1 : Math.floor(room / entry);
}

/** { perLeaf, perInner, pages: [leaves, …, 1], levels, total, bytes } for an index of `rows` rows. */
export function shape(rows, keyBytes) {
  if (!(rows >= 1) || rows > MAX_ROWS) throw new RangeError("rows");
  const perLeaf = entriesPerPage(keyBytes, LEAF_FILL);
  const perInner = entriesPerPage(keyBytes, INNER_FILL, true);
  const pagesFor = (n, per) => Math.max(1, Math.ceil((n - 1) / per)); // the last page has no high key: room for one more
  const pages = [pagesFor(rows, perLeaf)];
  while (pages.at(-1) > 1) pages.push(pagesFor(pages.at(-1), perInner));
  const total = pages.reduce((sum, n) => sum + n, 0);
  return { perLeaf, perInner, pages, levels: pages.length, total, bytes: total * PAGE_SIZE };
}
