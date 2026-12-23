"""Measures real PostgreSQL B-tree indexes. Usage: python3 index-size.py PG_SOCKET OUT.json

A throw-away server is expected; the database lab_size is created and dropped.
Records: the shape of freshly built indexes for several key types and row counts; how full the
leaves are after inserting keys in order and at random; what deleting most of the rows does.
"""
import json
import sys

from wire import Pg

SOCKET, OUT = sys.argv[1:3]
admin = Pg(SOCKET)
admin.query("DROP DATABASE IF EXISTS lab_size WITH (FORCE)")
admin.query("CREATE DATABASE lab_size")
db = Pg(SOCKET, database="lab_size")
db.query("CREATE EXTENSION pgstattuple")
db.query("SET maintenance_work_mem = '512MB'")
db.query("SET max_parallel_maintenance_workers = 0")


def index(name):
    row = db.rows(f"SELECT tree_level, leaf_pages, internal_pages, avg_leaf_density, empty_pages, deleted_pages, index_size FROM pgstatindex('{name}')")[0]
    return {"levels": int(row[0]) + 1, "leaves": int(row[1]), "inner": int(row[2]), "density": float(row[3]) if row[1] != "0" else None, "empty": int(row[4]), "deleted": int(row[5]), "bytes": int(row[6])}


built = []
for kind, expression in {"int": "g::int", "bigint": "g::bigint", "uuid": "md5(g::text)::uuid", "text36": "md5(g::text)::uuid::text"}.items():
    for rows in (100, 367, 1000, 10_000, 100_000, 1_000_000, *((10_000_000,) if kind == "bigint" else ())):
        db.query("DROP TABLE IF EXISTS t")
        db.query(f"CREATE UNLOGGED TABLE t AS SELECT {expression} AS k FROM generate_series(1, {rows}) g")
        db.query("CREATE UNIQUE INDEX t_k ON t (k)")
        built.append({"key": kind, "rows": rows, **index("t_k")})

# 200 000 rows one by one into an index that is already there.
inserted = []
ROWS = 200_000
for kind, column, expression in (
    ("sequence", "bigint", "g"),
    ("uuid4", "uuid", "gen_random_uuid()"),
    ("uuid7", "uuid", "(lpad(to_hex(1700000000000 + g), 12, '0') || '7' || substr(md5(g::text), 1, 3) || '8' || substr(md5(g::text), 4, 15))::uuid"),
):
    db.query("DROP TABLE IF EXISTS t")
    db.query(f"CREATE TABLE t (k {column} PRIMARY KEY)")
    before = db.one("SELECT pg_current_wal_insert_lsn()")
    db.query(f"INSERT INTO t SELECT {expression} FROM generate_series(1, {ROWS}) g")
    wal = int(db.one(f"SELECT pg_wal_lsn_diff(pg_current_wal_insert_lsn(), '{before}')"))
    inserted.append({"keys": kind, "rows": ROWS, "wal": wal, **index("t_pkey")})

# Deleting nine rows of ten leaves half-empty pages behind; only quite empty pages are given back.
deleted = []
for kind, condition in (("nine of ten, everywhere", "k % 10 <> 0"), ("the lower half", "k <= 100000"), ("everything", "true")):
    db.query("DROP TABLE IF EXISTS t")
    db.query("CREATE TABLE t (k bigint PRIMARY KEY)")
    db.query(f"INSERT INTO t SELECT g FROM generate_series(1, {ROWS}) g")
    before = index("t_pkey")
    db.query(f"DELETE FROM t WHERE {condition}")
    db.query("VACUUM t")
    after = index("t_pkey")
    db.query("REINDEX INDEX t_pkey")
    deleted.append({"what": kind, "before": before, "after": after, "reindexed": index("t_pkey")})

version = db.one("SHOW server_version")
db.close()
admin.query("DROP DATABASE lab_size WITH (FORCE)")
with open(OUT, "w") as f:
    f.write('{\n "note": "Recorded by tests/record/index-size.py. Do not edit by hand.",\n "version": ' + json.dumps(version) + ",\n")
    f.write(",\n".join(f' "{name}": [\n  ' + ",\n  ".join(json.dumps(x) for x in rows) + "\n ]" for name, rows in (("built", built), ("inserted", inserted), ("deleted", deleted))) + "\n}\n")
