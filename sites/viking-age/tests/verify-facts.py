#!/usr/bin/env python3
"""A second look at the numbers and the runes, written apart from the page's own scripts.

1. Distances: the length of every leg with another formula (the angle between two vectors on a sphere,
   where the page uses the haversine), and on the ellipsoid (Vincenty) to see how much the sphere costs.
2. Times: the travel-time model again, with its own copy of every assumption, for all settings.
3. Runes (only with --db, a copy of the Scandinavian Runic-text Database in SQLite): every word of
   stones.js and lexicon.js must stand in the inscription that is named, the counts in spelling.js are
   made again, and a sample of word pairs is stored for the unit tests.

  python3 -I sites/viking-age/tests/verify-facts.py                  compare with fixtures.json
  python3 -I sites/viking-age/tests/verify-facts.py --write [--db F] renew fixtures.json

Only the standard library is used. Text from the database is data and is never run.
"""
import argparse
import collections
import itertools
import json
import math
import re
import sqlite3
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
FIXTURES = SITE / "tests" / "fixtures.json"
R = 6371.0088
KNOT = 1.852

# The assumptions again, copied from the page's text by hand and not read from voyage.js.
SPEED = {
    ("long", "fair"): (6, 8), ("long", "mixed"): (3, 5), ("long", "against"): (1.5, 2.5),
    ("cargo", "fair"): (4, 6), ("cargo", "mixed"): (2, 3.5), ("cargo", "against"): (0.7, 1.5),
    ("small", "fair"): (4, 5), ("small", "mixed"): (2, 3.5), ("small", "against"): (1, 2),
}
HOURS = {"harbour": (10, 14), "through": (24, 24)}
WAIT = {"fair": (0, 0.25), "mixed": (0.25, 1), "against": (0.5, 2)}
RIVER = {"up": (8, 20), "down": (25, 60)}
HAUL = {"drag": (1, 4), "change": (8, 20)}
SETUP = {"drag": (0, 2), "change": (0, 3)}


def vector(point):
    lon, lat = map(math.radians, point)
    return math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat)


def sphere(a, b):
    u, v = vector(a), vector(b)
    cross = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    return R * math.atan2(math.sqrt(sum(c * c for c in cross)), sum(x * y for x, y in zip(u, v)))


def ellipsoid(p, q):
    """Vincenty's inverse formula on WGS84, in km."""
    a, f = 6378.137, 1 / 298.257223563
    b = a * (1 - f)
    lon = math.radians(q[0] - p[0])
    u1, u2 = (math.atan((1 - f) * math.tan(math.radians(x[1]))) for x in (p, q))
    lam = lon
    for _ in range(200):
        s = math.hypot(math.cos(u2) * math.sin(lam), math.cos(u1) * math.sin(u2) - math.sin(u1) * math.cos(u2) * math.cos(lam))
        if s == 0:
            return 0.0
        c = math.sin(u1) * math.sin(u2) + math.cos(u1) * math.cos(u2) * math.cos(lam)
        sigma = math.atan2(s, c)
        alpha = math.cos(u1) * math.cos(u2) * math.sin(lam) / s
        k = 1 - alpha * alpha
        m = c - 2 * math.sin(u1) * math.sin(u2) / k if k else 0
        big = f / 16 * k * (4 + f * (4 - 3 * k))
        new = lon + (1 - big) * f * alpha * (sigma + big * s * (m + big * c * (2 * m * m - 1)))
        if abs(new - lam) < 1e-12:
            break
        lam = new
    w = k * (a * a - b * b) / (b * b)
    aa = 1 + w / 16384 * (4096 + w * (w * (320 - 175 * w) - 768))
    bb = w / 1024 * (256 + w * (w * (74 - 47 * w) - 128))
    d = bb * s * (m + bb / 4 * (c * (2 * m * m - 1) - bb / 6 * m * (4 * s * s - 3) * (4 * m * m - 3)))
    return b * aa * (sigma - d)


def routes():
    text = (SITE / "geo-routes.js").read_text(encoding="utf-8")
    found = {}
    for name, body in re.findall(r"^  (\w+): \[\n(.*?)^  \],", text, re.S | re.M):
        legs = re.findall(r'kind: "(\w+)", from: "(\w+)", to: "(\w+)", line: (\[\[.*?\]\])', body)
        found[name] = [(k, a, b, json.loads(line)) for k, a, b, line in legs]
    return found


def leg_days(kind, km, ship, wind, night, portage):
    if kind == "sea":
        (slow, fast), (short, long), (few, many) = SPEED[ship, wind], HOURS[night], WAIT[wind]
        return km / (fast * KNOT) / long * (1 + few), km / (slow * KNOT) / short * (1 + many)
    if kind in RIVER:
        slow, fast = RIVER[kind]
        return km / fast, 1.3 * km / slow
    if kind == "portage":
        return km / HAUL[portage][1] + SETUP[portage][0], km / HAUL[portage][0] + SETUP[portage][1]
    return km / 40, km / 25  # camels


def numbers():
    out = {"km": {}, "days": {}, "ellipsoid": {}}
    for name, legs in routes().items():
        lengths = [sum(sphere(a, b) for a, b in zip(line, line[1:])) for _, _, _, line in legs]
        true = sum(ellipsoid(a, b) for _, _, _, line in legs for a, b in zip(line, line[1:]))
        out["km"][name] = [round(x, 3) for x in lengths]
        out["ellipsoid"][name] = round(sum(lengths) / true, 5)
        for ship, wind, night, portage in itertools.product(("long", "cargo", "small"), ("fair", "mixed", "against"), HOURS, HAUL):
            days = [leg_days(leg[0], km, ship, wind, night, portage) for leg, km in zip(legs, lengths)]
            out["days"]["/".join((name, ship, wind, night, portage))] = [round(sum(d[i] for d in days), 3) for i in (0, 1)]
    return out


# --- The runic database -------------------------------------------------------------------------------------

def tokens(text):
    """The words of a transliteration, without the marks for damage, supplements and separators."""
    text = re.sub(r"§\w+", " ", text)
    text = re.sub(r"[·:×¤'÷•+¶*]", " ", text)
    return [w for w in (re.sub(r"[()\[\]|?^=<>{}…]", "", w) for w in text.split()) if w]


def lookup(db, signum):
    row = db.execute("select id, parent_id from signatures where signature_text = ?", (signum,)).fetchone()
    if not row:
        return None
    key = row[1] or row[0]
    get = lambda table: [v for (v,) in db.execute(f"select value from {table} where signature_id = ?", (key,))]
    return get("transliterated_text"), get("normalisation_scandinavian")


def has_run(words, text):
    """Do the words stand next to each other in the text?"""
    return any(text[i : i + len(words)] == words for i in range(len(text) - len(words) + 1))


def word_pairs(db):
    """Transliteration and normalised word, for undamaged words of inscriptions from the Viking Age."""
    rows = db.execute(
        "select s.signature_text, t.value, n.value from signatures s join transliterated_text t on t.signature_id = s.id "
        "join normalisation_scandinavian n on n.signature_id = s.id join meta_information m on m.signature_id = s.id "
        "where s.parent_id is null and m.dating like 'V%' and m.recent = 0"
    )
    pairs = []
    for signum, runes, normal in rows:
        if "§P" in runes or "§Q" in runes:
            continue
        a = re.sub(r"[·:×¤'÷•+]", " ", re.sub(r"§\w+", "", runes).replace("¶", "")).split()
        b = re.sub(r"§\w+", "", normal).split()
        if len(a) != len(b):
            continue
        for x, y in zip(a, b):
            if re.search(r"[\[\]\-?/.<>{}…=^]", x) or re.search(r"[\[\]?/.<>{}…(]", y):
                continue
            x = re.sub(r"[()|]", "", x)
            y = re.sub("[\"’']", "", y).strip(",.;:")
            y = "".join(c if c == "R" else c.lower() for c in y)
            if y.startswith("R"):
                y = "r" + y[1:]
            if re.fullmatch(r"[a-zA-Zþðæøåö]+", x) and re.fullmatch(r"[a-zR þðæøöąœáéíóúýǫ]+", y):
                pairs.append((signum, x, y))
    return pairs


def from_js(name):
    return (SITE / name).read_text(encoding="utf-8")


def stones():
    found = {}
    for signum, words in re.findall(r'signum: "([^"]+)".*?words: (\[\[.*?\]\])', from_js("stones.js"), re.S):
        found[signum] = [(w[0], w[1]) for w in json.loads(words)]
    return found


def runes(db):
    problems = []
    stored = {}
    for signum, words in stones().items():
        hit = lookup(db, signum)
        if not hit:
            problems.append(f"{signum}: not in the database")
            continue
        letters = [tokens(t) for t in hit[0]]
        normal = [tokens(re.sub(r"[\"’,.;]", "", t)) for t in hit[1]]
        want = tokens(" ".join(w[0] for w in words))
        if not any(has_run(want, t) for t in letters):
            problems.append(f"{signum}: {' '.join(want)} is not in {hit[0]}")
        for _, word in words:
            if not any(word.lower() in part.lower().split("/") or word.lower() == part.lower() for t in normal for part in t):
                problems.append(f"{signum}: the normalised word {word} is not in {hit[1]}")
        stored[signum] = [" ".join(w) for w in letters]
    pairs = word_pairs(db)
    known = {(s, a, b) for s, a, b in pairs}
    for word, letters, signum in re.findall(r'^  \["([^"]+)", "([^"]+)", "([^"]+)"', from_js("lexicon.js"), re.M):
        if (signum, letters, word) not in known:
            problems.append(f"lexicon: {word} = {letters} is not in {signum}")
    count = collections.defaultdict(collections.Counter)
    for _, a, b in pairs:
        count[b][a] += 1
    for line in re.findall(r'^  (\{"word".*\}),$', from_js("spelling.js"), re.M):
        row = json.loads(line)
        got = count[row["word"]]
        if sum(got.values()) != row["total"] or any(got[a] != n for a, n in row["top"]):
            problems.append(f"spelling: {row['word']} was counted differently: {got.most_common(6)}")
    counted = {"inscriptions": len({s for s, _, _ in pairs}), "pairs": len(pairs)}
    if f"inscriptions: {counted['inscriptions']}, pairs: {counted['pairs']}" not in from_js("spelling.js"):
        problems.append(f"spelling: COUNTED should be {counted}")
    return {"stones": stored, "counted": counted, "sample": [list(p) for p in pairs[:: max(1, len(pairs) // 400)]][:400]}, problems


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--db", help="the runic database as an SQLite file")
    parser.add_argument("--pairs", help="write all word pairs to this file (to measure the rules on all of them)")
    options = parser.parse_args()
    stored = json.loads(FIXTURES.read_text(encoding="utf-8")) if FIXTURES.exists() else {}
    now = numbers()
    problems = []
    rune_data = stored.get("runes")
    if options.db:
        with sqlite3.connect(f"file:{options.db}?mode=ro", uri=True) as db:
            rune_data, problems = runes(db)
            if options.pairs:
                Path(options.pairs).write_text(json.dumps(word_pairs(db), ensure_ascii=False), encoding="utf-8")
    fresh = {"about": "Made by verify-facts.py. runes: from the Scandinavian Runic-text Database.", **now, "runes": rune_data}
    if options.write and not problems:
        text = json.dumps(fresh, ensure_ascii=False, separators=(",", ":")).replace('],"', '],\n"').replace('],[', '],\n[')
        FIXTURES.write_text(text + "\n", encoding="utf-8")
        print("written")
    elif stored != fresh:
        problems.append("fixtures.json is not up to date: run with --write")
    worst = max(abs(x - 1) for x in now["ellipsoid"].values())
    print(f"{sum(map(len, now['km'].values()))} legs, {len(now['days'])} settings; the sphere differs from the ellipsoid by at most {worst:.2%}")
    print({k: round(sum(v)) for k, v in now["km"].items()})
    for p in problems:
        print("PROBLEM", p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
