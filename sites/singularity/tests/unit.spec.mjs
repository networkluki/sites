import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import * as F from "../format.js";
import * as P from "../physics.js";
import collapse from "../exp-collapse.js";
import fall, { autopilot, AWAY, START } from "../exp-fall.js";
import light from "../exp-light.js";
import spin from "../exp-spin.js";
import zoom, { nearest, place, SIZES } from "../exp-zoom.js";
import { SOURCES } from "../sources.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { computeToken, references } from "./version.mjs";

const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const close = (a, b, share = 1e-6) => expect(Math.abs(a / b - 1), `${a} should be close to ${b}`).toBeLessThan(share);
/** Falls until the end. thrust: (ship) → engine. Returns { tau, crossed, r }. */
function trip(thrust, ship = { r: START, z: 0, tau: 0 }, dt = 0.01) {
  let crossed = ship.r <= 2 ? 0 : null;
  for (let i = 0; i < 20000 && ship.r > P.END && ship.r < AWAY; i += 1) {
    ship = P.fallStep(ship, thrust(ship), dt);
    if (crossed === null && ship.r <= 2) crossed = ship.tau;
  }
  return { ...ship, crossed, inside: ship.tau - crossed };
}

test.describe("collapse", () => {
  test("follows the exact solution of Oppenheimer and Snyder", () => {
    for (const R0 of [3, 8, 16]) {
      const s = P.collapse(R0);
      close(s.total, Math.PI * Math.sqrt(R0 ** 3 / 8));
      expect(s.radius(0)).toBe(R0);
      expect(s.radius(Math.PI)).toBeCloseTo(0, 12);
      // The surface obeys the free-fall law (dR/dtau)² = 2/R − 2/R0.
      const e = 1.1;
      const v = (s.radius(e + 1e-5) - s.radius(e - 1e-5)) / (s.time(e + 1e-5) - s.time(e - 1e-5));
      close(v * v, 2 / s.radius(e) - 2 / R0, 1e-6);
      expect(s.eta(s.time(2))).toBeCloseTo(2, 9);
    }
  });
  test("the horizon starts in the centre before the surface has passed it, and then stays", () => {
    const s = P.collapse(8);
    expect(s.birth).toBeLessThan(s.crossing);
    expect(s.horizon(s.birth)).toBe(0);
    expect(s.radius(s.crossing)).toBeCloseTo(2, 12);
    expect(s.horizon(s.crossing - 1e-9)).toBeCloseTo(2, 6);
    expect(s.horizon(Math.PI)).toBe(2);
    let last = 0;
    for (let e = s.birth; e <= s.crossing; e += 0.01) {
      expect(s.horizon(e)).toBeGreaterThanOrEqual(last);
      last = s.horizon(e);
    }
  });
  test("light sent before the horizon forms gets out of the star outside it; light sent later does not", () => {
    const s = P.collapse(8);
    const exit = (sent) => (sent + s.chi0 < Math.PI ? s.radius(sent + s.chi0) : 0);
    expect(exit(s.birth - 0.1)).toBeGreaterThan(2);
    expect(exit(s.birth + 0.1)).toBeLessThan(2);
    expect(s.ray(1, 0.5)).toBeNull();
  });
  test("densities have the right size", () => {
    close(P.density(P.HOLES.star, 2), 1.84e17, 0.01);
    expect(P.density(P.HOLES.m87, 2)).toBeLessThan(1.2); // thinner than air
  });
});

test.describe("falling", () => {
  test("the horizon and the times have their known values", () => {
    close(2 * P.metres(1), 2953.25, 1e-5);
    close(P.coastTime({ r: 2, z: 0 }), 4 / 3);
    close(P.longest(2), Math.PI);
    close(Math.PI * P.seconds(P.HOLES.sgra), 66.5, 0.01);
  });
  test("a fall without an engine keeps its energy and takes the time that was promised", () => {
    for (const z of [-0.5, 0, 0.3, 1.2]) {
      const ship = { r: 4, z, tau: 0 };
      const left = P.coastTime(ship);
      let s = ship;
      for (let i = 0; i < 100; i += 1) s = P.fallStep(s, 0, 0.01);
      expect(P.energy(s)).toBeCloseTo(P.energy(ship), 7);
      if (Number.isFinite(left)) {
        close(P.coastTime(s) + 1, left, 1e-5);
        close(trip(() => 0, { ...ship }).tau, left, 0.01);
      }
    }
    expect(P.coastTime({ r: 4, z: 3 })).toBe(Infinity);
  });
  test("the time left has no step where the formula changes", () => {
    for (const r of [1, 4]) for (const E of [0.9948, 0.9952, 1.0048, 1.0052]) {
      const at = (e) => {
        let [lo, hi] = [-6, Math.atanh(Math.min(0.999999, 1 / P.flow(r)))];
        if (r > 2) hi = 0.5 * Math.log((1 + Math.min(P.flow(r), 0.999)) / (1 - Math.min(P.flow(r), 0.999)));
        for (let i = 0; i < 80; i += 1) {
          const mid = (lo + hi) / 2;
          if (P.energy({ r, z: mid }) > e) lo = mid;
          else hi = mid;
        }
        return P.coastTime({ r, z: lo });
      };
      close(at(E), at(E + 1e-5), 1e-3);
    }
  });
  test("nothing gets out from inside, and nobody lives longer than pi", () => {
    for (const thrust of [-3, 0, 0.5, 1, 3, 20]) {
      const t = trip(() => thrust, { r: 1.99, z: 0, tau: 0 });
      expect(t.r).toBe(P.END);
      expect(t.tau).toBeLessThan(Math.PI);
    }
  });
  test("a strong engine helps outside the horizon, a weak one does not", () => {
    expect(trip(() => 0.5).r).toBeGreaterThanOrEqual(AWAY);
    expect(trip(() => 0.1).r).toBe(P.END);
  });
  test("the autopilot beats every engine setting that never changes", () => {
    const best = trip(autopilot, undefined, 1 / 60 / 2.8);
    expect(best.inside / Math.PI).toBeGreaterThan(0.93);
    for (const thrust of [-1, 0, 0.1, 0.2, 0.25]) {
      const t = trip(() => thrust);
      if (t.crossed !== null) expect(t.inside).toBeLessThan(best.inside);
    }
    // Full power inside wastes time compared with a measured burn.
    const inside = (p) => trip((s) => (s.r < 2 ? p : 0)).inside;
    expect(inside(5)).toBeLessThan(inside(0));
    expect(inside(1)).toBeGreaterThan(inside(0));
  });
  test("time on the page runs the same way whatever the frame rate", () => {
    const run = (n) => {
      const s = { ...fall.make(), engine: "auto" };
      for (let i = 0; i < 4000 && !fall.done(s); i += 1) fall.step(s, 1 / n);
      return s.ship.tau;
    };
    close(run(30), run(120), 0.03);
  });
});

test.describe("light", () => {
  test("the rule for what escapes agrees with following every ray", () => {
    for (const r of [0.5, 1.9, 2.05, 2.5, 3, 5, 8]) {
      for (let i = 0; i < 40; i += 1) {
        const psi = ((i + 0.5) * Math.PI) / 40;
        let ray = P.newRay(r, psi);
        for (let n = 0; n < 400 && ray.r > 0.05 && ray.r < 30; n += 1) ray = P.rayStep(ray, 1);
        expect(ray.r >= 30, `r ${r}, angle ${psi}`).toBe(P.rayEscapes(r, psi));
      }
    }
  });
  test("light can circle the hole at one and a half times the horizon", () => {
    const ray = P.rayStep(P.newRay(3, Math.acos(P.flow(3))), 5);
    expect(ray.r).toBeCloseTo(3, 9);
  });
  test("the share that escapes grows with the distance and is zero from the horizon inwards", () => {
    expect([0.4, 1, 2].map(P.escapeShare)).toEqual([0, 0, 0]);
    const shares = [2.1, 2.5, 3, 4, 5, 10, 100].map(P.escapeShare);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(shares.at(-1)).toBeGreaterThan(0.99);
  });
  test("every flash comes to an end", () => {
    for (const lamp of [0.4, 2, 3, 5]) {
      const s = light.make({ lamp });
      for (let i = 0; i < 1200 && !light.done(s); i += 1) light.step(s, 1 / 60);
      expect(light.done(s), String(lamp)).toBe(true);
      if (lamp <= 2) expect(s.rays.every((x) => x.ray.r <= 2 && !x.free)).toBe(true);
    }
  });
});

test.describe("curvature", () => {
  test("is finite at the horizon, weaker in bigger holes, and ends at the limit", () => {
    const [small, big] = [P.metres(P.HOLES.star), P.metres(P.HOLES.m87)];
    expect(P.curvature(2 * big, big)).toBeLessThan(P.curvature(2 * small, small));
    expect(P.mapFactor(2 * small * 1.0000001, small)).toBeGreaterThan(1e6);
    for (const M of [small, big]) close(P.curvature(P.limitRadius(M), M) * P.PLANCK ** 4, 1);
  });
  test("the soft core agrees with Einstein far out and stays finite in the centre", () => {
    for (const suns of Object.values(P.HOLES)) {
      const M = P.metres(suns);
      close(P.curvatureCore(M, M), P.curvature(M, M), 1e-9);
      close(P.curvatureCore(P.limitRadius(M) / 1e4, M) * P.PLANCK ** 4, 1, 1e-6);
    }
    // The derivatives in the formula, checked against differences.
    const M = P.metres(10);
    const g = 2 * Math.sqrt(24) * P.PLANCK ** 2 * M;
    const f = (r) => (2 * M * r * r) / (r ** 3 + g);
    const r = 1.3 * Math.cbrt(g);
    const d = r * 1e-4;
    const [f1, f2] = [(f(r + d) - f(r - d)) / (2 * d), (f(r + d) - 2 * f(r) + f(r - d)) / d ** 2];
    close(P.curvatureCore(r, M), f2 ** 2 + (4 * f1 ** 2) / r ** 2 + (4 * f(r) ** 2) / r ** 4, 1e-5);
  });
  test("the trip goes from outside the horizon to beyond the limit", () => {
    for (const suns of Object.values(P.HOLES)) {
      const M = P.metres(suns);
      close(place({ way: 0 }, M), 6 * M);
      close(place({ way: 1 }, M), P.limitRadius(M) / 1000);
    }
    expect(nearest(1)[1]).toBe("human");
    expect(SIZES.map((s) => s[0])).toEqual(SIZES.map((s) => s[0]).sort((a, b) => b - a));
  });
});

test.describe("spin", () => {
  test("horizons and ring follow Kerr's solution", () => {
    expect(P.kerr(0)).toMatchObject({ outer: 2, inner: 0, ring: 0, period: null });
    expect(P.kerr(0.6)).toMatchObject({ outer: 1.8, ring: 0.6 });
    expect(P.kerr(0.6).inner).toBeCloseTo(0.2, 12);
    expect(P.kerr(1)).toMatchObject({ outer: 1, inner: 1 });
    expect(P.kerr(1.01)).toMatchObject({ outer: null, inner: null, period: null });
    // Angular speed of the horizon: a / (r² + a²).
    close(P.kerr(0.6).period, (2 * Math.PI * (1.8 ** 2 + 0.6 ** 2)) / 0.6);
    expect(P.ergo(0.8, 0)).toBeCloseTo(P.kerr(0.8).outer, 12);
    expect(P.ergo(0.8, Math.PI / 2)).toBeCloseTo(2, 12);
    expect(P.spheroid(0, 0.7, Math.PI / 2)).toEqual([0.7, expect.closeTo(0, 12)]);
  });
});

test.describe("texts and files", () => {
  test("numbers and units", () => {
    expect(F.number(1234.5, SV).replace(/\s/g, " ")).toBe("1 230");
    expect(F.number(2.34e17, SV)).toBe("2,3 · 10¹⁷");
    expect(F.number(9.96e-7, EN)).toBe("1 · 10⁻⁶");
    expect(F.number(Infinity, EN)).toBe("∞");
    expect(F.length(29532, SV)).toBe("29,5 km");
    expect(F.length(1.92e13, SV)).toBe("19,2 miljarder km");
    expect(F.length(3e-22, EN)).toBe("3 · 10⁻²² m");
    expect([0, 1.5e-4, 66.5, 100580].map((s) => F.time(s, EN))).toEqual(["0 s", "150 µs", "66.5 s", "27.9 hours"]);
  });
  test("both languages have the same keys, lists and placeholders", () => {
    const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v === "string" ? (v.match(/\{\w+\}/g) ?? []).sort().join() : v);
    expect(shape(SV)).toEqual(shape(EN));
  });
  test("every reading, event and line of text exists in both languages, at every stage", () => {
    for (const t of [SV, EN]) for (const [hole, suns] of Object.entries(P.HOLES)) for (const e of [collapse, fall, light, zoom, spin]) {
      const ctx = { t, x: t.exp[e.id], suns, M: P.metres(suns), T: P.seconds(suns) };
      const s = e.make();
      for (let i = 0; i < 700; i += 1) {
        if (e.id === "spin") s.a = i / 583;
        const event = e.done(s) ? null : e.step(s, 1 / 30, ctx);
        if (event) expect(ctx.x.events[event], `${e.id} ${event}`).toBeTruthy();
        if (i % 20) continue;
        const rows = e.hud(s, ctx);
        expect(rows.map((r) => r[0])).toEqual(Object.keys(ctx.x.hud));
        expect(`${rows.flat().join("|")}|${e.say(s, ctx)}`, `${e.id} ${hole} ${i}`).not.toMatch(/undefined|NaN|\{|null/);
      }
    }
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
    const light2 = vars(':root[data-theme="light"]');
    expect(Object.keys(light2).length).toBeGreaterThan(10);
    for (const [name, v] of [["dark", dark], ["light", { ...dark, ...light2 }]]) {
      for (const text of ["--text", "--muted", "--accent", "--good", "--bad"]) for (const bg of ["--bg", "--surface"]) expect(ratio(v[text], v[bg]), `${name} ${text} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v["--on-accent"], v["--accent"])).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v["--text"], v["--surface2"])).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v["--control"], v["--surface2"])).toBeGreaterThanOrEqual(3);
    }
    const ink = Object.fromEntries([...file("view.js").matchAll(/(\w+): "(#[0-9a-f]{6})"/g)].map((m) => [m[1], m[2]]));
    for (const c of ["text", "dim", "star", "horizon", "point", "light", "free"]) expect(ratio(ink[c], ink.bg), c).toBeGreaterThanOrEqual(4.5);
  });
});
