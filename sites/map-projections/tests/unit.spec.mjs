// The sphere, the maps and what the page says about them.
import { expect, test } from "@playwright/test";
import { between, BY, carry, centred, circle, COUNTRIES, deg, EARTH, EDGE, edge, invert, lonLat, MAPS, pieces, rad, shortest, shown, stretch, turn, vec, ways } from "../geo.js";
import { CITIES, ERRORS, GOALS, look, measure, NAMED, start, TRIES } from "../model.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const HOME = centred([0, 0]);
const km2 = (code) => BY[code].area * EARTH ** 2;
const make = (o) => ({ ...start(), ...o });
const reached = (id, o) => GOALS.find((g) => g.id === id).test(make(o), look(make(o)));

test("the areas of countries agree with known figures", () => {
  // Rounded official land and water areas in thousands of km²; the outlines are rough, so four per cent is allowed.
  for (const [code, want] of [["GL", 2166], ["SE", 450], ["CD", 2345], ["BR", 8516], ["AU", 7692], ["IN", 3287], ["US", 9500], ["RU", 17098], ["DZ", 2382]]) expect(Math.abs(km2(code) / 1000 / want - 1), code).toBeLessThan(0.045);
  const land = COUNTRIES.reduce((s, c) => s + c.area, 0) * EARTH ** 2;
  expect(land / 1e6).toBeGreaterThan(143);
  expect(land / 1e6).toBeLessThan(151);
});
test("three maps keep every area, and only Mercator keeps every angle", () => {
  for (const [name, e] of Object.entries(ERRORS)) {
    expect(e.area < 0.001, name).toBe(["peters", "equal", "mollweide"].includes(name));
    expect(deg(e.angle) < 0.1, name).toBe(name === "mercator");
    expect(e.area > 0.001 || deg(e.angle) > 0.1).toBe(true);
  }
});
test("a country looks as large as the stretching of its place says", () => {
  for (const name of ["peters", "equal", "mollweide"]) for (const code of ["GL", "SE", "CD", "RU", "NZ"]) expect(measure(make({ map: name, chosen: code })).times, `${name} ${code}`).toBeCloseTo(1, 2);
  // On Mercator the area grows with one over the square of the cosine of the latitude.
  for (const code of ["SE", "PL", "UY"]) expect(measure(make({ chosen: code })).times * Math.cos(BY[code].middle[1]) ** 2, code).toBeCloseTo(1, 0);
  expect(measure(make({})).times).toBeGreaterThan(12);
});
test("known points of the maps", () => {
  expect(MAPS.mercator.at(0, rad(45))[1]).toBeCloseTo(0.8814, 4);
  expect(MAPS.robinson.at(Math.PI, 0)[0]).toBeCloseTo(0.8487 * Math.PI, 6);
  expect(MAPS.robinson.at(0, rad(90))[1]).toBeCloseTo(1.3523, 6);
  expect(MAPS.mollweide.at(Math.PI, 0)[0]).toBeCloseTo(2 * Math.SQRT2, 6);
  expect(MAPS.equal.at(0, rad(90))[1]).toBeCloseTo(1.31736, 4);
  expect(MAPS.winkel.at(0, rad(90))[1]).toBeCloseTo(Math.PI / 2, 6);
  // Straight up and down everything is mirrored.
  for (const m of Object.values(MAPS)) expect(m.at(0.4, 0.7)[1] + m.at(0.4, -0.7)[1]).toBeCloseTo(0, 9);
});
test("every point on a map leads back to its place", () => {
  let worst = 0;
  for (const m of Object.values(MAPS)) for (let f = -80; f <= 80; f += 16) for (let l = -170; l <= 170; l += 17) {
    if (m.half && Math.cos(rad(f)) * Math.cos(rad(l)) < 0.03) continue;
    const g = invert(m, ...m.at(rad(l), rad(f)));
    worst = Math.max(worst, g ? Math.hypot(g[0] - rad(l), g[1] - rad(f)) : 9);
  }
  expect(worst).toBeLessThan(1e-5);
  expect(invert(MAPS.globe, 0.9, 0.9)).toBe(null);
  expect(invert(MAPS.robinson, 2.6, 1.3)).toBe(null);
});
test("moving a country keeps its size and shape on the ground", () => {
  const m = carry(BY.SE.middle, [rad(38), rad(1)]);
  const ring = BY.SE.rings[0].map((p) => p.v);
  const there = ring.map((v) => turn(m, v));
  for (let i = 5; i < ring.length; i += 7) expect(between(there[0], there[i])).toBeCloseTo(between(ring[0], ring[i]), 9);
  expect(lonLat(turn(m, vec(...BY.SE.middle))).map(deg).map(Math.round)).toEqual([38, 1]);
  // North is still north along the meridian through the middle.
  const [lon, lat] = BY.SE.middle;
  expect(deg(lonLat(turn(m, vec(lon, lat + 0.05)))[0])).toBeCloseTo(38, 6);
});
test("countries that are cut by the edge or lie round a pole keep their area, wherever the middle is", () => {
  // An equal area map must show the same area for any middle.
  for (const centre of [[0, 0], [100, 0], [-170, 30], [30, 80], [140, -60], [-42, 75]]) for (const code of ["RU", "AQ", "FJ", "US", "GL"]) {
    const a = shown(MAPS.equal, BY[code], centred(centre.map(rad)));
    expect(Math.abs(a / BY[code].area - 1), `${code} ${centre}`).toBeLessThan(0.02);
  }
});
test("the far side of a round map is drawn along the rim", () => {
  // With Greenland in the middle the opposite point lies in Antarctica.
  const m = centred([rad(-42), rad(75)]);
  const part = BY.AQ.rings.flatMap((r) => pieces(r, m));
  const flat = part.flat().map(([l, f]) => Math.hypot(...MAPS.azimuth.at(l, f)));
  expect(Math.max(...flat)).toBeCloseTo(Math.PI, 3);
  expect(flat.filter((d) => d > Math.PI - 0.001).length).toBeGreaterThan(30);
  // The inside of the map is not covered: Antarctica is a ring, not a disc.
  const cover = part.reduce((s, p) => {
    const q = p.map(([l, f]) => MAPS.azimuth.at(l, f));
    return s + q.reduce((t, [x, y], i) => t + x * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * y, 0) / 2;
  }, 0);
  expect(Math.abs(cover)).toBeLessThan(Math.PI ** 3 * 0.6);
});
test("the outline of every map has the same number of points", () => {
  for (const m of Object.values(MAPS)) {
    const e = edge(m);
    expect(e).toHaveLength(EDGE);
    expect(e.flat().every(Number.isFinite)).toBe(true);
    expect(Math.min(...e.map((p) => p[1]))).toBeCloseTo(-Math.max(...e.map((p) => p[1])), 1);
  }
});
test("the shortest way is short, and straight only from the middle of the right map", () => {
  const [a, b] = ["stockholm", "losangeles"].map((c) => vec(...CITIES[c].map(rad)));
  expect(between(a, b) * EARTH).toBeGreaterThan(8800);
  expect(between(a, b) * EARTH).toBeLessThan(8950);
  const way = shortest(a, b);
  expect(way.slice(1).reduce((s, v, i) => s + between(v, way[i]), 0)).toBeCloseTo(between(a, b), 9);
  const flat = ways(MAPS.mercator, a, b, HOME);
  expect(flat.straight).toBeGreaterThan(flat.real + 1000);
  const from = ways(MAPS.azimuth, a, b, centred(CITIES.stockholm.map(rad)));
  expect(from.bend).toBeLessThan(0.001);
  expect(from.straight - from.real).toBeLessThan(5);
  expect(ways(MAPS.globe, a, b, centred([rad(100), 0])).straight).toBe(null);
  expect(ways(MAPS.mercator, a, a, HOME).real).toBe(0);
});
test("a circle on the ground has the right radius everywhere", () => {
  for (const at of [[0, 0], [100, 60], [-150, -60]]) for (const { v } of circle(at.map(rad), 700)) expect(between(v, vec(...at.map(rad))) * EARTH).toBeCloseTo(700, 6);
  expect(stretch(MAPS.globe, 0, 0).area).toBeCloseTo(1, 4);
});
test("every goal can be reached, and none is reached from the start", () => {
  for (const g of GOALS) expect(reached(g.id, {}), g.id).toBe(false);
  expect(reached("greenland", { moved: { GL: [23, -4] } })).toBe(true);
  expect(reached("size", { map: "equal" })).toBe(true);
  expect(reached("round", { circles: true })).toBe(true);
  expect(reached("round", { circles: true, map: "robinson" })).toBe(false);
  expect(reached("route", { route: true, map: "azimuth", centre: [18, 59] })).toBe(true);
  expect(reached("middle", { centre: [133, -24] })).toBe(true);
});
test("the texts and the countries fit together", () => {
  expect(new Set(NAMED).size).toBe(NAMED.length);
  for (const t of [SV, EN]) {
    const names = new Intl.DisplayNames([t.locale], { type: "region" });
    expect(NAMED.filter((c) => names.of(c) === c)).toEqual([]);
    for (const [key, list] of [["maps", MAPS], ["tries", TRIES], ["cities", CITIES]]) expect(Object.keys(t[key]).sort(), key).toEqual(Object.keys(list).sort());
    expect(Object.keys(t.goals)).toEqual(GOALS.map((g) => g.id));
  }
  for (const [code] of Object.values(TRIES)) expect(NAMED).toContain(code);
});
