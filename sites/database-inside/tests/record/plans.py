"""Asks real databases which plan they choose, for every query and every set of indexes.

Usage: python3 plans.py DATA.json PG_SOCKET MYSQL_SOCKET OUT.json

DATA.json comes from orders-data.mjs. Throw-away servers are expected; the database lab_plans is
created and dropped in both. SQLite is the one that Python was built with.
OUT.json: for each database the distinct plans, and for each query a list with one plan number for
every set of indexes (bit i of the position = index i exists). For PostgreSQL also the cost.
"""
import json
import re
import sqlite3
import sys

from wire import My, Pg

DATA, PG_SOCKET, MY_SOCKET, OUT = sys.argv[1:5]
data = json.load(open(DATA))
INDEXES, QUERIES, ROWS = data["indexes"], data["queries"], data["rows"]
COUNT = 1 << len(INDEXES)
CREATE = """CREATE TABLE orders (id int PRIMARY KEY, customer_id int NOT NULL, status varchar(10) NOT NULL,
 created date NOT NULL, amount int NOT NULL, email varchar(80) NOT NULL, note varchar(200) NOT NULL)"""


def insert(run):
    for at in range(0, len(ROWS), 500):
        run("INSERT INTO orders VALUES " + ", ".join("(" + ", ".join(str(v) if isinstance(v, int) else f"'{v}'" for v in row) + ")" for row in ROWS[at:at + 500]))


def pg_plan(node):
    """One line for a plan: the nodes from the top, with index names and what the index searches for."""
    kind = node["Node Type"]
    text = kind + (" Backward" if node.get("Scan Direction") == "Backward" else "")
    if "Index Name" in node:
        text += f" {node['Index Name']}"
        if "Index Cond" in node:
            text += " " + re.sub(r"::(text|date|bpchar|character varying)(\[\])?", "", node["Index Cond"])
    children = [pg_plan(child) for child in node.get("Plans", [])]
    return text + (" < " + " + ".join(children) if children else "")


def record(name, exists, make, drop, analyze, explain):
    """Walks through all sets of indexes in Gray-code order, so that each step changes one index."""
    plans, chosen, costs = [], {q["id"]: [None] * COUNT for q in QUERIES}, {q["id"]: [None] * COUNT for q in QUERIES}
    now = 0
    for step in range(COUNT):
        mask = step ^ (step >> 1)
        changed = now ^ mask
        for i, index in enumerate(INDEXES):
            if changed >> i & 1 and index["sql"][name]:
                (make if mask >> i & 1 else drop)(index)
        now = mask
        analyze()
        if any(mask >> i & 1 and not index["sql"][name] for i, index in enumerate(INDEXES)):
            continue
        for q in QUERIES:
            text, cost = explain(q["sql"])
            if text not in plans:
                plans.append(text)
            chosen[q["id"]][mask] = plans.index(text)
            costs[q["id"]][mask] = cost
    return {"plans": plans, "chosen": chosen, "costs": costs}


out = {"note": "Recorded by tests/record/plans.py. Do not edit by hand."}

# --- PostgreSQL -----------------------------------------------------------------------------------------
admin = Pg(PG_SOCKET)
admin.query("DROP DATABASE IF EXISTS lab_plans WITH (FORCE)")
admin.query("CREATE DATABASE lab_plans")
pg = Pg(PG_SOCKET, database="lab_plans")
pg.query(CREATE)
insert(pg.query)
pg.query("VACUUM ANALYZE orders")


def pg_explain(sql):
    plan = json.loads(pg.one("EXPLAIN (FORMAT JSON) " + sql))[0]["Plan"]
    return pg_plan(plan), plan["Total Cost"]


pages = {}


def pg_make(index):
    pg.query(index["sql"]["pg"])
    pages[index["id"]] = int(pg.one(f"SELECT relpages FROM pg_class WHERE relname = '{index['id']}'"))


out["pg"] = {"version": pg.one("SHOW server_version"), **record("pg", None, pg_make, lambda i: pg.query(f"DROP INDEX {i['id']}"), lambda: pg.query("ANALYZE orders"), pg_explain)}
pages["orders_pkey"] = int(pg.one("SELECT relpages FROM pg_class WHERE relname = 'orders_pkey'"))
out["pg"]["pages"] = {"orders": int(pg.one("SELECT relpages FROM pg_class WHERE relname = 'orders'")), **pages}
out["pg"]["rows"] = {q["id"]: {"estimated": json.loads(pg.one("EXPLAIN (FORMAT JSON) " + q["sql"]))[0]["Plan"]["Plan Rows"], "actual": len(pg.rows(q["sql"]))} for q in QUERIES}
out["pg"]["correlation"] = {c: float(v) for c, v in pg.rows("SELECT attname, correlation FROM pg_stats WHERE tablename = 'orders'")}

# What each index costs when rows are written: log bytes for 1 000 new rows, and for 1 000 updates.
for name in [r[0] for r in pg.rows("SELECT indexrelid::regclass FROM pg_index WHERE indrelid = 'orders'::regclass AND NOT indisprimary")]:
    pg.query(f"DROP INDEX {name}")
writes = []
for count in range(len(INDEXES) + 1):
    if count:
        pg.query(INDEXES[count - 1]["sql"]["pg"])
    pg.query("CHECKPOINT")
    pg.query("BEGIN")
    row = {"indexes": count}
    for what, sql in (("insert", "INSERT INTO orders SELECT id + 100000, customer_id, status, created, amount, email, note FROM orders WHERE id % 10 = 0 AND id <= 10000"), ("again", "INSERT INTO orders SELECT id + 200000, customer_id, status, created, amount, email, note FROM orders WHERE id % 10 = 1 AND id <= 10000")):
        before = pg.one("SELECT pg_current_wal_insert_lsn()")
        pg.query(sql)
        row[what] = int(pg.one(f"SELECT pg_wal_lsn_diff(pg_current_wal_insert_lsn(), '{before}')"))
    pg.query("ROLLBACK")
    writes.append(row)
out["pg"]["writes"] = writes
pg.close()
admin.query("DROP DATABASE lab_plans WITH (FORCE)")

# --- MySQL ------------------------------------------------------------------------------------------------
my = My(MY_SOCKET)
my.query("DROP DATABASE IF EXISTS lab_plans")
my.query("CREATE DATABASE lab_plans")
my.query("USE lab_plans")
my.query(CREATE + " STATS_SAMPLE_PAGES = 5000")  # all pages, so that the statistics do not change from run to run
insert(my.query)


def my_explain(sql):
    rows = [r for r in my.rows("EXPLAIN " + sql)]
    _, _, _, _, kind, _, key, key_len, _, _, _, extra = rows[0]
    return " | ".join([kind or "-", key or "-", key_len or "-", extra or "-"]), None


out["my"] = {"version": my.version, **record("my", None, lambda i: my.query(i["sql"]["my"]), lambda i: my.query(f"DROP INDEX {i['id']} ON orders"), lambda: my.query("ANALYZE TABLE orders"), my_explain)}
del out["my"]["costs"]
my.query("DROP DATABASE lab_plans")

# --- SQLite -------------------------------------------------------------------------------------------------
lite = sqlite3.connect(":memory:")
lite.execute(CREATE.replace("id int PRIMARY KEY", "id INTEGER PRIMARY KEY"))
insert(lite.execute)


def lite_explain(sql):
    return " < ".join(row[3] for row in lite.execute("EXPLAIN QUERY PLAN " + sql)), None


out["lite"] = {"version": sqlite3.sqlite_version, "stat4": ("ENABLE_STAT4",) in lite.execute("PRAGMA compile_options").fetchall(),
               **record("lite", None, lambda i: lite.execute(i["sql"]["lite"]), lambda i: lite.execute(f"DROP INDEX {i['id']}"), lambda: lite.execute("ANALYZE"), lite_explain)}
del out["lite"]["costs"]

with open(OUT, "w") as f:
    json.dump(out, f, separators=(",", ":"))
for name in ("pg", "my", "lite"):
    print(name, out[name]["version"], len(out[name]["plans"]), "different plans")
