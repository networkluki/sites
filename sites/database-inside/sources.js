// The sources. how: "excerpt" = found by search and read in excerpts for this page; "run" = our own
// runs, stored in tests/; "memory" = well known, not read again for this page.
const PG = "https://www.postgresql.org/docs/16/";
const MY = "https://dev.mysql.com/doc/refman/8.0/en/";
const [PG16, MY80] = ["PostgreSQL 16 Documentation", "MySQL 8.0 Reference Manual"];
const ROWS = [
  ["run-pg", "PostgreSQL 16.15, Ubuntu 24.04", "tests/txn-real.json, plans.json, pages.json, index-size.json, crash-real.json, facts.json", null, "run"],
  ["run-my", "MySQL 8.0.46 (InnoDB), Ubuntu 24.04", "tests/txn-real.json, plans.json, facts.json", null, "run"],
  ["run-lite", "SQLite 3.53.1", "tests/plans.json, facts.json", null, "run"],
  ["pg-btree", "67.4. B-Tree Indexes: Implementation", PG16, `${PG}btree-implementation.html`, "excerpt"],
  ["pg-page", "73.6. Database Page Layout", PG16, `${PG}storage-page-layout.html`, "excerpt"],
  ["pg-vacuum", "25.1. Routine Vacuuming", PG16, `${PG}routine-vacuuming.html`, "excerpt"],
  ["pg-cost", "20.7. Query Planning", PG16, `${PG}runtime-config-query.html`, "excerpt"],
  ["pg-multi", "11.3. Multicolumn Indexes", PG16, `${PG}indexes-multicolumn.html`, "excerpt"],
  ["pg-partial", "11.8. Partial Indexes", PG16, `${PG}indexes-partial.html`, "excerpt"],
  ["pg-only", "11.9. Index-Only Scans and Covering Indexes", PG16, `${PG}indexes-index-only-scans.html`, "excerpt"],
  ["pg-iso", "13.2. Transaction Isolation", PG16, `${PG}transaction-iso.html`, "excerpt"],
  ["pg-lock", "13.3. Explicit Locking", PG16, `${PG}explicit-locking.html`, "excerpt"],
  ["pg-wal", "20.5. Write Ahead Log", PG16, `${PG}runtime-config-wal.html`, "excerpt"],
  ["pg-pitr", "26.3. Continuous Archiving and Point-in-Time Recovery", PG16, `${PG}continuous-archiving.html`, "excerpt"],
  ["pg-hash", "Hash Indexes: Overview", PG16, `${PG}hash-intro.html`, "excerpt"],
  ["pg-grant", "GRANT", PG16, `${PG}sql-grant.html`, "excerpt"],
  ["pg-18", "E.7. Release 18", "PostgreSQL 18 Documentation", "https://www.postgresql.org/docs/18/release-18.html", "excerpt"],
  ["pg-code", "PostgreSQL 16 source code: costsize.c, selfuncs.c, nbtsplitloc.c, freespace.c, bufmgr.c", "The PostgreSQL Global Development Group", "https://github.com/postgres/postgres/tree/REL_16_STABLE", "memory"],
  ["my-iso", "17.7.2.1 Transaction Isolation Levels", MY80, `${MY}innodb-transaction-isolation-levels.html`, "excerpt"],
  ["my-lock", "17.7.1 InnoDB Locking", MY80, `${MY}innodb-locking.html`, "excerpt"],
  ["my-merge", "17.8.11 Configuring the Merge Threshold for Index Pages", MY80, `${MY}index-page-merge-threshold.html`, "excerpt"],
  ["my-index", "17.6.2.2 The Physical Structure of an InnoDB Index", MY80, `${MY}innodb-physical-structure.html`, "excerpt"],
  ["my-pool", "17.5.1 Buffer Pool", MY80, `${MY}innodb-buffer-pool.html`, "excerpt"],
  ["my-write", "17.11.1 InnoDB Disk I/O", MY80, `${MY}innodb-disk-io.html`, "excerpt"],
  ["lite-file", "Database File Format", "SQLite", "https://www.sqlite.org/fileformat.html", "excerpt"],
  ["lite-plan", "The SQLite Query Optimizer Overview", "SQLite", "https://www.sqlite.org/optoverview.html", "excerpt"],
  ["lite-iso", "Isolation In SQLite", "SQLite", "https://www.sqlite.org/isolation.html", "excerpt"],
  ["bayer", "R. Bayer, E. McCreight: Organization and Maintenance of Large Ordered Indexes", "Acta Informatica 1, 1972", "https://doi.org/10.1007/BF00288683", "excerpt"],
  ["comer", "D. Comer: The Ubiquitous B-Tree", "ACM Computing Surveys 11 (2), 1979", "https://doi.org/10.1145/356770.356776", "excerpt"],
  ["litwin", "W. Litwin: Linear Hashing: A New Tool for File and Table Addressing", "VLDB 1980", "https://vldb.org/dblp/db/conf/vldb/Litwin80.html", "excerpt"],
  ["lsm", "P. O'Neil, E. Cheng, D. Gawlick, E. O'Neil: The Log-Structured Merge-Tree", "Acta Informatica 33, 1996", "https://doi.org/10.1007/s002360050048", "excerpt"],
  ["bloom", "B. H. Bloom: Space/Time Trade-offs in Hash Coding with Allowable Errors", "Communications of the ACM 13 (7), 1970", "https://doi.org/10.1145/362686.362692", "excerpt"],
  ["aries", "C. Mohan and others: ARIES: A Transaction Recovery Method", "ACM Transactions on Database Systems 17 (1), 1992", "https://doi.org/10.1145/128765.128770", "excerpt"],
  ["berenson", "H. Berenson and others: A Critique of ANSI SQL Isolation Levels", "SIGMOD 1995", "https://arxiv.org/abs/cs/0701157", "excerpt"],
  ["ssi", "D. R. K. Ports, K. Grittner: Serializable Snapshot Isolation in PostgreSQL", "PVLDB 5 (12), 2012", "https://arxiv.org/abs/1208.4179", "excerpt"],
  ["uuid", "RFC 9562: Universally Unique IDentifiers", "IETF, 2024", "https://www.rfc-editor.org/rfc/rfc9562.html", "excerpt"],
  ["owasp", "SQL Injection Prevention Cheat Sheet", "OWASP", "https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html", "excerpt"],
];
export const SOURCES = Object.freeze(ROWS.map(([id, title, publisher, url, how]) => Object.freeze({ id, title, publisher, url, how })));
export const getSource = (id) => SOURCES.find((s) => s.id === id) ?? null;
export const isSafeUrl = (url) => typeof url === "string" && /^https:\/\/[a-z0-9.-]+\//.test(url);

/** What each lab builds on. */
export const LAB_SOURCES = Object.freeze({
  tree: ["bayer", "comer", "pg-btree", "my-merge", "lite-file"],
  pages: ["pg-page", "pg-vacuum", "my-index", "my-pool", "lite-file", "uuid"],
  index: ["pg-cost", "pg-multi", "pg-partial", "pg-only", "pg-18", "lite-plan"],
  txn: ["pg-iso", "pg-lock", "my-iso", "my-lock", "lite-iso", "berenson", "ssi"],
  crash: ["pg-wal", "pg-pitr", "pg-18", "my-write", "aries"],
  compare: ["pg-hash", "litwin", "lsm", "bloom"],
  safe: ["owasp", "pg-grant"],
});
