// Prints the table, indexes and queries of the index lab as JSON for plans.py.
import { INDEXES, QUERIES, dayText, indexSql, makeOrders, querySql } from "../../orders.js";

const rows = makeOrders().map((r) => [r.id, r.customer_id, r.status, dayText(r.created), r.amount, r.email, r.note]);
const indexes = INDEXES.map((x) => ({ id: x.id, sql: Object.fromEntries(["pg", "my", "lite"].map((db) => [db, indexSql(x, db)])) }));
process.stdout.write(JSON.stringify({ rows, indexes, queries: QUERIES.map((q) => ({ id: q.id, sql: querySql(q) })) }));
