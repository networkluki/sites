#!/usr/bin/env python3
"""Checks the sums, the ages and the drawings against a second implementation in Python.

The formulas are written again from the published articles, the time scale and the measured heights are typed
in a second time, and the outlines of every drawing are measured again from their points. Only
Python's standard library is used.

    python3 sites/dinosaurs/tests/verify-math.py           compare with the page's modules (needs node)
    python3 sites/dinosaurs/tests/verify-math.py --write   and renew fixtures.json for the unit tests
"""
import json
import math
import random
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
# International Chronostratigraphic Chart, version 2026/06: where each unit begins, in millions of years.
CHART = {"t1": 251.902, "t2": 247.0, "t3": 237.0, "j1": 201.4, "j2": 174.7, "j3": 161.5, "k1": 143.1, "k2": 100.5, "end": 66.0}
# Measured skeletons: (what, metres, length of that animal), and the largest error we accept.
HEIGHTS = {
    "coelophysis": ("hip", 1.0, 3.2), "dilophosaurus": ("hip", 1.36, 6.03), "deinonychus": ("hip", 0.87, 3.4), "styracosaurus": ("hip", 1.65, 5.5),
    "velociraptor": ("hip", 0.56, 2.0), "gallimimus": ("hip", 1.95, 6.0), "tyrannosaurus": ("hip", 3.81, 12.35), "therizinosaurus": ("hip", 3.0, 9.5),
    "stegosaurus": ("top", 2.9, 5.6), "giraffatitan": ("top", 13.27, 23.0), "triceratops": ("top", 2.95, 8.2),
}
ENGINE = """
import { readFileSync } from "node:fs";
const at = (f) => import(new URL("../" + f, "file://" + process.argv.at(-1) + "/"));
const data = JSON.parse(readFileSync(0, "utf8"));
const [A, P, M, T, G] = await Promise.all(["animals.js", "plans.js", "models.js", "periods.js", "props.js"].map(at));
console.log(JSON.stringify({
  tracks: data.tracks.map(([f, s]) => M.readTrack(f, s)),
  masses: data.masses.map((m) => [M.massOnTwo(m), M.massOnFour(m)]),
  ratios: data.ages.map((a) => [M.leadRatio(a), M.ageFromRatio(M.leadRatio(a))]),
  chain: [M.chain(M.DEFAULT_ODDS), M.expected(M.DEFAULT_ODDS)],
  odds: M.DEFAULT_ODDS,
  epochs: T.EPOCHS, end: T.END,
  animals: A.ANIMALS.map((a) => ({ ...a, changed: A.CHANGED.includes(a.id) })),
  pairs: A.ANIMALS.flatMap((a, i) => A.ANIMALS.slice(i + 1).map((b) => ({ a: a.id, b: b.id, ...T.compareAges(a.age, b.age), nearer: T.nearerToUs(a.age, b.age).nearer }))),
  drawings: A.ANIMALS.flatMap((a) => [false, ...(A.CHANGED.includes(a.id) ? [true] : [])].map((old) => { const d = P.drawing(a.id, old); return { id: a.id, old, by: d.by, axis: d.axis, hip: d.hipHeight, box: d.box, parts: d.parts }; })),
  props: G.PROP_IDS.map((id) => ({ id, size: G.PROP_SIZE[id] ?? null, parts: G.propDrawing(id).parts })),
}));
"""


def engine(data):
    run = subprocess.run(["node", "--input-type=module", "-e", ENGINE, "--", str(HERE)], input=json.dumps(data), capture_output=True, text=True, check=False)
    if run.returncode:
        sys.exit(run.stderr)
    return json.loads(run.stdout)


def track(foot, stride):
    """Alexander 1976: v = 0.25 g^0.5 SL^1.67 h^-1.17, written here with logarithms; h is four feet."""
    hip = 4 * foot
    v = [math.exp(math.log(k) + 0.5 * math.log(9.8) + 1.67 * math.log(stride) - 1.17 * math.log(hip)) for k in (0.25, 0.226)]
    return {"hip": hip, "relative": stride / hip, "alexander": v[0], "ruiz": v[1], "low": v[1] * 0.88, "high": v[0] * 1.12}


def mass(mm):
    """Campione & Evans 2012: BM[g] = 10^-1.097 C^2.754; for two legs log10 BM = 2.754 log10(C * 2^0.5) - 1.097."""
    return [10**-1.097 * (mm * mm * 2) ** 1.377 / 1000, 10**-1.097 * mm**2.754 / 1000]


def compare(a, b):
    """Two ranges [oldest, youngest], in steps of a hundredth of a million years where they overlap."""
    old, young = min(a[0], b[0]), max(a[1], b[1])
    if old > young or (old == young and (a[0] == a[1] or b[0] == b[1])):
        return {"together": True, "overlap": old - young, "gap": 0}
    return {"together": False, "overlap": 0, "gap": young - old}


def nearer(a, b):
    first, last = (a, b) if a[1] >= b[1] else (b, a)
    gap = max(0, first[1] - last[0])
    return "us" if gap > last[0] else "each" if gap < last[1] else "unclear"


def box(parts):
    solid = [p for part in parts if part["layer"] != "feather" for p in part["points"]]
    return min(p[0] for p in solid), max(p[0] for p in solid), min(p[1] for p in solid), max(p[1] for p in solid)


def main():
    rng = random.Random(1842)
    data = {"tracks": [[0.35, 1.9], [0.328, 5.23], [0.289, 5.57]] + [[round(rng.uniform(0.05, 1), 3), round(rng.uniform(0.2, 9), 2)] for _ in range(60)],
            "masses": [590, 580, 1384] + [rng.randint(20, 1600) for _ in range(40)], "ages": [round(rng.uniform(60, 260), 2) for _ in range(40)] + [4468]}
    got = engine(data)
    bad = 0

    def check(name, error, limit):
        nonlocal bad
        bad += not error <= limit
        print(f"{'ok  ' if error <= limit else 'FAIL'} {name:58s} largest error {error:.1e} (limit {limit:g})")

    rel = lambda a, b: abs(a - b) / max(1e-12, abs(a)) if a or b else 0
    mine = [track(*t) for t in data["tracks"]]
    check("speeds from tracks", max(rel(m[k], g[k]) for m, g in zip(mine, got["tracks"]) for k in m), 1e-9)
    check("  published: La Torre 6A 9.0 and 8.2, 6B 11.6 and 10.5", max(abs(a - b) for a, b in ((mine[1]["alexander"], 9.0), (mine[1]["ruiz"], 8.2), (mine[2]["alexander"], 11.6), (mine[2]["ruiz"], 10.5))), 0.05)
    masses = [mass(m) for m in data["masses"]]
    check("masses from leg bones", max(rel(a, b) for m, g in zip(masses, got["masses"]) for a, b in zip(m, g)), 1e-9)
    check("  published: Scotty 8870, SUE 8460, Giraffatitan 35780 kg", max(rel(8870, masses[0][0]), rel(8460, masses[1][0]), rel(35780, masses[2][1])), 0.002)
    ratios = [2 ** (a / 4468) - 1 for a in data["ages"]]
    check("lead per uranium", max(rel(r, g[0]) for r, g in zip(ratios, got["ratios"])), 1e-9)
    check("and back to an age", max(rel(a, g[1]) for a, g in zip(data["ages"], got["ratios"])), 1e-9)
    check("odds of a fossil: 1 in 80 million", rel(80e6, math.prod(got["odds"].values())) + rel(80e6, got["chain"][0]) + rel(2.5e9 / 80e6, got["chain"][1][-1]), 1e-9)

    starts = {e["id"]: e["from"] for e in got["epochs"]}
    check("the chart, typed twice", max(abs(starts[k] - v) for k, v in CHART.items() if k != "end") + abs(got["end"] - 66), 0)
    ends = [e["to"] for e in got["epochs"]]
    check("every epoch ends where the next begins", max(abs(a - b) for a, b in zip(ends, [e["from"] for e in got["epochs"]][1:] + [66.0])), 0)
    ages = {a["id"]: a["age"] for a in got["animals"]}
    check("dinosaurs outside the Mesozoic", sum(1 for a in got["animals"] if a["dinosaur"] and not a["alive"] and not (251.902 >= a["age"][0] >= a["age"][1] >= 66)), 0)
    wrong = 0
    for p in got["pairs"]:
        m = compare(ages[p["a"]], ages[p["b"]])
        wrong += m["together"] != p["together"] or abs(m["overlap"] - p["overlap"]) > 1e-9 or abs(m["gap"] - p["gap"]) > 1e-9 or (not m["together"] and nearer(ages[p["a"]], ages[p["b"]]) != p["nearer"])
    check(f"overlaps, {len(got['pairs'])} pairs, number that differ", wrong, 0)
    t, s = ages["tyrannosaurus"], ages["stegosaurus"]
    print(f"     Stegosaurus ends {s[1]}, Tyrannosaurus begins {t[0]} and ends {t[1]}: {s[1] - t[0]:.1f} between them, {t[1]} to us")

    boxes = {}
    long = tall = wide = 0
    for d in got["drawings"]:
        x0, x1, y0, y1 = box(d["parts"])
        length = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(d["axis"], d["axis"][1:]))
        long = max(long, abs(length - 1))
        wide = max(wide, abs(x0), abs(x1 - d["box"]["right"]), abs(y1 - d["box"]["top"]), (x1 - x0) - 1.02 if d["by"] == "length" else abs(x1 - x0 - 1) if d["by"] == "wingspan" else abs(y1 - 1))
        tall = max(tall, abs(y0))
        boxes[d["id"] + (":old" if d["old"] else "")] = [round(x1 - x0, 5), round(y1, 5)]
        if d["id"] in HEIGHTS and not d["old"]:
            what, metres, whole = HEIGHTS[d["id"]]
            drawn = (d["hip"] if what == "hip" else y1) * whole
            print(f"     {d['id']:16s} {what} drawn {drawn:6.2f} m, measured {metres:6.2f} m ({100 * (drawn / metres - 1):+.0f} %)")
            check(f"  {d['id']}, height", rel(metres, drawn), 0.1)
    check(f"length along the body of {len(got['drawings'])} drawings", long, 0.02)
    check("boxes, and none wider than its length", wide, 0.02)
    check("feet on the ground", tall, 0.005)
    for p in got["props"]:
        x0, x1, y0, y1 = box(p["parts"])
        if p["size"]:
            check(f"the {p['id']}: length and height", rel(1, x1 - x0) + rel(p["size"]["height"] / p["size"]["length"], y1), 0.02)
        else:
            check("the person: height", rel(1, y1), 0.02)
    if "--write" in sys.argv:
        out = {"tracks": [{"foot": f, "stride": s, **m} for (f, s), m in zip(data["tracks"], mine)], "masses": [[m, *v] for m, v in zip(data["masses"], masses)],
               "ratios": [[a, r] for a, r in zip(data["ages"], ratios)], "chart": CHART, "heights": HEIGHTS, "boxes": boxes,
               "pairs": [[p["a"], p["b"], compare(ages[p["a"]], ages[p["b"]])] for p in got["pairs"][::11]]}
        (HERE / "fixtures.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
        print("fixtures written")
    print("all checks passed" if not bad else f"{bad} checks FAILED")
    return bool(bad)


if __name__ == "__main__":
    sys.exit(main())
