// The page in a real browser: every lab by hand, the missions, language, address, storage, quiz,
// glossary, keyboard and the promise that nothing leaves the browser.
import { MISSIONS } from "../missions.js";
import { INDEX_IDS } from "../orders.js";
import { QUESTIONS } from "../quiz.js";
import { SOURCES } from "../sources.js";
import { LABS } from "../urlstate.js";
import { NS, chooseLab, expect, expectNoBrokenText, hashOf, open, stored, test } from "./helpers.mjs";

const text = (page, id) => page.locator(`#${id}`);
const solved = (page, id) => expect(page.locator(`[data-mission="${id}"]`)).toHaveClass(/done/);

test("the B+tree: put in, look up, take out, a range, and every step to look at", async ({ page }) => {
  await open(page);
  await expect(page.locator("#tree-facts [data-out=keys]")).toHaveText("12");
  await page.locator("#tree-insert").click();
  await expect(text(page, "tree-result")).toHaveText(/^42 is in the tree\. Read: \d pages?\. Written: \d pages?\.$/);
  await expect(page.locator("#tree-facts [data-out=keys]")).toHaveText("13");
  expect(await hashOf(page)).toBe("#s=tree&ops=i42");
  await page.locator("#tree-insert").click();
  await expect(text(page, "tree-result")).toContainText("already there");
  await page.locator("#tree-lookup").click();
  const steps = page.locator("#tree-steps li");
  const levels = Number(await page.locator("#tree-facts [data-out=levels]").textContent());
  await expect(steps).toHaveCount(levels + 1); // one page for each level, and the find
  await expect(page.locator("#tree-view .page.read")).toHaveCount(levels);
  await page.locator("#tree-back").click();
  await page.locator("#tree-back").click();
  await expect(page.locator("#tree-steps li[aria-current]")).toContainText("shows the way");
  await expect(page.locator("#tree-view .page.now")).toHaveCount(1);
  await page.locator("#tree-from").fill("80");
  await page.locator("#tree-to").fill("30"); // the wrong way round is understood
  await page.locator("#tree-range").click();
  await expect(text(page, "tree-result")).toContainText("Keys from 30 to 80: 7.");
  await page.locator("#tree-remove").click();
  await expect(text(page, "tree-result")).toContainText("42 is gone.");
  await page.locator("#tree-key").fill("0");
  await page.locator("#tree-insert").click();
  await expect(text(page, "tree-result")).toHaveText("Write a whole number from 1 to 9999.");
  await expect(page.locator("#tree-key")).toBeFocused();
  await page.locator("#tree-key").fill("7");
  await page.locator("#tree-key").press("Enter");
  await expect(text(page, "tree-result")).toContainText("7 is in the tree.");
  await expectNoBrokenText(page);
});

test("the B+tree: playing the steps, a wide tree, other start trees, and the sizes of real indexes", async ({ page }) => {
  await open(page);
  await page.locator("#tree-insert").click();
  await page.locator("#tree-play").click();
  await expect(page.locator("#tree-play")).toHaveText("Pause");
  await expect(page.locator("#tree-steps li").first()).toHaveClass("past"); // it moves on by itself
  await page.locator("#tree-play").click();
  await expect(page.locator("#tree-play")).toHaveText("Play");
  await page.locator("#tree-fan").fill("3");
  await expect(page.locator(".slider label").first()).toHaveText("Fan-out 3: at most 3 pages below a page, 2 keys in a leaf");
  await page.locator("#tree-fill").selectOption("random");
  await expect(page.locator("#tree-facts [data-out=keys]")).toHaveText("60");
  for (let i = 0; i < 3; i += 1) await page.locator("#tree-many").click();
  await expect(page.locator("#tree-facts [data-out=keys]")).toHaveText("90");
  await expect(page.locator("#tree-small")).toBeVisible();
  await solved(page, "tall");
  await expect(page.locator("#levels-answer")).toContainText("4 levels. A leaf holds 366 keys and a page above it 284 signposts");
  await page.locator("#levels-rows").selectOption("1000000");
  await expect(page.locator("#levels-answer")).toContainText("3 levels");
  await page.locator("#tree-fill").selectOption("empty");
  await expect(page.locator("#tree-facts [data-out=levels]")).toHaveText("1");
  await expectNoBrokenText(page);
});

test("the storage lab: rows in pages, deleting, VACUUM, a big text, and the buffer pool", async ({ page }) => {
  await open(page, { hash: "#s=pages" });
  await page.locator("#heap-add").click();
  await expect(text(page, "heap-result")).toContainText("The row got the address (0,9)");
  await page.locator("#heap-length").fill("16");
  await page.locator("#heap-add").click();
  await expect(text(page, "heap-result")).toContainText("8,000 bytes is too big for the page: it was cut into 5 pieces");
  await page.locator("#heap-half").click();
  await expect(text(page, "heap-result")).toHaveText("Rows marked as deleted: 5. The space is still taken.");
  await expect(page.locator("#heap-pages .part-row.dead")).toHaveCount(5);
  await page.locator("#heap-vacuum").click();
  await expect(text(page, "heap-result")).toContainText("VACUUM removed the dead rows (5)");
  await expect(page.locator("#heap-pages .part-row.dead")).toHaveCount(0);
  await page.locator("#heap-length").fill("12");
  await page.locator("#heap-add-ten").click();
  await page.locator("#heap-page-1").click();
  await expect(page.locator("#heap-page-1")).toBeFocused();
  await expect(page.locator("#heap-table caption")).toHaveText("Page 1");
  await page.locator("#pool-size").fill("30");
  await page.locator("#pool-one").click();
  await expect(text(page, "pool-result")).toContainText("Request 1. Page");
  await page.locator("#pool-all").click();
  await expect(text(page, "pool-rate")).toContainText("Hit rate 86.9%");
  await expect(page.locator("#pool-all")).toBeDisabled();
  await solved(page, "warm");
  await page.locator("#pool-policy").selectOption("lru");
  await page.locator("#pool-work").selectOption("scan");
  await page.locator("#pool-all").click();
  await expect(text(page, "pool-rate")).toContainText("Hit rate 0%: 0 found");
  expect(await hashOf(page)).toBe("#s=pages&pol=lru&mem=30&work=scan");
  await expect(page.locator("#keys-real tbody tr")).toHaveCount(3);
  await expectNoBrokenText(page);
});

test("the index lab: the plan changes with the indexes, and three real databases answer beside it", async ({ page }) => {
  await open(page, { hash: "#s=index" });
  await expect(text(page, "index-verdict")).toContainText("Cheapest: read the whole table.");
  await page.locator("#has-i_cust").check();
  await expect(text(page, "index-verdict")).toContainText("Cheapest: index i_cust, pages in order (bitmap).");
  await expect(page.locator("#index-real tbody tr")).toHaveCount(3);
  await expect(page.locator("#index-real tbody tr").first()).toContainText("Bitmap Heap Scan < Bitmap Index Scan i_cust");
  await expect(page.locator("#index-writes")).toContainText("Extra indexes: 1. A new row then has to change about 3 pages");
  await page.locator("#index-query").selectOption("covered");
  await page.locator("#has-i_cust_amount").check();
  await expect(page.locator("#index-plans li.best")).toHaveAttribute("data-plan", "only");
  await solved(page, "only");
  await page.locator("#index-none").click();
  await page.locator("#index-query").selectOption("paid");
  await page.locator("#has-i_status").check();
  await expect(text(page, "index-verdict")).toContainText("there are too many: 96% of the table");
  await solved(page, "refused");
  await page.locator("#index-query").selectOption("lower");
  await page.locator("#has-i_email").check();
  await expect(page.locator("#index-out")).toContainText("the condition is on lower(email)");
  await page.locator("#has-i_lower").check();
  await expect(page.locator("#index-plans li.best")).not.toHaveAttribute("data-plan", "seq");
  for (const id of INDEX_IDS) await page.locator(`#has-${id}`).check();
  await expect(page.locator("#index-create")).toContainText("WHERE status = 'open'");
  await expect(page.locator("#index-writes")).toContainText("8.2 times");
  await expectNoBrokenText(page);
});

test("transactions: step by hand, back again, the usual order, and a different level", async ({ page }) => {
  await open(page, { hash: "#s=txn" });
  for (const name of ["A", "A", "B", "B", "B", "A"]) await page.locator(`#next-${name}`).click();
  await expect(text(page, "txn-verdict")).toContainText("It happened. A got two different answers");
  expect(await hashOf(page)).toBe("#s=txn&o=AABBBA");
  await page.locator("#txn-back").click();
  await expect(text(page, "txn-verdict")).toHaveText("Nothing has gone wrong so far.");
  await expect(page.locator("#versions tbody tr")).toHaveCount(3);
  await page.locator("#txn-level").selectOption("rr");
  await expect(page.locator("#txn-back")).toBeDisabled();
  await page.locator("#txn-play").click();
  await expect(text(page, "txn-verdict")).toContainText("It did not happen.");
  await page.locator("#txn-scenario").selectOption("skew");
  await page.locator("#txn-play").click();
  await expect(text(page, "txn-verdict")).toHaveClass(/happened/);
  await solved(page, "skew");
  await page.locator("#txn-level").selectOption("ser");
  await page.locator("#txn-play").click();
  await expect(page.locator(".answer.error")).toContainText("error 40001");
  await expectNoBrokenText(page);
});

test("transactions: waiting, a deadlock, locks, and a story that only one database has", async ({ page }) => {
  await open(page, { hash: "#s=txn&sc=deadlock&db=my&lv=rr" });
  for (const name of ["A", "A", "B", "B", "A"]) await page.locator(`#next-${name}`).click();
  await expect(page.locator("#next-A")).toBeDisabled();
  await expect(page.locator("#next-B")).toBeFocused();
  await expect(page.locator("#locks li.waiting")).toContainText("A waits for: the row id 2 (exclusive)");
  await page.locator("#next-B").click();
  await expect(page.locator(".answer.error")).toContainText("error 1213");
  await solved(page, "deadlock");
  await page.locator("#txn-scenario").selectOption("bloat");
  await expect(page.locator("#txn-engine")).toHaveValue("pg");
  await expect(page.locator('#txn-engine option[value="my"]')).toHaveAttribute("disabled", "");
  await page.locator("#txn-play").click();
  await expect(page.locator(".answer.vacuum").first()).toContainText("old versions:");
  await expect(page.locator("#matrix table")).toHaveCount(3);
  await expect(page.locator("#matrix table").nth(2).locator("tbody tr").nth(3)).toHaveText(/Lost update.*possible.*possible.*possible.*stopped/);
  await expectNoBrokenText(page);
});

test("the crash lab: every step, a safe crash, a broken promise, and all steps at once", async ({ page }) => {
  await open(page, { hash: "#s=crash" });
  await page.locator("#crash-next").click();
  await expect(text(page, "crash-result")).toContainText("Step 1 of 28. Transaction 1 changes account 1");
  await expect(page.locator("#layers .memory .dirty")).toHaveCount(1);
  while (!(await page.locator("#client").textContent()).includes("T1")) await page.locator("#crash-next").click();
  await page.locator("#crash-back").click(); // the log is safe, but nobody has been told
  await page.locator("#crash-cut").click();
  await expect(text(page, "crash-verdict")).toContainText("T1 is there although the customer never got an answer");
  await expect(page.locator("#crash-after")).toBeFocused();
  await solved(page, "doubt");
  await page.locator("#every").click();
  await expect(text(page, "every-text")).toContainText("nothing was ever lost and nothing was ever half done");
  await page.locator("#set-wait").uncheck();
  await expect(page.locator("#crash-after")).toBeHidden();
  await expect(page.locator("#every-result")).toBeHidden();
  await page.locator("#crash-step").fill("0");
  while (!(await page.locator("#client").textContent()).includes("T1")) await page.locator("#crash-next").click();
  await page.locator("#crash-kill").click();
  await expect(text(page, "crash-verdict")).toContainText("Confirmed but gone: T1.");
  await solved(page, "lose");
  await page.locator("#every").click();
  await expect(text(page, "every-text")).toContainText("something can go wrong");
  await expect(page.locator("#crash-real tbody tr")).toHaveCount(9);
  await page.locator("#shield-tested").check();
  await expect(page.locator("#shield-table tbody tr").nth(2)).toHaveText(/DELETE without WHERE.*backup every night.*12 hours/);
  await page.locator("#shield-archive").check();
  await expect(page.locator("#shield-table tbody tr").nth(2)).toContainText("nothing from before the mistake");
  await expectNoBrokenText(page);
});

test("the LSM tree: put in, flush, merge, look up, take out, and the count against the others", async ({ page }) => {
  await open(page, { hash: "#s=compare" });
  await page.locator("#lsm-put").click();
  await page.locator("#lsm-random").click();
  await expect(text(page, "lsm-result")).toContainText("The memory table was full");
  await page.locator("#lsm-get").click();
  await expect(text(page, "lsm-result")).toContainText("42 is there. Tables read: 1.");
  await page.locator("#lsm-remove").click();
  await expect(text(page, "lsm-result")).toContainText("A tombstone for 42");
  await page.locator("#lsm-get").click();
  await expect(text(page, "lsm-result")).toContainText("42 is not there.");
  await page.locator("#lsm-key").fill("1000");
  await page.locator("#lsm-put").click();
  await expect(text(page, "lsm-result")).toHaveText("Write a whole number from 1 to 999.");
  await page.locator("#compare-size").selectOption("1000");
  await expect(page.locator("#compare-table caption")).toContainText("1,000 keys");
  await expect(page.locator("#compare-table tbody tr")).toHaveCount(5);
  expect(await hashOf(page)).toMatch(/^#s=compare&n=1000&ops=p42\.p\d+\.x42$/);
  await page.locator("#lsm-reset").click();
  expect(await hashOf(page)).toBe("#s=compare&n=1000");
  await expectNoBrokenText(page);
});

test("the security corner: hostile text is shown as text, and rights decide what goes through", async ({ page }) => {
  await open(page, { hash: "#s=safe" });
  await expect(text(page, "safe-glued-result")).toHaveText("1 anna");
  await page.locator("#example-2").click();
  await expect(text(page, "safe-glued-result")).toHaveText("1 anna · 2 bo · 3 O'Brien");
  await expect(text(page, "safe-parameter-result")).toHaveText("no rows");
  await solved(page, "escape");
  await page.locator("#example-1").click();
  await expect(text(page, "safe-verdict")).toContainText("the question breaks");
  await page.locator("#safe-input").fill("O''Brien");
  await expect(text(page, "safe-verdict")).toContainText("looks for another name");
  await expect(text(page, "safe-glued-result")).toHaveText("3 O'Brien");
  await expect(text(page, "safe-parameter-result")).toHaveText("no rows");
  await page.locator("#safe-input").fill("<img src=x onerror=alert(1)>");
  await expect(text(page, "safe-glued")).toContainText("<img src=x onerror=alert(1)>");
  await expect(page.locator("#lab img")).toHaveCount(0);
  const denied = page.locator("#role-table .cannot");
  await expect(denied).toHaveCount(8);
  for (const right of ["INSERT", "UPDATE", "DELETE"]) await page.locator(`#right-${right}`).check();
  await expect(denied).toHaveCount(3);
  await expect(text(page, "grant")).toContainText("REVOKE SELECT, INSERT, UPDATE, DELETE ON orders FROM shop_app;");
  await expectNoBrokenText(page);
});

test("the mission about merging, and a mission stays done after a reload", async ({ page }) => {
  await open(page);
  for (const key of ["10", "20", "30", "40"]) {
    await page.locator("#tree-key").fill(key);
    await page.locator("#tree-remove").click();
  }
  await solved(page, "merge");
  await expect(page.locator("#toast")).toHaveText("✓ Mission done: Two become one");
  await expect(page.locator("#missions-score")).toHaveText(`1 of ${MISSIONS.length} done.`);
  await page.reload();
  await solved(page, "merge");
  await page.locator('[data-mission="skew"] summary').click();
  await page.locator('[data-mission="skew"] [data-go]').click();
  await expect(page.locator("#lab-title")).toBeFocused();
  await expect(page.locator("#lab-title")).toHaveText("Several at once: transactions");
  await expect(page.locator('[data-mission="skew"] details')).toHaveAttribute("open", "");
});

test("language: Swedish and back, remembered, with everything the reader had done still there", async ({ page }) => {
  await open(page, { hash: "#s=crash&at=9&end=cut&off=wait" });
  await page.locator("#every").click();
  await page.locator("#every-result summary").click();
  await page.locator('[data-mission="tall"] summary').click();
  await page.locator('[data-ui-lang="sv"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page).toHaveTitle("Databaser inifrån");
  await expect(page.locator('[data-ui-lang="sv"]')).toBeFocused();
  await expect(text(page, "crash-result")).toContainText("Steg 9 av");
  await expect(page.locator("#crash-after")).toBeVisible();
  await expect(page.locator("#every-result details")).toHaveAttribute("open", "");
  await expect(page.locator('[data-mission="tall"] details')).toHaveAttribute("open", "");
  expect(await hashOf(page)).toContain("at=9");
  await expectNoBrokenText(page);
  for (const id of LABS) {
    await chooseLab(page, id);
    await expect(page.locator("#lab-body")).toHaveAttribute("data-lab", id);
    await expectNoBrokenText(page);
  }
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  expect(await stored(page, "lang")).toBe("sv");
});

test.describe("a Swedish browser", () => {
  test.use({ locale: "sv-SE" });
  test("gets the page in Swedish at once", async ({ page }) => {
    await open(page, { lang: null });
    await expect(page.locator("h1")).toHaveText("Databaser inifrån");
  });
});

test("a link opens the same state; a broken one says what it left out", async ({ page }) => {
  await open(page, { hash: "#s=index&q=both&ix=i_cust.i_created" });
  await expect(page.locator("#index-query")).toHaveValue("both");
  await expect(page.locator("#has-i_created")).toBeChecked();
  await expect(page.locator("#index-plans li.best")).toHaveAttribute("data-plan", "and");
  await expect(page.locator("#notice")).toBeHidden();
  await page.evaluate(() => (window.location.hash = "#s=txn&sc=lost&lv=zz&o=ABAB&<b>=1"));
  await expect(page.locator("#notice-text")).toContainText("lv");
  await expect(page.locator("#txn-scenario")).toHaveValue("lost");
  await page.locator("#notice-close").click();
  await expect(page.locator("#notice")).toBeHidden();
  await page.evaluate(() => (window.location.hash = "#glossary"));
  await expect(page.locator("#glossary-title")).toBeInViewport();
  await expect(page.locator("#txn-scenario")).toHaveValue("lost");
});

test.describe("sharing", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });
  test("the link is copied and opens the lab as it was", async ({ page }) => {
    await open(page, { hash: "#s=pages" });
    await page.locator("#heap-fill").selectOption("50");
    await page.locator("#share").click();
    await expect(page.locator("#notice-text")).toContainText("The link is copied");
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toContain("#s=pages&ff=50");
  });
});

test("damaged progress is put aside, and blocked storage only means that nothing is remembered", async ({ page, browser }) => {
  await open(page, { local: { [`${NS}.progress`]: "{broken" } });
  await expect(page.locator("#notice-text")).toContainText("could not be read");
  expect(await stored(page, "progress.backup")).toBe("{broken");
  expect(JSON.parse(await stored(page, "progress"))).toEqual({ v: 1, answers: {}, solved: [] });
  const context = await browser.newContext();
  const other = await context.newPage();
  const errors = [];
  other.on("pageerror", (error) => errors.push(error.message));
  await other.addInitScript(() => Object.defineProperty(window, "localStorage", { get: () => { throw new DOMException("no", "SecurityError"); } }));
  await other.goto(page.url());
  await expect(other.locator("html")).toHaveAttribute("data-ready", "true");
  await other.locator(`#${QUESTIONS[0].id}-${QUESTIONS[0].answer}`).check();
  await expect(other.locator("#quiz-score")).toContainText("1 right of 1 answered");
  await other.locator('[data-ui-lang="sv"]').click();
  await expect(other.locator("#quiz-score")).toContainText("1 rätt av 1");
  expect(errors).toEqual([]);
  await context.close();
});

test("the quiz: right and wrong answers with a source, remembered, and cleared", async ({ page }) => {
  await open(page);
  for (const [i, q] of QUESTIONS.entries()) {
    const choice = i === 0 ? (q.answer + 1) % 3 : q.answer;
    await page.locator(`#${q.id}-${choice}`).check();
    await expect(page.locator(`#${q.id}-${choice}`)).toBeFocused();
    await expect(page.locator(`#quiz-${q.id} .feedback`)).toHaveClass(i === 0 ? /bad/ : /ok/);
    await expect(page.locator(`#quiz-${q.id} .ref`)).toHaveCount(1);
  }
  await expect(page.locator("#quiz-score")).toHaveText("11 right of 12 answered, 12 questions.");
  await page.reload();
  await expect(page.locator("#quiz-score")).toHaveText("11 right of 12 answered, 12 questions.");
  await page.locator("#quiz-reset").click();
  await expect(page.locator("#quiz-score")).toHaveText("0 right of 0 answered, 12 questions.");
  await expect(page.locator(".feedback")).toHaveCount(0);
});

test("the glossary, the sources and the links to the sister sites", async ({ page }) => {
  await open(page);
  await page.locator("#glossary-q").fill("tombstone");
  await expect(page.locator("#glossary-count")).toHaveText("Words: 1");
  await expect(page.locator("#g-tombstone")).toContainText("Tombstone (Gravsten (tombstone))");
  await page.locator("#glossary-q").fill("<b>");
  await expect(page.locator("#glossary-count")).toHaveText("No word matches.");
  await expect(page.locator("#source-list li")).toHaveCount(SOURCES.length);
  await page.locator("#lab-sources .ref").first().click();
  await expect(page.locator("#source-list li:target")).toBeInViewport();
  for (const link of await page.locator("#more-list a").all()) {
    const response = await page.request.get(new URL(await link.getAttribute("href"), page.url()).href);
    expect(response.status()).toBe(200);
  }
  await expect(page.locator(".back")).toHaveAttribute("href", "../../");
});

test("with the keyboard alone: skip link, labs, a page of the tree, a slider and a tick box", async ({ page }) => {
  await open(page);
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip")).toBeFocused();
  await expect(page.locator(".skip")).toBeInViewport();
  await page.locator("#tree-view").focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#tree-page")).toContainText("a signpost page");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#tree-page")).toContainText("a leaf");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#tree-view .selected")).toHaveCount(1);
  await expect(page.locator("#tree-view")).toHaveAttribute("aria-label", /^B\+tree\. Keys: 12, leaf pages: \d, levels: \d\./);
  await page.locator('#lab-buttons [data-lab="crash"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('#lab-buttons [data-lab="crash"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#crash-step").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#crash-result")).toContainText("Step 2 of 28");
  await expect(page.locator("#crash-step")).toHaveAttribute("aria-valuetext", "Step 2 of 28");
  await page.locator("#set-fsync").focus();
  await page.keyboard.press("Space");
  await expect(page.locator("#set-fsync")).not.toBeChecked();
  await expect(page.locator("#set-fsync")).toBeFocused();
});

test("every control has a name, every id is used once, and the headings do not skip a level", async ({ page }) => {
  await open(page);
  for (const id of LABS) {
    await chooseLab(page, id);
    const found = await page.evaluate(() => {
      const out = [];
      const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
      out.push(...ids.filter((x, i) => ids.indexOf(x) !== i).map((x) => `twice: ${x}`));
      for (const el of document.querySelectorAll("button, input, select, [role=region], [role=application], [tabindex='0']")) {
        const name = el.getAttribute("aria-label") || el.textContent.trim() || [...(el.labels ?? [])].map((l) => l.textContent.trim()).join("");
        if (!name) out.push(`no name: ${el.tagName} ${el.id}`);
      }
      for (const name of ["aria-labelledby", "aria-describedby", "for"]) for (const el of document.querySelectorAll(`[${name}]`)) for (const ref of el.getAttribute(name).split(" ")) if (!document.getElementById(ref)) out.push(`${name}: ${ref}`);
      let last = 0;
      for (const el of document.querySelectorAll("h1, h2, h3, h4")) {
        const level = Number(el.tagName[1]);
        if (level > last + 1) out.push(`${el.tagName} after H${last}: ${el.textContent}`);
        last = level;
      }
      return out;
    });
    expect(found, id).toEqual([]);
  }
});

test("nothing moves by itself with reduced motion, and playing stops when the lab is left", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await page.locator("#tree-insert").click();
  const at = await page.locator("#tree-at").textContent();
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.effect.getTiming().duration > 1).length);
  expect(running).toBe(0);
  await expect(page.locator("#tree-at")).toHaveText(at);
  await page.locator("#tree-play").click();
  await chooseLab(page, "pages");
  await chooseLab(page, "tree");
  await expect(page.locator("#tree-play")).toHaveText("Play");
});
