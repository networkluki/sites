#!/usr/bin/env python3
"""Run calendar expressions through real `systemd-analyze calendar` programs and write the answers as a fixture.

usage: calendar-corpus.py <out.json> <count> <seed> <zone data version> <version>=<program> ...

Every case: the zone of the computer, a start, the expression and what each version answered. Needs the
programs; the site and its tests only need the written file.
"""
import datetime
import json
import os
import random
import re
import subprocess
import sys

FIXED = """
minutely|hourly|daily|weekly|monthly|yearly|annually|anually|quarterly|semiannually|semi-annually|biannually|bi-annually|DAILY
Mon|Mon..Fri|Mon-Fri|Mon..Fri 08:00|Sat,Sun 10:00|Mon..Wed,Fri 07:15|Fri..Mon 08:00|Mon,|Mon.. 08:00|Monday..Friday 09:30|Mond 08:00
Sun *-*-* 03:00:00|Mon..Sun 04:00|Mon,Tue,Wed 04:00|Mon,Mon 04:00|Tue,Mon 04:00|mon..tue,fri..sun 04:00
*-*-* 03:00:00|03:00|3:0|03:00:00|*:0/15|*:0/7|*:0..59/7|0/6:00|0/5:00|0..23/5:00|*:*:0/10|*:*:0/7|*:*:*|*:*|*
*-*-1 00:00|*-*-31 12:00|*-*-29 12:00|*-2-29 12:00|*-02-29|*-02-30|*-02-31 00:00|*-*-~1 23:00|*-*~1 23:00|*-*~01|*-*~3..1|*-*~7/1 05:00|*-02~1 06:00|*-02~3 06:00
Mon *-*~7/1 05:00|Fri *-*-1..7 09:00|Mon *-*-8..14 09:00|Sun *-*-22..28 02:30|Sun *-3-25..31 02:30|*-3-29 02:30|*-10-25 02:30
2027-01-01|2027-1-1 00:00:00|27-1-1|99-1-1|2026-12-24 15:00|2020-01-01|2030..2032-6-15 12:00|2028-02-29|2027-02-29|2100-02-29|2199-12-31|2200-1-1|1969-1-1
*-1,4,7,10-1 06:00|*-1/3-1 06:00|*-*-1,15 04:30|*-*-1/2 04:30|*-*-2/7 04:30|*-*-1..10/3 04:30|*-5..9-* 22:00|*-12..2-1 00:00
02:30|01:30|00:00|00:30|02:00|02:59:59|03:00:00|23:59:59|24:00|23:60|*:60|*:*:60|*:*:59.5|*:*:59.9999999|*:*:0.5|*:*:0/0.5|*:*:0/2.5|*:*:1.25,30
*:30 UTC|03:00 UTC|03:00 utc|daily UTC|03:00 Europe/Stockholm|03:00 America/New_York|02:30 America/New_York|02:30 Europe/London|03:00 Asia/Kolkata|0:0 Pacific/Auckland
03:00 US/Eastern|03:00 Nowhere/City|03:00 europe/stockholm|weekly Asia/Tokyo|*:0/20 Australia/Lord_Howe|02:15 Australia/Lord_Howe|00:30 America/Santiago
02:30 CET|02:30 CEST|03:00 CEST|03:00 EST|03:00 EDT|01:30 EST|01:30 EDT|03:00 CET|12:00 cest|*:0/15 CET
@0|@1800000000|@1900000000 UTC|@-5|@x|@1800000000.5|@ 1800000000|
a|Mon:00|1|1-1|1-1-1-1|1:1:1:1|--|::|*:|*:*:|*-*|*-*-*|*-*-* |  03:00|03:00  |03:00 Mon|1,2,3:0|1,,2:0|1,:0|,1:0|1..:0|..5:0|1/:0|1/0:0|5..1:0|5..5:0|1../2:0
*:0/61|*:0/60|*:0/59|*:0/30,15|*:5,0/20,50|*:0..30/15,45|*:10..20|*:10..20/3|*:10..10/3|0/12:0/30|*/2:00|*:*/5|*:0/5:0/20|9..17/2:0|22..2:00|8..17:*/15
*-*-* 1..5/2147483647:0|*:1..5/2147483647|*:2147483647|*:2147483648|*:99999999999999999999|*:*:2147|*:*:2148|*:*:1..2/9
*-*-1..5/2147483647|*-1..5/2147483647-1|Sat *-*-13 00:00|Fri *-*-13 00:00|Mon 2027-01-01|Fri 2027-01-01|Tue 2026-12-29 08:00|Mon *-2-29 00:00
*-11-1 01:30|*-3-8 02:30|*-4-5 02:15|*-10-4 02:15|*-9-6 00:30|Sun 02:00..03:30|Sun *:0/30|Sun 1..3:0/30|Sat,Sun 0..4:*/10
""".strip("\n").replace("\n", "|").split("|")

ZONES = ["UTC", "Europe/Stockholm", "Europe/London", "Europe/Dublin", "America/New_York", "Asia/Kolkata", "Asia/Tokyo",
         "Australia/Lord_Howe", "Pacific/Auckland", "America/Santiago", "Africa/Casablanca", "Pacific/Apia", "America/St_Johns",
         "Atlantic/Azores", "Asia/Kathmandu"]
STARTS = [(2026, 12, 23, 12, 0, 0), (2026, 3, 28, 22, 0, 0), (2026, 10, 24, 20, 0, 0), (2027, 3, 13, 20, 0, 0), (2026, 11, 1, 1, 0, 0),
          (2026, 4, 4, 10, 0, 0), (2026, 9, 5, 22, 0, 0), (2028, 2, 27, 23, 59, 59), (2027, 12, 31, 20, 0, 0), (2099, 12, 30, 0, 0, 0), (2020, 2, 28, 0, 0, 0)]


def chain(rng, low, high, width=2):
    def one():
        value = rng.randint(low, high)
        kind = rng.random()
        text = str(value).zfill(width if rng.random() < .7 else 1)
        if kind < .45:
            return text
        if kind < .65:
            return f"{text}/{rng.randint(1, max(1, (high - low) // 2 + 2))}"
        end = rng.randint(value - 1 if rng.random() < .1 else value, high)
        return f"{text}..{end}" + (f"/{rng.randint(1, 9)}" if kind > .85 else "")
    if rng.random() < .3:
        return "*"
    return ",".join(one() for _ in range(rng.choice([1, 1, 1, 2, 3])))


def made_up(rng):
    out = ""
    if rng.random() < .35:
        days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        a, b = sorted(rng.sample(range(7), 2))
        out += rng.choice([days[a], f"{days[a]}..{days[b]}", f"{days[a]},{days[b]}", f"{days[a]}-{days[b]}"]) + " "
    if rng.random() < .6:
        year = "" if rng.random() < .3 else (chain(rng, 2026, 2040, 4) if rng.random() < .3 else "*") + "-"
        if rng.random() < .2:
            out += f"{year}{chain(rng, 1, 12)}~{chain(rng, 1, 28)} "
        else:
            out += f"{year}{chain(rng, 1, 12)}-{chain(rng, 1, 31)} "
    if rng.random() < .9 or not out:
        out += f"{chain(rng, 0, 23)}:{chain(rng, 0, 59)}"
        if rng.random() < .35:
            out += f":{chain(rng, 0, 59)}"
    out = out.rstrip() if rng.random() < .9 else out
    if rng.random() < .15:
        out += " " + rng.choice(["UTC", "Europe/Stockholm", "America/New_York", "Pacific/Auckland"])
    if rng.random() < .04:
        at = rng.randrange(len(out))
        out = out[:at] + rng.choice("~*/.,:- xM0") + out[at + rng.randint(0, 1):]
    return out


def steps(runs):
    """Whole seconds: the first run, then the steps with how often they come: 1798758000 86400*9"""
    out = [str(runs[0])] if runs else []
    last = None
    for before, after in zip(runs, runs[1:]):
        if after - before == last:
            out[-1] = f"{last}*{int(out[-1].partition('*')[2] or 1) + 1}"
        else:
            last = after - before
            out.append(str(last))
    return " ".join(out)


def ask(program, zone, start, text, count):
    stamp = "%04d-%02d-%02d %02d:%02d:%02d UTC" % tuple(start)
    env = {"TZ": zone, "LANG": "C.UTF-8", "SYSTEMD_COLORS": "0", "PATH": "/usr/bin:/bin"}
    done = subprocess.run([program, "calendar", f"--iterations={count}", f"--base-time={stamp}", "--", text],
                          env=env, capture_output=True, text=True, timeout=20)
    result = {}
    form = re.search(r"Normalized form: (.*)", done.stdout)
    if not form:
        found = re.search(r"(Invalid argument|Numerical result out of range|Resource deadlock avoided|No buffer space available)", done.stderr)
        return {"error": found.group(1) if found else done.stderr.strip()}
    result["form"] = form.group(1)
    if "will never elapse" in done.stderr:
        result["warn"] = True
    runs = []
    lines = done.stdout.splitlines()
    for at, line in enumerate(lines):
        found = re.search(r"(?:Next elapse|Iteration #\d+): (.*)$", line)
        if not found:
            continue
        if found.group(1) == "never":
            result["end"] = "never"
            continue
        # no line "(in UTC)": the zone has no difference to UTC then
        utc = re.search(r"\(in UTC\): (.*)$", lines[at + 1]) if at + 1 < len(lines) else None
        parts = re.fullmatch(r"\w{3} (\d+)-(\d+)-(\d+) (\d+):(\d+):(\d+)(?:\.(\d+))? (\S+)", (utc or found).group(1))
        moment = datetime.datetime(*map(int, parts.groups()[:6]), tzinfo=datetime.timezone.utc)
        runs.append(int(moment.timestamp()))
    result["runs"] = steps(runs)
    return result


def main():
    out, count, seed, data, *programs = sys.argv[1:]
    programs = [item.split("=", 1) for item in programs]
    rng = random.Random(int(seed))
    cases = []
    for text in FIXED:
        for zone in rng.sample(ZONES, 1) + ["Europe/Stockholm"]:
            cases.append((zone, rng.choice(STARTS), text))
    for text in ("02:30", "*:0/20", "Sun 02:30", "1..3:0/30", "*:0/7", "*-*~1 02:30", "hourly", "0/2:15", "*:*:0/1800", "2:30:15.25"):
        for zone in ZONES:
            for start in rng.sample(STARTS[1:7], 3):
                cases.append((zone, start, text))
    while len(cases) < int(count):
        cases.append((rng.choice(ZONES), rng.choice(STARTS), made_up(rng)))
    said = {name: subprocess.run([program, "--version"], capture_output=True, text=True).stdout.split("\n")[0] for name, program in programs}
    rows = []
    for zone, start, text in cases:
        answers = {name: ask(program, zone, start, text, 10) for name, program in programs}
        same = {}
        for name, answer in answers.items():
            key = json.dumps(answer, sort_keys=True)
            same.setdefault(key, []).append(name)
        rows.append({"zone": zone, "from": list(start), "text": text, "said": {"+".join(names): json.loads(key) for key, names in same.items()}})
    with open(out, "w", encoding="utf-8") as stream:
        stream.write('{"tool": "systemd-analyze calendar --iterations=10 --base-time=...",\n "versions": ' + json.dumps(said) + ',\n "zoneData": ' + json.dumps(data) + ',\n "cases": [\n')
        stream.write(",\n".join(json.dumps(row, separators=(",", ":"), ensure_ascii=False) for row in rows) + "\n]}\n")
    print(len(rows), "cases,", len({row["text"] for row in rows}), "expressions,", sum(len(row["said"]) > 1 for row in rows), "with different answers,", os.path.getsize(out), "bytes")


main()
