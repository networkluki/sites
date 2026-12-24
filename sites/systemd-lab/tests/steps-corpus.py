"""Runs the commands of the hardening bench, word for word, on a real systemd with data folders that are there before.

usage: python3 -I steps-corpus.py <plans.json> <out.json> <empty folder> <version>=<systemd>:<systemd-executor or nothing>:<folder with systemctl and systemd-analyze> ...

Every version runs as PID 1 of its own PID, mount, network, UTS, IPC and cgroup namespace, on top of an overlay that is thrown
away, so the computer itself is not changed. Needs root and a cgroup2 file system. Each case runs twice: with the data on an
overlay, and on a tmpfs, where systemd 257 and later can use ID-mapped mounts. Every unit names a manual page. On the overlay
there is no man(1), as on many servers, and on the tmpfs there is one that does not find the page. The program of the service is a small script
that writes in the data folder. On the tmpfs the drop-in is put in place by hand, as systemd 252 and older need it. Afterwards
it looks at what the folder settings, DynamicUser= and the lists of a drop-in do to what was there. The result is steps.json.
"""
import grp
import hashlib
import json
import os
import pty
import pwd
import shutil
import subprocess
import sys
import time

CGROUPS = "/sys/fs/cgroup/unified"
UNITS = "/lab/units"
QUIET = "[Unit]\nDefaultDependencies=no\n"
MANUAL = "Documentation=man:nobody-has-this(8)"
ENV = {"PATH": "/lab/bin:/usr/sbin:/usr/bin:/sbin:/bin", "SYSTEMD_PAGER": "cat", "SYSTEMD_EDITOR": "/lab/editor", "SYSTEMD_COLORS": "0", "TERM": "dumb", "HOME": "/root", "LC_ALL": "C.UTF-8"}


def put(path, text, mode=0o644, owner=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as stream:
        stream.write(text)
    if owner is not None:
        os.chown(path, owner, owner)
    os.chmod(path, mode)


# ---------- inside: the commands

def shell(text):
    """Runs a block as it is pasted, in a terminal: systemctl edit wants one. Gives the exit status and the output."""
    pid, terminal = pty.fork()
    if pid == 0:
        os.execve("/bin/bash", ["bash", "-c", text], ENV)
    out = b""
    while True:
        try:
            part = os.read(terminal, 65536)
        except OSError:
            break
        if not part:
            break
        out += part
    status = os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1])
    os.close(terminal)
    return status, out.decode(errors="replace").replace("\r", "")


def quiet(*command):
    return subprocess.run(command, env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False).returncode


def named(uid, table):
    if 61184 <= uid <= 65519:
        return "dynamic"
    try:
        return table(uid)[0]
    except KeyError:
        return str(uid)


def tree(folder):
    """Everything in a folder: owner, group, mode and contents."""
    found = {}
    if not os.path.isdir(folder):
        return found
    for path, _, files in os.walk(os.path.realpath(folder)):
        for item in [path, *(os.path.join(path, name) for name in files)]:
            info = os.lstat(item)
            with open(item, "rb") if os.path.isfile(item) else open(os.devnull, "rb") as stream:
                text = hashlib.sha256(stream.read()).hexdigest()[:8]
            names = os.listxattr(item)
            acl = "".join(mark for mark, name in (("+", "system.posix_acl_access"), ("c", "security.capability"), ("u", "user.note")) if name in names)
            found[os.path.relpath(item, os.path.realpath(folder))] = f"{named(info.st_uid, pwd.getpwuid)}:{named(info.st_gid, grp.getgrgid)}:{info.st_mode & 0o7777:o}{acl}:{text}"
    return found


def facts(folder):
    now = tree(folder)
    if not now:
        return None
    return {"folder": now["."].rsplit(":", 1)[0], "owners": sorted({text.split(":")[0] for text in now.values()}), "link": os.readlink(folder) if os.path.islink(folder) else None,
            "others": quiet("setpriv", "--reuid=1234", "--regid=1234", "--clear-groups", "ls", folder) == 0, "web": quiet("setpriv", "--reuid=33", "--regid=33", "--clear-groups", "ls", folder) == 0}


def service(unit):
    shown = subprocess.run(["systemctl", "show", unit, "-p", "ActiveState,Result,ExecMainStatus"], env=ENV, capture_output=True, text=True, check=False).stdout
    values = dict(line.split("=", 1) for line in shown.split())
    return f"{values.get('ActiveState')} {values.get('Result')} {values.get('ExecMainStatus')}"


def running(unit):
    """The main process, to see whether a command has stopped or restarted the service."""
    return subprocess.run(["systemctl", "show", unit, "-p", "MainPID", "--value"], env=ENV, capture_output=True, text=True, check=False).stdout.strip()


def says(name, wait=True):
    """What the program of the service managed to do in its last run: it writes "end" when it has tried everything."""
    path, text = f"/lab/said/{name}", []
    for _ in range(60 if wait else 1):
        if os.path.exists(path):
            with open(path, encoding="utf-8") as stream:
                text = stream.read().split()
        if "end" in text:
            break
        time.sleep(0.05)
    quiet("rm", "-f", path)
    return sorted(set(text) - {"end"})


def one_case(case, by_hand):
    name, unit = case["name"], f"{case['name']}.service"
    place, before = f"/var/lib/{name}", case["before"]
    steps = {step["id"]: "\n".join(step["commands"]) for step in case["steps"]}
    for path in (f"/root/{name}-before.txt", f"/root/{name}-data.tar.gz", "/etc/systemd/system"):
        if os.path.isdir(path):
            shutil.rmtree(path)
        elif os.path.exists(path):
            os.unlink(path)
    os.makedirs("/etc/systemd/system")
    if case["account"] != "www-data":
        quiet("userdel", case["account"])
        if before and before.get("account"):
            quiet("useradd", "--system", "--uid", "777", "--comment", "somebody else", case["account"])
    for path in (place, f"/var/lib/private/{name}", f"{place}-after", f"/var/lib/private/{name}-after", "/srv/disk"):
        if os.path.islink(path):
            os.unlink(path)
        elif os.path.isdir(path):
            shutil.rmtree(path)
    if before:
        real, owner = "/srv/disk" if before.get("link") else place, pwd.getpwnam(before["owner"]).pw_uid
        os.mkdir(real)
        put(f"{real}/orders", "orders\n", 0o640, owner)
        os.mkdir(f"{real}/up")
        put(f"{real}/up/picture", "picture\n", 0o644, owner)
        if before.get("mixed"):
            put(f"{real}/up/visitor", "visitor\n", 0o600, 1234)
            put(f"{real}/tool", "tool\n", 0o4755, 0)
            # a program that may open raw sockets, and a note
            put(f"{real}/ping", "ping\n", 0o755, 0)
            os.setxattr(f"{real}/ping", "security.capability", bytes.fromhex("0100000200200000000000000000000000000000"))
            os.setxattr(f"{real}/up/visitor", "user.note", b"note")
            # an access list: user 1234 may read
            os.setxattr(f"{real}/orders", "system.posix_acl_access", bytes.fromhex("0200000001000600ffffffff02000400d204000004000400ffffffff10000400ffffffff20000000ffffffff"))
        for path in (real, f"{real}/up"):
            os.chown(path, owner, owner)
            os.chmod(path, int(before["mode"], 8))
        if before.get("link"):
            os.symlink(real, place)
    lines = f"[Unit]\nDescription=x\nDefaultDependencies=no\n{MANUAL}\n[Service]\nType={'oneshot' if case['job'] else 'exec'}\nExecStart=/lab/program {name} {place} {case['worker'] or '-'} {'job' if case['job'] else 'stay'}\nStandardOutput=append:/lab/said/{name}\nStandardError=null\n"
    put(f"/etc/systemd/system/{unit}", lines)
    put("/lab/dropin", case["dropin"])
    quiet("systemctl", "daemon-reload")
    if not case["job"]:
        quiet("systemctl", "start", unit)
    says(name, not case["job"])
    old, seen = tree(place), {"before": facts(place)}
    taken = [key for key in steps if key.startswith("data")]
    out = {"refused": []}
    os.makedirs("/etc/polkit-1/rules.d", exist_ok=True)
    for path in os.listdir("/etc/polkit-1/rules.d"):
        os.unlink(f"/etc/polkit-1/rules.d/{path}")
    for key in ["base", "look", *[key for key in ("account", "dynamic", "linger", "rootHome", "folder") if key in steps], *taken, "editOld" if by_hand else "edit", "use" if "use" in steps else "useJob"]:
        status, text = shell(steps[key])
        out[key] = status
        if key == "look" and taken and before:
            seen["record"] = text.split("\n")[0]
        if key in taken and before:
            seen["counted"] = [" ".join(line.split()) for line in text.strip().split("\n")][-4:]
        if key == "linger":
            seen["rule"] = [[path, f"{os.stat(f'/etc/polkit-1/rules.d/{path}').st_mode & 0o777:o}"] for path in os.listdir("/etc/polkit-1/rules.d")]
        if key == "account":
            seen["account"] = text.strip().split("\n")[0]
    seen["after"], seen["service"], seen["wrote"] = facts(place), service(unit), says(name)
    # something new, written by whoever owns the folder now
    if seen["after"]:
        info = os.stat(place)
        put(f"{place}/later", "later\n", 0o600)
        os.chown(f"{place}/later", info.st_uid, info.st_gid)
    # the same commands once more, now that everything has changed: the copies have to stay as they are
    kept = {}
    for path in (f"/root/{name}-before.txt", f"/root/{name}-data.tar.gz"):
        if os.path.exists(path):
            with open(path, "rb") as stream:
                kept[path] = (f"{os.stat(path).st_mode & 0o777:o}", hashlib.sha256(stream.read()).hexdigest())
    seen["copies"] = {path.removeprefix(f"/root/{name}-"): mode for path, (mode, _) in kept.items()}
    for key in ["look", *taken]:
        text = shell(steps[key].split("\n")[0])
        out["refused"].append(text[0] != 0)
    for path, (mode, digest) in kept.items():
        with open(path, "rb") as stream:
            if (f"{os.stat(path).st_mode & 0o777:o}", hashlib.sha256(stream.read()).hexdigest()) != (mode, digest):
                out["refused"].append("changed")
    says(name, False)
    out["undo"] = shell(steps["undo" if case["back"] == "undoCopy" else "undoOne"])[0]
    seen["undone"], seen["undoneService"] = facts(place), service(unit)
    if case["back"] and not before:
        # there was no folder: there is nothing to give back, and the service must not be stopped for it
        old = running(unit)
        shell(steps[case["back"]])
        seen["back"], seen["backService"], seen["untouched"] = facts(place), service(unit), running(unit) == old
    elif case["back"]:
        quiet("systemctl", "stop", unit)
        says(name, False)
        out["back"], _ = shell(steps[case["back"]])
        seen["back"], seen["backService"], seen["backWrote"] = facts(place), service(unit), says(name, not case["job"])
        again = tree(place)
        seen["same"] = {path: again.get(path, "").rsplit(":", 1)[0] == text.rsplit(":", 1)[0] for path, text in old.items()}
        seen["same"] = all(seen["same"].values())
        aside = f"/var/lib/private/{name}-after" if case["after"]["moved"] else f"{place}-after"
        seen["newer"] = "live" if "later" in again else "aside" if "later" in tree(aside) else "lost"
        # and once more: it must not lose anything
        kept_now, kept_aside = again, tree(aside)
        old = running(unit)
        shell(steps[case["back"]])
        seen["againService"], seen["untouched"] = service(unit), running(unit) == old
        out["backAgain"] = all(path in tree(place) for path in kept_now) and all(path in tree(aside) for path in kept_aside)
    quiet("systemctl", "stop", unit)
    return {"exit": out, **seen}


def manual(there):
    """Whether this computer has man(1). It never finds a page."""
    for path in ("/lab/bin/man", *(f"{folder}/man" for folder in ENV["PATH"].split(":"))):
        if os.path.lexists(path):
            os.unlink(path)
    if there:
        put("/lab/bin/man", "#!/bin/sh\necho 'No manual entry' >&2\nexit 16\n", 0o755)


def one_check(lines):
    """The other lines that check a unit: exit status for a sound one that names a manual page, and whether it says anything."""
    put("/etc/systemd/system/api.service", f"[Unit]\nDefaultDependencies=no\n{MANUAL}\n[Service]\nExecStart=/bin/true\n")
    put("/etc/systemd/system/api.timer", f"[Unit]\nDefaultDependencies=no\n{MANUAL}\n[Timer]\nOnCalendar=daily\n")
    seen = {}
    for line in lines:
        status, text = shell(line)
        seen[line] = [status, "silent" if "nobody-has-this" not in text else "misses the page"]
    os.unlink("/etc/systemd/system/api.timer")
    return seen


def one_rule(command):
    """The step that writes the rule for polkit, twice, with the two programs that are sh on most servers: exit status, what it says and the file."""
    path, seen = "/etc/polkit-1/rules.d", {}
    for name in ("dash", "bash"):
        for item in os.listdir(path):
            os.unlink(f"{path}/{item}")
        os.symlink(shutil.which(name), "/lab/bin/sh")
        answers = []
        for _ in range(2):
            status, text = shell(command)
            answers.append([status, text.strip().split("\n")[-1].split(": ")[-1], tree(path)])
        seen[name] = [*(answer[:2] for answer in answers), "kept" if answers[0][2] == answers[1][2] else "changed"]
        os.unlink("/lab/bin/sh")
    return seen


def one_mistake(use):
    """Whether the command that checks and restarts leaves the service alone when a name in the drop-in is misspelled, and when it is right."""
    seen = []
    put("/etc/systemd/system/api.service", f"[Unit]\nDefaultDependencies=no\n{MANUAL}\n[Service]\nType=exec\nExecStart=/bin/sleep 9999\n")
    quiet("systemctl", "daemon-reload")
    quiet("systemctl", "start", "api.service")
    for line in ("NoNewPriviliges=yes", "NoNewPrivileges=yes"):
        put("/etc/systemd/system/api.service.d/50-hardening.conf", f"[Service]\n{line}\n")
        quiet("systemctl", "daemon-reload")
        old = running("api.service")
        status, _ = shell(use)
        seen.append([status, "left alone" if running("api.service") == old else "restarted"])
    quiet("systemctl", "stop", "api.service")
    shutil.rmtree("/etc/systemd/system/api.service.d")
    return seen


def one_folder(key, root, mode):
    """A folder of www-data with a file of user 1234, and a service without User= that names it."""
    place = f"{root}/kept"
    if os.path.isdir(place):
        shutil.rmtree(place)
    put(f"{place}/file", "x\n", 0o600, 1234)
    os.chown(place, 33, 33)
    os.chmod(place, 0o700)
    put("/etc/systemd/system/kept.service", f"[Unit]\nDefaultDependencies=no\n[Service]\nType=oneshot\nExecStart=/bin/true\n{key}=kept\n" + (f"{key}Mode={mode}\n" if mode else ""))
    quiet("systemctl", "daemon-reload")
    quiet("systemctl", "start", "kept.service")
    return " ".join(f"{path}={text.rsplit(':', 1)[0]}" for path, text in sorted(tree(place).items()))


def one_run(user):
    """A folder in /run that is there before, and what is left of it: while the service runs, and after it."""
    seen = []
    for keep in ("no", "yes"):
        if os.path.isdir("/run/kept"):
            shutil.rmtree("/run/kept")
        put("/run/kept/other", "x\n", 0o644, 1234)
        os.chown("/run/kept", 1234, 1234)
        put("/etc/systemd/system/kept.service", f"[Unit]\nDefaultDependencies=no\n[Service]\nType=oneshot\nRemainAfterExit=yes\nExecStart=/bin/true\n{user}\nRuntimeDirectory=kept\nRuntimeDirectoryPreserve={keep}\n")
        quiet("systemctl", "daemon-reload")
        quiet("systemctl", "start", "kept.service")
        during = sorted({text.split(":")[0] for text in tree("/run/kept").values()})
        quiet("systemctl", "stop", "kept.service")
        seen.append([during, sorted(tree("/run/kept"))])
    return seen


def one_account():
    """Who DynamicUser=yes runs as: without an account of that name, and with one."""
    seen = []
    quiet("userdel", "kept")
    for there in (False, True):
        if there:
            quiet("useradd", "--system", "--uid", "778", "kept")
        put("/etc/systemd/system/kept.service", "[Unit]\nDefaultDependencies=no\n[Service]\nType=oneshot\nDynamicUser=yes\nExecStart=/usr/bin/id -u\nStandardOutput=truncate:/lab/said/kept\n")
        quiet("systemctl", "daemon-reload")
        quiet("systemctl", "start", "kept.service")
        with open("/lab/said/kept", encoding="utf-8") as stream:
            uid = int(stream.read() or -1)
        seen.append(named(uid, pwd.getpwuid) if uid >= 0 else "nothing")
    quiet("userdel", "kept")
    return seen


LISTS = {"CapabilityBoundingSet": "CAP_SYS_ADMIN CAP_SYS_PTRACE CAP_CHOWN", "AmbientCapabilities": "CAP_SYS_PTRACE", "SystemCallFilter": "@mount", "SystemCallArchitectures": "x86", "RestrictAddressFamilies": "AF_PACKET", "IPAddressAllow": "192.0.2.1", "IPAddressDeny": "198.51.100.1"}


def one_list(dropin):
    """Whether the lists in a drop-in end up the same when the unit already had such lists. Gives the names of those that do not."""
    seen = []
    for own in ("", "".join(f"{key}={value}\n" for key, value in LISTS.items() if f"{key}=" in dropin)):
        put("/etc/systemd/system/kept.service", f"[Unit]\nDefaultDependencies=no\n[Service]\nType=oneshot\nExecStart=/bin/true\n{own}")
        put("/etc/systemd/system/kept.service.d/50-hardening.conf", dropin)
        quiet("systemctl", "daemon-reload")
        shown = subprocess.run(["systemctl", "show", "kept.service", "-p", ",".join(LISTS)], env=ENV, capture_output=True, text=True, check=False).stdout
        seen.append({key: " ".join(sorted(value.split())) for key, value in (line.split("=", 1) for line in shown.splitlines())})
    shutil.rmtree("/etc/systemd/system/kept.service.d")
    return sorted(key for key in LISTS if f"{key}=" in dropin and seen[0].get(key) != seen[1].get(key))


def drive():
    """Runs as a service of the systemd under test."""
    with open("/lab/plans.json", encoding="utf-8") as stream:
        plans = json.load(stream)
    plans, checks = plans["cases"], plans["checks"]
    result = {}
    for place in ("overlay", "tmpfs"):
        manual(place == "tmpfs")
        if place == "tmpfs":
            subprocess.run(["mount", "-t", "tmpfs", "-o", "mode=755", "tmpfs", "/var/lib"], check=True)
        result[place] = [one_case(case, place == "tmpfs") for case in plans]
    folders = {f"{key} {mode}".strip(): one_folder(key, root, mode) for key, root in (("StateDirectory", "/var/lib"), ("CacheDirectory", "/var/cache"), ("LogsDirectory", "/var/log"), ("ConfigurationDirectory", "/etc")) for mode in ("", "0750")}
    folders["RuntimeDirectory"] = one_run("User=www-data")
    folders["DynamicUser"] = one_account()
    # the last one shows that this computer does notice: the same line, without the option
    use = next(step["commands"][0] for step in plans[0]["steps"] if step["id"] == "use")
    folders["Rule"] = one_rule(next(step["commands"][-1] for case in plans for step in case["steps"] if step["id"] == "linger"))
    folders["Mistake"], folders["Checks"] = {}, {}
    for name, there in (("no man", False), ("a man that fails", True)):
        manual(there)
        folders["Mistake"][name] = one_mistake(use)
        folders["Mistake"][f"{name}, without --man=no"] = one_mistake(use.replace("--man=no ", ""))
        folders["Checks"][name] = one_check(checks)
        folders["Checks"][f"{name}, without --man=no"] = one_check([line.replace("--man=no ", "") for line in checks])
    lists = {case["id"]: [one_list(case["dropin"]), one_list("".join(line for line in case["dropin"].splitlines(True) if not line.endswith("=\n") or line == "CapabilityBoundingSet=\n" and case["dropin"].count("CapabilityBoundingSet=") == 1))] for case in plans}
    status, text = shell("systemctl cat nobody-has-this.timer nobody-has-this.service")
    with open("/lab/out/result", "w", encoding="utf-8") as stream:
        json.dump({"cases": result, "folders": folders, "lists": lists, "free": [status, text.strip().split("\n")[0]]}, stream)
    put("/lab/out/done", "done\n")


# ---------- inside: the throw-away computer

def inside(plans, out, base, systemd, executor, tools):
    """First process of the new PID namespace: builds the throw-away root and becomes systemd."""
    def run(*command):
        subprocess.run(command, check=True)
    run("mount", "-t", "tmpfs", "tmpfs", base)
    for folder in ("up", "work", "root"):
        os.mkdir(os.path.join(base, folder))
    root = os.path.join(base, "root")
    run("mount", "-t", "overlay", "overlay", "-o", f"lowerdir=/,upperdir={base}/up,workdir={base}/work", root)
    for folder in ("lab/units", "lab/out", "lab/bin", "lab/said", "oldroot"):
        os.makedirs(os.path.join(root, folder), exist_ok=True)
    os.chmod(f"{root}/lab/said", 0o1777)
    run("mount", "--bind", out, f"{root}/lab/out")
    shutil.copy(plans, f"{root}/lab/plans.json")
    shutil.copy(os.path.abspath(__file__), f"{root}/lab/steps.py")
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
    with open("/etc/passwd", "a", encoding="utf-8") as users, open("/etc/group", "a", encoding="utf-8") as groups:
        users.write("lab:x:1234:1234::/home/lab:/usr/sbin/nologin\n")
        groups.write("lab:x:1234:\n")
    for tool in ("systemctl", "systemd-analyze"):
        os.symlink(os.path.join(tools, tool), f"/lab/bin/{tool}")
    put("/lab/bin/sudo", '#!/bin/sh\nexec "$@"\n', 0o755)
    put("/lab/bin/sudoedit", '#!/bin/sh\nexec /lab/editor "$@"\n', 0o755)
    put("/lab/editor", '#!/bin/sh\nfor file; do :; done\ncat /lab/dropin > "$file"\n', 0o755)
    # writes as itself, or as www-data where the real program leaves the data to its workers
    put("/lab/program", """#!/bin/sh
if [ -d "$2" ]; then
	if [ "$3" = - ]; then touch "$2/new" && echo main
	elif [ "$(id -u)" = 0 ]; then setpriv --reuid=33 --regid=33 --clear-groups touch "$2/new" && echo worker
	else touch "$2/new" && echo worker; fi
fi
echo end
[ "$4" = stay ] && exec sleep 9999
exit 0
""", 0o755)
    put(f"{UNITS}/lab.service", f"{QUIET}[Service]\nType=oneshot\nExecStart={sys.executable} -I /lab/steps.py --drive\nTimeoutStartSec=500\nStandardError=file:/lab/out/errors\n")
    put(f"{UNITS}/lab.target", f"{QUIET}Wants=lab.service\n")
    env = {"container": "lab", "PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "SYSTEMD_UNIT_PATH": UNITS + ":/etc/systemd/system", "SYSTEMD_LOG_TARGET": "console", "SYSTEMD_LOG_LEVEL": "info"}
    if executor:
        env["SYSTEMD_EXECUTOR_PATH"] = executor
    log = os.open("/lab/out/log", os.O_WRONLY | os.O_CREAT | os.O_TRUNC)
    os.dup2(os.open("/dev/null", os.O_RDONLY), 0)
    os.dup2(log, 1)
    os.dup2(log, 2)
    if os.path.exists("/dev/console"):
        run("mount", "--bind", "/lab/out/log", "/dev/console")
    os.execve(systemd, [systemd, "--system", "--unit=lab.target", "--show-status=no"], env)


def main():
    if sys.argv[1] == "--drive":
        drive()
        return
    if sys.argv[1] == "--inside":
        inside(*sys.argv[2:8])
        return
    plans_path, out_path, base, *versions = sys.argv[1:]
    with open(plans_path, encoding="utf-8") as stream:
        plans = json.load(stream)["cases"]
    more = {"folders": {}, "lists": {}, "free": {}}
    for item in versions:
        version, tools = item.split("=", 1)
        systemd, executor, clients = tools.split(":")
        out, room, group = os.path.join(base, f"out-{version}"), os.path.join(base, "room"), os.path.join(CGROUPS, "systemd-lab-steps")
        for folder in (out, room, group):
            os.makedirs(folder, exist_ok=True)
        for name in os.listdir(out):
            os.unlink(os.path.join(out, name))

        def enter(place=group):
            with open(os.path.join(place, "cgroup.procs"), "w", encoding="utf-8") as stream:
                stream.write(str(os.getpid()))
        process = subprocess.Popen(["unshare", "-m", "-p", "-f", "-u", "-i", "-n", "-C", "--kill-child", "--propagation", "private", sys.executable, "-I", os.path.abspath(__file__),
                                    "--inside", os.path.abspath(plans_path), out, room, systemd, executor, clients], preexec_fn=enter)
        for _ in range(6000):
            if os.path.exists(os.path.join(out, "done")) or process.poll() is not None:
                break
            subprocess.run(["sleep", "0.1"], check=True)
        process.kill()
        process.wait()
        with open(os.path.join(out, "result"), encoding="utf-8") as stream:
            result = json.load(stream)
        for key in ("folders", "lists", "free"):
            more[key].setdefault(json.dumps(result[key]), []).append(version)
        for place, answers in result["cases"].items():
            for case, answer in zip(plans, answers):
                text = json.dumps(answer, sort_keys=True)
                case.setdefault("seen", {}).setdefault(text, []).append(f"{version} {place}")
        print(version, {place: len(answers) for place, answers in result["cases"].items()}, flush=True)
    with open(out_path, "w", encoding="utf-8") as stream:
        lines = [json.dumps({"id": case["id"], "steps": case["steps"], "seen": {", ".join(where): json.loads(text) for text, where in case["seen"].items()}}, separators=(",", ":")) for case in plans]
        rest = {key: {" ".join(where): json.loads(text) for text, where in answers.items()} for key, answers in more.items()}
        stream.write('{"cases":[\n' + ",\n".join(lines) + '\n],"folders":' + json.dumps(rest["folders"]) + ',"lists":' + json.dumps(rest["lists"]) + ',"free":' + json.dumps(rest["free"]) + "}\n")


main()
