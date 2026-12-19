// Unit tests without a browser: the clock, the epochs, the readouts against the fixtures written
// by verify-math.py, the address and stored settings with hostile input, the scene, the words in
// both languages, the sources, the version tokens and a few static rules for the code itself.
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { DEFAULT_SPEED, FINE_STEP, FRAME_CAP_MS, FULL_RUN_SECONDS, SPEEDS, advance, clampLog, faster, frameTime, fromPosition, isSpeed, makeClock, sliderRange, sliderValue, slower, step, toPosition } from "../clock.js";
import { EPOCHS, EPOCH_IDS, EPOCH_STATUSES, KINDS, STOP_TOLERANCE, epochAt, getEpoch, nextStop, previousStop, stopOf, stops } from "../epochs.js";
import { formatEnergy, formatScale, formatTemperature } from "../format.js";
import { UI, UI_LANGS, pickUiLang } from "../i18n.js";
import { READOUT_KEYS, READOUT_SOURCES, formatRedshift, formatSpeed, readings, safeLog, tableRows, valueText } from "../readout.js";
import { BACKGROUND_STOPS, backgroundColor, census, layers, makeScene, mulberry32, neutronShare, smooth } from "../scene.js";
import { SOURCES, SOURCE_IDS, getSource, isSafeUrl } from "../sources.js";
import { KEYS, NS, formatFlag, parseFlag, parseStoredSpeed } from "../storage.js";
import { MIN_LOG_TIME, maxLogTime, stateAt } from "../thermal.js";
import { MAX_HASH, formatHash, parseHash, parseSpeed, parseTime, plainTarget } from "../urlstate.js";
import { assetFiles, computeToken, references } from "./version.mjs";

const SITE = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, SITE), "utf8");
const fixtures = JSON.parse(read("tests/fixtures.json"));
const clock = makeClock(MIN_LOG_TIME, maxLogTime());
const close = (actual, expected, tolerance) => expect(Math.abs(actual - expected) / Math.abs(expected)).toBeLessThan(tolerance);
const HOSTILE = [NaN, Infinity, -Infinity, 1e9, -1e9, "12", null, undefined, {}, [], true];

test.describe("the clock", () => {
  test("covers the whole history, and 1× plays it in about 90 seconds", () => {
    expect(clock.min).toBe(-44);
    close(clock.max, fixtures.clock.max, 1e-9);
    close(clock.rate, fixtures.clock.decades_per_second, 1e-9);
    expect(FULL_RUN_SECONDS).toBe(90);
    // Sixty frames a second for ninety seconds, give or take rounding.
    let logT = clock.min;
    let frames = 0;
    let ended = false;
    while (!ended && frames < 10_000) {
      ({ logT, ended } = advance(clock, logT, 1, 1000 / 60));
      frames += 1;
    }
    expect(logT).toBe(clock.max);
    expect(Math.abs(frames / 60 - 90)).toBeLessThan(0.1);
  });

  test("a clock needs a real range", () => {
    for (const [min, max] of [[0, 0], [1, 0], [NaN, 1], [0, Infinity], ["0", 1]]) expect(() => makeClock(min, max)).toThrow(RangeError);
  });

  test("times are clamped, and anything that is not a number becomes the start", () => {
    expect(clampLog(clock, -100)).toBe(clock.min);
    expect(clampLog(clock, 100)).toBe(clock.max);
    expect(clampLog(clock, 3.5)).toBe(3.5);
    for (const bad of [NaN, Infinity, "3", null, undefined, {}]) expect(clampLog(clock, bad)).toBe(clock.min);
  });

  test("position and time convert both ways and stay inside 0–1", () => {
    for (const x of [-44, -30, 0, 13.08, clock.max]) close(fromPosition(clock, toPosition(clock, x)) + 100, x + 100, 1e-12);
    expect(toPosition(clock, -44)).toBe(0);
    expect(toPosition(clock, 99)).toBe(1);
    expect(toPosition(clock, NaN)).toBe(0);
    expect(fromPosition(clock, -1)).toBe(clock.min);
    expect(fromPosition(clock, 2)).toBe(clock.max);
    expect(fromPosition(clock, NaN)).toBe(clock.min);
    for (const sample of fixtures.samples) close(toPosition(clock, sample.log_seconds) + 1, sample.position + 1, 1e-9);
  });

  test("speed steps: slower and faster move one step and stop at the ends", () => {
    expect(SPEEDS).toEqual([0.1, 0.25, 0.5, 1, 2, 4, 8]);
    expect(DEFAULT_SPEED).toBe(1);
    expect(slower(1)).toBe(0.5);
    expect(faster(1)).toBe(2);
    expect(slower(0.1)).toBe(0.1);
    expect(faster(8)).toBe(8);
    let speed = 8;
    for (let i = 0; i < 20; i += 1) speed = slower(speed);
    expect(speed).toBe(0.1);
    for (let i = 0; i < 20; i += 1) speed = faster(speed);
    expect(speed).toBe(8);
    for (const bad of [0, 3, -1, NaN, "1", null]) {
      expect(isSpeed(bad)).toBe(false);
      expect(slower(bad)).toBe(1);
      expect(faster(bad)).toBe(1);
    }
  });

  test("a frame advances by elapsed time × speed × rate", () => {
    for (const speed of SPEEDS) {
      const { logT, ended, stoppedAt } = advance(clock, -20, speed, 50);
      close(logT - -20, 0.05 * speed * clock.rate, 1e-9);
      expect(ended).toBe(false);
      expect(stoppedAt).toBeNull();
    }
    const slow = advance(clock, 0, 0.25, 16).logT;
    const fast = advance(clock, 0, 4, 16).logT;
    close(fast / slow, 16, 1e-9);
  });

  test("a long frame counts for at most 100 ms, and a broken one for nothing", () => {
    expect(FRAME_CAP_MS).toBe(100);
    expect(advance(clock, 0, 1, 60_000).logT).toBe(advance(clock, 0, 1, 100).logT);
    expect(frameTime(5000)).toBe(100);
    for (const bad of [NaN, -5, 0, Infinity, "16", null, undefined]) {
      expect(frameTime(bad)).toBe(0);
      expect(advance(clock, 2, 8, bad).logT).toBe(2);
    }
  });

  test("the clock stops at the end and never passes it", () => {
    const result = advance(clock, clock.max - 0.001, 8, 100);
    expect(result).toEqual({ logT: clock.max, ended: true, stoppedAt: null });
    expect(advance(clock, clock.max, 1, 16)).toEqual({ logT: clock.max, ended: true, stoppedAt: null });
    expect(advance(clock, 999, 1, 16).logT).toBe(clock.max);
    expect(advance(clock, NaN, 1, 0).logT).toBe(clock.min);
  });

  test("an unknown speed is refused", () => {
    for (const bad of [0, 3, -1, NaN, "1", null, undefined, Infinity]) expect(() => advance(clock, 0, bad, 16)).toThrow(RangeError);
  });

  test("with stops, the clock halts on the first one it reaches, and leaves one it is standing on", () => {
    const list = [-11, -4, 2];
    expect(advance(clock, -11.01, 8, 100, list)).toEqual({ logT: -11, ended: false, stoppedAt: -11 });
    const leaving = advance(clock, -11, 8, 100, list);
    expect(leaving.stoppedAt).toBeNull();
    expect(leaving.logT).toBeGreaterThan(-11);
    // Restored from an address with two decimals: 0.004 short of the stop counts as being on it.
    expect(advance(clock, -11.004, 1, 16, list, STOP_TOLERANCE).stoppedAt).toBeNull();
    expect(advance(clock, -11.004, 1, 16, list, 0).stoppedAt).toBe(-11);
    expect(advance(clock, -20, 1, 16, list).stoppedAt).toBeNull();
    expect(advance(clock, 0, 1, 16, [NaN, "x", null]).stoppedAt).toBeNull();
  });

  test("steps are clamped at both ends", () => {
    expect(FINE_STEP).toBe(0.1);
    close(step(clock, 0, 0.1), 0.1, 1e-12);
    expect(step(clock, clock.min, -1)).toBe(clock.min);
    expect(step(clock, clock.max, 1)).toBe(clock.max);
    expect(step(clock, 5, NaN)).toBe(5);
  });

  test("the slider's range holds the whole clock in steps of a hundredth", () => {
    const range = sliderRange(clock);
    expect(range.min).toBe(-44);
    expect(range.step).toBe(0.01);
    expect(range.max).toBeGreaterThanOrEqual(clock.max);
    expect(range.max - clock.max).toBeLessThan(0.01);
    expect(sliderValue(clock, -44)).toBe("-44.00");
    expect(sliderValue(clock, 99)).toBe(clock.max.toFixed(2));
    expect(sliderValue(clock, NaN)).toBe("-44.00");
  });
});

test.describe("epochs", () => {
  test("the list matches the independent one in the fixtures, in order of time", () => {
    expect(EPOCH_IDS).toEqual(fixtures.epochs.map((e) => e.id));
    EPOCHS.forEach((epoch, i) => {
      close(epoch.from + 100, fixtures.epochs[i].from + 100, 1e-12);
      close(stopOf(epoch.id) + 100, fixtures.epochs[i].stop.log_seconds + 100, 1e-9);
      expect(EPOCH_STATUSES).toContain(epoch.status);
      expect(epoch.kinds.length).toBeGreaterThan(0);
      for (const kind of epoch.kinds) expect(KINDS).toContain(kind);
      if (i > 0) expect(epoch.from).toBeGreaterThan(EPOCHS[i - 1].from);
      // The stop lies inside the epoch.
      expect(stopOf(epoch.id)).toBeGreaterThanOrEqual(epoch.from);
      if (i + 1 < EPOCHS.length) expect(stopOf(epoch.id)).toBeLessThan(EPOCHS[i + 1].from);
    });
  });

  test("an epoch starts exactly at its boundary", () => {
    EPOCHS.forEach((epoch, i) => {
      expect(epochAt(epoch.from).id).toBe(epoch.id);
      expect(epochAt(epoch.from + 1e-9).id).toBe(epoch.id);
      if (i > 0) expect(epochAt(epoch.from - 1e-9).id).toBe(EPOCHS[i - 1].id);
    });
    expect(epochAt(-1000).id).toBe("planck");
    expect(epochAt(1000).id).toBe("today");
    expect(epochAt(-12).id).toBe("quark");
    expect(epochAt(-12.0001).id).toBe("soup");
    expect(epochAt(maxLogTime()).id).toBe("today");
    for (const bad of [NaN, "1", null, undefined]) expect(() => epochAt(bad)).toThrow(RangeError);
  });

  test("everything before 10⁻³² s is marked as not established, and nothing is drawn but a question mark or a grid", () => {
    for (const id of ["planck", "gut", "inflation", "soup"]) expect(getEpoch(id).status).toBe("open");
    expect(getEpoch("planck").kinds).toEqual(["unknown"]);
    expect(getEpoch("gut").kinds).toEqual(["unknown"]);
    expect(getEpoch("inflation").kinds).toEqual(["grid"]);
  });

  test("the boundaries are those of the sister page", async () => {
    const sister = new URL("../big-bang/story.js", SITE);
    test.skip(!existsSync(sister), "sites/big-bang is not here");
    const story = await import(sister.href);
    const renamed = { plasma: "radiation" };
    for (const epoch of EPOCHS) expect(epoch.from, epoch.id).toBe(story.getEpoch(renamed[epoch.id] ?? epoch.id).from);
  });

  test("next and previous stop", () => {
    const list = stops();
    expect(list).toHaveLength(EPOCHS.length);
    expect(list[0]).toBe(-44);
    expect(list.at(-1)).toBe(maxLogTime());
    expect(nextStop(-44)).toBe(-40);
    expect(nextStop(-40)).toBe(-34);
    expect(nextStop(-40.004)).toBe(-34);
    expect(nextStop(-12)).toBe(-11);
    expect(nextStop(maxLogTime())).toBe(maxLogTime());
    expect(nextStop(17.63)).toBe(maxLogTime());
    expect(previousStop(-44)).toBe(-44);
    expect(previousStop(-40)).toBe(-44);
    expect(previousStop(-39.9)).toBe(-40);
    expect(previousStop(maxLogTime())).toBe(list.at(-2));
    for (const bad of [NaN, "1", null]) {
      expect(() => nextStop(bad)).toThrow(RangeError);
      expect(() => previousStop(bad)).toThrow(RangeError);
    }
    expect(() => stopOf("nope")).toThrow(RangeError);
  });
});

test.describe("readouts against the fixtures", () => {
  const all = [...fixtures.epochs.map((e) => e.stop), ...fixtures.samples];

  test("temperature, energy, scale factor and redshift at every stop and sample", () => {
    for (const expected of all) {
      const state = stateAt(Math.min(expected.log_seconds, maxLogTime()));
      expect(state.established).toBe(expected.established);
      expect(state.precision).toBe(expected.precision);
      close(state.seconds, expected.seconds, 1e-9);
      if (!expected.established) {
        expect([state.temperature, state.energy, state.scale, state.redshift]).toEqual([null, null, null, null]);
        continue;
      }
      const tolerance = expected.precision === "two" ? fixtures.tolerance.integral : 1e-9;
      close(state.temperature, expected.temperature, tolerance);
      close(state.energy, expected.energy_ev, tolerance);
      close(state.scale, expected.scale, tolerance);
      if (expected.redshift === 0) expect(state.redshift).toBe(0);
      else close(state.redshift, expected.redshift, tolerance * 20);
      // 1 + z is the inverse of the scale factor, not the other way round.
      close((1 + state.redshift) * state.scale, 1, 1e-12);
    }
  });

  test("the texts are the fixture values in the page's formats", () => {
    for (const lang of UI_LANGS) {
      const t = UI[lang];
      for (const { id, stop } of fixtures.epochs) {
        const r = readings(stopOf(id), lang, t);
        expect(r.epoch.id).toBe(id);
        if (!stop.established) {
          expect([r.temperature, r.energy, r.scale, r.redshift]).toEqual(Array(4).fill(t.unknownValue));
          continue;
        }
        const order = stop.precision === "order";
        const about = (text) => (id === "today" ? text : lang === "sv" ? `omkring ${text}` : `about ${text}`);
        expect(r.temperature).toBe(about(formatTemperature(stop.temperature, lang, { order, digits: id === "today" ? 3 : 2 })));
        expect(r.energy).toBe(about(formatEnergy(stop.energy_ev, lang, { order })));
        expect(r.scale).toBe(about(formatScale(stop.scale, lang, { order })));
        expect(r.redshift).toBe(about(formatRedshift(stop.redshift, lang, { order })));
      }
    }
  });

  test("well-known values come out as expected, with no false precision", () => {
    const en = (id) => readings(stopOf(id), "en", UI.en);
    const sv = (id) => readings(stopOf(id), "sv", UI.sv);
    expect(en("recombination")).toMatchObject({ time: "380,000\u00a0years", temperature: "about 2,900\u00a0K", energy: "about 0.25\u00a0eV", scale: "about 1/1,100", redshift: "about 1,100" });
    expect(sv("recombination")).toMatchObject({ time: "380\u202f000\u00a0år", temperature: "omkring 2\u202f900\u00a0K", energy: "omkring 0,25\u00a0eV", scale: "omkring 1/1\u202f100", redshift: "omkring 1\u202f100" });
    expect(en("bbn")).toMatchObject({ time: "3.0\u00a0minutes", temperature: "about 10⁹\u00a0K", energy: "about 100\u00a0keV", scale: "about 10⁻⁹", redshift: "about 10⁹" });
    expect(en("hadron")).toMatchObject({ temperature: "about 10¹²\u00a0K", energy: "about 100\u00a0MeV" });
    expect(en("today")).toMatchObject({ time: "13.8\u00a0billion\u00a0years", temperature: "2.73\u00a0K", scale: "100%", redshift: "0" });
    expect(sv("today")).toMatchObject({ time: "13,8\u00a0miljarder\u00a0år", temperature: "2,73\u00a0K", scale: "100\u00a0%", redshift: "0" });
    expect(en("planck")).toMatchObject({ time: "1.0\u00a0×\u00a010⁻⁴⁴\u00a0s", temperature: "unknown", redshift: "unknown" });
    expect(sv("planck").time).toBe("1,0\u00a0·\u00a010⁻⁴⁴\u00a0s");
  });

  test("hostile times never give NaN: they are clamped to the timeline", () => {
    for (const lang of UI_LANGS) {
      for (const bad of HOSTILE) {
        const r = readings(bad, lang, UI[lang]);
        const text = [r.time, r.temperature, r.energy, r.scale, r.redshift, valueText(bad, lang, UI[lang])].join(" ");
        expect(text).not.toMatch(/NaN|undefined|Infinity|null|\[object/);
        expect(safeLog(bad)).toBeGreaterThanOrEqual(MIN_LOG_TIME);
        expect(safeLog(bad)).toBeLessThanOrEqual(maxLogTime());
      }
    }
    expect(readings(1e9, "en", UI.en).epoch.id).toBe("today");
    expect(readings(NaN, "en", UI.en).epoch.id).toBe("planck");
  });

  test("redshift and speed as text", () => {
    expect(formatRedshift(1089.8, "en")).toBe("1,100");
    expect(formatRedshift(1089.8, "sv")).toBe("1\u202f100");
    expect(formatRedshift(0.0862, "sv")).toBe("0,086");
    expect(formatRedshift(5e11, "en", { order: true })).toBe("10¹²");
    expect(formatRedshift(0, "en")).toBe("0");
    for (const bad of [NaN, -1, Infinity, "3", null]) expect(formatRedshift(bad, "en")).toBe("–");
    expect(SPEEDS.map((s) => formatSpeed(s, "en"))).toEqual(["0.1×", "0.25×", "0.5×", "1×", "2×", "4×", "8×"]);
    expect(SPEEDS.map((s) => formatSpeed(s, "sv"))).toEqual(["0,1×", "0,25×", "0,5×", "1×", "2×", "4×", "8×"]);
    for (const bad of [3, NaN, "1", null]) expect(formatSpeed(bad, "en")).toBe("–");
  });

  test("the table has one row per epoch, and the slider's spoken value names time and epoch", () => {
    const rows = tableRows("en", UI.en);
    expect(rows.map((r) => r.epoch.id)).toEqual(EPOCH_IDS);
    expect(valueText(stopOf("recombination"), "en", UI.en)).toBe("380,000\u00a0years: The first atoms: the light is released");
    expect(valueText(-44, "sv", UI.sv)).toBe("1,0\u00a0·\u00a010⁻⁴⁴\u00a0s: Planckepoken");
  });
});

test.describe("the address (hash)", () => {
  test("valid states are read", () => {
    expect(parseHash("#t=13.08&v=0.5", clock)).toEqual({ logT: 13.08, speed: 0.5, invalid: [], plain: false });
    expect(parseHash("#t=-11", clock)).toMatchObject({ logT: -11, speed: null, invalid: [] });
    expect(parseHash("#v=8", clock)).toMatchObject({ logT: null, speed: 8 });
    expect(parseHash("#t=17.64", clock).logT).toBe(clock.max);
    expect(parseHash("#t=-44", clock).logT).toBe(-44);
  });

  test("a hash without = is a place in the page, not state", () => {
    for (const hash of ["", "#", "#main", "#src-planck2018", null, undefined, 42]) expect(parseHash(hash, clock)).toEqual({ logT: null, speed: null, invalid: [], plain: true });
    expect(plainTarget("#src-planck2018")).toBe("src-planck2018");
    expect(plainTarget("#<img>")).toBeNull();
  });

  test("hostile values are rejected one by one and reported", () => {
    const bad = ["999", "-45", "17.66", "1e1", "0x10", " 3", "3 ", "3.123", "+3", "--3", "NaN", "Infinity", "", "１２", "3,5", "-", ".5", "5.", "<script>", "%00", "9".repeat(40)];
    for (const raw of bad) {
      expect(parseTime(raw, clock), raw).toBeNull();
      expect(parseHash(`#t=${encodeURIComponent(raw)}`, clock), raw).toMatchObject({ logT: null, invalid: ["t"] });
    }
    for (const raw of ["3", "0.3", "1.0", "01", "1x", "fast", "", "-1", "NaN", "8 ", "0.25e0"]) {
      expect(parseSpeed(raw), raw).toBeNull();
      expect(parseHash(`#v=${encodeURIComponent(raw)}`, clock)).toMatchObject({ speed: null, invalid: ["v"] });
    }
    for (const bad2 of [3, null, undefined, {}, NaN]) {
      expect(parseTime(bad2, clock)).toBeNull();
      expect(parseSpeed(bad2)).toBeNull();
    }
    const mixed = parseHash("#t=-11&v=77&<img src=x onerror=alert(1)>=1&__proto__=2&t=5", clock);
    expect(mixed.logT).toBe(-11);
    expect(mixed.speed).toBeNull();
    expect(mixed.invalid).toHaveLength(3);
    for (const key of mixed.invalid) expect(key).toMatch(/^[\w?-]{1,12}$/);
    expect(parseHash(`#t=1&x=${"a".repeat(MAX_HASH)}`, clock)).toMatchObject({ logT: null, invalid: ["(too long)"] });
    expect(Object.prototype.polluted).toBeUndefined();
  });

  test("the hash is written without defaults and reads back", () => {
    expect(formatHash({ logT: -44, speed: 1 }, clock)).toBe("");
    expect(formatHash({ logT: -11, speed: 1 }, clock)).toBe("#t=-11");
    expect(formatHash({ logT: 13.0789, speed: 0.25 }, clock)).toBe("#t=13.08&v=0.25");
    expect(formatHash({ logT: clock.max, speed: 8 }, clock)).toBe("#t=17.64&v=8");
    expect(formatHash({ logT: NaN, speed: 3 }, clock)).toBe("");
    expect(formatHash({ logT: 99, speed: "8" }, clock)).toBe("#t=17.64");
    for (const logT of [-43.99, -20, 0, 2.26, 17.6, clock.max]) {
      for (const speed of SPEEDS) {
        const back = parseHash(formatHash({ logT, speed }, clock), clock);
        expect(Math.abs(back.logT - logT)).toBeLessThanOrEqual(0.005 + 1e-9);
        expect(back.speed ?? 1).toBe(speed);
        expect(back.invalid).toEqual([]);
      }
    }
  });
});

test.describe("stored settings", () => {
  test("keys are namespaced", () => {
    expect(NS).toBe("sites.big-bang-sim");
    for (const key of Object.values(KEYS)) expect(key.startsWith("sites.big-bang-sim.")).toBe(true);
  });

  test("flags and speed are validated; anything else falls back", () => {
    expect(parseFlag("1", false)).toBe(true);
    expect(parseFlag("0", true)).toBe(false);
    for (const bad of ["true", "yes", "", " 1", "01", null, undefined, 1, {}, "<b>"]) {
      expect(parseFlag(bad, true)).toBe(true);
      expect(parseFlag(bad, false)).toBe(false);
    }
    expect(formatFlag(true)).toBe("1");
    expect(formatFlag(false)).toBe("0");
    expect(parseStoredSpeed("0.25")).toBe(0.25);
    for (const bad of ["fast", "3", "", null, undefined, 1, "1.0", '{"speed":1}']) expect(parseStoredSpeed(bad)).toBeNull();
  });
});

test.describe("language", () => {
  const shape = (value) => {
    if (typeof value === "function") return `function/${value.length}`;
    if (Array.isArray(value)) return value.map(shape);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]));
    return typeof value;
  };

  test("both languages have the same keys with the same types", () => {
    expect(shape(UI.sv)).toEqual(shape(UI.en));
  });

  test("every epoch, kind and status has words, and no text is empty except the optional badge", () => {
    for (const lang of UI_LANGS) {
      const t = UI[lang];
      expect(Object.keys(t.epochs)).toEqual(EPOCH_IDS);
      expect(Object.keys(t.kinds)).toEqual([...KINDS]);
      expect(Object.keys(t.status)).toEqual([...EPOCH_STATUSES]);
      for (const [id, words] of Object.entries(t.epochs)) {
        for (const [key, text] of Object.entries(words)) if (key !== "badge") expect(text.trim(), `${id}.${key}`).not.toBe("");
        // What is not established says so on the picture itself.
        expect(words.badge !== "", id).toBe(getEpoch(id).status === "open");
        const sentences = words.what.split(/(?<=[.!?])\s+/).length;
        expect(sentences, `${id}: sentences`).toBeGreaterThanOrEqual(2);
        expect(sentences, `${id}: sentences`).toBeLessThanOrEqual(4);
      }
      expect(t.shortcuts).toHaveLength(9);
    }
  });

  test("Swedish numbers in the text use a decimal comma and a space in thousands", () => {
    const text = JSON.stringify(UI.sv, (key, value) => (typeof value === "function" ? value(["x"], "y", "z") : value));
    expect(text.match(/.{0,20}\d\.\d.{0,10}/g) ?? []).toEqual([]);
    expect(text.match(/.{0,20}\d{2,3},\d{3}\b.{0,10}/g) ?? []).toEqual([]);
  });

  test("the language is picked from a valid stored choice, then the browser, then English", () => {
    expect(pickUiLang("sv", ["en-US"])).toBe("sv");
    expect(pickUiLang(null, ["sv-SE", "en"])).toBe("sv");
    expect(pickUiLang("xx", ["de-DE", "en-GB"])).toBe("en");
    expect(pickUiLang("<script>", [])).toBe("en");
    expect(pickUiLang(undefined, null)).toBe("en");
    expect(pickUiLang({}, [null, 5, "SV"])).toBe("sv");
  });
});

test.describe("the scene", () => {
  test("is deterministic: the same seed gives the same picture", () => {
    // Compared as booleans: a failed comparison of two long texts would print a diff of both.
    const text = (options) => JSON.stringify(makeScene(options));
    expect(text({ groups: 3, specks: 200 }) === text({ groups: 3, specks: 200 })).toBe(true);
    expect(text({ seed: 1 }) === text({ seed: 2 })).toBe(false);
    const a = mulberry32(7);
    const b = mulberry32(7);
    for (let i = 0; i < 50; i += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    for (const name of ["scene.js", "render.js", "app.js"]) expect(read(name).includes("Math.random"), name).toBe(false);
  });

  test("the amounts are roughly right: neutrons turn into protons, and a quarter of the mass ends as helium", () => {
    for (const groups of [1, 3, 5, 6]) {
      const scene = makeScene({ groups });
      const early = census(scene, -4);
      expect(early.neutrons).toBe(early.protons); // as many of each while it is hot
      const frozen = census(scene, 0.35); // about one second: one neutron for about six protons
      expect(frozen.protons / frozen.neutrons).toBeGreaterThan(4);
      expect(frozen.protons / frozen.neutrons).toBeLessThan(8);
      const after = census(scene, 2.3);
      expect(after.protons / after.neutrons).toBe(7);
      expect(after.heliumNuclei).toBe(groups);
      expect(after.heliumMassShare).toBe(0.25);
      // Each helium-4 nucleus is two protons and two neutrons, and no neutron is left over.
      expect(after.heliumNucleons).toBe(groups * 4);
      expect(after.heliumNeutrons).toBe(groups * 2);
      expect(after.neutrons).toBe(groups * 2);
      expect(census(scene, 0.9).heliumNuclei).toBe(0);
      // One electron for every proton; all bound after recombination, none before.
      expect(scene.electrons).toHaveLength(after.protons);
      expect(census(scene, 12.8).boundElectrons).toBe(0);
      expect(census(scene, 13.4).boundElectrons).toBe(scene.electrons.length);
      expect(census(scene, 15.4).stars).toBe(0);
      expect(census(scene, 15.81).stars).toBeGreaterThan(3);
      expect(census(scene, 16.1).galaxies).toBe(0);
      expect(census(scene, 17).galaxies).toBe(scene.galaxies.length);
    }
  });

  test("sizes are limited whatever is asked for", () => {
    expect(makeScene({ groups: 1e9, specks: 1e9 }).nucleons).toHaveLength(96);
    expect(makeScene({ groups: 1e9, specks: 1e9 }).matter).toHaveLength(900);
    expect(makeScene({ groups: NaN, specks: "x" }).nucleons).toHaveLength(16);
    expect(makeScene({ groups: -3, specks: -3 }).matter).toHaveLength(50);
  });

  test("every position is inside the picture, and layers and colours are valid at every time", () => {
    const scene = makeScene();
    const outside = [];
    for (const list of [scene.nucleons, scene.electrons, scene.photons, scene.soup, scene.gluons, scene.matter, scene.galaxies, scene.nodes]) {
      for (const item of list) if (!(item.x >= 0 && item.x <= 1 && item.y >= 0 && item.y <= 1)) outside.push(item);
    }
    expect(outside).toEqual([]);
    // Collected and compared once: an expect for every value at every time would take minutes.
    const wrong = [];
    for (let x = -46; x <= 19; x += 0.05) {
      for (const [name, value] of Object.entries(layers(x))) if (!(Number.isFinite(value) && value >= 0 && value <= 1)) wrong.push(`${name} at ${x}: ${value}`);
      for (const channel of backgroundColor(x)) if (!(Number.isInteger(channel) && channel >= 0 && channel <= 255)) wrong.push(`colour at ${x}: ${channel}`);
      for (const n of scene.nucleons.slice(0, 16)) {
        const share = neutronShare(n, x);
        if (!(share >= 0 && share <= 1)) wrong.push(`neutron share at ${x}: ${share}`);
      }
    }
    expect(wrong).toEqual([]);
    for (const bad of [NaN, undefined, "x", null]) {
      expect(backgroundColor(bad)).toEqual(BACKGROUND_STOPS[0].slice(1));
      expect(Object.values(layers(bad)).every(Number.isFinite)).toBe(true);
      expect(smooth(0, 1, bad)).toBe(0);
    }
  });

  test("nothing but a question mark before inflation, and no particles before 10⁻³² s", () => {
    for (const x of [-44, -42, -38]) {
      const L = layers(x);
      expect(L.unknown).toBe(1);
      for (const name of ["grid", "soup", "quarks", "gluons", "nucleons", "electrons", "photons", "glow", "matter"]) expect(L[name], name).toBe(0);
    }
    const inflation = layers(-34);
    expect(inflation.grid).toBe(1);
    expect(inflation.unknown).toBe(0);
    for (const name of ["soup", "quarks", "nucleons", "electrons", "photons", "matter"]) expect(inflation[name], name).toBe(0);
    // The haze of the opaque plasma is gone after recombination, and the late universe is dark.
    expect(layers(10).glow).toBe(1);
    expect(layers(13.4).glow).toBe(0);
    expect(backgroundColor(16).every((c) => c < 30)).toBe(true);
    // The background is brightest and bluest when it is hottest.
    expect(backgroundColor(0)[2]).toBeGreaterThan(backgroundColor(13.08)[2]);
  });
});

test.describe("sources", () => {
  test("every readout and every epoch points to sources that exist, and every source is used", () => {
    const used = new Set();
    for (const key of READOUT_KEYS) {
      expect(READOUT_SOURCES[key].length).toBeGreaterThan(0);
      for (const id of READOUT_SOURCES[key]) used.add(id);
    }
    for (const epoch of EPOCHS) {
      expect(epoch.sources.length).toBeGreaterThan(0);
      for (const id of epoch.sources) used.add(id);
    }
    for (const id of used) expect(getSource(id), id).not.toBeNull();
    // davis2004 backs the "no centre, no edge" text.
    expect([...used, "davis2004"].sort()).toEqual([...SOURCE_IDS].sort());
    expect(new Set(SOURCE_IDS).size).toBe(SOURCE_IDS.length);
  });

  test("links are https without credentials", () => {
    for (const source of SOURCES) expect(isSafeUrl(source.url), source.id).toBe(true);
    for (const bad of ["http://example.org", "javascript:alert(1)", "https://user:pw@example.org", "//example.org", "", null]) expect(isSafeUrl(bad)).toBe(false);
  });

  test("the entries are the same as on the sister page", async () => {
    const sister = new URL("../big-bang/sources.js", SITE);
    test.skip(!existsSync(sister), "sites/big-bang is not here");
    const theirs = await import(sister.href);
    for (const source of SOURCES) expect(source).toEqual(theirs.getSource(source.id));
  });

  test("the maths modules are the sister page's, unchanged", () => {
    const strip = (text) => text.replace(/\?v=[0-9a-f]+/g, "");
    for (const name of ["constants.js", "cosmology.js", "thermal.js", "format.js"]) {
      const sister = new URL(`../big-bang/${name}`, SITE);
      test.skip(!existsSync(sister), "sites/big-bang is not here");
      expect(strip(read(name)), name).toBe(strip(readFileSync(sister, "utf8")));
    }
  });
});

test.describe("version tokens", () => {
  test("every own script and style URL carries the current token", () => {
    const token = computeToken();
    const all = references();
    expect(all.length).toBeGreaterThan(20);
    const stale = all.filter((ref) => ref.token !== token).map((ref) => `${ref.file} → ${ref.target} (${ref.token})`);
    expect(stale, "stale tokens: run node sites/big-bang-sim/tests/version.mjs --write").toEqual([]);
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
    expect(html).toContain('href="../big-bang/"');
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
    expect(meta.title).toBe("Big Bang Simulator");
    expect(meta.status).toBe("done");
    expect(meta.tags).toEqual(["cosmology", "space", "physics", "simulation", "interactive", "bilingual"]);
  });
});
