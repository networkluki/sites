// Unit tests (Node, no browser) for manifest.js and net.js.
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import {
  LIMITS,
  STATUSES,
  countBy,
  describe as describeValue,
  filterSites,
  isValidDate,
  parseManifestText,
  searchTerms,
  siteUrl,
  validateEntry,
  validateManifest,
} from "../manifest.js";
import { FetchError, fetchText, loadManifest } from "../net.js";
import { createFakeClock, flush } from "./fake-clock.mjs";

const REPO = new URL("../../../", import.meta.url);

const entry = (over = {}) => ({
  slug: "demo",
  path: "sites/demo/",
  title: "Demo",
  description: "A demo.",
  status: "done",
  tags: ["css", "grid"],
  created: "2026-12-13",
  ...over,
});
const manifest = (sites, over = {}) => ({ version: 1, sites, ...over });
const errorsOf = (raw) => {
  const result = validateEntry(raw);
  expect(result.ok, JSON.stringify(raw)).toBe(false);
  return result.errors.join(" | ");
};

test.describe("validateEntry", () => {
  test("accepts what sites.py writes and returns a frozen copy", () => {
    const raw = entry();
    const result = validateEntry(raw);
    expect(result).toEqual({ ok: true, value: raw });
    expect(Object.isFrozen(result.value)).toBe(true);
    expect(Object.isFrozen(result.value.tags)).toBe(true);
    expect(result.value.tags).not.toBe(raw.tags);
  });

  test("rejects anything that is not a plain object", () => {
    for (const raw of [null, undefined, 1, "demo", [], [entry()], new Date(), Object.create(null)]) {
      expect(validateEntry(raw)).toEqual({ ok: false, slug: null, errors: ["entry must be a JSON object"] });
    }
  });

  test("every key is required", () => {
    for (const key of ["slug", "path", "title", "description", "status", "tags", "created"]) {
      const raw = entry();
      delete raw[key];
      expect(errorsOf(raw)).toContain(`missing '${key}'`);
    }
  });

  test("unknown keys are rejected, including __proto__ from JSON", () => {
    expect(errorsOf(entry({ extra: 1 }))).toContain('unknown key "extra"');
    const parsed = JSON.parse('{"slug":"demo","path":"sites/demo/","title":"D","description":"","status":"done","tags":[],"created":"2026-01-01","__proto__":{"polluted":true}}');
    expect(errorsOf(parsed)).toContain('unknown key "__proto__"');
    expect({}.polluted).toBeUndefined();
  });

  test("slug rules", () => {
    for (const slug of ["Demo", "-demo", "demo-", "de mo", "de_mo", "../x", "", "a".repeat(49), 7, null]) {
      expect(errorsOf(entry({ slug, path: `sites/${slug}/` }))).toContain("invalid slug");
    }
    expect(validateEntry(entry({ slug: "a", path: "sites/a/" })).ok).toBe(true);
    expect(validateEntry(entry({ slug: "a".repeat(48), path: `sites/${"a".repeat(48)}/` })).ok).toBe(true);
    expect(validateEntry(entry({ slug: "3d-car", path: "sites/3d-car/" })).ok).toBe(true);
  });

  test("path must be exactly sites/<slug>/", () => {
    for (const path of ["sites/other/", "/sites/demo/", "sites/demo", "sites/demo/index.html", "https://evil.test/", "sites/../demo/", 3]) {
      expect(errorsOf(entry({ path }))).toMatch(/'path'/);
    }
  });

  test("title rules", () => {
    expect(errorsOf(entry({ title: "" }))).toContain("'title' must be a non-empty string");
    expect(errorsOf(entry({ title: "   " }))).toContain("'title' must be a non-empty string");
    expect(errorsOf(entry({ title: 42 }))).toContain("'title' must be a non-empty string");
    expect(errorsOf(entry({ title: "x".repeat(LIMITS.title + 1) }))).toContain("longer than 80");
    expect(errorsOf(entry({ title: " Demo" }))).toContain("leading or trailing whitespace");
    expect(validateEntry(entry({ title: "x".repeat(LIMITS.title) })).ok).toBe(true);
    expect(validateEntry(entry({ title: "<img src=x onerror=alert(1)>" })).ok).toBe(true);
  });

  test("description rules", () => {
    expect(validateEntry(entry({ description: "" })).ok).toBe(true);
    expect(validateEntry(entry({ description: "x".repeat(LIMITS.description) })).ok).toBe(true);
    expect(errorsOf(entry({ description: "x".repeat(LIMITS.description + 1) }))).toContain("longer than 280");
    expect(errorsOf(entry({ description: null }))).toContain("'description' must be a string");
  });

  test("status rules", () => {
    for (const status of STATUSES) expect(validateEntry(entry({ status })).ok).toBe(true);
    for (const status of ["finished", "Done", "", null, 1]) expect(errorsOf(entry({ status }))).toContain("'status' must be one of");
  });

  test("tag rules", () => {
    expect(validateEntry(entry({ tags: [] })).ok).toBe(true);
    expect(validateEntry(entry({ tags: Array.from({ length: 10 }, (_, i) => `t${i}`) })).ok).toBe(true);
    expect(errorsOf(entry({ tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }))).toContain("more than 10");
    expect(errorsOf(entry({ tags: "css" }))).toContain("'tags' must be a list");
    expect(errorsOf(entry({ tags: ["CSS"] }))).toContain('invalid tag "CSS"');
    expect(errorsOf(entry({ tags: ["a".repeat(33)] }))).toContain("invalid tag");
    expect(errorsOf(entry({ tags: ["-css"] }))).toContain("invalid tag");
    expect(errorsOf(entry({ tags: [1] }))).toContain("invalid tag 1");
    expect(errorsOf(entry({ tags: ["css", "css"] }))).toContain("duplicates");
  });

  test("created must be a real date", () => {
    for (const created of ["2026-02-30", "2023-02-29", "2026-13-01", "2026-00-10", "2026-01-00", "2026-1-5", "20261213", 20261213, "0000-01-01", "2026-12-13T00:00", null]) {
      expect(errorsOf(entry({ created }))).toContain("'created' must be a real date");
    }
    expect(validateEntry(entry({ created: "2024-02-29" })).ok).toBe(true);
    expect(validateEntry(entry({ created: "0001-01-01" })).ok).toBe(true);
    expect(validateEntry(entry({ created: "9999-12-31" })).ok).toBe(true);
  });

  test("the slug is reported only when it is itself valid", () => {
    expect(validateEntry(entry({ status: "x" })).slug).toBe("demo");
    expect(validateEntry(entry({ slug: "../x" })).slug).toBeNull();
  });

  test("isValidDate and describe", () => {
    expect(isValidDate("2000-02-29")).toBe(true);
    expect(isValidDate("1900-02-29")).toBe(false);
    expect(isValidDate({})).toBe(false);
    expect(describeValue("a\nb")).toBe('"a\\nb"');
    expect(describeValue("x".repeat(100))).toHaveLength(40);
    expect(describeValue(undefined)).toBe("undefined");
    const cyclic = {};
    cyclic.self = cyclic;
    expect(describeValue(cyclic)).toBe("[object Object]");
  });
});

test.describe("validateManifest", () => {
  test("the repository's own manifest passes strict validation", async () => {
    const text = await readFile(new URL("sites/manifest.json", REPO), "utf8");
    const result = parseManifestText(text);
    expect(result.ok).toBe(true);
    expect(result.invalid).toEqual([]);
    expect(result.sites.length).toBeGreaterThan(10);
    expect(result.sites.map((s) => s.slug)).toContain("github-test-page");
  });

  test("rejects a wrong overall shape (fail closed)", () => {
    const cases = [
      [null, "must be a JSON object"],
      [[], "must be a JSON object"],
      ["manifest", "must be a JSON object"],
      [{}, "unsupported manifest version undefined"],
      [{ sites: [] }, "unsupported manifest version"],
      [{ version: 2, sites: [] }, "unsupported manifest version 2"],
      [{ version: "1", sites: [] }, 'unsupported manifest version "1"'],
      [{ version: 1 }, "'sites' must be a list"],
      [{ version: 1, sites: {} }, "'sites' must be a list"],
      [{ version: 1, sites: [], extra: true }, 'unknown top-level key "extra"'],
      [{ version: 1, sites: Array.from({ length: LIMITS.entries + 1 }, () => entry()) }, "more than 1000 sites"],
    ];
    for (const [data, message] of cases) {
      const result = validateManifest(data);
      expect(result.ok, JSON.stringify(data)?.slice(0, 60)).toBe(false);
      expect(result.error).toContain(message);
    }
  });

  test("keeps valid entries and lists invalid ones with their index", () => {
    const result = validateManifest(manifest([
      entry({ slug: "a", path: "sites/a/" }),
      "junk",
      entry({ slug: "b", path: "sites/b/", status: "finished" }),
      entry({ slug: "c", path: "sites/c/" }),
    ]));
    expect(result.ok).toBe(true);
    expect(result.sites.map((s) => s.slug)).toEqual(["a", "c"]);
    expect(result.invalid).toEqual([
      { index: 1, slug: null, errors: ["entry must be a JSON object"] },
      { index: 2, slug: "b", errors: ['\'status\' must be one of idea, wip, done, archived, got "finished"'] },
    ]);
  });

  test("a duplicate slug invalidates the second entry", () => {
    const result = validateManifest(manifest([entry(), entry({ title: "Again" })]));
    expect(result.sites).toHaveLength(1);
    expect(result.sites[0].title).toBe("Demo");
    expect(result.invalid).toEqual([{ index: 1, slug: "demo", errors: ['duplicate slug "demo"'] }]);
  });

  test("an empty list is valid", () => {
    expect(validateManifest(manifest([]))).toEqual({ ok: true, sites: [], invalid: [] });
  });
});

test.describe("parseManifestText", () => {
  test("rejects non-JSON, non-text and oversized input", () => {
    expect(parseManifestText("{not json")).toEqual({ ok: false, error: "the manifest is not valid JSON" });
    expect(parseManifestText("")).toEqual({ ok: false, error: "the manifest is not valid JSON" });
    expect(parseManifestText(undefined)).toEqual({ ok: false, error: "the manifest is not text" });
    expect(parseManifestText(" ".repeat(LIMITS.bytes + 1))).toEqual({ ok: false, error: "the manifest is larger than 1000000 bytes" });
    expect(parseManifestText("null").ok).toBe(false);
    expect(parseManifestText(JSON.stringify(manifest([entry()]))).ok).toBe(true);
  });
});

test.describe("counts and filters", () => {
  const sites = [
    entry({ slug: "a", path: "sites/a/", title: "Alpha canvas", status: "done", tags: ["canvas", "game"] }),
    entry({ slug: "b", path: "sites/b/", title: "Beta", description: "CSS grid layout", status: "wip", tags: ["css"] }),
    entry({ slug: "c", path: "sites/c/", title: "Gamma", status: "done", tags: ["canvas", "css"] }),
    entry({ slug: "d", path: "sites/d/", title: "Delta", status: "idea", tags: [] }),
  ].map((raw) => validateEntry(raw).value);

  test("countBy counts every status and orders tags by use, then name", () => {
    expect(countBy(sites)).toEqual({
      total: 4,
      status: { idea: 1, wip: 1, done: 2, archived: 0 },
      tags: [["canvas", 2], ["css", 2], ["game", 1]],
    });
    expect(countBy([])).toEqual({ total: 0, status: { idea: 0, wip: 0, done: 0, archived: 0 }, tags: [] });
  });

  test("search needs every term, in any field, case-insensitively", () => {
    const slugs = (opts) => filterSites(sites, opts).map((s) => s.slug);
    expect(slugs({})).toEqual(["a", "b", "c", "d"]);
    expect(slugs({ query: "CANVAS" })).toEqual(["a", "c"]);
    expect(slugs({ query: "canvas game" })).toEqual(["a"]);
    expect(slugs({ query: "grid" })).toEqual(["b"]);
    expect(slugs({ query: "in progress" })).toEqual(["b"]);
    expect(slugs({ query: "  " })).toEqual(["a", "b", "c", "d"]);
    expect(slugs({ query: "nothing-matches" })).toEqual([]);
  });

  test("status and tag filters combine with search", () => {
    const slugs = (opts) => filterSites(sites, opts).map((s) => s.slug);
    expect(slugs({ status: "done" })).toEqual(["a", "c"]);
    expect(slugs({ tag: "css" })).toEqual(["b", "c"]);
    expect(slugs({ status: "done", tag: "css" })).toEqual(["c"]);
    expect(slugs({ status: "done", tag: "css", query: "alpha" })).toEqual([]);
    expect(slugs({ status: "archived" })).toEqual([]);
  });

  test("searchTerms is bounded", () => {
    expect(searchTerms(" A  b ")).toEqual(["a", "b"]);
    expect(searchTerms(null)).toEqual([]);
    expect(searchTerms("x ".repeat(500))).toHaveLength(20);
    expect(searchTerms("y".repeat(500))[0]).toHaveLength(200);
  });
});

test.describe("siteUrl", () => {
  test("resolves a validated entry against the root", () => {
    const site = validateEntry(entry()).value;
    expect(siteUrl(site, "http://127.0.0.1:8000/")).toBe("http://127.0.0.1:8000/sites/demo/");
    expect(siteUrl(site, "https://example.github.io/repo/")).toBe("https://example.github.io/repo/sites/demo/");
  });

  test("refuses entries that were not validated", () => {
    expect(() => siteUrl({ slug: "demo", path: "../../evil/" }, "http://a.test/")).toThrow(TypeError);
    expect(() => siteUrl({ slug: "x", path: "//evil.test/" }, "http://a.test/")).toThrow(TypeError);
    expect(() => siteUrl(null, "http://a.test/")).toThrow(TypeError);
  });
});

// A fake fetch: answers with `respond(url, init)`'s result as a Response-like object.
function fakeFetch(respond) {
  const calls = [];
  const impl = (url, init) => {
    calls.push({ url, init });
    return respond(url, init);
  };
  impl.calls = calls;
  return impl;
}
const response = (status, text, headers = {}) => ({
  status,
  headers: { get: (name) => headers[name.toLowerCase()] ?? null },
  text: async () => text,
});
// Like fetch() with no answer: settles only when its signal aborts.
const hang = (url, init) => new Promise((resolve, reject) => {
  if (init.signal.aborted) reject(init.signal.reason);
  init.signal.addEventListener("abort", () => reject(init.signal.reason ?? new Error("aborted")));
});

test.describe("fetchText", () => {
  test("returns status, content type and text, and sends safe options", async () => {
    const clock = createFakeClock();
    const fetchImpl = fakeFetch(() => response(200, "<p>hi</p>", { "content-type": "text/html" }));
    const result = await fetchText("http://a.test/x", { fetchImpl, timers: clock.timers, accept: "text/html" });
    expect(result).toEqual({ status: 200, contentType: "text/html", text: "<p>hi</p>" });
    const { init } = fetchImpl.calls[0];
    expect(init).toMatchObject({ method: "GET", cache: "no-store", credentials: "same-origin", headers: { Accept: "text/html" } });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(clock.pending).toBe(0);
  });

  test("resolves for HTTP errors too", async () => {
    const result = await fetchText("x", { fetchImpl: fakeFetch(() => response(500, "oops")), timers: createFakeClock().timers });
    expect(result).toEqual({ status: 500, contentType: "", text: "oops" });
  });

  test("times out with an injected clock and aborts the request", async () => {
    const clock = createFakeClock();
    const fetchImpl = fakeFetch(hang);
    const promise = fetchText("x", { fetchImpl, timers: clock.timers, timeoutMs: 3000 });
    const outcome = promise.then(() => "resolved", (error) => error);
    await clock.advance(2999);
    expect(fetchImpl.calls[0].init.signal.aborted).toBe(false);
    await clock.advance(1);
    const error = await outcome;
    expect(error).toBeInstanceOf(FetchError);
    expect(error.kind).toBe("timeout");
    expect(error.message).toBe("timed out after 3000 ms");
    expect(fetchImpl.calls[0].init.signal.aborted).toBe(true);
  });

  test("an outer signal cancels the request", async () => {
    const clock = createFakeClock();
    const controller = new AbortController();
    const promise = fetchText("x", { fetchImpl: fakeFetch(hang), timers: clock.timers, signal: controller.signal });
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: "FetchError", kind: "aborted" });
    expect(clock.pending).toBe(0);
  });

  test("an already aborted signal never waits", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = fakeFetch(hang);
    await expect(fetchText("x", { fetchImpl, timers: createFakeClock().timers, signal: controller.signal })).rejects.toMatchObject({ kind: "aborted" });
    expect(fetchImpl.calls).toHaveLength(0);
  });

  test("network failures and oversized bodies", async () => {
    const timers = createFakeClock().timers;
    await expect(fetchText("x", { fetchImpl: fakeFetch(() => Promise.reject(new TypeError("Failed to fetch"))), timers })).rejects.toMatchObject({ kind: "network", message: "could not reach the server" });
    await expect(fetchText("x", { fetchImpl: fakeFetch(() => response(200, "x", { "content-length": "999" })), timers, maxBytes: 100 })).rejects.toMatchObject({ kind: "size" });
    await expect(fetchText("x", { fetchImpl: fakeFetch(() => response(200, "x".repeat(101))), timers, maxBytes: 100 })).rejects.toMatchObject({ kind: "size" });
    const broken = { status: 200, headers: { get: () => null }, text: () => Promise.reject(new Error("stream broke")) };
    await expect(fetchText("x", { fetchImpl: fakeFetch(() => broken), timers })).rejects.toMatchObject({ kind: "network" });
  });
});

test.describe("loadManifest", () => {
  const timers = () => createFakeClock().timers;
  const valid = JSON.stringify(manifest([entry()]));

  test("valid manifest", async () => {
    const result = await loadManifest("m.json", { fetchImpl: fakeFetch(() => response(200, valid)), timers: timers() });
    expect(result.ok).toBe(true);
    expect(result.sites.map((s) => s.slug)).toEqual(["demo"]);
  });

  test("friendly errors", async () => {
    const load = (respond, extra = {}) => loadManifest("m.json", { fetchImpl: fakeFetch(respond), timers: timers(), ...extra });
    expect(await load(() => response(404, "nope"))).toEqual({ ok: false, error: "The server answered HTTP 404." });
    expect(await load(() => response(200, "<!doctype html>"))).toEqual({ ok: false, error: "The manifest is invalid: the manifest is not valid JSON." });
    expect(await load(() => response(200, '{"version":1}'))).toEqual({ ok: false, error: "The manifest is invalid: 'sites' must be a list." });
    expect(await load(() => Promise.reject(new TypeError("offline")))).toEqual({ ok: false, error: "Could not reach the server." });
    expect(await load(() => response(200, "x".repeat(LIMITS.bytes + 1)))).toEqual({ ok: false, error: "The manifest is too large." });
  });

  test("timeout after 8 s by default", async () => {
    const clock = createFakeClock();
    const promise = loadManifest("m.json", { fetchImpl: fakeFetch(hang), timers: clock.timers });
    await clock.advance(7999);
    let settled = false;
    promise.then(() => {
      settled = true;
    });
    await flush();
    expect(settled).toBe(false);
    await clock.advance(1);
    expect(await promise).toEqual({ ok: false, error: "The request timed out after 8 s." });
  });

  test("cancelled", async () => {
    const controller = new AbortController();
    const promise = loadManifest("m.json", { fetchImpl: fakeFetch(hang), timers: timers(), signal: controller.signal });
    controller.abort();
    expect(await promise).toEqual({ ok: false, error: "The request was cancelled." });
  });
});
