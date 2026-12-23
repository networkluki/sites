// A teaching planner for the index lab: it lists the ways to run a query, gives each a cost and
// takes the cheapest. Pure.
//
// The arithmetic is that of PostgreSQL 16 (costsize.c, selfuncs.c) with its default settings, cut
// down to one table, a warm start and the plans below. Statistics are exact where PostgreSQL works
// from a sample. tests/planner.spec.mjs compares the choice with recorded plans of a real
// PostgreSQL for every query and all 256 sets of indexes.
import { INDEXES, PRIMARY, QUERIES, holds, makeOrders, valueOf } from "./orders.js?v=f84f24b8a6";

/** PostgreSQL's default cost settings, in units of "one page read in order". */
export const COST = Object.freeze({ seqPage: 1, randomPage: 4, tuple: 0.01, indexTuple: 0.005, operator: 0.0025, cachePages: 524_288 });

const align = (n, to = 8) => Math.ceil(n / to) * to;
const PAGE = 8192;
const shortText = (text) => 1 + text.length; // one byte for the length, up to 126 characters
/** Where a text ends that starts at `at`: a longer one has four bytes for the length, on a multiple of four. */
const afterText = (at, text) => (text.length <= 126 ? at + shortText(text) : align(at, 4) + 4 + text.length);

/** Bytes of one row in the table, with its line pointer (columns in the order of CREATE TABLE). */
export function rowBytes(row) {
  let at = afterText(8, row.status);
  at = align(at, 4) + 8; // created (date) and amount
  at = afterText(afterText(at, row.email), row.note);
  return align(24 + at) + 4;
}
/**
 * Pages the table needs when rows are added one after the other. A row that does not fit goes to an
 * older page if the free space map knows one with room (it counts in steps of 32 bytes), else to a
 * new page.
 */
export function tablePages(rows) {
  const free = [PAGE - 24];
  const map = new Map();
  let at = 0;
  for (const row of rows) {
    const size = rowBytes(row);
    while (size > free[at]) {
      map.set(at, Math.floor((free[at] - 4) / 32));
      const older = [...map].find(([, steps]) => steps >= Math.ceil((size - 4) / 32));
      if (older) [at] = older;
      else at = free.push(PAGE - 24) - 1;
    }
    free[at] -= size;
  }
  return free.length;
}

const keyBytes = (index, row) => align(8 + index.columns.reduce((sum, col) => sum + (typeof valueOf(row, col) === "number" ? 4 : shortText(valueOf(row, col))), 0));
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The rows an index holds, in its order. */
function sorted(index, rows) {
  const keyed = rows.filter((row) => !index.where || holds(row, index.where)).map((row, i) => ({ key: index.columns.map((col) => valueOf(row, col)), row, i }));
  return keyed.sort((a, b) => index.columns.reduce((order, _, k) => order || compare(a.key[k], b.key[k]), 0) || a.i - b.i);
}
/**
 * Pages of a freshly built B-tree index. Equal keys share one entry with a list of row addresses
 * of 6 bytes each (PostgreSQL's deduplication); leaves are filled to 90 %. One more page holds
 * facts about the index itself.
 */
export function indexPages(index, entries) {
  const sizes = [];
  for (let i = 0; i < entries.length; ) {
    const base = keyBytes(index, entries[i].row);
    let n = 1;
    if (!index.unique) while (i + n < entries.length && entries[i + n].key.every((v, k) => v === entries[i].key[k]) && align(base + 6 * (n + 1)) <= 812) n += 1;
    sizes.push([n > 1 ? align(base + 6 * n) : base, base]);
    i += n;
  }
  let leaves = 1;
  let free = PAGE - 40;
  let extra = 0; // the upper limit of a full page is kept without its list of addresses
  let onPage = 0;
  let last = 0;
  for (const [size, base] of sizes) {
    if (onPage > 1 && (free - 4 < size || free - 4 + extra < Math.floor(PAGE / 10))) {
      leaves += 1;
      free = PAGE - 40 - last - 4;
      onPage = 1;
    }
    free -= size + 4;
    extra = size - base;
    last = size;
    onPage += 1;
  }
  return leaves + (leaves > 1 ? 1 : 0) + 1;
}

/** Statistical correlation between the order of the rows in the table and the order of a column (−1…1). */
export function correlation(values) {
  const n = values.length;
  const order = values.map((v, i) => [v, i]).sort((a, b) => compare(a[0], b[0]) || a[1] - b[1]);
  let sum = 0;
  order.forEach(([, place], rank) => (sum += place * rank));
  const mean = (n - 1) / 2;
  const spread = (n * (n * n - 1)) / 12;
  return (sum - n * mean * mean) / spread;
}

let known = null;
/** The table with everything the planner knows about it; built once. */
export function facts() {
  if (known) return known;
  const rows = makeOrders();
  const columns = {};
  for (const col of ["id", "customer_id", "status", "created", "amount", "email", "lower(email)"]) {
    const values = rows.map((row) => valueOf(row, col));
    columns[col] = { distinct: new Set(values).size, correlation: correlation(values) };
  }
  const indexes = {};
  for (const index of [PRIMARY, ...INDEXES]) {
    const entries = sorted(index, rows);
    const pages = indexPages(index, entries);
    indexes[index.id] = { ...index, rows: entries.length, pages, levels: pages > 2 ? 2 : 1 };
  }
  known = { rows, pages: tablePages(rows), columns, indexes };
  return known;
}

/** The share of rows a condition is expected to keep. */
export function share(c, { rows, columns }) {
  // Few different values: the real share of each is known. Many: every value counts as average.
  if (c.op === "=" && columns[c.col].distinct > 100) return 1 / columns[c.col].distinct;
  return Math.max(rows.filter((row) => holds(row, c)).length, 1) / rows.length;
}
/** Without an index on the expression nothing is known about lower(email): then half a per cent is assumed. */
const UNKNOWN = 0.005;
const rowsOf = (part, total) => Math.max(1, Math.round(part * total));

/** Different pages touched by `n` rows spread at random over `pages` pages (Mackert and Lohman). */
export const pagesTouched = (n, pages) => (pages <= 1 ? 1 : Math.min(pages, Math.ceil((2 * pages * n) / (2 * pages + n))));

/**
 * How an index can serve a query: { search, check, covers, sorts } or { no: reason }.
 * search: conditions that limit which part of the index is read (the leading columns: any number
 * of "=", then one range). check: further conditions on columns of the index, tested on the way.
 */
export function fit(index, query) {
  if (index.where && !query.where.some((c) => c.col === index.where.col && c.op === index.where.op && c.value === index.where.value)) return { no: "partial" };
  const usable = query.where.filter((c) => c.op !== "suffix" && index.columns.includes(c.col));
  const search = [];
  for (const col of index.columns) {
    const equal = usable.find((c) => c.col === col && c.op === "=");
    if (equal) {
      search.push(equal);
      continue;
    }
    search.push(...usable.filter((c) => c.col === col));
    break;
  }
  const check = usable.filter((c) => !search.includes(c));
  const covers = query.select !== "*" && [...query.select, ...query.where.map((c) => c.col)].every((col) => index.columns.includes(col));
  const sorts = Boolean(query.order) && index.columns[0] === query.order.col;
  if (!search.length && !check.length && !index.where && !covers && !sorts) {
    if (query.where.some((c) => c.op === "suffix" && index.columns.includes(c.col))) return { no: "suffix" };
    if (query.where.some((c) => c.col === "lower(email)") && index.columns[0] === "email") return { no: "function" };
    return { no: "column" };
  }
  return { search, check, covers, sorts };
}

function scanIndex(index, how, f) {
  const total = f.rows.length;
  const part = (list) => list.reduce((p, c) => p * share(c, f), 1);
  // Rows of a partial index have passed its condition already.
  const base = index.where ? index.rows / total : 1;
  const conditions = [...how.search, ...how.check];
  const inIndex = index.unique && how.search[0]?.op === "=" ? 1 : Math.max(1, Math.round(part(how.search) * base * total));
  const pages = Math.ceil((inIndex * index.pages) / index.rows);
  const startup = Math.ceil(Math.log2(index.rows)) * COST.operator + index.levels * 50 * COST.operator;
  const cost = startup + pages * COST.randomPage + inIndex * (COST.indexTuple + conditions.length * COST.operator);
  const first = f.columns[index.columns[0]].correlation;
  return { startup, cost, pages, entries: inIndex, part: part(conditions) * base, correlation: index.columns.length > 1 ? first * 0.75 : first };
}

/** All plans for a query with a set of indexes (ids), cheapest first, and why other indexes are out. */
export function plan(query, have) {
  const f = facts();
  const total = f.rows.length;
  const known = (c) => c.col !== "lower(email)" || have.some((id) => f.indexes[id].columns.includes(c.col));
  const all = query.where.reduce((p, c) => p * (known(c) ? share(c, f) : UNKNOWN), 1);
  const rows = rowsOf(all, total);
  const tests = query.where.length * COST.operator;
  const plans = [];
  const refused = [];

  const seq = { kind: "seq", indexes: [], pages: f.pages, looked: total, rows, startup: 0, cost: f.pages * COST.seqPage + total * (COST.tuple + tests) };
  if (query.order) {
    // Keeps the best `limit` rows while reading: each row is compared about log2(2 · limit) times.
    const sort = seq.cost + total * Math.log2(2 * query.limit) * 2 * COST.operator;
    plans.push({ ...seq, kind: "sort", rows: query.limit, startup: sort, cost: sort + query.limit * COST.operator });
  } else plans.push(seq);

  const bitmaps = [];
  for (const index of [f.indexes[PRIMARY.id], ...INDEXES.filter((x) => have.includes(x.id)).map((x) => f.indexes[x.id])]) {
    const how = fit(index, query);
    if (how.no) {
      if (index.id !== PRIMARY.id) refused.push({ index: index.id, reason: how.no });
      continue;
    }
    const scan = scanIndex(index, how, f);
    const fetched = rowsOf(scan.part, total);
    const rest = query.where.filter((c) => !how.search.includes(c) && !how.check.includes(c) && !(index.where && c.col === index.where.col)).length * COST.operator;
    // Between two extremes: rows scattered at random, or lying in the order of the index.
    const worst = pagesTouched(fetched, f.pages) * COST.randomPage;
    const near = Math.ceil(scan.part * f.pages);
    const best = near > 0 ? COST.randomPage + (near - 1) * COST.seqPage : 0;
    const table = how.covers ? 0 : worst + scan.correlation ** 2 * (best - worst);
    const one = { kind: how.covers ? "only" : "index", indexes: [index.id], how, pages: how.covers ? 0 : Math.round(pagesTouched(fetched, f.pages) + scan.correlation ** 2 * (near - pagesTouched(fetched, f.pages))), indexPages: scan.pages + index.levels - 1, looked: how.covers ? 0 : fetched, entries: scan.entries, rows, startup: scan.startup, cost: scan.cost + table + fetched * (COST.tuple + rest) };
    if (query.order) {
      if (!how.sorts) continue;
      const portion = query.limit / total;
      plans.push({ ...one, rows: query.limit, looked: query.limit, entries: query.limit, pages: Math.max(1, Math.round(one.pages * portion)), indexPages: index.levels, cost: one.startup + (one.cost - one.startup) * portion });
      continue;
    }
    plans.push(one);
    if (how.search.length || how.check.length || index.where) {
      bitmaps.push({ index, how, scan });
      plans.push(bitmap([{ index, how, scan }], query, f, rows, tests));
    }
  }
  // Two indexes together: the row addresses that both agree on.
  for (let i = 0; i < bitmaps.length; i += 1) {
    for (let j = i + 1; j < bitmaps.length; j += 1) {
      const cols = (b) => [...b.how.search, ...b.how.check].map((c) => c.col).concat(b.index.where ? [b.index.where.col] : []);
      if (cols(bitmaps[i]).some((col) => cols(bitmaps[j]).includes(col))) continue;
      plans.push(bitmap([bitmaps[i], bitmaps[j]], query, f, rows, tests));
    }
  }
  plans.sort((a, b) => a.cost - b.cost);
  return { plans, refused };
}

/** Collects row addresses from one or two indexes first, then reads the table page by page. */
function bitmap(parts, query, f, rows, tests) {
  const total = f.rows.length;
  const each = parts.map(({ scan }) => scan.cost + 0.1 * COST.operator * rowsOf(scan.part, total));
  const startup = each.reduce((sum, c) => sum + c, 0) + (parts.length > 1 ? 100 * COST.operator : 0);
  const part = parts.reduce((p, { scan }) => p * scan.part, 1);
  const fetched = rowsOf(part, total);
  const pages = pagesTouched(fetched, f.pages);
  const perPage = pages >= 2 ? COST.randomPage - (COST.randomPage - COST.seqPage) * Math.sqrt(pages / f.pages) : COST.randomPage;
  return { kind: parts.length > 1 ? "and" : "bitmap", indexes: parts.map((p) => p.index.id), how: parts[0].how, pages, indexPages: parts.reduce((sum, p) => sum + p.scan.pages + p.index.levels - 1, 0), looked: fetched, entries: parts.reduce((sum, p) => sum + p.scan.entries, 0), rows, startup, cost: startup + pages * perPage + fetched * (COST.tuple + tests) };
}

export const queryById = (id) => QUERIES.find((q) => q.id === id);
/** The set of indexes for a number: bit i of `mask` = index i. */
export const indexSet = (mask) => INDEXES.filter((_, i) => (mask >> i) & 1).map((x) => x.id);
export const maskOf = (ids) => INDEXES.reduce((mask, x, i) => mask | (ids.includes(x.id) ? 1 << i : 0), 0);
/** Pages an INSERT of one row has to change: one in the table and one leaf in every index it belongs to. */
export const pagesWritten = (ids, row = { status: "paid" }) => 2 + INDEXES.filter((x) => ids.includes(x.id) && (!x.where || row[x.where.col] === x.where.value)).length;
