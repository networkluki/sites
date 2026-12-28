import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { COUNTRIES, WORLD, yearsSinceHiroshima } from "../facts.js";
import { formatter } from "../format.js";
import * as geo from "../geo.js";
import * as model from "../model.js";
import { SOURCES } from "../sources.js";
import * as st from "../state.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { computeToken, references } from "./version.mjs";

const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const near = (value, expected, share) => expect(Math.abs(value - expected) / expected, `${value} vs ${expected}`).toBeLessThanOrEqual(share);

test.describe("model against published figures", () => {
  // Published table (air burst): km for 1 kt, 20 kt, 1 Mt and 20 Mt.
  const TABLE = { psi5: [0.6, 1.7, 6.2, 17], psi1: [1.7, 4.7, 17, 47], burn3: [0.6, 2.5, 12, 38] };
  for (const [zone, row] of Object.entries(TABLE)) {
    test(`air burst ${zone}`, () => [1, 20, 1000, 20000].forEach((kt, i) => near(model.radii(kt, "air")[zone], row[i], 0.13)));
  }
  test("ground burst of 1 Mt matches the 1979 report (miles)", () => {
    const r = model.radii(1000, "ground");
    for (const [zone, miles] of [["psi12", 1.7], ["psi5", 2.7], ["psi2", 4.7], ["psi1", 7.4]]) near(r[zone], miles * model.KM_PER_MILE, 0.01);
  });
  test("deadly radiation passes through the table's slant ranges", () => {
    for (const [kt, km] of [[1, 0.8], [20, 1.4], [1000, 2.3], [20000, 4.7]]) near(model.radiationSlantKm(kt), km, 1e-9);
    expect(model.radii(50000, "air").radiation).toBe(0);
  });
  test("fireball sizes", () => {
    near(model.radii(15, "air").fireball, 0.2, 0.05);
    near(model.radii(50000, "air").fireball, 5, 0.05);
  });
  test("every zone grows with the yield; ground bursts reach less far with blast and heat", () => {
    for (const burst of model.BURSTS) {
      let last = model.radii(1, burst);
      for (let kt = 2; kt <= 50000; kt *= 1.5) {
        const r = model.radii(kt, burst);
        for (const z of ["fireball", "psi12", "psi5", "psi2", "psi1", "burn3", "burn2", "burn1"]) expect(r[z]).toBeGreaterThan(last[z]);
        expect(r.psi12 < r.psi5 && r.psi5 < r.psi2 && r.psi2 < r.psi1).toBe(true);
        expect(r.burn3 < r.burn2 && r.burn2 < r.burn1).toBe(true);
        last = r;
      }
    }
    const [a, g] = ["air", "ground"].map((b) => model.radii(300, b));
    for (const z of ["psi12", "psi5", "psi2", "psi1", "burn3", "burn2", "burn1"]) expect(g[z]).toBeLessThan(a[z]);
  });
  test("fallout only from ground bursts within the range of the scaling", () => {
    expect(model.fallout(300, "air")).toEqual([]);
    expect(model.fallout(model.FALLOUT_MAX_KT + 1, "ground")).toEqual([]);
    const all = model.fallout(1000, "ground");
    expect(all.map((x) => x.rate)).toEqual([10, 1, 0.1]);
    near(all[1].length, 8.9 * 1000 ** 0.45 * 1.609344, 1e-9);
    for (let i = 1; i < 3; i += 1) expect(all[i].length > all[i - 1].length && all[i].width > all[i - 1].width).toBe(true);
    expect(Math.max(...Array.from({ length: 101 }, (_, i) => model.plumeHalfWidth(10, i / 100)))).toBeCloseTo(5, 1);
  });
  test("the 7–10 rule: a tenth after 7 hours, about a hundredth after two days", () => {
    near(model.decay(7), 0.1, 0.05);
    near(model.decay(49), 0.01, 0.1);
  });
  test("casualties follow the bands and never exceed the people there", () => {
    const zones = { psi12: 1, psi5: 2, psi2: 3, psi1: 4 };
    const c = model.casualties(zones, (r) => ({ 1: 100, 2: 300, 3: 700, 4: 1500 })[r]);
    expect(c.dead).toBeCloseTo(98 + 100 + 20, 6);
    expect(c.hurt).toBeCloseTo(2 + 80 + 180 + 200, 6);
  });
});

test.describe("geometry, map and people", () => {
  const places = geo.parsePlaces(JSON.parse(file("places.json")));
  const map = geo.parseMap(JSON.parse(file("map.json")));

  test("distance and destination agree", () => {
    near(geo.distanceKm(59.329, 18.069, 57.707, 11.967), 397, 0.01);
    for (const b of [0, 45, 90, 200, 315]) {
      const [lat, lon] = geo.destination(68, 20, b, 120);
      expect(geo.distanceKm(68, 20, lat, lon)).toBeCloseTo(120, 6);
    }
    expect(geo.destination(60, 15, 90, 50)[1]).toBeGreaterThan(15);
  });
  test("the projection is reversible and true to scale at its centre", () => {
    const p = geo.projection({ lat: 60, lon: 15, heightKm: 100 }, 800, 500);
    const [lat, lon] = p.toGeo(...p.toPx(60.2, 15.4));
    expect(lat).toBeCloseTo(60.2, 9);
    expect(lon).toBeCloseTo(15.4, 9);
    const [x] = p.toPx(...geo.destination(60, 15, 90, 10));
    expect(Math.abs((x - 400) * p.kmPerPx)).toBeCloseTo(10, 1);
  });
  test("the overlap of two circles", () => {
    expect(geo.lens(2, 1, 5)).toBe(0);
    expect(geo.lens(3, 1, 1)).toBeCloseTo(Math.PI, 9);
    expect(geo.lens(1, 1, 1)).toBeCloseTo(1.2283697, 6);
  });
  test("Sweden's population adds up and the largest towns are right", () => {
    near(places.discs.filter((d) => d.se).reduce((s, d) => s + d.people, 0), 10551707, 0.001);
    expect(places.towns.filter((t) => t.se).slice(0, 3).map((t) => t.name)).toEqual(["Stockholm", "Göteborg", "Malmö"]);
    const s = places.towns[0];
    const inner = geo.peopleWithin(places.discs, s.lat, s.lon, 5).total;
    const outer = geo.peopleWithin(places.discs, s.lat, s.lon, 50);
    expect(inner).toBeGreaterThan(200000);
    expect(outer.total).toBeGreaterThan(2000000);
    expect(outer.total).toBeLessThan(2700000);
    expect(geo.peopleWithin(places.discs, 55.606, 13.001, 40).abroad).toBeGreaterThan(900000); // Copenhagen from Malmö
  });
  test("towns lie on land or close to it", () => {
    const rings = map.land.flatMap((c) => c.rings);
    const inside = (lon, lat) => {
      let odd = false;
      for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > lat !== r[j + 1] > lat && lon < ((r[j] - r[i]) * (lat - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) odd = !odd;
      return odd;
    };
    const wet = places.towns.filter((t) => t.se && t.people > 20000 && ![0, 60, 120, 180, 240, 300].some((b) => { const [la, lo] = geo.destination(t.lat, t.lon, b, 3); return inside(lo, la); }));
    // Karlskrona is built on an island that the 1:10m map leaves out; the page says so under Sources.
    expect(wet.map((t) => t.name)).toEqual(["Karlskrona"]);
  });
  test("damaged data files are refused", () => {
    for (const bad of [null, {}, { countries: [] }, { countries: [{ code: "SE", rings: [[1, 2, 3]] }], lakes: [] }, { countries: [{ code: "SE", rings: [["a", 2, 3, 4, 5, 6]] }], lakes: [] }]) expect(geo.parseMap(bad)).toBeNull();
    for (const bad of [null, {}, { towns: [], neighbours: [], rural: [] }, { towns: [["x", 1, 2, -5, 1]], neighbours: [], rural: [] }]) expect(geo.parsePlaces(bad)).toBeNull();
  });
});

test.describe("address, numbers and texts", () => {
  test("the address round-trips", () => {
    for (const s of [st.DEFAULTS, { tab: "peace", weapon: "custom", kt: 123.5, lat: 65.584, lon: 22.155, burst: "ground", wind: 3 }]) {
      const [search, hash] = st.toUrl(s).split("#");
      expect(st.parseUrl(search, `#${hash}`)).toEqual({ ...s, wind: s.burst === "ground" ? s.wind : st.DEFAULTS.wind });
    }
  });
  test("bad addresses fall back to the defaults", () => {
    for (const q of ["?w=nope", "?kt=0", "?kt=1e9", "?kt=99999", "?at=0,0", "?at=59", "?at=59,18,3", "?at=<b>,18", "?b=sky", "?v=8", "?w=__proto__"]) expect(st.parseUrl(q, "#<x>")).toEqual(st.DEFAULTS);
  });
  test("the yield slider is logarithmic and keeps every weapon's order of size", () => {
    expect([st.fromSlider(0), st.fromSlider(1000)]).toEqual([1, 50000]);
    for (const w of model.WEAPONS) near(st.fromSlider(st.toSlider(w.kt)), w.kt, 0.06);
  });
  test("numbers in both languages", () => {
    const [sv, en] = [formatter(SV), formatter(EN)];
    const plain = (s) => s.replace(/[\u00a0\u202f]/g, " ");
    expect(plain(sv.dist(0.2031))).toBe("200 m");
    expect(plain(sv.dist(1.534))).toBe("1,5 km");
    expect(plain(en.dist(63.7))).toBe("64 km");
    expect(plain(sv.yield(10400))).toBe("10,4 megaton");
    expect([en.people(0), en.people(40), en.people(20982), en.people(1653821)]).toEqual(["0", "fewer than 100", "21,000", "1.7 million"]);
  });
  test("both languages have the same keys, lists and types", () => {
    const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v);
    expect(shape(SV)).toEqual(shape(EN));
    for (const t of [SV, EN]) {
      expect(Object.keys(t.weapons)).toEqual(model.WEAPONS.map((w) => w.id));
      expect(Object.keys(t.zones)).toEqual(model.ZONES.map((z) => z.id));
      expect(Object.keys(t.countries)).toEqual(COUNTRIES.map((c) => c.id));
      expect(Object.keys(t.tabs)).toEqual([...st.TABS]);
      expect(t.effects.split.reduce((s, x) => s + x[1], 0)).toBe(100);
      const years = t.history.map((x) => Number(x[0]));
      expect(years).toEqual([...years].sort((a, b) => a - b));
      expect(t.history.every((x) => x[1] in t.historyTab.tags)).toBe(true);
    }
    expect(SV.history.map((x) => x.slice(0, 2))).toEqual(EN.history.map((x) => x.slice(0, 2)));
  });
  test("the country figures add up to the world total", () => {
    expect(COUNTRIES.reduce((s, c) => s + c.count, 0)).toBe(WORLD.total);
    expect(Math.round((100 * (COUNTRIES[0].count + COUNTRIES[1].count)) / WORLD.total)).toBe(86);
    expect(yearsSinceHiroshima(new Date(2026, 7, 5))).toBe(80);
    expect(yearsSinceHiroshima(new Date(2026, 7, 6))).toBe(81);
  });
  test("sources are https links without duplicates", () => {
    const urls = SOURCES.map((s) => s.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const s of SOURCES) expect(s.url.startsWith("https://") && Boolean(s.sv && s.en && s.title)).toBe(true);
  });
  test("every own file carries the current version (run tests/version.mjs --write after a change)", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(15);
    expect(refs.filter((r) => r.token !== token)).toEqual([]);
  });
});

test("text colours reach a contrast of 4.5 on every surface, in both themes and every accent", () => {
  const css = file("style.css");
  const vars = (block) => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\b/g)].map((m) => [m[1], m[2]]));
  const block = (selector) => vars(css.slice(css.indexOf(`\n${selector} {`)).split("}")[0]);
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const dark = block(":root");
  const light = { ...dark, ...block(':root[data-theme="light"]') };
  for (const [name, base, prefix] of [["dark", dark, ":root"], ["light", light, ':root[data-theme="light"]']]) {
    for (const accent of ["ember", "blue", "green", "amber"]) {
      const v = accent === "ember" ? base : { ...base, ...block(`${prefix}[data-accent="${accent}"]`) };
      const on = name === "light" ? light["--on-accent"] : v["--on-accent"];
      for (const text of ["--text", "--muted", "--amber", "--accent"]) for (const bg of ["--bg", "--surface"]) expect(ratio(v[text], v[bg]), `${name} ${accent} ${text} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(on, v["--accent"]), `${name} ${accent} button`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v["--control"], v["--surface"]), `${name} control border`).toBeGreaterThanOrEqual(3);
      for (const z of ["fireball", "radiation", "psi12", "psi5", "psi2", "psi1", "burn3", "burn2", "burn1", "f10", "f1", "f01"]) if (z !== "fireball" || name === "dark") expect(ratio(v[`--z-${z}`], v["--surface"]), `${name} ${z}`).toBeGreaterThanOrEqual(3);
    }
  }
});
