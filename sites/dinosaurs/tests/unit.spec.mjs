// Node-only tests of the pure modules: the animals and their drawings against each other and against the
// second implementation in verify-math.py, the sums, the time scale, the address and the storage with
// hostile input, the games, the texts in both languages and a few static rules for the code itself.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ANIMALS, CHANGED, EXTINCT, GROUPS, SKINS, getAnimal, nameOf, sizeAt } from "../animals.js";
import { LINES, livingAt } from "../charts.js";
import { MAP, PLACES, getPlace, nearestPlace, project } from "../finds.js";
import { NB, ageRange, fill, lengthRange, massRange, metres } from "../format.js";
import { FAR, GUESS_ROUNDS, NEAR, ORDER_ROUNDS, ORDER_SIZE, fromSlider, guessDeck, guessPoints, moved, orderRound, rightOrder, rightPlaces, toSlider } from "../games.js";
import { lineLength } from "../geometry.js";
import { TERMS, searchTerms } from "../glossary.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { ITEM_IDS, LINEUPS, MAX_ITEMS, add, change, cleanState, layout, lineupState, remove, sized, startState } from "../lineup.js";
import { BITES, DEFAULT_ODDS, MASS_EXAMPLES, PUBLISHED_TRACKS, STEPS, STEP_ODDS, TRACKS, TREX_TOTAL, ageFromRatio, chain, expected, fossilRange, layerAge, leadRatio, massOnFour, massOnTwo, measure, newBone, newSandwich, readTrack, runChain } from "../models.js";
import { MYTHS, VERDICTS } from "../myths.js";
import { EPOCHS, PERIODS, compareAges, nearerToUs, periodsOf } from "../periods.js";
import { PLANS, drawing } from "../plans.js";
import { makeRandom } from "../prng.js";
import { PROP_SIZE, propDrawing } from "../props.js";
import { QUESTIONS } from "../quiz.js";
import { meetWords, readAs } from "../sections.js";
import { HOWS, SOURCES, getSource, isSafeUrl, pageAbout } from "../sources.js";
import { arrange, describe as sentence, niceStep, viewOf, zoomOn } from "../stage.js";
import { KEYS, MAX_GUESS, MAX_ORDER, NS, emptyProgress, formatLineup, formatProgress, parseLineup, parseProgress, score } from "../storage.js";
import { TREES, TREE_IDS, animalsOn, countOn, flatten, pathTo } from "../tree.js";
import { MAX_HASH, formatHash, parseHash, plainTarget } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const fixtures = JSON.parse(read("tests/fixtures.json"));
const near = (value, wanted, share, name = "") => expect(Math.abs(value / wanted - 1), `${name}: ${value} against ${wanted}`).toBeLessThan(share);
const strings = (value, path = "") => (typeof value === "string" ? [[path, value]] : value && typeof value === "object" ? Object.entries(value).flatMap(([k, v]) => strings(v, `${path}.${k}`)) : []);
const ofParts = (parts) => { const p = parts.filter((x) => x.layer !== "feather").flatMap((x) => x.points); const [x, y] = [p.map((q) => q[0]), p.map((q) => q[1])]; return { width: Math.max(...x) - Math.min(...x), height: Math.max(...y), low: Math.min(...y) }; };

test.describe("the animals", () => {
  test("more than forty dinosaurs of all groups, each row complete in both languages", () => {
    expect(EXTINCT.length).toBe(48);
    expect(JSON.parse(read("site.json")).description).toContain("Forty-eight");
    expect(new Set(ANIMALS.map((a) => a.id)).size).toBe(ANIMALS.length);
    for (const g of GROUPS) expect(ANIMALS.filter((a) => a.group === g).length, g).toBeGreaterThan(2);
    for (const a of ANIMALS) {
      expect(SKINS, a.id).toContain(a.skin);
      expect(a.size[0], a.id).toBeGreaterThan(0.2);
      expect(a.size[1], a.id).toBeGreaterThanOrEqual(a.size[0]);
      expect(a.size[1], a.id).toBeLessThan(40);
      if (a.mass?.every((m) => m !== null)) expect(a.mass[1], a.id).toBeGreaterThanOrEqual(a.mass[0]);
      expect(a.src.length, a.id).toBeGreaterThan(0);
      for (const s of a.src) expect(getSource(s), `${a.id}: ${s}`).toBeTruthy();
      if (a.alive) expect(a.age[1]).toBe(0);
      else expect(getPlace(a.place), a.id).toBeTruthy();
      for (const lang of UI_LANGS) for (const key of ["say", "means", "known", "guess"]) expect(a[lang][key].trim().length, `${a.id} ${lang} ${key}`).toBeGreaterThan(2);
      for (const key of ["means", "known", "guess"]) if (a.id !== "ostrich") expect(a.en[key], `${a.id} ${key}`).not.toBe(a.sv[key]);
    }
  });
  test("every dinosaur's range lies inside the Mesozoic, and the living birds are the only living ones", () => {
    for (const a of EXTINCT) {
      expect(a.age[0], a.id).toBeLessThanOrEqual(251.902);
      expect(a.age[1], a.id).toBeGreaterThanOrEqual(66);
      expect(a.age[0], a.id).toBeGreaterThanOrEqual(a.age[1]);
      expect(a.age[0], `${a.id}: none is older than the first certain dinosaurs`).toBeLessThanOrEqual(233.3);
    }
    expect(ANIMALS.filter((a) => a.alive).map((a) => a.id).sort()).toEqual(["chicken", "ostrich"]);
  });
  test("mass and length go together: a density that a body can have", () => {
    // Mass over length cubed, per group: a wrong unit or a slipped digit is far outside this.
    for (const a of ANIMALS.filter((x) => x.mass && !x.mass.includes(null) && x.id !== "ostrich" && x.branch !== "pterosaur")) {
      const shape = Math.sqrt(a.mass[0] * a.mass[1]) / ((a.size[0] + a.size[1]) / 2) ** 3;
      expect(shape, `${a.id} ${shape}`).toBeGreaterThan(0.5);
      expect(shape, `${a.id} ${shape}`).toBeLessThan(26);
    }
  });
  test("the lengths and ages of the best known ones, typed a second time", () => {
    // [id, low, high, oldest, youngest]
    for (const [id, low, high, from, to] of [["tyrannosaurus", 12, 12.8, 68, 66], ["triceratops", 7.9, 9, 68, 66], ["stegosaurus", 5.6, 9, 155, 145], ["diplodocus", 24, 26, 154, 145], ["velociraptor", 1.5, 2.07, 75, 71], ["argentinosaurus", 30, 35, 97, 92.7], ["spinosaurus", 14, 15, 100, 94], ["compsognathus", 0.7, 1.4, 151, 149]]) {
      const a = getAnimal(id);
      expect(a.size, id).toEqual([low, high]);
      expect(Math.abs(a.age[0] - from), `${id} from ${a.age[0]}`).toBeLessThan(5);
      expect(Math.abs(a.age[1] - to), `${id} to ${a.age[1]}`).toBeLessThan(5);
    }
  });
  test("how a row was read is said, and rows with something from memory are marked", () => {
    const t = UI.en;
    for (const a of ANIMALS) expect(readAs(a, t), a.id).toMatch(a.partlyMemory ? /memory/ : /article|abstract|excerpt/);
    expect(ANIMALS.filter((a) => a.partlyMemory).length).toBeGreaterThan(0);
    expect(pageAbout("wiki", getAnimal("chicken"))).toBe("https://en.wikipedia.org/wiki/Chicken");
    for (const a of ANIMALS) for (const s of a.src) if (pageAbout(s, a)) expect(isSafeUrl(pageAbout(s, a))).toBe(true);
  });
});

test.describe("the drawings", () => {
  const all = [...ANIMALS.map((a) => [a, false]), ...CHANGED.map((id) => [getAnimal(id), true])];
  test("the line along the body is as long as the data says, within 2 %, at every size", () => {
    expect(Object.keys(PLANS).sort()).toEqual(ANIMALS.map((a) => a.id).sort());
    for (const [a, old] of all) for (const size of ["low", "middle", "high"]) {
      const it = sized({ id: a.id, old, move: 0, turned: false }, { size, human: 170 });
      const wanted = { low: a.size[0], middle: (a.size[0] + a.size[1]) / 2, high: a.size[1] }[size];
      near(lineLength(it.shape.axis) * it.k, wanted, 0.02, `${a.id} ${size}`);
    }
  });
  test("the outline is as wide and high as the second implementation measures it, and never longer than the body", () => {
    for (const [a, old] of all) {
      const d = drawing(a.id, old);
      const real = ofParts(d.parts);
      const [width, height] = fixtures.boxes[`${a.id}${old ? ":old" : ""}`];
      near(real.width, width, 0.001, a.id);
      near(real.height, height, 0.001, a.id);
      near(d.box.right - d.box.left, real.width, 0.001, a.id);
      if (d.by === "length") expect(real.width, a.id).toBeLessThan(1.02);
      else near(d.by === "height" ? real.height : real.width, 1, 0.02, a.id);
      expect(real.low, a.id).toBeGreaterThanOrEqual(0);
      expect(real.low, a.id).toBeLessThan(0.006);
    }
    // Where the body is held level the outline itself is as long as the data says.
    for (const id of ["stegosaurus", "kentrosaurus", "ankylosaurus", "triceratops", "borealopelta", "spinosaurus", "mosasaurus", "elasmosaurus", "ichthyosaurus", "dimetrodon"]) near(ofParts(drawing(id).parts).width, 1, 0.02, id);
  });
  test("hips and backs are as high as on measured skeletons, within a tenth", () => {
    const measured = ANIMALS.filter((a) => a.hip || a.high);
    expect(measured.map((a) => a.id).sort()).toEqual(Object.keys(fixtures.heights).sort());
    for (const a of measured) {
      const [what, wanted, length] = fixtures.heights[a.id];
      expect(a[what === "hip" ? "hip" : "high"], a.id).toEqual([wanted, length]);
      near((what === "hip" ? drawing(a.id).hipHeight : ofParts(drawing(a.id).parts).height) * length, wanted, 0.1, a.id);
    }
  });
  test("feathers are drawn exactly where the text says that they are known or inferred", () => {
    for (const a of ANIMALS) expect(drawing(a.id).parts.some((p) => p.layer === "feather"), `${a.id}: ${a.skin}`).toBe(["feathers", "bristles", "inferred"].includes(a.skin));
    for (const id of CHANGED) expect(drawing(id, true).parts.some((p) => p.layer === "feather"), `${id} in the old picture`).toBe(false);
  });
  test("the old pictures differ from the new ones where the text says so", () => {
    const top = (id, old) => ofParts(drawing(id, old).parts).height;
    expect(top("tyrannosaurus", true)).toBeGreaterThan(top("tyrannosaurus", false) * 1.3);
    expect(top("spinosaurus", true)).toBeGreaterThan(top("spinosaurus", false) * 1.3);
    expect(drawing("velociraptor", true)).toBe(null);
  });
  test("the car, the bus and the person have the sizes in the text", () => {
    for (const id of ["car", "bus"]) {
      const real = ofParts(propDrawing(id).parts);
      near(real.width, 1, 0.01, id);
      near(real.height, PROP_SIZE[id].height / PROP_SIZE[id].length, 0.02, id);
      for (const lang of UI_LANGS) for (const v of [PROP_SIZE[id].length, PROP_SIZE[id].height]) expect(UI[lang].aboutProp[id]).toContain(lang === "sv" ? String(v).replace(".", ",") : String(v));
    }
    near(ofParts(propDrawing("human").parts).height, 1, 0.001);
  });
});

test.describe("time", () => {
  test("the periods and epochs are those of the chart, without gaps", () => {
    for (const e of EPOCHS) expect(e.from, e.id).toBe(fixtures.chart[e.id]);
    for (let i = 1; i < EPOCHS.length; i += 1) expect(EPOCHS[i].from).toBe(EPOCHS[i - 1].to);
    for (let i = 1; i < PERIODS.length; i += 1) expect(PERIODS[i].from).toBe(PERIODS[i - 1].to);
    expect(periodsOf([155, 145]).map((p) => p.id)).toEqual(["jurassic"]);
    expect(periodsOf([145, 140]).map((p) => p.id)).toEqual(["jurassic", "cretaceous"]);
  });
  test("who lived with whom, as the second implementation finds it", () => {
    for (const [a, b, wanted] of fixtures.pairs) {
      const got = compareAges(getAnimal(a).age, getAnimal(b).age);
      expect(got.together, `${a} ${b}`).toBe(wanted.together);
      expect(got.gap).toBeCloseTo(wanted.gap, 9);
      expect(got.overlap).toBeCloseTo(wanted.overlap, 9);
    }
  });
  test("Tyrannosaurus is closer to us than to Stegosaurus, and the texts use the figures of the data", () => {
    const [rex, stego] = ["tyrannosaurus", "stegosaurus"].map(getAnimal);
    const { gap, toUs, nearer } = nearerToUs(rex.age, stego.age);
    expect(gap).toBe(77);
    expect(toUs[0]).toBe(66);
    expect(nearer).toBe("us");
    for (const lang of UI_LANGS) {
      expect(meetWords(rex, stego, lang, UI[lang])).toContain("77");
      expect(QUESTIONS.find((q) => q.id === "near")[lang].explain).toContain("77");
      expect(QUESTIONS.find((q) => q.id === "near")[lang].explain).toContain("66");
    }
    expect(nearerToUs(getAnimal("velociraptor").age, getAnimal("deinonychus").age).nearer).toBe("each");
    expect(meetWords(rex, getAnimal("triceratops"), "en", UI.en)).toMatch(/overlap by 2 million years.*same part/);
    expect(meetWords(getAnimal("giraffatitan"), stego, "en", UI.en)).toMatch(/overlap.*different parts/);
    expect(meetWords(rex, rex, "en", UI.en)).toBe(UI.en.meetSame);
  });
  test("the timeline holds every dinosaur, and knows who lived at a moment", () => {
    expect(LINES.filter((a) => a.dinosaur).length).toBe(EXTINCT.length);
    expect(LINES.some((a) => a.id === "dimetrodon"), "older than the first dinosaur").toBe(false);
    expect(livingAt(66).map((a) => a.id)).toEqual(expect.arrayContaining(["tyrannosaurus", "triceratops"]));
    expect(livingAt(66).some((a) => a.id === "stegosaurus")).toBe(false);
    expect(livingAt(240)).toEqual([]);
  });
});

test.describe("the sums under How do we know", () => {
  test("speeds are those of the second implementation and of the published tracks", () => {
    for (const f of fixtures.tracks) { const r = readTrack(f.foot, f.stride); for (const key of ["hip", "relative", "alexander", "ruiz", "low", "high"]) near(r[key], f[key], 1e-9, key); }
    for (const [id, p] of Object.entries(PUBLISHED_TRACKS)) {
      const r = readTrack(TRACKS[id].foot, TRACKS[id].stride);
      expect(Math.abs(r.alexander - p.a), id).toBeLessThan(0.05);
      expect(Math.abs(r.ruiz - p.b), id).toBeLessThan(0.05);
      expect(r.gait).toBe("run");
    }
    expect(readTrack(TRACKS.stroll.foot, TRACKS.stroll.stride).gait).toBe("walk");
  });
  test("masses are those of the second implementation and of the published skeletons", () => {
    for (const [mm, two, four] of fixtures.masses) { near(massOnTwo(mm), two, 1e-9); near(massOnFour(mm), four, 1e-9); }
    for (const [id, e] of Object.entries(MASS_EXAMPLES)) near((e.kind === "two" ? massOnTwo : massOnFour)(e.girth), e.published, 0.002, id);
  });
  test("lead and uranium: half is left after one half-life, and an age goes there and back", () => {
    expect(leadRatio(4468)).toBeCloseTo(1, 12);
    for (const [age, ratio] of fixtures.ratios) { near(leadRatio(age), ratio, 1e-9); near(ageFromRatio(ratio), age, 1e-9); }
  });
  test("ash: more crystals narrow the layers but never the time between them; the range holds about as often as it should", () => {
    const random = makeRandom(9);
    let holds = 0;
    for (let i = 0; i < 400; i += 1) {
      let s = newSandwich(random);
      expect(s.above).toBeLessThan(s.fossil);
      expect(s.below).toBeGreaterThan(s.fossil);
      expect(fossilRange(s)).toBe(null);
      s = measure(measure(s, "above", 3, random), "below", 3, random);
      const first = layerAge(s.crystals.above).error;
      const r = fossilRange(s);
      if (s.fossil >= r.youngest && s.fossil <= r.oldest) holds += 1;
      s = measure(s, "above", 9, random);
      expect(layerAge(s.crystals.above).error).toBeCloseTo(first / 2, 9);
    }
    expect(holds / 400).toBeGreaterThan(0.95);
  });
  test("the chain of odds is the published 1 in 80 million, and random runs keep to the mean", () => {
    expect(chain(DEFAULT_ODDS)).toBe(80e6);
    expect(expected(DEFAULT_ODDS).at(-1)).toBeCloseTo(31.25, 9);
    for (const id of STEPS) expect(STEP_ODDS).toContain(DEFAULT_ODDS[id]);
    const random = makeRandom(3);
    let sum = 0;
    for (let i = 0; i < 2000; i += 1) {
      const run = runChain(DEFAULT_ODDS, random);
      for (let k = 1; k < run.length; k += 1) expect(run[k]).toBeLessThanOrEqual(run[k - 1]);
      sum += run.at(-1);
    }
    near(sum / 2000, 31.25, 0.03);
    expect(runChain(Object.fromEntries(STEPS.map((id) => [id, 1])), random).at(-1)).toBe(TREX_TOTAL);
  });
  test("a bone has one ring for every year, some of them lost, and far enough apart to be counted", () => {
    const random = makeRandom(4);
    for (let i = 0; i < 500; i += 1) {
      const b = newBone(random);
      expect(b.rings.length + b.lost).toBe(b.age);
      expect(b.cavity).toBeLessThan(b.rings[0]);
      for (let k = 1; k < b.rings.length; k += 1) expect((b.rings[k] - b.rings[k - 1]) * 122).toBeGreaterThan(2.9);
    }
  });
  test("bite forces are the published ranges", () => {
    expect(BITES.map((b) => [b.low, b.high])).toEqual([[35000, 57000], [8526, 34522], [null, 5641]]);
  });
});

test.describe("the line-up", () => {
  test("ready-made ones are whole, and things stand beside each other in the order given", () => {
    for (const [id, ids] of Object.entries(LINEUPS)) {
      const { list, left, right, top } = layout(lineupState(id));
      expect(list.map((i) => i.id)).toEqual(ids);
      for (let i = 1; i < list.length; i += 1) expect(list[i].x).toBeGreaterThan(list[i - 1].x + list[i - 1].width);
      expect(right - left).toBeGreaterThan(0.5);
      for (const i of list) expect(top).toBeGreaterThanOrEqual(i.height);
    }
  });
  test("add, remove and change keep to what is known and to the limit", () => {
    let s = startState();
    expect(add(s, "human")).toBe(s);
    expect(add(s, "dragon")).toBe(s);
    for (const id of ITEM_IDS) s = add(s, id);
    expect(s.items.length).toBe(MAX_ITEMS);
    expect(remove(s, "human").items.length).toBe(MAX_ITEMS - 1);
    expect(change(s, "human", { move: 1e9 }).items.find((i) => i.id === "human").move).toBe(200);
    expect(change(s, "human", { old: true }).items.find((i) => i.id === "human").old).toBe(false);
  });
  test("the view shows everything at zoom 0, 60 cm at zoom 100, and one animal whole when asked", () => {
    for (const id of Object.keys(LINEUPS)) for (const [w, h] of [[296, 210], [366, 285], [1160, 400]]) {
      const scene = layout(lineupState(id));
      const all = viewOf(scene, w, h, 0, null);
      expect(all.left).toBeLessThanOrEqual(scene.left);
      expect(all.left + all.seen).toBeGreaterThanOrEqual(scene.right);
      expect(scene.top * all.scale).toBeLessThanOrEqual(h - 53);
      expect(viewOf(scene, w, h, 100, null).seen).toBeCloseTo(0.6, 6);
      for (const item of scene.list) {
        const v = viewOf(scene, w, h, zoomOn(scene, item, w, h), item.x + item.width / 2);
        expect(v.left, `${id} ${item.id}`).toBeLessThanOrEqual(item.x + 0.001);
        expect(v.left + v.seen).toBeGreaterThanOrEqual(item.x + item.width - 0.001);
      }
    }
    expect([0.07, 0.3, 1.6, 12, 90].map(niceStep)).toEqual([0.02, 0.1, 0.5, 5, 20].map((v) => expect.closeTo(v, 9)));
  });
  test("names under the ground never collide unless there is no other way", () => {
    const labels = [30, 60, 90, 200].map((x, i) => ({ x, name: `Name number ${i}` }));
    const placed = arrange(labels, 366, (l) => l.name);
    for (const a of placed) for (const b of placed) if (a !== b && a.row === b.row) expect(Math.abs(a.at - b.at)).toBeGreaterThanOrEqual(a.text.length * 7.5);
    expect(arrange(Array(5).fill({ x: 50, name: "Tyrannosaurus" }), 300, (l) => l.name)).toBe(null);
    expect(arrange(Array(5).fill({ x: 50, name: "Tyrannosaurus" }), 300, (l) => l.name, true).length).toBe(5);
  });
  test("the summary names everything with its size, in both languages", () => {
    const state = startState();
    const en = sentence(state, layout(state), "en", UI.en);
    for (const word of ["Person, 170 cm", "Velociraptor", "Tyrannosaurus, 12.4 m"]) expect(en).toContain(word);
    expect(sentence(state, layout(state), "sv", UI.sv)).toContain("Tyrannosaurus, 12,4 m");
    expect(sentence({ ...state, items: [] }, layout({ ...state, items: [] }), "en", UI.en)).toBe(UI.en.stageEmpty);
  });
});

test.describe("the address and the storage", () => {
  test("a line-up goes there and back", () => {
    let s = lineupState("giants");
    s = change(s, "bus", { move: -3.5, turned: true });
    s = add(s, "tyrannosaurus");
    s = { ...change(s, "tyrannosaurus", { old: true, move: 12.34 }), size: "high", human: 143, feathers: false };
    const hash = formatHash(s);
    expect(hash).toBe("#s=human,bus.t.m-350,giraffatitan,diplodocus,argentinosaurus,tyrannosaurus.o.m1234&size=high&h=143&f=0");
    expect(parseHash(hash)).toEqual({ state: s, invalid: [], plain: false });
    const longest = { ...s, items: [...ITEM_IDS].sort((a, b) => b.length - a.length).slice(0, MAX_ITEMS).map((id) => ({ id, move: -199.99, turned: true, old: false })) };
    expect(formatHash(longest).length).toBeLessThan(MAX_HASH);
  });
  test("a hostile address gives a clean state or none", () => {
    for (const hash of ["", "#", "#quiz", null, 7]) expect(parseHash(hash).plain).toBe(true);
    for (const hash of ["#s=", "#s=dragon", "#s=__proto__", "#x=1", `#s=${"human,".repeat(200)}`, "#h=9999", "#size=huge", "#f=2", "#s=%E0%A4%A"]) {
      const { state, invalid } = parseHash(hash);
      expect(state, hash).toBe(null);
      expect(invalid.length, hash).toBeGreaterThan(0);
    }
    const { state, invalid } = parseHash("#s=human,human,tyrannosaurus.o,velociraptor.o,stegosaurus.m99999,<b>,bus&h=150&evil<script>=1");
    expect(state.items.map((i) => i.id)).toEqual(["human", "tyrannosaurus", "bus"]);
    expect(state.human).toBe(150);
    expect(invalid.join()).not.toMatch(/[<>]/);
    expect(parseHash(`#s=${ITEM_IDS.slice(0, 14).join(",")}`).state.items.length).toBe(MAX_ITEMS);
    expect(plainTarget("#quiz")).toBe("quiz");
    expect(plainTarget("#s=human")).toBe(null);
    expect(plainTarget('#"><img')).toBe(null);
  });
  test("stored data is checked: odd values are dropped, broken ones are reported", () => {
    for (const key of Object.values(KEYS)) expect(key.startsWith(`${NS}.`)).toBe(true);
    const s = change(lineupState("horns"), "triceratops", { move: 2 });
    expect(parseLineup(formatLineup(s))).toEqual({ status: "ok", state: s });
    expect(parseLineup(null).status).toBe("none");
    for (const raw of ["", "{", "[]", "null", "7", '{"v":2,"items":[]}', '{"v":1}', `{"v":1,"items":[],"x":"${"a".repeat(7000)}"}`]) expect(parseLineup(raw).status, raw.slice(0, 20)).toBe("corrupt");
    expect(cleanState({ items: [null, 5, { id: "human", move: "x" }, { id: "human" }, { id: "nobody" }], size: "xl", human: 99.5, feathers: "yes" })).toEqual({ ...startState(), items: [{ id: "human", move: 0, turned: false, old: false }] });
    const progress = { answers: { length: 1, sail: 0 }, guess: 20, order: null };
    expect(parseProgress(formatProgress(progress))).toEqual({ status: "ok", progress });
    expect(parseProgress('{"v":1,"answers":{"length":9,"__proto__":1,"x":1},"guess":99,"order":-1}')).toEqual({ status: "ok", progress: emptyProgress() });
    expect(parseProgress('{"v":1,"answers":[]}').status).toBe("corrupt");
    expect(score({ length: 1, sail: 0 })).toEqual({ answered: 2, correct: 1, total: 12 });
  });
});

test.describe("the family tree and the map", () => {
  test("every dinosaur sits on exactly one branch of both trees, and nothing else does", () => {
    for (const kind of TREE_IDS) {
      const nodes = flatten(TREES[kind]).map((n) => n.id);
      expect(new Set(nodes).size, kind).toBe(nodes.length);
      expect(countOn(TREES[kind]), kind).toBe(ANIMALS.filter((a) => a.dinosaur).length);
      for (const id of nodes) for (const lang of UI_LANGS) expect(UI[lang].branches[id]?.length, `${lang} ${id}`).toBe(2);
      for (const a of ANIMALS) expect(nodes.includes(a.branch), a.id).toBe(a.dinosaur);
      for (const n of flatten(TREES[kind])) expect(n.children.length + animalsOn(n.id).length, `${n.id} is empty`).toBeGreaterThan(0);
    }
    expect(pathTo("birds")).toEqual(["dinosaurs", "saurischia", "theropods", "tetanurae", "coelurosaurs", "birds"]);
    // The one thing the proposal of 2017 changes: who stands beside the meat-eaters.
    expect(pathTo("birds", TREES.proposal)).toContain("ornithoscelida");
    expect(pathTo("hadrosaurs", TREES.proposal)).toContain("ornithoscelida");
    expect(pathTo("titanosaurs", TREES.proposal)).not.toContain("ornithoscelida");
    expect(pathTo("herrerasaurs", TREES.proposal)).not.toContain("ornithoscelida");
  });
  test("groups and branches agree", () => {
    for (const a of ANIMALS.filter((x) => x.dinosaur)) {
      const path = pathTo(a.branch);
      const wanted = { armour: "thyreophora", horns: "marginocephalia", ornithopod: "ornithischia", sauropod: "sauropodomorphs", theropod: "saurischia" }[a.group];
      expect(path, a.id).toContain(wanted);
    }
  });
  test("every place is on the map, has words in both languages and somebody who was found there", () => {
    for (const p of PLACES) {
      const [x, y] = project([p.lon, p.lat]);
      for (const v of [x, y]) { expect(v, p.id).toBeGreaterThan(0); expect(v, p.id).toBeLessThan(1); }
      expect(p.en.then).not.toBe(p.sv.then);
      if (!["kristianstad", "vallakra"].includes(p.id)) expect(ANIMALS.some((a) => a.place === p.id), p.id).toBe(true);
    }
    expect(nearestPlace(...project([getPlace("kemkem").lon, getPlace("kemkem").lat]))).toBe("kemkem");
    expect(nearestPlace(...project([-150, 0]))).toBe(null);
    expect(MAP.east - MAP.west).toBe(360);
  });
});

test.describe("the games", () => {
  test("points for a size: inside the range, near it, further off", () => {
    expect([10, 12, 13].map((g) => guessPoints(g, [10, 13]))).toEqual([3, 3, 3]);
    expect([10 * (1 - NEAR) + 0.01, 13 * (1 + NEAR) - 0.01].map((g) => guessPoints(g, [10, 13]))).toEqual([2, 2]);
    expect([10 * (1 - FAR) + 0.01, 13 * (1 + FAR) - 0.01].map((g) => guessPoints(g, [10, 13]))).toEqual([1, 1]);
    expect([5.9, 18.3].map((g) => guessPoints(g, [10, 13]))).toEqual([0, 0]);
    for (const lang of UI_LANGS) for (const share of [NEAR, FAR]) expect(UI[lang].guessIntro).toContain(String(share * 100));
    expect(GUESS_ROUNDS * 3).toBe(MAX_GUESS);
    expect(ORDER_ROUNDS * ORDER_SIZE).toBe(MAX_ORDER);
    for (const a of EXTINCT) expect(guessPoints(fromSlider(toSlider((a.size[0] + a.size[1]) / 2)), a.size), `${a.id} can be hit with the slider`).toBeGreaterThanOrEqual(2);
  });
  test("a round of ages has one right order only, and does not start with it", () => {
    const random = makeRandom(11);
    for (let i = 0; i < 300; i += 1) {
      const ids = orderRound(random);
      expect(new Set(ids).size).toBe(ORDER_SIZE);
      const right = rightOrder(ids).map(getAnimal);
      for (let k = 1; k < ORDER_SIZE; k += 1) expect(right[k - 1].age[1]).toBeGreaterThan(right[k].age[0]);
      expect(rightPlaces(ids)).toBeLessThan(ORDER_SIZE);
      expect(rightPlaces(rightOrder(ids))).toBe(ORDER_SIZE);
    }
    expect(moved(["a", "b", "c"], "c", -1)).toEqual(["a", "c", "b"]);
    expect(moved(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
    expect(new Set(guessDeck(random)).size).toBe(GUESS_ROUNDS);
  });
});

test.describe("texts and sources", () => {
  test("both languages have the same keys, the same places to fill in, and different words", () => {
    const [en, sv] = [new Map(strings(UI.en)), new Map(strings(UI.sv))];
    expect([...en.keys()]).toEqual([...sv.keys()]);
    const places = (text) => (text.match(/\{\w+\}/g) ?? []).sort().join();
    const same = [];
    for (const [key, text] of en) {
      expect(places(sv.get(key)), key).toBe(places(text));
      if (text === sv.get(key) && text.length > 14) same.push(key);
    }
    expect(same.filter((k) => !/^\.(works|more|bites|tracks|massExamples|colours|sweden|speedUnit|speedOut)/.test(k))).toEqual([]);
    for (const [key, text] of en) if (!key.startsWith(".sweden")) expect(text, key).not.toMatch(/[åäö]/i);
  });
  test("every key in the page and the code exists", () => {
    const used = new Set([...read("index.html").matchAll(/data-i18n(?:-label)?="(\w+)"/g)].map((m) => m[1]));
    for (const file of ["app.js", "stage.js", "sections.js", "know-ui.js", "game-ui.js", "charts.js", "format.js"]) for (const m of read(file).matchAll(/\bt\.(\w+)/g)) used.add(m[1]);
    for (const key of used) expect(UI.en, key).toHaveProperty(key);
    const spare = Object.keys(UI.en).filter((key) => !used.has(key) && !["noticeLink", "noticeBad", "noticeCorrupt", "noticeStorage", "noticeCopied", "noticeCopyFailed", "noticeFull", "noticeKept"].includes(key));
    expect(spare, "texts that nothing shows").toEqual([]);
  });
  test("numbers follow the language", () => {
    expect(metres(0.63, "en")).toBe(`63${NB}cm`);
    expect(metres(12.35, "sv")).toBe(`12,4${NB}m`);
    expect(lengthRange([1.5, 2.07], "sv")).toBe(`1,5–2,07${NB}m`);
    expect(lengthRange([0.4, 0.6], "en")).toBe(`40–60${NB}cm`);
    expect(massRange([700, 1600], "en", UI.en)).toBe(`700${NB}kg–1.6${NB}tonnes`);
    expect(massRange([6000, 9500], "sv", UI.sv)).toBe(`6–9,5${NB}ton`);
    expect(massRange(null, "en", UI.en)).toBe(UI.en.massUnknown);
    expect(massRange([null, 10000], "en", UI.en)).toBe(`up to 10${NB}tonnes`);
    expect(massRange([0.11, null], "en", UI.en)).toBe(`from about 110${NB}g`);
    expect(ageRange([80.5, 80.5], "sv")).toBe("80,5");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
  test("the language: a stored choice, then the browser's, then English", () => {
    expect(pickUiLang("sv", ["en"])).toBe("sv");
    expect(pickUiLang("xx", ["de-DE", "sv-FI"])).toBe("sv");
    expect(pickUiLang(null, ["fr"])).toBe("en");
    for (const a of ANIMALS) expect(nameOf(a, "sv").length).toBeGreaterThan(2);
    expect([nameOf(getAnimal("chicken"), "sv"), nameOf(getAnimal("chicken"), "en")]).toEqual(["Höna", "Chicken"]);
  });
  test("twelve myths, twelve questions with spread answers, and more than thirty words", () => {
    expect(MYTHS.length).toBe(12);
    for (const m of MYTHS) { expect(VERDICTS).toContain(m.verdict); expect(m.en.text).not.toBe(m.sv.text); }
    expect(QUESTIONS.length).toBe(12);
    for (const n of [0, 1, 2]) expect(QUESTIONS.filter((q) => q.answer === n).length).toBeGreaterThan(2);
    for (const q of QUESTIONS) for (const lang of UI_LANGS) expect(new Set(q[lang].options).size, q.id).toBe(3);
    expect(TERMS.length).toBeGreaterThan(30);
    expect(searchTerms("half", "en").map((x) => x.id)).toContain("halflife");
    expect(searchTerms("  ZIRKON ", "sv").map((x) => x.id)).toContain("zircon");
    expect(searchTerms("qqq", "en")).toEqual([]);
  });
  test("every source is used, is a safe address and says how it was read", () => {
    const used = new Set([...ANIMALS.flatMap((a) => a.src), ...MYTHS.flatMap((m) => m.src), ...QUESTIONS.map((q) => q.src), ...UI.en.sweden.flatMap((c) => c.src), ...UI.en.colours.map((c) => c.src), ...BITES.map((b) => b.id)]);
    for (const file of ["sections.js", "know-ui.js"]) for (const m of read(file).matchAll(/refs\(\[([^\]]*)\]/g)) for (const id of m[1].matchAll(/"(\w+)"/g)) used.add(id[1]);
    for (const m of read("sections.js").match(/const OLD_SOURCES = .*/)[0].matchAll(/"(\w+)"/g)) used.add(m[1]);
    for (const id of used) expect(getSource(id), id).toBeTruthy();
    expect(SOURCES.filter((s) => !used.has(s.id)).map((s) => s.id), "sources that nothing points to").toEqual([]);
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
    for (const s of SOURCES) { expect(isSafeUrl(s.url), s.id).toBe(true); expect(HOWS).toContain(s.how); }
    for (const bad of ["javascript:alert(1)", "http://example.com", "https://user:x@example.com", "nonsense"]) expect(isSafeUrl(bad)).toBe(false);
    expect(UI.sv.sweden.map((c) => c.src)).toEqual(UI.en.sweden.map((c) => c.src));
  });
  test("figures in the two languages' texts are the same", () => {
    const numbers = (text) => (text.replace(/(\d)[\s\u00a0,](?=\d{3}(?!\d))/g, "$1").replace(/(\d),(\d)/g, "$1.$2").match(/\d+(\.\d+)?/g) ?? []).sort().join(" ");
    const [en, sv] = [new Map(strings(UI.en)), new Map(strings(UI.sv))];
    for (const [key, text] of en) expect(numbers(sv.get(key)), key).toBe(numbers(text));
    for (const a of ANIMALS) for (const key of ["known", "guess"]) expect(numbers(a.sv[key]), `${a.id} ${key}`).toBe(numbers(a.en[key]));
    for (const m of MYTHS) expect(numbers(m.sv.text), m.id).toBe(numbers(m.en.text));
    for (const q of QUESTIONS) expect(numbers(q.sv.explain), q.id).toBe(numbers(q.en.explain));
    for (const x of TERMS) expect(numbers(x.sv.text), x.id).toBe(numbers(x.en.text));
  });
});

test.describe("the code itself", () => {
  const files = readdirSync(SITE).filter((f) => f.endsWith(".js"));
  test("no markup from data, no network, no inline code, a strict policy", () => {
    for (const file of files) expect(read(file), file).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|console\./);
    const html = read("index.html");
    expect(html).toContain("default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'");
    expect(html).not.toMatch(/<style|\sstyle=|\son\w+=|<script(?![^>]*src=)/);
    expect(html).toContain('href="../../"');
    expect(read("style.css")).not.toMatch(/scroll-behavior|@import|url\(/);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
  test("links to other pages in the collection lead somewhere", () => {
    for (const lang of UI_LANGS) for (const [href] of UI[lang].more) expect(existsSync(new URL(`${href}index.html`, SITE)), href).toBe(true);
    for (const m of [read("index.html"), read("know-ui.js")].join("").matchAll(/"(\.\.\/[a-z-]+\/)"/g)) expect(existsSync(new URL(`${m[1]}index.html`, SITE)), m[1]).toBe(true);
  });
  test("every reference carries the current version token (run tests/version.mjs --write after a change)", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(assetFiles().length);
    for (const ref of refs) expect(ref.token, `${ref.file}: ${ref.target}`).toBe(token);
  });
});

test("the map has north at the top, and the right answers are the ones typed here a second time", () => {
  // Longitude 10 is in the middle of a map from 170 west to 190 east; the shares are worked out by hand.
  for (const [at, x, y] of [[[10, 84], 0.5, 0], [[10, -88], 0.5, 1], [[-170, -2], 0, 0.5], [[100, 41], 0.75, 0.25], [[-175, -2], 355 / 360, 0.5]]) {
    const [fx, fy] = project(at);
    expect(fx, String(at)).toBeCloseTo(x, 6);
    expect(fy, String(at)).toBeCloseTo(y, 6);
  }
  const RIGHT = {
    length: "Along the backbone, with all its curves", near: "You", outsider: "Mosasaurus", sail: "Humans",
    knobs: "Knobs on an arm bone show where they were attached", mass: "The methods build on different assumptions, and the animals varied",
    ash: "Usually volcanic ash above and below it", speed: "The stride and the height of the hip", sweden: "Tracks, teeth and single bones, in Scania",
    thumb: "On the nose", odds: "Tens of millions", end: "The asteroid at Chicxulub",
  };
  expect(Object.fromEntries(QUESTIONS.map((q) => [q.id, q.en.options[q.answer]]))).toEqual(RIGHT);
});
