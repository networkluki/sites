// Tests of the data and the pure modules, in Node without a browser.
import { readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CATEGORIES, CERTAINTIES, DINOSAURS, ENTRIES, ERA_FILES, EXTINCTIONS, LEAVES, SCENES, TREE_NODES, dayLength, getDinosaur, getEntry, sceneAt } from "../data/index.js";
import { DAY_LENGTHS, SCENE_ROWS } from "../data/scenes.js";
import { DIETS, DINO_ROWS, FEATHERS } from "../data/dinosaurs.js";
import { CHART_VERSION, RANKS, UNITS, getUnit, unitAt, unitPath, unitsOf } from "../data/units.js";
import { CHECKS, NOTE_SOURCES, SOURCES, getSource, isSafeUrl } from "../sources.js";
import { ISOTOPES, SLIDER_MAX, ageFromShare, atomsLeft, getIsotope, shareLeft, sliderAtYears, usefulness, yearsAtSlider } from "../dating.js";
import { EARTH_AGE, MARK, expand } from "../facts.js";
import * as fmt from "../format.js";
import { CARDS, check, deal, move, rightOrder } from "../game.js";
import { GLOSSARY } from "../glossary.js";
import { UI, pickUiLang } from "../i18n.js";
import { filterEntries, layout, sharedAncestor } from "../logic.js";
import { MYTHS } from "../myths.js";
import { QUIZ, quizScore } from "../quiz.js";
import { SHAPE_IDS, silhouette } from "../silhouettes.js";
import { MAX_STORED, formatProgress, parseProgress } from "../storage.js";
import { DAY_SECONDS, MIN_SPAN, OLDEST, PITCH_METRES, SCALES, around, cleanWindow, clockParts, metresLeft, pan, place, position, secondOfDay, secondsLeft, ticks, timeAt, timeOfSecond, zoom } from "../time.js";
import { MAX_HASH, defaultState, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { CATEGORY_ICONS } from "../timeline.js";
import { computeToken, references } from "./version.mjs";

const site = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, site), "utf8");
const LANGS = ["sv", "en"];

test.describe("geological units", () => {
  test("the units of each rank follow each other without gaps, inside their parents", () => {
    expect(CHART_VERSION).toBe("2026-06");
    expect(RANKS.map((rank) => unitsOf(rank).length)).toEqual([4, 10, 22, 7]);
    for (const rank of RANKS) {
      const list = unitsOf(rank);
      list.forEach((unit, i) => {
        expect(unit.from, unit.id).toBeGreaterThan(unit.to);
        expect(unit.colour).toMatch(/^#[0-9A-F]{6}$/);
        if (i) expect(unit.from, `${unit.id} starts where ${list[i - 1].id} ends`).toBe(list[i - 1].to);
        if (unit.parent) { const p = getUnit(unit.parent); expect(unit.from <= p.from && unit.to >= p.to, `${unit.id} in ${p.id}`).toBe(true); }
      });
      expect(list[list.length - 1].to).toBe(0);
    }
    // Every parent's children fill it exactly.
    for (const parent of UNITS) { const kids = UNITS.filter((u) => u.parent === parent.id); if (kids.length) { expect(Math.max(...kids.map((k) => k.from)), parent.id).toBe(parent.from); expect(Math.min(...kids.map((k) => k.to)), parent.id).toBe(parent.to); } }
  });
  test("well-known boundaries of the ICS chart, read from its data file", () => {
    const limits = { cambrian: [538.8, 486.85], permian: [298.9, 251.902], triassic: [251.902, 201.4], jurassic: [201.4, 143.1], cretaceous: [143.1, 66], quaternary: [2.58, 0], holocene: [0.0117, 0], hadean: [4567, 4031], archean: [4031, 2500] };
    for (const [id, [from, to]] of Object.entries(limits)) expect([getUnit(id).from, getUnit(id).to], id).toEqual([from, to]);
    expect(getUnit("jurassic").colour).toBe("#34B2C9");
  });
  test("a time finds its units, and a boundary belongs to the younger one", () => {
    expect(unitPath(150).map((u) => u.id)).toEqual(["phanerozoic", "mesozoic", "jurassic"]);
    expect(unitAt(66, "period").id).toBe("paleogene");
    expect(unitAt(66.0001, "period").id).toBe("cretaceous");
    expect(unitAt(0, "epoch").id).toBe("holocene");
    expect(unitPath(4590)).toEqual([]);
  });
});

test.describe("entries", () => {
  test("more than 80 entries, each complete, in both languages, with known sources", () => {
    expect(ENTRIES.length).toBeGreaterThanOrEqual(80);
    expect(new Set(ENTRIES.map((e) => e.id)).size).toBe(ENTRIES.length);
    for (const e of ENTRIES) {
      expect(e.id).toMatch(/^[a-z][a-z0-9-]{1,40}$/);
      expect(e.older, e.id).toBeGreaterThanOrEqual(e.ma);
      expect(e.ma, e.id).toBeGreaterThanOrEqual(e.younger);
      expect(e.younger, e.id).toBeGreaterThanOrEqual(0);
      expect(["u", "d"]).toContain(e.limits);
      expect(CATEGORIES).toContain(e.cat);
      expect(CERTAINTIES).toContain(e.certainty);
      expect([1, 2, 3]).toContain(e.importance);
      expect(e.sources.length, e.id).toBeGreaterThan(0);
      for (const lang of LANGS) {
        expect(e[lang].title.length, e.id).toBeGreaterThan(2);
        expect(e[lang].title.length, `${e.id} ${e[lang].title}`).toBeLessThanOrEqual(62);
        expect(e[lang].text.length, e.id).toBeGreaterThan(60);
        expect(e[lang].text, e.id).toMatch(/[.?!)]$/);
      }
    }
    for (const cat of CATEGORIES) { expect(ENTRIES.filter((e) => e.cat === cat).length, cat).toBeGreaterThanOrEqual(5); expect(SHAPE_IDS).toContain(CATEGORY_ICONS[cat]); }
    for (const c of CERTAINTIES) expect(ENTRIES.some((e) => e.certainty === c)).toBe(true);
  });
  test("each entry is in the file for its time", () => {
    for (const [name, file] of Object.entries(ERA_FILES)) for (const [id] of file.ROWS) { const { ma } = getEntry(id); expect(ma <= file.FROM && ma >= file.TO, `${id} in ${name}`).toBe(true); }
  });
  test("a debated or unproven claim says so in its text, and a rounded limit is admitted", () => {
    for (const e of ENTRIES.filter((x) => x.certainty === "hypothesis")) expect(e.en.text, e.id).toMatch(/may|other explanations|disputed|debated|not convinced/);
    for (const e of ENTRIES) expect(/avrund|ungefärliga|satta? av den här sidan/.test(e.sv.text), e.id).toBe(/rounded|approximate|set by this page/.test(e.en.text));
  });
  test("things that must come in a certain order do", () => {
    const order = ["earth", "moon", "zircon", "luca", "dresser", "goe", "leca", "bangiomorpha", "snowball-1", "snowball-2", "ediacara", "cambrian-explosion", "trilobites", "chengjiang", "burgess", "spores", "ext-ordovician", "jawed-fish", "cooksonia", "rhynie", "first-forest", "tiktaalik", "ext-devonian", "seeds", "hylonomus", "dimetrodon", "ext-permian", "ichthyosaurs", "first-dinosaurs", "ext-triassic", "birds", "flowers-spread", "trex-time", "ext-cretaceous", "purgatorius", "petm", "pakicetus", "antarctic-ice", "apes", "human-chimp", "ardipithecus", "laetoli", "lucy", "homo", "erectus", "dmanisi", "fire", "sapiens", "neanderthals-gone", "last-glacial-maximum", "sweden-ice-leaves", "sweden-mammoth", "holocene-start", "sweden-north", "old-tjikko", "last-mammoths", "today-loss"];
    for (let i = 1; i < order.length; i += 1) expect(getEntry(order[i - 1]).ma, `${order[i - 1]} before ${order[i]}`).toBeGreaterThan(getEntry(order[i]).ma);
  });
});

test.describe("one set of dates in every section", () => {
  test("the timeline agrees with the chart", () => {
    expect(getEntry("ext-cretaceous").ma).toBe(getUnit("cretaceous").to);
    expect(getEntry("ext-triassic").ma).toBe(getUnit("triassic").to);
    expect(getEntry("ext-ordovician").younger).toBe(getUnit("ordovician").to);
    expect(getEntry("ext-devonian").younger).toBe(getUnit("devonian").to);
    expect(Math.abs(getEntry("ext-permian").ma - getUnit("permian").to)).toBeLessThan(0.05);
    expect(getEntry("holocene-start").ma).toBe(getUnit("holocene").from);
    expect(getEntry("ice-ages").ma).toBe(getUnit("quaternary").from);
    // An entry that names a period lies in it.
    for (const [id, unit] of [["rhynie", "devonian"], ["chengjiang", "cambrian"], ["first-dinosaurs", "triassic"], ["birds", "jurassic"], ["trex-time", "cretaceous"], ["petm", "eocene"], ["antarctic-ice", "oligocene"], ["lucy", "pliocene"], ["cooksonia", "silurian"], ["dimetrodon", "permian"], ["snowball-1", "cryogenian"], ["ediacara", "ediacaran"]]) {
      const { ma } = getEntry(id); const u = getUnit(unit);
      expect(ma <= u.from && ma >= u.to, `${id} in ${unit}`).toBe(true);
    }
  });
  test("every dinosaur is older than the end of the Cretaceous and younger than the Middle Triassic", () => {
    for (const d of DINOSAURS) {
      expect(d.from, d.id).toBeGreaterThanOrEqual(d.to);
      expect(d.to, d.id).toBeGreaterThanOrEqual(getEntry("ext-cretaceous").ma);
      expect(d.from, d.id).toBeLessThanOrEqual(252);
    }
    expect([getDinosaur("tyrannosaurus").from, getDinosaur("tyrannosaurus").to]).toEqual([getEntry("trex-time").older, getEntry("trex-time").younger]);
    expect(getDinosaur("stegosaurus").from).toBe(getEntry("stegosaurus-time").older);
    expect(DINO_ROWS.filter((row) => typeof row[2] === "string" && row[2].startsWith("@")).length).toBeGreaterThanOrEqual(6);
  });
  test("T. rex is closer in time to us than to Stegosaurus", () => {
    const [steg, rex] = [getEntry("stegosaurus-time"), getEntry("trex-time")];
    expect(steg.ma - rex.ma).toBeGreaterThan(rex.ma);
    expect(steg.younger - rex.older, "also with the limits that make the gap smallest").toBeGreaterThan(rex.older);
    expect(expand("{gap:stegosaurus-time,trex-time}|{age:trex-time}", "en")).toBe("83 million years|67 million years");
  });
  test("ages get younger along every branch of the tree, and shared nodes use the timeline's age", () => {
    const nodes = new Map(TREE_NODES.map((n) => [n.id, n]));
    for (const node of TREE_NODES) {
      expect(node.older, node.id).toBeGreaterThanOrEqual(node.ma);
      expect(node.ma, node.id).toBeGreaterThanOrEqual(node.younger);
      if (node.parent) { expect(node.ma, node.id).toBeLessThan(nodes.get(node.parent).ma); expect(node.older, node.id).toBeLessThanOrEqual(nodes.get(node.parent).older); }
      if (node.entry) expect([node.older, node.ma, node.younger]).toEqual([getEntry(node.entry).older, getEntry(node.entry).ma, getEntry(node.entry).younger]);
    }
    expect(nodes.get("n-chimp").entry).toBe("human-chimp");
  });
  test("prose never repeats an age: it holds marks, and every mark can be filled in", () => {
    const prose = [];
    const collect = (value, where) => { if (typeof value === "string") prose.push([where, value]); else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) collect(v, `${where}.${k}`); };
    collect(QUIZ, "quiz"); collect(MYTHS.map(({ sv, en }) => ({ sv, en })), "myths"); collect(GLOSSARY, "glossary"); collect(DINOSAURS.map(({ sv, en }) => ({ sv, en })), "dinosaurs");
    collect(TREE_NODES.map(({ sv, en }) => ({ sv, en })), "tree"); collect(SCENES.map(({ sv, en }) => ({ sv, en })), "scenes"); collect(EXTINCTIONS.map(({ sv, en }) => ({ sv, en })), "extinctions");
    let marks = 0;
    for (const [where, text] of prose) {
      expect(text, where).not.toMatch(/\d[\d.,\s]*\s*(million|billion|miljon(er)? |miljard)/i);
      for (const lang of LANGS) expect(expand(text, lang), where).not.toMatch(/[{}]|NaN|undefined/);
      marks += [...text.matchAll(MARK)].length;
    }
    expect(marks).toBeGreaterThan(30);
    for (const lang of LANGS) for (const [key, text] of Object.entries(UI[lang])) if (typeof text === "string" && key !== "climateNote") expect(text, key).not.toMatch(/\d[\d.,]* (million|billion|miljoner|miljarder)/);
  });
  test("the scenes cover all time without gaps, and each shows a moment inside itself", () => {
    expect(SCENES[SCENES.length - 1].to).toBe(0);
    SCENES.forEach((scene, i) => {
      expect(scene.from, scene.id).toBeGreaterThan(scene.to);
      if (i) expect(scene.from, scene.id).toBe(SCENES[i - 1].to);
      expect(scene.at <= scene.from && scene.at >= scene.to, `${scene.id} at ${scene.at}`).toBe(true);
      expect(sceneAt(scene.at).id).toBe(scene.id);
      expect(scene.cast.length).toBeGreaterThanOrEqual(2);
      for (const [shape, sv, en, layer] of scene.cast) { expect(SHAPE_IDS, scene.id).toContain(shape); expect(sv && en && ["sky", "land", "sea", "floor"].includes(layer)).toBeTruthy(); }
      if (scene.o2) expect(scene.o2[1] === null || scene.o2[1] >= scene.o2[0]).toBe(true);
      expect(Object.keys(scene.sv)).toEqual(Object.keys(scene.en));
    });
    expect(sceneAt(OLDEST).id).toBe("hadean");
    expect(sceneAt(0).id).toBe("holocene");
    // The dinosaurs in a picture lived in the scene it shows.
    for (const [scene, dino] of [["cretaceous", "tyrannosaurus"], ["cretaceous", "triceratops"], ["jurassic", "stegosaurus"], ["jurassic", "brachiosaurus"], ["triassic", "plateosaurus"], ["triassic", "eoraptor"]]) {
      const s = SCENES.find((x) => x.id === scene); const d = getDinosaur(dino);
      expect(d.from > s.to && d.to < s.from, `${dino} in ${scene}`).toBe(true);
    }
    expect(SCENE_ROWS.length).toBe(17);
  });
  test("the day was shorter in the past; no figure is given beyond the measurements", () => {
    expect(dayLength(0)).toBe(24);
    expect(dayLength(70)).toBe(23.5);
    expect(dayLength(1400)).toBe(18.7);
    for (const [ma, hours] of DAY_LENGTHS) expect(dayLength(ma)).toBeCloseTo(hours, 10);
    for (let ma = 0; ma < 1400; ma += 7) expect(dayLength(ma + 7), String(ma)).toBeLessThan(dayLength(ma));
    expect(dayLength(2001)).toBeNull();
    expect(dayLength(NaN)).toBeNull();
    // Growth lines: 377 days in a Jurassic year of 8,766 hours; 390 in the Permian.
    expect(dayLength(170)).toBeCloseTo(8766 / 377, 1);
    expect(dayLength(275)).toBeCloseTo(8766 / 390, 1);
  });
});

test.describe("extinctions, dinosaurs and other lists", () => {
  test("the big five, with loss as a range and a cause in both languages", () => {
    expect(EXTINCTIONS.map((x) => x.id)).toEqual(["ext-ordovician", "ext-devonian", "ext-permian", "ext-triassic", "ext-cretaceous"]);
    for (const x of EXTINCTIONS) {
      expect(x.lossFrom < x.lossTo && x.lossFrom >= 50 && x.lossTo <= 96, x.id).toBe(true);
      expect(x.entry.cat).toBe("extinct");
      expect(x.sv.cause && x.sv.note && x.en.cause && x.en.note).toBeTruthy();
    }
    const worst = EXTINCTIONS.find((x) => x.id === "ext-permian");
    expect(EXTINCTIONS.every((x) => x === worst || x.lossTo < worst.lossTo)).toBe(true);
    expect([worst.lossFrom, worst.lossTo]).toEqual([81, 96]);
  });
  test("20 or more dinosaurs with believable measurements", () => {
    expect(DINOSAURS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(DINOSAURS.map((d) => d.id)).size).toBe(DINOSAURS.length);
    for (const d of DINOSAURS) {
      expect(d.length[0] > 0.2 && d.length[1] <= 40 && d.length[0] <= d.length[1], d.id).toBe(true);
      expect(d.mass[0] > 0.1 && d.mass[1] <= 100000 && d.mass[0] <= d.mass[1], d.id).toBe(true);
      expect(DIETS).toContain(d.diet);
      expect(FEATHERS).toContain(d.feathers);
      expect(SHAPE_IDS, d.id).toContain(d.shape);
      for (const lang of LANGS) expect(d[lang].place && d[lang].note.length > 20).toBeTruthy();
    }
  });
  test("every source is used, has a safe link and says how it was checked", () => {
    const users = [...ENTRIES, ...EXTINCTIONS, ...DINOSAURS, ...SCENES, ...TREE_NODES, ...MYTHS];
    const used = new Set([...users.flatMap((x) => x.sources), ...ISOTOPES.map((x) => x.source), ...DAY_LENGTHS.map((x) => x[2]), ...Object.values(NOTE_SOURCES).flat()]);
    expect([...used].filter((id) => !getSource(id)), "unknown sources").toEqual([]);
    expect(SOURCES.filter((s) => !used.has(s.id)).map((s) => s.id), "unused sources").toEqual([]);
    for (const x of users) expect(x.sources.length, x.id).toBeGreaterThan(0);
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
    for (const s of SOURCES) { expect(CHECKS).toContain(s.check); if (s.id !== "memory") { expect(isSafeUrl(s.url), s.id).toBe(true); expect(s.by && s.title, s.id).toBeTruthy(); } }
    // What the text calls memory is marked as memory.
    for (const x of users) if (/ur minnet/.test(JSON.stringify(x.sv))) expect(x.sources, x.id).toContain("memory");
    for (const bad of ["http://x.se", "javascript:alert(1)", "https://x.se/\"><b>", null]) expect(isSafeUrl(bad)).toBe(false);
  });
  test("quiz 12, glossary 30 or more, myths: complete in both languages", () => {
    expect(QUIZ).toHaveLength(12);
    expect(new Set(QUIZ.map((q) => q.right)).size).toBe(3);
    for (const q of QUIZ) for (const lang of LANGS) { expect(q[lang].options).toHaveLength(3); expect(q.right).toBeLessThan(3); expect(new Set(q[lang].options).size).toBe(3); }
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(30);
    expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
    expect(MYTHS.some((m) => m.holds) && MYTHS.some((m) => !m.holds)).toBe(true);
    expect(quizScore(Object.fromEntries(QUIZ.map((q) => [q.id, q.right])))).toBe(12);
    expect(quizScore({ "q-trex": 1 })).toBe(0);
  });
  test("every silhouette is a drawable shape", () => {
    for (const id of SHAPE_IDS) { const s = silhouette(id); expect(s.width > 0 && s.height > 0 && s.paths.length > 0, id).toBe(true); for (const d of [...s.paths, ...s.lines]) expect(d, id).toMatch(/^M[-\d.\sLCAMZ]+$/); }
    expect(silhouette("dragon")).toBeNull();
    expect(silhouette("__proto__")).toBeNull();
  });
});

test.describe("time", () => {
  test("both scales run from 0 to 1 and back again without loss", () => {
    for (const scale of SCALES) {
      expect(position(OLDEST, scale)).toBeCloseTo(0, 12);
      expect(position(0, scale)).toBe(1);
      let last = -1;
      for (const ma of [4600, 4000, 2500, 538.8, 252, 66, 5, 1, 0.3, 0.01, 0.0001, 0]) {
        const p = position(ma, scale);
        expect(p).toBeGreaterThan(last);
        last = p;
        expect(timeAt(p, scale)).toBeCloseTo(ma, 6);
      }
      for (const odd of [-5, 99999]) expect(position(odd, scale)).toBeGreaterThanOrEqual(0);
    }
    expect(position(2300, "true")).toBe(0.5);
    expect(position(66, "true")).toBeCloseTo(1 - 66 / 4600, 12);
    expect(1 - position(66, "readable"), "the readable scale gives the last 66 million years more than half").toBeGreaterThan(0.5);
  });
  test("zooming keeps the time under the anchor, moving keeps the width, and nothing leaves the timeline", () => {
    for (const scale of SCALES) {
      const all = cleanWindow(OLDEST, 0);
      const closer = zoom(all, 2, scale, 0.3);
      const before = timeAt(0.3, scale);
      expect(place(before, closer, scale)).toBeCloseTo(0.3, 6);
      expect(position(closer.to, scale) - position(closer.from, scale)).toBeCloseTo(0.5, 9);
      const moved = pan(closer, 0.1, scale);
      expect(position(moved.to, scale) - position(moved.from, scale)).toBeCloseTo(0.5, 9);
      expect(moved.from).toBeLessThan(closer.from);
      let view = closer;
      for (let i = 0; i < 60; i += 1) { view = zoom(view, 3, scale, 0.9); view = pan(view, 0.5, scale); expect(view.from - view.to).toBeGreaterThanOrEqual(MIN_SPAN * 0.999); expect(view.from <= OLDEST && view.to >= 0).toBe(true); }
      for (let i = 0; i < 60; i += 1) view = zoom(view, 0.3, scale);
      expect(view.from).toBeCloseTo(OLDEST, 3);
      expect(view.to).toBeCloseTo(0, 6);
    }
    expect(cleanWindow(NaN, Infinity)).toEqual({ from: OLDEST, to: 0 });
    expect(cleanWindow(10, 20)).toEqual({ from: 20, to: 10 });
    expect(around(100, 90, "true").from).toBeGreaterThan(100);
  });
  test("the axis has round, well-spread marks in every window", () => {
    for (const scale of SCALES) for (const [from, to] of [[4600, 0], [538.8, 0], [252, 201], [66, 0], [2.58, 0], [0.02, 0.009], [66.1, 65.9], [0.0005, 0], [4600, 4500]]) {
      const list = ticks({ from, to }, scale, 0.18);
      expect(list.length, `${scale} ${from}-${to}`).toBeGreaterThanOrEqual(2);
      list.forEach((t, i) => { expect(t.ma <= from && t.ma >= to).toBe(true); if (i) expect(t.x - list[i - 1].x).toBeGreaterThanOrEqual(0.18 - 1e-9); });
    }
    expect(ticks({ from: 4600, to: 0 }, "readable", 0.15).map((t) => t.ma)).toEqual(expect.arrayContaining([1000, 100, 0]));
  });
  test("the day: calculated by hand", () => {
    expect(EARTH_AGE).toBe(4540);
    expect(secondOfDay(4540, 4540)).toBe(0);
    expect(secondOfDay(2270, 4540)).toBe(43200);
    expect(secondOfDay(0, 4540)).toBe(DAY_SECONDS);
    // 66 / 4540 × 86,400 s = 1,256.04 s = 20 min 56 s before midnight.
    expect(secondsLeft(66, 4540)).toBeCloseTo(1256.035, 2);
    expect(clockParts(secondOfDay(66, 4540))).toEqual({ h: 23, m: 39, s: 3 });
    expect(clockParts(DAY_SECONDS)).toEqual({ h: 24, m: 0, s: 0 });
    expect(clockParts(DAY_SECONDS - 0.001)).toEqual({ h: 23, m: 59, s: 59 });
    // Homo sapiens: 0.315 / 4540 × 86,400 = 5.99 s.
    expect(secondsLeft(getEntry("sapiens").ma, EARTH_AGE)).toBeCloseTo(5.995, 2);
    for (const e of ENTRIES) { const s = secondOfDay(e.ma, EARTH_AGE); expect(s >= 0 && s <= DAY_SECONDS).toBe(true); expect(timeOfSecond(s, EARTH_AGE)).toBeCloseTo(Math.min(e.ma, EARTH_AGE), 6); }
  });
  test("the pitch: calculated by hand", () => {
    expect(PITCH_METRES).toBe(105);
    expect(metresLeft(2270, 4540)).toBe(52.5);
    expect(metresLeft(66, 4540)).toBeCloseTo(1.5264, 3);
    expect(metresLeft(getEntry("sapiens").ma, EARTH_AGE) * 1000, "7.3 mm for our species").toBeCloseTo(7.285, 2);
  });
});

test.describe("dating", () => {
  test("half-lives: half left after one, a quarter after two, and the age comes back from the share", () => {
    for (const x of ISOTOPES) {
      expect(shareLeft(0, x.halfLife)).toBe(1);
      expect(shareLeft(x.halfLife, x.halfLife)).toBe(0.5);
      expect(shareLeft(2 * x.halfLife, x.halfLife)).toBe(0.25);
      for (const years of [500, 1e5, 3e8]) { const s = shareLeft(years, x.halfLife); if (s > 0) expect(ageFromShare(s, x.halfLife) / years).toBeCloseTo(1, 6); }
    }
    expect(getIsotope("c14").halfLife).toBe(5730);
    expect(getIsotope("k40").halfLife).toBe(1.25e9);
    expect(getIsotope("u238").halfLife).toBe(4.468e9);
    expect(getIsotope("u235").halfLife).toBe(7.04e8);
    for (const bad of [0, -1, 1.1, NaN]) expect(ageFromShare(bad, 5730)).toBeNull();
    expect(ageFromShare(1, 5730)).toBeCloseTo(0);
  });
  test("carbon-14 is gone long before the dinosaurs, even from a whole planet of it", () => {
    const c14 = getIsotope("c14");
    const rex = getEntry("trex-time").ma * 1e6;
    expect(usefulness(rex, c14)).toBe("old");
    expect(usefulness(5730, c14)).toBe("ok");
    expect(usefulness(50, c14)).toBe("young");
    expect(usefulness(rex, getIsotope("u238"))).toBe("ok");
    expect(atomsLeft(1e50, 950000, c14.halfLife)).toBeLessThan(2);
    expect(atomsLeft(1e50, rex, c14.halfLife)).toBe(0);
  });
  test("the slider covers 100 years to 4.6 billion", () => {
    expect(yearsAtSlider(0)).toBe(100);
    expect(yearsAtSlider(SLIDER_MAX)).toBe(4.6e9);
    for (let v = 0; v <= SLIDER_MAX; v += 50) expect(sliderAtYears(yearsAtSlider(v))).toBe(v);
  });
});

test.describe("logic", () => {
  test("filters and search in both languages, without caring about accents", () => {
    const none = { q: "", cats: [], cert: "all" };
    expect(filterEntries(ENTRIES, none, "sv")).toHaveLength(ENTRIES.length);
    expect(filterEntries(ENTRIES, { ...none, cats: ["sweden"] }, "sv").every((e) => e.cat === "sweden")).toBe(true);
    expect(filterEntries(ENTRIES, { ...none, cert: "hypothesis" }, "en").every((e) => e.certainty === "hypothesis")).toBe(true);
    expect(filterEntries(ENTRIES, { ...none, q: "  SKANE  mammutar" }, "sv").map((e) => e.id)).toEqual(["sweden-mammoth"]);
    expect(filterEntries(ENTRIES, { ...none, q: "mammut" }, "en")).toHaveLength(0);
    expect(filterEntries(ENTRIES, { ...none, q: ".*[" }, "en")).toHaveLength(0);
  });
  test("labels never overlap, none is lost, and everything can be reached by zooming", () => {
    const labelWidth = (e) => 90 + (e.en.title.length % 7) * 10;
    for (const scale of SCALES) for (const width of [270, 360, 820, 1150]) for (const view of [{ from: OLDEST, to: 0 }, { from: 538.8, to: 251.9 }, { from: 2.58, to: 0 }]) {
      const { items, groups } = layout(ENTRIES, view, scale, { width, lanes: 4, labelWidth });
      const inside = ENTRIES.filter((e) => e.ma <= view.from && e.ma >= view.to);
      expect(items.length + groups.reduce((n, g) => n + g.entries.length, 0)).toBe(inside.length);
      for (const a of items) { expect(a.left >= 0 && a.left + a.width <= width + 0.01).toBe(true); for (const b of items) if (a !== b && a.lane === b.lane) expect(a.left + a.width <= b.left || b.left + b.width <= a.left).toBe(true); }
      groups.forEach((g, i) => { expect(g.left).toBeGreaterThanOrEqual(-0.01); expect(g.left + 44).toBeLessThanOrEqual(width + 0.01); if (i) expect(g.left - groups[i - 1].left).toBeGreaterThanOrEqual(44); });
    }
    // Close up, every entry has a label of its own.
    for (const e of ENTRIES) {
      const half = Math.max(e.ma * 0.01, 0.0003);
      const { items } = layout(ENTRIES, cleanWindow(e.ma + half, Math.max(0, e.ma - half)), "readable", { width: 300, lanes: 4, labelWidth });
      expect(items.map((i) => i.entry.id), e.id).toContain(e.id);
    }
  });
  test("shared ancestors", () => {
    const shared = (a, b) => sharedAncestor(a, b, TREE_NODES, LEAVES)?.id ?? null;
    expect(shared("human", "chimpanzee")).toBe("n-chimp");
    expect(shared("human", "mouse")).toBe("n-placenta");
    expect(shared("banana", "human")).toBe("n-plant");
    expect(shared("shark", "perch")).toBe("n-jaw");
    expect(shared("mushroom", "human"), "fungi are closer to us than bananas are").toBe("n-fungus");
    expect(shared("bacterium", "gorilla")).toBe("n-life");
    expect(shared("human", "human")).toBeNull();
    for (const a of LEAVES) for (const b of LEAVES) if (a !== b) expect(shared(a.id, b.id)).toBe(shared(b.id, a.id));
  });
  test("the ordering game: the same seed gives the same round, with one right answer", () => {
    const seen = new Set();
    for (let seed = 0; seed < 300; seed += 1) {
      const ids = deal(ENTRIES, seed);
      expect(ids).toEqual(deal(ENTRIES, seed));
      expect(new Set(ids).size).toBe(CARDS);
      const cards = ids.map(getEntry);
      expect(check(cards).every(Boolean), "never dealt in the right order").toBe(false);
      const right = rightOrder(cards);
      expect(check(right).every(Boolean)).toBe(true);
      for (let i = 1; i < CARDS; i += 1) expect(right[i - 1].younger, `${right[i - 1].id} and ${right[i].id}`).toBeGreaterThan(right[i].older);
      ids.forEach((id) => seen.add(id));
    }
    expect(seen.size).toBeGreaterThan(40);
    expect(move(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(move(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });
});

test.describe("text, links and storage", () => {
  test("numbers and ages in words", () => {
    const plain = (text) => text.replace(/\u00a0/g, " ");
    expect(fmt.age(4540, "en")).toBe("4.54 billion years");
    expect(plain(fmt.age(4540, "sv"))).toBe("4,54 miljarder år");
    expect(fmt.age(1, "sv")).toBe("1 miljon år");
    expect(plain(fmt.ago(0.0117, "sv"))).toBe("för 11 700 år sedan");
    expect(fmt.ago(0, "en")).toBe("today");
    expect(fmt.ageRange(8, 5.5, "en")).toBe("8–5.5 million years");
    expect(plain(fmt.ageRange(2.58, 0.0117, "sv"))).toBe("2,58 miljoner år – 11 700 år");
    expect(fmt.span(251.902, 201.4, "en")).toBe("251.9–201.4 million years ago");
    expect(fmt.span(4600, 0, "sv")).toBe("4,6 miljarder år sedan till i dag");
    expect(fmt.duration(1256.04, "en")).toBe("20 min 56 s");
    expect(fmt.duration(86399.9, "en")).toBe("24 h 0 min");
    expect(fmt.length(0.007285, "en")).toBe("7.3 mm");
    expect(fmt.length(52.5, "sv")).toBe("52,5 m");
    expect(fmt.range([1560, 3750], fmt.mass, "en")).toBe("1.6–3.8 tonnes");
    expect(fmt.range([400, 1200], fmt.mass, "en")).toBe("400 kg – 1.2 tonnes");
    expect(plain(fmt.range([422, 1340], fmt.num, "sv"))).toBe("422–1 340");
    expect(fmt.range([25, null], (v) => `${v} %`, "en")).toBe("more than 25 %");
  });
  test("the interface has the same words in both languages", () => {
    const shape = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? (v.match(/\{\w+\}/g) ?? []).sort().join() : shape(v)]));
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    const html = read("index.html");
    for (const [, key] of html.matchAll(/data-i18n(?:-label)?="([\w.]+)"/g)) expect(typeof key.split(".").reduce((o, k) => o?.[k], UI.sv), key).toBe("string");
    const same = Object.keys(UI.en).filter((k) => typeof UI.en[k] === "string" && UI.en[k] === UI.sv[k]);
    expect(same).toEqual(["sourcesGroup"]);
    expect(pickUiLang(null, ["de", "sv-FI"])).toBe("sv");
    expect(pickUiLang("en", ["sv"])).toBe("en");
    expect(pickUiLang("xx", ["fr"])).toBe("en");
  });
  test("a link survives the round trip, and nonsense in it is ignored", () => {
    expect(formatHash(defaultState())).toBe("");
    const state = { ...defaultState(), view: { from: 252, to: 201.4 }, scale: "true", table: true, q: "fjäder & påse", cats: ["animals", "humans"], cert: "debated", entry: "birds", then: 150, dino: "stegosaurus", dino2: "allosaurus", pair: ["human", "banana"], isotope: "k40", years: 1e9 };
    const { state: back, invalid } = parseHash(formatHash(state));
    expect(back).toEqual(state);
    expect(invalid).toEqual([]);
    const bad = parseHash("#t=9999-1&s=1&v=x&q=%00&c=animals.dragons&k=no&e=<b>&w=-3&d=trex&p=human&y=c14.5&zz=1");
    expect(bad.state).toEqual(defaultState());
    expect(bad.given).toEqual([]);
    expect(bad.invalid).toHaveLength(5);
    expect(bad.invalid.join()).toMatch(/^[\w?,()-]+$/);
    expect(parseHash(`#q=${"a".repeat(MAX_HASH)}`).invalid).toEqual(["(too long)"]);
    expect(parseHash("#tree").plain).toBe(true);
    expect(parseHash("#e=__proto__").state.entry).toBeNull();
    expect(parseHash("#d=tyrannosaurus.tyrannosaurus").invalid).toEqual(["d"]);
    expect(plainTarget("#tree")).toBe("tree");
    expect(plainTarget("#a b")).toBeNull();
    for (const e of ENTRIES) expect(parseHash(`#e=${e.id}`).state.entry).toBe(e.id);
  });
  test("saved progress is checked when it is read", () => {
    const progress = { answers: { "q-trex": 0, "q-chimp": 2 }, solved: 3 };
    expect(parseProgress(formatProgress(progress))).toEqual({ status: "ok", progress });
    expect(parseProgress(null).status).toBe("none");
    for (const raw of ["", "{", "[]", "null", '{"v":2,"answers":{},"solved":0}', '{"v":1,"answers":[],"solved":0}', '{"v":1,"answers":{},"solved":-1}', "x".repeat(MAX_STORED + 1)]) expect(parseProgress(raw).status, raw.slice(0, 30)).toBe("corrupt");
    expect(parseProgress('{"v":1,"answers":{"q-trex":7,"nope":1,"__proto__":1},"solved":1}').progress).toEqual({ answers: {}, solved: 1 });
  });
  test("the page's files: one version, strict policy, no risky code, nothing outside", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(40);
    expect(refs.filter((r) => r.token !== token), "stale version: run node sites/life-on-earth/tests/version.mjs --write").toEqual([]);
    const html = read("index.html");
    expect(html).toContain("default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'");
    expect(html).not.toMatch(/ style=|<style|<script(?![^>]*src=)|\son\w+=/);
    const files = [...readdirSync(site).filter((f) => f.endsWith(".js")), ...readdirSync(new URL("data/", site)).map((f) => `data/${f}`)];
    for (const file of files) expect(read(file), file).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|\bfetch\(|XMLHttpRequest|sendBeacon/);
    for (const pure of ["time.js", "logic.js", "dating.js", "game.js", "format.js", "facts.js", "storage.js", "urlstate.js", "silhouettes.js", "data/index.js"]) expect(read(pure).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ""), pure).not.toMatch(/\bdocument\.|\bwindow\.|Math\.random|Date\.now/);
    expect(read("text-en.js") + read("text-sv.js") + html).not.toContain("plate-tectonics/");
  });
});
