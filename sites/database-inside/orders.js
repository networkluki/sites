// The table of the index lab: 10 000 made-up orders from a fixed seed, the indexes one can put on
// it and the queries one can ask. Pure; the same rows were loaded into the real databases.
import { below, makeRandom } from "./prng.js?v=f84f24b8a6";

export const ROWS = 10_000;
export const CUSTOMERS = 500;
const DAYS = 730; // two years
const FIRST_DAY = Date.UTC(2025, 0, 1) / 86_400_000;
const NAMES = Object.freeze(["anna", "bo", "clara", "david", "ebba", "filip", "greta", "hugo", "ida", "jonas", "karin", "leo", "maja", "nils", "olga", "petra", "rune", "sara", "tove", "ulf", "vera", "wille", "ylva", "zack", "asta"]);
const WORDS = Object.freeze(["leave", "at", "the", "door", "gift", "wrap", "please", "call", "first", "fragile", "blue", "large", "small", "express", "return", "label", "green", "box"]);

/** Day number → "2026-07-01". */
export const dayText = (day) => new Date((FIRST_DAY + day) * 86_400_000).toISOString().slice(0, 10);
export const dayOf = (text) => Date.parse(`${text}T00:00:00Z`) / 86_400_000 - FIRST_DAY;
export const emailOf = (customer) => `${NAMES[customer % NAMES.length]}.${String(customer).padStart(4, "0")}@example.com`;

/** The rows, in the order they were inserted: { id, customer_id, status, created, amount, email, note }. */
export function makeOrders(seed = 2026) {
  const random = makeRandom(seed);
  return Array.from({ length: ROWS }, (_, i) => {
    const customer = 1 + below(random, CUSTOMERS);
    const luck = random();
    const email = emailOf(customer);
    return {
      id: i + 1,
      customer_id: customer,
      status: luck < 0.03 ? "open" : luck < 0.04 ? "failed" : "paid",
      created: Math.floor((i * DAYS) / ROWS), // orders arrive in order of time
      amount: 10 + below(random, 4990),
      email: random() < 0.1 ? email[0].toUpperCase() + email.slice(1) : email, // people type as they like
      note: Array.from({ length: 6 + below(random, 14) }, () => WORDS[below(random, WORDS.length)]).join(" "),
    };
  });
}

/** Each index: its columns (or expression), and what makes it special. */
export const INDEXES = Object.freeze([
  { id: "i_cust", columns: ["customer_id"] },
  { id: "i_created", columns: ["created"] },
  { id: "i_status", columns: ["status"] },
  { id: "i_cust_created", columns: ["customer_id", "created"] },
  { id: "i_cust_amount", columns: ["customer_id", "amount"] },
  { id: "i_email", columns: ["email"] },
  { id: "i_lower", columns: ["lower(email)"] },
  { id: "i_open", columns: ["created"], where: { col: "status", op: "=", value: "open" } },
]);
export const INDEX_IDS = Object.freeze(INDEXES.map((x) => x.id));
export const PRIMARY = Object.freeze({ id: "orders_pkey", columns: ["id"], unique: true });
/**
 * CREATE INDEX in the words of each database ("pg", "my", "lite"), or null where there is no such
 * index. For LIKE 'x%' to use an index, PostgreSQL needs text_pattern_ops (or the C collation) and
 * SQLite an index that ignores case, like its LIKE.
 */
export function indexSql(x, db = "pg") {
  if (x.where && db === "my") return null; // MySQL has no partial indexes
  const special = { pg: " text_pattern_ops", my: "", lite: " COLLATE NOCASE" }[db];
  const columns = x.columns.map((c) => (c === "email" ? `email${special}` : c.includes("(") && db !== "lite" ? `(${c})` : c));
  return `CREATE INDEX ${x.id} ON orders (${columns.join(", ")})${x.where ? ` WHERE ${x.where.col} = '${x.where.value}'` : ""};`;
}

/** The queries. `where` is a list of conditions that must all hold; `select` lists the columns needed. */
export const QUERIES = Object.freeze([
  { id: "key", select: "*", where: [{ col: "id", op: "=", value: 4711 }] },
  { id: "customer", select: "*", where: [{ col: "customer_id", op: "=", value: 42 }] },
  { id: "both", select: "*", where: [{ col: "customer_id", op: "=", value: 42 }, { col: "created", op: ">=", value: dayOf("2026-07-01") }] },
  { id: "covered", select: ["customer_id", "amount"], where: [{ col: "customer_id", op: "=", value: 42 }] },
  { id: "recent", select: "*", where: [{ col: "created", op: ">=", value: dayOf("2026-12-20") }] },
  { id: "half", select: "*", where: [{ col: "created", op: ">=", value: dayOf("2026-01-01") }] },
  { id: "customers", select: "*", where: [{ col: "customer_id", op: ">=", value: 251 }] },
  { id: "paid", select: "*", where: [{ col: "status", op: "=", value: "paid" }] },
  { id: "open", select: "*", where: [{ col: "status", op: "=", value: "open" }] },
  { id: "openRecent", select: "*", where: [{ col: "status", op: "=", value: "open" }, { col: "created", op: ">=", value: dayOf("2026-10-01") }] },
  { id: "lower", select: "*", where: [{ col: "lower(email)", op: "=", value: "vera.0045@example.com" }] },
  { id: "prefix", select: "*", where: [{ col: "email", op: "prefix", value: "vera.00" }] },
  { id: "suffix", select: "*", where: [{ col: "email", op: "suffix", value: "0045@example.com" }] },
  { id: "newest", select: "*", where: [], order: { col: "created", desc: true }, limit: 10 },
]);
export const QUERY_IDS = Object.freeze(QUERIES.map((q) => q.id));

const literal = (c) => (c.col === "created" ? `'${dayText(c.value)}'` : typeof c.value === "number" ? String(c.value) : `'${c.value}'`);
const conditionSql = (c) => (c.op === "prefix" ? `${c.col} LIKE '${c.value}%'` : c.op === "suffix" ? `${c.col} LIKE '%${c.value}'` : `${c.col} ${c.op} ${literal(c)}`);
export const querySql = (q) => `SELECT ${q.select === "*" ? "*" : q.select.join(", ")} FROM orders${q.where.length ? ` WHERE ${q.where.map(conditionSql).join(" AND ")}` : ""}${q.order ? ` ORDER BY ${q.order.col}${q.order.desc ? " DESC" : ""} LIMIT ${q.limit}` : ""};`;

/** The value of a column or of lower(email). */
export const valueOf = (row, col) => (col === "lower(email)" ? row.email.toLowerCase() : row[col]);
export function holds(row, c) {
  const v = valueOf(row, c.col);
  if (c.op === "=") return v === c.value;
  if (c.op === ">=") return v >= c.value;
  return c.op === "prefix" ? v.startsWith(c.value) : v.endsWith(c.value);
}
