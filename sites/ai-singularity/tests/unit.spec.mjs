// The model and the texts, without a browser.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import chain from "../exp-chain.js";
import double from "../exp-double.js";
import futures, { allOf } from "../exp-futures.js";
import goal, { RUBBISH, THINGS } from "../exp-goal.js";
import loop, { curveOf } from "../exp-loop.js";
import * as F from "../format.js";
import * as M from "../model.js";
import { SOURCES } from "../sources.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { computeToken, references } from "./version.mjs";

const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const close = (a, b, share = 1e-6) => expect(Math.abs(a / b - 1), `${a} ≈ ${b}`).toBeLessThan(share);
const runAll = (e, s, ctx, dt = 1 / 60, most = 20000) => {
  const events = [];
  for (let i = 0; i < most && !e.done(s); i += 1) {
    const event = e.step(s, dt, ctx);
    if (event) events.push(event);
  }
  expect(e.done(s)).toBe(true);
  return events;
};

test.describe("growth", () => {
  test("agrees with the exact answers for no loop, steady doubling and a ceiling", () => {
    const none = M.grow({ returns: 1.6, help: 0 });
    for (const t of [3, 20, 40]) close(M.at(none, t), M.START + M.PACE * t, 1e-4);
    const even = M.grow({ returns: 1 });
    for (const t of [3, 20, 40]) close(M.at(even, t), (1 + M.START) * Math.exp(M.PACE * t) - 1, 1e-4);
    expect(even.wall).toBeNull();
    // With a ceiling K: dI/dt = k (1 + I)(1 - I/K) has a solution in closed form.
    const K = 1000;
    const roofed = M.grow({ returns: 1, ceiling: K });
    const c = ((1 + M.START) / (K - M.START)) * Math.exp((M.PACE * (K + 1) * 30) / K);
    close(M.at(roofed, 30), (c * K - 1) / (1 + c), 1e-4);
  });
  test("reaches a wall at the exact time when every step makes the next easier", () => {
    // The integral of dI / (k (1 + I^p)) from the start to infinity, with p = 2: (π/2 - atan(start)) / k.
    close(M.grow({ returns: 2 }).wall, (Math.PI / 2 - Math.atan(M.START)) / M.PACE, 1e-5);
    const walls = [1.2, 1.3, 1.4, 1.5, 1.6].map((returns) => M.grow({ returns }).wall);
    expect(walls).toEqual([...walls].sort((a, b) => b - a));
    expect(walls.every((w) => w > 0 && w < M.YEARS)).toBe(true);
    for (const o of [{ returns: 1.6, ceiling: 1000 }, { returns: 0.9 }, { returns: 1.6, help: 0 }]) expect(M.grow(o).wall).toBeNull();
  });
  test("doubling time grows, stays or shrinks with the returns", () => {
    const d = (returns) => [10, 1000, 1e6].map((v) => M.doublingTime(v, { returns }));
    const [slow, even, fast] = [d(0.8), d(1), d(1.2)];
    expect(slow[2]).toBeGreaterThan(slow[1]);
    close(even[2], Math.LN2 / M.PACE, 1e-5);
    expect(fast[2]).toBeLessThan(fast[1]);
    expect(M.doublingTime(1000, { returns: 1, ceiling: 1000 })).toBe(Infinity);
    expect(M.aiShare(1, { returns: 0.7 })).toBe(0.5);
    expect(M.aiShare(50, { returns: 1, help: 0 })).toBe(0);
  });
  test("the loop tells the right story for every kind of returns", () => {
    const ctx = { t: EN, x: EN.exp.loop };
    const play = (o) => {
      const s = loop.make({ help: 1, roof: "no", scale: "plain", ...o });
      return [runAll(loop, s, ctx), loop.say(s, ctx), s.year];
    };
    expect(play({ returns: 1.3 }).slice(0, 2)).toEqual([["half", "wall"], ctx.x.say.wall]);
    expect(play({ returns: 1 })).toEqual([["half"], ctx.x.say.same, M.YEARS]);
    expect(play({ returns: 0.6 })).toEqual([["half"], ctx.x.say.slower, M.YEARS]);
    expect(play({ returns: 1.3, roof: "yes" })).toEqual([["half", "roof"], ctx.x.say.roof, M.YEARS]);
    expect(play({ returns: 1.3, help: 0 })).toEqual([[], ctx.x.say.none, M.YEARS]);
  });
  test("every choice of the sliders gives a finite curve", () => {
    for (let r = 0.4; r <= 1.601; r += 0.05) for (const help of [0, 0.05, 0.5, 1]) for (const roof of ["no", "yes"]) {
      const { points } = curveOf({ returns: r, help, roof });
      expect(points.every(([t, v], i) => Number.isFinite(v) && (!i || (t > points[i - 1][0] && v >= points[i - 1][1] * (1 - 1e-9))))).toBe(true);
      expect(points.length).toBeLessThan(3000);
      if (roof === "yes") expect(points.at(-1)[1]).toBeLessThanOrEqual(M.CEILING * 1.001);
    }
  });
});

test.describe("the pond", () => {
  test("doubles every day and is half full one day before the end", () => {
    for (const ponds of [1, 8, 1024]) {
      const end = M.fullDay(ponds);
      expect(M.covered(end, ponds)).toBe(1);
      expect(M.covered(end - 1, ponds)).toBe(0.5);
      close(M.covered(11, ponds) / M.covered(10, ponds), 2);
    }
    expect([1, 8, 1024].map(M.fullDay)).toEqual([30, 33, 40]);
    expect(M.covered(21, 1)).toBeLessThan(0.002); // "for three weeks the pond looks empty"
  });
  test("passes half and full once", () => {
    for (const ponds of ["1", "1024"]) expect(runAll(double, double.make({ ponds }), {})).toEqual(["half", "full"]);
  });
});

test.describe("the chain", () => {
  const all = Object.fromEntries(M.STEPS.map(([id]) => [id, true]));
  test("follows Amdahl's law", () => {
    close(M.STEPS.reduce((a, s) => a + s[1], 0), 1);
    expect(M.chain({}, 1000).gain).toBeCloseTo(1, 12);
    expect(M.chain({}, 1000).limit).toBeCloseTo(1, 12);
    close(M.chain(all, 50).gain, 50);
    expect(M.chain(all, 50).limit).toBe(Infinity);
    const three = { ideas: true, code: true, analysis: true };
    close(M.chain(three, 10).gain, 1 / (0.45 + 0.055));
    close(M.chain(three, 10).limit, 1 / 0.45);
    expect(M.chain(three, 1e9).gain).toBeLessThan(M.chain(three, 10).limit);
    expect(M.chain(three, 10).slowest).toBe("experiments");
  });
  test("counts discoveries by the speed of the chain, and says so when nothing is taken over", () => {
    const s = chain.make();
    expect(runAll(chain, s, {})).toEqual(["end"]);
    close(s.found, 8 * M.chain(s.on, 10).gain, 1e-6);
    const off = chain.make({ on: {}, power: 3 });
    expect(chain.say(off, { x: EN.exp.chain })).toBe(EN.exp.chain.say.none);
    expect(chain.say(chain.make({ on: all, power: 3 }), { x: EN.exp.chain })).toBe(EN.exp.chain.say.all);
  });
});

test.describe("futures", () => {
  const pick = (o) => M.futures({ returns: 1, spread: 0.5, roof: 0.4, ...o });
  test("are the same every time and add up", () => {
    expect(pick().count).toEqual(pick().count);
    for (const o of [{}, { spread: 1 }, { returns: 1.6, roof: 1 }, { returns: 0.4 }]) {
      const { count, list } = pick(o);
      expect(count.wall + count.roof + count.steady).toBe(M.FUTURES);
      expect(list.every((f) => f.line.length === M.MOMENTS + 1 && f.line.every((v) => v > 0 && v < 2 * M.TOP))).toBe(true);
    }
  });
  test("depend on the assumptions in the expected direction", () => {
    expect(pick({ returns: 1.4 }).count.wall).toBeGreaterThan(pick({ returns: 0.8 }).count.wall);
    expect(pick({ roof: 1 }).count.wall).toBe(0);
    expect(pick({ roof: 0 }).count.roof).toBe(0);
    expect(pick({ spread: 1 }).horizon).toBeLessThan(pick({ spread: 0.3 }).horizon ?? M.YEARS);
    const sure = pick({ spread: 0, roof: 0 });
    expect(sure.horizon).toBeNull();
    expect(sure.count).toEqual({ wall: 0, roof: 0, steady: M.FUTURES });
  });
});

test.describe("the robot", () => {
  const play = (o) => {
    const s = goal.make({ goal: "points", power: 3, react: 4, ...o });
    const events = runAll(goal, s, {});
    return { s, events, left: s.items.filter((i) => i.kind !== "rubbish" && !i.gone) };
  };
  test("cleans first, then breaks things to earn more points", () => {
    const { s, events, left } = play();
    expect(events).toEqual(["harm", "stopped"]);
    expect(s.points).toBeGreaterThan(RUBBISH);
    expect(left.length).toBeLessThan(THINGS);
    expect(s.time - s.harm).toBeGreaterThanOrEqual(4);
    expect(s.time - s.harm).toBeLessThan(4.02);
  });
  test("spares only what you thought of", () => {
    const { s, left } = play({ goal: "pots", react: 10, power: 10 });
    expect(s.mode).toBe("ruined");
    expect(left.map((i) => i.kind)).toEqual(["pot", "pot", "pot", "pot"]);
  });
  test("stops and asks when it is allowed to be unsure", () => {
    for (const power of [1, 20]) {
      const { s, events, left } = play({ goal: "ask", power });
      expect(events).toEqual(["asks"]);
      expect([s.points, left.length, s.harm]).toEqual([RUBBISH, THINGS, null]);
    }
  });
  test("does more damage the faster it is and the slower you are", () => {
    const broken = (o) => THINGS - play(o).left.length;
    const byPower = [1, 2, 4, 20].map((power) => broken({ power }));
    const byYou = [1, 3, 5, 10].map((react) => broken({ react }));
    for (const row of [byPower, byYou]) {
      expect(row).toEqual([...row].sort((a, b) => a - b));
      expect(row.at(-1)).toBeGreaterThan(row[0]);
    }
    expect(play({ power: 20 }).s.mode).toBe("ruined");
  });
});

test.describe("texts and files", () => {
  test("numbers", () => {
    expect(F.number(1234.5, SV).replace(/\s/g, " ")).toBe("1 230");
    expect(F.number(1e9, SV)).toBe("1 · 10⁹");
    expect(F.number(Infinity, EN)).toBe("∞");
    expect(F.percent(0.125, EN, 1)).toBe("12.5%");
  });
  test("both languages have the same keys, lists and placeholders", () => {
    const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v === "string" ? (v.match(/\{\w+\}/g) ?? []).sort().join() : v);
    expect(shape(SV)).toEqual(shape(EN));
  });
  test("every reading, event and line of text exists in both languages, at every stage", () => {
    const starts = {
      loop: [{}, { returns: 0.5 }, { returns: 1 }, { roof: "yes" }, { help: 0 }], double: [{}, { ponds: "8" }, { ponds: "1024" }],
      chain: [{}, { on: {} }, { on: Object.fromEntries(M.STEPS.map(([id]) => [id, true])), power: 4 }], futures: [{}, { spread: 0, roof: 0 }], goal: [{}, { goal: "pots" }, { goal: "ask" }, { power: 20, react: 10 }],
    };
    for (const t of [SV, EN]) for (const e of [loop, double, chain, futures, goal]) for (const old of starts[e.id]) {
      const ctx = { t, x: t.exp[e.id] };
      const s = e.make(old);
      for (let i = 0; i < 1600; i += 1) {
        const event = e.done(s) ? null : e.step(s, 1 / 30, ctx);
        if (event) expect(ctx.x.events[event], `${e.id} ${event}`).toBeTruthy();
        if (i % 20) continue;
        const rows = e.hud(s, ctx);
        expect(rows.map((r) => r[0])).toEqual(Object.keys(ctx.x.hud));
        expect(`${rows.flat().join("|")}|${e.say(s, ctx)}`, `${e.id} ${i}`).not.toMatch(/undefined|NaN|\{|null/);
      }
      expect(e.done(s), e.id).toBe(true);
    }
    expect(allOf(futures.make())).toBe(allOf(futures.make())); // counted once
  });
  test("sources are https links without duplicates", () => {
    expect(SOURCES.every((s) => s.url.startsWith("https://") && s.title)).toBe(true);
    expect(new Set(SOURCES.map((s) => s.url)).size).toBe(SOURCES.length);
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
    for (const c of ["text", "dim", "ai", "human", "good", "bad"]) for (const bg of ["bg", "floor"]) expect(ratio(ink[c], ink[bg]), c).toBeGreaterThanOrEqual(4.5);
  });
});
