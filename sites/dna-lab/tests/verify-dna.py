#!/usr/bin/env python3
"""Independent answers for the models of the DNA lab.

Makes tests/fixtures.json with Biopython (code tables, translation, enzymes, masses), SciPy
(statistics) and brute force that is written another way than the page's own code. The browser tests
compare the page's models with the stored file, so they need neither Python nor these packages.

    python3 -m venv /tmp/venv && /tmp/venv/bin/pip install biopython scipy
    /tmp/venv/bin/python sites/dna-lab/tests/verify-dna.py          # compare with the stored file
    /tmp/venv/bin/python sites/dna-lab/tests/verify-dna.py --write  # write it again

Large sets are stored as SHA-256 sums over blocks: both sides build the same lines from the same seeds.
"""
import hashlib
import itertools
import json
import math
import re
import sys
from fractions import Fraction
from pathlib import Path

import Bio
import numpy
import scipy
from Bio import Restriction
from Bio.Data import CodonTable
from Bio.Seq import Seq
from Bio.SeqUtils import molecular_weight, seq3
from Bio.SeqUtils.ProtParam import ProtParamData
from scipy import stats

OUT = Path(__file__).with_name("fixtures.json")
BLOCK = 250


class Random:
    """mulberry32, so that this file and the page draw the same sequences."""

    def __init__(self, seed):
        self.a = seed & 0xFFFFFFFF

    def __call__(self):
        m = 0xFFFFFFFF
        self.a = (self.a + 0x6D2B79F5) & m
        t = self.a
        t = ((t ^ (t >> 15)) * (t | 1)) & m
        t ^= (t + ((t ^ (t >> 7)) * (t | 61) & m)) & m
        return ((t ^ (t >> 14)) & m) / 4294967296

    def below(self, n):
        return int(self() * n)

    def dna(self, n):
        return "".join("ACGT"[self.below(4)] for _ in range(n))


def blocks(lines):
    out = []
    for i in range(0, len(lines), BLOCK):
        out.append(hashlib.sha256("\n".join(lines[i : i + BLOCK]).encode()).hexdigest())
    return {"n": len(lines), "sha256": out, "first": lines[:3]}


def translate(text):
    """Whole codons only, stops as *."""
    return str(Seq(text[: len(text) // 3 * 3]).translate(table=1))


def read_from(rna, start):
    """What a ribosome reads from `start`: the protein, and whether a stop was found."""
    whole = translate(rna[start:])
    protein, stop, _ = whole.partition("*")
    return protein, bool(stop)


# --- The code -------------------------------------------------------------------------------------


def table_line(number):
    table = CodonTable.unambiguous_dna_by_id[number]
    codons = ["".join(c) for c in itertools.product("TCAG", repeat=3)]
    return "".join("*" if c in table.stop_codons else table.forward_table[c] for c in codons)


def code():
    kd = ProtParamData.kd
    return {
        "table1": table_line(1),
        "table2": table_line(2),
        "starts1": sorted(CodonTable.unambiguous_dna_by_id[1].start_codons),
        "stops1": sorted(CodonTable.unambiguous_dna_by_id[1].stop_codons),
        "amino": {a: [seq3(a), round(molecular_weight(a, "protein"), 3), kd[a]] for a in sorted(kd)},
    }


# --- Translation ------------------------------------------------------------------------------------


def frames(count=4000, seed=101):
    random = Random(seed)
    lines = []
    for _ in range(count):
        seq = random.dna(1 + random.below(600))
        other = str(Seq(seq).reverse_complement())
        six = [translate(s[k:]) for s in (seq, other) for k in range(3)]
        lines.append("|".join([seq, *six]))
    return blocks(lines)


def with_introns(random, exons, low=1, high=60):
    """Capitals and small letters in turn; some introns get the usual GT…AG."""
    parts = []
    for i in range(2 * exons - 1):
        part = random.dna(low + random.below(high))
        if i % 2:
            part = part.lower()
            if random() < 0.7:
                part = f"gt{part}ag"
        parts.append(part)
    return "".join(parts)


def express(count=4000, seed=202):
    random = Random(seed)
    lines = []
    for _ in range(count):
        seq = with_introns(random, 1 + random.below(4))
        cut = random() < 0.75
        strand = "fr"[random.below(2)]
        start = ["aug", "1", "2", "3"][random.below(4)]
        coding = seq if strand == "f" else str(Seq(seq).reverse_complement())
        mrna = re.sub("[acgt]+", "", coding) if cut else coding.upper()
        rna = str(Seq(mrna).transcribe())
        at = rna.find("AUG") if start == "aug" else int(start) - 1
        if at < 0 or at > len(rna):
            protein, status = "", "nostart"
        else:
            protein, stop = read_from(rna, at)
            status = "complete" if stop else "nostop"
        lines.append("|".join([seq, str(int(cut)), strand, start, rna, protein, status]))
    return blocks(lines)


def masses(count=500, seed=303):
    random = Random(seed)
    letters = "ACDEFGHIKLMNPQRSTVWY"
    out = []
    for _ in range(count):
        p = "".join(letters[random.below(20)] for _ in range(1 + random.below(120)))
        net = p.count("K") + p.count("R") - p.count("D") - p.count("E")
        out.append([len(p), round(molecular_weight(p, "protein"), 1), net])
    return out


# --- Mutations ----------------------------------------------------------------------------------------
# Another way of sorting than the page's: whole pieces of the two messages are compared, nothing is
# trimmed letter by letter. Often the same new text can be made by changes at several places (AA -> AAA).
# As in the HGVS rules the place furthest to the right counts, so what is still in place is not changed.


def sort_change(before, after):
    """before, after: RNA. Returns the kind and the two proteins."""
    s = before.find("AUG")
    if before == after:
        return "same", "", ""
    if s < 0:
        return "unknown", "", ""
    old, old_stop = read_from(before, s)
    end = s + 3 * (len(old) + old_stop)  # the end of the last whole codon that was read
    grown = len(after) - len(before)
    first = after.find("AUG")
    if not after.startswith(before[: s + 3]):
        if len(after) >= len(before) - s and after.endswith(before[s:]):
            moved = s + grown
            return ("newstart", old, read_from(after, first)[0]) if first < moved else ("utr", old, read_from(after, moved)[0])
        return "startloss", old, read_from(after, first)[0] if first >= 0 else ""
    new, new_stop = read_from(after, s)
    if after.startswith(before[:end]):
        if old_stop:
            return "utr", old, new
        # The text ended before a stop: only whole new codons at the seam can be judged.
        added = after[end : end + grown] if grown > 0 and grown % 3 == 0 and after[end + grown :] == before[end:] else ""
        return ("inframe" if added and "*" not in translate(added) else "unknown"), old, new
    if not old_stop:
        if grown % 3:
            return "frameshift", old, new
        if new_stop:
            return "nonsense", old, new
        if new == old:
            return "silent", old, new
    else:
        if new_stop and new == old:
            return "silent", old, new
        beyond = not new_stop or len(new) * 3 > len(old) * 3 + grown
        if after.startswith(before[: end - 3]):  # the first difference is in the stop codon
            return ("stoploss" if beyond else "inframe"), old, new
        if grown % 3:
            return "frameshift", old, new
        if beyond:
            return "stoploss", old, new
        if len(new) * 3 < len(old) * 3 + grown:
            return "nonsense", old, new
    one = grown == 0 and sum(a != b for a, b in zip(before, after)) == 1
    return ("missense" if one else "inframe"), old, new


def mutations(count=20000, seed=404):
    """Random changes of messages without introns."""
    random = Random(seed)
    lines, tally = [], {}
    for _ in range(count):
        n = 6 + random.below(75)
        seq = random.dna(n)
        if random() < 0.8:  # most of them get a start, and many of those a stop in the same frame
            p = random.below(max(1, n - 8))
            seq = (seq[:p] + "ATG" + seq[p + 3 :])[:n]
            if random() < 0.7:
                q = p + 3 * (1 + random.below(max(1, (n - p) // 3 - 1)))
                seq = (seq[:q] + ["TAA", "TAG", "TGA"][random.below(3)] + seq[q + 3 :])[:n]
        op = ["sub", "ins", "del", "rep"][random.below(4)]
        at = 1 + random.below(n)
        base = "ACGT"[random.below(4)]
        ins = random.dna(1 + random.below(6))
        k = 1 + random.below(6)
        times = 1 + random.below(3)
        if op == "sub":
            after = seq[: at - 1] + base + seq[at:]
        elif op == "ins":
            after = seq[:at] + ins + seq[at:]
        elif at - 1 + k > n or (op == "del" and k >= n):
            continue
        elif op == "del":
            after = seq[: at - 1] + seq[at - 1 + k :]
        else:
            after = seq[: at - 1] + seq[at - 1 : at - 1 + k] * (times + 1) + seq[at - 1 + k :]
        kind, old, new = sort_change(seq.replace("T", "U"), after.replace("T", "U"))
        tally[kind] = tally.get(kind, 0) + 1
        lines.append("|".join([seq, op, str(at), base, ins, str(k), str(times), after, kind, old, new]))
    return {**blocks(lines), "tally": dict(sorted(tally.items()))}


def names(count=5000, seed=505):
    """Names of single changes, counted by hand from the start codon."""
    random = Random(seed)
    lines = []
    for _ in range(count):
        body = "".join(["GCT", "CTG", "AAA", "GAG", "TGG", "CCC", "TAT", "CGA", "TCA"][random.below(9)] for _ in range(1 + random.below(12)))
        lead = random.dna(random.below(9)).replace("ATG", "ACG").replace("A", "C")
        seq = f"{lead}ATG{body}{['TAA', 'TAG', 'TGA'][random.below(3)]}{random.dna(random.below(9))}"
        i = random.below(len(seq))
        new = "ACGT"[random.below(4)]
        if new == seq[i]:
            continue
        s, e = len(lead), len(lead) + 3 + len(body) + 3
        changed = seq[:i] + new + seq[i + 1 :]
        if i < s:
            c, p = f"c.-{s - i}", "-"
        elif i >= e:
            c, p = f"c.*{i - e + 1}", "-"
        else:
            c = f"c.{i - s + 1}"
            k = (i - s) // 3
            a, b = (translate(x[s + 3 * k : s + 3 * k + 3]) for x in (seq, changed))
            a3, b3 = (seq3(x) if x != "*" else "Ter" for x in (a, b))
            p = "p.(Met1?)" if k == 0 else f"p.({a3}{k + 1}=)" if a == b else f"p.(Ter{k + 1}{b3}ext*?)" if a == "*" else f"p.({a3}{k + 1}{b3})"
        lines.append(f"{seq}|{i + 1}|{new}|{c}{seq[i]}>{new}|{p}")
    return blocks(lines)


# --- Inheritance ------------------------------------------------------------------------------------------


def crosses():
    """Every pair of parents, by laying out every combination of gametes as exact fractions."""

    def look(trait, a, b):
        pair = {a, b}
        if trait == "flower":
            return "purple" if "P" in pair else "white"
        if trait == "snap":
            return "pink" if len(pair) == 2 else "red" if "R" in pair else "whiteSnap"
        if trait == "blood":
            return "bloodAB" if len(pair) == 2 else f"blood{a}"
        if trait == "recessive":
            return ["none", "carrier", "condition"][[a, b].count("n")]
        who = "boy" if "Y" in pair else "girl"
        bad = [a, b].count("Xn")
        if who == "boy":
            return "boyRg" if bad else "boyUsual"
        return ["girlUsual", "girlCarrier", "girlRg"][bad]

    one = {"flower": "Pp", "snap": "RW", "blood": "AB", "recessive": "Nn"}
    out = {}
    for trait, (x, y) in one.items():
        parents = [(x, x), (x, y), (y, y)]
        for m, f in itertools.product(parents, repeat=2):
            shares = {}
            for a, b in itertools.product(m, f):
                key = look(trait, a, b)
                shares[key] = shares.get(key, 0) + Fraction(1, 4)
            out[f"{trait}:{''.join(m)}:{''.join(f)}"] = {k: str(v) for k, v in sorted(shares.items())}
    for m, f in itertools.product([("XN", "XN"), ("XN", "Xn"), ("Xn", "Xn")], [("XN", "Y"), ("Xn", "Y")]):
        shares = {}
        for a, b in itertools.product(m, f):
            key = look("vision", a, b)
            shares[key] = shares.get(key, 0) + Fraction(1, 4)
        out[f"vision:{''.join(m)}:{''.join(f)}"] = {k: str(v) for k, v in sorted(shares.items())}
    two = [(r, y) for r in ("RR", "Rr", "rr") for y in ("YY", "Yy", "yy")]
    for m, f in itertools.product(two, repeat=2):
        shares = {}
        for r1, y1, r2, y2 in itertools.product(m[0], m[1], f[0], f[1]):
            key = ("round" if "R" in (r1, r2) else "wrinkled") + ("Yellow" if "Y" in (y1, y2) else "Green")
            shares[key] = shares.get(key, 0) + Fraction(1, 16)
        out[f"peas:{''.join(m)}:{''.join(f)}"] = {k: str(v) for k, v in sorted(shares.items())}
    return out


def abo():
    shown = {frozenset("A"): "A", frozenset("AO"): "A", frozenset("B"): "B", frozenset("BO"): "B", frozenset("AB"): "AB", frozenset("O"): "O"}
    kinds = ["AA", "AO", "BB", "BO", "AB", "OO"]
    return {f"{m}{f}": {g: sum(shown[frozenset({a, b})] == g for a in m for b in f) for g in ("A", "B", "AB", "O")} for m in kinds for f in kinds}


def statistics():
    chi = [[x, df, float(stats.chi2.sf(x, df))] for df in range(1, 6) for x in (0.001, 0.1, 0.5, 1, 2.3, 3.84, 6, 9.5, 15, 30, 60, 120)]
    binom = [[n, k, p, float(stats.binom.pmf(k, n, p))] for n in range(1, 13) for k in range(n + 1) for p in (0.0625, 0.1875, 0.25, 0.5, 0.75)]
    copies = {str(n): [float(stats.binom.pmf(k, 2 * n, 0.5)) for k in range(2 * n + 1)] for n in (1, 2, 3, 10, 60)}
    mixed = {}
    for n, env in ((1, 0.05), (1, 0.5), (3, 0.3), (10, 0.5), (60, 0.9)):
        # Standard deviations of the whole; the outermost steps take everything beyond them.
        k = numpy.arange(2 * n + 1)
        z = (k - n) / math.sqrt(n / 2) * math.sqrt(1 - env)
        w = stats.binom.pmf(k, 2 * n, 0.5)
        edges = [-math.inf, *(-4 + 0.25 * i for i in range(1, 32)), math.inf]
        below = [float((w * stats.norm.cdf(e, z, math.sqrt(env))).sum()) for e in edges]
        mixed[f"{n}:{env}"] = [2000 * (b - a) for a, b in zip(below, below[1:])]
    return {"chi2sf": chi, "binom": binom, "copies": copies, "mixed": mixed}


# The family of the lab: 13 people, in this order.
PEOPLE = ["I-1", "I-2", "II-1", "II-2", "II-3", "II-4", "II-5", "III-1", "III-2", "III-3", "III-4", "III-5", "III-6"]
SEX = "mffmffmfmfmfm"
MOTHER = [None, None, None, 1, 1, 1, None, 2, 2, 2, 5, 5, 5]
FATHER = [None, None, None, 0, 0, 0, None, 3, 3, 3, 6, 6, 6]
MODES = ["AD", "AR", "XD", "XR", "MT"]


def all_genotypes(mode):
    """Every way to give the 13 people 0, 1 or 2 altered copies, less those that break the rules of inheritance."""
    grid = numpy.indices((3,) * 13, dtype=numpy.int8).reshape(13, -1)
    ok = numpy.ones(grid.shape[1], dtype=bool)
    for i in range(13):
        g = grid[i]
        one_x = mode in ("XD", "XR") and SEX[i] == "m"
        if one_x or mode == "MT":
            ok &= g < 2
        if MOTHER[i] is None:
            continue
        m, f = grid[MOTHER[i]], grid[FATHER[i]]
        if mode == "MT":
            ok &= g == m
        elif one_x:
            ok &= (g >= m // 2) & (g <= (m + 1) // 2)
        elif mode in ("XD", "XR"):
            ok &= (g - f >= m // 2) & (g - f <= (m + 1) // 2)
        else:
            ok &= (g >= m // 2 + f // 2) & (g <= (m + 1) // 2 + (f + 1) // 2)
    return grid[:, ok]


def shown_in(mode, grid):
    if mode == "AR":
        return grid == 2
    if mode == "XR":
        men = numpy.array([s == "m" for s in SEX])[:, None]
        return numpy.where(men, grid == 1, grid == 2)
    return grid > 0


def pedigrees(count=1500, seed=606):
    random = Random(seed)
    looks = {}
    for mode in MODES:
        shown = shown_in(mode, all_genotypes(mode))
        looks[mode] = {int(x) for x in (1 << numpy.arange(13)) @ shown}
    puzzles = {
        "p1": (["I-1", "II-2", "II-4", "III-1", "III-4", "III-5"], []), "p2": (["II-3", "III-5"], []), "p3": (["I-1", "III-4", "III-6"], []),
        "p4": (["I-2", "II-2", "II-3", "II-4", "III-4", "III-5", "III-6"], []), "p5": (["I-1", "II-3", "II-4", "III-5", "III-6"], ["III-3"]), "p6": (["I-2", "II-2", "III-1", "III-3"], []),
    }
    bits = lambda names: sum(1 << PEOPLE.index(x) for x in names)

    def fitting(affected, hidden):
        spare = [1 << i for i in range(13) if hidden >> i & 1]
        ways = [affected | sum(c) for r in range(len(spare) + 1) for c in itertools.combinations(spare, r)]
        return [m for m in MODES if any(w in looks[m] for w in ways)]

    named = {k: fitting(bits(a), bits(h)) for k, (a, h) in puzzles.items()}
    rows = []
    for i in range(count):
        if i % 3:  # a pattern that at least one way can give
            pool = sorted(looks[MODES[i % 5]])
            affected = pool[random.below(len(pool))]
        else:
            affected = random.below(1 << 13)
        hidden = (1 << random.below(13)) if random() < 0.3 else 0
        affected &= ~hidden
        rows.append([affected, hidden, "".join(str(int(m in fitting(affected, hidden))) for m in MODES)])
    return {"patterns": {m: len(looks[m]) for m in MODES}, "puzzles": named, "rows": rows}


# --- The methods of the laboratory ----------------------------------------------------------------------------


def pcr(cycles=16):
    """Follows every single strand as an interval: originals 0–100, primers at 40 and at 60."""
    pool = {("top", 0, 100): 1, ("bottom", 0, 100): 1}
    rows = []
    for n in range(cycles + 1):
        exact = sum(c for (_, a, b), c in pool.items() if (a, b) == (40, 60))
        original = sum(c for (_, a, b), c in pool.items() if (a, b) == (0, 100))
        rows.append([sum(pool.values()), original, sum(pool.values()) - exact - original, exact])
        new = dict(pool)
        for (side, a, b), c in pool.items():
            # The copy starts at its primer and runs to the end of the strand it is copied from.
            copy = ("bottom", a, 60) if side == "top" else ("top", 40, b)
            new[copy] = new.get(copy, 0) + c
        pool = new
    return rows


def enzymes(count=300, seed=707):
    def parts(dna, names):
        batch = [getattr(Restriction, n) for n in names]
        cuts = sorted({p - 1 for e in batch for p in e.search(Seq(dna), linear=True)})
        ends = [0, *cuts, len(dna)]
        return [b - a for a, b in zip(ends, ends[1:])]

    random = Random(11)
    letters = [("ACGT"[random.below(4)]) for _ in range(3000)]
    for name, at in (("EcoRI", 640), ("EcoRI", 1890), ("BamHI", 1210), ("HindIII", 330), ("HindIII", 1480), ("HindIII", 2510)):
        letters[at : at + 6] = getattr(Restriction, name).site
    gel = "".join(letters)
    names = ["EcoRI", "BamHI", "HindIII"]
    sets = [list(c) for r in range(1, 4) for c in itertools.combinations(names, r)]
    random = Random(seed)
    lines = []
    for _ in range(count):
        dna = "".join([*(random.dna(random.below(40)) + ["GAATTC", "GGATCC", "AAGCTT", "GAATTGGATTC"][random.below(4)] for _ in range(random.below(6))), random.dna(1 + random.below(40))])
        lines.append("|".join([dna, *(",".join(map(str, parts(dna, s))) for s in sets)]))
    return {"sites": {n: getattr(Restriction, n).site for n in names}, "gelSha256": hashlib.sha256(gel.encode()).hexdigest(), "gel": {"+".join(s): parts(gel, s) for s in sets}, **blocks(lines)}


def relatives():
    """Twice the kinship coefficient, by the usual recursion on small family trees."""
    trees = {
        "parent": ({"c": ("a", "b")}, "a", "c"),
        "sibling": ({"c": ("a", "b"), "d": ("a", "b")}, "c", "d"),
        "half": ({"c": ("a", "b"), "d": ("a", "e")}, "c", "d"),
        "grandparent": ({"c": ("a", "b"), "d": ("c", "e")}, "a", "d"),
        "cousin": ({"c": ("a", "b"), "d": ("a", "b"), "e": ("c", "x"), "f": ("d", "y")}, "e", "f"),
    }
    order = ["a", "b"]
    line = {"p0": ("a", "b"), "q0": ("a", "b")}
    for k in range(1, 4):
        line[f"p{k}"] = (f"p{k - 1}", f"u{k}")
        line[f"q{k}"] = (f"q{k - 1}", f"v{k}")
    trees["second"] = (line, "p2", "q2")
    trees["third"] = (line, "p3", "q3")

    def kinship(tree, x, y):
        depth = lambda n: 0 if n not in tree else 1 + max(depth(p) for p in tree[n])
        if x == y:
            return Fraction(1, 2) * (1 + (kinship(tree, *tree[x]) if x in tree else 0))
        if depth(x) < depth(y):
            x, y = y, x
        if x not in tree:
            return Fraction(0)
        return Fraction(1, 2) * sum(kinship(tree, p, y) for p in tree[x])

    return {k: str(2 * kinship(t, x, y)) for k, (t, x, y) in trees.items()}


def matches():
    return [[n, r, 10 ** (n - r), float(-math.expm1(10**n * math.log1p(-(10.0**-r))))] for n in range(3, 9) for r in range(3, 13)]


def build():
    return {
        "about": "Made by tests/verify-dna.py. Do not edit by hand.",
        "versions": {"python": sys.version.split()[0], "biopython": Bio.__version__, "scipy": scipy.__version__, "numpy": numpy.__version__},
        "code": code(), "frames": frames(), "express": express(), "masses": masses(), "mutations": mutations(), "names": names(),
        "crosses": crosses(), "abo": abo(), "statistics": statistics(), "pedigrees": pedigrees(),
        "pcr": pcr(), "enzymes": enzymes(), "relatives": relatives(), "matches": matches(),
    }


def close(a, b, path=""):
    if isinstance(a, dict) and isinstance(b, dict):
        return [x for k in sorted({*a, *b}) for x in (close(a[k], b[k], f"{path}.{k}") if k in a and k in b else [f"{path}.{k} missing"])]
    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return [f"{path}: length"]
        return [x for i, (p, q) in enumerate(zip(a, b)) for x in close(p, q, f"{path}[{i}]")]
    if isinstance(a, float) or isinstance(b, float):
        return [] if math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-300) else [f"{path}: {a} {b}"]
    return [] if a == b else [f"{path}: {a} {b}"]


if __name__ == "__main__":
    fresh = json.loads(json.dumps(build()))
    if "--write" in sys.argv:
        OUT.write_text(json.dumps(fresh, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"wrote {OUT.name}, {OUT.stat().st_size} bytes; mutations {fresh['mutations']['tally']}")
    else:
        stored = json.loads(OUT.read_text(encoding="utf-8"))
        stored.pop("versions")
        fresh.pop("versions")
        problems = close(fresh, stored)
        print("\n".join(problems[:20]) or "the stored answers are the same as those worked out now")
        sys.exit(bool(problems))
