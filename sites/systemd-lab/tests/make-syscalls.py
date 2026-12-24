#!/usr/bin/env python3
"""Write ../syscalls.js: the system call sets of each systemd version and the names libseccomp knows.

usage: make-syscalls.py <syscall-list.txt of systemd> <version>=<systemd-analyze> ...

Needs the programs and libseccomp.so.2 on an x86-64 computer; the site only needs the written file.
"""
import ctypes
import os
import re
import subprocess
import sys

UNKNOWN = -1


def sets_of(program):
    env = {"SYSTEMD_COLORS": "0", "NO_COLOR": "1", "TERM": "dumb", "PATH": "/usr/bin:/bin"}
    text = subprocess.run([program, "syscall-filter", "--no-pager"], env=env, capture_output=True, text=True, check=True).stdout
    text = re.sub(r"\x1b\[[0-9;]*m", "", text)
    out, name = {}, None
    for line in text.splitlines():
        if re.match(r"^@[\w-]+$", line):
            name = line[1:]
            out[name] = []
        elif line.startswith("#"):
            name = None
        elif name and line.startswith("    ") and not line.strip().startswith("#"):
            out[name].append(line.strip())
    return out


def main():
    listing, *programs = sys.argv[1:]
    programs = [item.split("=", 1) for item in programs]
    lib = ctypes.CDLL("libseccomp.so.2")
    lib.seccomp_syscall_resolve_name.argtypes = [ctypes.c_char_p]

    class Version(ctypes.Structure):
        _fields_ = [("major", ctypes.c_uint), ("minor", ctypes.c_uint), ("micro", ctypes.c_uint)]
    lib.seccomp_version.restype = ctypes.POINTER(Version)
    found = lib.seccomp_version().contents
    sets = {name: sets_of(program) for name, program in programs}
    sets = {version: {name: items for name, items in table.items() if name != "known"} for version, table in sets.items()}
    names = {line.strip() for line in open(listing, encoding="utf-8") if line.strip()}
    for table in sets.values():
        names |= {item for items in table.values() for item in items if not item.startswith("@")}
    native, other, unknown = [], [], []
    for name in sorted(names):
        number = lib.seccomp_syscall_resolve_name(name.encode())
        (native if number >= 0 else unknown if number == UNKNOWN else other).append(name)
    base = sets[programs[0][0]]
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "syscalls.js")

    def block(items):
        lines, line = [], ""
        for item in items:
            if len(line) + len(item) > 116:
                lines.append(line.strip())
                line = ""
            line += item + " "
        lines.append(line.strip())
        return " +\n".join(f"    '{text} '" if i < len(lines) - 1 else f"    '{text}'" for i, text in enumerate(lines))

    with open(path, "w", encoding="utf-8") as stream:
        stream.write("// Made by tests/make-syscalls.py. Do not edit.\n")
        stream.write(f"// Names on x86-64, on other computers only, and not known to libseccomp {found.major}.{found.minor}.{found.micro}.\n")
        stream.write(f"export const SECCOMP = '{found.major}.{found.minor}.{found.micro}';\n")
        for key, items in (("NATIVE", native), ("FOREIGN", other), ("NEWER", unknown)):
            stream.write(f"export const {key} =\n{block(items)};\n")
        stream.write(f"// The sets of version {programs[0][0]}.\nexport const SETS = {{\n")
        for name, items in base.items():
            stream.write(f"  '{name}':\n{block(items)},\n")
        stream.write("};\n// What the other versions add (+) and leave out (-).\nexport const CHANGES = {\n")
        for version, table in list(sets.items())[1:]:
            stream.write(f"  {version}: {{\n")
            for name in sorted(set(table) | set(base)):
                before, after = set(base.get(name, [])), set(table.get(name, []))
                diff = ["+" + item for item in sorted(after - before)] + ["-" + item for item in sorted(before - after)]
                if diff:
                    stream.write(f"    '{name}': '{' '.join(diff)}',\n")
            stream.write("  },\n")
        stream.write("};\n")
    print(len(native), len(other), unknown, {version: len(table) for version, table in sets.items()}, os.path.getsize(path), "bytes")


main()
