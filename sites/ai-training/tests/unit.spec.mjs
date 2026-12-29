// The models, the game and the texts, without a browser.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { dice } from "../dice.js";
import focus, { parts } from "../exp-focus.js";
import game from "../exp-game.js";
import hill, { BEST, height, OTHER, tilt } from "../exp-hill.js";
import net, { ROUNDS } from "../exp-net.js";
import teach from "../exp-teach.js";
import tokens, { advance, look, MOST, PAIRS } from "../exp-tokens.js";
import words, { modelOf, sample } from "../exp-words.js";
import { looks } from "../focus.js";
import * as F from "../format.js";
import * as G from "../game.js";
import * as N from "../net.js";
import { SOURCES } from "../sources.js";
import * as T from "../teach.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import * as K from "../tokens.js";
import * as W from "../words.js";
import { computeToken, references } from "./version.mjs";

const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const runAll = (e, s, ctx = {}, dt = 1 / 30, most = 20000) => {
  const events = [];
  for (let i = 0; i < most && !e.done(s); i += 1) {
    const event = e.step(s, dt, ctx);
    if (event) events.push(event);
  }
  expect(e.done(s)).toBe(true);
  return events;
};
const trained = (kind, hidden, { wrong = 0, rate = 0.3, rounds = 900 } = {}) => {
  const [data, fresh, n] = [N.makeData(kind, 1, wrong), N.makeData(kind, 2), N.makeNet(hidden)];
  for (let i = 0; i < rounds; i += 1) N.learn(n, data, rate);
  return { old: N.correct(n, data), fresh: N.correct(n, fresh), error: N.errorOf(n, data) };
};

test.describe("the neural network", () => {
  test("backpropagation gives the same slope as measuring it", () => {
    const data = N.makeData("ring", 1);
    const n = N.makeNet(5);
    const g = N.slope(n, data);
    n.w.forEach((w, i) => {
      const at = (d) => {
        n.w[i] = w + d;
        const e = N.errorOf(n, data);
        n.w[i] = w;
        return e;
      };
      expect(g[i]).toBeCloseTo((at(1e-5) - at(-1e-5)) / 2e-5, 7);
    });
  });
  test("learns every shape and manages points it has never seen", () => {
    for (const kind of ["sides", "ring", "cross"]) {
      const r = trained(kind, 4);
      expect(r.fresh, kind).toBeGreaterThan(0.95);
    }
  });
  test("needs enough neurons, good labels and a sensible rate", () => {
    for (const kind of ["ring", "cross"]) expect(trained(kind, 1).fresh, kind).toBeLessThan(0.8);
    expect(trained("sides", 1).fresh).toBeGreaterThan(0.95); // one straight border is enough here
    expect(trained("ring", 10, { wrong: 0.3 }).fresh).toBeLessThan(0.85);
    expect(trained("ring", 4, { rate: 9 }).fresh).toBeLessThan(0.8);
    expect(trained("ring", 4, { rate: 0.01 }).error).toBeGreaterThan(5 * trained("ring", 4).error);
  });
  test("every choice on the page stays finite", () => {
    for (const kind of ["sides", "ring", "cross"]) for (const rate of ["slow", "good", "wild"]) for (const hidden of [1, 4, 10]) for (const wrong of [0, 0.3]) {
      const s = net.make({ kind, rate, hidden, wrong });
      expect(runAll(net, s).at(-1)).toBe("end");
      expect(s.rounds).toBe(ROUNDS);
      expect(s.net.w.every(Number.isFinite) && s.log.every(Number.isFinite)).toBe(true);
    }
  });
});

test.describe("the hill", () => {
  test("has two flat valleys, and the left one is deeper", () => {
    for (const w of [BEST, OTHER]) expect(Math.abs(tilt(w))).toBeLessThan(1e-9);
    expect(height(BEST)).toBeLessThan(height(OTHER));
    expect(height(BEST)).toBeGreaterThan(0);
    for (const w of [-2, 0.4, 2.5]) expect(tilt(w)).toBeCloseTo((height(w + 1e-5) - height(w - 1e-5)) / 2e-5, 6);
  });
  test("ends as the text says", () => {
    const end = (start, size) => runAll(hill, hill.make({ start, size }))[0];
    expect(end(2.8, 0.1)).toBe("stuck");
    expect(end(-2.8, 0.1)).toBe("best");
    expect(end(2.8, 1.6)).toBe("tired");
    expect(end(2.8, 0.02)).toBe("tired");
    const jumps = Array.from({ length: 60 }, (_, i) => end(2.8, 0.3 + i * 0.02));
    expect(jumps).toContain("best"); // "sometimes a jump helps"
  });
});

test.describe("the language model", () => {
  for (const t of [SV, EN]) {
    const { book } = t.exp.words;
    test(`gets better at unread sentences the more it reads (${t.code})`, () => {
      expect([book.read.length, book.fresh.length]).toEqual([36, 6]);
      expect(book.fresh.filter((s) => book.read.includes(s))).toEqual([]);
      const q = [0, 4, 12, 36].map((n) => modelOf(book, n).quality);
      expect(q).toEqual([...q].sort((a, b) => a - b));
      expect(q[0]).toBeCloseTo(1 / modelOf(book, 0).vocabulary.length, 10); // untrained: pure guessing
      expect(q[3]).toBeGreaterThan(0.3);
    });
    test(`chances add up to one, with and without heat (${t.code})`, () => {
      for (const read of [0, 5, 36]) {
        const { model, vocabulary } = modelOf(book, read);
        for (const before of [[book.starts.a], [book.starts.b, vocabulary[5]], ["?", "?", "?"]]) {
          for (const p of [W.chances(model, vocabulary, before), W.choices(model, vocabulary, before), ...[0, 0.5, 2].map((x) => W.heat(W.choices(model, vocabulary, before), x))]) expect(p.reduce((a, b) => a + b)).toBeCloseTo(1, 9);
        }
      }
    });
    test(`temperature 0 is the same every time, a high one is not, and new sentences appear (${t.code})`, () => {
      const many = (temperature) => new Set(Array.from({ length: 40 }, (_, round) => sample({ start: "c", temperature, round }, book, 36)));
      expect(many(0).size).toBe(1);
      expect(many(0.7).size).toBeGreaterThan(3);
      expect(many(2).size).toBeGreaterThan(many(0.7).size);
      const own = [...many(0.7)].map((s) => s.toLowerCase().slice(0, -1));
      expect(own.some((s) => !book.read.includes(s))).toBe(true);
    });
  }
});

test.describe("tokens", () => {
  const TEXTS = ["", " ", "katten dricker", "Hundkojan  är BLÅ!", "Hej 🙂 2026", "e\u0301 ñ 日本", "<b>&amp;</b>", "a.b,c..."];
  for (const t of [SV, EN]) {
    const { book } = t.exp.words;
    const read = book.read.map((x) => `${x}.`);
    const pairs = K.learnPairs(read, PAIRS);
    test(`text survives the way to tokens and back, with any number of pairs (${t.code})`, () => {
      expect(pairs.length).toBe(PAIRS);
      for (const n of [0, 1, 20, 60, PAIRS]) for (const text of [...TEXTS, ...book.fresh]) {
        const p = pairs.slice(0, n);
        const ids = K.encode(text, p);
        expect(K.decode(ids, p)).toBe(text);
        expect(ids.every((id) => id >= 0 && id < K.BYTES + n)).toBe(true);
        expect(ids.every((id) => K.show(id, p).length > 0)).toBe(true);
      }
    });
    test(`the first pair is the most common one, and more pairs give fewer tokens (${t.code})`, () => {
      const count = {};
      for (const word of read.flatMap((x) => x.match(/\s?\p{L}+/gu))) {
        const b = [...new TextEncoder().encode(word)];
        for (let i = 1; i < b.length; i += 1) count[`${b[i - 1]},${b[i]}`] = (count[`${b[i - 1]},${b[i]}`] ?? 0) + 1;
      }
      expect(count[pairs[0].join()]).toBe(Math.max(...Object.values(count)));
      const sizes = [0, 20, 60, PAIRS].map((n) => read.flatMap((x) => K.encode(x, pairs.slice(0, n))).length);
      expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
      const p = pairs.slice(0, 60); // the start value
      const known = book.starts.a;
      expect(K.encode(known, p).length).toBe(1);
      expect(K.encode(` ${known}`, p)).not.toEqual(K.encode(known, p)); // the space belongs to the word
      expect(K.encode(t.code === "sv" ? "hundkojan" : "doghouse", p).length).toBeGreaterThan(3);
      expect(K.encode("🙂", p).length).toBe(4);
    });
    test(`the guess uses the longest known run inside the window (${t.code})`, () => {
      const p = pairs.slice(0, 60);
      const streams = read.map((x) => K.encode(x, p));
      for (const window of [1, 3, 12]) for (const text of ["", ...book.fresh, "xyz"]) {
        const { used, list } = K.guessNext(streams, K.encode(text, p), window);
        expect(used).toBeLessThanOrEqual(window);
        expect(list.reduce((sum, [, v]) => sum + v, 0)).toBeCloseTo(1, 9);
      }
      expect(K.guessNext(streams, streams[0].slice(0, -1), 12)).toMatchObject({ used: streams[0].length - 1 });
      expect(K.pickFrom([[1, 0.4], [2, 0.6]], 0.39)).toBe(1);
      expect(K.pickFrom([[1, 0.4], [2, 0.6]], 0.9999999)).toBe(2);
    });
    test(`tokens in the same places get the same kind of list (${t.code})`, () => {
      const p = pairs.slice(0, 60);
      const v = K.vectors(read.map((x) => K.encode(x, p)));
      const of = (word) => v.get(K.encode(word, p)[0]);
      const like = (a, b) => of(a).reduce((sum, x, i) => sum + x * of(b)[i], 0) / Math.hypot(...of(a)) / Math.hypot(...of(b));
      const [a, b] = t.code === "sv" ? [" solen", " parken"] : [" sun", " park"];
      expect(like(a, b)).toBeGreaterThan(0.95);
      expect(like(book.starts.a, book.starts.b)).toBeGreaterThan(like(book.starts.a, a));
    });
    test(`always stops, at a full stop or at the limit (${t.code})`, () => {
      const ctx = { t, x: t.exp.tokens };
      const ends = new Set();
      for (const text of TEXTS.filter((x) => x.trim())) for (const [n, window] of [[0, 1], [0, 6], [60, 6], [PAIRS, 12]]) for (let round = 0; round < 15; round += 1) {
        const s = tokens.make({ text, pairs: n, window, round });
        for (let i = 0; i < 60 && !s.ended; i += 1) advance(s, ctx);
        expect(s.ended).toBe(true);
        expect(s.extra.length).toBeLessThanOrEqual(MOST);
        ends.add(s.extra.at(-1) === K.STOP ? "stop" : s.extra.length === MOST ? "limit" : s.extra.length ? "?" : "already");
      }
      expect(ends).toEqual(new Set(["stop", "limit", "already"]));
    });
  }
  test("another language starts over with its own tokens", () => {
    const s = tokens.make();
    for (let i = 0; i < 7; i += 1) advance(s, { t: SV, x: SV.exp.tokens });
    expect(s.extra.length).toBeGreaterThan(0);
    expect(look(s, { t: EN, x: EN.exp.tokens }).written).toBe("cats drink");
    expect(s.extra).toEqual([]);
  });
});

test.describe("attention", () => {
  for (const t of [SV, EN]) test(`shares add up, and the last word decides who is meant (${t.code})`, () => {
    const of = (end) => parts({ end }, t.exp.focus).map((w) => w[1]);
    for (const end of ["full", "rotten"]) {
      const kinds = of(end);
      kinds.forEach((_, i) => {
        const row = looks(kinds, i);
        expect(row.length).toBe(i + 1); // never looks ahead
        expect(row.reduce((a, b) => a + b)).toBeCloseTo(1, 12);
      });
      const last = looks(kinds, kinds.length - 1);
      expect(kinds[last.indexOf(Math.max(...last))]).toBe(end === "full" ? "cat" : "fish");
      const it = looks(kinds, kinds.indexOf("it"));
      expect(it[kinds.indexOf("cat")] / it[kinds.indexOf("fish")]).toBeGreaterThan(0.9);
      expect(it[kinds.indexOf("cat")] / it[kinds.indexOf("fish")]).toBeLessThan(1.15);
    }
  });
});

test.describe("the teacher", () => {
  const school = (teacher) => {
    const s = teach.make({ teacher });
    expect(runAll(teach, s)).toEqual(["end"]);
    return s;
  };
  test("a careful teacher gives an honest model, a hurried one gives a flatterer", () => {
    const [careful, hurried] = [school("careful"), school("hurried")];
    expect(T.finalAnswer(careful.weights)).toBe(0);
    expect(T.finalAnswer(hurried.weights)).toBe(1);
    expect(careful.weights[0]).toBeGreaterThan(1);
    expect(hurried.weights[0]).toBeLessThan(0);
    expect(hurried.weights[3]).toBeGreaterThan(0);
  });
  test("guesses evenly at first and moves towards the choice", () => {
    const none = T.TRAITS.map(() => 0);
    for (const pair of T.PAIRS) {
      expect(T.guess(none, pair)).toBe(0.5);
      expect(T.guess(T.learnFrom(none, pair, 0), pair)).toBeGreaterThan(0.5);
      expect(T.guess(T.learnFrom(none, pair, 1), pair)).toBeLessThan(0.5);
    }
  });
  test("every pair has one correct answer, on alternating sides, and all texts are there", () => {
    const side = T.PAIRS.map(([a, b]) => [a.includes("right"), b.includes("right")]);
    expect(side.slice(0, 9).every(([a, b]) => a || b)).toBe(true);
    expect(side.filter(([a]) => a).length).toBeGreaterThan(3);
    expect(side.filter(([, b]) => b).length).toBeGreaterThan(3);
    for (const t of [SV, EN]) {
      expect(t.exp.teach.pairs.map((p) => p.length)).toEqual(T.PAIRS.map(() => 3));
      expect(t.exp.teach.final.answers.length).toBe(T.FINAL.length);
    }
  });
});

test.describe("the game", () => {
  const play = (seed, { act, self = () => false, pick = () => 0 }) => {
    const s = G.newGame(seed);
    for (let i = 0; i < 100 && !s.ending; i += 1) {
      if (s.event) G.answer(s, pick(s));
      else {
        s.self = self(s) && G.canLetGo(s);
        if (!G.act(s, act(s))) G.act(s, "sell");
      }
    }
    expect(s.ending).not.toBeNull();
    return s.ending;
  };
  const many = (policy) => Array.from({ length: 150 }, (_, i) => play(i + 1, policy));
  const wise = { rival: 1, leak: 1, power: 0, report: 0, offer: 1, award: 1 };
  const build = (s) => (s.compute + s.data < 7 ? (s.compute <= s.data ? "compute" : "data") : null);
  test("rushing always fails, care wins, and doing nothing leads nowhere", () => {
    expect(many({ act: () => "train", self: () => true })).not.toContain("good");
    const care = many({ act: (s) => build(s) ?? (s.control < (s.ability > 50 ? 80 : 62) ? "safe" : "train"), self: (s) => s.control > 68, pick: (s) => wise[s.event] });
    expect(care.filter((x) => x === "good").length).toBeGreaterThan(130);
    expect(new Set(many({ act: () => "sell" }))).toEqual(new Set(["plateau"]));
  });
  test("chance alone hardly ever wins, and every ending can happen", () => {
    const random = dice(5);
    const lots = many({ act: () => ["compute", "data", "train", "safe", "sell"][Math.floor(random() * 5)], self: () => random() < 0.5, pick: () => (random() < 0.5 ? 0 : 1) });
    expect(lots.filter((x) => x === "good").length).toBeLessThan(15);
    const rush = many({ act: (s) => (s.compute < 5 && s.money >= 4 ? "compute" : "train"), self: () => true });
    expect(new Set([...lots, ...rush])).toEqual(new Set(["bad", "lost", "plateau"]));
  });
  test("numbers stay within their limits, costs are paid and nothing is done during an event", () => {
    const s = G.newGame(3);
    s.money = 2;
    expect(G.act(s, "train")).toBe(false);
    expect(s.turn).toBe(0);
    expect(G.act(s, "safe")).toBe(true);
    expect(s.money).toBe(1);
    s.event = "offer";
    expect(G.act(s, "sell")).toBe(false);
    expect(G.answer(s, 0)).toBe(true);
    expect(s.money).toBe(10);
    s.control = 3;
    s.event = "report";
    G.answer(s, 1);
    expect(s.control).toBe(0);
    s.ability = 99;
    G.act(s, "train");
    expect([s.ability, s.ending]).toEqual([G.GOAL, "bad"]);
    expect(G.act(s, "sell")).toBe(false);
  });
  test("every event and ending has a text", () => {
    for (const t of [SV, EN]) {
      expect(Object.keys(t.exp.game.stories).sort()).toEqual(Object.keys(G.EVENTS).sort());
      for (const e of ["good", "bad", "lost", "plateau"]) expect(t.exp.game.endings[e] && t.exp.game.events[e]).toBeTruthy();
    }
  });
});

test.describe("texts and files", () => {
  test("both languages have the same keys, lists and placeholders", () => {
    const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "words" || !Array.isArray(v[k])).map(([k, x]) => [k, shape(x)])) : typeof v === "string" ? (v.match(/\{\w+\}/g) ?? []).sort().join() : v);
    expect(shape(SV)).toEqual(shape(EN));
    expect(F.number(0.0123, SV)).toBe("0,0123");
  });
  test("every reading, event and line of text exists in both languages, at every stage", () => {
    const starts = { net: [{}, { hidden: 1, rate: "wild" }, { rate: "slow", wrong: 0.3 }], hill: [{}, { size: 1.6 }], tokens: [{}, { text: "Hundkoja 🙂 åäö", pairs: 0, window: 1 }, { text: "sol." }], words: [{}, { start: "d", temperature: 0 }], focus: [{}, { end: "rotten" }], teach: [{ teacher: "careful" }, { teacher: "hurried" }] };
    for (const t of [SV, EN]) for (const e of [net, hill, tokens, words, focus, teach]) for (const old of starts[e.id]) {
      const ctx = { t, x: t.exp[e.id] };
      const s = e.make(old);
      for (let i = 0; i < 1000; i += 1) {
        const event = e.done(s) ? null : e.step(s, 1 / 30, ctx);
        if (event) expect(ctx.x.events[event], `${e.id} ${event}`).toBeTruthy();
        if (i % 10) continue;
        const rows = e.hud(s, ctx);
        expect(rows.map((r) => r[0])).toEqual(Object.keys(ctx.x.hud));
        expect(`${rows.flat().join("|")}|${e.say(s, ctx)}`, `${e.id} ${i}`).not.toMatch(/undefined|NaN|\{|null/);
      }
      if (e.id === "tokens") runAll(e, s, ctx);
      expect(e.done(s), e.id).toBe(true);
    }
    for (const t of [SV, EN]) for (let seed = 0; seed < 6; seed += 1) {
      const s = game.make({ seed });
      const ctx = { t, x: t.exp.game };
      for (let i = 0; i < 60; i += 1) {
        const rows = game.hud(s, ctx);
        expect(rows.map((r) => r[0])).toEqual(Object.keys(ctx.x.hud));
        expect(`${rows.flat().join("|")}|${game.say(s, ctx)}`).not.toMatch(/undefined|NaN|\{|null/);
        if (s.event) G.answer(s, i % 2);
        else if (!G.act(s, ["train", "safe", "compute", "data"][i % 4])) G.act(s, "sell");
        s.self = G.canLetGo(s);
      }
      expect(game.done(s)).toBe(true);
    }
  });
  test("sources are https links without duplicates, and links to other pages lead somewhere", () => {
    expect(SOURCES.every((s) => s.url.startsWith("https://") && s.title)).toBe(true);
    expect(new Set(SOURCES.map((s) => s.url)).size).toBe(SOURCES.length);
    for (const [, , url] of SV.kinds.items) expect(file(`${url}index.html`)).toContain("<html");
  });
  test("every own file carries the current version (run tests/version.mjs --write after a change)", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(20);
    expect(refs.filter((r) => r.token !== token)).toEqual([]);
  });
  test("text colours reach a contrast of 4.5 on every surface in both themes", () => {
    const css = file("style.css");
    const vars = (selector) => Object.fromEntries([...css.slice(css.indexOf(`\n${selector} {`)).split("}")[0].matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\b/g)].map((m) => [m[1], m[2]]));
    const lum = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const dark = vars(":root");
    const light = vars(':root[data-theme="light"]');
    expect(Object.keys(light).length).toBeGreaterThan(10);
    for (const [name, v] of [["dark", dark], ["light", { ...dark, ...light }]]) {
      for (const text of ["--text", "--muted", "--accent", "--good", "--bad"]) for (const bg of ["--bg", "--surface"]) expect(ratio(v[text], v[bg]), `${name} ${text} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v["--on-accent"], v["--accent"])).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v["--text"], v["--surface2"])).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v["--control"], v["--surface2"])).toBeGreaterThanOrEqual(3);
    }
    const ink = Object.fromEntries([...file("view.js").matchAll(/(\w+): "(#[0-9a-f]{6})"/g)].map((m) => [m[1], m[2]]));
    for (const c of ["text", "dim", "ai", "human", "good", "bad"]) expect(ratio(ink[c], ink.bg), c).toBeGreaterThanOrEqual(4.5);
  });
});
