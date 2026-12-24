#!/usr/bin/env python3
"""Runs the plans of manager-plans.mjs on a real systemd user manager and writes down what every unit did.

usage: manager-corpus.py <plans.json> <out.json> <program> <version>=<systemd>:<executor or -> ...

<program> is manager-program.c, compiled. Needs root for a mount and a cgroup namespace of its own, so that the
manager gets its own /run and its own cgroup tree and talks to nothing else on the machine. One second of a plan takes 0.2 s.
"""
import json
import os
import re
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time

SCALE = 0.2
SHORT = 250  # states that last less than this many plan milliseconds are left out
BATCH = 30
LISTS = ["Wants", "Requires", "BindsTo", "PartOf", "Conflicts", "After", "Before"]
ENOUGH = "/usr/lib/systemd/user"


def ms(value):
    return f"{value * SCALE:.0f}ms"


def write_units(folder, state, program, number, units):
    def full(name):
        return f"p{number}-{name}." + ("target" if units[name].get("kind") == "target" else "service")
    for name, unit in units.items():
        lines = ["[Unit]", f"StartLimitIntervalSec={ms(unit.get('interval', 10000))}", f"StartLimitBurst={unit.get('burst', 5)}"]
        if unit.get("kind") == "target":
            lines = ["[Unit]"]
        lines += [f"{key}={' '.join(full(other) for other in unit[key])}" for key in LISTS if unit.get(key)]
        if unit.get("kind") != "target":
            kind = unit.get("type", "simple")
            lines += ["[Service]", f"Type={kind}", f"RemainAfterExit={'yes' if unit.get('remain') else 'no'}",
                      f"ExecStart={program} {state} {full(name)} {kind} {unit.get('ready', 1000) * SCALE:.0f} {unit.get('stopTime', 500) * SCALE:.0f} "
                      f"{unit.get('fails', 0)} {unit.get('failAfter', 500) * SCALE:.0f}",
                      f"Restart={unit.get('restart', 'no')}", f"RestartSec={ms(unit.get('restartSec', 100))}", f"RestartSteps={unit.get('steps', 0)}",
                      f"TimeoutStartSec={'infinity' if kind == 'oneshot' else ms(unit.get('timeoutStart', 90000))}", f"TimeoutStopSec={ms(unit.get('timeoutStop', 90000))}"]
            if unit.get("maxDelay"):
                lines.append(f"RestartMaxDelaySec={ms(unit['maxDelay'])}")
            if unit.get("watchdog"):
                lines += [f"WatchdogSec={ms(unit['watchdog'])}", "NotifyAccess=main"]
        with open(os.path.join(folder, full(name)), "w", encoding="utf-8") as stream:
            stream.write("\n".join(lines) + "\n")
    return {full(name): name for name in units}


def listen(lines):
    os.makedirs("/run/systemd/journal", exist_ok=True)
    inbox = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
    inbox.setsockopt(socket.SOL_SOCKET, 33, 64 << 20)  # SO_RCVBUFFORCE
    inbox.bind("/run/systemd/journal/socket")

    def run():
        while True:
            data = inbox.recv(1 << 20)
            message = re.search(rb"^MESSAGE=(.*)$", data, re.M)
            unit = re.search(rb"^USER_UNIT=(.*)$", data, re.M)
            if message:
                lines.append((time.monotonic(), unit[1].decode() if unit else "", message[1].decode("utf-8", "replace")))
    threading.Thread(target=run, daemon=True).start()


def wake():
    """Timers of the manager may be up to 250 ms late unless something else wakes it."""
    out = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)
    while True:
        try:
            out.sendto(b"X_WAKE=1", "/run/user/0/systemd/notify")
        except OSError:
            pass
        time.sleep(0.006)


def begin_manager(manager, executor, write):
    """Starts a user manager in this namespace. `write(units, state)` puts the unit files in place first."""
    subprocess.run(["mount", "-t", "cgroup2", "none", "/sys/fs/cgroup"], check=True)
    subprocess.run(["mount", "-t", "tmpfs", "tmpfs", "/run"], check=True)
    for folder in ("/run/systemd/system", "/run/user/0"):
        os.makedirs(folder, mode=0o700, exist_ok=True)
    work = tempfile.mkdtemp(dir="/run")
    units, state = os.path.join(work, "units"), os.path.join(work, "state")
    os.mkdir(units)
    os.mkdir(state)
    for name in ("basic.target", "default.target", "exit.target", "paths.target", "shutdown.target", "sockets.target", "timers.target", "systemd-exit.service", "app.slice", "session.slice"):
        with open(os.path.join(ENOUGH, name), encoding="utf-8") as source, open(os.path.join(units, name), "w", encoding="utf-8") as target:
            target.write(source.read())
    write(units, state)
    env = {"PATH": os.environ["PATH"], "HOME": work, "XDG_RUNTIME_DIR": "/run/user/0", "SYSTEMD_UNIT_PATH": units, "SYSTEMD_LOG_TARGET": "journal", "SYSTEMD_LOG_LEVEL": "debug"}
    if executor != "-":
        env["SYSTEMD_EXECUTOR_PATH"] = executor
        folder = "/usr/lib/systemd/systemd-executor"
        subprocess.run(["mount", "--bind", executor, folder], check=True)
    lines = []
    listen(lines)
    process = subprocess.Popen([manager, "--user", "--log-target=journal", "--log-level=debug"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    threading.Thread(target=wake, daemon=True).start()
    ready = time.monotonic() + 10
    while time.monotonic() < ready and subprocess.run(["systemctl", "--user", "is-active", "basic.target"], env=env, capture_output=True, text=True).stdout.strip() != "active":
        time.sleep(0.1)
    return lines, env, process, state


def end_manager(env, process):
    subprocess.run(["systemctl", "--user", "exit"], env=env, capture_output=True)
    try:
        process.wait(5)
    except subprocess.TimeoutExpired:
        process.kill()


def batch(plans, length, manager, executor, program):
    """Child of `unshare -m`: runs plans side by side and prints one JSON answer for each."""
    names = {}

    def write(units, state):
        for number, plan in plans:
            for full, name in write_units(units, state, program, number, plan["units"]).items():
                names[full] = (number, name)
    lines, env, process, state = begin_manager(manager, executor, write)
    started = time.monotonic() + 0.5
    begin = {number: started + index * 0.11 for index, (number, _) in enumerate(plans)}
    todo = sorted((begin[number] + event["at"] / 1000 * SCALE, number, event["do"], event["unit"]) for number, plan in plans for event in plan["events"])
    by_name = {pair: full for full, pair in names.items()}
    signals = {"crash": signal.SIGUSR1, "kill": signal.SIGKILL, "quit": signal.SIGUSR2, "hang": signal.SIGHUP}
    for moment, number, what, unit in todo:
        time.sleep(max(0, moment - time.monotonic()))
        full = by_name[(number, unit)]
        if what in signals:
            try:
                with open(os.path.join(state, full + ".pid"), encoding="utf-8") as stream:
                    pid = int(stream.read())
                with open(f"/proc/{pid}/cmdline", "rb") as stream:
                    if full.encode() in stream.read():
                        os.kill(pid, signals[what])
            except (OSError, ValueError):
                pass
        else:
            subprocess.Popen(["systemctl", "--user", "--no-block", what, full], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(max(0, max(begin.values()) + length / 1000 * SCALE + 0.3 - time.monotonic()))
    seen = list(lines)
    end_manager(env, process)
    out = {number: {"states": {}, "restarts": {}, "limit": {}, "dependency": {}, "circle": []} for number, _ in plans}
    changes = {}
    for moment, unit, text in seen:
        for full in re.findall(r"^Job (\S+)/\w+ deleted to break ordering cycle", re.sub(r"^\S+: ", "", text)):
            if full in names:
                out[names[full][0]]["circle"].append(names[full][1])
        unit = unit or (re.match(r"\S+\.target(?= changed )", text) or [""])[0]  # 255 does not tag this line
        if unit not in names:
            continue
        number, name = names[unit]
        at = (moment - begin[number]) * 1000 / SCALE
        if at > length:
            continue
        found = re.search(r"[Cc]hanged (\S+) -> (\S+)$", text)
        if found:
            changes.setdefault((number, name), []).append((at, found[2]))
        found = re.search(r"Scheduled restart job.*restart counter is at (\d+)", text)
        if found:
            out[number]["restarts"][name] = out[number]["restarts"].get(name, []) + [int(found[1])]
        if text.endswith("Start request repeated too quickly."):
            out[number]["limit"][name] = out[number]["limit"].get(name, 0) + 1
        if re.search(r"Job \d+ \S+/start finished, result=dependency", text):
            out[number]["dependency"][name] = out[number]["dependency"].get(name, 0) + 1
    for (number, name), steps in changes.items():
        kept = []
        for index, (at, state_name) in enumerate(steps):
            until = steps[index + 1][0] if index + 1 < len(steps) else length + SHORT
            if until - at >= SHORT:
                kept.append((at, state_name))
        out[number]["states"][name] = " ".join(f"{state_name}@{at / 1000:.2f}" for at, state_name in kept)
    print(json.dumps(out))


def batch_timers(timers, commands, length, manager, executor):
    """Timers with short spans in real time, and commands from crontab lines run by a real manager."""
    def write(units, state):
        for number, timer in enumerate(timers):
            with open(os.path.join(units, f"t{number}.timer"), "w", encoding="utf-8") as stream:
                stream.write("[Timer]\nAccuracySec=1ms\n" + timer["lines"] + "\n")
            with open(os.path.join(units, f"t{number}.service"), "w", encoding="utf-8") as stream:
                stream.write(f"[Service]\nType=oneshot\nExecStart=/bin/sleep {timer['run']}\n")
        for number, command in enumerate(commands):
            with open(os.path.join(units, f"c{number}.service"), "w", encoding="utf-8") as stream:
                stream.write(f"{command['service']}\nWorkingDirectory={state}\nStandardOutput=file:{state}/c{number}.out\n")
    lines, env, process, state = begin_manager(manager, executor, write)
    started = {}
    for number in range(len(timers)):
        started[number] = time.time()
        subprocess.run(["systemctl", "--user", "start", f"t{number}.timer"], env=env, capture_output=True)
    for number in range(len(commands)):
        subprocess.run(["systemctl", "--user", "start", f"c{number}.service"], env=env, capture_output=True)
    shift = time.time() - time.monotonic()
    time.sleep(length)
    end_manager(env, process)
    ups = [moment + shift for moment, unit, text in lines if unit == "basic.target" and text.endswith("Trying to enqueue job basic.target/start/replace")]
    out = {"timers": [], "commands": []}
    for number in range(len(timers)):
        begin = next(moment + shift for moment, unit, text in lines if unit == f"t{number}.timer" and "Changed dead -> " in text)
        starts = [moment + shift for moment, unit, text in lines if unit == f"t{number}.service" and re.search(r"Changed \S+ -> start$", text)]
        out["timers"].append({"begin": round(begin, 3), "starts": [round(start - begin, 3) for start in starts if start - begin < length]})
    for number in range(len(commands)):
        try:
            with open(os.path.join(state, f"c{number}.out"), encoding="utf-8") as stream:
                out["commands"].append(stream.read())
        except OSError:
            out["commands"].append(None)
    out["up"] = round(min(moment for moment, _, _ in lines) + shift, 3)
    out["ups"] = len(ups)
    print(json.dumps(out))


def own_group():
    """A cgroup (v2) of its own for one batch; 263 refuses to run on the old hierarchy."""
    with open("/proc/self/mounts", encoding="utf-8") as stream:
        root = next(line.split()[1] for line in stream if line.split()[2] == "cgroup2")
    path = os.path.join(root, f"systemd-lab-{os.getpid()}")
    os.makedirs(path, exist_ok=True)
    return path


def drop_group(path):
    for folder, _, _ in os.walk(path, topdown=False):
        try:
            os.rmdir(folder)
        except OSError:
            pass


def run_batch(given, manager, executor, program):
    group = own_group()

    def enter():
        with open(os.path.join(group, "cgroup.procs"), "w", encoding="utf-8") as stream:
            stream.write(str(os.getpid()))
    result = subprocess.run(["unshare", "-m", "-C", "--propagation", "private", sys.executable, "-I", os.path.abspath(__file__), "--batch", manager, executor, program],
                            input=json.dumps(given), capture_output=True, text=True, preexec_fn=enter)
    time.sleep(0.3)
    drop_group(group)
    if result.returncode:
        raise SystemExit(result.stderr)
    return result.stdout


def main():
    if sys.argv[1] == "--batch":
        given = json.load(sys.stdin)
        if "timers" in given:
            batch_timers(given["timers"], given["commands"], given["length"], *sys.argv[2:4])
        else:
            batch(given["plans"], given["length"], *sys.argv[2:])
        return
    plans_path, out_path, program, *versions = sys.argv[1:]
    with open(plans_path, encoding="utf-8") as stream:
        given = json.load(stream)
    if "timers" in given:
        given["seen"] = {}
        for item in versions:
            version, tools = item.split("=", 1)
            given["seen"][version] = json.loads(run_batch({key: given[key] for key in ("timers", "commands", "length")}, *tools.split(":"), program))
        with open(out_path, "w", encoding="utf-8") as stream:
            json.dump(given, stream, separators=(",", ":"))
        print(os.path.getsize(out_path), "bytes")
        return
    answers = {}
    for item in versions:
        version, tools = item.split("=", 1)
        manager, executor = tools.split(":")
        for start in range(0, len(given["plans"]), BATCH):
            part = [[index, given["plans"][index]] for index in range(start, min(start + BATCH, len(given["plans"])))]
            stdout = run_batch({"plans": part, "length": given["length"]}, manager, executor, program)
            for number, answer in json.loads(stdout).items():
                answers.setdefault(int(number), {})[version] = {key: value for key, value in answer.items() if value}
            print(version, start + len(part), flush=True)
    out = {"tools": [item.split("=")[0] for item in versions], "length": given["length"], "cases": [{**plan, "seen": answers[index]} for index, plan in enumerate(given["plans"])]}
    with open(out_path, "w", encoding="utf-8") as stream:
        stream.write(json.dumps(out, separators=(",", ":")).replace('{"units"', '\n{"units"') + "\n")
    print(os.path.getsize(out_path), "bytes")


main()
