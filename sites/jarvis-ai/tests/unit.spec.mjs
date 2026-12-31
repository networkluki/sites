// Understanding, sums, skills, permissions and texts, without a browser.
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { EVENTS } from "../agent.js";
import { closest, handle, notice, runJob } from "../brain.js";
import { plan } from "../builder.js";
import { HEAT, MOST_PAST, newWorld, watts } from "../house.js";
import { MOST_FACTS, MOST_JOBS, MOST_NOTES, MOST_ROUTINES, MOST_TIMERS, recognise, SKILLS } from "../skills.js";
import { SOURCES } from "../sources.js";
import { convert, sum } from "../sums.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { HTTP, network, password, rights, roman } from "../tools.js";
import { afterName, atClock, daysUntil, distance, duration, exactDuration, respell, tidy, week } from "../words.js";
import { pack, unpack } from "../world.js";
import { computeToken, references } from "./version.mjs";

const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const NOW = new Date(2026, 11, 31, 12, 0, 0);
const fill = (text, v = {}) => text.replace(/\{(\w+)\}/g, (_, k) => {
  if (v[k] === undefined) throw new Error(`"${text}" lacks ${k}`);
  return v[k];
});
const context = (t, random = () => 0.5, now = NOW) => ({
  t, lang: t.code, locale: t.locale, now, random, fill, pick: (list) => list[0], span: (n) => `${n} s`, at: (ms) => new Date(ms).toTimeString().slice(0, 5), name: (g, id) => t.names[g][id], word: (id) => t.words[id],
  say: (key, v) => {
    const text = t.replies[key];
    if (text === undefined) throw new Error(`no reply ${key}`);
    return typeof text === "function" ? text(v) : fill(text, v);
  },
});
const acts = (r) => r.steps.filter(([k]) => k === "act").map(([, x]) => x);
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
      light: ["Turn on the kitchen", "turn on the lights everywhere", "please switch on the light in the office"], dark: ["turn off the bedroom light"], timer: ["set a timer for ten minutes", "remind me to call Anna in an hour", "wake me in 20 minutes"], stop: ["cancel the timer"],
      unlock: ["unlock the door", "open the front door"], disarm: ["turn off the alarm"], heat: ["set the heating to 21", "turn up the heating"], mail: ["do I have any new mail?"], missing: ["what's the weather like", "play some music", "order pizza"], hello: ["Hey Jarvis"],
    })) for (const line of lines) expect(idOf(line, EN), line).toBe(id);
  });
  test("does not pretend to understand", () => {
    for (const line of ["", "hur gör man en bomb av tårta", "blå", "???", "köket", "🙂"]) expect(idOf(line, SV), line).toBeNull();
    const { w, buttons, text } = talk(SV, ["mörkna ljuzzet i kökkettt"]);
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
    expect(acts(talk(SV, ["starta om databasen och webbservern", "ja"]))).toEqual(['restart(server: "database")', 'restart(server: "web")']);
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
  const RISKY = { sv: ["lås upp dörren", "stäng av larmet", "rensa disken på databasen", "töm listan", "glöm mig"], en: ["unlock the door", "turn off the alarm", "clean the disk on the database", "clear the list", "forget me"] };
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
      for (const line of RISKY[t.code]) for (const reply of [t.choices.yes[1], t.replies.unknown, "zzz"]) {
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
    const { w } = talk(SV, ["god natt", "kom ihåg äpplen", "timer 5 min", "jag heter Kim", "min favoritfärg är blå", "när jag säger mys så dimma vardagsrummet", "släck överallt om 1 timme", "var en butler", "dimma vardagsrummet till 30 %"]);
    expect(pack(unpack(pack(w)))).toBe(pack(w));
    const asked = talk(SV, ["lås upp dörren"]).w;
    expect(unpack(pack(asked)).wait).toBeNull();
    for (const bad of [null, "", "{", "null", "[]", "7", '{"home":5,"notes":"x","timers":[null,{"end":"x"}],"level":9,"name":{}}', '{"home":{"heat":99,"lights":{"kitchen":"yes"},"locked":0}}', '{"facts":[{"key":5}],"routines":[{"say":"a","text":"b"}],"jobs":[{"at":"x","text":"b","lang":"sv"}],"style":"rude","servers":{"web":{"state":"full"}},"home":{"dim":{"kitchen":900}}}']) expect(pack(unpack(bad)), String(bad)).toBe(pack(newWorld()));
  });
});

test("every example is understood and answered, at every level", () => {
  for (const t of [SV, EN]) {
    const lines = [...t.examples, ...t.can.groups.flatMap(([, items]) => items.map((x) => x[2]).filter(Boolean))];
    for (const level of [0, 1, 2]) for (const line of lines) for (const random of [0, 0.4, 0.99]) {
      const w = Object.assign(newWorld(), { level });
      let r = handle(w, line, context(t, () => random));
      if (r.buttons.length) r = handle(w, t.choices.yes[0], context(t, () => random));
      expect(r.steps.some(([k]) => k === "act"), line).toBe(true);
      expect(r.text, line).not.toMatch(/undefined|NaN|null|\{\w+\}|\[object/);
    }
  }
});

const run = (w, t, line, now = NOW) => handle(w, line, context(t, () => 0.5, now));

test.describe("context", () => {
  test("follows on from what was said before", () => {
    const lights = (...lines) => talk(SV, lines).w.home.lights;
    expect(lights("tänd i köket", "och sovrummet också")).toMatchObject({ kitchen: true, bedroom: true });
    expect(lights("tänd på kontoret", "släck där")).toMatchObject({ office: false });
    expect(talk(SV, ["höj värmen", "lite till", "igen"]).w.home.heat).toBe(23);
    expect(talk(EN, ["dim the kitchen to 30%", "and the office too"]).w.home.dim).toMatchObject({ kitchen: 30, office: 30 });
    for (const line of ["igen", "lite till", "och sovrummet också", "släck där"]) expect(acts(talk(SV, [line])), line).toEqual([]);
  });
  test("a follow-up to something risky asks again", () => {
    const r = talk(SV, ["lås upp dörren", "ja", "lås dörren", "lås upp dörren", "ja", "igen"]);
    expect(r.buttons).toEqual(SV.choices.yes);
  });
  test("corrects small spelling mistakes and says so", () => {
    expect([distance("tädn", "tänd"), distance("köket", "kökett"), distance("abc", ""), distance("a", "a")]).toEqual([1, 1, 3, 0]);
    const known = new Set(["köket", "tänd", "katt", "hatt"]);
    expect(respell("tädn i kökett", known).fixed).toBe("tänd i köket");
    expect(respell("ratt katt sol", known).fixes).toEqual([]); // two words are just as close
    const r = talk(SV, ["tädn i kontroet"]);
    expect(r.w.home.lights.office).toBe(true);
    expect(r.steps.find(([k]) => k === "understand")[1]).toContain("”tädn” som ”tänd”");
    expect(talk(EN, ["trun off the livng room"]).w.home.lights.living).toBe(false);
    // What is written down is never corrected.
    expect(talk(SV, ["kom ihåg att köpa tädn"]).w.notes[0].text).toBe("köpa tädn");
  });
  test("tells why, and undoes several steps", () => {
    expect(talk(SV, ["lås upp dörren", "ja", "varför?"]).text).toContain("”lås upp dörren”");
    expect(talk(SV, ["varför?"]).text).toBe(SV.replies.noWhy);
    const { w } = talk(SV, ["tänd i köket", "god natt", "höj värmen", "ångra", "ångra", "ångra"]);
    expect(w.home).toEqual(newWorld().home);
    expect(talk(SV, ["ångra"]).text).toBe(SV.replies.nothingToUndo);
    expect(talk(SV, Array.from({ length: 15 }, (_, i) => (i % 2 ? "tänd i köket" : "släck i köket"))).w.past.length).toBeLessThanOrEqual(MOST_PAST);
  });
  test("remembers what it is told, but no secrets", () => {
    expect(talk(SV, ["min favoritfärg är Blå", "vad är min favoritfärg?"]).text).toContain("Blå");
    expect(talk(SV, ["min födelsedag är 3 maj", "hur många dagar är det till min födelsedag?"]).text).toContain("123");
    expect(talk(EN, ["my cat is called Bella", "what do you know about me?"]).text).toContain("cat (Bella)");
    expect(talk(SV, ["min katt är Bella", "min katt är Findus"]).w.facts).toEqual([{ key: "katt", value: "Findus" }]);
    for (const [t, line] of [[SV, "mitt lösenord är hemligt123"], [SV, "min pinkod är hemligt123"], [SV, "min portkod är hemligt123"], [EN, "my wifi password is hemligt123"], [EN, "my door code is hemligt123"]]) {
      const r = talk(t, [line]);
      expect(r.text, line).toBe(t.replies.noSecrets);
      expect(pack(r.w) + JSON.stringify(r.w.log), line).not.toContain("hemligt123");
    }
  });
  test("keeps within the limits", () => {
    const many = (n, f) => talk(SV, Array.from({ length: n }, (_, i) => f("abcdefghijklmnopqrstuvwxyz"[i])));
    expect(many(MOST_FACTS + 2, (x) => `min sak${x} är bra`).w.facts).toHaveLength(MOST_FACTS);
    expect(many(MOST_ROUTINES + 2, (x) => `när jag säger mys${x}: släck i köket`).w.routines).toHaveLength(MOST_ROUTINES);
    expect(many(MOST_JOBS + 2, () => "släck överallt om 5 minuter").w.jobs).toHaveLength(MOST_JOBS);
  });
});

test.describe("own commands", () => {
  test("can be taught, used in any language and forgotten", () => {
    const { w } = talk(SV, ["När jag säger ”Filmdags” så dimma vardagsrummet till 20 % och släck i köket", "filmdags!"]);
    expect([w.home.dim.living, w.home.lights.kitchen, w.routines[0].say]).toEqual([20, false, "filmdags"]);
    run(w, SV, "tänd överallt");
    expect(run(w, EN, "filmdags").text).toContain("20%");
    run(w, SV, "glöm kommandot filmdags");
    expect(acts(run(w, SV, "filmdags"))).toEqual([]);
  });
  test("cannot replace what the assistant knows, or get around the check", () => {
    for (const say of ["lås upp dörren", "ja", "nej", "vad är klockan", "släck överallt om 5 minuter"]) expect(talk(SV, [`när jag säger ${say}: tänd i köket`]).w.routines, say).toEqual([]);
    for (const then of ["flyg till månen", "fixa servrarna", "när jag säger a så släck i köket", "tänd lampan"]) expect(talk(SV, [`när jag säger mys: ${then}`]).w.routines, then).toEqual([]);
    const r = talk(SV, ["när jag säger öppet hus så tänd i köket och lås upp dörren", "öppet hus"]);
    expect([r.w.home.lights.kitchen, r.w.home.locked, r.buttons]).toEqual([true, true, SV.choices.yes]);
  });
});

test.describe("later", () => {
  test("reads clock times", () => {
    const hour = (text, lang) => (atClock(text, lang, NOW) - NOW) / 36e5;
    expect([hour("släck klockan 22", "sv"), hour("släck kl 7.30", "sv"), hour("väck mig klockan 12", "sv")]).toEqual([10, 19.5, 24]);
    expect([hour("lights at 10 pm", "en"), hour("wake me at 12 am", "en"), hour("at 14:15", "en")]).toEqual([10, 12, 2.25]);
    for (const [text, lang] of [["klockan 25", "sv"], ["klockan 9:75", "sv"], ["at 14 pm", "en"], ["vad är klockan", "sv"]]) expect(atClock(text, lang, NOW), text).toBeNull();
    expect([exactDuration("5 minuter", "sv"), exactDuration("en timme och 5 minuter", "sv"), exactDuration("5 minuter tänd", "sv"), exactDuration("", "sv")]).toEqual([300, 3900, null, null]);
  });
  test("plans, runs and cancels", () => {
    for (const [t, line, ms, text] of [[SV, "släck överallt om 5 minuter", 3e5, "släck överallt"], [SV, "om 5 minuter, släck överallt", 3e5, "släck överallt"], [SV, "tänd i köket och lås dörren klockan 13", 36e5, "tänd i köket och lås dörren"], [EN, "in ten minutes turn off everything", 6e5, "turn off everything"], [EN, "turn off everything at 1 pm", 36e5, "turn off everything"]]) {
      const { w } = talk(t, [line]);
      expect(w.jobs, line).toMatchObject([{ at: NOW.getTime() + ms, text }]);
      expect(w.home, line).toEqual(newWorld().home);
      expect(acts(runJob(w, w.jobs[0], context(t))).length, line).toBeGreaterThan(0);
      expect(w.home, line).not.toEqual(newWorld().home);
    }
    expect(talk(SV, ["släck överallt om 5 minuter", "avbryt schemat"]).w.jobs).toEqual([]);
    expect(talk(SV, ["släck överallt om 30 timmar"]).w.jobs).toEqual([]);
    expect(talk(SV, ["påminn mig att ringa klockan 13"]).w.timers).toMatchObject([{ seconds: 3600, label: "ringa" }]);
  });
  test("a risky order is approved when it is planned, and only then", () => {
    const { w, buttons } = talk(SV, ["lås upp dörren om 5 minuter"]);
    expect([w.jobs, buttons]).toEqual([[], SV.choices.yes]);
    run(w, SV, "ja");
    expect([w.jobs.length, w.home.locked]).toEqual([1, true]);
    runJob(w, w.jobs[0], context(SV));
    expect(w.home.locked).toBe(false);
  });
  test("a saved order can only do what may be planned", () => {
    for (const text of ["glöm mig", "töm listan", "läs mina mejl", "zzz"]) {
      const { w } = talk(SV, ["jag heter Kim", "kom ihåg äpplen"]);
      const before = pack(w);
      expect(acts(runJob(w, { at: 0, text, lang: "sv" }, context(SV))), text).toEqual([]);
      expect(pack(w), text).toBe(before);
    }
  });
});

test.describe("missions and events", () => {
  test("finds the fault, asks once and repairs in the right order", () => {
    for (const [t, line] of [[SV, "fixa servrarna"], [EN, "fix the servers"]]) {
      const { w, steps, buttons } = talk(t, [line]);
      expect(steps.find(([k]) => k === "plan")[1].split("\n")).toHaveLength(4);
      expect(buttons).toEqual(t.choices.yes);
      expect(acts({ steps })).toEqual(['logs(server: "database")', 'logs(server: "backup")']);
      run(w, t, t.choices.yes[0]);
      expect(Object.values(w.servers).map((x) => x.state)).toEqual(["ok", "ok", "ok"]);
      expect(run(w, t, line).text).toBe(t.replies.nothingToFix);
    }
  });
  test("a restart alone does not repair a full disk", () => {
    const { w, text } = talk(SV, ["starta om databasen", "ja"]);
    expect(w.servers.database.state).toBe("full");
    expect(text).toContain("rensa disken");
    expect(talk(SV, ["starta om backupen", "ja"]).w.servers.backup.state).toBe("failed");
  });
  test("every plan is made of orders it understands", () => {
    for (const t of [SV, EN]) for (const line of t.commands[2][1].slice(0, 3)) for (const level of [0, 1, 2]) {
      const w = Object.assign(newWorld(), { level });
      w.home.alarm = true;
      const r = handle(w, line, context(t));
      const steps = r.steps.find(([k]) => k === "plan")[1].split("\n").length;
      const done = acts(r).length;
      if (r.buttons.length) expect(done + acts(run(w, t, t.choices.yes[0])).length, line).toBe(steps);
      else expect(done, line).toBe(steps);
    }
  });
  test("events are handled within the same limits", () => {
    for (const t of [SV, EN]) {
      expect(Object.keys(t.events)).toEqual(EVENTS);
      for (const level of [0, 1, 2]) for (const alarm of [true, false]) for (const locked of [true, false]) for (const id of EVENTS) {
        const w = Object.assign(newWorld(), { level });
        Object.assign(w.home, { alarm, locked });
        const r = notice(w, id, context(t));
        expect(r.text, id).toBeTruthy();
        if (locked && level < 2) expect(w.home.locked, `${id} at ${level}`).toBe(true);
        if (level === 0) expect(w.home, id).toEqual({ ...newWorld().home, alarm, locked });
      }
    }
    const w = newWorld();
    expect(notice(w, "server", context(SV)).buttons).toEqual(SV.choices.yes);
    expect(w.servers.web.state).toBe("down");
    run(w, SV, "ja");
    expect(w.servers.web.state).toBe("ok");
  });
});

test.describe("tools", () => {
  test("works out networks, rights and numbers", () => {
    expect(network("192.168.1.77/26")).toEqual({ net: "192.168.1.64/26", first: "192.168.1.65", last: "192.168.1.126", mask: "255.255.255.192", n: 62 });
    expect(network("10.0.0.0/8")).toMatchObject({ first: "10.0.0.1", last: "10.255.255.254", mask: "255.0.0.0", n: 16777214 });
    expect(network("0.0.0.0/0")).toMatchObject({ mask: "0.0.0.0", last: "255.255.255.254" });
    expect(network("10.0.0.4/31")).toMatchObject({ first: "10.0.0.4", last: "10.0.0.5", n: 2 });
    expect(network("10.0.0.4/32")).toMatchObject({ first: "10.0.0.4", last: "10.0.0.4", mask: "255.255.255.255", n: 1 });
    for (const bad of ["256.0.0.1/8", "10.0.0.0/33", "10.0.0/8", "10.0.0.0"]) expect(network(bad), bad).toBeNull();
    expect([rights("640"), rights("755"), rights("000")]).toEqual(["rw-r-----", "rwxr-xr-x", "---------"]);
    expect([roman(2026), roman(3999), roman(4)]).toEqual(["MMXXVI", "MMMCMXCIX", "IV"]);
    for (const [line, part] of [["255 i hex", "0xff"], ["0xff i decimalt", "255"], ["10 i binärt", "0b1010"], ["dela 480 på 4 med 10 % dricks", "132"], ["300 kr med 20 % rabatt", "240"], ["vilken port har postgres", "5432"], ["port 443", "HTTPS"], ["vad betyder chmod 777", SV.replies.chmodOpen], ["skriv sos i morse", "... --- ..."], ["vilket datum är det om 1 dag", "1 januari 2027"], ["vilken veckodag är 2027-06-06", "söndag"]]) expect(talk(SV, [line]).text, line).toContain(part);
    for (const code of HTTP) for (const t of [SV, EN]) expect(t.replies[`http-${code}`], String(code)).toBeTruthy();
    expect(Object.keys(SV.replies).filter((x) => x.startsWith("http-"))).toHaveLength(HTTP.length);
  });
  test("makes passwords that are not kept anywhere", () => {
    const some = Array.from({ length: 200 }, () => password(20));
    expect(new Set(some).size).toBe(200);
    for (const x of some) expect(x).toMatch(/^[A-HJ-NP-Za-km-z2-9_!%+-]{20}$/);
    const r = talk(SV, ["skapa ett lösenord med 32 tecken"]);
    const [made] = r.text.match(/\S{32}/);
    expect(r.secret).toBe(true);
    expect(pack(r.w) + JSON.stringify([r.w.log, r.w.last, r.steps])).not.toContain(made);
    expect(talk(SV, ["skapa ett lösenord med 5 tecken"]).text).toContain("12");
  });
  test("plays, takes the time and tells the power", () => {
    const { w, text } = talk(SV, ["gissa talet", "10", "90", "51"]);
    expect([w.game, text]).toEqual([null, SV.replies.guessed({ n: 51, tries: 3 })]);
    expect(idOf("50", SV)).toBeNull();
    const watch = newWorld();
    run(watch, EN, "start the stopwatch");
    expect(run(watch, EN, "stop the stopwatch", new Date(NOW.getTime() + 65000)).text).toContain("65 s");
    expect(watts(talk(SV, ["tänd överallt"]).w)).toBeGreaterThan(watts(newWorld()));
    expect(watts(talk(SV, ["dimma överallt till 10 %"]).w)).toBeLessThan(watts(talk(SV, ["tänd överallt"]).w));
  });
  test("the way of talking changes the tone, never the check", () => {
    const { w, text } = talk(SV, ["var en butler", "jag heter Kim", "tänd i köket"]);
    expect(text).toMatch(/^Naturligtvis, Kim\. /);
    expect(run(w, SV, "lås upp dörren").buttons).toEqual(SV.choices.yes);
  });
});

test("the name wakes it, and nothing else", () => {
  for (const [heard, order] of [["Jarvis, tänd i köket", "tänd i köket"], ["hej jarvis tänd i köket", "tänd i köket"], ["och då sa jag Jarvis!", ""], ["Järvis släck", "släck"], ["tänd i köket", null], ["jarvisson ringde", null]]) expect(afterName(heard), heard).toBe(order);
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
