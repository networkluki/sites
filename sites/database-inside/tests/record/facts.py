"""Checks single facts of the page on real databases and stores the answers.

Usage: python3 facts.py INPUTS.json PG_SOCKET MYSQL_SOCKET OUT.json   (INPUTS.json: node inject-plan.mjs)
Throw-away servers are expected; the database lab_facts and the roles shop_app and shop_owner are
created and dropped.
"""
import json
import sqlite3
import sys

from wire import DbError, My, Pg

INPUTS, PG, MY, OUT = sys.argv[1:5]
out = {"note": "Recorded by tests/record/facts.py. Do not edit by hand."}


def outcome(run):
    try:
        run()
        return "ok"
    except DbError as error:
        return error.code


# --- PostgreSQL ------------------------------------------------------------------------------------------------
admin = Pg(PG)
admin.query("DROP DATABASE IF EXISTS lab_facts WITH (FORCE)")
admin.query("CREATE DATABASE lab_facts")
pg = Pg(PG, database="lab_facts")
out["pg"] = pg.one("SHOW server_version")


def plan(sql):
    return [row[0].strip() for row in pg.rows(f"EXPLAIN (COSTS OFF) {sql}")]


pg.query("CREATE TABLE t (id int, name text)")
pg.query("INSERT INTO t SELECT g, md5(g::text) FROM generate_series(1, 50000) g")
pg.query("CREATE INDEX t_hash ON t USING hash (id)")
pg.query("ANALYZE t")
out["hash"] = {
    "equal": plan("SELECT * FROM t WHERE id = 7"),
    "range": plan("SELECT * FROM t WHERE id BETWEEN 7 AND 9"),
    "sorted": plan("SELECT * FROM t ORDER BY id LIMIT 5"),
    "unique": outcome(lambda: pg.query("CREATE UNIQUE INDEX t_u ON t USING hash (id)")),
    "twoColumns": outcome(lambda: pg.query("CREATE INDEX t_two ON t USING hash (id, name)")),
}
pg.query("DROP INDEX t_hash")
pg.query('CREATE INDEX t_name ON t (name COLLATE "en_US.utf8")' if pg.rows("SELECT 1 FROM pg_collation WHERE collname = 'en_US.utf8'") else 'CREATE INDEX t_name ON t (name COLLATE "en-US-x-icu")')
out["like"] = {"plainIndex": plan("SELECT * FROM t WHERE name LIKE 'abc%'"), "collation": pg.one("SELECT datcollate FROM pg_database WHERE datname = current_database()")}
pg.query("CREATE INDEX t_pattern ON t (name text_pattern_ops)")
out["like"]["patternIndex"] = plan("SELECT * FROM t WHERE name LIKE 'abc%'")
out["settings"] = {name: pg.one(f"SHOW {name}") for name in ("deadlock_timeout", "wal_writer_delay", "default_transaction_isolation", "checkpoint_timeout", "max_wal_size", "autovacuum_vacuum_scale_factor", "full_page_writes", "wal_level")}
out["settings"]["boot_fsync"] = pg.one("SELECT boot_val FROM pg_settings WHERE name = 'fsync'")
out["settings"]["boot_checksums"] = pg.one("SELECT boot_val FROM pg_settings WHERE name = 'data_checksums'")
out["settings"]["boot_deadlock_timeout"] = pg.one("SELECT boot_val || unit FROM pg_settings WHERE name = 'deadlock_timeout'")

# Rights: every set of the four, every action.
for role in ("shop_app", "shop_owner"):
    if pg.rows(f"SELECT 1 FROM pg_roles WHERE rolname = '{role}'"):
        pg.query(f"DROP OWNED BY {role}")
        pg.query(f"DROP ROLE {role}")
    pg.query(f"CREATE ROLE {role}")
pg.query("GRANT CREATE ON SCHEMA public TO shop_owner")
pg.query("SET ROLE shop_owner")
pg.query("CREATE TABLE orders (id int, note text)")
pg.query("CREATE TABLE salaries (id int, amount int)")
RIGHTS = ["SELECT", "INSERT", "UPDATE", "DELETE"]
ACTIONS = {
    "read": "SELECT * FROM orders", "add": "INSERT INTO orders (id, note) VALUES (7, 'new')", "change": "UPDATE orders SET note = 'x' WHERE id = 1",
    "changeAll": "UPDATE orders SET note = 'x'", "erase": "DELETE FROM orders WHERE id = 1", "eraseAll": "DELETE FROM orders",
    "empty": "TRUNCATE orders", "drop": "DROP TABLE orders", "salaries": "SELECT * FROM salaries",
}
out["roles"] = []
for bits in range(16):
    rights = [r for i, r in enumerate(RIGHTS) if bits >> i & 1]
    pg.query("RESET ROLE")
    pg.query("REVOKE ALL ON orders FROM shop_app")
    if rights:
        pg.query(f"GRANT {', '.join(rights)} ON orders TO shop_app")
    row = {}
    for name, sql in ACTIONS.items():
        pg.query("BEGIN")
        pg.query("SET LOCAL ROLE shop_app")
        row[name] = outcome(lambda: pg.query(sql))
        pg.query("ROLLBACK")
    out["roles"].append(row)
pg.query("RESET ROLE")
for role in ("shop_app", "shop_owner"):
    pg.query(f"DROP OWNED BY {role}")
    pg.query(f"DROP ROLE {role}")
pg.close()
admin.query("DROP DATABASE lab_facts WITH (FORCE)")

# --- MySQL --------------------------------------------------------------------------------------------------------
my = My(MY)
out["my"] = my.one("SELECT VERSION()")
my.query("DROP DATABASE IF EXISTS lab_facts")
my.query("CREATE DATABASE lab_facts")
my = My(MY, database="lab_facts")
my.query("CREATE TABLE h (id int, KEY k (id) USING HASH) ENGINE=InnoDB")
out["innodbHash"] = my.rows("SELECT INDEX_TYPE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = 'lab_facts' AND TABLE_NAME = 'h'")[0][0]
my.query("SET GLOBAL innodb_monitor_enable = 'module_index'")
my.query("CREATE TABLE digits (d int)")
my.query("INSERT INTO digits VALUES (0), (1), (2), (3), (4), (5), (6), (7), (8), (9)")
my.query("SET SESSION transaction_isolation = 'READ-COMMITTED'")
ROWS = 100_000
out["innodb"] = []
splits = lambda: int(my.one("SELECT COUNT FROM information_schema.INNODB_METRICS WHERE NAME = 'index_page_splits'"))
for kind, key in (("sequence", "UNHEX(LPAD(HEX(n), 32, '0'))"), ("random", "RANDOM_BYTES(16)")):
    my.query("DROP TABLE IF EXISTS o")
    my.query("CREATE TABLE o (k binary(16) PRIMARY KEY, note char(80) NOT NULL) ENGINE=InnoDB")
    before = splits()
    for part in range(10):
        my.query(f"INSERT INTO o SELECT {key}, 'x' FROM (SELECT {part} * 10000 + a.d * 1000 + b.d * 100 + c.d * 10 + e.d AS n FROM digits a, digits b, digits c, digits e) x ORDER BY n")
    after = splits()
    my.query("ANALYZE TABLE o")
    stat = dict(my.rows("SELECT stat_name, stat_value FROM mysql.innodb_index_stats WHERE database_name = 'lab_facts' AND table_name = 'o' AND index_name = 'PRIMARY' AND stat_name IN ('n_leaf_pages', 'size')"))
    out["innodb"].append({"keys": kind, "rows": ROWS, "leaves": int(stat["n_leaf_pages"]), "pages": int(stat["size"]), "splits": after - before})
out["mySettings"] = {name: my.one(f"SELECT @@global.{name}") for name in ("innodb_page_size", "transaction_isolation", "innodb_flush_log_at_trx_commit", "innodb_doublewrite", "innodb_deadlock_detect", "innodb_fill_factor")}
my.query("DROP DATABASE lab_facts")

# --- SQLite -------------------------------------------------------------------------------------------------------
out["lite"] = sqlite3.sqlite_version
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)")
db.executemany("INSERT INTO users VALUES (?, ?)", [(1, "anna"), (2, "bo"), (3, "O'Brien")])
seen = []
for text in json.load(open(INPUTS)):
    try:
        glued = "".join(str(r[0]) for r in db.execute("SELECT id, name FROM users WHERE name = '" + text + "';").fetchall())
    except (sqlite3.Error, sqlite3.Warning):
        glued = "!"
    safe = "".join(str(r[0]) for r in db.execute("SELECT id, name FROM users WHERE name = ?;", (text,)).fetchall())
    seen.append([text, glued, safe])
out["inject"] = seen

with open(OUT, "w") as f:
    parts = []
    for key, value in out.items():
        if key in ("roles", "inject"):
            parts.append(f" {json.dumps(key)}: [\n  " + ",\n  ".join(json.dumps(v, separators=(",", ":"), ensure_ascii=False) for v in value) + "\n ]")
        else:
            parts.append(f" {json.dumps(key)}: {json.dumps(value)}")
    f.write("{\n" + ",\n".join(parts) + "\n}\n")
print("done")
