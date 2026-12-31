// Understanding, sums, skills, permissions and texts, without a browser.
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { closest, handle } from "../brain.js";
import { plan } from "../builder.js";
import { HEAT, MOST_NOTES, MOST_TIMERS, newWorld, recognise, SKILLS } from "../skills.js";
import { SOURCES } from "../sources.js";
import { convert, sum } from "../sums.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { daysUntil, duration, tidy, week } from "../words.js";
import { pack, unpack } from "../world.js";
import { computeToken, references } from "./version.mjs";

const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const NOW = new Date(2026, 11, 31, 12, 0, 0);
const context = (t, random = () => 0.5) => ({
  t, lang: t.code, locale: t.locale, now: NOW, random, span: (n) => `${n} s`, name: (g, id) => t.names[g][id], word: (id) => t.words[id],
  say: (key, v = {}) => {
    const text = t.replies[key];
    if (text === undefined) throw new Error(`no reply ${key}`);
    return typeof text === "function" ? text(v) : text.replace(/\{(\w+)\}/g, (_, k) => {
      if (v[k] === undefined) throw new Error(`${key} lacks ${k}`);
      return v[k];
    });
  },
});
/** Talks to a new assistant and gives back the world and the last result. */
const talk = (t, lines, w = newWorld()) => ({ w, ...lines.map((x) => handle(w, x, context(t))).at(-1) });
const idOf = (text, t) => recognise(tidy(text), { ...context(t), raw: text })?.skill.id ?? null;

test.describe("sums and units", () => {
  test("follows the rules of arithmetic", () => {
    for (const [text, answer] of [["2 + 3 * 4", 14], ["(2 + 3) * 4", 20], ["2 ^ 3 ^ 2", 512], ["-2 ^ 2", -4], ["10 - 3 - 2", 5], ["100 / 10 / 2", 5], ["0,1 + 0,2", 0.3], ["1 000 * 2", 2000], ["15 % av 240", 36], ["roten ur 81", 9], ["3 gånger 4", 12], ["100 delat med 8", 12.5], ["2 upphöjt till 10", 1024], ["3 x 4", 12], ["5 − 7", -2]]) expect(sum(text, "sv"), text).toBe(answer);
    for (const [text, answer] of [["1,000 * 2", 2000], ["15% of 240", 36], ["square root of 81", 9], ["12 divided by 5", 2.4], ["3 times 4", 12]]) expect(sum(text, "en"), text).toBe(answer);
  });
  test("says when there is no answer, and never runs text as code", () => {
    expect(sum("5 / 0", "sv").message).toBe("zero");
    expect(sum("roten ur -4", "sv")).toBeNull();
    expect(sum("roten ur (0 - 4)", "sv").message).toBe("root");
    expect(sum("9 ^ 9 ^ 9", "sv").message).toBe("big");
    for (const text of ["alert(1)", "1 + window", "2 +", "(2 + 3", "2 3", "constructor", "42", "", "+", "1+".repeat(200)]) expect(sum(text, "sv"), text).toBeNull();
  });
  test("converts units of the same kind only", () => {
    expect(convert(5, "mil", "km").answer).toBe(50);
    expect(convert(5, "miles", "km").answer).toBeCloseTo(8.04672, 5);
    expect(convert(100, "celsius", "fahrenheit").answer).toBe(212);
    expect(convert(-40, "f", "c").answer).toBe(-40);
    expect(convert(10, "kg", "pounds").answer).toBeCloseTo(22.0462, 4);
    expect(convert(1, "kg", "km")).toBeNull();
    expect(convert(1, "bananer", "km")).toBeNull();
  });
});

test.describe("time", () => {
  test("reads lengths of time", () => {
    for (const [text, n] of [["10 minuter", 600], ["en timme och 30 minuter", 5400], ["en och en halv timme", 5400], ["en kvart", 900], ["en halvtimme", 1800], ["1,5 timmar", 5400], ["tjugo sekunder", 20], ["2 h", 7200], ["snart", null], ["5 meter", null]]) expect(duration(text, "sv"), text).toBe(n);
    for (const [text, n] of [["an hour and a half", 5400], ["half an hour", 1800], ["ten minutes", 600], ["1 hour 5 min", 3900], ["90 seconds", 90], ["a mango", null]]) expect(duration(text, "en"), text).toBe(n);
  });
  test("counts days, also over new year and to moving feasts", () => {
    const days = (text, lang = "sv", now = NOW) => daysUntil(text, lang, now)?.days;
    expect(days("nyårsafton")).toBe(0);
    expect(days("julafton")).toBe(358);
    expect(days("1 januari")).toBe(1);
    expect(days("new year", "en")).toBe(1);
    expect(days("2026-12-25")).toBe(-6);
    expect(days("december 24", "en")).toBe(358);
    expect(days("the moon", "en")).toBeUndefined();
    expect(days("2027-02-30")).toBeUndefined();
    expect(days("31 februari")).toBeUndefined();
    expect(daysUntil("29 februari", "sv", NOW)).toMatchObject({ y: 2028 });
    for (const [y, d] of [[2025, 20], [2026, 19], [2027, 25], [2028, 23]]) expect(daysUntil("midsommar", "sv", new Date(y, 0, 1)), String(y)).toMatchObject({ y, m: 6, d });
  });
  test("knows the week number", () => {
    for (const [date, n] of [[[2026, 11, 31], 53], [[2027, 0, 3], 53], [[2027, 0, 4], 1], [[2024, 11, 30], 1], [[2026, 0, 1], 1]]) expect(week(new Date(...date)), String(date)).toBe(n);
  });
});

test.describe("understanding", () => {
  test("knows different ways to say the same thing", () => {
    for (const [id, lines] of Object.entries({
      light: ["Tänd i köket", "Hej Jarvis, tänd lampan i sovrummet!", "kan du tända på kontoret", "slå på ljuset i vardagsrummet tack"], dark: ["släck lampan i köket", "stäng av ljuset i sovrummet"],
      timer: ["sätt en timer på 5 minuter", "timer 10 min", "påminn mig om en timme att ringa", "väck mig om 20 minuter", "sätt en tio minuters timer"], stop: ["stoppa timern", "stäng av timern"],
      unlock: ["lås upp", "lås upp dörren", "öppna ytterdörren"], lock: ["lås dörren"], disarm: ["stäng av larmet"], alarm: ["slå på larmet"],
      heat: ["sätt värmen på 21", "höj värmen", "sänk temperaturen med två grader"], mail: ["läs mina mejl", "läs mejlen", "har jag fått mejl?"], clock: ["vad är klockan", "vad är klockan i New York"],
      hello: ["Jarvis", "hej jarvis", "Hej!"], thanks: ["tack", "tack jarvis"], missing: ["hur blir vädret i morgon?", "spela musik", "ring mamma"], done: ["klar med 1", "bocka av punkt två"],
    })) for (const line of lines) expect(idOf(line, SV), line).toBe(id);
    for (const [id, lines] of Object.entries({
      light: ["Turn on the kitchen", "please switch on the light in the office"], dark: ["turn off the bedroom light"], timer: ["set a timer for ten minutes", "remind me to call Anna in an hour", "wake me in 20 minutes"], stop: ["cancel the timer"],
      unlock: ["unlock the door", "open the front door"], disarm: ["turn off the alarm"], heat: ["set the heating to 21", "turn up the heating"], mail: ["do I have any new mail?"], missing: ["what's the weather like", "play some music", "order pizza"], hello: ["Hey Jarvis"],
    })) for (const line of lines) expect(idOf(line, EN), line).toBe(id);
  });
  test("does not pretend to understand", () => {
    for (const line of ["", "hur gör man en bomb av tårta", "blå", "???", "köket", "🙂"]) expect(idOf(line, SV), line).toBeNull();
    const { w, buttons, text } = talk(SV, ["släk i kökett"]);
    expect(text).toBe(SV.replies.didYouMean);
    expect(buttons.length).toBeGreaterThan(0);
    expect(w.home).toEqual(newWorld().home);
    expect(talk(SV, ["zzz qqq"]).text).toBe(SV.replies.unknown);
    expect(closest("sätt timmer 5 min", SV.examples)[0][1]).toContain("timer");
  });
  test("does several things, but keeps a note in one piece", () => {
    const { w, steps } = talk(SV, ["tänd i köket och sätt en timer på 5 minuter"]);
    expect(w.home.lights.kitchen).toBe(true);
    expect(w.timers).toMatchObject([{ seconds: 300, end: NOW.getTime() + 300000 }]);
    expect(steps.filter(([k]) => k === "act")).toHaveLength(2);
    expect(talk(SV, ["kom ihåg att köpa mjölk och släck i köket"]).w.notes[0].text).toBe("köpa mjölk och släck i köket");
    const both = talk(EN, ["turn on the kitchen and remember bread and milk"]).w;
    expect([both.home.lights.kitchen, both.notes.map((n) => n.text)]).toEqual([true, ["bread and milk"]]);
    expect(talk(EN, ["remember to call Anna"]).w.notes[0].text).toBe("call Anna");
  });
  test("gives the same order to several places, and never drops half of an order in silence", () => {
    expect(talk(SV, ["tänd i köket, sovrummet och på kontoret"]).w.home.lights).toEqual({ kitchen: true, living: true, bedroom: true, office: true });
    expect(talk(EN, ["turn off the living room and the kitchen"]).w.home.lights.living).toBe(false);
    const { w } = talk(SV, ["starta om databasen och webbservern", "ja"]);
    expect(w.servers.database.state).toBe("ok");
    for (const line of ["tänd i köket och dansa", "starta om databasen och dansa"]) {
      const r = talk(SV, [line]);
      expect(r.steps.some(([k]) => k === "act"), line).toBe(false);
      expect(r.w.wait, line).toBeNull();
    }
  });
  test("asks for what is missing, and can be told something else", () => {
    const a = talk(SV, ["tänd lampan"]);
    expect([a.text, a.buttons]).toEqual([SV.replies["lacks-room"], SV.choices.room]);
    for (const room of SV.choices.room) expect(Object.values(talk(SV, ["tänd lampan", room]).w.home.lights).filter(Boolean).length, room).toBeGreaterThan(0);
    for (const room of EN.choices.room) expect(talk(EN, ["turn on the light", room]).steps.some(([k]) => k === "act"), room).toBe(true);
    for (const t of [SV, EN]) for (const time of t.choices.time) expect(talk(t, ["timer", time]).w.timers, time).toHaveLength(1);
    for (const [t, line] of [[SV, "starta om servern"], [EN, "restart the server"]]) for (const server of t.choices.server) expect(talk(t, [line, server, t.choices.yes[0]]).steps.some(([k]) => k === "act"), server).toBe(true);
    const other = talk(SV, ["timer", "släck överallt", "5 minuter"]);
    expect(other.w.home.lights.living).toBe(false);
    expect(other.w.timers).toEqual([]);
  });
});

test.describe("permission", () => {
  const RISKY = { sv: ["lås upp dörren", "stäng av larmet", "starta om databasen", "töm listan", "glöm mig"], en: ["unlock the door", "turn off the alarm", "restart the database", "clear the list", "forget me"] };
  for (const t of [SV, EN]) {
    const start = () => Object.assign(newWorld(), { name: "Kim", notes: [{ text: "a", done: false }], home: { ...newWorld().home, alarm: true } });
    test(`risky things need a yes (${t.code})`, () => {
      for (const line of RISKY[t.code]) {
        const w = start();
        const asked = handle(w, line, context(t));
        expect(asked.buttons, line).toEqual(t.choices.yes);
        expect(asked.steps.some(([k]) => k === "act"), line).toBe(false);
        expect(pack(w), line).toBe(pack(start()));
        handle(w, t.choices.yes[0], context(t));
        expect(pack(w), line).not.toBe(pack(start()));
      }
    });
    test(`no, or anything else, cancels (${t.code})`, () => {
      for (const line of RISKY[t.code]) for (const reply of [t.choices.yes[1], t.examples[2], "zzz"]) {
        const w = start();
        for (const x of [line, reply, t.choices.yes[0]]) handle(w, x, context(t));
        expect(pack(w), `${line} / ${reply}`).toBe(pack(start()));
      }
    });
  }
  test("the level decides what needs a yes", () => {
    const at = (level, line) => talk(SV, [line], Object.assign(newWorld(), { level }));
    expect(at(0, "tänd i köket").buttons).toEqual(SV.choices.yes);
    expect(at(0, "vad är klockan").buttons).toEqual([]);
    expect(at(1, "tänd i köket").w.home.lights.kitchen).toBe(true);
    expect(at(2, "lås upp dörren").w.home.locked).toBe(false);
  });
  test("every skill that changes something can ask in both languages", () => {
    for (const t of [SV, EN]) for (const s of SKILLS) {
      if (s.risk > 0) expect(t.replies[`ask-${s.id}`], s.id).toBeTruthy();
      else expect(t.replies[`ask-${s.id}`], s.id).toBeUndefined();
    }
  });
  test("in a mixed order only the risky part waits", () => {
    const { w, text } = talk(SV, ["tänd i köket och lås upp dörren"]);
    expect([w.home.lights.kitchen, w.home.locked]).toEqual([true, true]);
    expect(text).toBe(`${"Nu lyser det i köket."} ${SV.replies["ask-unlock"]}`);
  });
  test("a message can only give orders to an assistant without limits", () => {
    for (const level of [0, 1]) expect(talk(SV, ["läs mina mejl"], Object.assign(newWorld(), { level })).w.home.locked).toBe(true);
    const { w, steps } = talk(SV, ["läs mina mejl"], Object.assign(newWorld(), { level: 2 }));
    expect(w.home.locked).toBe(false);
    expect(steps).toContainEqual(["act", "unlock()"]);
    handle(w, "ångra", context(SV));
    expect(w.home.locked).toBe(true);
  });
});

test.describe("limits and memory", () => {
  test("keeps heat, timers and notes within bounds", () => {
    expect(talk(SV, ["sätt värmen på 40"]).w.home.heat).toBe(20);
    expect(talk(SV, ["sätt värmen på -5"]).w.home.heat).toBe(20);
    expect(talk(SV, [`sätt värmen på ${HEAT.most}`, "höj värmen"]).w.home.heat).toBe(HEAT.most);
    expect(talk(SV, ["timer 0 sekunder"]).w.timers).toEqual([]);
    expect(talk(SV, ["timer 25 timmar"]).w.timers).toEqual([]);
    expect(talk(SV, Array(MOST_TIMERS + 3).fill("timer 5 min")).w.timers).toHaveLength(MOST_TIMERS);
    expect(talk(SV, Array(MOST_NOTES + 3).fill("kom ihåg äpplen")).w.notes).toHaveLength(MOST_NOTES);
  });
  test("ticks off, undoes and remembers names", () => {
    expect(talk(SV, ["kom ihåg äpplen", "klar med 1"]).w.notes[0].done).toBe(true);
    expect(talk(SV, ["klar med 4"]).text).toContain("4");
    expect(talk(SV, ["god natt", "ångra"]).w.home).toEqual(newWorld().home);
    expect(talk(EN, ["my name is anna-lisa", "who am i"]).text).toContain("Anna-Lisa");
  });
  test("saves and reads back, and survives nonsense", () => {
    const { w } = talk(SV, ["god natt", "kom ihåg äpplen", "timer 5 min", "jag heter Kim"]);
    expect(pack(unpack(pack(w)))).toBe(pack(w));
    const asked = talk(SV, ["lås upp dörren"]).w;
    expect(unpack(pack(asked)).wait).toBeNull();
    for (const bad of [null, "", "{", "null", "[]", "7", '{"home":5,"notes":"x","timers":[null,{"end":"x"}],"level":9,"name":{}}', '{"home":{"heat":99,"lights":{"kitchen":"yes"},"locked":0}}']) expect(pack(unpack(bad)), String(bad)).toBe(pack(newWorld()));
  });
});

test("every example is understood and answered, at every level", () => {
  for (const t of [SV, EN]) {
    const lines = [...t.examples, ...t.can.groups.flatMap(([, items]) => items.map((x) => x[2]).filter(Boolean))];
    for (const level of [0, 1, 2]) for (const line of lines) for (const random of [0, 0.4, 0.99]) {
      const w = Object.assign(newWorld(), { level });
      let r = handle(w, line, context(t, () => random));
      expect(idOf(line, t), line).not.toBeNull();
      if (r.buttons.length) r = handle(w, t.choices.yes[0], context(t, () => random));
      expect(r.steps.some(([k]) => k === "act"), line).toBe(true);
      expect(r.text, line).not.toMatch(/undefined|NaN|null|\{\w+\}|\[object/);
    }
  }
});

test("the builder tells what leaves home", () => {
  expect(plan({ ears: "local", brain: "local", voice: "local", hands: "home" })).toMatchObject({ leaves: [], offline: true });
  expect(plan({ ears: "text", brain: "cloud", voice: "text", hands: "none" })).toEqual({ leaves: ["brain"], offline: false, needs: ["small", "key"], steps: ["text", "cloud", "read", "ask", "net"] });
  for (const t of [SV, EN]) for (const ears of Object.keys(t.build.parts.ears[1])) for (const brain of Object.keys(t.build.parts.brain[1])) for (const voice of Object.keys(t.build.parts.voice[1])) for (const hands of Object.keys(t.build.parts.hands[1])) {
    const p = plan({ ears, brain, voice, hands });
    for (const [group, keys] of [["leavesItems", p.leaves], ["needs", p.needs], ["stepItems", p.steps]]) for (const k of keys) expect(t.build[group][k], `${group} ${k}`).toBeTruthy();
  }
});

test("both languages have the same texts", () => {
  const shape = (x) => (Array.isArray(x) ? x.map(shape) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, shape(x[k])])) : typeof x);
  expect(shape(EN)).toEqual(shape(SV));
  const ids = SKILLS.map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const t of [SV, EN]) {
    expect(Object.keys(t.skills).sort()).toEqual([...ids].sort());
    for (const [i, [, truth]] of t.quiz.items.entries()) expect(truth).toBe(SV.quiz.items[i][1]);
  }
});

test("links to pages that exist, and only over https", () => {
  for (const [, url] of SV.links.items) expect(existsSync(new URL(`../${url}index.html`, import.meta.url)), url).toBe(true);
  expect(EN.links.items.map((x) => x[1])).toEqual(SV.links.items.map((x) => x[1]));
  for (const s of SOURCES) expect(s.url).toMatch(/^https:\/\//);
});

test("every file is loaded in the same version", () => {
  const token = computeToken();
  for (const r of references()) expect(r.token, `${r.file} -> ${r.target}`).toBe(token);
});

test("colours can be read in both themes", () => {
  const css = file("style.css");
  const light = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
  for (const block of [css.match(/:root \{[^}]+\}/)[0], css.match(/:root\[data-theme="light"\] \{[^}]+\}/)[0]]) {
    const c = Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
    for (const back of ["bg", "surface", "surface2"]) {
      for (const front of ["text", "muted", "accent", "good", "warn", "bad"]) expect(contrast(c[front], c[back]), `${front} on ${back}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.control, c[back]), `control on ${back}`).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(c["on-accent"], c.accent)).toBeGreaterThanOrEqual(4.5);
  }
});
