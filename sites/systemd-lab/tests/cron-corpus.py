"""Asks a real cron what the commands of timer-plans.mjs print, and writes the answers into the plans as `wanted`.

usage: python3 -I cron-corpus.py <plans.json> <unpacked cron package> <empty folder>

cron -f runs until the next full minute, with every line due every minute, in PID, mount and network namespaces of its own on top of an
overlay that is thrown away, so the computer itself is not changed. Needs root. Afterwards manager-corpus.py lets systemd run
the converted commands.
"""
import json
import os
import shutil
import subprocess
import sys
import time

WAIT = 6


def inside(plans_path, package, base, out):
    def run(*command):
        subprocess.run(command, check=True)
    with open(plans_path, encoding="utf-8") as stream:
        commands = json.load(stream)["commands"]
    run("mount", "-t", "tmpfs", "tmpfs", base)
    for folder in ("up", "work", "root"):
        os.mkdir(os.path.join(base, folder))
    root = os.path.join(base, "root")
    run("mount", "-t", "overlay", "overlay", "-o", f"lowerdir=/,upperdir={base}/up,workdir={base}/work", root)
    for folder in ("lab/out", "etc/cron.d", "var/spool/cron/crontabs", "oldroot"):
        os.makedirs(os.path.join(root, folder), exist_ok=True)
    for name in os.listdir(os.path.join(root, "etc/cron.d")):
        os.rename(os.path.join(root, "etc/cron.d", name), os.path.join(root, "lab", name))
    run("mount", "--bind", out, f"{root}/lab/out")
    shutil.copy(os.path.join(package, "usr/sbin/cron"), f"{root}/lab/cron")
    with open(f"{root}/etc/pam.d/cron", "w", encoding="utf-8") as stream:  # the login rules do not matter here
        stream.write("".join(f"{kind} required pam_permit.so\n" for kind in ("auth", "account", "session")))
    with open(f"{root}/lab/shell", "w", encoding="utf-8") as stream:
        stream.write('#!/bin/sh\ncd /lab\nexec /bin/sh "$@" > /lab/out/$LAB 2>&1\n')
    os.chmod(f"{root}/lab/shell", 0o755)
    for number, command in enumerate(commands):
        with open(f"{root}/etc/cron.d/lab{number}", "w", encoding="utf-8") as stream:
            stream.write(f"SHELL=/lab/shell\nLAB={number}\n* * * * * root {command['line'].split(' ', 5)[5]}\n")
        os.chmod(f"{root}/etc/cron.d/lab{number}", 0o644)
    run("mount", "-t", "proc", "proc", f"{root}/proc")
    run("mount", "--rbind", "/dev", f"{root}/dev")
    run("mount", "-t", "tmpfs", "-o", "mode=755", "tmpfs", f"{root}/run")
    os.chdir(root)
    run("pivot_root", ".", "oldroot")
    os.chroot(".")
    os.chdir("/")
    run("umount", "-l", "/oldroot")
    with subprocess.Popen(["/lab/cron", "-f"]) as cron:
        time.sleep(61 - time.time() % 60 + WAIT)  # the lines are due at the next full minute
        cron.kill()


def main():
    if sys.argv[1] == "--inside":
        inside(*sys.argv[2:6])
        return
    plans_path, package, base = (os.path.abspath(path) for path in sys.argv[1:4])
    room, out = os.path.join(base, "room"), os.path.join(base, "out")
    for folder in (room, out):
        os.makedirs(folder)
    subprocess.run(["unshare", "-m", "-p", "-f", "-n", "-u", "-i", "--kill-child", "--propagation", "private", sys.executable, "-I", os.path.abspath(__file__), "--inside", plans_path, package, room, out], check=True)
    with open(plans_path, encoding="utf-8") as stream:
        plans = json.load(stream)
    missing = 0
    for number, command in enumerate(plans["commands"]):
        try:
            with open(os.path.join(out, str(number)), encoding="utf-8") as stream:
                command["wanted"] = stream.read()
        except OSError:
            command["wanted"] = None
            missing += 1
    with open(plans_path, "w", encoding="utf-8") as stream:
        json.dump(plans, stream, separators=(",", ":"))
    print(len(plans["commands"]), "commands,", missing, "without an answer")


main()
