#!/usr/bin/env python3
"""Write ../zones.js from compiled time zone files (TZif, RFC 8536).

usage: python3 -I make-zones.py <version> <zoneinfo dir> [<dir with legacy names>]

Keeps every name, the state on 1 January 2000, the changes after it that the
POSIX rule at the end of the file does not already give, and that rule.
"""
import calendar
import os
import re
import struct
import sys

START = calendar.timegm((2000, 1, 1, 0, 0, 0))
END_YEAR = 2037


def read(path):
    data = open(path, "rb").read()
    if data[:4] != b"TZif" or data[4:5] < b"2":
        return None

    def header(at):
        return struct.unpack(">6l", data[at + 20:at + 44])

    isut, isstd, leap, times, types, chars = header(0)
    at = 44 + times * 5 + types * 6 + chars + leap * 8 + isstd + isut
    isut, isstd, leap, times, types, chars = header(at)
    at += 44
    stamps = struct.unpack(f">{times}q", data[at:at + 8 * times])
    at += 8 * times
    kinds = data[at:at + times]
    at += times
    infos = [struct.unpack(">lBB", data[at + 6 * i:at + 6 * i + 6]) for i in range(types)]
    at += 6 * types
    names = data[at:at + chars]
    at += chars + leap * 12 + isstd + isut
    footer = data[at + 1:].split(b"\n")[0].decode()
    kind = [(off, dst, names[idx:names.index(b"\0", idx)].decode()) for off, dst, idx in infos]
    return list(zip(stamps, (kind[k] for k in kinds))), kind[0], footer


OFFSET = r"([+-]?\d+)(?::(\d+))?(?::(\d+))?"
NAME = r"(<[^>]+>|[A-Za-z]+)"


def seconds(match, first, default=None):
    if match.group(first) is None:
        return default
    text = match.group(first)
    sign = -1 if text.startswith("-") else 1
    return sign * (abs(int(text)) * 3600 + int(match.group(first + 1) or 0) * 60 + int(match.group(first + 2) or 0))


def rule_day(text, year):
    match = re.fullmatch(r"M(\d+)\.(\d)\.(\d)", text)
    if match:
        month, week, day = map(int, match.groups())
        first = calendar.weekday(year, month, 1)  # Monday is 0
        date = 1 + (day - (first + 1) % 7) % 7 + (week - 1) * 7
        while date > calendar.monthrange(year, month)[1]:
            date -= 7
        return calendar.timegm((year, month, date, 0, 0, 0))
    match = re.fullmatch(r"J(\d+)", text)
    if match:
        day = int(match.group(1))
        if calendar.isleap(year) and day >= 60:
            day += 1
        return calendar.timegm((year, 1, 1, 0, 0, 0)) + (day - 1) * 86400
    return calendar.timegm((year, 1, 1, 0, 0, 0)) + int(text) * 86400


def footer_changes(footer):
    match = re.fullmatch(NAME + OFFSET + "(?:" + NAME + "(?:" + OFFSET + ")?,([^,]+),([^,]+))?", footer)
    if not match:
        raise SystemExit(f"unknown rule {footer}")
    std = (-seconds(match, 2), 0, match.group(1).strip("<>"))
    if not match.group(5):
        return std, []
    dst = (-seconds(match, 6, -(std[0] + 3600)), 1, match.group(5).strip("<>"))
    out = []
    for year in range(1999, END_YEAR + 2):
        for rule, before, after in ((match.group(9), std, dst), (match.group(10), dst, std)):
            day, _, time = rule.partition("/")
            found = re.fullmatch(OFFSET, time or "2")
            out.append((rule_day(day, year) + seconds(found, 1) - before[0], after))
    return std, sorted(out)


def compact(path):
    changes, first, footer = read(path)
    if not footer:
        raise SystemExit(f"{path}: no rule at the end")
    base = first
    for stamp, kind in changes:
        if stamp <= START:
            base = kind
    late = [(stamp, kind) for stamp, kind in changes if stamp > START]
    std, given = footer_changes(footer)
    table = dict(given)
    # the rule takes over after the last change it does not give itself
    keep = 0
    for index, (stamp, kind) in enumerate(late):
        if table.get(stamp) != kind:
            keep = index + 1
    if keep == 0 and not given and base != std:
        raise SystemExit(f"{path}: rule and state disagree")
    if keep == 0 and given:
        state = [kind for stamp, kind in given if stamp <= START][-1]
        if state != base:
            keep = 1 if late else 0
            if not late:
                raise SystemExit(f"{path}: rule and state disagree")
    kept = late[:keep]
    kinds = []
    for _, kind in [(0, base)] + kept:
        if kind not in kinds:
            kinds.append(kind)
    text = ";".join(f"{off},{dst},{name}" for off, dst, name in kinds)
    last = START
    steps = []
    for stamp, kind in kept:
        steps.append(f"{(stamp - last) // 60 if (stamp - last) % 60 == 0 else str(stamp - last) + 's'}.{kinds.index(kind)}")
        last = stamp
    return f"{footer}|{text}|{' '.join(steps)}"


def main():
    version, *folders = sys.argv[1:]
    rules, names = [], []
    seen = set()
    for index, folder in enumerate(folders):
        for root, dirs, files in sorted(os.walk(folder)):
            if os.path.relpath(root, folder).split(os.sep)[0] in ("right", "posix"):
                continue
            for name in sorted(files):
                path = os.path.join(root, name)
                zone = os.path.relpath(path, folder)
                with open(path, "rb") as stream:
                    if stream.read(4) != b"TZif":
                        continue
                if zone in seen or zone in ("localtime", "posixrules", "Factory"):
                    continue
                seen.add(zone)
                text = compact(path)
                if text not in rules:
                    rules.append(text)
                names.append(("~" if index else "") + f"{zone}:{rules.index(text)}")
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "zones.js")
    with open(out, "w", encoding="utf-8") as stream:
        stream.write("// Made by tests/make-zones.py. Do not edit.\n")
        stream.write("// Each rule: POSIX rule | offset,summer time,name;... | minutes since the last change.kind ...\n")
        stream.write("// ~ before a name: only there when the package with the old names is installed.\n")
        stream.write(f"export const TZDATA = '{version}';\n")
        stream.write("export const START = Date.UTC(2000, 0, 1) / 1000;\n")
        stream.write("export const RULES = [\n" + "".join(f"  '{rule}',\n" for rule in rules) + "];\n")
        lines, line = [], ""
        for name in sorted(names, key=lambda item: item.lstrip("~")):
            if len(line) + len(name) > 110:
                lines.append(line)
                line = ""
            line += name + " "
        lines.append(line)
        stream.write("export const NAMES = [\n" + "".join(f"  '{line.strip()}',\n" for line in lines) + "].join(' ');\n")
    print(len(names), "names", len(rules), "rules", os.path.getsize(out), "bytes")


main()
