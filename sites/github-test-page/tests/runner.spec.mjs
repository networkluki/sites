// Unit tests (Node, no browser) for runner.js, selftest.js and report.js.
// Time is driven by hand with tests/fake-clock.mjs.
import { expect, test } from "@playwright/test";
import { validateManifest } from "../manifest.js";
import { formatDuration, formatReport, oneLine, summarize, summaryLine } from "../report.js";
import { CancelledError, TimeoutError, runPool } from "../runner.js";
import { checkSite, planSites, runSelfTest, siteResult, siteStatus } from "../selftest.js";
import { createFakeClock, deferred, flush } from "./fake-clock.mjs";
import { page } from "./fixtures.mjs";
import { parseHTML } from "./mini-dom.mjs";

// Jobs whose completion the test controls.
function controlledJobs(count) {
  const state = { active: 0, maxActive: 0, started: [], signals: {} };
  const handles = Array.from({ length: count }, () => deferred());
  const jobs = handles.map((handle, i) => ({
    id: `job${i}`,
    run: (signal) => {
      state.active += 1;
      state.maxActive = Math.max(state.maxActive, state.active);
      state.started.push(i);
      state.signals[i] = signal;
      const done = () => {
        state.active -= 1;
      };
      handle.promise.then(done, done);
      return handle.promise;
    },
  }));
  return { jobs, handles, state };
}

test.describe("runPool", () => {
  test("results come back in input order, whatever order jobs finish in", async () => {
    const clock = createFakeClock();
    const { jobs, handles } = controlledJobs(3);
    const promise = runPool(jobs, { concurrency: 3, timeoutMs: 1000, timers: clock.timers, now: clock.now });
    await flush();
    handles[2].resolve("c");
    await clock.advance(10);
    handles[0].resolve("a");
    await clock.advance(10);
    handles[1].resolve("b");
    const results = await promise;
    expect(results.map((r) => [r.id, r.outcome, r.value])).toEqual([["job0", "fulfilled", "a"], ["job1", "fulfilled", "b"], ["job2", "fulfilled", "c"]]);
    expect(results.map((r) => r.durationMs)).toEqual([10, 20, 0]);
    expect(clock.pending).toBe(0);
  });

  test("never runs more than `concurrency` jobs and starts queued jobs in order", async () => {
    const clock = createFakeClock();
    const { jobs, handles, state } = controlledJobs(6);
    const promise = runPool(jobs, { concurrency: 2, timeoutMs: 1000, timers: clock.timers, now: clock.now });
    await flush();
    expect(state.started).toEqual([0, 1]);
    handles[1].resolve();
    await flush();
    expect(state.started).toEqual([0, 1, 2]);
    handles[0].resolve();
    handles[2].resolve();
    await flush();
    expect(state.started).toEqual([0, 1, 2, 3, 4]);
    handles[3].resolve();
    handles[4].resolve();
    handles[5].resolve();
    await promise;
    expect(state.maxActive).toBe(2);
    expect(state.started).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test("concurrency 1 is strictly sequential", async () => {
    const clock = createFakeClock();
    const order = [];
    const jobs = [0, 1, 2].map((i) => ({
      id: i,
      run: async () => {
        order.push(`start ${i}`);
        await flush(2);
        order.push(`end ${i}`);
      },
    }));
    await runPool(jobs, { concurrency: 1, timeoutMs: 1000, timers: clock.timers, now: clock.now });
    expect(order).toEqual(["start 0", "end 0", "start 1", "end 1", "start 2", "end 2"]);
  });

  test("a hundred jobs finishing in random order respect the limit", async () => {
    const clock = createFakeClock();
    let active = 0;
    let maxActive = 0;
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const jobs = Array.from({ length: 100 }, (_, i) => ({
      id: i,
      run: () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        return new Promise((resolve) => {
          clock.setTimeout(() => {
            active -= 1;
            resolve(i * 2);
          }, Math.floor(random() * 50) + 1);
        });
      },
    }));
    const promise = runPool(jobs, { concurrency: 7, timeoutMs: 1000, timers: clock.timers, now: clock.now });
    await clock.advance(5000);
    const results = await promise;
    expect(maxActive).toBe(7);
    expect(results.every((r, i) => r.outcome === "fulfilled" && r.value === i * 2)).toBe(true);
  });

  test("a job that never answers times out, is aborted and frees its slot", async () => {
    const clock = createFakeClock();
    const { jobs, handles, state } = controlledJobs(2);
    const events = [];
    const promise = runPool(jobs, { concurrency: 1, timeoutMs: 500, timers: clock.timers, now: clock.now, onEvent: (e) => events.push(`${e.type} ${e.id}`) });
    await clock.advance(499);
    expect(state.started).toEqual([0]);
    expect(state.signals[0].aborted).toBe(false);
    await clock.advance(1);
    expect(state.signals[0].aborted).toBe(true);
    expect(state.signals[0].reason).toBeInstanceOf(TimeoutError);
    expect(state.started).toEqual([0, 1]);
    handles[1].resolve("ok");
    const results = await promise;
    expect(results[0]).toMatchObject({ id: "job0", outcome: "timeout", durationMs: 500 });
    expect(results[0].error.message).toBe("timed out after 500 ms");
    expect(results[1]).toMatchObject({ outcome: "fulfilled", value: "ok" });
    expect(events).toEqual(["start job0", "settle job0", "start job1", "settle job1"]);
  });

  test("a job that ignores the abort and answers late is still a timeout, settled once", async () => {
    const clock = createFakeClock();
    const { jobs, handles } = controlledJobs(1);
    let settles = 0;
    const promise = runPool(jobs, { timeoutMs: 100, timers: clock.timers, now: clock.now, onEvent: (e) => { if (e.type === "settle") settles += 1; } });
    await clock.advance(100);
    const results = await promise;
    handles[0].resolve("too late");
    await flush();
    expect(results[0].outcome).toBe("timeout");
    expect(settles).toBe(1);
  });

  test("a job that answers just in time is not a timeout, and its timer is cleared", async () => {
    const clock = createFakeClock();
    const { jobs, handles } = controlledJobs(1);
    const promise = runPool(jobs, { timeoutMs: 100, timers: clock.timers, now: clock.now });
    await clock.advance(99);
    handles[0].resolve("in time");
    const results = await promise;
    expect(results[0]).toMatchObject({ outcome: "fulfilled", value: "in time", durationMs: 99 });
    expect(clock.pending).toBe(0);
  });

  test("cancel aborts running jobs, skips queued ones and resolves at once", async () => {
    const clock = createFakeClock();
    const { jobs, handles, state } = controlledJobs(5);
    const controller = new AbortController();
    const promise = runPool(jobs, { concurrency: 2, timeoutMs: 1000, signal: controller.signal, timers: clock.timers, now: clock.now });
    await clock.advance(10);
    handles[0].resolve("done");
    await clock.advance(10);
    expect(state.started).toEqual([0, 1, 2]);
    controller.abort();
    const results = await promise;
    expect(results.map((r) => r.outcome)).toEqual(["fulfilled", "cancelled", "cancelled", "cancelled", "cancelled"]);
    expect(state.signals[1].aborted).toBe(true);
    expect(state.signals[1].reason).toBeInstanceOf(CancelledError);
    expect(state.signals[2].aborted).toBe(true);
    expect(state.started).toEqual([0, 1, 2]);
    expect(results[1].durationMs).toBe(20);
    expect(results[3].durationMs).toBe(0);
    expect(clock.pending).toBe(0);
    // Late answers after cancel change nothing.
    handles[1].resolve("late");
    await flush();
    expect(results[1].outcome).toBe("cancelled");
  });

  test("an already aborted signal starts nothing", async () => {
    const controller = new AbortController();
    controller.abort();
    const { jobs, state } = controlledJobs(3);
    const results = await runPool(jobs, { signal: controller.signal, timers: createFakeClock().timers });
    expect(results.map((r) => r.outcome)).toEqual(["cancelled", "cancelled", "cancelled"]);
    expect(state.started).toEqual([]);
  });

  test("no jobs resolves to an empty list", async () => {
    expect(await runPool([], { timers: createFakeClock().timers })).toEqual([]);
  });

  test("rejections and synchronous throws are results, not crashes", async () => {
    const clock = createFakeClock();
    const boom = new Error("boom");
    const results = await runPool([
      { id: "rejects", run: () => Promise.reject(boom) },
      { id: "throws", run: () => { throw boom; } },
      { id: "value", run: () => 42 },
    ], { timers: clock.timers, now: clock.now });
    expect(results.map((r) => r.outcome)).toEqual(["rejected", "rejected", "fulfilled"]);
    expect(results[0].error).toBe(boom);
    expect(results[2].value).toBe(42);
  });

  test("a throwing progress listener does not break the run", async () => {
    const results = await runPool([{ id: 1, run: () => "ok" }], { timers: createFakeClock().timers, onEvent: () => { throw new Error("listener"); } });
    expect(results[0].outcome).toBe("fulfilled");
  });

  test("results are frozen", async () => {
    const [result] = await runPool([{ id: 1, run: () => "ok" }], { timers: createFakeClock().timers });
    expect(Object.isFrozen(result)).toBe(true);
  });

  test("invalid options are refused", () => {
    const jobs = [{ id: 1, run: () => 1 }];
    for (const concurrency of [0, -1, 1.5, 17, Number.NaN, "4"]) expect(() => runPool(jobs, { concurrency })).toThrow(RangeError);
    for (const timeoutMs of [0, -5, Number.NaN, Infinity, 120_001]) expect(() => runPool(jobs, { timeoutMs })).toThrow(RangeError);
  });
});

// ---------------------------------------------------------------------------

const ROOT = "http://example.test/";
const entry = (slug, over = {}) => ({ slug, path: `sites/${slug}/`, title: slug.toUpperCase(), description: "", status: "done", tags: [], created: "2026-12-13", ...over });
const goodPage = page();

function counter(step = 1) {
  let t = 0;
  return () => {
    t += step;
    return t;
  };
}

test.describe("planSites", () => {
  test("keeps manifest order and turns invalid entries into failing plans", () => {
    const validation = validateManifest({ version: 1, sites: [entry("a"), { nope: 1 }, entry("b"), entry("c", { status: "bad" })] });
    const plans = planSites(validation, ROOT);
    expect(plans.map((p) => [p.key, p.slug, p.url])).toEqual([
      ["a", "a", "http://example.test/sites/a/"],
      ["#1", "entry 2", null],
      ["b", "b", "http://example.test/sites/b/"],
      ["#3", "c", null],
    ]);
    expect(plans[1].entry.ok).toBe(false);
    expect(plans[3].entry.errors[0]).toContain("'status'");
  });
});

test.describe("checkSite", () => {
  const plan = { key: "a", slug: "a", title: "A", url: "http://example.test/sites/a/", entry: { ok: true } };
  const options = (fetchPage, over = {}) => ({ fetchPage, parse: parseHTML, now: counter(), dashboardUrl: ROOT, ...over });

  test("a good page passes all seven checks, each with a time", async () => {
    const calls = [];
    const site = await checkSite(plan, options(async (url, signal) => {
      calls.push([url, signal]);
      return { status: 200, contentType: "text/html", text: goodPage };
    }, { signal: new AbortController().signal }));
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe(plan.url);
    expect(site.checks.map((c) => [c.id, c.status])).toEqual([
      ["manifest", "pass"], ["http", "pass"], ["csp", "pass"], ["title", "pass"], ["lang", "pass"], ["viewport", "pass"], ["back-link", "pass"],
    ]);
    expect(site.checks.every((c) => typeof c.durationMs === "number" && c.durationMs >= 0)).toBe(true);
    expect(site.checks.every((c) => typeof c.label === "string" && c.label.length > 3)).toBe(true);
  });

  test("HTTP 500 fails and skips the document checks", async () => {
    const site = await checkSite(plan, options(async () => ({ status: 500, contentType: "text/html", text: "error" })));
    expect(site.checks.map((c) => c.status)).toEqual(["pass", "fail", "skip", "skip", "skip", "skip", "skip"]);
    expect(site.checks[1].detail).toBe("HTTP 500");
    expect(site.checks[2].detail).toBe("not checked: the page did not load");
  });

  test("a network error fails the HTTP check with its message", async () => {
    const site = await checkSite(plan, options(async () => { throw new Error("could not reach the server"); }));
    expect(site.checks[1]).toMatchObject({ status: "fail", detail: "could not reach the server" });
    expect(site.checks.slice(2).every((c) => c.status === "skip")).toBe(true);
  });

  test("an invalid manifest entry is never fetched", async () => {
    let fetched = false;
    const bad = { key: "#0", slug: "entry 1", title: "", url: null, entry: { ok: false, errors: ["missing 'title'"] } };
    const site = await checkSite(bad, options(async () => { fetched = true; }));
    expect(fetched).toBe(false);
    expect(site.checks[0]).toMatchObject({ id: "manifest", status: "fail", detail: "missing 'title'" });
    expect(site.checks.slice(1).every((c) => c.status === "skip" && c.detail === "not checked: the manifest entry is invalid")).toBe(true);
  });

  test("not HTML, too large, unparsable", async () => {
    let site = await checkSite(plan, options(async () => ({ status: 200, contentType: "application/json", text: "{}" })));
    expect(site.checks[1]).toMatchObject({ status: "fail", detail: "HTTP 200 but content type application/json" });
    site = await checkSite(plan, options(async () => ({ status: 200, contentType: "text/html", text: "x".repeat(101) }), { maxBytes: 100 }));
    expect(site.checks[1]).toMatchObject({ status: "fail", detail: "page is larger than 100 bytes" });
    site = await checkSite(plan, options(async () => ({ status: 200, contentType: "text/html", text: "" }), { parse: () => { throw new Error("bad"); } }));
    expect(site.checks.slice(2).every((c) => c.status === "fail" && c.detail === "could not parse the page: bad")).toBe(true);
  });

  test("a check that crashes fails alone", async () => {
    const doc = parseHTML(goodPage);
    const broken = { ...doc, documentElement: doc.documentElement, head: doc.head, getElementsByTagName: (tag) => { if (tag === "title") throw new Error("kaboom"); return doc.getElementsByTagName(tag); } };
    const site = await checkSite(plan, options(async () => ({ status: 200, text: goodPage }), { parse: () => broken }));
    const title = site.checks.find((c) => c.id === "title");
    expect(title).toMatchObject({ status: "fail", detail: "check crashed: kaboom" });
    expect(site.checks.filter((c) => c.status === "pass")).toHaveLength(6);
  });

  test("rejects with the abort reason when its signal aborts", async () => {
    const controller = new AbortController();
    const reason = new Error("timed out");
    const promise = checkSite(plan, options(async () => {
      controller.abort(reason);
      throw new Error("AbortError");
    }, { signal: controller.signal }));
    await expect(promise).rejects.toBe(reason);
  });
});

test.describe("siteResult and siteStatus", () => {
  const plan = { key: "a", slug: "a", url: "http://example.test/sites/a/", entry: { ok: true } };

  test("timeout: HTTP fails with the reason, the rest are skipped", () => {
    const site = siteResult(plan, { outcome: "timeout", error: new TimeoutError(1000), durationMs: 1000 });
    expect(site.checks.map((c) => c.status)).toEqual(["pass", "fail", "skip", "skip", "skip", "skip", "skip"]);
    expect(site.checks[1].detail).toBe("timed out after 1000 ms");
    expect(siteStatus(site)).toBe("fail");
  });

  test("cancelled: everything after the manifest is skipped", () => {
    const site = siteResult(plan, { outcome: "cancelled", error: new CancelledError(), durationMs: 5 });
    expect(site.cancelled).toBe(true);
    expect(site.checks.slice(1).every((c) => c.status === "skip" && c.detail === "cancelled")).toBe(true);
    expect(siteStatus(site)).toBe("cancelled");
  });

  test("rejected: an unexpected error is a failure", () => {
    const site = siteResult(plan, { outcome: "rejected", error: new Error("weird"), durationMs: 1 });
    expect(site.checks[1]).toMatchObject({ status: "fail", detail: "error: weird" });
  });

  test("a cancelled invalid entry still counts as failed", () => {
    const bad = { key: "#0", slug: "x", url: null, entry: { ok: false, errors: ["bad"] } };
    expect(siteStatus(siteResult(bad, { outcome: "cancelled" }))).toBe("fail");
  });
});

test.describe("runSelfTest", () => {
  test("mixed sites: pass, fail, 500, timeout and an invalid entry", async () => {
    const clock = createFakeClock();
    const validation = validateManifest({
      version: 1,
      sites: [entry("ok"), entry("nocsp"), entry("err"), entry("slow"), entry("BAD")],
    });
    const plans = planSites(validation, ROOT);
    const pages = {
      "http://example.test/sites/ok/": { status: 200, contentType: "text/html", text: goodPage },
      "http://example.test/sites/nocsp/": { status: 200, contentType: "text/html", text: page({ csp: "", html: "<html>" }) },
      "http://example.test/sites/err/": { status: 500, contentType: "text/html", text: "" },
    };
    const started = [];
    const settledKeys = [];
    const fetchPage = (url, signal) => {
      if (pages[url]) return new Promise((resolve) => clock.setTimeout(() => resolve(pages[url]), 50));
      return new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    };
    const promise = runSelfTest(plans, {
      fetchPage, parse: parseHTML, dashboardUrl: ROOT, concurrency: 2, timeoutMs: 1000, timers: clock.timers, now: clock.now,
      onStart: (p) => started.push(p.key), onSite: (s) => settledKeys.push(s.key),
    });
    await clock.advance(2000);
    const sites = await promise;
    expect(sites.map((s) => [s.key, siteStatus(s)])).toEqual([["ok", "pass"], ["nocsp", "fail"], ["err", "fail"], ["slow", "fail"], ["#4", "fail"]]);
    expect(sites[1].checks.filter((c) => c.status === "fail").map((c) => c.id)).toEqual(["csp", "lang"]);
    expect(sites[3].checks[1].detail).toBe("timed out after 1000 ms");
    expect(sites[3].durationMs).toBe(1000);
    expect(sites[0].durationMs).toBe(50);
    expect(started).toEqual(["ok", "nocsp", "err", "slow", "#4"]);
    expect(settledKeys.sort()).toEqual(["#4", "err", "nocsp", "ok", "slow"]);
    const summary = summarize(sites);
    expect(summary.sites).toEqual({ total: 5, pass: 1, fail: 4, cancelled: 0 });
    expect(summary.verdict).toBe("fail");
  });

  test("cancel mid-run", async () => {
    const clock = createFakeClock();
    const plans = planSites(validateManifest({ version: 1, sites: [entry("a"), entry("b"), entry("c")] }), ROOT);
    const controller = new AbortController();
    const fetchPage = (url, signal) => new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    const promise = runSelfTest(plans, { fetchPage, parse: parseHTML, dashboardUrl: ROOT, concurrency: 1, timeoutMs: 1000, signal: controller.signal, timers: clock.timers, now: clock.now });
    await clock.advance(100);
    controller.abort();
    const sites = await promise;
    expect(sites.map(siteStatus)).toEqual(["cancelled", "cancelled", "cancelled"]);
    expect(summarize(sites).verdict).toBe("cancelled");
  });
});

// ---------------------------------------------------------------------------

const check = (id, status, detail = "", durationMs = 1) => ({ id, label: { manifest: "Manifest entry is well-formed", http: "Responds with HTTP 200 (HTML)", csp: "Content-Security-Policy meta tag" }[id], status, detail, durationMs });

test.describe("report", () => {
  const passing = { key: "a", slug: "a", url: "http://example.test/sites/a/", durationMs: 12.4, cancelled: false, checks: [check("manifest", "pass", "ok", 0.2), check("http", "pass", "HTTP 200", 11), check("csp", "pass", "default-src 'self'", 0.4)] };
  const failing = { key: "b", slug: "b", url: "http://example.test/sites/b/", durationMs: 1500, cancelled: false, checks: [check("manifest", "pass", "ok", 0), check("http", "fail", "HTTP 500", 1500), check("csp", "skip", "not checked", 0)] };
  const cancelled = { key: "c", slug: "c", url: "http://example.test/sites/c/", durationMs: 3, cancelled: true, checks: [check("manifest", "pass", "ok"), check("http", "skip", "cancelled", 0), check("csp", "skip", "cancelled", 0)] };

  test("summarize counts sites and checks and picks a verdict", () => {
    expect(summarize([passing, failing, cancelled])).toEqual({
      sites: { total: 3, pass: 1, fail: 1, cancelled: 1 },
      checks: { total: 9, pass: 5, fail: 1, skip: 3 },
      verdict: "fail",
    });
    expect(summarize([passing]).verdict).toBe("pass");
    expect(summarize([passing, cancelled]).verdict).toBe("cancelled");
    expect(summarize([]).verdict).toBe("empty");
  });

  test("formatDuration", () => {
    expect(formatDuration(0)).toBe("<1 ms");
    expect(formatDuration(0.4)).toBe("<1 ms");
    expect(formatDuration(1)).toBe("1 ms");
    expect(formatDuration(12.6)).toBe("13 ms");
    expect(formatDuration(999.4)).toBe("999 ms");
    expect(formatDuration(1000)).toBe("1.0 s");
    expect(formatDuration(1549)).toBe("1.5 s");
    for (const bad of [-1, Number.NaN, Infinity, "5", null, undefined]) expect(formatDuration(bad)).toBe("–");
  });

  test("oneLine removes line breaks and control characters", () => {
    expect(oneLine("a\nb\r\nc\td\u0000e f\u0085g")).toBe("a b c d e f g");
    expect(oneLine("x".repeat(200), 10)).toBe(`${"x".repeat(9)}…`);
    expect(oneLine(undefined)).toBe("");
  });

  test("summaryLine wording", () => {
    expect(summaryLine(summarize([passing]))).toBe("1 of 1 site passed · 3 of 3 checks passed");
    expect(summaryLine(summarize([passing, failing, cancelled]))).toBe("1 of 3 sites passed, 1 cancelled · 5 of 9 checks passed, 1 failed, 3 skipped");
    expect(summaryLine(summarize([]))).toBe("No sites to check.");
  });

  test("formatReport: header, failures first, then every site and check", () => {
    const text = formatReport({ sites: [passing, failing], startedAt: new Date("2026-12-13T10:00:00Z"), durationMs: 1520, baseUrl: "http://example.test/", concurrency: 4, timeoutMs: 5000 });
    const lines = text.split("\n");
    expect(lines.slice(0, 6)).toEqual([
      "GitHub test page: self-test report",
      "Started:  2026-12-13T10:00:00.000Z",
      "Base URL: http://example.test/",
      "Settings: 4 parallel requests, 5.0 s timeout per page",
      "Result:   FAIL (1 of 2 sites passed · 4 of 6 checks passed, 1 failed, 1 skipped)",
      "Duration: 1.5 s",
    ]);
    expect(text).toContain("Failures (1):\n  - b: Responds with HTTP 200 (HTML): HTTP 500\n");
    expect(text).toContain("PASS      a  http://example.test/sites/a/  12 ms\n");
    expect(text).toContain("FAIL      b  http://example.test/sites/b/  1.5 s\n");
    expect(text).toContain("  pass  Manifest entry is well-formed      <1 ms  ok\n");
    expect(text).toContain("  FAIL  Responds with HTTP 200 (HTML)      1.5 s  HTTP 500\n");
    // Skipped checks have no time.
    expect(text).toContain("  skip  Content-Security-Policy meta tag          not checked\n");
    expect(text.endsWith("\n")).toBe(true);
    expect(text).not.toMatch(/<[a-z]/i);
  });

  test("formatReport: no failures section when everything passed; cancelled runs say so", () => {
    const ok = formatReport({ sites: [passing], startedAt: "2026-12-13T10:00:00Z", durationMs: 12, baseUrl: "http://example.test/", concurrency: 1, timeoutMs: 1000 });
    expect(ok).toContain("Result:   PASS (1 of 1 site passed · 3 of 3 checks passed)");
    expect(ok).toContain("Settings: 1 parallel request, 1.0 s timeout per page");
    expect(ok).not.toContain("Failures");
    const stopped = formatReport({ sites: [passing, cancelled], startedAt: new Date(0), durationMs: 5, baseUrl: "x", concurrency: 2, timeoutMs: 3000 });
    expect(stopped).toContain("Result:   CANCELLED");
    expect(stopped).toContain("CANCELLED c  http://example.test/sites/c/");
  });

  test("formatReport: page-derived text cannot add or fake lines", () => {
    const sneaky = { ...passing, checks: [check("manifest", "fail", "bad\nPASS      everything  fine\r\nResult:   PASS")] };
    const text = formatReport({ sites: [sneaky], startedAt: new Date(0), durationMs: 1, baseUrl: "http://example.test/\nfake", concurrency: 1, timeoutMs: 1000 });
    expect(text.split("\n").filter((line) => line.startsWith("Result:"))).toHaveLength(1);
    expect(text).toContain("Base URL: http://example.test/ fake\n");
    expect(text).toContain("bad PASS everything fine Result: PASS");
  });

  test("formatReport with no sites", () => {
    const text = formatReport({ sites: [], startedAt: new Date(0), durationMs: 0, baseUrl: "x", concurrency: 4, timeoutMs: 5000 });
    expect(text).toContain("Result:   NOTHING TO CHECK (No sites to check.)");
  });
});
