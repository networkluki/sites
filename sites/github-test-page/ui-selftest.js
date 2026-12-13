// The "Run checks" panel: runs the self-test against every site in the
// manifest and shows the results. Fetched pages are parsed with DOMParser
// and only read; nothing from them is ever inserted into this page.

import { CHECKS } from "./checks.js";
import { copyText, h } from "./dom.js";
import { fetchText, loadManifest } from "./net.js";
import { formatDuration, formatReport, summarize, summaryLine } from "./report.js";
import { MAX_PAGE_BYTES, planSites, runSelfTest, siteStatus } from "./selftest.js";

const CONCURRENCY = [1, 2, 4, 8];
const TIMEOUTS = [1000, 3000, 5000, 10000];
const STATUS_TEXT = { queued: "Queued", running: "Running", pass: "Pass", fail: "Fail", cancelled: "Cancelled" };
const CHECK_TEXT = { pass: "PASS", fail: "FAIL", skip: "SKIP" };

export function initSelfTest({ manifestUrl, rootUrl, dashboardUrl }) {
  const els = {
    checkList: document.getElementById("check-list"),
    run: document.getElementById("run"),
    cancel: document.getElementById("cancel"),
    concurrency: document.getElementById("concurrency"),
    timeout: document.getElementById("timeout"),
    copy: document.getElementById("copy-report"),
    progress: document.getElementById("progress"),
    bar: document.getElementById("progress-bar"),
    progressText: document.getElementById("progress-text"),
    summary: document.getElementById("summary"),
    copyStatus: document.getElementById("copy-status"),
    onlyWrap: document.getElementById("only-failures-wrap"),
    only: document.getElementById("only-failures"),
    results: document.getElementById("results"),
    report: document.getElementById("report"),
    reportText: document.getElementById("report-text"),
  };

  els.checkList.replaceChildren(...CHECKS.map((check) => h("li", { text: check.label })));

  let controller = null;
  let lastReport = "";
  const rows = new Map();

  const parse = (text) => new DOMParser().parseFromString(text, "text/html");

  const choice = (select, allowed, fallback) => {
    const value = Number(select.value);
    return allowed.includes(value) ? value : fallback;
  };

  function setRunning(running) {
    els.run.disabled = running;
    els.cancel.disabled = !running;
    els.concurrency.disabled = running;
    els.timeout.disabled = running;
    if (running) els.copy.disabled = true;
  }

  function setSummary(kind, title, line = "") {
    els.summary.className = `summary verdict-${kind}`;
    els.summary.replaceChildren(h("strong", { text: title }), line ? h("span", { text: ` ${line}` }) : null);
  }

  function rowFor(plan) {
    const status = h("span", { className: "badge badge-queued", text: STATUS_TEXT.queued });
    const count = h("span", { className: "result-count", text: "" });
    const time = h("span", { className: "result-time", text: "" });
    const summary = h("summary", {}, [
      status,
      h("span", { className: "result-name" }, [h("strong", { text: plan.slug }), plan.title ? h("span", { className: "muted", text: ` ${plan.title}` }) : null]),
      count,
      time,
    ]);
    const checks = h("ul", { className: "checks", "aria-label": `Checks for ${plan.slug}` });
    const body = h("div", { className: "result-body" }, [
      plan.url ? h("p", {}, [h("a", { href: plan.url, text: `Open ${plan.slug}` })]) : h("p", { className: "muted", text: "No page URL: the manifest entry is invalid." }),
      checks,
    ]);
    const details = h("details", {}, [summary, body]);
    const li = h("li", { className: "result", dataset: { key: plan.key, status: "queued" } }, [details]);
    const row = { li, details, status, count, time, checks };
    rows.set(plan.key, row);
    return li;
  }

  function setRowStatus(row, status) {
    row.li.dataset.status = status;
    row.status.className = `badge badge-${status}`;
    row.status.textContent = STATUS_TEXT[status];
  }

  function fillRow(site) {
    const row = rows.get(site.key);
    if (!row) return;
    const status = siteStatus(site);
    setRowStatus(row, status);
    const passed = site.checks.filter((c) => c.status === "pass").length;
    row.count.textContent = `${passed}/${site.checks.length} passed`;
    row.time.textContent = formatDuration(site.durationMs);
    row.checks.replaceChildren(...site.checks.map((check) =>
      h("li", { className: `check check-${check.status}`, dataset: { check: check.id } }, [
        h("span", { className: `mark mark-${check.status}`, text: CHECK_TEXT[check.status] }),
        h("span", { className: "check-label", text: check.label }),
        h("span", { className: "check-time", text: check.status === "skip" ? "" : formatDuration(check.durationMs) }),
        h("span", { className: "check-detail", text: check.detail }),
      ])));
    if (status === "fail") row.details.open = true;
  }

  function applyOnlyFailures() {
    for (const row of rows.values()) row.li.hidden = els.only.checked && row.li.dataset.status !== "fail";
  }

  async function run() {
    controller = new AbortController();
    try {
      await runChecks(controller.signal);
    } catch (error) {
      setSummary("error", "The run stopped with an error.", error?.message ?? String(error));
    } finally {
      setRunning(false);
      controller = null;
    }
  }

  async function runChecks(signal) {
    const concurrency = choice(els.concurrency, CONCURRENCY, 4);
    const timeoutMs = choice(els.timeout, TIMEOUTS, 5000);
    setRunning(true);
    rows.clear();
    els.results.replaceChildren();
    els.copyStatus.textContent = "";
    els.onlyWrap.hidden = true;
    els.reportText.textContent = "";
    lastReport = "";
    setSummary("running", "Loading the manifest…");
    const startedAt = new Date();
    const t0 = performance.now();

    const manifest = await loadManifest(manifestUrl, { signal });
    if (signal.aborted) {
      setSummary("cancelled", "Cancelled.", "The manifest was not loaded.");
      return;
    }
    if (!manifest.ok) {
      setSummary("error", "Could not load the manifest.", manifest.error);
      return;
    }

    const plans = planSites(manifest, rootUrl);
    els.results.replaceChildren(...plans.map(rowFor));
    let settled = 0;
    els.progress.hidden = false;
    els.bar.max = Math.max(1, plans.length);
    els.bar.value = 0;
    const progress = () => {
      els.bar.value = settled;
      els.progressText.textContent = `${settled} of ${plans.length} site${plans.length === 1 ? "" : "s"} checked`;
    };
    progress();
    setSummary("running", "Running…", `${plans.length} site${plans.length === 1 ? "" : "s"}, ${concurrency} at a time, ${formatDuration(timeoutMs)} timeout each.`);

    const sites = await runSelfTest(plans, {
      fetchPage: (url, jobSignal) => fetchText(url, { signal: jobSignal, timeoutMs: timeoutMs + 1000, maxBytes: MAX_PAGE_BYTES, accept: "text/html" }),
      parse,
      dashboardUrl,
      concurrency,
      timeoutMs,
      signal,
      onStart: (plan) => {
        const row = rows.get(plan.key);
        if (row) setRowStatus(row, "running");
      },
      onSite: (site) => {
        settled += 1;
        fillRow(site);
        progress();
      },
    });
    for (const site of sites) fillRow(site);
    settled = plans.length;
    progress();

    const durationMs = performance.now() - t0;
    const summary = summarize(sites);
    const titles = { pass: "All checks passed.", fail: "Some checks failed.", cancelled: "Cancelled.", empty: "Nothing to check." };
    setSummary(summary.verdict, titles[summary.verdict], `${summaryLine(summary)} · ${formatDuration(durationMs)}`);
    lastReport = formatReport({ sites, startedAt, durationMs, baseUrl: rootUrl, concurrency, timeoutMs });
    els.reportText.textContent = lastReport;
    els.copy.disabled = false;
    els.onlyWrap.hidden = sites.length === 0;
    applyOnlyFailures();
  }

  els.run.addEventListener("click", () => {
    if (!controller) run();
  });
  els.cancel.addEventListener("click", () => controller?.abort());
  els.only.addEventListener("change", applyOnlyFailures);
  els.copy.addEventListener("click", async () => {
    if (!lastReport) return;
    if (await copyText(lastReport)) {
      els.copyStatus.textContent = "Report copied to the clipboard.";
    } else {
      els.copyStatus.textContent = "Could not copy automatically. The report is shown below: select it and copy it.";
      els.report.open = true;
      els.reportText.focus();
    }
  });

  return { checks: CHECKS.length };
}
