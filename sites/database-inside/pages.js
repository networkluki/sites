// Pages of a PostgreSQL table: how rows of different lengths share 8192 bytes. Pure.
//
// The model is the table  CREATE TABLE t (id int, note text)  with STORAGE EXTERNAL, that is,
// without compression. tests/pages.spec.mjs compares every line pointer with the pageinspect
// extension of a real PostgreSQL after hundreds of random inserts, deletes and vacuums.
export const PAGE_SIZE = 8192;
export const HEADER = 24;
export const POINTER = 4;
export const ROW_HEADER = 24; // 23 bytes, rounded up
export const TOAST_LIMIT = 2032; // a longer row moves its big values out
export const CHUNK = 1996; // bytes per piece in the TOAST table
export const MAX_NOTE = 100_000;
const align = (n, to = 8) => Math.ceil(n / to) * to;

/** { length, chunks } of a row with a note of n bytes; chunks > 0: the note is stored elsewhere. */
export function rowSize(n) {
  // A length of one byte up to 126 bytes of text, else four.
  const length = ROW_HEADER + 4 + (n <= 126 ? 1 : 4) + n;
  if (align(length) <= TOAST_LIMIT) return { length, chunks: 0 };
  return { length: ROW_HEADER + 4 + 18, chunks: Math.ceil(n / CHUNK) }; // an 18-byte reference is left
}

export const createHeap = ({ fillFactor = 100 } = {}) => ({ fillFactor, pages: [emptyPage()], target: 0, map: createMap(), nextId: 1, known: "" });
const emptyPage = () => ({ lower: HEADER, upper: PAGE_SIZE, items: [], pruned: false });
/** Free bytes between the line pointers and the rows. */
export const freeBytes = (page) => page.upper - page.lower;
const isFree = (item) => item === null;

// The free space map: a small tree in which every node holds the larger value of its two children,
// in steps of 32 bytes. Searches start after the page given out last, so that several sessions
// spread over the pages (src/backend/storage/freespace/fsmpage.c).
const LEAVES = 4096;
const createMap = () => ({ nodes: new Uint8Array(2 * LEAVES), next: 0 });
function setFree(map, p, bytes) {
  let node = LEAVES + p;
  map.nodes[node] = Math.min(254, Math.floor(bytes / 32));
  while (node > 1) {
    node >>= 1;
    map.nodes[node] = Math.max(map.nodes[2 * node], map.nodes[2 * node + 1]);
  }
}
function findFree(map, bytes) {
  const steps = Math.ceil(bytes / 32);
  if (map.nodes[1] < steps) return null;
  let node = LEAVES + map.next;
  while (node > 1 && map.nodes[node] < steps) {
    // One to the right (the last of a level goes round to the first), then up.
    node = (node & (node + 1)) === 0 ? (node + 1) >> 1 : node + 1;
    node >>= 1;
  }
  while (node < LEAVES) node = map.nodes[2 * node] >= steps ? 2 * node : 2 * node + 1;
  map.next = (node - LEAVES + 1) % LEAVES;
  return node - LEAVES;
}

/** Room for one more row, with a line pointer if no old one can be used again. */
const roomIn = (page) => Math.max(0, freeBytes(page) - POINTER);

/** Adds a row with a note of `n` bytes. Returns { page, slot, chunks } or null when the table may not grow. */
export function insertRow(heap, n, maxPages = Infinity) {
  const { length, chunks } = rowSize(n);
  const size = align(length);
  const spare = Math.floor((PAGE_SIZE * (100 - heap.fillFactor)) / 100);
  const wanted = size + spare;
  const empty = PAGE_SIZE - HEADER - POINTER;
  const fits = (p) => roomIn(heap.pages[p]) >= (heap.pages[p].items.length ? wanted : Math.min(wanted, empty));
  // First the page used last; then what the map knows; then the last page; then a new one.
  let at = heap.target ?? findFree(heap.map, Math.min(wanted, empty)) ?? heap.pages.length - 1;
  while (!fits(at)) {
    setFree(heap.map, at, roomIn(heap.pages[at]));
    const older = findFree(heap.map, Math.min(wanted, empty));
    if (older !== null) at = older;
    else {
      if (heap.pages.length >= maxPages) return null;
      at = heap.pages.push(emptyPage()) - 1;
    }
  }
  heap.target = at;
  const page = heap.pages[at];
  let slot = page.items.findIndex(isFree);
  if (slot < 0) {
    slot = page.items.push(null) - 1;
    page.lower += POINTER;
  }
  page.upper -= size;
  page.items[slot] = { id: heap.nextId, offset: page.upper, length, dead: false, chunks, note: n };
  heap.nextId += 1;
  return { page: at, slot, chunks };
}

/** Marks a row as deleted. It keeps its place: older snapshots may still need it. */
export function deleteRow(heap, p, slot) {
  const item = heap.pages[p]?.items[slot];
  if (!item || item.dead) return false;
  item.dead = true;
  return true;
}

/** VACUUM: frees the deleted rows, moves the others together and tells the free space map. */
export function vacuumHeap(heap) {
  let removed = 0;
  const pages = heap.pages.length;
  heap.pages.forEach((page, p) => {
    const dead = page.items.filter((item) => item?.dead).length;
    if (dead) {
      removed += dead;
      page.items = page.items.map((item) => (item?.dead ? null : item));
      // The rest is laid out again from the end of the page; the numbers of the rows stay the same.
      let upper = PAGE_SIZE;
      for (const item of page.items.filter(Boolean)) {
        upper -= align(item.length);
        item.offset = upper;
      }
      page.upper = upper;
      while (page.items.length > 1 && isFree(page.items.at(-1))) page.items.pop();
      page.lower = HEADER + POINTER * page.items.length;
    }
    setFree(heap.map, p, roomIn(page));
  });
  // Quite empty pages at the end go back to the operating system.
  while (heap.pages.length && heap.pages.at(-1).items.every(isFree)) {
    heap.pages.pop();
    setFree(heap.map, heap.pages.length, 0);
  }
  if (!heap.pages.length) heap.pages.push(emptyPage());
  // The page used last is forgotten when the file became shorter, or when the numbers about the table
  // changed: pages, rows, and the oldest transaction that has left a row.
  const rows = heap.pages.flatMap((page) => page.items.filter(Boolean));
  const known = `${heap.pages.length} ${rows.length} ${Math.min(...rows.map((row) => row.id))}`;
  if (known !== heap.known || heap.pages.length < pages) heap.target = null;
  heap.known = known;
  heap.map.next = 0; // low pages first, so that the end of the file can be given back
  return removed;
}

/** What the bytes of a page are used for: header, pointers, live rows, deleted rows, free. */
export function usage(page) {
  const live = page.items.filter((item) => item && !item.dead);
  const dead = page.items.filter((item) => item?.dead);
  const bytes = (list) => list.reduce((sum, item) => sum + align(item.length), 0);
  const rows = bytes(live);
  const gone = bytes(dead);
  return { header: HEADER, pointers: page.lower - HEADER, rows, dead: gone, free: PAGE_SIZE - page.lower - rows - gone, live: live.length, gone: dead.length };
}

/** Rows of a given note length per page, for a fill factor. */
export function rowsPerPage(n, fillFactor) {
  const heap = createHeap({ fillFactor });
  while (heap.pages.length === 1) insertRow(heap, n);
  return heap.pages[0].items.length;
}
