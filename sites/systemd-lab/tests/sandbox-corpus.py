"""Runs a test program under the settings of the hardening bench, started by a real systemd, and stores what worked.

usage: python3 -I sandbox-corpus.py <plans.json> <out.json> <probe> <extras> <empty folder> <version>=<folder> ...

<probe> is the test program. It is left out of this folder on purpose, because it holds working ways out of a sandbox. It prints
one line per try, name=0 or name=<errno>, with the names that are listed in "fields" in sandbox.json.
<extras> is a folder with libnss_systemd.so.2, dbus-broker and dbus-broker-launch from the packages of the distribution.
<folder> is /usr/lib/systemd for the installed version, or a build folder of the source made with -Dpam=enabled and
-Dpolkit=enabled: without them any account would get a systemd of its own, or none would. polkitd has to be installed. PAM
is set up as it is on this computer (Ubuntu 24.04: an account that has expired gets no systemd of its own).

Every version runs as PID 1 of its own PID, mount, network, UTS, IPC and cgroup namespace, on top of an overlay that is thrown
away, so the computer itself is not changed. Needs root, a cgroup2 file system and `systemctl` 255 or later. The result is
sandbox.json.
"""
import fcntl
import json
import os
import pwd
import shutil
import socket
import struct
import subprocess
import sys

CGROUPS = "/sys/fs/cgroup/unified"
UNITS = "/lab/units"
QUIET = "[Unit]\nDefaultDependencies=no\n"


def put(path, text, mode=0o644, owner=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as stream:
        stream.write(text)
    os.chmod(path, mode)
    if owner is not None:
        os.chown(path, owner, owner)


def address(name, value):
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        if value:
            fcntl.ioctl(sock, 0x8916, struct.pack("16sH2s4s8s", name.encode(), socket.AF_INET, b"\0\0", socket.inet_aton(value), b"\0" * 8))
        fcntl.ioctl(sock, 0x8914, struct.pack("16sH14s", name.encode(), 0x41, b"\0" * 14))  # up


def install(source, root):
    """Puts a systemd that was built from source in the place of the installed one."""
    for name in ("systemd", "systemd-executor", "systemd-logind", "systemd-user-runtime-dir"):
        shutil.copy(f"{source}/{name}", f"{root}/usr/lib/systemd/{name}")
    shutil.copy(f"{source}/pam_systemd.so", f"{root}/usr/lib/x86_64-linux-gnu/security/")
    for folder in ("core", "shared"):  # where the programs above look for them
        os.makedirs(f"{root}/usr/lib/systemd/src/{folder}")
        for name in os.listdir(f"{source}/src/{folder}"):
            if name.endswith(".so") and name.startswith("libsystemd-"):
                shutil.copy(f"{source}/src/{folder}/{name}", f"{root}/usr/lib/systemd/src/{folder}/")
    for name in ("user@.service", "user-runtime-dir@.service"):
        shutil.copy(f"{source}/units/{name}", f"{root}/usr/lib/systemd/system/")


def inside(plans_path, out, probe, extras, base, source):
    """First process of the new PID namespace: builds the throw-away root and becomes systemd."""
    def run(*command):
        subprocess.run(command, check=True)
    with open(plans_path, encoding="utf-8") as stream:
        plans = json.load(stream)
    run("mount", "-t", "tmpfs", "tmpfs", base)
    for folder in ("up", "work", "root"):
        os.mkdir(os.path.join(base, folder))
    root = os.path.join(base, "root")
    run("mount", "-t", "overlay", "overlay", "-o", f"lowerdir=/,upperdir={base}/up,workdir={base}/work,index=on,nfs_export=on", root)  # so that files have numbers, as on a disk
    for folder in ("lab/units", "lab/out", "oldroot", "srv/lab-open"):
        os.makedirs(os.path.join(root, folder), exist_ok=True)
    run("mount", "--bind", out, f"{root}/lab/out")
    run("cp", probe, f"{root}/lab/probe")
    run("cp", probe, f"{root}/lab/suid")
    probe_here = "/lab/probe"
    os.chmod(f"{root}/lab/suid", 0o4755)
    os.chmod(f"{root}/srv/lab-open", 0o1777)
    # so that other programs know the names of temporary users, as on a real computer
    run("cp", f"{extras}/libnss_systemd.so.2", f"{root}/usr/lib/x86_64-linux-gnu/")
    run("cp", f"{extras}/dbus-broker", f"{extras}/dbus-broker-launch", f"{root}/usr/bin/")
    put(f"{root}/etc/nsswitch.conf", "passwd: files systemd\ngroup: files systemd\nshadow: files systemd\ngshadow: files systemd\n")
    if source != "/usr/lib/systemd":
        install(source, root)
    run("mount", "-t", "proc", "proc", f"{root}/proc")
    run("mount", "-t", "sysfs", "sysfs", f"{root}/sys")
    run("mount", "-t", "cgroup2", "none", f"{root}/sys/fs/cgroup")
    run("mount", "--rbind", "/dev", f"{root}/dev")
    run("mount", "-t", "tmpfs", "-o", "mode=755", "tmpfs", f"{root}/run")
    os.chdir(root)
    run("pivot_root", ".", "oldroot")
    os.chroot(".")
    os.chdir("/")
    run("umount", "-l", "/oldroot")
    # a device that is safe to open: a block device number nothing answers to
    run("mount", "-t", "tmpfs", "-o", "mode=755,dev", "tmpfs", "/dev/shm")
    os.chmod("/dev/shm", 0o1777)
    disk = next((name for name in sorted(os.listdir("/sys/class/block"))), None)
    with open(f"/sys/class/block/{disk}/dev", encoding="utf-8") as stream:
        major, minor = map(int, stream.read().split(":"))
    if os.path.lexists("/dev/lab-disk"):
        os.unlink("/dev/lab-disk")
    os.mknod("/dev/lab-disk", 0o60600, os.makedev(major, minor))
    address("lo", None)
    address("lo:1", "10.9.9.9")
    # the home of root on a disk of its own, with another folder of the same disk mounted elsewhere
    os.makedirs("/srv/disk")
    run("mount", "-t", "tmpfs", "-o", "mode=755", "tmpfs", "/srv/disk")
    os.makedirs("/srv/disk/root")
    os.makedirs("/srv/disk/shared")
    run("mount", "--bind", "/srv/disk/root", "/root")
    for path in ("/usr/lib/lab-file", "/etc/lab-file"):
        put(path, "x\n")
    put("/tmp/lab-shared", "x\n")
    put("/home/lab/public", "x\n", owner=1234)
    put("/home/lab/private/diary", "x\n", 0o600, 1234)
    os.chmod("/home/lab/private", 0o700)
    put("/root/diary", "x\n", 0o600)
    for name, path in (("handle", "/root/diary"), ("handle-tmp", "/tmp/lab-shared"), ("handle-open", "/srv/lab-open")):
        with open(f"/lab/{name}", "wb") as stream:
            subprocess.run(["/lab/probe", "--handle", path], check=True, stdout=stream)
        os.chmod(f"/lab/{name}", 0o644)
    # places a service may have to write: a log, the sessions of PHP, a mail queue only a setgid program can write in, crontabs
    put("/var/log/lab.log", "x\n", 0o600)
    for folder, mode, group in (("/var/lib/php/sessions", 0o1733, 0), ("/var/spool/postfix/maildrop", 0o1730, 1235), ("/var/spool/cron/crontabs", 0o1730, 1235)):
        os.makedirs(folder, exist_ok=True)
        os.chown(folder, 0, group)
        os.chmod(folder, mode)
    for folder in ("/run/php", "/var/www/site"):
        os.makedirs(folder, exist_ok=True)
        os.chown(folder, 33, 33)
    for folder in ("/etc/alternatives", "/var/lib/dpkg/alternatives", "/run/systemd/system"):
        os.makedirs(folder, exist_ok=True)
    run("cp", probe_here, "/lab/drop")
    os.chown("/lab/drop", 0, 1235)
    os.chmod("/lab/drop", 0o2755)
    run("groupadd", "--gid", "1235", "labdrop")
    run("useradd", "--uid", "1234", "--user-group", "--no-create-home", "--home-dir", "/home/lab", "--shell", "/usr/sbin/nologin", "lab")
    for account in sorted({profile["account"] for profile in plans["profiles"].values()}):  # as makeAccount() in commands.js
        if subprocess.run(["getent", "passwd", account], stdout=subprocess.DEVNULL, check=False).returncode:
            run("useradd", "--system", "--no-create-home", "--shell", "/usr/sbin/nologin", account)
    taken = {user.pw_name: user.pw_uid for user in pwd.getpwall()}
    put("/lab/key", "secret\n", 0o600)
    put(f"{UNITS}/victim.service", f"{QUIET}[Service]\nType=exec\nUser=lab\nExecStart=/bin/sleep 9999\nExecStartPost=+/bin/sh -c 'echo $MAINPID > /lab/out/victim'\n")
    put(f"{UNITS}/serve.service", f"{QUIET}[Service]\nType=exec\nExecStart=/lab/probe --serve\n")
    put(f"{UNITS}/marker.service", f"{QUIET}StartLimitIntervalSec=0\n[Service]\nType=oneshot\nExecStart=/bin/true\n")
    # another program of the same account, outside the sandbox
    accounts = sorted({profile["account"] for profile in plans["profiles"].values()})
    for account in accounts:
        put(f"{UNITS}/twin-{account}.service", f"{QUIET}[Service]\nType=exec\nUser={account}\nExecStart=/bin/sleep 9999\nExecStartPost=+/bin/sh -c 'echo $MAINPID > /lab/out/twin-{account}'\n")
    # and one of root without any of root's power
    put(f"{UNITS}/twin-root.service", f"{QUIET}[Service]\nType=exec\nCapabilityBoundingSet=\nExecStart=/bin/sleep 9999\nExecStartPost=+/bin/sh -c 'echo $MAINPID > /lab/out/twin-root'\n")
    put(f"{UNITS}/dbus.socket", f"{QUIET}[Socket]\nListenStream=/run/dbus/system_bus_socket\n")
    put(f"{UNITS}/dbus.service", f"{QUIET}Requires=dbus.socket\nAfter=journal.service\nRequires=journal.service\n[Service]\nType=notify\nExecStart=/usr/bin/dbus-broker-launch --scope system\n")
    # the message bus wants a journal to write to
    put("/lab/journal.py", "import os, socket\nos.makedirs('/run/systemd/journal', exist_ok=True)\ns = socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM)\ns.bind('/run/systemd/journal/socket')\ns.set_inheritable(True)\nos.execvp('sleep', ['sleep', '9999'])\n")
    put(f"{UNITS}/journal.service", f"{QUIET}[Service]\nType=exec\nExecStart={sys.executable} -I /lab/journal.py\nExecStartPost=/bin/sh -c 'until [ -e /run/systemd/journal/socket ]; do sleep 0.01; done'\n")
    # what an account can turn to for a systemd of its own: logind, and polkit that gives leave
    put(f"{UNITS}/polkit.service", f"{QUIET}After=dbus.service\n[Service]\nType=dbus\nBusName=org.freedesktop.PolicyKit1\nUser=polkitd\nExecStart=/usr/lib/polkit-1/polkitd --no-debug\n")
    put(f"{UNITS}/systemd-logind.service", f"{QUIET}After=dbus.service polkit.service\n[Service]\nType=notify\nBusName=org.freedesktop.login1\nExecStartPre=/bin/mkdir -p /run/systemd/seats /run/systemd/users /run/systemd/sessions /run/systemd/inhibit /var/lib/systemd/linger /run/user\nExecStart=/usr/lib/systemd/systemd-logind\n")
    for name in ("user@.service", "user-runtime-dir@.service"):
        shutil.copy(f"/usr/lib/systemd/system/{name}", f"{UNITS}/{name}")
    for name in ("user@.service", "user-runtime-dir@.service", "user-.slice"):
        put(f"{UNITS}/{name}.d/lab.conf", QUIET)
    first = " ".join(["victim.service", "serve.service", "dbus.service", "polkit.service", "systemd-logind.service", "twin-root.service", *(f"twin-{account}.service" for account in accounts)])
    put("/lab/start.sh", '#!/bin/sh\nexec "$1" "$2" "$(cat /lab/out/victim)" "$(cat "/lab/out/twin-$3")" "$(cat /lab/out/twin-root)" "$(cat /lab/out/mounts)"\n', 0o755)
    put(f"{UNITS}/pid.service", f"{QUIET}After={first}\nRequires={first}\n[Service]\nType=oneshot\nRemainAfterExit=yes\nExecStart=/bin/sh -c 'readlink /proc/self/ns/mnt > /lab/out/mounts'\n")
    names = []
    for index, case in enumerate(plans["cases"]):
        profile = plans["profiles"][case["profile"]]
        name = f"c{index}"
        names.append(f"{name}.service")
        data = f"/var/lib/{name}"
        # the folder is there before the drop-in, closed to others, and belongs to whoever wrote in it until now
        os.makedirs(data, exist_ok=True)
        os.chown(data, taken[profile["owner"] or "root"], taken[profile["owner"] or "root"])
        os.chmod(data, 0o750 if profile["data"] else 0o755)
        lines = [line.replace(f"StateDirectory={profile['name']}", f"StateDirectory={name}").replace(profile["data"] or "\0", data) for line in case["lines"]]
        before = f"RequiresMountsFor=/tmp /var\nAfter=pid.service {names[-2] if index else ''}\n"
        extra = "LoadCredential=key:/lab/key\n" if profile["credential"] else ""
        extra += f"RuntimeDirectory={name}\n" if profile["runtime"] else ""
        put(f"{UNITS}/{name}.service", f"{QUIET}{before}[Service]\nType=oneshot\n{extra}ExecStart=/lab/start.sh /lab/probe {data} {profile['account']}\nStandardOutput=file:/lab/out/{name}\nStandardError=null\nTimeoutStartSec=20\n")
        put(f"{UNITS}/{name}.service.d/50-hardening.conf", "[Service]\n" + "\n".join(lines) + "\n")
    # afterwards: whose every folder is now, its mode, and whether www-data gets in
    put("/lab/folders.sh", '#!/bin/sh\nfor folder in /var/lib/c[0-9]*; do\n\tset -- $(stat -L -c "%U %a" "$folder")\n\t[ "$1" = UNKNOWN ] && set -- dynamic "$2"\n\tsetpriv --reuid=33 --regid=33 --clear-groups test -x "$folder/." && web=0 || web=1\n\techo "${folder##*/} owner=$1 mode=$2 web=$web"\ndone > /lab/out/folders\n/bin/sh /lab/rule.sh\necho done > /lab/out/done\n', 0o755)
    # and the polkit rule of the page: who gets a systemd of its own before it, with it, and when it is taken away again. The commands are those the page prints
    for name, user in (("fixed", "User=site"), ("temporary", "DynamicUser=yes"), ("www-data", "User=www-data")):
        put(f"{UNITS}/rule-{name}.service", f"{QUIET}[Service]\nType=oneshot\n{user}\nExecStart=/lab/start.sh /lab/probe /var/lib/c0 site\nStandardOutput=truncate:/lab/out/rule-{name}\nStandardError=null\nTimeoutStartSec=20\n")
    # what a program outside every sandbox can do: one that root's cron or systemd starts, and one of an account of its own
    for name, user in (("root", ""), ("account", "User=site\n")):
        put(f"{UNITS}/outside-{name}.service", f"{QUIET}[Service]\nType=oneshot\n{user}ExecStart=/bin/sh -c 'exec /lab/probe --outside /srv/lab-open/{name} $(cat /lab/out/victim) $(cat /lab/out/twin-site)'\n")
    put("/lab/rule.sh", 'sudo() { "$@"; }\ntry() {\n\tfor name in fixed temporary www-data; do systemctl start "rule-$name.service"; echo "$1 $name $(grep -o "linger=[0-9]*" "/lab/out/rule-$name")"; done\n'
        '\tsetpriv --reuid=1234 --regid=1234 --clear-groups loginctl enable-linger lab 2> /dev/null; echo "$1 command linger=$?"\n\tloginctl disable-linger lab\n'
        '\tloginctl enable-linger lab; echo "$1 root linger=$?"\n\tloginctl disable-linger lab\n}\n'
        'for name in root account; do systemctl start "outside-$name.service"; sed -n "s/^row-/$name /p" "/srv/lab-open/$name"; done > /lab/out/outside\n'
        f'exec > /lab/out/rule 2> /lab/out/rule-errors\ntry before\n{plans["rule"]["on"]}\nsleep 1\ntry with\n{plans["rule"]["off"]}\nsleep 1\ntry after\n')
    put(f"{UNITS}/done.service", f"{QUIET}After={names[-1]}\n[Service]\nType=oneshot\nExecStart=/lab/folders.sh\nTimeoutStartSec=200\n")
    put(f"{UNITS}/lab.target", f"{QUIET}Wants=pid.service done.service {' '.join(names)}\n")
    env = {"container": "lab", "PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "SYSTEMD_UNIT_PATH": UNITS, "SYSTEMD_LOG_TARGET": "console", "SYSTEMD_LOG_LEVEL": "info"}
    log = os.open("/lab/out/log", os.O_WRONLY | os.O_CREAT | os.O_TRUNC)
    os.dup2(os.open("/dev/null", os.O_RDONLY), 0)
    os.dup2(log, 1)
    os.dup2(log, 2)
    if os.path.exists("/dev/console"):
        run("mount", "--bind", "/lab/out/log", "/dev/console")
    run("mount", "--make-rshared", "/")  # systemd does this itself outside a container; credentials need it
    os.execve("/usr/lib/systemd/systemd", ["/usr/lib/systemd/systemd", "--system", "--unit=lab.target", "--show-status=no"], env)


def write(plans, rules, outside, out_path):
    """One line per case: the values in the order of `fields`, once for all versions with the same answer."""
    fields = [item.split("=")[0] for item in next(iter(plans["cases"][0]["seen"].values())).split()]
    lines = []
    for case in plans["cases"]:
        answers = {}
        for version, text in case["seen"].items():
            found = dict(item.split("=") for item in text.split())
            answers.setdefault(",".join(found[field] for field in fields), []).append(version)
        lines.append(json.dumps({"profile": case["profile"], "choices": case["choices"], "seen": {" ".join(versions): values for values, versions in answers.items()}}, separators=(",", ":")))
    with open(out_path, "w", encoding="utf-8") as stream:
        stream.write('{"fields":' + json.dumps(fields) + ',"rule":' + json.dumps(rules) + ',"outside":' + json.dumps(outside) + ',"cases":[\n' + ",\n".join(lines) + "\n]}\n")


def main():
    if sys.argv[1] == "--inside":
        inside(*sys.argv[2:8])
        return
    plans_path, out_path, probe, extras, base, *versions = sys.argv[1:]
    with open(plans_path, encoding="utf-8") as stream:
        plans = json.load(stream)
    rules, outside = {}, {}
    for item in versions:
        version, source = item.split("=", 1)
        out = os.path.join(base, f"out-{version}")
        os.makedirs(out, exist_ok=True)
        for name in os.listdir(out):
            os.unlink(os.path.join(out, name))
        room = os.path.join(base, "room")
        os.makedirs(room, exist_ok=True)
        group = os.path.join(CGROUPS, "systemd-lab-box")
        os.makedirs(group, exist_ok=True)

        def enter(place=group):
            with open(os.path.join(place, "cgroup.procs"), "w", encoding="utf-8") as stream:
                stream.write(str(os.getpid()))
        process = subprocess.Popen(["unshare", "-m", "-p", "-f", "-u", "-i", "-n", "-C", "--kill-child", "--propagation", "private", sys.executable, "-I", os.path.abspath(__file__),
                                    "--inside", os.path.abspath(plans_path), out, os.path.abspath(probe), os.path.abspath(extras), room, source.rstrip("/")], preexec_fn=enter)
        for _ in range(20000):
            if os.path.exists(os.path.join(out, "done")) or process.poll() is not None:
                break
            subprocess.run(["sleep", "0.1"], check=True)
        process.kill()
        process.wait()
        failed = 0
        rules[version] = {}
        with open(os.path.join(out, "rule"), encoding="utf-8") as stream:
            for line in stream:
                when, who, answer = line.split()
                rules[version].setdefault(who, {})[when] = int(answer.removeprefix("linger="))
        outside[version] = {}
        with open(os.path.join(out, "outside"), encoding="utf-8") as stream:
            for line in stream:
                who, row, answer = line.replace("=", " ").split()
                outside[version].setdefault(who, {})[row] = int(answer)
        with open(os.path.join(out, "folders"), encoding="utf-8") as stream:
            folders = dict(line.strip().split(" ", 1) for line in stream)
        for index, case in enumerate(plans["cases"]):
            try:
                with open(os.path.join(out, f"c{index}"), encoding="utf-8") as stream:
                    text = " ".join(stream.read().split())
            except OSError:
                text = ""
            if not text.endswith("end=0"):
                failed += 1
            case.setdefault("seen", {})[version] = f"{text.removesuffix(' end=0')} {folders[f'c{index}']}"
        print(version, len(plans["cases"]), "cases,", failed, "without a full answer", flush=True)
    write(plans, rules, outside, out_path)


main()
