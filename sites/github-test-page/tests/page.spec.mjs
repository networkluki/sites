// End-to-end tests for the page. The manifest and every page the runner
// fetches are mocked with page.route; nothing reaches the real network.
import { expect, test } from "@playwright/test";
import { DOCUMENT_CHECKS } from "../checks.js";
import { BACK, DASHBOARD_URL, FIXTURES, PAGE_URL, page as makePage } from "./fixtures.mjs";
import { parseHTML } from "./mini-dom.mjs";

const URL_PATH = "/sites/github-test-page/";

const site = (slug, over = {}) => ({
  slug,
  path: `sites/${slug}/`,
  title: slug[0].toUpperCase() + slug.slice(1),
  description: `The ${slug} site.`,
  status: "done",
  tags: [],
  created: "2026-12-13",
  ...over,
});

const LIST = [
  site("alpha", { title: "Alpha canvas game", status: "done", tags: ["canvas", "game"] }),
  site("beta", { title: "Beta grid", description: "CSS grid layout practice.", status: "wip", tags: ["css", "layout"] }),
  site("gamma", { title: "Gamma", status: "done", tags: ["canvas", "css"] }),
  site("delta", { title: "Delta", status: "idea", tags: [] }),
  site("epsilon", { title: "Epsilon", status: "archived", tags: ["css"] }),
];

function watchConsole(page) {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

async function blockExternal(page) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => route.abort());
}

async function mockManifest(page, data, { status = 200, raw } = {}) {
  const requests = [];
  await page.route("**/sites/manifest.json", (route) => {
    requests.push(route.request().url());
    return route.fulfill({ status, contentType: "application/json", body: raw ?? JSON.stringify(data) });
  });
  return requests;
}

async function mockPages(page, pages) {
  const requests = [];
  for (const [slug, spec] of Object.entries(pages)) {
    await page.route(`**/sites/${slug}/`, async (route) => {
      requests.push(slug);
      if (spec === "hang") return; // never answer
      if (spec.delay) await new Promise((resolve) => setTimeout(resolve, spec.delay));
      await route.fulfill({ status: spec.status ?? 200, contentType: spec.contentType ?? "text/html; charset=utf-8", body: spec.body ?? makePage() });
    });
  }
  return requests;
}

async function open(page, manifest = { version: 1, sites: LIST }) {
  await blockExternal(page);
  const requests = await mockManifest(page, manifest);
  await page.goto(URL_PATH);
  return requests;
}

async function runChecks(page, { concurrency, timeout } = {}) {
  if (concurrency) await page.getByLabel("Parallel requests").selectOption(String(concurrency));
  if (timeout) await page.getByLabel("Timeout per page").selectOption(String(timeout));
  await page.getByRole("button", { name: "Run checks" }).click();
}

const row = (page, key) => page.locator(`#results .result[data-key="${key}"]`);
const checkRow = (page, key, id) => row(page, key).locator(`.check[data-check="${id}"]`);

test.describe("page", () => {
  test("loads without console problems and has the four sections", async ({ page }) => {
    const problems = watchConsole(page);
    await open(page);
    await expect(page).toHaveTitle("GitHub test page");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("GitHub test page");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("link", { name: "← Dashboard" })).toHaveAttribute("href", "../../");
    for (const name of ["How the repository is organised", "Live site list", "How we test", "Run checks"]) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    }
    await expect(page.locator("#stat-sites")).toHaveText("5");
    await expect(page.locator("#stat-layers")).toHaveText("5");
    await expect(page.locator("#stat-checks")).toHaveText("7");
    await expect(page.locator("#check-list li")).toHaveCount(7);
    expect(problems).toEqual([]);
  });

  test("the table of contents links to every section", async ({ page }) => {
    await open(page);
    const hrefs = await page.locator(".toc a").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    expect(hrefs).toEqual(["#overview", "#sites", "#testing", "#selftest"]);
    for (const href of hrefs) await expect(page.locator(href)).toHaveCount(1);
  });
});

test.describe("overview diagram", () => {
  test("draws ten parts and eleven arrows, with a text version", async ({ page }) => {
    await open(page);
    const svg = page.locator("#diagram-canvas svg");
    await expect(svg).toHaveAttribute("data-layout", "wide");
    await expect(svg).toHaveAttribute("role", "group");
    await expect(svg.locator(".node")).toHaveCount(10);
    await expect(svg.locator(".edge")).toHaveCount(11);
    await expect(page.locator("#connections li")).toHaveCount(11);
    await expect(page.locator("#connections")).toContainText("sites.py build collects every valid site.json into sites/manifest.json.");
    await expect(page.getByRole("button", { name: /^scripts\/sites\.py:/ })).toBeVisible();
    await expect(svg.locator(".edges")).toHaveAttribute("aria-hidden", "true");
  });

  test("selecting a part shows its details and highlights its arrows", async ({ page }) => {
    await open(page);
    const cli = page.getByRole("button", { name: /^scripts\/sites\.py:/ });
    await cli.click();
    await expect(cli).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#node-detail-title")).toHaveText("scripts/sites.py");
    await expect(page.locator("#node-detail-text")).toContainText("standard library only");
    await expect(page.locator("#node-detail-paths")).toHaveText("scripts/sites.py");
    await expect(page.locator("#node-detail-links li")).toHaveCount(5);
    await expect(page.locator("#node-detail-links")).toContainText("The Makefile wraps the CLI");
    await expect(page.locator(".edge.on")).toHaveCount(5);
    await expect(page.locator("#diagram-canvas svg")).toHaveClass(/has-selection/);
    await expect(page.locator('.node[data-node="readme"]')).not.toHaveClass(/near|selected/);
    await expect(page.locator('.node[data-node="makefile"]')).toHaveClass(/near/);

    await cli.click();
    await expect(cli).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#node-detail-title")).toHaveText("Select a part");
    await expect(page.locator(".edge.on")).toHaveCount(0);
  });

  test("works with the keyboard: Tab, Enter, Space and Escape", async ({ page }) => {
    await open(page);
    const nodes = page.locator("#diagram-canvas .node");
    await nodes.first().focus();
    await expect(nodes.first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#node-detail-title")).toHaveText("README.md");
    await page.keyboard.press("Tab");
    await expect(nodes.nth(1)).toBeFocused();
    await page.keyboard.press(" ");
    await expect(page.locator("#node-detail-title")).toHaveText("templates/basic/");
    await expect(page.locator("#node-detail-paths li")).toHaveCount(3);
    await page.keyboard.press("Escape");
    await expect(page.locator("#node-detail-title")).toHaveText("Select a part");
    // Space and Enter must not also scroll or activate anything else.
    await page.evaluate(() => window.addEventListener("keydown", (event) => { window.__prevented = event.defaultPrevented; }));
    await page.keyboard.press(" ");
    expect(await page.evaluate(() => window.__prevented)).toBe(true);
    await expect(page.locator("#node-detail-title")).toHaveText("templates/basic/");
  });

  test("switches to the narrow layout on a phone and back, keeping the selection", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript(() => {
      window.__errors = [];
      window.addEventListener("error", (event) => window.__errors.push(event.message));
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    const svg = page.locator("#diagram-canvas svg");
    await expect(svg).toHaveAttribute("data-layout", "narrow");
    await expect(svg.locator(".edge-arc")).toHaveCount(6);
    await page.locator('.node[data-node="ci"]').click();
    await expect(page.locator("#node-detail-title")).toHaveText("CI workflow");
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(svg).toHaveCount(1);
    await expect(page.locator("#diagram-canvas svg")).toHaveAttribute("data-layout", "wide");
    await expect(page.locator('.node[data-node="ci"]')).toHaveAttribute("aria-pressed", "true");
    await page.setViewportSize({ width: 700, height: 800 });
    await expect(page.locator("#diagram-canvas svg")).toHaveAttribute("data-layout", "narrow");
    expect(await page.evaluate(() => window.__errors)).toEqual([]);
    expect(problems).toEqual([]);
  });
});

test.describe("live site list", () => {
  test("renders every site from the mocked manifest with counts", async ({ page }) => {
    const requests = await open(page);
    await expect(page.locator("#site-list .site-card")).toHaveCount(5);
    expect(requests).toHaveLength(1);
    expect(new URL(requests[0]).pathname).toBe("/sites/manifest.json");
    const card = page.locator('.site-card[data-slug="beta"]');
    await expect(card.getByRole("link", { name: "Beta grid" })).toHaveAttribute("href", /\/sites\/beta\/$/);
    await expect(card.locator(".badge")).toHaveText("In progress");
    await expect(card.locator(".site-desc")).toHaveText("CSS grid layout practice.");
    await expect(card.locator(".tag")).toHaveText(["#css", "#layout"]);
    await expect(page.locator("#status-counts")).toHaveText(/Total\s*5\s*Idea\s*1\s*In progress\s*1\s*Done\s*2\s*Archived\s*1/);
    await expect(page.locator("#tag-cloud .tag")).toHaveText(["#css 3", "#canvas 2", "#game 1", "#layout 1"]);
    await expect(page.locator("#tag-total")).toHaveText("(4 different)");
    await expect(page.locator("#site-count")).toHaveText("5 sites");
    await expect(page.locator("#sites-invalid")).toBeHidden();
  });

  test("manifest text is shown as text, never as HTML", async ({ page }) => {
    await open(page, {
      version: 1,
      sites: [site("xss", { title: '<img src=x onerror="window.__xss=1">', description: "<b>bold</b> <script>window.__xss=2</script>" })],
    });
    const card = page.locator('.site-card[data-slug="xss"]');
    await expect(card.locator(".site-title")).toHaveText('<img src=x onerror="window.__xss=1">');
    await expect(card.locator(".site-desc")).toHaveText("<b>bold</b> <script>window.__xss=2</script>");
    await expect(page.locator("#site-list img, #site-list b, #site-list script")).toHaveCount(0);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test("invalid entries are skipped and named", async ({ page }) => {
    await open(page, { version: 1, sites: [site("alpha"), site("bad-one", { status: "finished" }), "junk", site("gamma")] });
    await expect(page.locator("#site-list .site-card")).toHaveCount(2);
    await expect(page.locator("#sites-invalid")).toHaveText("2 manifest entries were skipped as invalid: bad-one, entry 3. The checks below list the reasons.");
  });

  test("search, status and tag filters, tag buttons and clear", async ({ page }) => {
    await open(page);
    const cards = page.locator("#site-list .site-card:visible");
    const count = page.locator("#site-count");

    await page.getByLabel("Search").fill("canvas");
    await expect(cards).toHaveCount(2);
    await expect(count).toHaveText("Showing 2 of 5 sites");
    await page.getByLabel("Search").fill("CANVAS game");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toHaveAttribute("data-slug", "alpha");
    await page.getByLabel("Search").press("Escape");
    await expect(page.getByLabel("Search")).toHaveValue("");
    await expect(cards).toHaveCount(5);

    await page.getByLabel("Status").selectOption("done");
    await expect(cards).toHaveCount(2);
    await expect(page.getByLabel("Status").locator("option:checked")).toHaveText("Done (2)");
    await page.getByRole("combobox", { name: /^Tag/ }).selectOption("css");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toHaveAttribute("data-slug", "gamma");

    await page.getByLabel("Search").fill("nothing like this");
    await expect(cards).toHaveCount(0);
    await expect(count).toHaveText("No sites match the filters (of 5).");

    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(cards).toHaveCount(5);
    await expect(page.getByLabel("Status")).toHaveValue("all");
    await expect(page.getByRole("combobox", { name: /^Tag/ })).toHaveValue("");
    await expect(page.getByLabel("Search")).toBeFocused();
    await expect(page.getByRole("button", { name: "Clear filters" })).toBeDisabled();

    // A tag on a card and a tag in the cloud set the tag filter.
    await page.locator('.site-card[data-slug="beta"]').getByRole("button", { name: "Filter by tag layout" }).click();
    await expect(page.getByRole("combobox", { name: /^Tag/ })).toHaveValue("layout");
    await expect(cards).toHaveCount(1);
    await page.locator("#tag-cloud").getByRole("button", { name: /Filter by tag canvas/ }).click();
    await expect(page.getByRole("combobox", { name: /^Tag/ })).toHaveValue("canvas");
    await expect(cards).toHaveCount(2);
  });

  test("an empty manifest says so", async ({ page }) => {
    await open(page, { version: 1, sites: [] });
    await expect(page.locator("#site-count")).toHaveText("The manifest lists no sites.");
  });

  test("a failed manifest request shows a friendly error and can be retried", async ({ page }) => {
    const problems = watchConsole(page);
    await blockExternal(page);
    let fail = true;
    await page.route("**/sites/manifest.json", (route) =>
      fail ? route.fulfill({ status: 500, body: "boom" }) : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: 1, sites: LIST }) }));
    await page.goto(URL_PATH);
    await expect(page.locator("#sites-error")).toBeVisible();
    await expect(page.locator("#sites-error-text")).toHaveText("The server answered HTTP 500.");
    await expect(page.locator("#sites-body")).toBeHidden();
    await expect(page.locator("#stat-sites")).toHaveText("–");
    fail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("#sites-error")).toBeHidden();
    await expect(page.locator("#site-list .site-card")).toHaveCount(5);
    await expect(page.locator("#stat-sites")).toHaveText("5");
    // The 500 shows up as a failed resource in the console; nothing else may.
    expect(problems.filter((p) => !p.includes("500"))).toEqual([]);
  });

  test("malformed JSON and a wrong shape are rejected", async ({ page }) => {
    await blockExternal(page);
    await mockManifest(page, null, { raw: "<!doctype html><p>not json" });
    await page.goto(URL_PATH);
    await expect(page.locator("#sites-error-text")).toHaveText("The manifest is invalid: the manifest is not valid JSON.");
    await page.unroute("**/sites/manifest.json");
    await mockManifest(page, { version: 2, sites: LIST });
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator("#sites-error-text")).toHaveText("The manifest is invalid: unsupported manifest version 2 (expected 1).");
  });

  test("a network failure is reported", async ({ page }) => {
    await blockExternal(page);
    await page.route("**/sites/manifest.json", (route) => route.abort("connectionrefused"));
    await page.goto(URL_PATH);
    await expect(page.locator("#sites-error-text")).toHaveText("Could not reach the server.");
  });

  test("a manifest that never arrives times out after 8 s (fake clock)", async ({ page }) => {
    await blockExternal(page);
    await page.clock.install();
    await page.route("**/sites/manifest.json", () => {}); // never answers
    await page.goto(URL_PATH);
    await expect(page.locator("#sites-loading")).toBeVisible();
    await page.clock.runFor(7900);
    await expect(page.locator("#sites-error")).toBeHidden();
    await page.clock.runFor(200);
    await expect(page.locator("#sites-error-text")).toHaveText("The request timed out after 8 s.");
  });
});

test.describe("how we test", () => {
  test("the pyramid shows each layer's command and what it catches", async ({ page }) => {
    await open(page);
    const layers = page.locator("#pyramid button");
    await expect(layers).toHaveCount(5);
    await expect(page.locator("#pyramid .layer-name")).toHaveText(["End-to-end tests", "Smoke test", "Per-site unit tests", "CLI unit tests", "Static checks"]);
    await expect(page.locator("#layer-detail h3")).toHaveText("Static checks");
    await expect(page.locator("#layer-detail code").first()).toHaveText("make check");

    await page.getByRole("button", { name: /Smoke test/ }).click();
    await expect(page.getByRole("button", { name: /Smoke test/ })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#layer-detail h3")).toHaveText("Smoke test");
    await expect(page.locator("#layer-detail .command code")).toHaveText(["node tests/smoke.mjs", "node tests/smoke.mjs <slug>"]);
    await expect(page.locator("#layer-detail")).toContainText("Console errors, uncaught exceptions, failed requests and HTTP errors");

    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#layer-detail h3")).toHaveText("Per-site unit tests");
    await expect(page.getByRole("button", { name: /Per-site unit tests/ })).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect(page.locator("#layer-detail h3")).toHaveText("End-to-end tests");
    await page.keyboard.press("ArrowUp");
    await expect(page.locator("#layer-detail h3")).toHaveText("Static checks");
  });

  test("CI card and lessons", async ({ page }) => {
    await open(page);
    await expect(page.locator("#ci-card")).toContainText(".github/workflows/sites.yml");
    await expect(page.locator("#ci-card .command code")).toHaveText([
      "python3 -m unittest discover -s tests",
      "python3 scripts/sites.py check",
      "npm ci --no-audit --no-fund",
      "npx playwright install --with-deps chromium",
      "npm run smoke",
      "npm ci --no-audit --no-fund",
      "npx playwright install --with-deps chromium",
      'npm run e2e -- --shard="$SHARD/$SHARDS"',
    ]);
    await expect(page.locator("#ci-card .jobs > li > strong")).toHaveText(["Unit tests and static checks", "Smoke test", "End-to-end tests (1/3, 2/3, 3/3)"]);
    await expect(page.locator("#ci-card")).toContainText("one per shard");
    await expect(page.locator("#ci-card")).toContainText("2 workers");
    await expect(page.locator("#lessons h4")).toHaveText([
      "A test must fail without the code it protects",
      "Mock the network with page.route",
      "The CI runner has wider fonts",
      "Timing-sensitive tests break under load",
      "Static checks catch the boring mistakes first",
    ]);
    await expect(page.locator("#make-test-runs")).toHaveText("unit, check, smoke and e2e, in that order");
  });

  test("a command can be copied", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await page.locator("#layer-detail").getByRole("button", { name: "Copy command: python3 scripts/sites.py check", exact: true }).click();
    await expect(page.locator("#layer-detail .copy-status").first()).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("python3 scripts/sites.py check");
  });
});

test.describe("run checks", () => {
  test("mocked pages: passing, failing, HTTP 500, a timeout and an invalid entry", async ({ page }) => {
    const problems = watchConsole(page);
    await open(page, {
      version: 1,
      sites: [site("alpha"), site("beta"), site("gamma"), site("delta"), site("zeta", { status: "finished" }), site("epsilon")],
    });
    await mockPages(page, {
      alpha: { body: makePage() },
      beta: { body: makePage({ csp: "", html: "<html>" }) },
      gamma: { status: 500, body: "Internal Server Error" },
      delta: "hang",
      epsilon: { body: makePage({ title: "<title>Epsilon</title>" }) },
    });
    await runChecks(page, { concurrency: 2, timeout: 1000 });
    await expect(page.locator("#summary")).toContainText("Some checks failed.", { timeout: 10_000 });
    await expect(page.locator("#summary")).toContainText("2 of 6 sites passed");
    await expect(page.locator("#progress-text")).toHaveText("6 of 6 sites checked");
    await expect(page.locator("#progress-bar")).toHaveAttribute("value", "6");

    await expect(row(page, "alpha").locator(".badge")).toHaveText("Pass");
    await expect(row(page, "alpha").locator(".result-count")).toHaveText("7/7 passed");
    await expect(row(page, "alpha").locator(".check .mark")).toHaveText(["PASS", "PASS", "PASS", "PASS", "PASS", "PASS", "PASS"]);
    for (const time of await row(page, "alpha").locator(".check-time").allTextContents()) expect(time).toMatch(/^(<1|\d+) ms$|^\d+\.\d s$/);

    await expect(row(page, "beta").locator(".badge")).toHaveText("Fail");
    await expect(row(page, "beta").locator("details")).toHaveAttribute("open", "");
    await expect(checkRow(page, "beta", "csp").locator(".mark")).toHaveText("FAIL");
    await expect(checkRow(page, "beta", "csp").locator(".check-detail")).toHaveText('no <meta http-equiv="Content-Security-Policy">');
    await expect(checkRow(page, "beta", "lang").locator(".check-detail")).toHaveText("<html> has no lang attribute");
    await expect(checkRow(page, "beta", "title").locator(".mark")).toHaveText("PASS");

    await expect(checkRow(page, "gamma", "http").locator(".check-detail")).toHaveText("HTTP 500");
    await expect(checkRow(page, "gamma", "csp").locator(".mark")).toHaveText("SKIP");
    await expect(checkRow(page, "gamma", "csp").locator(".check-detail")).toHaveText("not checked: the page did not load");

    await expect(checkRow(page, "delta", "http").locator(".check-detail")).toHaveText("timed out after 1000 ms");
    await expect(row(page, "delta").locator(".result-time")).toHaveText(/^1\.\d s$/);

    await expect(row(page, "#4").locator(".result-name")).toContainText("zeta");
    await expect(checkRow(page, "#4", "manifest").locator(".check-detail")).toContainText("'status' must be one of");
    await expect(row(page, "#4")).toContainText("No page URL: the manifest entry is invalid.");

    await expect(row(page, "epsilon").locator(".badge")).toHaveText("Pass");
    await expect(page.locator("#report-text")).toContainText("Failures (5):");
    await expect(page.getByRole("button", { name: "Copy report" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Run checks" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Cancel" })).toBeDisabled();

    await page.getByLabel("Show only failing sites").check();
    await expect(page.locator("#results .result:visible")).toHaveCount(4);
    await page.getByLabel("Show only failing sites").uncheck();
    await expect(page.locator("#results .result:visible")).toHaveCount(6);
    // The 500 and the aborted request are logged by the browser; nothing else may be.
    expect(problems.filter((p) => !/500|aborted|ERR_/.test(p))).toEqual([]);
  });

  test("never more requests in flight than the chosen limit", async ({ page }) => {
    const slugs = ["a1", "a2", "a3", "a4", "a5", "a6", "a7"];
    await open(page, { version: 1, sites: slugs.map((s) => site(s)) });
    let inFlight = 0;
    let max = 0;
    for (const slug of slugs) {
      await page.route(`**/sites/${slug}/`, async (route) => {
        inFlight += 1;
        max = Math.max(max, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 150));
        inFlight -= 1;
        await route.fulfill({ status: 200, contentType: "text/html", body: makePage() });
      });
    }
    await runChecks(page, { concurrency: 2, timeout: 5000 });
    await expect(page.locator("#summary")).toContainText("All checks passed.", { timeout: 10_000 });
    expect(max).toBe(2);
  });

  test("cancel stops the run, and a new run works afterwards", async ({ page }) => {
    await open(page, { version: 1, sites: [site("alpha"), site("beta"), site("gamma")] });
    await mockPages(page, { alpha: "hang", beta: "hang", gamma: "hang" });
    await runChecks(page, { concurrency: 1, timeout: 10000 });
    await expect(row(page, "alpha").locator(".badge")).toHaveText("Running");
    await expect(row(page, "beta").locator(".badge")).toHaveText("Queued");
    await expect(page.getByRole("button", { name: "Run checks" })).toBeDisabled();
    await expect(page.getByLabel("Parallel requests")).toBeDisabled();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator("#summary")).toContainText("Cancelled.");
    await expect(page.locator("#results .badge")).toHaveText(["Cancelled", "Cancelled", "Cancelled"]);
    await expect(checkRow(page, "beta", "http").locator(".check-detail")).toHaveText("cancelled");
    await expect(page.getByRole("button", { name: "Run checks" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await expect(page.locator("#report-text")).toContainText("Result:   CANCELLED");

    await page.unrouteAll({ behavior: "ignoreErrors" });
    await blockExternal(page);
    await mockManifest(page, { version: 1, sites: [site("alpha"), site("beta"), site("gamma")] });
    await mockPages(page, { alpha: {}, beta: {}, gamma: {} });
    await runChecks(page);
    await expect(page.locator("#summary")).toContainText("All checks passed.");
    await expect(page.locator("#results .badge")).toHaveText(["Pass", "Pass", "Pass"]);
  });

  test("copy report puts the plain-text report on the clipboard", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, { version: 1, sites: [site("alpha"), site("beta")] });
    await mockPages(page, { alpha: {}, beta: { body: makePage({ viewport: "" }) } });
    await expect(page.getByRole("button", { name: "Copy report" })).toBeDisabled();
    await runChecks(page);
    await expect(page.locator("#summary")).toContainText("Some checks failed.");
    await page.getByRole("button", { name: "Copy report" }).click();
    await expect(page.locator("#copy-status")).toHaveText("Report copied to the clipboard.");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(await page.locator("#report-text").textContent());
    expect(copied.split("\n")[0]).toBe("GitHub test page: self-test report");
    expect(copied).toContain("Result:   FAIL (1 of 2 sites passed · 13 of 14 checks passed, 1 failed)");
    expect(copied).toContain('  - beta: Viewport meta tag: no <meta name="viewport">');
    expect(copied).toMatch(/^PASS {6}alpha {2}http:\/\/127\.0\.0\.1:\d+\/sites\/alpha\/ {2}/m);
    expect(copied).not.toContain("<span");
  });

  test("if the clipboard refuses, the report is shown for copying by hand", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("denied")) } });
    });
    await open(page, { version: 1, sites: [site("alpha")] });
    await mockPages(page, { alpha: {} });
    await runChecks(page);
    await expect(page.locator("#summary")).toContainText("All checks passed.");
    await page.getByRole("button", { name: "Copy report" }).click();
    await expect(page.locator("#copy-status")).toHaveText("Could not copy automatically. The report is shown below: select it and copy it.");
    await expect(page.locator("#report")).toHaveAttribute("open", "");
    await expect(page.locator("#report-text")).toBeFocused();
  });

  test("a manifest failure stops the run with a message", async ({ page }) => {
    await open(page);
    await page.unroute("**/sites/manifest.json");
    await page.route("**/sites/manifest.json", (route) => route.fulfill({ status: 404, body: "missing" }));
    await runChecks(page);
    await expect(page.locator("#summary")).toHaveText("Could not load the manifest. The server answered HTTP 404.");
    await expect(page.locator("#results .result")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Run checks" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Copy report" })).toBeDisabled();
  });

  test("fetched HTML is parsed, never executed or loaded into this page", async ({ page }) => {
    await open(page, { version: 1, sites: [site("evil")] });
    const loaded = [];
    for (const path of ["**/evil.js", "**/evil.css", "**/pixel.gif", "**/frame.html", "**/obj.bin"]) {
      await page.route(path, (route) => {
        loaded.push(route.request().url());
        return route.fulfill({ status: 200, contentType: "text/javascript", body: "window.__pwned = 'external';" });
      });
    }
    await mockPages(page, {
      evil: {
        body: makePage({
          afterTitle: `<script>window.__pwned = "inline";</script>\n<script src="/sites/github-test-page/evil.js"></script>\n<link rel="stylesheet" href="/evil.css">`,
          body: `${BACK}<img src="/pixel.gif" onerror="window.__pwned='onerror'"><iframe src="/frame.html"></iframe><object data="/obj.bin"></object><div id="injected-marker">injected</div>`,
        }),
      },
    });
    await runChecks(page);
    await expect(page.locator("#summary")).toContainText("All checks passed.");
    await expect(row(page, "evil").locator(".result-count")).toHaveText("7/7 passed");
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
    await expect(page.locator("#injected-marker")).toHaveCount(0);
    await expect(page.getByText("injected", { exact: true })).toHaveCount(0);
    expect(loaded).toEqual([]);
  });

  test("check functions agree with the browser's DOMParser on every fixture", async ({ page }) => {
    await open(page);
    const fixtures = FIXTURES.map((f) => ({ name: f.name, html: f.html }));
    const browser = await page.evaluate(async ({ fixtures, ctx }) => {
      const { DOCUMENT_CHECKS } = await import(new URL("checks.js", window.location.href).href);
      return fixtures.map((f) => {
        const doc = new DOMParser().parseFromString(f.html, "text/html");
        return [f.name, Object.fromEntries(DOCUMENT_CHECKS.map(([id, fn]) => [id, fn(doc, ctx)]))];
      });
    }, { fixtures, ctx: { pageUrl: PAGE_URL, dashboardUrl: DASHBOARD_URL } });
    const node = FIXTURES.map((f) => [f.name, Object.fromEntries(DOCUMENT_CHECKS.map(([id, fn]) => [id, fn(parseHTML(f.html), { pageUrl: PAGE_URL, dashboardUrl: DASHBOARD_URL })]))]);
    expect(browser).toEqual(node);
    // And the browser agrees with the expectations written in the fixtures.
    for (const [name, results] of browser) {
      const fixture = FIXTURES.find((f) => f.name === name);
      expect(Object.fromEntries(Object.entries(results).map(([id, r]) => [id, r.pass])), name).toEqual(fixture.expect);
    }
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  });
});

test.describe("theme", () => {
  test("light and dark can be chosen and are remembered", async ({ page }) => {
    await open(page);
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /./);
    await page.getByRole("radio", { name: "Dark" }).check();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => localStorage.getItem("sites.github-test-page.theme"))).toBe("dark");
    const dark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(dark).toBe("rgb(13, 17, 23)");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator('#theme input[value="dark"]')).toBeChecked();
    await page.getByRole("radio", { name: "Auto" }).check();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /./);
    expect(await page.evaluate(() => localStorage.getItem("sites.github-test-page.theme"))).toBeNull();
  });

  test("follows the system scheme in auto mode", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(13, 17, 23)");
    await page.getByRole("radio", { name: "Light" }).check();
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(246, 248, 250)");
  });

  test("a corrupt stored value or broken storage falls back to auto", async ({ page }) => {
    const problems = watchConsole(page);
    await page.addInitScript(() => localStorage.setItem("sites.github-test-page.theme", "<script>"));
    await open(page);
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /./);
    await expect(page.locator('#theme input[value="auto"]')).toBeChecked();

    const other = await page.context().newPage();
    await other.addInitScript(() => {
      Storage.prototype.getItem = () => { throw new DOMException("denied", "SecurityError"); };
      Storage.prototype.setItem = () => { throw new DOMException("denied", "SecurityError"); };
    });
    await blockExternal(other);
    await mockManifest(other, { version: 1, sites: LIST });
    await other.goto(URL_PATH);
    await expect(other.locator("#site-list .site-card")).toHaveCount(5);
    await other.getByRole("radio", { name: "Dark" }).check();
    await expect(other.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(problems).toEqual([]);
  });
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("no smooth scrolling or transitions", async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
    expect(await page.evaluate(() => getComputedStyle(document.querySelector(".node-box")).transitionDuration)).toBe("0s");
  });

  test("smooth scrolling is used otherwise", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "no-preference" });
    const page = await context.newPage();
    await open(page);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("smooth");
    await context.close();
  });
});

for (const width of [360, 320]) {
  test.describe(`${width} px wide`, () => {
    test.use({ viewport: { width, height: 740 } });

    test("no horizontal scrolling in any section, before and after a run", async ({ page }) => {
      const long = "a-very-long-unbroken-slug-that-goes-on-and-on-x";
      await open(page, {
        version: 1,
        sites: [
          site(long, { title: "An extraordinarily long site title without many breaks to wrap at all", tags: ["accessibility", "documentation", "performance"] }),
          site("beta"),
          site("gamma"),
        ],
      });
      await mockPages(page, {
        [long]: { body: makePage({ viewport: `<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">` }) },
        beta: { status: 500 },
        gamma: {},
      });
      const measure = () => page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const offenders = [];
        for (const el of document.querySelectorAll("body *")) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > vw + 0.5 && !el.closest("pre")) {
            offenders.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.classList.length ? `.${[...el.classList].join(".")}` : ""} (right ${Math.round(r.right)})`);
          }
        }
        return { overflow: document.documentElement.scrollWidth - window.innerWidth, offenders: offenders.slice(0, 8) };
      });

      await expect(page.locator("#diagram-canvas svg")).toHaveAttribute("data-layout", "narrow");
      await page.locator('.node[data-node="cli"]').click();
      for (const id of ["overview", "sites", "testing", "selftest"]) {
        await page.locator(`#${id}`).scrollIntoViewIfNeeded();
        const { overflow, offenders } = await measure();
        expect(overflow, `${id}: ${offenders.join("; ") || "no element found"}`).toBeLessThanOrEqual(0);
      }

      await runChecks(page);
      await expect(page.locator("#summary")).toContainText("Some checks failed.");
      await page.locator("#report summary").click();
      const { overflow, offenders } = await measure();
      expect(overflow, offenders.join("; ") || "no element found").toBeLessThanOrEqual(0);
      const svg = await page.locator("#diagram-canvas svg").boundingBox();
      expect(svg.x + svg.width).toBeLessThanOrEqual(width);
    });

    test("controls stay reachable and readable", async ({ page }) => {
      await open(page);
      for (const name of ["Run checks", "Cancel", "Copy report"]) {
        const box = await page.getByRole("button", { name }).boundingBox();
        expect(box.x + box.width, name).toBeLessThanOrEqual(width);
        expect(box.height, name).toBeGreaterThanOrEqual(24);
      }
      const fontSize = await page.locator('.node[data-node="cli"] .node-label').evaluate((el) => el.getBoundingClientRect().height);
      expect(fontSize).toBeGreaterThanOrEqual(10);
    });
  });
}
