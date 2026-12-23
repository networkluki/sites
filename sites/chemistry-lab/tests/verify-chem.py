"""Independent answers for the lab's chemistry, written to fixtures.json for unit.spec.mjs.

Nothing here uses the site's own calculations; only the lists (SMILES and equations as text) are read.
  - formulas and molar masses: RDKit and the element weights of the package `periodictable`
  - which structure a name stands for: formulas typed in here by hand, and five structures from ChEMBL
  - which drawings are the same molecule: canonical SMILES from RDKit, for random structures too
  - balancing: the null space of the matrix of atoms, by SymPy
  - pH: the charge balance written with logarithms and solved by SciPy's brentq
  - collisions: random pairs of discs drawn with NumPy; soda water: a 2 × 2 linear system; heating: quad

Run (needs rdkit, periodictable, scipy, sympy and numpy, and node):  python3 verify-chem.py
"""
import json
import math
import random
import re
import subprocess
from collections import Counter
from pathlib import Path

import numpy as np
import periodictable
from rdkit import Chem, RDLogger
from rdkit.Chem.rdMolDescriptors import CalcMolFormula
from scipy.integrate import quad
from scipy.optimize import brentq
from sympy import Matrix, ilcm, igcd

HERE = Path(__file__).parent
RDLogger.DisableLog("rdApp.*")
LISTS = json.loads(subprocess.run(
    ["node", "--input-type=module", "-e", f"""
const {{ MOLECULES }} = await import("{(HERE / '../molecules.js').resolve().as_uri()}");
const {{ REACTIONS }} = await import("{(HERE / '../reactions.js').resolve().as_uri()}");
console.log(JSON.stringify({{ molecules: MOLECULES.map((m) => [m.id, m.smiles]), reactions: REACTIONS.map((r) => [r.id, r.text]) }}));"""],
    capture_output=True, text=True, check=True).stdout)

# What the names stand for, from general chemical knowledge, not from the site.
FORMULAS = dict(pair.split("=") for pair in """
hydrogen=H2 oxygen=O2 nitrogen=N2 water=H2O peroxide=H2O2 carbon-dioxide=CO2 carbonic-acid=H2CO3 ammonia=NH3
hydrogen-chloride=HCl phosphoric-acid=H3PO4 methane=CH4 ethane=C2H6 propane=C3H8 butane=C4H10 isobutane=C4H10
isooctane=C8H18 cyclohexane=C6H12 ethene=C2H4 propene=C3H6 ethyne=C2H2 methanol=CH4O ethanol=C2H6O
dimethyl-ether=C2H6O propanol=C3H8O isopropanol=C3H8O glycol=C2H6O2 propylene-glycol=C3H8O2 glycerol=C3H8O3
xylitol=C5H12O5 sorbitol=C6H14O6 menthol=C10H20O formic-acid=CH2O2 acetic-acid=C2H4O2 propanoic-acid=C3H6O2
butanoic-acid=C4H8O2 lactic-acid=C3H6O3 oxalic-acid=C2H2O4 malic-acid=C4H6O5 tartaric-acid=C4H6O6
citric-acid=C6H8O7 ascorbic-acid=C6H8O6 benzoic-acid=C7H6O2 ethanal=C2H4O acetone=C3H6O ethyl-acetate=C4H8O2
isoamyl-acetate=C7H14O2 vanillin=C8H8O3 cinnamaldehyde=C9H8O limonene=C10H16 caffeine=C8H10N4O2 urea=CH4N2O
glycine=C2H5NO2 alanine=C3H7NO2 glucose=C6H12O6 fructose=C6H12O6 salt=NaCl potassium-chloride=KCl
potassium-iodide=KI sodium-fluoride=NaF calcium-chloride=CaCl2 magnesium-chloride=MgCl2 lye=NaOH
slaked-lime=CaO2H2 magnesium-hydroxide=MgO2H2 baking-soda=NaHCO3 washing-soda=Na2CO3 limestone=CaCO3
gypsum=CaSO4 epsom=MgSO4 sodium-acetate=C2H3NaO2""".split())
CHEMBL = {  # looked up in ChEMBL when the page was made
    "caffeine": "Cn1c(=O)c2c(ncn2C)n(C)c1=O", "menthol": "CC1CCC(C(C)C)C(O)C1", "vanillin": "COc1cc(C=O)ccc1O",
    "ascorbic-acid": "O=C1O[C@H]([C@@H](O)CO)C(O)=C1O", "limonene": "C=C(C)[C@H]1CC=C(C)CC1",
}


def flat(smiles):
    """Canonical SMILES without the directions in space."""
    return Chem.MolToSmiles(Chem.MolFromSmiles(smiles), isomericSmiles=False)


def atoms(formula):
    """Atoms in a formula, with brackets, by unfolding the brackets with a regular expression."""
    while "(" in formula:
        formula = re.sub(r"\(([^()]*)\)(\d*)", lambda m: m[1] * int(m[2] or 1), formula)
    out = Counter()
    for el, n in re.findall(r"([A-Z][a-z]?)(\d*)", formula):
        out[el] += int(n or 1)
    return out


def five(x):
    """The weight rounded to five significant digits, as in the abridged table."""
    return float(f"{x:.5g}")


def mass(count):
    return sum(five(getattr(periodictable, el).mass) * n for el, n in count.items())


molecules = {}
for name, smiles in LISTS["molecules"]:
    mol = Chem.AddHs(Chem.MolFromSmiles(smiles))
    count = Counter(a.GetSymbol() for a in mol.GetAtoms())
    assert count == atoms(FORMULAS[name]), (name, count)
    if name in CHEMBL:
        assert flat(smiles) == flat(CHEMBL[name]), name
    molecules[name] = {"hill": CalcMolFormula(mol), "atoms": mol.GetNumAtoms(), "mass": round(mass(count), 5)}
assert set(molecules) == set(FORMULAS)

# --- Same molecule or not: random open chains with the same atoms, compared by RDKit -----------------------
rng = random.Random(20)
VALENCE = {"C": 4, "N": 3, "O": 2}


def random_tree(els, rings):
    m = Chem.RWMol()
    for el in els:
        m.AddAtom(Chem.Atom(el))
    room = [VALENCE[e] for e in els]
    for i in range(1, len(els)):
        spots = [j for j in range(i) if room[j] > 0]
        if not spots:
            return None
        j = rng.choice(spots)
        m.AddBond(i, j, Chem.BondType.SINGLE)
        room[i] -= 1
        room[j] -= 1
    for _ in range(rings):
        free = [(i, j) for i in range(len(els)) for j in range(i) if room[i] > 0 and room[j] > 0 and not m.GetBondBetweenAtoms(i, j)]
        if not free:
            return None
        i, j = rng.choice(free)
        m.AddBond(i, j, Chem.BondType.SINGLE)
        room[i] -= 1
        room[j] -= 1
    return m


pairs = []
while len(pairs) < 160:
    els = [rng.choice("CCCCNO") for _ in range(rng.randint(4, 9))]
    rings = rng.choice([0, 0, 1, 2])
    drawn = []
    for _ in range(2):
        mol = None
        while mol is None:
            order = rng.sample(els, len(els))
            mol = random_tree(order, rings)
        drawn.append(mol)
    same = Chem.MolToSmiles(drawn[0].GetMol()) == Chem.MolToSmiles(drawn[1].GetMol())
    if sum(p["same"] for p in pairs) > 80 and same:
        continue
    if sum(not p["same"] for p in pairs) > 80 and not same:
        continue
    pairs.append({"same": same, "drawn": [[[a.GetSymbol() for a in m.GetAtoms()], [[b.GetBeginAtomIdx(), b.GetEndAtomIdx()] for b in m.GetBonds()]] for m in drawn]})

# --- Balancing -----------------------------------------------------------------------------------------------


def balance(text):
    left, right = ([s.strip() for s in part.split("+")] for part in text.split("->"))
    counts = [atoms(s) for s in left] + [atoms(s) for s in right]
    els = sorted(set().union(*counts))
    matrix = Matrix([[c[el] * (1 if i < len(left) else -1) for i, c in enumerate(counts)] for el in els])
    space = matrix.nullspace()
    assert len(space) == 1, text
    v = space[0] * ilcm(*[x.q for x in space[0]])
    v = [int(x) for x in v / igcd(*v)]
    v = [-x for x in v] if v[0] < 0 else v
    assert all(x > 0 for x in v), text
    return v


reactions = {name: balance(text) for name, text in LISTS["reactions"]}
EXTRA = ["C2H6 + O2 -> CO2 + H2O", "K2Cr2O7 + FeSO4 + H2SO4 -> Fe2(SO4)3 + Cr2(SO4)3 + K2SO4 + H2O", "Fe2(SO4)3 + NaOH -> Fe(OH)3 + Na2SO4",
         "KMnO4 + H2C2O4 + H2SO4 -> K2SO4 + MnSO4 + CO2 + H2O", "C57H110O6 + O2 -> CO2 + H2O"]
extra = {text: None if max(v := balance(text)) > 99 else v for text in EXTRA}

# --- pH: unknown is ln[H+]; every share written with pK values -------------------------------------------------
LN10 = math.log(10)
PKW = 14.0
KA = {"hcl": None, "acetic": 1.8e-5}
KB = {"naoh": None, "ammonia": 1.8e-5}


def ph(sample, exponent, ml):
    volume = 25 + ml
    own, added = 10 ** exponent * 25 / volume, 10 ** exponent * ml / volume

    def total(p):
        h, oh = 10 ** -p, 10 ** (p - PKW)
        if sample in KA:
            ka = KA[sample]
            anion = own if ka is None else own / (1 + 10 ** (-math.log10(ka) - p))
            return h + added - oh - anion
        kb = KB[sample]
        cation = own if kb is None else own / (1 + 10 ** (p - (PKW + math.log10(kb))))
        return h + cation - oh - added

    return brentq(total, -1.5, 15.5, xtol=1e-13, rtol=1e-14)


titration = [[s, e, ml, ph(s, e, ml)] for s in ("hcl", "acetic", "naoh", "ammonia") for e in (0, -1, -2, -4, -7, -8) for ml in (0, 0.1, 5, 12.5, 24.9, 25, 25.1, 40, 50)]

# --- Collisions: the share of colliding pairs of discs with enough energy straight towards each other ------------
R = 8.314462618e-3
gen = np.random.default_rng(3)
collisions = []
for ea, temperature in ((4, 300), (12, 300), (12, 600), (4.8, 300)):
    n = 4_000_000
    v = gen.normal(size=(n, 2)) * math.sqrt(2)  # relative velocity in units of sqrt(kT/m)
    offset = gen.uniform(-1, 1, n)  # impact parameter over the diameter
    speed = np.hypot(v[:, 0], v[:, 1])
    straight = speed * np.sqrt(1 - offset**2)
    hits = (straight**2 / 4 >= ea / (R * temperature)) * speed  # collisions happen in proportion to the speed
    collisions.append([ea, temperature, float(hits.sum() / speed.sum())])

# --- Soda water: two equations for pressure and dissolved gas --------------------------------------------------
soda = []
for celsius in (0, 5, 20, 25, 40):
    for space in (0.05, 0.1, 1):
        for g in (0.5, 7, 12):
            kelvin = celsius + 273.15
            kh = 0.034 * math.exp(2400 * (1 / kelvin - 1 / 298.15))
            # d - kh p = 0 and n_gas(p) + d = n: linear in the pressure and the dissolved amount.
            p, dissolved = np.linalg.solve([[-kh, 1], [1e5 * space * 1e-3 / (8.314462618 * kelvin), 1]], [0, g / 44.009])
            soda.append([celsius, space, g, float(p), float(dissolved) * 44.009])

# --- Heat to reach a temperature: the heat capacity integrated, plus the steps at 0 and 100 °C --------------------


def heat(t):
    c = lambda x: 2.09 if x < 0 else 4.186 if x < 100 else 2.02
    total = quad(c, -30, t, points=[p for p in (0, 100) if -30 < p < t] or None)[0]
    return total + (334 if t > 0 else 0) + (2256 if t > 100 else 0)


heating = [[t, heat(t)] for t in (-30, -12, -1, 1, 20, 37, 99, 101, 130)]

(HERE / "fixtures.json").write_text(json.dumps({
    "molecules": molecules, "pairs": pairs, "reactions": reactions, "extra": extra, "titration": titration,
    "collisions": collisions, "soda": soda, "heating": heating,
}, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"{len(molecules)} molecules, {len(pairs)} pairs ({sum(p['same'] for p in pairs)} the same), {len(reactions)} + {len(extra)} equations, "
      f"{len(titration)} pH values, collisions {[round(c[2], 4) for c in collisions]}, {len(soda)} bottles, {len(heating)} temperatures")
