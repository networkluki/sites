// The page in a browser: typing rules, the trace in the text, packets, the reader's own tests, comparison,
// rollout, missions, quiz, glossary, both languages, storage, links, the keyboard and hostile text.
import { readFile } from "node:fs/promises";
import { EXAMPLE_IDS, exampleText } from "../examples.js";
import { MISSION_IDS } from "../missions.js";
import { PACKET_IDS } from "../packets.js";
import { TERMS } from "../glossary.js";
import { QUESTIONS } from "../quiz.js";
import { KEYS } from "../storage.js";
import { NS, PAGE, expect, expectNoBrokenNumbers, open, settled, solved, stored, test, verdict, write } from "./helpers.mjs";

const RULES = `table inet mine {
	chain input {
		type filter hook input priority filter; policy drop;
		ct state established,related accept
		iifname "lo" accept
		meta l4proto ipv6-icmp accept
		tcp dport 443 accept
	}
}
`;
const own = (page) => page.locator("#source");
const row = (page, i) => page.locator(`[data-test="${i}"]`);
const mark = (page, line) => page.locator("#gutter .ln").filter({ has: page.getByText(String(line), { exact: true }) });
const pick = async (page, packet) => page.locator("#preset").selectOption(packet);
const file = (name, text) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) });

test.describe("rules and verdict", () => {
  test("starts with an example, a packet, a verdict and nothing broken; English and Swedish", async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle("nftables Lab");
    await expect(verdict(page)).toHaveAttribute("data-verdict", "accept");
    await expect(page.locator("#verdict-why")).toHaveText("Line 25 in input decides.");
    await expect(mark(page, 25)).toHaveAttribute("data-mark", "accept");
    await expect(page.locator("#problem-list")).toContainText("No errors found");
    await expectNoBrokenNumbers(page);
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#verdict-word")).toHaveText(/släpps in|Släpps/i);
    await expect(own(page)).toHaveValue(exampleText("web", "sv"));
    expect(await stored(page, "lang")).toBe("sv");
    await expectNoBrokenNumbers(page);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  });

  test("the browser's own language is used at first", async ({ browser }) => {
    const context = await browser.newContext({ locale: "sv-SE", baseURL: test.info().project.use.baseURL });
    const page = await context.newPage();
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await context.close();
  });

  test("typing changes the verdict, and the reader's text survives a change of language", async ({ page }) => {
    await open(page);
    await write(page, RULES);
    await expect(verdict(page)).toHaveAttribute("data-verdict", "accept");
    await expect(page.locator("#verdict-why")).toContainText("7");
    await expect(page.locator("#example")).toHaveValue("");
    await own(page).fill(RULES.replace("443", "8443"));
    await expect(verdict(page)).toHaveAttribute("data-verdict", "drop");
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(own(page)).toHaveValue(RULES.replace("443", "8443"));
    await expect(verdict(page)).toHaveAttribute("data-verdict", "drop");
  });

  test("a fault gives its line and column, no verdict, and a click puts the caret there", async ({ page }) => {
    await open(page);
    await write(page, RULES.replace("tcp dport 443 accept", "tcp dport 443 acept"));
    await expect(verdict(page)).toHaveAttribute("data-verdict", "error");
    await expect(page.locator("#state")).toHaveAttribute("data-status", "error");
    const item = page.locator("#problem-list li").first();
    await expect(item).toContainText("accept");
    const button = item.getByRole("button");
    await expect(button).toHaveText("Line 7, column 17");
    await button.click();
    await expect(own(page)).toBeFocused();
    expect(await own(page).evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe("acept");
    await expect(page.locator("#trace-body")).not.toContainText("chain");
  });

  test("a line outside the subset is named, and what depends on it is unknown", async ({ page }) => {
    await open(page);
    await write(page, RULES.replace("\t\ttcp dport 443", "\t\tfib saddr . iif oif missing drop\n\t\ttcp dport 443"));
    await expect(verdict(page)).toHaveAttribute("data-verdict", "unknown");
    await expect(page.locator("#problem-list")).toContainText("Line 7");
    await expect(page.locator("#trace-body")).toContainText("7");
    // What is decided before that line is still certain.
    await page.locator("#f-path").selectOption("lo");
    await expect(verdict(page)).toHaveAttribute("data-verdict", "accept");
  });

  test("every example with every packet: a verdict in words, a trace, and no error", async ({ page }) => {
    await open(page);
    for (const id of EXAMPLE_IDS) {
      await page.locator("#example").selectOption(id);
      await settled(page);
      await expect(own(page)).toHaveValue(exampleText(id, "en"));
      for (const packet of PACKET_IDS) {
        await pick(page, packet);
        await expect(page.locator("#verdict-word")).not.toBeEmpty();
      }
      await expectNoBrokenNumbers(page);
    }
  });

  test("the marks beside the lines follow the packet", async ({ page }) => {
    await open(page, { hash: "#e=web&p=ssh" });
    await expect(page.locator("#gutter [data-mark=accept]")).toHaveCount(1);
    await expect(page.locator('#trace-body [data-mark="▶"]')).toHaveCount(1);
    await pick(page, "database");
    await expect(page.locator("#gutter [data-mark=accept]")).toHaveCount(0);
    await expect(verdict(page)).toHaveAttribute("data-verdict", /drop|reject/);
  });

  test("two chains: the later one decides, and both are shown", async ({ page }) => {
    await open(page, { hash: "#e=twochains" });
    await page.locator("#f-dport").fill("8443");
    await expect(verdict(page)).toHaveAttribute("data-verdict", "drop");
    await expect(page.locator("#hop-list li")).toHaveCount(2);
    await expect(page.locator(".trace-group")).toHaveCount(2);
  });

  test("replacing the reader's own text can be undone", async ({ page }) => {
    await open(page);
    await write(page, RULES);
    await page.locator("#example").selectOption("order");
    await expect(page.locator("#toast")).toContainText("Your own text was replaced");
    await page.locator("#undo").click();
    await expect(own(page)).toHaveValue(RULES);
    await page.locator("#clear").click();
    await expect(own(page)).toHaveValue("");
    await page.locator("#undo").click();
    await expect(own(page)).toHaveValue(RULES);
  });

  test("a file is opened: Windows line endings and a BOM are taken away and mentioned, a binary is refused", async ({ page }) => {
    await open(page);
    // A click anywhere on the button opens the browser's own dialog.
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.locator("label.file", { has: page.locator("#file") }).click()]);
    await chooser.setFiles(file("rules.nft", RULES.replaceAll("\n", "\r\n")));
    await expect(own(page)).toHaveValue(RULES);
    await expect(page.locator("#notice")).toContainText("Windows line endings");
    await page.locator("#file").setInputFiles(file("rules.nft", `\ufeff${RULES}`));
    await expect(page.locator("#notice")).toContainText("BOM");
    await expect(verdict(page)).toHaveAttribute("data-verdict", "accept");
    await page.locator("#file").setInputFiles({ name: "x.bin", mimeType: "", buffer: Buffer.from([0, 1, 2, 255]) });
    await expect(page.locator("#toast")).toContainText("could not be read as text");
    await expect(own(page)).toHaveValue(RULES);
    await page.locator("#file").setInputFiles(file("big.nft", "#".repeat(200_001)));
    await expect(page.locator("#toast")).toContainText("large");
    await expect(own(page)).toHaveValue(RULES);
  });

  test("hostile text is shown as text", async ({ page }) => {
    await open(page);
    const bad = '<img src=x onerror=alert(1)><script>alert(2)</script>';
    await write(page, `table inet __proto__ {\n\tchain constructor {\n\t\ttype filter hook input priority 0;\n\t\ttcp dport 443 log prefix "${bad}" drop comment "\u202e${bad}"\n\t}\n}\n`);
    await expect(verdict(page)).toHaveAttribute("data-verdict", "drop");
    await expect(page.locator("#trace-body")).toContainText("<img src=x");
    await expect(page.locator("#finding-list [data-code=hidden]")).toHaveCount(1);
    expect(await page.locator("#trace-body").innerText()).not.toContain("\u202e");
    await write(page, `${bad}\n`.repeat(300));
    await expect(page.locator("#problem-list")).toContainText("Line 1,");
    await expect(page.locator("main img, main script")).toHaveCount(0);
  });

  test("150,000 characters: the page still answers within seconds", async ({ page }) => {
    await open(page);
    const big = RULES.replace("\t\ttcp dport 443", `${Array.from({ length: 3000 }, (_, i) => `\t\tip saddr 10.${(i >> 8) & 255}.${i & 255}.0/24 tcp dport ${i + 1000} drop`).join("\n")}\n\t\ttcp dport 443`);
    expect(big.length).toBeGreaterThan(130_000);
    // Set at once, as a paste does; fill() inserts it line by line, which the browser itself needs half a minute for.
    const ms = await own(page).evaluate((el, text) => {
      const start = performance.now();
      el.value = text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return new Promise((done) => {
        const look = () => (document.documentElement.dataset.settled === "true" ? done(performance.now() - start) : window.setTimeout(look, 20));
        window.setTimeout(look, 20);
      });
    }, big);
    expect(ms).toBeLessThan(12_000);
    await expect(verdict(page)).toHaveAttribute("data-verdict", "accept");
  });
});

test.describe("packets", () => {
  test("the form: only fields that count, faults in words, and no verdict for a packet that cannot be", async ({ page }) => {
    await open(page);
    await expect(page.locator("#l-oif")).toBeHidden();
    await page.locator("#f-path").selectOption("fwd");
    await expect(page.locator("#l-oif")).toBeVisible();
    await page.locator("#f-path").selectOption("in");
    await page.locator("#f-saddr").fill("300.1.1.1");
    await expect(page.locator("#f-saddr")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#packet-error")).not.toBeEmpty();
    await expect(verdict(page)).not.toHaveAttribute("data-verdict", /accept|drop/);
    await page.locator("#f-saddr").fill("203.0.113.5");
    await expect(page.locator("#packet-error")).toBeEmpty();
    await expect(verdict(page)).toHaveAttribute("data-verdict", "accept");
    await page.locator("#f-proto").selectOption("icmp");
    await expect(page.locator("#l-dport")).toBeHidden();
    await expect(page.locator("#l-icmpType")).toBeVisible();
  });
  test("the answer to a packet, and a packet that nobody answers", async ({ page }) => {
    await open(page);
    await page.locator("#reply").click();
    await expect(page.locator("#f-path")).toHaveValue("out");
    await expect(page.locator("#f-sport")).toHaveValue("443");
    await expect(page.locator("#f-ct")).toHaveValue("established");
    await pick(page, "xmas");
    await page.locator("#reply").click();
    await expect(page.locator("#toast")).toContainText("Nobody answers");
  });
  test("rate limits: the reader chooses, and what is assumed is said", async ({ page }) => {
    await open(page);
    await write(page, RULES.replace("tcp dport 443", "tcp dport 443 limit rate 5/second"));
    await expect(verdict(page)).toHaveAttribute("data-verdict", "accept");
    await page.locator("#f-limits").selectOption("either");
    await expect(verdict(page)).toHaveAttribute("data-verdict", "unknown");
    await page.locator("#f-limits").selectOption("full");
    await expect(verdict(page)).toHaveAttribute("data-verdict", "drop");
    await expect(page.locator("#trace-body")).toContainText("limit");
    await expect(page).toHaveURL(/l=full/);
  });
});

test.describe("review and rollout", () => {
  test("findings with a reason, a line and a suggestion; the reader's own settings count", async ({ page }) => {
    await open(page, { hash: "#e=replies" });
    const finding = page.locator("[data-code=noEstablished]");
    await expect(finding).toHaveAttribute("data-severity", "danger");
    await expect(finding).toContainText("Serious");
    await expect(finding.locator("code, pre").first()).toContainText("ct state established,related accept");
    await page.locator("#example").selectOption("order");
    await expect(page.locator("[data-code=shadowed]").first()).toBeVisible();
    await page.locator("[data-code=shadowed] [data-line]").first().click();
    await expect(own(page)).toBeFocused();
    await write(page, RULES);
    await expect(page.locator("[data-code=lockout]")).toHaveCount(1);
    await page.locator("#set-port").fill("443");
    await expect(page.locator("[data-code=lockout]")).toHaveCount(0);
    await page.locator("#set-port").fill("0");
    await expect(page.locator("#settings-error")).not.toBeEmpty();
    await expect(page.locator("#set-port")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#open-list")).toContainText("443");
  });
  test("a door that opens for a chosen source port: the list and the finding say so, with what to write instead", async ({ page }) => {
    await open(page);
    await write(page, `flush ruleset\n${RULES.replace("tcp dport 443 accept", "tcp dport 443 accept\n\t\tudp sport 53 accept")}`);
    const finding = page.locator("[data-code=openSport]");
    await expect(finding).toHaveAttribute("data-severity", "danger");
    await expect(finding).toContainText("open to anyone who sends from port 53");
    await expect(finding.locator("pre")).toContainText("ct state established,related accept");
    await expect(page.locator("#open-list")).toContainText("53");
    await expect(page.locator("#open-list")).toContainText("UDP");
  });
  test("the rollout: one script, short steps after it, and no steps for rules that nft refuses", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await write(page, RULES);
    await expect(page.locator("[data-step]")).toHaveCount(5);
    await expect(page.locator("#state-list dt")).toHaveCount(4);
    await expect(page.locator("#promise-list li")).toHaveCount(9);
    // What goes is said before the commands, in both languages.
    for (const lang of ["sv", "en"]) {
      await page.locator(`[data-ui-lang=${lang}]`).click();
      await expect(page.locator("#rollout-goes")).toContainText("Docker");
      await expect(page.locator("#rollout-goes ~ #step-list")).toBeVisible();
      await expect(page.locator("[data-step=try]")).toContainText("anyway");
    }
    await expect(page.locator("[data-step=try]")).toContainText(/sh \/root\/nft-try\.sh try \d+/);
    await expect(page.locator("[data-step=keep]")).toContainText("sh /root/nft-try.sh keep");
    await expect(page.locator("[data-step=back]")).toContainText("sh /root/nft-try.sh back");
    await page.locator("#set-port").fill("2222");
    await expect(page.locator("[data-step=login]")).toContainText("-p 2222");
    const before = await page.locator("[data-step=try] pre").textContent();
    await page.locator("[data-copy=install]").click();
    await expect(page.locator("#toast")).toContainText("copied");
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).toMatch(/^cat > \/root\/nft-try\.sh <<'NFT-TRY'\n# nft-try\.sh\n[^]*\nNFT-TRY\nsh \/root\/nft-try\.sh\n$/);
    await page.locator("#copy-rules").click();
    await expect(page.locator("#toast")).toContainText("The rules are copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(RULES);
    // The number in the command is that of the text, so another text is found out on the server.
    await write(page, `flush ruleset\n${RULES}`);
    await expect(page.locator("[data-step=try] pre")).not.toHaveText(before);
    await write(page, RULES.replace("accept", "acept"));
    await expect(page.locator("[data-step]")).toHaveCount(0);
  });
  test("a line that is not understood: the review says so first, and what it can say about SSH", async ({ page }) => {
    await open(page);
    const first = page.locator("#finding-list > li").first();
    for (const [rules, words] of [[RULES, "to port 22 is stopped"], [RULES.replace("dport 443", "dport 22"), "to port 22 gets through"]]) {
      await write(page, `flush ruleset\n${rules}include "/etc/nftables.d/extra.nft"\n`);
      await expect(first).toHaveAttribute("data-code", "partialSsh");
      await expect(first).toContainText("line 11");
      await expect(first).toContainText(words);
      await expect(page.locator("#finding-list")).not.toContainText("Nothing to remark on");
      await expect(page.locator("[data-code=sshOk]")).toHaveCount(0);
    }
    await page.locator('[data-ui-lang="sv"]').click();
    await expect(first).toContainText("rad 11");
    // The suggestion for answers that are stopped is a rule for the chain that stops them.
    await page.locator('[data-ui-lang="en"]').click();
    await write(page, "flush ruleset\ntable inet mine {\n\tchain out {\n\t\ttype filter hook output priority 0; policy drop;\n\t\ttcp dport { 80, 443 } accept\n\t}\n}\n");
    await expect(page.locator("[data-code=lockout]")).toContainText("chain out");
    await expect(page.locator("[data-code=lockout] pre")).toHaveText("ct state established,related accept");
  });
});

test.describe("tests and comparison", () => {
  test("standard tests, a changed wish, a removed test and undo", async ({ page }) => {
    await open(page);
    await expect(page.locator("#export-tests")).toBeDisabled();
    await page.locator("#add-standard").click();
    await expect(page.locator("[data-test]")).toHaveCount(12);
    await expect(page.locator("#tests-tally")).toHaveText("12 of 12 as wanted, 0 wrong, 0 unknown");
    await page.locator("#add-standard").click();
    await expect(page.locator("[data-test]")).toHaveCount(12);
    await row(page, 0).locator("select").selectOption("accept");
    await row(page, 0).locator("select").selectOption("block");
    await expect(page.locator("#tests-tally")).toContainText("1 wrong");
    await expect(row(page, 0)).toHaveAttribute("data-result", "fail");
    await write(page, "table inet t {\n");
    await expect(page.locator("#tests-tally")).toContainText("12 unknown");
    await page.locator("#example").selectOption("web");
    await page.locator('[data-remove="0"]').click();
    await expect(page.locator("[data-test]")).toHaveCount(11);
    await expect(page.locator("#tests-tally")).toHaveText("11 of 11 as wanted, 0 wrong, 0 unknown");
    await page.locator("#undo").click();
    await expect(page.locator("[data-test]")).toHaveCount(12);
    await row(page, 3).locator("[data-load]").click();
    await expect(page.locator("#packet-title")).toBeFocused();
  });
  test("tests are saved to a file and read back; a damaged file changes nothing", async ({ page }) => {
    await open(page);
    await page.locator("#save-test").click();
    await row(page, 0).locator(".test-name").fill('<b>mine</b> "åäö"');
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#export-tests").click()]);
    const text = await readFile(await download.path(), "utf8");
    expect(JSON.parse(text).tests).toHaveLength(1);
    await page.locator("#remove-all").click();
    await expect(page.locator("[data-test]")).toHaveCount(0);
    await page.locator("#import-tests").setInputFiles({ name: "t.json", mimeType: "application/json", buffer: Buffer.from(text) });
    await expect(row(page, 0).locator(".test-name")).toHaveValue('<b>mine</b> "åäö"');
    await expect(row(page, 0)).toHaveAttribute("data-result", "ok");
    for (const [bad, words] of [["{", "not JSON"], ["[1]", "not a test list"]]) {
      await page.locator("#import-tests").setInputFiles({ name: "t.json", mimeType: "application/json", buffer: Buffer.from(bad) });
      await expect(page.locator("#toast")).toContainText(words);
      await expect(page.locator("[data-test]")).toHaveCount(1);
    }
  });
  test("comparing two sets of rules finds the port that changed, both ways; the same rules give nothing", async ({ page }) => {
    await open(page);
    await write(page, RULES);
    await page.locator("#compare-run").click();
    await expect(page.locator("#compare-status")).toContainText("choose an example");
    await page.locator("#take-current").click();
    await page.locator("#compare-run").click();
    await expect(page.locator("#compare-status")).toContainText("no difference");
    await write(page, RULES.replace("tcp dport 443", "tcp dport 8443"));
    await expect(page.locator("#compare-status")).toContainText("Compare again");
    await page.locator("#compare-run").click();
    await expect(page.locator("#compare-status")).toContainText("get another answer");
    await expect(page.locator('[data-after="accept"]').first()).toContainText(":8443");
    await expect(page.locator('[data-after="drop"]').first()).toContainText(":443");
    await page.locator('[data-after="drop"] [data-change]').first().click();
    await expect(page.locator("#f-dport")).toHaveValue("443");
    await expect(verdict(page)).toHaveAttribute("data-verdict", "drop");
    // A difference that is only there when a rate limit is reached: said, and shown with that choice made.
    await write(page, RULES.replace("\t\tct state", "\t\ttcp dport 443 limit rate over 10/minute drop\n\t\tct state"));
    await page.locator("#compare-run").click();
    const slow = page.locator('[data-after="drop"]').filter({ hasText: "When the rate limits are reached" }).first();
    await expect(slow).toContainText(":443");
    await slow.locator("[data-change]").click();
    await expect(page.locator("#f-limits")).toHaveValue("full");
    await expect(verdict(page)).toHaveAttribute("data-verdict", "drop");
    await page.locator("#f-limits").selectOption("free");
    await page.locator("#save-test").click();
    await expect(row(page, 0).locator(".got-other")).toHaveText("When the rate limits are reached: drop");
    await page.locator("#old-source").fill("table inet t {\n");
    await page.locator("#compare-run").click();
    await expect(page.locator("#compare-status")).toContainText("Line");
  });
});

test.describe("missions, quiz and glossary", () => {
  test("a mission is started, solved by editing, and remembered", async ({ page }) => {
    await open(page);
    await expect(page.locator("[data-mission]")).toHaveCount(MISSION_IDS.length);
    await page.locator("[data-go=moved]").click();
    await expect(page.locator("#lab-title")).toBeFocused();
    await settled(page);
    expect(await solved(page)).toEqual([]);
    await write(page, (await own(page).inputValue()).replace("define SSH = 22", "define SSH = 2222"));
    await expect(page.locator("#toast")).toContainText("Mission solved");
    expect(await solved(page)).toEqual(["moved"]);
    await page.reload();
    await settled(page);
    await expect(page.locator("[data-mission=moved]")).toHaveClass(/done/);
  });
  test("the quiz marks an answer in words, keeps it, and starts again", async ({ page }) => {
    await open(page);
    const [q, second] = QUESTIONS;
    await page.locator(`#${q.id}-${q.answer}`).check();
    await expect(page.locator(`#quiz-${q.id} .feedback`)).toHaveClass(/ok/);
    await page.locator(`#${second.id}-${(second.answer + 1) % 3}`).check();
    await expect(page.locator(`#quiz-${second.id} .feedback`)).toHaveClass(/bad/);
    await expect(page.locator(`#quiz-${second.id} .feedback`)).toContainText(second.en.options[second.answer]);
    await expect(page.locator("#quiz-score")).toContainText("1");
    await page.reload();
    await expect(page.locator(`#quiz-${q.id} .feedback`)).toHaveClass(/ok/);
    await page.locator("#quiz-reset").click();
    await expect(page.locator(".feedback")).toHaveCount(0);
  });
  test("the glossary is searched, also without a match", async ({ page }) => {
    await open(page);
    await expect(page.locator("#glossary-list dt")).toHaveCount(TERMS.length);
    await page.locator("#glossary-search").fill("conntrack");
    await expect(page.locator("#g-conntrack, #glossary-list dt").first()).toBeVisible();
    expect(await page.locator("#glossary-list dt").count()).toBeLessThan(TERMS.length);
    await page.locator("#glossary-search").fill("zzzz");
    await expect(page.locator("#glossary-list dt")).toHaveCount(0);
    await expect(page.locator("#glossary-count")).not.toBeEmpty();
  });
});

test.describe("storage and links", () => {
  const secret = RULES.replace("443", "4433");
  test("the reader's text is stored only after the box is ticked, and erased when it is unticked", async ({ page }) => {
    await open(page);
    await write(page, secret);
    await page.locator("#save-test").click();
    await page.reload();
    await settled(page);
    await expect(own(page)).toHaveValue(exampleText("web", "en"));
    expect(await page.evaluate(() => JSON.stringify({ ...window.localStorage }))).not.toContain("4433");
    await write(page, secret);
    await page.locator("#keep").check();
    await expect.poll(() => stored(page, "own")).toContain("4433");
    await own(page).fill(secret.replace("4433", "4434"));
    await expect.poll(() => stored(page, "own")).toContain("4434");
    await page.reload();
    await settled(page);
    await expect(own(page)).toHaveValue(secret.replace("4433", "4434"));
    await expect(page.locator("#keep")).toBeChecked();
    await page.locator("#keep").uncheck();
    expect(await stored(page, "own")).toBe(null);
  });
  test("the link names an example and a packet, never the text; it opens the same view", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await page.locator("#example").selectOption("order");
    await pick(page, "ssh");
    await own(page).fill(`${await own(page).inputValue()}# my secret 4433\n`);
    await page.locator("#share").click();
    await expect(page.locator("#toast")).toContainText("never your own text");
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(link).hash).toBe("#e=order&p=ssh");
    await page.goto(PAGE);
    await page.goto(link);
    await expect(own(page)).toHaveValue(exampleText("order", "en"));
    await expect(page.locator("#preset")).toHaveValue("ssh");
  });
  test("a link does not write over a text that is kept", async ({ page }) => {
    await open(page);
    await write(page, secret);
    await page.locator("#keep").check();
    await expect.poll(() => stored(page, "own")).toContain("4433");
    await page.goto(`${PAGE}site.json`);
    await page.goto(`${PAGE}#e=order&p=ssh`);
    await expect(own(page)).toHaveValue(exampleText("order", "en"));
    await pick(page, "https");
    await page.goto(`${PAGE}site.json`);
    await page.goto(PAGE);
    await expect(own(page)).toHaveValue(secret);
  });
  test("writing in an example from a link does not touch the kept text either, until the reader chooses", async ({ page }) => {
    const link = async () => {
      await page.goto(`${PAGE}site.json`);
      await page.goto(`${PAGE}#e=order&p=ssh`);
      await expect(own(page)).toHaveValue(exampleText("order", "en"));
      await expect(page.locator("#held")).toBeVisible();
    };
    await open(page);
    await write(page, secret);
    await page.locator("#keep").check();
    await expect.poll(() => stored(page, "own")).toContain("4433");
    await expect(page.locator("#held")).toBeHidden();
    const kept = await stored(page, "own");

    // Writing, another example, a test and leaving the page: the kept text is still the reader's own.
    await link();
    await write(page, `${exampleText("order", "en")}# 1\n`);
    await page.locator("#example").selectOption("limits");
    await page.locator("#save-test").click();
    await write(page, `${exampleText("order", "en")}# 2\n`);
    await page.waitForTimeout(600);
    expect(await stored(page, "own")).toBe(kept);
    await page.locator("#held-back").click();
    await expect(own(page)).toHaveValue(secret);
    await expect(page.locator("[data-test]")).toHaveCount(0);
    await expect(page.locator("#held")).toBeHidden();
    await expect(own(page)).toBeFocused();
    // What was shown can be had back, and is still not saved.
    await page.locator("#undo").click();
    await expect(own(page)).toHaveValue(`${exampleText("order", "en")}# 2\n`);
    await expect(page.locator("#held")).toBeVisible();
    await page.waitForTimeout(600);
    expect(JSON.parse(await stored(page, "own")).text).toBe(secret);

    // The other choice: from now on this is saved.
    await link();
    await write(page, `${exampleText("order", "en")}# 3\n`);
    await page.locator("#held-over").click();
    await expect(page.locator("#toast")).toContainText("Saved in this browser");
    expect(JSON.parse(await stored(page, "own")).text).toContain("# 3");
    await expect(page.locator("#held")).toBeHidden();
    await write(page, `${exampleText("order", "en")}# 4\n`);
    await expect.poll(() => stored(page, "own")).toContain("# 4");
  });
  test("a broken link and damaged storage are mentioned, and a copy is kept", async ({ page }) => {
    await open(page, { hash: "#e=nope&x=%3Cscript%3E&p=ssh", local: { [KEYS.own]: '{"v":1,"text":5}' } });
    await expect(page.locator("#notice")).toContainText("left out");
    await expect(page.locator("#preset")).toHaveValue("ssh");
    expect(await stored(page, "own")).toBe(null);
    expect(await page.evaluate((k) => window.localStorage.getItem(k), KEYS.ownBackup)).toBe('{"v":1,"text":5}');
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await page.evaluate((k) => window.localStorage.setItem(k, "{oops"), KEYS.progress);
    await page.goto(`${PAGE}site.json`);
    await page.goto(PAGE);
    await expect(page.locator("#notice")).toContainText("damaged");
    expect(await page.evaluate((k) => window.localStorage.getItem(k), KEYS.progressBackup)).toBe("{oops");
  });
  test("without storage everything works, and the page says so", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new DOMException("denied", "SecurityError"); } });
    });
    await page.goto(PAGE);
    await expect(page.locator("#notice")).toContainText("does not let the page save");
    await settled(page);
    await write(page, RULES);
    await expect(verdict(page)).toHaveAttribute("data-verdict", "accept");
    await page.locator("#keep").click();
    await expect(page.locator("#keep")).not.toBeChecked();
    await expect(page.locator("#toast")).toContainText("refused to save");
  });
  test("anchors lead to their sections, also from outside", async ({ page }) => {
    await open(page, { hash: "#quiz" });
    await expect(page.locator("#quiz-title")).toBeInViewport();
    await expect(page.locator("#notice")).toBeHidden();
    await expect(page.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "../../");
    expect(NS).toBe("sites.nftables-lab");
  });
});

test("the whole way with the keyboard: skip link, example, text, packet, test, wish", async ({ page }) => {
  await open(page);
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.locator("#example").focus();
  await page.keyboard.press("ArrowDown");
  await expect(own(page)).not.toHaveValue(exampleText("web", "en"));
  await page.keyboard.press("Tab");
  await expect(page.locator("#preset")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(own(page)).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(RULES);
  await settled(page);
  // Tab leaves the text: the editor is no trap.
  for (let i = 0; i < 4 && !(await page.locator("#save-test").evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press("Tab");
  await expect(page.locator("#save-test")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(row(page, 0)).toHaveAttribute("data-result", "ok");
  await page.locator("#want-0").focus();
  await page.keyboard.press("ArrowDown");
  await expect(row(page, 0)).toHaveAttribute("data-result", "fail");
  await expect(page.locator("#live")).not.toBeEmpty();
});
