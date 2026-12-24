#!/usr/bin/env python3
"""Ask real `systemd-analyze security --offline=true` programs about made-up services and write a fixture.

usage: security-corpus.py <out.json> <count> <seed> <version>=<program> ...

Every service is one file. The answer of a version is the overall exposure, its level, and for every row that is
not fully closed the exposure the program prints ("" = the row does not count). The services never run.
"""
import json
import os
import random
import re
import subprocess
import sys
import tempfile

BOOLS = ["PrivateDevices", "PrivateMounts", "PrivateNetwork", "PrivateTmp", "PrivateUsers", "ProtectControlGroups", "ProtectKernelModules", "ProtectKernelTunables", "ProtectKernelLogs", "ProtectClock",
         "ProtectHostname", "LockPersonality", "MemoryDenyWriteExecute", "NoNewPrivileges", "RemoveIPC", "RestrictRealtime", "RestrictSUIDSGID", "DynamicUser", "Delegate"]
CAPS = ["CAP_NET_BIND_SERVICE", "CAP_CHOWN CAP_KILL", "CAP_SYS_ADMIN", "CAP_SYS_TIME CAP_SYS_NICE", "CAP_FOO", "CAP_DAC_OVERRIDE CAP_SETUID", "CAP_BPF CAP_MKNOD", "CAP_SYS_PTRACE cap_syslog", "CAP_WAKE_ALARM CAP_LEASE CAP_IPC_LOCK", "CAP_NET_RAW,CAP_NET_ADMIN", ""]
CALLS = ["@system-service", "~@privileged @resources", "~@mount", "@basic-io @file-system", "~@swap @reboot @obsolete", "~@clock @cpu-emulation @debug @module @mount @obsolete @privileged @raw-io @reboot @resources @swap", "@system-service:EPERM", "~@mount:EPERM",
         "", "read write", "~chown:kill", "ptrace", "~ptrace", "@known", "@raw-io", "~@known", "swapon @system-service", "@foo", "~", "mount", "~@resources:EPERM", "@default", "@sandbox", "~@default", "clock_settime", "umount2 reboot", "~kexec_load:0", "@file-system"]
OTHER = {
    "User": ["app", "root", "0", "nobody", "", "1000", "%p", "a:b"], "SupplementaryGroups": ["adm", "adm ssl-cert", ""], "ProtectHome": ["yes", "no", "read-only", "tmpfs", "x", "1"], "ProtectSystem": ["yes", "no", "full", "strict", "x", "", "on"],
    "RootDirectory": ["/srv/root", "/", "", "/./"], "RootImage": ["/srv/x.raw"], "CapabilityBoundingSet": CAPS + ["~" + item for item in CAPS], "AmbientCapabilities": CAPS[:6] + ["", "~CAP_SYS_ADMIN"], "UMask": ["0077", "0027", "0022", "0007", "0002", "0000", "077", "0137"],
    "KeyringMode": ["private", "shared", "inherit"], "ProtectProc": ["invisible", "ptraceable", "noaccess", "default"], "ProcSubset": ["pid", "all"], "NotifyAccess": ["all", "main", "none", "exec"], "Type": ["simple", "notify", "exec"], "WatchdogSec": ["30"],
    "RestrictNamespaces": ["yes", "no", "user", "~user", "net mnt", "~net uts", "", "user foo", "~cgroup ipc pid"], "RestrictAddressFamilies": ["AF_INET AF_INET6", "AF_UNIX", "AF_UNIX AF_INET AF_INET6", "none", "~AF_PACKET", "~AF_INET", "", "AF_NETLINK", "~AF_NETLINK AF_UNIX", "AF_BLUETOOTH",
                                "~AF_BLUETOOTH", "AF_PACKET", "inet", "AF_LOCAL", "~AF_INET AF_INET6", "none foo"],
    "SystemCallArchitectures": ["native", "native x86", "x86-64", "", "foo"], "SystemCallFilter": CALLS, "IPAddressDeny": ["any", "0.0.0.0/0 ::/0", "0.0.0.0/0", "", "10.0.0.0/8", "::/0", "multicast"], "IPAddressAllow": ["localhost", "127.0.0.1", "::1", "10.0.0.0/8", "any", "", "link-local", "127.0.0.0/8 ::1/128", "127.0.0.53 192.168.0.0/16"],
    "DevicePolicy": ["closed", "strict", "auto", ""], "DeviceAllow": ["/dev/null rw", "char-tty rw", "", "/dev/net/tun"], "Delegate": ["cpu", "", "yes", "no"], "ProtectControlGroups": ["yes", "private", "strict"], "PrivateUsers": ["self", "identity", "yes"], "PrivateTmp": ["connected", "disconnected"],
    "LoadCredentialEncrypted": ["db:/etc/x"], "LoadCredential": ["db:/etc/x"], "PrivatePIDs": ["yes"], "SystemCallErrorNumber": ["EPERM"], "ProtectHostname": ["yes", "private"], "MountImages": ["/a:/b"], "IPIngressFilterPath": ["/sys/fs/bpf/x"], "RestrictFileSystems": ["ext4"],
    "ReadWritePaths": ["/srv"], "StateDirectory": ["app"], "PrivateIPC": ["yes"], "SecureBits": ["noroot"], "RestrictSUIDSGID": ["yes"], "RestrictRealtime": ["yes"],
}
HARD = """NoNewPrivileges=yes ProtectSystem=strict ProtectHome=yes PrivateTmp=yes PrivateDevices=yes ProtectKernelTunables=yes ProtectKernelModules=yes ProtectKernelLogs=yes ProtectControlGroups=yes ProtectClock=yes ProtectHostname=yes
RestrictSUIDSGID=yes RestrictRealtime=yes RestrictNamespaces=yes LockPersonality=yes MemoryDenyWriteExecute=yes RemoveIPC=yes PrivateUsers=yes PrivateMounts=yes ProtectProc=invisible ProcSubset=pid UMask=0077 SystemCallArchitectures=native
CapabilityBoundingSet= IPAddressDeny=any DynamicUser=yes KeyringMode=private PrivateNetwork=yes RestrictAddressFamilies=none SystemCallFilter=@system-service SystemCallFilter=~@privileged|@resources RootDirectory=/srv/r""".replace("=~@privileged|", "=~@privileged ").split("\n")


def service(rng):
    lines = []
    style = rng.random()
    if style < .35:
        hard = [item for item in " ".join(HARD).replace("@privileged @resources", "@privileged|@resources").split(" ") if item]
        lines += [item.replace("|", " ") for item in hard if rng.random() < rng.choice([.5, .8, .97])]
    for key in rng.sample(BOOLS, rng.randint(0, 8)):
        lines.append(f"{key}={rng.choice(['yes', 'yes', 'yes', 'no', 'x', 'on'])}")
    for _ in range(rng.randint(0, 9)):
        key = rng.choice(list(OTHER))
        lines.append(f"{key}={rng.choice(OTHER[key])}")
    if rng.random() < .3:
        lines += [f"SystemCallFilter={rng.choice(CALLS)}" for _ in range(rng.randint(1, 3))]
    if rng.random() < .3:
        lines += [f"CapabilityBoundingSet={rng.choice(OTHER['CapabilityBoundingSet'])}" for _ in range(rng.randint(1, 3))]
    rng.shuffle(lines)
    unit = "DefaultDependencies=no" if rng.random() < .06 else ""
    return [unit, *lines]


def ask(program, folder, lines):
    path = os.path.join(folder, "app.service")
    with open(path, "w", encoding="utf-8") as stream:
        stream.write(f"[Unit]\n{lines[0]}\n[Service]\nExecStart=/bin/true\n" + "\n".join(lines[1:]) + "\n")
    env = {"SYSTEMD_UNIT_PATH": folder, "SYSTEMD_COLORS": "0", "LANG": "C.UTF-8", "PATH": "/usr/bin:/bin", "SYSTEMD_LOG_LEVEL": "err", "HOME": "/root", "USER": "root"}
    run = lambda *more: subprocess.run([program, "security", "--offline=true", "--no-pager", *more, path], env=env, capture_output=True, text=True, timeout=30)
    plain = run()
    total = re.search(r"Overall exposure level for app\.service: (\d+\.\d) (\w+)", plain.stdout)
    if not total:
        return None
    rows = {}
    for row in json.loads(run("--json=short").stdout):
        if row["set"] is not True:
            rows[row["name"]] = row["exposure"] or ""
    return {"total": total[1] + " " + total[2], "rows": rows}


def pack(names, rows):
    """{"a": "0.2", "b": "0.2"} as "0.2=0,1"."""
    out = {}
    for index, value in sorted((names.index(name), value) for name, value in rows.items()):
        out.setdefault(value, []).append(str(index))
    return " ".join(value + "=" + ",".join(found) for value, found in sorted(out.items()))


def main():
    out, count, seed, *programs = sys.argv[1:]
    programs = [item.split("=", 1) for item in programs]
    rng = random.Random(int(seed))
    names, cases = [], []
    with tempfile.TemporaryDirectory() as folder:
        fixed = [["", ""], ["", *" ".join(HARD).replace("@privileged @resources", "@privileged|@resources").replace("|", "\0").split(" ")]]
        fixed[1] = [item.replace("\0", " ") for item in fixed[1]]
        for index in range(int(count)):
            lines = fixed[index] if index < len(fixed) else service(rng)
            said = {}
            for version, program in programs:
                answer = ask(program, folder, lines)
                if answer:
                    names += [name for name in answer["rows"] if name not in names]
                    answer = [answer["total"], pack(names, answer["rows"])]
                said.setdefault(json.dumps(answer), []).append(version)
            cases.append({"lines": lines, "said": {"+".join(versions): json.loads(key) for key, versions in said.items()}})
    versions = {name: subprocess.run([program, "--version"], capture_output=True, text=True).stdout.split("\n")[0] for name, program in programs}
    with open(out, "w", encoding="utf-8") as stream:
        stream.write('{"tool": "systemd-analyze security --offline=true",\n "versions": ' + json.dumps(versions) + ',\n "rows": ' + json.dumps(names) + ',\n "cases": [\n')
        stream.write(",\n".join(json.dumps(case, separators=(",", ":"), ensure_ascii=False) for case in cases) + "\n]}\n")
    print(len(cases), "services", os.path.getsize(out), "bytes")


main()
