// Plans and runs the per-site checks of the "Run checks" panel.
//
// Pure module: fetching and parsing are injected, so Node tests can feed it
// HTML fixtures and the browser passes fetch() and DOMParser.

import { CHECK_LABELS, DOCUMENT_CHECKS, checkHttp, checkManifestEntry, clip } from "./checks.js";
import { siteUrl } from "./manifest.js";
import { runPool } from "./runner.js";

export const MAX_PAGE_BYTES = 2 * 1024 * 1024;

/**
 * One plan per manifest entry, in manifest order. Valid entries get a URL;
 * invalid ones are kept (with url null) so the report shows them as failed.
 */
export function planSites(validation, rootUrl) {
  // validation.sites holds the valid entries in manifest order and
  // validation.invalid the others with their index; merge them back.
  const invalidByIndex = new Map(validation.invalid.map((item) => [item.index, item]));
  const total = validation.sites.length + validation.invalid.length;
  const plans = [];
  let valid = 0;
  for (let index = 0; index < total; index += 1) {
    const bad = invalidByIndex.get(index);
    if (bad) {
      plans.push({
        key: `#${index}`,
        slug: bad.slug ?? `entry ${index + 1}`,
        title: "",
        url: null,
        entry: { ok: false, errors: bad.errors },
      });
    } else {
      const site = validation.sites[valid];
      valid += 1;
      plans.push({ key: site.slug, slug: site.slug, title: site.title, url: siteUrl(site, rootUrl), entry: { ok: true } });
    }
  }
  return plans;
}

const result = (id, outcome, detail, durationMs = 0) => ({ id, label: CHECK_LABELS[id], status: outcome, detail, durationMs });
const fromCheck = (id, check, durationMs) => result(id, check.pass ? "pass" : "fail", check.detail, durationMs);
const skipRest = (ids, detail) => ids.map((id) => result(id, "skip", detail));
const LATER = ["http", ...DOCUMENT_CHECKS.map(([id]) => id)];
const AFTER_HTTP = DOCUMENT_CHECKS.map(([id]) => id);

/**
 * Check one site: manifest entry, then fetch, then every document check.
 * `fetchPage(url, signal)` resolves to { status, contentType, text };
 * `parse(text)` returns a document. Rejects only when `signal` aborts, so
 * the runner can tell timeouts and cancellation apart from failures.
 */
export async function checkSite(plan, { fetchPage, parse, signal, now, dashboardUrl, maxBytes = MAX_PAGE_BYTES }) {
  const checks = [];
  let t = now();
  checks.push(fromCheck("manifest", checkManifestEntry(plan.entry), now() - t));
  if (!plan.url) {
    checks.push(...skipRest(LATER, "not checked: the manifest entry is invalid"));
    return { key: plan.key, slug: plan.slug, url: null, checks };
  }

  t = now();
  let response;
  try {
    response = await fetchPage(plan.url, signal);
  } catch (error) {
    if (signal?.aborted) throw signal.reason ?? error;
    checks.push(result("http", "fail", clip(error?.message || String(error), 80), now() - t));
    checks.push(...skipRest(AFTER_HTTP, "not checked: the page did not load"));
    return { key: plan.key, slug: plan.slug, url: plan.url, checks };
  }
  if (signal?.aborted) throw signal.reason;

  let http = checkHttp(response);
  const text = typeof response.text === "string" ? response.text : "";
  if (http.pass && text.length > maxBytes) http = { pass: false, detail: `page is larger than ${maxBytes} bytes` };
  checks.push(fromCheck("http", http, now() - t));
  if (!http.pass) {
    checks.push(...skipRest(AFTER_HTTP, "not checked: the page did not load"));
    return { key: plan.key, slug: plan.slug, url: plan.url, checks };
  }

  t = now();
  let doc;
  try {
    doc = parse(text);
  } catch (error) {
    checks.push(...AFTER_HTTP.map((id) => result(id, "fail", `could not parse the page: ${clip(error?.message, 60)}`)));
    return { key: plan.key, slug: plan.slug, url: plan.url, checks };
  }
  const parseMs = now() - t;
  const ctx = { pageUrl: plan.url, dashboardUrl };
  DOCUMENT_CHECKS.forEach(([id, fn], i) => {
    const start = now();
    let outcome;
    try {
      outcome = fn(doc, ctx);
    } catch (error) {
      outcome = { pass: false, detail: `check crashed: ${clip(error?.message, 60)}` };
    }
    // The parse time is counted once, on the first document check.
    checks.push(fromCheck(id, outcome, now() - start + (i === 0 ? parseMs : 0)));
  });
  return { key: plan.key, slug: plan.slug, url: plan.url, checks };
}

/** Turn a runner result for `plan` into a site result. */
export function siteResult(plan, poolResult) {
  const base = { key: plan.key, slug: plan.slug, url: plan.url, durationMs: poolResult.durationMs ?? 0 };
  const manifest = fromCheck("manifest", checkManifestEntry(plan.entry), 0);
  switch (poolResult.outcome) {
    case "fulfilled":
      return { ...base, cancelled: false, checks: poolResult.value.checks };
    case "timeout":
      return {
        ...base,
        cancelled: false,
        checks: [manifest, result("http", "fail", clip(poolResult.error?.message || "timed out"), base.durationMs), ...skipRest(AFTER_HTTP, "not checked: timed out")],
      };
    case "cancelled":
      return { ...base, cancelled: true, checks: [manifest, ...skipRest(LATER, "cancelled")] };
    default:
      return {
        ...base,
        cancelled: false,
        checks: [manifest, result("http", "fail", `error: ${clip(poolResult.error?.message || poolResult.error, 80)}`), ...skipRest(AFTER_HTTP, "not checked")],
      };
  }
}

/** "pass", "fail" or "cancelled" for one site result. */
export function siteStatus(site) {
  if (site.checks.some((c) => c.status === "fail")) return "fail";
  if (site.cancelled) return "cancelled";
  return "pass";
}

/**
 * Run every plan through the pool. `onSite(siteResult, index)` is called as
 * each site settles; `onStart(plan, index)` as each one starts.
 */
export async function runSelfTest(plans, { fetchPage, parse, dashboardUrl, concurrency, timeoutMs, signal, timers, now, onStart, onSite }) {
  const clock = now ?? (() => globalThis.performance.now());
  const jobs = plans.map((plan) => ({
    id: plan.key,
    run: (jobSignal) => checkSite(plan, { fetchPage, parse, signal: jobSignal, now: clock, dashboardUrl }),
  }));
  const results = await runPool(jobs, {
    concurrency,
    timeoutMs,
    signal,
    timers,
    now: clock,
    onEvent: (event) => {
      if (event.type === "start") onStart?.(plans[event.index], event.index);
      else onSite?.(siteResult(plans[event.index], event.result), event.index);
    },
  });
  return results.map((r, i) => siteResult(plans[i], r));
}
