// Runs the in-browser checks once against the real sites served by the dev
// server (the real manifest, the real pages). Only hosts other than the local
// server are blocked. If a site fails, the report in the assertion message
// says which check and why.
import { expect, test } from "@playwright/test";

test("every real site in the manifest passes the in-browser checks", async ({ page, request }) => {
  test.setTimeout(90_000);
  const manifest = await (await request.get("/sites/manifest.json")).json();
  const slugs = manifest.sites.map((s) => s.slug);
  expect(slugs).toContain("github-test-page");

  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => route.abort());
  await page.goto("/sites/github-test-page/");
  await page.getByLabel("Parallel requests").selectOption("4");
  await page.getByLabel("Timeout per page").selectOption("10000");
  await page.getByRole("button", { name: "Run checks" }).click();
  await expect(page.getByRole("button", { name: "Run checks" })).toBeEnabled({ timeout: 80_000 });

  const report = await page.locator("#report-text").textContent();
  expect(report, "no report was written").toContain("GitHub test page: self-test report");
  await expect(page.locator("#results .result")).toHaveCount(slugs.length);
  const keys = await page.locator("#results .result").evaluateAll((rows) => rows.map((r) => r.dataset.key));
  expect(keys).toEqual(slugs);
  expect(await page.locator("#summary").textContent(), report).toContain("All checks passed.");
  expect(report).toContain(`Result:   PASS (${slugs.length} of ${slugs.length} sites passed · ${slugs.length * 7} of ${slugs.length * 7} checks passed)`);
  expect(problems).toEqual([]);
});
