"""Replays every order of every transaction script on a real PostgreSQL and a real MySQL.

Usage: python3 txn.py PLAN.json PG_SOCKET MYSQL_SOCKET OUT.json [workers]

PLAN.json comes from txn-plan.mjs. Both servers must be throw-away ones: databases named lab_* are
created and dropped. PostgreSQL should run with deadlock_timeout=20ms, so that a circle is found
quickly; every waiting statement has then waited longer than that before the next step, just as for
somebody who steps by hand with the usual 1 s. It should also run with autovacuum=off, because a
background ANALYZE holds a snapshot that keeps dead versions alive, and with bgwriter_lru_maxpages=0,
because VACUUM skips a page that the background writer happens to hold.

What is written for each order: what every statement of every session answered, which statements
had to wait and at which step they went on, and the table afterwards.
"""
import json
import re
import sys
import threading
import time

from wire import DbError, My, Pg

PLAN, PG_SOCKET, MY_SOCKET, OUT = sys.argv[1:5]
WORKERS = int(sys.argv[5]) if len(sys.argv) > 5 else 4
DEADLOCK_WAIT = 0.045


def short(result):
    rows, tag = result
    if rows or tag.startswith("SELECT"):
        return "=" + ";".join(",".join(str(v) for v in row) for row in sorted(rows))
    m = re.match(r"(?:UPDATE|INSERT 0|OK) (\d+)", tag)
    return f"#{m.group(1)}" if m else "ok"


class Lab:
    def __init__(self, engine, worker):
        self.engine = engine
        name = f"lab_{worker}"
        if engine == "pg":
            admin = Pg(PG_SOCKET)
            admin.query(f"DROP DATABASE IF EXISTS {name} WITH (FORCE)")
            admin.query(f"CREATE DATABASE {name}")
            admin.close()
            self.make = lambda: Pg(PG_SOCKET, database=name)
        else:
            admin = My(MY_SOCKET)
            admin.query(f"DROP DATABASE IF EXISTS {name}")
            admin.query(f"CREATE DATABASE {name}")
            admin.close()
            self.make = lambda: My(MY_SOCKET, database=name)
        self.monitor = self.make()
        self.sessions = {n: self.make() for n in "ABC"}
        if engine == "pg":
            self.monitor.query("CREATE EXTENSION pageinspect")
            for s in self.sessions.values():
                s.query("SET enable_seqscan = off")  # keys through the index, as in a large table
        self.name = name

    def close(self):
        for connection in (self.monitor, *self.sessions.values()):
            connection.close()

    def blocked(self, session):
        if self.engine == "pg":
            return self.monitor.one(f"SELECT cardinality(pg_blocking_pids({session.pid}))") != "0"
        return bool(self.monitor.rows(
            "SELECT 1 FROM performance_schema.data_lock_waits w JOIN performance_schema.threads t"
            f" ON t.thread_id = w.requesting_thread_id WHERE t.processlist_id = {session.id} LIMIT 1"))

    def settle(self, session):
        """True when the answer is there, False when the session is blocked."""
        while True:
            if session.ready(0.0005):
                return True
            if self.blocked(session) and not session.ready(0):
                return False


def fill(sql, variables):
    return re.sub(r"\{(\w+)(?:\+(\d+))?\}", lambda m: str(variables[m.group(1)] + int(m.group(2) or 0)), sql)


def replay(lab, work, order):
    m = lab.monitor
    m.query(f"DROP TABLE IF EXISTS {work['table']}")
    m.query(f"CREATE TABLE {work['table']} (" + ", ".join(f"{c} int" + (" PRIMARY KEY" if c == "id" else "") for c in work["columns"]) + ")" + (" WITH (autovacuum_enabled = off)" if lab.engine == "pg" else ""))
    m.query(f"INSERT INTO {work['table']} VALUES " + ", ".join("(" + ", ".join(map(str, row)) + ")" for row in work["rows"]))
    state = {n: {"pc": 0, "vars": {}, "out": [], "waiting": None} for n in work["scripts"]}
    waits = []

    def finish(name, at):
        s, conn = state[name], lab.sessions[name]
        step = work["scripts"][name][s["pc"]]
        try:
            result = conn.result()
            text = "ok" if step["k"] in ("begin", "commit", "rollback") else short(result)
            if step["into"]:
                s["vars"][step["into"]] = int(result[0][0][0])
            if step["k"] == "vacuum":
                text = "v" + m.one(f"SELECT count(*) FROM heap_page_items(get_raw_page('{work['table']}', 0)) WHERE lp_flags = 1")
            s["pc"] += 1
        except DbError as error:
            text = f"!{error.code}"
            conn.query("ROLLBACK")
            s["pc"] = len(work["scripts"][name])
        s["out"].append(text)
        if s["waiting"] is not None:
            if at > s["waiting"]:  # a circle found within the same step is no wait worth noting
                waits.append(f"{name}{s['waiting']}>{at}")
            s["waiting"] = None

    for at, name in enumerate(order):
        s, conn = state[name], lab.sessions[name]
        if s["waiting"] is not None or s["pc"] >= len(work["scripts"][name]):
            return f"order impossible at {at}", waits
        step = work["scripts"][name][s["pc"]]
        if step["when"] and s["vars"][step["when"]["from"]] < step["when"]["min"]:
            s["out"].append("skip")
            s["pc"] += 1
            continue
        if step["k"] == "begin" and lab.engine == "my":
            first, second = fill(step["sql"], s["vars"]).rstrip(";").split("; ")
            conn.query(first)
            conn.send(second)
        else:
            conn.send(fill(step["sql"], s["vars"]))
        if lab.settle(conn):
            finish(name, at)
        else:
            s["waiting"] = at
        # A circle is found a moment later; and the step may have set others free.
        others = [n for n in state if state[n]["waiting"] is not None]
        if others:
            until = time.monotonic() + (DEADLOCK_WAIT if s["waiting"] == at else 0)
            while True:
                moved = False
                for n in others:
                    if state[n]["waiting"] is not None and lab.settle(lab.sessions[n]):
                        finish(n, at)
                        moved = True  # and may have set another one free
                if moved:
                    continue
                if time.monotonic() >= until or not any(state[n]["waiting"] is not None for n in others):
                    break
                time.sleep(0.002)
    left = [n for n in state if state[n]["pc"] < len(work["scripts"][n])]
    if left:
        return "not finished: " + ",".join(left), waits
    rows = m.rows(f"SELECT * FROM {work['table']} ORDER BY id")
    text = " | ".join(f"{n} " + " ".join(state[n]["out"]) for n in state) + " | " + ";".join(",".join(row) for row in rows)
    return text, waits


def main():
    plan = json.load(open(PLAN))
    everything = [(w, o) for w in plan["work"] for o in w["orders"]]
    # What VACUUM may remove depends on the open transactions of the whole server: one at a time.
    alone = [job for job in everything if any(s["k"] == "vacuum" for steps in job[0]["scripts"].values() for s in steps)]
    jobs = [job for job in everything if job not in alone] if alone else everything
    done, lock, failures = {}, threading.Lock(), []

    def worker(number, jobs):
        labs = {}
        while True:
            with lock:
                if not jobs:
                    return
                work, order = jobs.pop()
            try:
                lab = labs.get(work["engine"]) or labs.setdefault(work["engine"], Lab(work["engine"], number))
                result = replay(lab, work, order)
                if result[0].startswith(("order", "not")):
                    labs.pop(work["engine"]).close()  # its sessions are in an unknown state
                    time.sleep(0.2)
            except Exception as error:  # noqa: BLE001 - reported below, the run fails
                failures.append(f"{work['key']} {order}: {error!r}")
                return
            with lock:
                done[(work["key"], order)] = result

    threads = [threading.Thread(target=worker, args=(i, jobs)) for i in range(WORKERS)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    worker(WORKERS, alone)
    if failures:
        sys.exit("\n".join(failures))
    versions = {"pg": Pg(PG_SOCKET).one("SHOW server_version"), "my": My(MY_SOCKET).version}
    out = {"note": "Recorded by tests/record/txn.py. Do not edit by hand.", "versions": versions, "runs": {}}
    for work in plan["work"]:
        texts, orders = [], {}
        for order in work["orders"]:
            text, waits = done[(work["key"], order)]
            if text not in texts:
                texts.append(text)
            orders[order] = " ".join([str(texts.index(text)), *sorted(waits)])
        out["runs"][work["key"]] = {"results": texts, "orders": orders}
    with open(OUT, "w") as f:
        head = json.dumps({k: v for k, v in out.items() if k != "runs"}, indent=1)[:-2]
        f.write(head + ',\n "runs": {\n' + ",\n".join(f"  {json.dumps(k)}: {json.dumps(v, separators=(',', ':'))}" for k, v in out["runs"].items()) + "\n }\n}\n")
    print(sum(len(w["orders"]) for w in plan["work"]), "orders recorded")


main()
