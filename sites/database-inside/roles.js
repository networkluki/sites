// Least privilege: what a role may do with the rights it has been given. The rules are those of
// PostgreSQL; tests/facts.json holds the answers of a real server for all 16 sets of rights. Pure.
export const RIGHTS = Object.freeze(["SELECT", "INSERT", "UPDATE", "DELETE"]);
export const ROLE = "shop_app";
/** needs: rights on the table orders. own: only the owner of the table may. other: another table, without rights. */
export const ACTIONS = Object.freeze([
  { id: "read", sql: "SELECT * FROM orders;", needs: ["SELECT"] },
  { id: "add", sql: "INSERT INTO orders (id, note) VALUES (7, 'new');", needs: ["INSERT"] },
  { id: "change", sql: "UPDATE orders SET note = 'x' WHERE id = 1;", needs: ["UPDATE", "SELECT"] }, // WHERE reads
  { id: "changeAll", sql: "UPDATE orders SET note = 'x';", needs: ["UPDATE"] },
  { id: "erase", sql: "DELETE FROM orders WHERE id = 1;", needs: ["DELETE", "SELECT"] },
  { id: "eraseAll", sql: "DELETE FROM orders;", needs: ["DELETE"] },
  { id: "empty", sql: "TRUNCATE orders;", needs: ["TRUNCATE"] },
  { id: "drop", sql: "DROP TABLE orders;", needs: ["owner"] },
  { id: "salaries", sql: "SELECT * FROM salaries;", needs: ["other"] },
]);
export const allowed = (action, rights) => action.needs.every((right) => rights.includes(right));
export const grantSql = (rights) => (rights.length ? `GRANT ${rights.join(", ")} ON orders TO ${ROLE};` : "");
export const revokeSql = (rights) => (rights.length ? `REVOKE ${rights.join(", ")} ON orders FROM ${ROLE};` : "");
export const rightsOf = (bits) => RIGHTS.filter((_, i) => (bits >> i) & 1);
export const bitsOf = (rights) => RIGHTS.reduce((bits, right, i) => bits | (rights.includes(right) ? 1 << i : 0), 0);
