// Summary and plain-text report of a self-test run. Pure module.

import { siteStatus } from "./selftest.js";

/** Counts of sites and checks, and an overall verdict. */
export function summarize(sites) {
  const summary = {
    sites: { total: sites.length, pass: 0, fail: 0, cancelled: 0 },
    checks: { total: 0, pass: 0, fail: 0, skip: 0 },
    verdict: "empty",
  };
  for (const site of sites) {
    summary.sites[siteStatus(site)] += 1;
    for (const check of site.checks) {
      summary.checks.total += 1;
      summary.checks[check.status] += 1;
    }
  }
  if (summary.sites.total === 0) summary.verdict = "empty";
  else if (summary.sites.fail > 0) summary.verdict = "fail";
  else if (summary.sites.cancelled > 0) summary.verdict = "cancelled";
  else summary.verdict = "pass";
  return summary;
}

/** "<1 ms", "12 ms", "1.2 s"; "–" for anything that is not a duration. */
export function formatDuration(ms) {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return "–";
  if (ms < 1) return "<1 ms";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

/** One line of plain text: no control characters or line breaks, at most `max` characters. */
export function oneLine(value, max = 160) {
  const text = String(value ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Human summary line, e.g. "21 of 22 sites passed · 150 of 154 checks passed, 2 failed, 2 skipped". */
export function summaryLine(summary) {
  const { sites, checks } = summary;
  if (sites.total === 0) return "No sites to check.";
  const parts = [`${sites.pass} of ${plural(sites.total, "site")} passed`];
  if (sites.cancelled) parts[0] += `, ${sites.cancelled} cancelled`;
  let checkPart = `${checks.pass} of ${plural(checks.total, "check")} passed`;
  if (checks.fail) checkPart += `, ${checks.fail} failed`;
  if (checks.skip) checkPart += `, ${checks.skip} skipped`;
  return `${parts[0]} · ${checkPart}`;
}

const VERDICT = { pass: "PASS", fail: "FAIL", cancelled: "CANCELLED", empty: "NOTHING TO CHECK" };
const MARK = { pass: "pass", fail: "FAIL", skip: "skip" };

/**
 * Plain-text report for the clipboard.
 * `run` = { sites, startedAt (Date or ISO string), durationMs, baseUrl, concurrency, timeoutMs }.
 */
export function formatReport(run) {
  const sites = run.sites ?? [];
  const summary = summarize(sites);
  const started = run.startedAt instanceof Date ? run.startedAt.toISOString() : oneLine(run.startedAt ?? "", 40);
  const lines = [
    "GitHub test page: self-test report",
    `Started:  ${started}`,
    `Base URL: ${oneLine(run.baseUrl ?? "", 200)}`,
    `Settings: ${plural(run.concurrency ?? 0, "parallel request")}, ${formatDuration(run.timeoutMs)} timeout per page`,
    `Result:   ${VERDICT[summary.verdict]} (${summaryLine(summary)})`,
    `Duration: ${formatDuration(run.durationMs)}`,
  ];

  const failures = [];
  for (const site of sites) {
    for (const check of site.checks) {
      if (check.status === "fail") failures.push(`  - ${oneLine(site.slug, 60)}: ${check.label}: ${oneLine(check.detail)}`);
    }
  }
  if (failures.length) lines.push("", `Failures (${failures.length}):`, ...failures);

  const labelWidth = Math.max(0, ...sites.flatMap((s) => s.checks.map((c) => c.label.length)));
  for (const site of sites) {
    const status = siteStatus(site);
    const head = `${(status === "pass" ? "PASS" : status === "fail" ? "FAIL" : "CANCELLED").padEnd(9)} ${oneLine(site.slug, 60)}`;
    lines.push("", `${head}  ${site.url ? oneLine(site.url, 200) : "(no URL)"}  ${formatDuration(site.durationMs)}`);
    for (const check of site.checks) {
      const detail = oneLine(check.detail);
      const time = check.status === "skip" ? "" : formatDuration(check.durationMs);
      lines.push(`  ${MARK[check.status] ?? "?"}  ${check.label.padEnd(labelWidth)}  ${time.padStart(6)}${detail ? `  ${detail}` : ""}`);
    }
  }
  return `${lines.join("\n")}\n`;
}
