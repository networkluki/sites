"""Pulls the plug on a real PostgreSQL, many times, and looks at what is left.

Usage: python3 crash.py PG_BIN DURABLE_SO WORK_DIR OUT.json [trials] [prefix command…]

A power cut cannot be had without a power switch, so it is imitated: durable.c (LD_PRELOAD) keeps a
copy of the data directory that holds only what was synced. At a random moment every process is
killed. Of what had been written but not synced, each block of 4 kB then reaches the copy or not, by
the toss of a coin (so an 8 kB page can be half new and half old). PostgreSQL is started on that copy.
WORK_DIR must be empty and short enough for a Unix socket. `prefix` runs the server as somebody
other than root, for example in a user namespace. Nothing listens on the network.
"""
import json
import os
import pathlib
import random
import shutil
import signal
import subprocess
import sys
import threading
import time

from wire import DbError, Pg

BIN, SHIM, WORK, OUT = sys.argv[1:5]
TRIALS = int(sys.argv[5]) if len(sys.argv) > 5 else 20
PREFIX = sys.argv[6:]
WORK = pathlib.Path(WORK)
BLOCK, ACCOUNTS, START = 4096, 6000, 1000  # more pages than shared_buffers holds
NO_FSYNC, NO_WAIT, NO_IMAGES = {"fsync": "off"}, {"synchronous_commit": "off"}, {"full_page_writes": "off"}
CONFIGS = [  # what happens, settings, page checksums
    ("cut", {}, True),
    ("cut", NO_FSYNC, True),
    ("cut", NO_WAIT, True),
    ("cut", NO_IMAGES, True),
    ("cut", NO_IMAGES, False),
    ("kill", {}, True),
    ("kill", NO_FSYNC, True),
    ("kill", NO_WAIT, True),
    ("kill", NO_IMAGES, True),
]


def start(data, settings, env=None):
    options = {"listen_addresses": "", "unix_socket_directories": str(WORK), "shared_buffers": "1MB", "checkpoint_timeout": "1h", "autovacuum": "off", "bgwriter_delay": "10ms", **settings}
    log = open(WORK / "log", "a")
    p = subprocess.Popen([*PREFIX, f"{BIN}/postgres", "-D", str(data), *[x for k, v in options.items() for x in ("-c", f"{k}={v}")]], stdout=log, stderr=log, env={**os.environ, **(env or {})})
    until = time.monotonic() + 30
    while time.monotonic() < until:
        if p.poll() is not None:
            return p, None
        try:
            return p, Pg(str(WORK / ".s.PGSQL.5432"))
        except DbError as error:
            if error.code != "57P03":  # anything but "is starting up"
                p.send_signal(signal.SIGKILL)
                break
        except (OSError, ConnectionError):
            pass
        time.sleep(0.02)
    return p, None


def family(pid):
    out = [pid]
    for child in pathlib.Path(f"/proc/{pid}/task/{pid}/children").read_text().split():
        out += family(int(child))
    return out


def kill_all(process):
    pids = family(process.pid)
    for pid in pids:
        try:
            os.kill(pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    process.wait()
    while any(pathlib.Path(f"/proc/{pid}").exists() for pid in pids[1:]):
        time.sleep(0.005)
    for name in (".s.PGSQL.5432", ".s.PGSQL.5432.lock"):
        (WORK / name).unlink(missing_ok=True)


def stop(process):
    process.send_signal(signal.SIGINT)
    process.wait()


def half_written(live, disk, rng):
    """Lets each unsynced 4 kB block reach the disk with probability one half. Returns torn pages."""
    torn = 0
    for path in live.rglob("*"):
        name = path.relative_to(live)
        if not path.is_file() or name.parts[0] not in ("base", "global", "pg_wal", "pg_xact") or name.name == "pg_control":
            continue
        target = disk / name
        if not target.exists():
            continue  # its name was never made durable
        with open(path, "rb") as a, open(target, "r+b") as b:
            new, old = a.read(), b.read()
            taken = {}
            for at in range(0, len(new), BLOCK):
                if new[at:at + BLOCK] != old[at:at + BLOCK] and rng.random() < 0.5:
                    b.seek(at)
                    b.write(new[at:at + BLOCK])
                    taken[at // BLOCK] = True
            for page in {n // 2 for n in taken}:
                other = [n for n in (2 * page, 2 * page + 1) if n not in taken]
                if name.parts[0] == "base" and any(new[n * BLOCK:(n + 1) * BLOCK] != old[n * BLOCK:(n + 1) * BLOCK] for n in other):
                    torn += 1
    return torn


def trial(happens, settings, template, seed):
    rng = random.Random(seed)
    live, disk = WORK / "live", WORK / "disk"
    for d in (live, disk):
        shutil.rmtree(d, ignore_errors=True)
        shutil.copytree(WORK / template, d)
    process, first = start(live, settings, {"LD_PRELOAD": SHIM, "DURABLE_FROM": str(live), "DURABLE_TO": str(disk)})
    acknowledged, running = [], True

    def client(number):
        c, r, n = Pg(str(WORK / ".s.PGSQL.5432")), random.Random(seed * 10 + number), 0
        try:
            while running:
                a, b, amount = r.randrange(ACCOUNTS), r.randrange(ACCOUNTS), r.randrange(1, 50)
                n += 1
                tag = number * 1_000_000 + n
                c.query("BEGIN")
                c.query(f"UPDATE accounts SET balance = balance - {amount} WHERE id = {min(a, b)}")
                c.query(f"UPDATE accounts SET balance = balance + {amount} WHERE id = {max(a, b)}")
                c.query(f"INSERT INTO done VALUES ({tag})")
                c.query("COMMIT")
                acknowledged.append(tag)
        except (DbError, OSError, ConnectionError):
            pass

    ghost = Pg(str(WORK / ".s.PGSQL.5432"))
    ghost.query("BEGIN")
    ghost.query("INSERT INTO done VALUES (-1)")
    ghost.query("UPDATE accounts SET balance = balance + 5000 WHERE id = 0" if rng.random() < 0.5 else "INSERT INTO accounts SELECT g, 77, repeat('g', 100) FROM generate_series(100000, 100100) g")
    clients = [threading.Thread(target=client, args=(i,), daemon=True) for i in (1, 2, 3)]
    for t in clients:
        t.start()
    time.sleep(rng.uniform(0.1, 0.4))
    first.query("CHECKPOINT")
    time.sleep(rng.uniform(0.05, 0.6))
    kill_all(process)
    running = False
    for t in clients:
        t.join()
    if happens == "kill":
        disk = live  # the machine goes on: what was handed to the operating system is safe
    torn = half_written(live, disk, rng) if happens == "cut" else 0
    for name in ("postmaster.pid",):
        (disk / name).unlink(missing_ok=True)
    process, db = start(disk, {})
    result = {"acknowledged": len(acknowledged), "torn": torn, "started": db is not None, "lost": None, "ghosts": None, "money": None, "error": None}
    if db is None:
        process.kill()
        process.wait()
        for name in (".s.PGSQL.5432", ".s.PGSQL.5432.lock"):
            (WORK / name).unlink(missing_ok=True)
        result["error"] = "does not start"
        return result
    try:
        there = {int(r[0]) for r in db.rows("SELECT n FROM done")}
        result["lost"] = len(set(acknowledged) - there)
        result["ghosts"] = int(db.one("SELECT (SELECT count(*) FROM done WHERE n < 0) + (SELECT count(*) FROM accounts WHERE id >= 100000)"))
        result["money"] = int(db.one("SELECT sum(balance) FROM accounts")) - ACCOUNTS * START
        db.query("SET enable_seqscan = off")
        db.query("SELECT count(filler) FROM accounts WHERE id >= 0")
    except DbError as error:
        result["error"] = error.code
    stop(process)
    return result


for path in WORK.iterdir():
    shutil.rmtree(path) if path.is_dir() else path.unlink()
version = None
for name, extra in (("sums", ["-k"]), ("plain", [])):
    subprocess.run([*PREFIX, f"{BIN}/initdb", "-D", str(WORK / name), "-U", "postgres", "-A", "trust", "--locale=C.UTF-8", "--wal-segsize=1", *extra, "--no-sync"], check=True, stdout=subprocess.DEVNULL)
    server, db = start(WORK / name, {})
    version = db.one("SHOW server_version")
    db.query("CREATE TABLE accounts (id int PRIMARY KEY, balance int NOT NULL, filler text)")
    db.query(f"INSERT INTO accounts SELECT g, {START}, repeat('x', 200) FROM generate_series(0, {ACCOUNTS - 1}) g")
    db.query("CREATE TABLE done (n int)")
    db.query("CHECKPOINT")
    db.close()
    stop(server)

out = {"note": "Recorded by tests/record/crash.py. Do not edit by hand.", "version": version, "trials": TRIALS, "configs": []}
for happens, settings, checksums in CONFIGS:
    runs = [trial(happens, settings, "sums" if checksums else "plain", 1000 + i) for i in range(TRIALS)]
    good = [r for r in runs if r["started"] and not r["error"]]
    out["configs"].append({
        "happens": happens,
        "off": next(iter(settings), None),
        "checksums": checksums,
        "acknowledged": sum(r["acknowledged"] for r in runs),
        "tornPages": sum(r["torn"] for r in runs),
        "perfect": sum(r["lost"] == 0 and r["ghosts"] == 0 and r["money"] == 0 for r in good),
        "lostCommits": sum(bool(r["lost"]) for r in good),
        "lostTotal": sum(r["lost"] or 0 for r in good),
        "ghosts": sum(bool(r["ghosts"]) for r in good),
        "wrongMoney": sum(bool(r["money"]) for r in good),
        "errors": sum(r["started"] and bool(r["error"]) for r in runs),
        "notStarted": sum(not r["started"] for r in runs),
    })
    print(json.dumps(out["configs"][-1]), flush=True)
with open(OUT, "w") as f:
    f.write('{\n' + ",\n".join(f' {json.dumps(k)}: ' + ("[\n  " + ",\n  ".join(json.dumps(c) for c in v) + "\n ]" if k == "configs" else json.dumps(v)) for k, v in out.items()) + "\n}\n")
