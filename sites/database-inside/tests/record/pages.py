"""Replays random inserts, deletes and vacuums on a real PostgreSQL table and reads its pages back.

Usage: python3 pages.py WORK.json PG_SOCKET OUT.json     (WORK.json: node pages-plan.mjs 600)
A throw-away server without autovacuum is expected; the database lab_pages is created and dropped.
"""
import hashlib
import json
import sys

from wire import Pg

WORK, SOCKET, OUT = sys.argv[1:4]
admin = Pg(SOCKET)
admin.query("DROP DATABASE IF EXISTS lab_pages WITH (FORCE)")
admin.query("CREATE DATABASE lab_pages")
db = Pg(SOCKET, database="lab_pages")
db.query("CREATE EXTENSION pageinspect")
db.query("SET enable_seqscan = off")  # reading a nearly full page would tidy it on the way ("pruning")


def text():
    pages = int(db.one("SELECT pg_relation_size('t') / 8192"))
    out = []
    for p in range(pages):
        lower, upper = db.rows(f"SELECT lower, upper FROM page_header(get_raw_page('t', {p}))")[0]
        items = db.rows(f"SELECT lp_flags, lp_off, lp_len, t_xmax::text <> '0' FROM heap_page_items(get_raw_page('t', {p}))")
        out.append(" ".join([f"{lower}-{upper}", *(f"{o}/{n}{'x' if x == 't' else ''}" if f == "1" else "-" for f, o, n, x in items)]))
    return "|".join(out)


runs = []
for work in json.load(open(WORK)):
    db.query("DROP TABLE IF EXISTS t")
    db.query(f"CREATE TABLE t (id int, note text STORAGE EXTERNAL) WITH (fillfactor = {work['fillFactor']})")
    seen = []
    for i, op in enumerate(work["ops"]):
        if op[0] == "i":
            db.query(f"INSERT INTO t VALUES ({i}, repeat('x', {op[1]}))")
        elif op[0] == "d":
            db.query(f"DELETE FROM t WHERE ctid = '({op[1]},{op[2] + 1})'")
        else:
            db.query("VACUUM t")
        if i % 15 == 14:
            seen.append(text())
    db.query("VACUUM t")
    toast = db.one("SELECT reltoastrelid::regclass FROM pg_class WHERE oid = 't'::regclass")
    chunks = int(db.one(f"SELECT count(*) FROM {toast}"))
    runs.append({"digest": "".join(hashlib.sha256(s.encode()).hexdigest()[:8] for s in seen), "chunks": chunks, **({"pages": seen} if len(runs) < 3 else {})})
version = db.one("SHOW server_version")
db.close()
admin.query("DROP DATABASE lab_pages WITH (FORCE)")
with open(OUT, "w") as f:
    f.write('{\n "note": "Recorded by tests/record/pages.py. Do not edit by hand.",\n "version": ' + json.dumps(version) + ',\n "runs": [\n  ' + ",\n  ".join(json.dumps(r, separators=(",", ":")) for r in runs) + "\n ]\n}\n")
print(len(runs), "tables recorded")
