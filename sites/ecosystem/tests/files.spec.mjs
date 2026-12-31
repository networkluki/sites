// Texts, sources, versions and colours. No browser is needed here.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { SOURCES } from "../sources.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { computeToken, references } from "./version.mjs";

const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");

test("both languages have the same keys, lists and placeholders", () => {
  const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v === "string" ? (v.match(/\{\w+\}/g) ?? []).sort().join() : typeof v === "function" ? "function" : v);
  expect(shape(SV)).toEqual(shape(EN));
});
test("sources are https links without duplicates", () => {
  expect(SOURCES.every((s) => s.url.startsWith("https://") && s.title)).toBe(true);
  expect(new Set(SOURCES.map((s) => s.url)).size).toBe(SOURCES.length);
});
test("every own file carries the current version (run tests/version.mjs --write after a change)", () => {
  const token = computeToken();
  const refs = references();
  expect(refs.length).toBeGreaterThan(8);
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
    for (const text of ["--text", "--muted", "--accent", "--good", "--bad", "--warn"]) for (const bg of ["--bg", "--surface"]) expect(ratio(v[text], v[bg]), `${name} ${text} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(ratio(v["--on-accent"], v["--accent"])).toBeGreaterThanOrEqual(4.5);
    expect(ratio(v["--text"], v["--surface2"])).toBeGreaterThanOrEqual(4.5);
    expect(ratio(v["--control"], v["--surface2"])).toBeGreaterThanOrEqual(3);
  }
});
