// Unit tests in Node: the chemistry against independent answers (fixtures.json, made by
// verify-chem.py with RDKit, periodictable, SymPy, SciPy and NumPy), the texts, the links and the storage.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CHALLENGES, CHALLENGE_IDS } from "../challenges.js";
import { SINGLE_STEP, SPEEDS, STEP, advance, frameTime, parseSpeed } from "../clock.js";
import { ticks } from "../draw.js";
import { MORE_PARTS, PALETTE, PARTS, WEIGHT, isElement, isPart, molarMass } from "../elements.js";
import { EquationError, MAX_COEFFICIENT, check, equationText, parseEquation, parseFormula, pretty, solve, tally } from "../equations.js";
import { fill, fixed, reading, sig } from "../format.js";
import { TERMS, searchTerms } from "../glossary.js";
import * as heat from "../heat.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { identify, sameFormula } from "../identify.js";
import { isSameMolecule } from "../isomorphism.js";
import * as kinetics from "../kinetics.js";
import { bondDistances, closest, crossings, tidy } from "../layout.js";
import { MAX_ATOMS, addAtom, attach, completeWithHydrogen, components, countAtoms, emptyMolecule, findBond, hasRing, hillFormula, isComplete, massOf, missing, neighbours, removeAtom, room, setBond, usualFormula } from "../molecule.js";
import { MOLECULES, getMolecule } from "../molecules.js";
import * as ph from "../ph.js";
import { makeRandom } from "../prng.js";
import { QUESTIONS } from "../quiz.js";
import { REACTIONS } from "../reactions.js";
import * as sceneBalance from "../scene-balance.js";
import * as sceneBuild from "../scene-build.js";
import * as sceneHeat from "../scene-heat.js";
import * as scenePh from "../scene-ph.js";
import * as sceneRate from "../scene-rate.js";
import * as sceneSoda from "../scene-soda.js";
import { SCENES, SLIDERS, TIMED, defaultSettings, sliderValue } from "../settings.js";
import { angleBetween, bondLength, embed, shapeAt } from "../shape.js";
import { fromSmiles } from "../smiles.js";
import * as soda from "../soda.js";
import { SCENE_SOURCES, SOURCES, SOURCE_IDS, getSource, isSafeUrl } from "../sources.js";
import { KEYS, MAX_STORED, NS, emptyProgress, formatProgress, parseFlag, parseProgress, score } from "../storage.js";
import { MAX_HASH, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const fixtures = JSON.parse(read("tests/fixtures.json"));
const MODULES = { build: sceneBuild, balance: sceneBalance, ph: scenePh, rate: sceneRate, soda: sceneSoda, heat: sceneHeat };
const graph = Object.fromEntries(MOLECULES.map((m) => [m.id, fromSmiles(m.smiles)]));
const near = (a, b, tolerance, what = "") => expect(Math.abs(a - b), `${what}: ${a} and ${b}`).toBeLessThanOrEqual(tolerance);

/** A molecule from ["C", "O"] and [[0, 1, order]]. */
function build(els, bonds) {
  let mol = emptyMolecule();
  els.forEach((el, i) => (mol = addAtom(mol, el, i, 0)));
  for (const [a, b, n = 1] of bonds) mol = setBond(mol, a, b, n);
  expect(mol.error).toBeUndefined();
  return mol;
}
/** The same molecule with its atoms in another order. */
function shuffled(mol, seed) {
  const random = makeRandom(seed);
  const order = mol.atoms.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { atoms: order.map((i) => mol.atoms[i]), bonds: mol.bonds.map(({ a, b, n }) => { const [p, q] = [order.indexOf(a), order.indexOf(b)]; return { a: Math.min(p, q), b: Math.max(p, q), n }; }).reverse() };
}

test.describe("molecules", () => {
  test("70 known molecules have the formula and molar mass that RDKit and periodictable give", () => {
    expect(Object.keys(fixtures.molecules).sort()).toEqual(MOLECULES.map((m) => m.id).sort());
    expect(MOLECULES.length).toBeGreaterThanOrEqual(60);
    for (const m of MOLECULES) {
      const f = fixtures.molecules[m.id];
      expect(countAtoms(graph[m.id]), m.id).toEqual(parseFormula(f.hill));
      expect(graph[m.id].atoms.length, m.id).toBe(f.atoms);
      near(massOf(graph[m.id]), f.mass, 1e-6, m.id);
      if (m.formula) expect(parseFormula(m.formula), m.id).toEqual(countAtoms(graph[m.id]));
    }
  });
  test("each is found by its bonds in any order of the atoms, and no two are the same", () => {
    for (const m of MOLECULES) {
      expect(isComplete(graph[m.id]), m.id).toBe(true);
      expect(identify(shuffled(graph[m.id], 11))?.id, m.id).toBe(m.id);
      for (const other of MOLECULES) expect(isSameMolecule(graph[m.id], graph[other.id]), `${m.id} ${other.id}`).toBe(m === other);
    }
  });
  test("isomers are told apart: ethanol and dimethyl ether, butane and isobutane", () => {
    expect(hillFormula(countAtoms(graph.ethanol))).toBe(hillFormula(countAtoms(graph["dimethyl-ether"])));
    const drawn = completeWithHydrogen(build(["O", "C", "C"], [[0, 1], [2, 0]]));
    expect(identify(drawn).id).toBe("dimethyl-ether");
    expect(identify(completeWithHydrogen(build(["O", "C", "C"], [[0, 1], [1, 2]]))).id).toBe("ethanol");
    expect(isSameMolecule(graph.butane, graph.isobutane)).toBe(false);
    expect(sameFormula(graph.ethanol).map((m) => m.id).sort()).toEqual(["dimethyl-ether", "ethanol"]);
  });
  test("160 random pairs of drawings: the same molecule exactly when RDKit says so", () => {
    let same = 0;
    for (const { same: truth, drawn } of fixtures.pairs) {
      const [p, q] = drawn.map(([els, bonds]) => completeWithHydrogen(build(els, bonds)));
      expect(isSameMolecule(p, q), JSON.stringify(drawn)).toBe(truth);
      same += truth ? 1 : 0;
    }
    expect(same).toBeGreaterThan(50);
    expect(same).toBeLessThan(110);
  });
  test("a benzene ring is the same with its double bonds in the other places", () => {
    // Benzoic acid is its own mirror image, so only vanillin, with two neighbouring groups, is a hard case.
    for (const id of ["benzoic-acid", "vanillin"]) {
      const { atoms, bonds } = graph[id];
      const carbons = (i) => neighbours(graph[id], i).filter((x) => atoms[x.i].el === "C").length;
      const ring = bonds.filter(({ a, b }) => atoms[a].el === "C" && atoms[b].el === "C" && carbons(a) > 1 && carbons(b) > 1);
      expect(ring, id).toHaveLength(6);
      const other = { atoms, bonds: bonds.map((x) => (ring.includes(x) ? { ...x, n: 3 - x.n } : x)) };
      expect(isComplete(other), id).toBe(true);
      expect(identify(other)?.id, id).toBe(id);
    }
  });
  test("bonds follow the valences, and refused changes leave the molecule as it was", () => {
    const water = graph.water;
    expect(addAtom(water, "Xx").error).toBe("element");
    expect(attach(water, 0, "H").error).toBe("valence");
    expect(setBond(water, 1, 1, 1).error).toBe("same");
    expect(setBond(water, 0, 1, 4).error).toBe("order");
    expect(setBond(water, 0, 1, 2).error).toBe("valence");
    expect(water.atoms).toHaveLength(3);
    expect([..."HCNOF"].map((el) => PARTS[el].valences)).toEqual([[1], [4], [3], [2], [1]]);
    expect(room(build(["C"], []), 0)).toBe(4);
    let big = emptyMolecule();
    while (!big.error) big = addAtom(big, "C");
    expect(big.error).toBe("full");
    expect(completeWithHydrogen(Array.from({ length: 20 }).reduce((mol) => addAtom(mol, "C"), emptyMolecule())).error).toBe("full");
    expect(MAX_ATOMS).toBe(48);
  });
  test("complete with hydrogen, remove, and separate parts", () => {
    expect(hillFormula(countAtoms(completeWithHydrogen(build(["C", "C"], [[0, 1, 2]]))))).toBe("C2H4");
    expect(hillFormula(countAtoms(completeWithHydrogen(build(["P", "S", "Cl"], []))))).toBe("ClH6PS");
    const cut = removeAtom(graph.ethanol, graph.ethanol.atoms.findIndex((a) => a.el === "O"));
    expect(cut.atoms).toHaveLength(8);
    expect(cut.bonds.every(({ a, b }) => a < 8 && b < 8)).toBe(true);
    expect(components(cut)).toHaveLength(2);
    expect(missing(cut, cut.atoms.findIndex((_, i) => missing(cut, i)))).toBe(1);
    expect([hasRing(graph.cyclohexane), hasRing(graph.sorbitol)]).toEqual([true, false]);
    expect(findBond(graph.oxygen, 1, 0).n).toBe(2);
  });
  test("formulas are written in the usual order", () => {
    const written = (els, bonds) => usualFormula(countAtoms(completeWithHydrogen(build(els, bonds))));
    expect(["F", "Br", "S", "P", "Si"].map((el) => written([el], []))).toEqual(["HF", "HBr", "H2S", "PH3", "SiH4"]);
    expect(written(["O", "Cl"], [[0, 1]])).toBe("HClO");
    expect(written(["C", "Cl", "O"], [[0, 1], [0, 2]])).toBe("CH3ClO");
    for (const m of MOLECULES.filter((x) => !x.formula)) expect(usualFormula(parseFormula(fixtures.molecules[m.id].hill)), m.id).toBe(fixtures.molecules[m.id].hill);
  });
  test("weights are IUPAC's five digits, and odd input gives no mass", () => {
    for (const [el, w] of Object.entries({ H: 1.008, C: 12.011, N: 14.007, O: 15.999, Na: 22.99, Cl: 35.45, Fe: 55.845 })) expect(WEIGHT[el], el).toBe(w);
    near(molarMass({ H: 2, O: 1 }), 18.015, 1e-9);
    for (const x of ["", "Xx", "constructor", "__proto__", null]) expect(isElement(x) || isPart(x), String(x)).toBe(false);
  });
  test("nothing dangerous is named: no poisons, explosives or drugs on the list", () => {
    const names = MOLECULES.flatMap((m) => [m.id, m.en.name, m.sv.name]).join(" ").toLowerCase();
    expect(names).not.toMatch(/nitro(?!gen)|cyan|phosgen|fosgen|azid|chlorine gas|klorgas|chloramin|kloramin|sarin|amphetamin|amfetamin|nitrat|perchlorat|perklorat|triacetone|triaceton/);
    // Chlorine gas is complete, but the lab says only that it has no name for it.
    expect(identify(build(["Cl", "Cl"], [[0, 1]]))).toBeNull();
  });
});

test.describe("shapes", () => {
  test("VSEPR angles: water, ammonia, methane, carbon dioxide, ethene", () => {
    for (const [id, i, key, angle] of [["water", 0, "bent", 104.5], ["ammonia", 0, "pyramid", 107.3], ["methane", 0, "tetrahedral", 109.5], ["ethene", 0, "trigonal", 120]]) {
      const shape = shapeAt(graph[id], i);
      expect(shape.key, id).toBe(key);
      near(shape.angle, angle, 0.35, id);
    }
    const carbon = graph["carbon-dioxide"].atoms.findIndex((a) => a.el === "C");
    expect(shapeAt(graph["carbon-dioxide"], carbon)).toMatchObject({ key: "linear", angle: 180 });
    expect(shapeAt(graph.water, 1)).toBeNull();
  });
  test("the places in space keep the bond lengths and, outside rings, the angles", () => {
    for (const id of ["water", "ammonia", "methane", "ethanol", "ethene", "ethyne", "acetic-acid", "cyclohexane", "urea", "citric-acid"]) {
      const mol = graph[id];
      const places = embed(mol);
      for (const { a, b, n } of mol.bonds) {
        const d = Math.hypot(places[a].x - places[b].x, places[a].y - places[b].y, places[a].z - places[b].z);
        near(d / bondLength(mol, a, b, n), 1, 0.03, `${id} ${a}-${b}`);
      }
      mol.atoms.forEach((_, i) => {
        const shape = shapeAt(mol, i);
        const next = neighbours(mol, i).map((x) => x.i);
        if (!shape || !["bent", "tetrahedral", "pyramid", "trigonal", "linear"].includes(shape.key)) return;
        for (let p = 0; p < next.length; p += 1) for (let q = p + 1; q < next.length; q += 1) near(angleBetween(places, next[p], i, next[q]), shape.angle, 7, `${id} at ${i}`);
      });
    }
  });
  test("drawings on paper have no crossing bonds and no atoms on top of each other", () => {
    for (const m of MOLECULES) {
      const flat = tidy(graph[m.id]);
      expect(crossings(flat.atoms, flat.bonds), m.id).toBe(0);
      expect(closest(flat.atoms), m.id).toBeGreaterThan(0.6);
      expect(flat.bonds).toEqual(graph[m.id].bonds);
    }
    expect(bondDistances(graph.water)[1][2]).toBe(2);
  });
});

test.describe("equations", () => {
  test("every reaction is balanced with SymPy's smallest whole numbers, and the atoms are kept", () => {
    expect(REACTIONS.length).toBeGreaterThanOrEqual(25);
    expect(Object.keys(fixtures.reactions).sort()).toEqual(REACTIONS.map((r) => r.id).sort());
    for (const r of REACTIONS) {
      const equation = parseEquation(r.text);
      const { status, coefficients } = solve(equation);
      expect([status, coefficients], r.id).toEqual(["ok", fixtures.reactions[r.id]]);
      expect(check(equation, coefficients)).toEqual({ balanced: true, minimal: true, factor: 1 });
      for (const row of tally(equation, coefficients)) expect(row.left, `${r.id} ${row.el}`).toBe(row.right);
      expect(check(equation, coefficients.map((n) => n * 2))).toEqual({ balanced: true, minimal: false, factor: 2 });
      expect(check(equation, coefficients.map((n, i) => (i ? n : n + 1))).balanced, r.id).toBe(false);
      const masses = [equation.left, equation.right].map((side, k) => side.reduce((sum, s, i) => sum + molarMass(s.counts) * coefficients[i + (k ? equation.left.length : 0)], 0));
      near(masses[0], masses[1], 1e-6, r.id);
    }
  });
  test("harder ones too, up to the limit of 99", () => {
    for (const [text, answer] of Object.entries(fixtures.extra)) expect(solve(parseEquation(text)), text).toEqual(answer ? { status: "ok", coefficients: answer } : { status: "large", coefficients: null });
    expect(Object.values(fixtures.extra)).toContain(null);
  });
  test("an equation without an answer, or with several, is said to be so", () => {
    expect(solve(parseEquation("H2 -> O2")).status).toBe("impossible");
    expect(solve(parseEquation("H2 + O2 -> CO2")).status).toBe("impossible");
    expect(solve(parseEquation("H2O + CO2 -> H2 + O2 + C")).status).toBe("many");
  });
  test("reads arrows, state symbols, brackets, crystal water and small digits", () => {
    for (const text of ["2 H2(g) + O2(g) -> 2 H2O(l)", "H2+O2=H2O", "H₂ + O₂ → H₂O", "H2 + O2 => H2O"]) expect(solve(parseEquation(text)).coefficients, text).toEqual([2, 1, 2]);
    expect(parseFormula("Ca(OH)2")).toEqual({ Ca: 1, O: 2, H: 2 });
    expect(parseFormula("Fe2(SO4)3")).toEqual({ Fe: 2, S: 3, O: 12 });
    expect(parseFormula("CuSO4·5H2O")).toEqual({ Cu: 1, S: 1, O: 9, H: 10 });
    expect(pretty("Al2(SO4)3")).toBe("Al₂(SO₄)₃");
    expect(equationText(parseEquation("H2 + O2 -> H2O"), [2, 1, 2])).toBe("2 H₂ + O₂ → 2 H₂O");
  });
  test("bad input is refused with a reason, in words in both languages", () => {
    const cases = { "": "empty", "H2 + O2": "arrow", "A -> B -> C": "arrow", "H2 + -> H2O": "missing", "h2 -> H2": "character", "Xy -> H2": "element", "Fe2(SO4 -> Fe": "brackets", "H2)-> H2": "brackets", "() -> H2": "formula", "H02 -> H2": "number", "0 H2 -> H2": "number", "H2 -> H2": "twice", "H + He + Li + Be + B + C + N + O -> F": "many", "<b> -> H2": "character" };
    for (const [text, code] of Object.entries(cases)) {
      let caught = null;
      try {
        parseEquation(text);
      } catch (error) {
        caught = error;
      }
      expect(caught, text).toBeInstanceOf(EquationError);
      expect(caught.code, text).toBe(code);
      for (const lang of UI_LANGS) expect(UI[lang].balance.errors[code], code).toBeTruthy();
    }
    for (const x of [null, 3, {}, "H".repeat(161)]) expect(() => parseEquation(x)).toThrow(EquationError);
    expect(() => parseFormula("H".repeat(5000))).toThrow(EquationError);
  });
});

test.describe("acids and bases", () => {
  test("216 points of the titrations agree with SciPy", () => {
    expect(fixtures.titration).toHaveLength(216);
    for (const [sample, exponent, ml, value] of fixtures.titration) near(ph.phAt(sample, exponent, ml), value, 1e-9, `${sample} 1e${exponent} ${ml}`);
  });
  test("known answers: 0.1 mol/L, half-way and the equivalence point", () => {
    near(ph.phAt("hcl", -1, 0), 1, 1e-6);
    near(ph.phAt("hcl", -1, 25), 7, 1e-9);
    near(ph.phAt("acetic", -1, 12.5), -Math.log10(1.8e-5), 0.002);
    expect(ph.phAt("acetic", -1, 25)).toBeGreaterThan(8.6);
    expect(ph.phAt("ammonia", -1, 25)).toBeLessThan(5.4);
    near(ph.solvePh({}), 7, 1e-12);
  });
  test("near pH 7 the school formula fails: 10⁻⁸ mol/L of acid gives 6.98, never above 7", () => {
    expect(ph.simplePh("hcl", -8)).toBe(8);
    near(ph.phAt("hcl", -8, 0), 6.978, 0.001);
    expect(ph.simplePh("acetic", -1)).toBeNull();
    for (let e = -8; e <= 0; e += 1) {
      for (const id of ["hcl", "acetic"]) expect(ph.phAt(id, e, 0), `${id} ${e}`).toBeLessThan(7);
      for (const id of ["naoh", "ammonia"]) expect(ph.phAt(id, e, 0), `${id} ${e}`).toBeGreaterThan(7);
    }
  });
  test("the curve goes one way only, for every sample and strength", () => {
    for (const id of ph.SAMPLE_IDS) for (const e of [0, -1, -4, -8]) {
      const points = ph.curve(id, e, 100).map((p) => p.ph);
      const sign = ph.SAMPLES[id].kind === "acid" ? 1 : -1;
      expect(points.every((p, i) => i === 0 || (p - points[i - 1]) * sign >= -1e-9), `${id} ${e}`).toBe(true);
    }
  });
  test("the indicators change where the tables say", () => {
    expect(Object.fromEntries(Object.entries(ph.INDICATORS).map(([id, x]) => [id, [x.from, x.to]]))).toEqual({ universal: [1, 14], methylOrange: [3.1, 4.4], bromothymol: [6, 7.6], phenolphthalein: [8.3, 10] });
    expect(["methylOrange", "bromothymol", "phenolphthalein"].map((id) => [3, 7, 11].map((p) => ph.colourName(id, p)))).toEqual([["acid", "base", "base"], ["acid", "between", "base"], ["acid", "acid", "base"]]);
    expect(ph.colourAt("phenolphthalein", 2)).toEqual([...ph.CLEAR]);
    expect([1, 7, 14].map((p) => ph.colourName("universal", p))).toEqual(["1", "7", "14"]);
    for (const id of ph.INDICATOR_IDS) for (const p of [-2, 0, 4.1, 7, 9, 14, 16]) expect(ph.colourAt(id, p).every((x) => Number.isInteger(x) && x >= 0 && x <= 255)).toBe(true);
  });
  test("household liquids lie inside their own ranges, in both languages", () => {
    for (const x of ph.HOUSEHOLD) {
      expect(x.low <= x.ph && x.ph <= x.high && x.low >= 0 && x.high <= 14, x.id).toBe(true);
      for (const lang of UI_LANGS) expect(UI[lang].ph.samples[x.id]).toBeTruthy();
    }
    expect(ph.getLiquid("pure").ph).toBe(7);
  });
});

test.describe("speed of reactions", () => {
  test("e^(−Ea/RT) is the share of hard collisions in NumPy's four million pairs", () => {
    for (const [ea, temperature, share] of fixtures.collisions) near(kinetics.boltzmann(ea, temperature) / share, 1, 0.02, `${ea} at ${temperature}`);
  });
  test("the box follows the same law, when the mixture is kept as it was", () => {
    // Products are turned back at once: otherwise the fastest pairs are used up first.
    for (const [ea, temperature, catalyst] of [[4, 300, false], [12, 600, false], [12, 300, true]]) {
      let [meetings, hits] = [0, 0];
      for (let seed = 1; seed <= 4; seed += 1) {
        const box = kinetics.makeBox({ pairs: 60, temperature }, seed);
        for (let i = 0; i < 6000; i += 1) {
          kinetics.stepBox(box, { temperature, ea, catalyst });
          for (const p of box.particles) p.kind = p.kind === "C" ? "A" : p.kind === "D" ? "B" : p.kind;
        }
        meetings += box.meetings;
        hits += box.hits;
      }
      const theory = kinetics.boltzmann(catalyst ? ea * 0.4 : ea, temperature);
      const error = Math.sqrt((theory * (1 - theory)) / meetings);
      expect(meetings).toBeGreaterThan(5000);
      near(hits / meetings, theory, 4 * error + 0.03 * theory, `${ea} ${temperature} ${catalyst}`);
    }
  });
  test("collisions keep the energy, the pairs are counted, and everything stays in the box", () => {
    const settings = { ea: 6, temperature: 400, catalyst: false };
    const box = kinetics.makeBox({ pairs: 60, temperature: 400 }, 3);
    const before = kinetics.kineticEnergy(box);
    for (let i = 0; i < 3000; i += 1) kinetics.stepBox(box, settings);
    near(kinetics.kineticEnergy(box) / before, 1, 1e-9);
    const count = (kind) => box.particles.filter((p) => p.kind === kind).length;
    expect([count("A"), count("B"), count("C"), count("D")]).toEqual([60 - box.products, 60 - box.products, box.products, box.products]);
    expect(box.products).toBeGreaterThan(20);
    expect(box.particles.every((p) => p.x >= 0 && p.x <= kinetics.BOX.width && p.y >= 0 && p.y <= kinetics.BOX.height)).toBe(true);
  });
  test("hotter and with a catalyst it goes faster", () => {
    const products = (settings) => [1, 2, 3].reduce((sum, seed) => {
      const box = kinetics.makeBox({ pairs: 40, temperature: settings.temperature }, seed);
      for (let i = 0; i < 1200; i += 1) kinetics.stepBox(box, settings);
      return sum + box.products;
    }, 0);
    const base = products({ temperature: 300, ea: 12, catalyst: false });
    expect(products({ temperature: 550, ea: 12, catalyst: false })).toBeGreaterThan(base * 2);
    expect(products({ temperature: 300, ea: 12, catalyst: true })).toBeGreaterThan(base * 2);
    // The rule of thumb: about twice as fast for 10 degrees when Ea is about 50 kJ/mol.
    near(kinetics.speedUp(50, 298.15, 308.15), 1.92, 0.01);
  });
});

test.describe("soda water and heating", () => {
  test("Henry's law and the gas law: the balance is that of the independent solution", () => {
    for (const [celsius, space, g, pressure, dissolved] of fixtures.soda) {
      const b = soda.balance(g / soda.CO2_MASS, celsius, space);
      near(b.pressure / pressure, 1, 1e-6, `${celsius} ${space} ${g}`);
      near(soda.grams(b.dissolved) / dissolved, 1, 1e-6);
    }
  });
  test("Le Chatelier: every disturbance is partly undone, and Q goes back to K", () => {
    const start = { celsius: 20, space: 0.1 };
    const run = (change, action = () => {}) => {
      const bottle = soda.makeBottle(start);
      const settings = { ...start, ...change };
      action(bottle, settings);
      const first = soda.direction(bottle, settings);
      const total = bottle.dissolved + bottle.gas;
      const p = soda.pressureOf(bottle, settings);
      for (let i = 0; i < 6000; i += 1) soda.stepBottle(bottle, settings);
      if (!bottle.open) near(bottle.dissolved + bottle.gas, total, 1e-12, "the carbon dioxide is kept");
      expect(soda.direction(bottle, settings)).toBe("balance");
      near(soda.quotient(bottle, settings) / soda.henry(settings.celsius), 1, 0.011);
      return { first, p, after: soda.pressureOf(bottle, settings) };
    };
    expect(run({}).first).toBe("balance");
    expect(run({ celsius: 35 }).first).toBe("leaves");
    expect(run({ celsius: 5 }).first).toBe("dissolves");
    const squeezed = run({ space: 0.05 });
    expect(squeezed.first).toBe("dissolves");
    expect(squeezed.after).toBeLessThan(squeezed.p);
    expect(run({ space: 0.5 }).first).toBe("leaves");
    expect(run({}, (b) => soda.addGas(b, 2)).first).toBe("dissolves");
    expect(run({}, (b, s) => soda.setOpen(b, true, s)).first).toBe("leaves");
    expect(soda.henry(0)).toBeGreaterThan(soda.henry(25));
    near(soda.henry(25), 0.034, 1e-12);
  });
  test("the bottle never holds more than the limit, and an open one takes no gas", () => {
    const bottle = soda.makeBottle();
    for (let i = 0; i < 20; i += 1) soda.addGas(bottle, 1);
    near(soda.grams(bottle.dissolved + bottle.gas), soda.MAX_G, 1e-9);
    soda.setOpen(bottle, true, { celsius: 20, space: 0.1 });
    expect(soda.addGas(bottle, 1)).toBe(false);
  });
  test("the heating curve: SciPy's heat gives back the temperature, and latent heats count", () => {
    for (const [t, q] of fixtures.heating) near(heat.stateAt(q).temperature, t, 1e-6, `${t} °C`);
    near(heat.TOTAL, 3131.9, 1e-6);
    expect(heat.stateAt(heat.startOf("melting") + 167)).toMatchObject({ part: "melting", temperature: 0, share: 0.5 });
    expect(heat.phases(heat.startOf("boiling") + 2256 / 4)).toEqual({ ice: 0, liquid: expect.closeTo(0.75, 9), steam: expect.closeTo(0.25, 9) });
    near(heat.WATER.boil / heat.WATER.melt, 6.75, 0.01, "nearly seven times");
    // 1 kW melts half a kilogram in 167 s.
    near(heat.secondsFor("melting", 0.5, 1000), 167, 1e-9);
    const pot = heat.makePot();
    for (let i = 0; i < 120; i += 1) heat.stepPot(pot, { mass: 0.5, power: 1000 });
    near(pot.heat, 60, 1e-9, "one second is 30 s of 1 kW into half a kilogram");
    for (let i = 0; i < 20000; i += 1) heat.stepPot(pot, { mass: 0.1, power: 2000 });
    expect(heat.stateAt(pot.heat).temperature).toBe(130);
    for (let i = 0; i < 20000; i += 1) heat.stepPot(pot, { mass: 0.1, power: -2000 });
    expect(heat.stateAt(pot.heat).temperature).toBe(-30);
  });
});

test.describe("the clock and numbers", () => {
  test("the same time gives the same number of steps at any frame rate, and odd frames count for nothing", () => {
    for (const speed of SPEEDS) for (const ms of [1000 / 60, 1000 / 144, 50]) {
      let [rest, steps] = [0, 0];
      for (let i = 0; i < Math.round(10000 / ms); i += 1) {
        const r = advance(rest, ms, speed);
        rest = r.rest;
        steps += r.steps;
      }
      near(steps, (10 * speed) / STEP, 1 + speed * 3);
    }
    for (const bad of [NaN, Infinity, -5, null, "16"]) expect(frameTime(bad)).toBe(0);
    expect(frameTime(5000)).toBe(100);
    expect([parseSpeed("0.25"), parseSpeed("3"), parseSpeed(null)]).toEqual([0.25, null, null]);
    expect(SINGLE_STEP * STEP).toBe(0.25);
  });
  test("numbers as text in both languages, never NaN", () => {
    expect([fixed(-0.04, "en", 1), fixed(1234.5, "sv", 1), fixed(-3.25, "sv", 2)]).toEqual(["0.0", "1\u00a0234,5", "−3,25"]);
    expect([sig(0.00001234, "en"), sig(9999999, "en"), sig(0.034, "sv"), sig(0, "en")]).toEqual(["1.23\u00a0×\u00a010⁻⁵", "1\u00a0×\u00a010⁷", "0,034", "0"]);
    for (const bad of [NaN, Infinity, -Infinity]) expect([fixed(bad, "en"), sig(bad, "sv"), reading(bad, "en")]).toEqual(["–", "–", "–"]);
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
    expect(ticks(0, 14, 5).values).toEqual([0, 5, 10]);
  });
  test("a slider keeps to its range and steps", () => {
    for (const scene of SCENES) for (const [key, spec] of Object.entries(SLIDERS[scene])) {
      expect(sliderValue(spec, spec.def), key).toBe(spec.def);
      for (const bad of [NaN, Infinity, spec.min - 1, spec.max + 1, "1", null]) expect(sliderValue(spec, bad)).toBeNull();
    }
    expect(sliderValue(SLIDERS.soda.space, 0.26)).toBe(0.25);
  });
});

test.describe("scenes and challenges", () => {
  const state = (scene, change = {}, lang = "en") => {
    const settings = { ...defaultSettings(scene), ...change };
    return { world: MODULES[scene].make(settings), settings, t: UI[lang], lang, playing: false };
  };
  const steps = (scene, s, n) => {
    for (let i = 0; i < n; i += 1) MODULES[scene].step(s.world, s.settings);
    return MODULES[scene].solved(s);
  };

  test("fifteen challenges, none solved from the start", () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(10);
    expect(new Set(CHALLENGE_IDS).size).toBe(CHALLENGES.length);
    for (const scene of SCENES) expect(MODULES[scene].solved(state(scene)), scene).toEqual([]);
  });
  test("the builder: only what is drawn from an empty paper counts", () => {
    const drawn = (mol) => sceneBuild.solved({ world: { mol, own: true } }).sort();
    expect(sceneBuild.solved({ world: { mol: graph.ethanol, own: false } })).toEqual([]);
    expect(drawn(graph.water)).toEqual(["water"]);
    expect(drawn(graph.ethanol)).toEqual(["ethanol"]);
    expect(drawn(graph["dimethyl-ether"])).toEqual(["ether"]);
    expect(drawn(graph.nitrogen)).toEqual(["triple"]);
    expect(drawn(graph.cyclohexane)).toEqual(["ring"]);
    expect(drawn(build(["C", "C"], [[0, 1, 3]])), "not complete").toEqual([]);
  });
  test("equations: balanced by oneself, not by Show the answer", () => {
    const at = (change, shown = false) => {
      const s = state("balance", change);
      s.world.shown = shown;
      return sceneBalance.solved(s);
    };
    expect(at({ coefficients: [1, 5, 3, 4] })).toEqual(["propane"]);
    expect(at({ coefficients: [2, 10, 6, 8] })).toEqual([]);
    expect(at({ coefficients: [1, 5, 3, 4] }, true)).toEqual([]);
    expect(at({ reaction: null, own: "C2H6 + O2 -> CO2 + H2O", coefficients: [2, 7, 4, 6] })).toEqual(["own"]);
    expect(at({ reaction: null, own: "C + O2 -> CO2", coefficients: [1, 1, 1] })).toEqual([]);
  });
  test("pH: half-way, the first pink drop, and the very thin acid", () => {
    const at = (change) => scenePh.solved(state("ph", change));
    expect(at({ sample: "acetic", ml: 12.5 })).toEqual(["halfway"]);
    expect(at({ sample: "hcl", ml: 12.5 })).toEqual([]);
    const pink = { sample: "hcl", indicator: "phenolphthalein" };
    expect(at({ ...pink, ml: 24.9 })).toEqual([]);
    expect(at({ ...pink, ml: 25.1 })).toEqual(["endpoint"]);
    expect(at({ ...pink, ml: 25.3 })).toEqual([]);
    expect(at({ ...pink, sample: "acetic", ml: 25 })).toEqual(["endpoint"]);
    expect(at({ exponent: -8 })).toEqual(["thin"]);
  });
  test("speed: the hint works, and without the catalyst it does not", () => {
    const hint = state("rate", { catalyst: true, pairs: 60 });
    expect(steps("rate", hint, 2400)).toEqual(["fast"]);
    expect(steps("rate", state("rate", { pairs: 60 }), 2400)).toEqual([]);
  });
  test("the bottle: flat, and full of fizz when cold", () => {
    const flat = state("soda");
    soda.setOpen(flat.world, true, flat.settings);
    steps("soda", flat, 2400);
    expect(sceneSoda.solved(flat), "still open").toEqual([]);
    soda.setOpen(flat.world, false, flat.settings);
    expect(sceneSoda.solved(flat)).toEqual(["flat"]);
    const cold = state("soda");
    cold.settings.celsius = 2;
    expect(steps("soda", cold, 2400)).toEqual(["fizz"]);
  });
  test("the pot: half melted counts only when it has been stopped there", () => {
    const s = state("heat");
    s.world.heat = heat.startOf("melting") + 167;
    expect(sceneHeat.solved({ ...s, playing: true })).toEqual([]);
    expect(sceneHeat.solved(s)).toEqual(["melting"]);
    expect(sceneHeat.solved({ ...s, playing: true, settings: { ...s.settings, power: 0 } })).toEqual(["melting"]);
    s.world.heat = heat.startOf("steam") + 1;
    expect(sceneHeat.solved(s)).toEqual(["steam"]);
  });
  test("the same start gives the same course, and no scene ever shows a broken number", () => {
    const extremes = { rate: [{ temperature: 600, ea: 2, pairs: 60 }, { temperature: 250, ea: 20, pairs: 10, catalyst: true }], soda: [{ celsius: 0, space: 1 }, { celsius: 40, space: 0.05 }], heat: [{ power: 2000, mass: 0.1 }, { power: -2000, mass: 1 }], ph: [{ exponent: -8, ml: 50 }, { sample: "drain" }, { sample: "ammonia", exponent: 0, ml: 25 }], balance: [{ reaction: null, own: "Fe2(SO4)3 + NaOH -> Fe(OH)3 + Na2SO4" }], build: MOLECULES.map((m) => ({ example: m.id })) };
    for (const scene of SCENES) for (const change of [{}, ...extremes[scene]]) for (const lang of UI_LANGS) {
      const s = state(scene, change, lang);
      if (TIMED.includes(scene)) {
        const twin = state(scene, change, lang);
        steps(scene, s, 900);
        steps(scene, twin, 900);
        expect(twin.world).toEqual(s.world);
      }
      const { look, summary, readings, table } = MODULES[scene];
      const words = [...look(s), summary(s), ...readings(s).flat(), JSON.stringify(table(s))].join(" ");
      expect(words, `${scene} ${JSON.stringify(change)}`).not.toMatch(/NaN|undefined|Infinity|\[object|\{\w+\}|null/);
      for (const [key] of readings(s)) expect(UI[lang].r[key], key).toBeTruthy();
      const { head, rows } = table(s);
      for (const row of rows) expect(row).toHaveLength(head.length);
      if (lang === "sv") expect(words.replace(/"/g, ""), scene).not.toMatch(/\d\.\d/);
    }
  });
});

test.describe("links and storage", () => {
  const round = (scene, change) => {
    const settings = { ...defaultSettings(scene), ...change };
    const back = parseHash(formatHash(scene, settings) || `#s=${scene}`);
    expect(back.invalid).toEqual([]);
    expect(back.scene).toBe(scene);
    return back.settings;
  };
  test("every state is written and read back", () => {
    for (const m of MOLECULES) expect(round("build", { example: m.id }).example).toBe(m.id);
    for (const m of [graph.caffeine, graph.sorbitol, emptyMolecule()]) {
      const { mol } = round("build", { example: null, mol: m });
      expect(mol.atoms.map((a) => a.el)).toEqual(m.atoms.map((a) => a.el));
      expect(mol.bonds.map(({ a, b, n }) => [a, b, n])).toEqual(m.bonds.map(({ a, b, n }) => [a, b, n]));
    }
    for (const r of REACTIONS) expect(round("balance", { reaction: r.id, coefficients: fixtures.reactions[r.id] })).toMatchObject({ reaction: r.id, coefficients: fixtures.reactions[r.id].some((n) => n > 1) ? fixtures.reactions[r.id] : null });
    expect(round("balance", { reaction: null, own: "Ca(OH)2 + CO2 = CaCO3 + H2O" }).own).toBe("Ca(OH)2 + CO2 = CaCO3 + H2O");
    for (const change of [{ sample: "acetic", indicator: "phenolphthalein", exponent: -3, ml: 12.5 }, { sample: "milk" }]) expect(round("ph", change)).toMatchObject(change);
    expect(round("rate", { catalyst: true, temperature: 450, ea: 5, pairs: 20 })).toEqual({ catalyst: true, temperature: 450, ea: 5, pairs: 20 });
    expect(round("soda", { celsius: 4, space: 0.25 })).toEqual({ celsius: 4, space: 0.25 });
    expect(round("heat", { power: -500, mass: 0.2 })).toEqual({ power: -500, mass: 0.2 });
    expect(formatHash("build", defaultSettings("build"))).toBe("");
    // The largest molecule possible still fits in a link that is accepted.
    let chain = emptyMolecule();
    for (let i = 0; i < 48; i += 1) chain = i ? setBond(addAtom(chain, "Cl"), 0, 0, 1).error && addAtom(chain, "Ca") : addAtom(chain, "Ca");
    expect(formatHash("build", { example: null, mol: chain }).length).toBeLessThan(MAX_HASH);
  });
  test("hostile values are rejected one by one and reported, and the rest is used", () => {
    expect(parseHash("#s=ph&sample=x&i=__proto__&ml=1e3&exponent=-2")).toMatchObject({ scene: "ph", invalid: ["exponent", "ml", "sample", "i"].filter((k) => k !== "exponent"), settings: { sample: "hcl", indicator: "universal", ml: 0, exponent: -2 } });
    for (const [hash, bad] of [["s=build&mol=constructor", "mol"], ["s=build&a=C.Xx", "a"], ["s=build&a=H.H.H&b=0_1_1.0_2_1", "a"], ["s=build&a=C.C&b=0_1_1.1_0_1", "a"], ["s=build&a=C&b=0_0_1", "a"], ["s=build&a=C.C&b=0_9_1", "a"], ["s=balance&eq=%3Cscript%3E", "eq"], ["s=balance&r=nope", "r"], ["s=balance&k=1.2", "k"], ["s=balance&k=1.0.3.4", "k"], ["s=rate&cat=yes", "cat"], ["s=heat&power=9999", "power"], ["s=soda&x%3Cb%3E=1", "x?b?"]]) expect(parseHash(`#${hash}`).invalid, hash).toEqual([bad]);
    expect(parseHash("#s=nope")).toMatchObject({ scene: null, invalid: ["s"] });
    expect(parseHash(`#s=build&a=${"C.".repeat(700)}C`)).toMatchObject({ scene: null, plain: false });
    expect(parseHash(`#s=build&a=${Array(49).fill("C").join(".")}`).invalid).toEqual(["a"]);
    for (const odd of [null, undefined, 5, ""]) expect(parseHash(odd).plain).toBe(true);
    expect([plainTarget("#quiz"), plainTarget("#a b"), plainTarget("#<x>")]).toEqual(["quiz", null, null]);
  });
  test("progress is written and read back; another shape is corrupt", () => {
    for (const key of Object.values(KEYS)) expect(key.startsWith(`${NS}.`)).toBe(true);
    expect(NS).toBe("sites.chemistry-lab");
    const progress = { answers: { q1: 1 }, solved: ["water"] };
    expect(parseProgress(formatProgress(progress))).toEqual({ status: "ok", progress });
    expect(parseProgress(null)).toEqual({ status: "none", progress: emptyProgress() });
    for (const bad of ["", "{", "[]", "null", '{"v":2,"answers":{},"solved":[]}', '{"v":1,"answers":[],"solved":[]}', "x".repeat(MAX_STORED + 1), 5]) expect(parseProgress(bad).status, String(bad).slice(0, 20)).toBe("corrupt");
    expect(parseProgress('{"v":1,"answers":{"q1":9,"q2":"1","zz":0,"q3":0},"solved":["water","x",3]}').progress).toEqual({ answers: { q3: 0 }, solved: ["water"] });
    expect([parseFlag("1", false), parseFlag("0", true), parseFlag("x", true)]).toEqual([true, false, true]);
    expect(score({ q1: QUESTIONS[0].answer, q2: (QUESTIONS[1].answer + 1) % 3 })).toEqual({ answered: 2, correct: 1, total: 12 });
  });
});

test.describe("content", () => {
  const shape = (value) => (Array.isArray(value) ? value.map(shape) : value !== null && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)])) : typeof value);
  const texts = (value, path = "") => (typeof value === "string" ? [[path, value]] : Object.entries(value).flatMap(([k, v]) => texts(v, `${path}.${k}`)));

  test("both languages have the same keys, no text is empty, and the same places to fill in", () => {
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    const en = Object.fromEntries(texts(UI.en));
    for (const [path, text] of texts(UI.sv)) {
      if (path === ".build.orders.0") continue; // there is no bond of order 0
      expect(text.trim(), path).not.toBe("");
      expect(en[path].trim(), path).not.toBe("");
      expect((text.match(/\{\w+\}/g) ?? []).sort(), path).toEqual((en[path].match(/\{\w+\}/g) ?? []).sort());
      expect(`${text}${en[path]}`, path).not.toMatch(/undefined|TODO|lorem/i);
      expect(text, path).not.toMatch(/\d\.\d/);
    }
    expect(texts(UI.sv).filter(([path, text]) => en[path] === text).length).toBeLessThan(45);
  });
  test("every element, molecule, reaction, scene and challenge has words", () => {
    for (const el of [...PALETTE, ...MORE_PARTS]) expect(PARTS[el].en && PARTS[el].sv, el).toBeTruthy();
    for (const list of [MOLECULES, REACTIONS]) for (const x of list) for (const lang of UI_LANGS) expect(x[lang].name && x[lang].note, `${x.id} ${lang}`).toBeTruthy();
    for (const t of Object.values(UI)) {
      for (const scene of SCENES) expect(t.scenes[scene].name && t.scenes[scene].label && t.scenes[scene].side && t.model[scene]).toBeTruthy();
      expect(Object.keys(t.challenges).sort()).toEqual([...CHALLENGE_IDS].sort());
      for (const id of ph.INDICATOR_IDS) {
        const names = id === "universal" ? ph.INDICATORS.universal.stops.map((s) => String(s[0])) : ["acid", "between", "base"];
        for (const name of names) expect(t.ph.colours[id][name], `${id} ${name}`).toBeTruthy();
      }
    }
    const html = read("index.html");
    for (const [, key] of html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)) for (const lang of UI_LANGS) expect(typeof UI[lang][key], `${lang} ${key}`).toBe("string");
  });
  test("safety: the numbers to call and the two mixtures to avoid, in both languages", () => {
    for (const lang of UI_LANGS) {
      const { emergency, safety } = UI[lang];
      expect(emergency.join(" ")).toMatch(/112.*010-456 67 00/);
      expect(safety.length).toBeGreaterThanOrEqual(6);
      for (const [name, text, source] of safety) expect(name && text && getSource(source), name).toBeTruthy();
      expect(safety[0].join(" ")).toMatch(lang === "sv" ? /syra.*giftig/ : /acid.*poisonous/);
      expect(safety[1].join(" ")).toMatch(lang === "sv" ? /ammoniak.*kloramin/i : /ammonia.*chloramine/i);
    }
  });
  test("the quiz and the glossary are complete", () => {
    expect(QUESTIONS).toHaveLength(12);
    for (const q of QUESTIONS) {
      expect(getSource(q.src), q.id).toBeTruthy();
      expect(q.sv.options).toHaveLength(q.en.options.length);
      expect(q.answer).toBeLessThan(q.en.options.length);
      for (const lang of UI_LANGS) expect(new Set(q[lang].options).size).toBe(q[lang].options.length);
      expect(JSON.stringify(q.sv)).not.toMatch(/\d\.\d/);
    }
    for (const n of [0, 1, 2]) expect(QUESTIONS.filter((q) => q.answer === n)).toHaveLength(4);
    expect(TERMS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(TERMS.map((x) => x.id)).size).toBe(TERMS.length);
    for (const lang of UI_LANGS) {
      expect(searchTerms("", lang)).toHaveLength(TERMS.length);
      expect(searchTerms("HENRY", lang).length).toBeGreaterThan(0);
      expect(searchTerms("(.*", lang)).toEqual([]);
    }
  });
  test("sources: unique, https, and every one is used", () => {
    expect(new Set(SOURCE_IDS).size).toBe(SOURCES.length);
    const used = new Set(["gic", "v1177", ...UI.en.safety.map((x) => x[2]), ...QUESTIONS.map((q) => q.src), ...Object.values(SCENE_SOURCES).flat()]);
    for (const id of used) expect(getSource(id), id).toBeTruthy();
    expect(Object.keys(SCENE_SOURCES)).toEqual([...SCENES]);
    for (const s of SOURCES) {
      expect(isSafeUrl(s.url), s.id).toBe(true);
      expect(["excerpt", "memory"]).toContain(s.how);
      expect(used.has(s.id), `${s.id} is used`).toBe(true);
    }
    for (const bad of ["javascript:alert(1)", "http://example.com", "https://a@example.com/", "x", null]) expect(isSafeUrl(bad)).toBe(false);
  });
  test("the language: a valid stored choice, then the browser, then English", () => {
    expect(pickUiLang("sv", ["en"])).toBe("sv");
    expect(pickUiLang("xx", ["fr", "sv-FI", "en"])).toBe("sv");
    expect(pickUiLang(null, [])).toBe("en");
    expect(pickUiLang({}, null)).toBe("en");
  });
});

test.describe("version tokens", () => {
  test("every own script and style URL carries the current token", () => {
    const token = computeToken();
    const all = references();
    expect(all.length).toBeGreaterThan(20);
    const stale = all.filter((ref) => ref.token !== token).map((ref) => `${ref.file} → ${ref.target} (${ref.token})`);
    expect(stale, "stale tokens: run node sites/chemistry-lab/tests/version.mjs --write").toEqual([]);
  });

  test("every script is reachable from index.html", () => {
    const scripts = assetFiles().filter((name) => name.endsWith(".js"));
    const seen = new Set(["app.js"]);
    const queue = ["app.js"];
    const all = references();
    while (queue.length) {
      const file = queue.pop();
      for (const ref of all.filter((r) => r.file === file)) {
        const target = ref.target.replace("./", "");
        if (!seen.has(target)) {
          seen.add(target);
          queue.push(target);
        }
      }
    }
    expect([...seen].sort()).toEqual(scripts);
    expect(all.filter((r) => r.file === "index.html").map((r) => r.target).sort()).toEqual(["app.js", "style.css"]);
  });
});

test.describe("static rules", () => {
  const scripts = assetFiles().filter((name) => name.endsWith(".js"));

  test("no innerHTML, eval, network calls or inline styles in the page's code", () => {
    for (const name of scripts) {
      const text = read(name);
      expect(text.match(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts|\.cssText|setAttribute\(\s*["']style/g) ?? [], name).toEqual([]);
    }
    const html = read("index.html");
    expect(html).toContain(`content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"`);
    expect(html).not.toMatch(/\sstyle=|<style|\son\w+=|https?:\/\//);
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('href="../../"');
    for (const site of ["periodic-table", "physics-playground"]) for (const lang of UI_LANGS) expect(UI[lang].more.map((m) => m[0])).toContain(`../${site}/`);
    expect(read("style.css")).not.toMatch(/url\(|@import|scroll-behavior/);
  });

  test("storage is only touched in app.js, inside try/catch, with namespaced keys", () => {
    for (const name of scripts.filter((n) => n !== "app.js")) expect(/[^.\w]localStorage\.|sessionStorage|document\.cookie/.test(read(name)), name).toBe(false);
    const app = read("app.js");
    expect(app.match(/localStorage/g)).toHaveLength(2);
    // As booleans: a failed match on a whole file would print the file.
    expect(/try \{\s*return window\.localStorage\.getItem\(key\);\s*\} catch/.test(app)).toBe(true);
    expect(/try \{\s*window\.localStorage\.setItem\(key, value\);\s*\} catch/.test(app)).toBe(true);
    expect(/sessionStorage|document\.cookie/.test(app)).toBe(false);
  });

  test("site.json describes the site", () => {
    const meta = JSON.parse(read("site.json"));
    expect(meta.title).toBe("Chemistry Lab");
    expect(meta.status).toBe("done");
    expect(meta.tags).toEqual(["chemistry", "science", "interactive", "simulation", "bilingual"]);
  });
});
