#!/usr/bin/env python3
"""Give whole made-up units (with drop-ins in several folders) to real `systemd-analyze verify` programs.

usage: unit-corpus.py <out.json> <count> <seed> <version>=<program> ...

Each answer holds the lines of each file with a remark, the remarks about the unit as a whole, and a part of the state
systemd ended up with (`SYSTEMD_LOG_LEVEL=debug` makes verify print it). The units never run.
"""
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile

FOLDERS = {"/etc/systemd/system": "etc", "/run/systemd/system": "run", "/usr/lib/systemd/system": "usr"}
SHOWN = ("Description", "Type", "Restart", "RestartSec", "RestartSteps", "RestartMaxDelaySec", "User", "Environment", "DropIn Path", "WatchdogSec", "KillMode", "NotifyAccess",
         "RuntimeMaxSec", "TimeoutStartSec", "TimeoutStopSec", "RemainAfterExit", "ProtectSystem", "NoNewPrivileges", "UMask", "WorkingDirectory", "Wants", "Requires", "BindsTo", "PartOf", "After", "Before",
         "Conflicts", "Persistent", "Accuracy", "WakeSystem", "OnCalendar", "Accept", "ListenStream", "ListenDatagram", "ListenFIFO", "MemoryHigh", "MemoryMax", "TasksMax", "CPUWeight", "Unit",
         "MaxConnections", "PathExists", "PathChanged", "DirectoryNotEmpty", "MakeDirectory", "OOMPolicy", "Service State", "Command Line", "OnBootSec", "OnUnitActiveSec", "OnActiveSec", "OnStartupSec", "OnUnitInactiveSec")

UNIT = ["Description=%s", "After=network.target", "After=a.service b.service", "After=", "Wants=network-online.target", "Requires=a.service", "Requires=a.service bad", "BindsTo=b.service", "PartOf=a.service", "Before=c.service",
        "Conflicts=d.service", "StartLimitIntervalSec=30", "StartLimitBurst=3", "SuccessAction=none", "SuccessAction=exit", "Documentation=man:x(8)", "Descripton=x", "Restart=always", "X-Mine=1", "DefaultDependencies=no", "Wants=%N.socket", "After=a.service # why"]
SERVICE = ["Type=simple", "Type=exec", "Type=oneshot", "Type=notify", "Type=forking", "Type=dbus", "Type=idle", "Type=notify-reload", "Type=Simple", "ExecStart=/bin/true %s", "ExecStart=/bin/true %s", "ExecStart=/bin/true %s", "ExecStart=", "ExecStart=true",
           "ExecStart=bin/true", "ExecStartPre=/bin/true", "ExecStartPost=/bin/true", "ExecStop=/bin/true", "ExecReload=/bin/kill -HUP $MAINPID", "ExecStart=/bin/true one ; /bin/true two", "ExecStart=/bin/true \"a b\" 'c d' e\\x41",
           "ExecStart=/bin/true a \\\n    b \\\n# inside\n    c", "ExecStart=/bin/true 'open", "ExecStart=-@/bin/true name x", "Restart=always", "Restart=on-failure", "Restart=on-success", "Restart=no", "Restart=yes", "Restart=on-abnormal", "RestartSec=5", "RestartSec=200ms",
           "RestartSec=1min 30s", "RestartSec=", "RestartSteps=5", "RestartMaxDelaySec=1min", "RestartMaxDelaySec=1s", "RestartForceExitStatus=5", "RemainAfterExit=yes", "BusName=org.example.App", "PIDFile=/run/x.pid", "User=app", "User=", "User=a:b", "DynamicUser=yes",
           "WorkingDirectory=~", "WorkingDirectory=/srv", "WorkingDirectory=-/srv", "WorkingDirectory=", "Environment=A=1 B=2", "Environment=A=3", "Environment=", "Environment=\"C=x y\"", "Environment=1BAD=2", "WatchdogSec=30", "RuntimeMaxSec=1h", "RuntimeRandomizedExtraSec=5",
           "ExitType=cgroup", "KillMode=process", "KillMode=mixed", "KillMode=bad", "PAMName=login", "PrivatePIDs=yes", "LoadCredential=db:/etc/x", "SetCredential=a:b", "ProtectSystem=strict", "ProtectSystem=full", "ProtectSystem=x", "NoNewPrivileges=yes", "UMask=0077", "UMask=9",
           "MemoryHigh=512M", "MemoryMax=1G", "MemoryMax=", "MemoryMax=infinity", "TasksMax=50", "CPUWeight=200", "TimeoutStartSec=20", "TimeoutSec=15", "TimeoutStopSec=infinity", "OOMPolicy=kill", "NotifyAccess=all", "Foo=bar", "novalue", "=x", "StartLimitBurst=9",
           "OnCalendar=daily", " Type = exec ", "User=%p", "WorkingDirectory=srv", "Environment=X=%%y %p", "RemainAfterExit=on", "RemainAfterExit=maybe", "RemainAfterExit="]
TIMER = ["OnCalendar=daily", "OnCalendar=Mon 03:00", "OnCalendar=25:00", "OnCalendar=", "OnBootSec=5min", "OnBootSec=x", "OnUnitActiveSec=1h", "OnActiveSec=10", "OnStartupSec=1", "OnUnitInactiveSec=2", "OnBootSec=", "Persistent=yes", "Persistent=x", "Persistent=", "AccuracySec=1s", "AccuracySec=0",
         "RandomizedDelaySec=10min", "Unit=b.service", "Unit=c.service", "Unit=t2.timer", "Unit=", "WakeSystem=yes", "OnClockChange=yes", "OnClockChange=no", "OnTimezoneChange=yes", "User=x"]
SOCKET = ["ListenStream=8080", "ListenStream=127.0.0.1:80", "ListenStream=/run/x.sock", "ListenStream=", "ListenDatagram=514", "ListenFIFO=/run/f", "ListenStream=x", "ListenStream=99999", "Accept=yes", "Accept=no", "Accept=maybe", "MaxConnections=0", "MaxConnections=5",
          "Service=b.service", "Service=x", "SocketUser=app", "SocketMode=0660", "User=app", "FileDescriptorName=web", "ExecStartPre=/bin/true", "ExecStart=/bin/true"]
PATH = ["PathExists=/srv/x", "PathExists=srv", "PathExists=", "PathChanged=/srv/y", "PathModified=/srv/z", "DirectoryNotEmpty=/srv/d", "PathExistsGlob=/srv/*.x", "MakeDirectory=yes", "MakeDirectory=x", "Unit=b.service", "Unit=x", "TriggerLimitBurst=5", "OnBootSec=5"]
INSTALL = ["WantedBy=multi-user.target", "RequiredBy=a.service", "Alias=x.service", "Also=b.service", "WantedBy=", "Wants=x.service"]
# added by systemd itself for the slice, the journal, credentials, a private /tmp and D-Bus
IMPLIED = re.compile(r"(?:system(?:-job)?\.slice|systemd-journald\.socket|dbus\.socket|(?:-|tmp|run-credentials-.*)\.mount|systemd-tmpfiles-setup\.service)$")
OWN = {"service": ("Service", SERVICE), "timer": ("Timer", TIMER), "socket": ("Socket", SOCKET), "path": ("Path", PATH)}
FIRST = {"service": "ExecStart=/bin/true first", "timer": "OnCalendar=daily", "socket": "ListenStream=80", "path": "PathExists=/srv/a"}
NOISE = ["# comment", "; other comment", "", "   ", "[X-Mine]\nanything=here", "[Srvice]\nExecStart=/bin/x", "[Mount]\nWhat=x", "[Unit]", "  # indented", "[Install]\nWantedBy=default.target", "[Unit", "Description=lost \\\n\n[Service]"]


def body(rng, kind, words, main):
    section, pool = OWN[kind]
    parts = []
    fill = lambda text: text.replace("%s", rng.choice(words)) if "%s" in text else text
    if main or rng.random() < .3:
        parts.append("[Unit]\n" + "\n".join(fill(rng.choice(UNIT)) for _ in range(rng.randint(0, 5))))
    amount = rng.choice([1, 2, 3, 4, 6, 9]) if main else rng.randint(1, 4)
    lines = [fill(rng.choice(pool)) for _ in range(amount)]
    if main and rng.random() < .8:
        lines.insert(rng.randint(0, len(lines)), FIRST[kind])
    parts.append(f"[{section}]\n" + "\n".join(lines))
    if rng.random() < .3:
        parts.append("[Install]\n" + rng.choice(INSTALL))
    if rng.random() < .25:
        parts.insert(rng.randint(0, len(parts)), rng.choice(NOISE))
    end = rng.choice(["\n", "\n", "\n", "\r\n"])
    text = rng.choice(["\n", "\n\n"]).join(parts).replace("\n", end)
    if rng.random() < .04:
        text = "\ufeff" + text
    return text + rng.choice([end, end, ""])


def case(rng):
    kind = rng.choice(["service", "service", "service", "timer", "socket", "path"])
    name = rng.choice(["t", "t", "web-api-one", "job@a-b"]) + "." + kind
    words = ["one", "two", "%p", "%i", "%n", "$HOME", "a%%b", "x=y"]
    files = {}
    main = rng.choice(list(FOLDERS))
    real = name if name != "job@a-b." + kind or rng.random() < .4 else "job@." + kind
    files[f"{main}/{real}"] = body(rng, kind, words, True)
    if rng.random() < .1:
        files[f"{rng.choice(list(FOLDERS))}/{real}"] = body(rng, kind, words, True)
    places = [name, name, kind] + (["web-api-." + kind, "web-." + kind] if name.startswith("web") else []) + (["job@." + kind] if name.startswith("job@a") else [])
    for _ in range(rng.choice([0, 0, 1, 1, 2, 3, 4])):
        path = f"{rng.choice(list(FOLDERS))}/{rng.choice(places)}.d/{rng.choice(['10-a.conf', '20-b.conf', 'override.conf', '9.conf', 'B.conf'])}"
        files[path] = body(rng, kind, words, False)
    return {"name": name, "files": files}


def ask(program, folder, row):
    for short in FOLDERS.values():
        shutil.rmtree(os.path.join(folder, short), ignore_errors=True)
        os.mkdir(os.path.join(folder, short))
    place = lambda path: next(os.path.join(folder, short) + path[len(long):] for long, short in FOLDERS.items() if path.startswith(long + "/"))
    for path, text in row["files"].items():
        os.makedirs(os.path.dirname(place(path)), exist_ok=True)
        with open(place(path), "w", encoding="utf-8", newline="") as stream:
            stream.write(text)
    for extra in ("t", "b", "web-api-one", "job@", "sysinit", "basic", "shutdown"):
        kind = "service" if extra in ("t", "b", "web-api-one", "job@") else "target"
        if not any(path.endswith(f"/{extra}.{kind}") for path in row["files"]):
            with open(os.path.join(folder, "usr", f"{extra}.{kind}"), "w") as stream:
                stream.write("[Service]\nExecStart=/bin/true\n" if kind == "service" else "[Unit]\nDescription=x\n")
    env = {"SYSTEMD_UNIT_PATH": ":".join(os.path.join(folder, short) for short in FOLDERS.values()), "SYSTEMD_COLORS": "0", "LANG": "C.UTF-8", "PATH": "/usr/bin:/bin", "SYSTEMD_LOG_TARGET": "console", "HOME": "/root", "USER": "root"}
    run = lambda level: subprocess.run([program, "verify", "--man=no", row["name"]], env={**env, "SYSTEMD_LOG_LEVEL": level}, capture_output=True, text=True, timeout=30)
    done = run("info")
    back = lambda text: re.sub("|".join(re.escape(os.path.join(folder, short) + "/") for short in FOLDERS.values()), lambda found: next(long for long, short in FOLDERS.items() if found[0] == os.path.join(folder, short) + "/") + "/", text)
    lines, rest = {}, []
    for message in done.stderr.splitlines():
        message = back(message)
        found = re.match(r"(/[^:]+):(\d+): (.*)", message)
        if found:
            if int(found[2]) not in lines.setdefault(found[1], []):
                lines[found[1]].append(int(found[2]))
        elif message.startswith(row["name"] + ": ") and "Failed to create" not in message:
            rest.append(message[len(row["name"]) + 2:])
        elif "Unit " + row["name"] in message:
            rest.append(message)
    state = {}
    inside = False
    for line in run("debug").stdout.splitlines():
        if re.match(r"\t(?:→|->) Unit ", line):
            inside = line.endswith(f" {row['name']}:")
        found = re.match(r"\t\t+([A-Z][A-Za-z ]*): (.*)", line)
        if inside and found and found[1] in SHOWN:
            value = back(found[2])
            if found[1] in ("Wants", "Requires", "After", "Before", "Conflicts", "BindsTo", "PartOf"):
                if "origin-file" not in value:
                    continue
                value = value.split(" (")[0]
                if IMPLIED.match(value):
                    continue
            state.setdefault(found[1], []).append(value)
    for key in ("Wants", "Requires", "After", "Before", "Conflicts", "BindsTo", "PartOf"):
        if key in state:
            state[key].sort()
    return {"lines": lines, "rest": rest, "state": state}


def main():
    out, count, seed, *programs = sys.argv[1:]
    programs = [item.split("=", 1) for item in programs]
    rng = random.Random(int(seed))
    rows = []
    with tempfile.TemporaryDirectory() as folder:
        for _ in range(int(count)):
            row = case(rng)
            answers = {}
            for name, program in programs:
                answers.setdefault(json.dumps(ask(program, folder, row), sort_keys=True), []).append(name)
            row["said"] = {"+".join(names): json.loads(key) for key, names in answers.items()}
            rows.append(row)
    said = {name: subprocess.run([program, "--version"], capture_output=True, text=True).stdout.split("\n")[0] for name, program in programs}
    with open(out, "w", encoding="utf-8") as stream:
        stream.write('{"tool": "systemd-analyze verify --man=no",\n "versions": ' + json.dumps(said) + ',\n "cases": [\n')
        stream.write(",\n".join(json.dumps(row, separators=(",", ":"), ensure_ascii=False) for row in rows) + "\n]}\n")
    print(len(rows), "units", os.path.getsize(out), "bytes")


main()
