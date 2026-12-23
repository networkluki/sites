// The page in a browser: the traffic, the rules, fail2ban, the lab, the missions, both languages,
// the address and storage, the keyboard, reduced motion and a hidden tab.
import { MISSION_IDS } from "../missions.js";
import { MAX_RULES } from "../rules.js";
import { SCENARIOS } from "../scenarios.js";
import { NS, PAGE, expect, expectNoBrokenNumbers, open, playing, sent, share, solved, step, stored, test } from "./helpers.mjs";

const calm = { reducedMotion: "reduce" };
const rule = (page, i) => page.locator(`#rule-table [data-line="input:${i}"] code`);
const nft = (page) => page.locator("#nft-text").textContent();
const end = (page) => page.locator("#to-end").click();

test.describe("the traffic", () => {
  test("starts by itself, pauses, goes on, and stops off screen and in a hidden tab", async ({ page }) => {
    await open(page);
    expect(await playing(page)).toBe("true");
    await expect.poll(() => sent(page), { timeout: 15_000 }).toBeGreaterThan(1);
    await page.locator("#play").click();
    expect(await playing(page)).toBe("false");
    await expect(page.locator("#live")).toContainText("Paused. ");
    const n = await sent(page);
    await page.waitForTimeout(1300);
    expect(await sent(page)).toBe(n);
    await page.locator("#speed").selectOption("20");
    expect(await stored(page, "speed")).toBe("20");
    // Hidden: nothing goes on, though the visitor has pressed Play.
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
      document.getElementById("play").click();
    });
    await page.waitForTimeout(700);
    expect([await playing(page), await sent(page)]).toEqual(["true", n]);
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(() => sent(page), { timeout: 15_000 }).toBeGreaterThan(n + 5);
    // Off the screen it waits too.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(async () => { const a = await sent(page); await page.waitForTimeout(500); return (await sent(page)) - a; }, { timeout: 15_000 }).toBe(0);
    // At the end it stops by itself and says so.
    await page.evaluate(() => window.scrollTo(0, 0));
    await end(page);
    expect(await playing(page)).toBe("false");
    await expect(page.locator("#finished")).toContainText("All traffic is sent.");
    await expect(page.locator("#sim")).toHaveAttribute("data-done", "true");
  });

  test("an opened list stays open, and a closed one closed, when the next packet comes at once", async ({ page }) => {
    await page.emulateMedia(calm);
    await open(page);
    await step(page);
    // In one go, so that the browser has no time to send its "toggle" event in between.
    const toggleAndStep = () => page.evaluate(() => {
      document.querySelector("#trace-body summary").click();
      for (let i = 0; i < 2; i += 1) document.getElementById("step").click();
      return document.querySelector("#trace-body details").open;
    });
    expect(await toggleAndStep()).toBe(true);
    expect(await toggleAndStep()).toBe(false);
  });

  test("Step shows where a packet goes and why; the guesser is banned at the fifth failure and comes back", async ({ page }) => {
    await page.emulateMedia(calm);
    await open(page);
    expect(await playing(page)).toBe("false");
    await expect(page.locator("#reduced-note")).toBeVisible();
    await expect(page.locator("#trace-body")).toContainText("Nothing has been sent yet");
    await expect(page.locator("#block-now")).toBeDisabled();
    await page.locator("#step").click();
    await expect(page.locator("#trace-body")).toContainText("Packet 1, 03:14:");
    await expect(page.locator("#trace-body li[data-stage=input]")).toContainText("Rule 7 fits: tcp dport 22 accept");
    await expect(page.locator("#trace-body summary")).toHaveText("Why the other rules did not fit");
    await page.locator("#trace-body summary").click();
    await expect(page.locator("#trace-body details")).toHaveAttribute("open", "");
    await expect(page.locator("#trace-body .misses")).toContainText("Rule 1: no. The state is new. ct state established,related accept");
    await expect(page.locator('#rule-table [data-line="input:6"]')).toHaveClass(/hit/);
    await expect(page.locator('#nft-text [data-line="input:6"]')).toHaveClass(/hit/);
    await expect(page.locator("#stage-input")).toHaveAttribute("data-mark", "pass");
    await step(page, 2); // the next packet that has such a list
    await expect(page.locator("#trace-body details")).toHaveAttribute("open", "");
    let guard = 0;
    while (!(await solved(page)).includes("ban") && (guard += 1) < 80) await step(page);
    await expect(page.locator("#toast")).toHaveText("✓ Mission done: First ban");
    await expect(page.locator("#f2b-text")).toContainText("elements = { 203.0.113.200 }");
    await expect(page.locator("#stage-set")).toContainText("banned: 1");
    await expect(page.locator("#stage-set")).toHaveAttribute("data-mark", "pass");
    await expect(page.locator("#trace-body")).toContainText("fail2ban, jail sshd: Ban 203.0.113.200 for 10m.");
    for (guard = 0; guard < 6 && !/Stopped: rejected/.test(await page.locator("#trace-end").textContent()); guard += 1) await step(page);
    await expect(page.locator("#stage-f2b")).toHaveAttribute("data-mark", "stop");
    await expect(page.locator("#trace-body")).toContainText("The address is in the set addr-set-sshd: reject.");
    await end(page);
    expect(await solved(page)).toEqual(["ban", "return"]);
    await expect(page.locator("#timeline svg")).toHaveAttribute("aria-label", /^Timeline: \d+ failures and [2-9] bans for 3 addresses\.$/);
    await expect(page.locator("#events li")).toHaveCount(6);
    await expect(page.locator("#summary")).toContainText("All traffic is sent.");
    await expectNoBrokenNumbers(page);
    await page.locator("#play").click(); // the same traffic again
    expect(await sent(page)).toBeLessThan(5);
  });

  test("every scenario runs in both languages without errors, and other traffic is other traffic", async ({ page }) => {
    await page.emulateMedia(calm);
    await open(page);
    for (const lang of ["en", "sv"]) {
      await page.locator(`[data-ui-lang=${lang}]`).click();
      for (const scenario of SCENARIOS) {
        await page.locator("#scenario").selectOption(scenario);
        await end(page);
        await expect(page.locator("#sim")).toHaveAttribute("data-done", "true");
        expect(await share(page, "legit"), scenario).not.toBeNull();
        await expectNoBrokenNumbers(page);
      }
    }
    await page.locator("#scenario").selectOption("visitors");
    const first = await page.locator("#scenario").evaluate(() => (document.getElementById("step").click(), document.getElementById("trace-body").textContent));
    await page.locator("#other-traffic").click();
    await step(page);
    expect(await page.locator("#trace-body").textContent()).not.toBe(first);
    expect(new URL(page.url()).hash).toBe("#s=visitors&n=2");
  });

  test("packets slide along the wires, with a shape for friend and foe, and a stage explains itself", async ({ page }) => {
    await open(page, { hash: "#s=scan", local: { [`${NS}.speed`]: "2" } });
    await expect(page.locator("#tokens > *").first()).toBeAttached({ timeout: 15_000 });
    expect(await page.locator("#wires .wire").count()).toBe(11);
    await expect.poll(() => page.locator("#tokens .foe").count(), { timeout: 20_000, intervals: [60] }).toBeGreaterThan(0);
    await page.locator("#play").click();
    await expect(page.locator("#tokens > *")).toHaveCount(0);
    await page.locator("#stage-set").click();
    await expect(page.locator("#stage-set")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#stage-info")).toContainText("the set has no timeout");
  });
});

test.describe("the rules", () => {
  test.beforeEach(({ page }) => page.emulateMedia(calm));

  test("editing, adding, moving and removing rules changes the file, the outcome and the address", async ({ page }) => {
    await open(page, { hash: "#s=visitors" });
    await end(page);
    expect(await share(page, "legit")).toBe(100);
    // Take away the web rule: a finished run starts again with the new rules.
    await page.locator('[data-act="remove"][data-rule="7"]').click();
    expect(await nft(page)).not.toContain("443");
    await expect(page.locator("#preset")).toHaveValue("own");
    await expect(page.locator("#score-legit")).toHaveText("–");
    await end(page);
    expect(await share(page, "legit")).toBeLessThan(20);
    // Build it again in the form.
    await page.locator("#add-rule").click();
    await expect(page.locator("#editor-title")).toBeFocused();
    await expect(rule(page, 7)).toHaveText("tcp dport 8080 accept");
    await page.locator("#f-ports").fill("0-5");
    await page.locator("#f-ports").press("Tab");
    await expect(page.locator("#f-error")).toContainText("Write ports from 1 to 65535");
    await expect(page.locator("#f-ports")).toHaveAttribute("aria-invalid", "true");
    await expect(rule(page, 7)).toHaveText("tcp dport 8080 accept");
    await page.locator("#f-ports").fill("443, 80");
    await page.locator("#f-ports").press("Tab");
    await expect(page.locator("#f-error")).toHaveText("");
    await expect(rule(page, 7)).toHaveText("tcp dport { 80, 443 } accept");
    await page.locator("#f-limit").check();
    await page.locator("#f-over").selectOption("yes");
    await page.locator("#f-by").selectOption("ip");
    await page.locator("#f-verdict").selectOption("reject");
    expect(await nft(page)).toContain("tcp dport { 80, 443 } update @limit_r8 { ip saddr limit rate over 5/second burst 5 packets } reject");
    await page.locator("#f-n").fill("0");
    await page.locator("#f-n").press("Tab");
    await expect(page.locator("#f-error")).toContainText("whole number");
    await page.locator("#f-limit").uncheck();
    await page.locator("#f-verdict").selectOption("accept");
    await page.locator("#f-proto").selectOption("icmpv6");
    await expect(page.locator("#f-ports")).toBeHidden();
    await expect(page.locator("#f-icmp")).toBeVisible();
    await page.locator("#f-proto").selectOption("tcp");
    await page.locator("#f-ports").fill("80,443");
    await page.locator("#f-ports").press("Tab");
    await expect(page.locator("#preset")).toHaveValue("web"); // the same rules again
    await end(page);
    expect(await solved(page)).toContain("welcome");
    // Moving keeps the form on its rule and the focus on the button.
    await page.locator('[data-act="up"][data-rule="7"]').click();
    await expect(rule(page, 6)).toHaveText("tcp dport { 80, 443 } accept");
    await expect(page.locator("#editor-title")).toHaveText("Rule 7");
    await expect(page.locator('[data-act="up"][data-rule="6"]')).toBeFocused();
    const hash = new URL(page.url()).hash;
    expect(hash).toContain("&r=");
    const text = await nft(page);
    await page.goto(`${PAGE}?again${hash}`); // another address, so the page is loaded anew
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    expect(await nft(page)).toBe(text);
    // Policy, extra chains, lists.
    await page.locator("#policy").selectOption("accept");
    expect(await nft(page)).toContain("hook input priority filter; policy accept;");
    await page.locator("#early").check();
    expect(await nft(page)).toContain("hook prerouting priority raw; policy accept;");
    await page.locator("#block-list").fill("8.8.8.8");
    await page.locator("#block-list").press("Tab");
    await expect(page.locator("#list-error")).toContainText("8.8.8.8");
    await page.locator("#block-list").fill("203.0.113.0/28, 2001:db8:bad::/48");
    await page.locator("#block-list").press("Tab");
    await expect(page.locator("#list-error")).toHaveText("");
    expect(await nft(page)).toContain("elements = { 2001:db8:bad::/48 }");
    // Every rule can go, and there is a most.
    for (let i = 0; i < 9; i += 1) await page.locator('[data-act="remove"][data-rule="0"]').click();
    await expect(page.locator(".policy-row")).toContainText("No rules: the policy decides everything.");
    await page.evaluate((n) => { for (let i = 0; i < n + 3; i += 1) document.getElementById("add-rule").click(); }, MAX_RULES);
    await expect(page.locator('[data-act="edit"]')).toHaveCount(MAX_RULES);
    await expect(page.locator("#add-rule")).toBeDisabled();
  });

  test("blocking the source of a packet for ten minutes adds a rule and a timed element", async ({ page }) => {
    await open(page, { hash: "#s=flood" });
    for (let i = 0; i < 60 && !(await page.locator("#trace-body").textContent()).includes("Flooder"); i += 1) await step(page);
    await page.locator("#block-now").click();
    await expect(page.locator("#toast")).toContainText("203.0.113.220 is in the set temp4 for 10 minutes. A drop rule");
    await expect(rule(page, 0)).toHaveText("ip saddr @temp4 counter drop");
    expect(await nft(page)).toContain("elements = { 203.0.113.220 expires 600s }");
    await end(page);
    expect(await share(page, "hostile")).toBeGreaterThan(90);
    expect(await share(page, "legit")).toBe(100);
    await page.locator("#block-now").click(); // the rule is there already
    await expect(page.locator('[data-act="edit"]')).toHaveCount(10);
  });
});

test.describe("fail2ban, the lab and the missions", () => {
  test.beforeEach(({ page }) => page.emulateMedia(calm));

  test("the proxy: three settings, three outcomes; the texts follow", async ({ page }) => {
    await open(page, { hash: "#s=proxy" });
    await end(page);
    expect(await share(page, "legit")).toBeLessThan(50);
    await expect(page.locator("#f2b-text")).toContainText("192.0.2.80");
    await page.locator("#remoteip").check();
    await expect(page.locator("#apache-text")).toContainText("RemoteIPInternalProxy 192.0.2.80");
    await end(page);
    expect([await share(page, "legit"), await share(page, "hostile")]).toEqual([100, 0]);
    await page.locator("#edge").check();
    await expect(page.locator("#jail-text")).toContainText("action = proxy-block");
    await end(page);
    expect(await share(page, "hostile")).toBeGreaterThan(50);
    expect(await solved(page)).toEqual(["proxy"]);
    await page.locator("#maxretry").selectOption("3");
    await page.locator("#findtime").selectOption("3600");
    await page.locator("#ignore-monitor").check();
    for (const line of ["maxretry = 3", "findtime = 1h", "ignoreip = 127.0.0.1/8 ::1 192.0.2.50"]) await expect(page.locator("#jail-text")).toContainText(line);
    expect(new URL(page.url()).hash).toBe("#s=proxy&f=3.3600.600.1101&ig=monitor&w=11");
    await page.locator("#jail-apache").uncheck();
    await expect(page.locator("#jail-text")).toContainText("[apache-auth]\nenabled = false");
  });

  test("the lab: saved by the timer, then by the book", async ({ page }) => {
    await open(page);
    const press = async (...ids) => { for (const id of ids) await page.locator(`#lab-${id}`).click(); };
    await press("backup", "arm", "load", "test");
    await expect(page.locator("#lab-is-session")).toHaveText("✓ works");
    await expect(page.locator("#lab-is-login")).toHaveText("✕ fails");
    await press("wait");
    await expect(page.locator("#lab-log li").last()).toHaveAttribute("data-result", "rolledBack");
    await expect(page.locator("#lab-is-loaded")).toHaveText("the old ones");
    expect(await solved(page)).toEqual(["rollback"]);
    await page.locator("#lab-file").selectOption("typo");
    await press("load");
    await expect(page.locator("#lab-log pre").last()).toContainText("syntax error, unexpected string");
    await press("reset");
    await expect(page.locator("#lab-log li")).toHaveCount(0);
    await page.locator("#lab-file").selectOption("good");
    await press("check", "backup", "arm", "load", "test", "cancel", "save");
    expect(await solved(page)).toEqual(["rollback", "safe"]);
    await expect(page.locator("#lab-text")).toContainText("tcp dport 22 ip saddr @admin4 accept");
  });

  test("missions open their traffic; progress, steps and quiz answers survive a reload and a change of language", async ({ page }) => {
    await open(page);
    await expect(page.locator("[data-mission]")).toHaveCount(MISSION_IDS.length);
    await page.locator('[data-go="neighbour"]').click();
    await expect(page.locator("#scenario")).toHaveValue("ipv6");
    await expect(page.locator("#sim")).toBeFocused();
    await end(page);
    expect(await share(page, "legit")).toBe(0);
    await page.locator("#preset").selectOption("web");
    await end(page);
    expect(await solved(page)).toEqual(["neighbour"]);
    await page.locator('[data-go="safe"]').click();
    await expect(page.locator("#lab-file")).toBeFocused();
    await page.locator("#step-keys").check();
    await expect(page.locator("#check-score")).toHaveText("1 of 13 ticked.");
    await page.locator("#q1-0").check();
    await expect(page.locator("#quiz-q1 .feedback")).toContainText("Not quite. The answer: The next chain gets it too");
    await expect(page.locator("#q1-0")).toBeFocused();
    await page.locator("#q2-2").check();
    await page.locator("[data-ui-lang=sv]").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page).toHaveTitle("Serverförsvaret");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("h1")).toHaveText("Serverförsvaret");
    await expect(page.locator("#quiz-score")).toHaveText("1 rätt av 2 besvarade. 10 frågor.");
    await expect(page.locator("#step-keys")).toBeChecked();
    await expect(page.locator("#missions-score")).toHaveText("1 av 13 klara.");
    await page.locator("#glossary-q").fill("grannupptäckt");
    await expect(page.locator("#glossary-list dt").first()).toBeVisible();
    await page.locator("#glossary-q").fill("<b>x");
    await expect(page.locator("#glossary-count")).toHaveText("Inget ord passar.");
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-list input:checked")).toHaveCount(0);
    for (const href of ["../firewall-game/", "../log-detective/", "../network-lab/"]) expect((await page.request.get(new URL(href, page.url()).href)).status(), href).toBe(200);
  });
});

test.describe("robustness", () => {
  test.beforeEach(({ page }) => page.emulateMedia(calm));

  test("hostile links are reported and shown as text; corrupt storage is kept as a backup", async ({ page }) => {
    await open(page, { hash: "#s=ssh&n=0&w=9&%3Cimg%20src=x%3E=1", local: { [`${NS}.progress`]: "{broken", [`${NS}.speed`]: "1e9" } });
    await expect(page.locator("#notice")).toContainText("Part of the link could not be used: ?img?src, n, w.");
    expect(await stored(page, "progress.backup")).toBe("{broken");
    expect(JSON.parse(await stored(page, "progress"))).toEqual({ v: 1, answers: {}, solved: [], steps: [] });
    await expect(page.locator("#speed")).toHaveValue("1");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await page.evaluate(() => (window.location.hash = "#s=scan&p=twochains"));
    await expect(page.locator("#preset")).toHaveValue("twochains");
    await expect(page.locator("#later")).toBeChecked();
    await page.evaluate(() => (window.location.hash = "#quiz"));
    await expect(page.locator("#scenario")).toHaveValue("scan");
  });
  test("works when storage is blocked", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });
    });
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await end(page);
    expect(await solved(page)).toEqual(["ban", "return"]);
    await page.locator("[data-ui-lang=sv]").click();
    await expect(page.locator("#play-label")).toHaveText("Spela");
  });
  test("the keyboard reaches everything, and shortcuts keep out of fields and can be turned off", async ({ page }) => {
    await open(page, { hash: "#s=visitors" });
    await page.locator("#sim").focus();
    await page.keyboard.press(".");
    expect(await sent(page)).toBe(1);
    await page.keyboard.press("e");
    await expect(page.locator("#sim")).toHaveAttribute("data-done", "true");
    await page.keyboard.press("r");
    expect(await sent(page)).toBe(0);
    await page.keyboard.press(" ");
    expect(await playing(page)).toBe("true");
    await page.keyboard.press(" ");
    expect(await playing(page)).toBe("false");
    await page.locator("#glossary-q").focus();
    await page.keyboard.type("re.");
    await expect(page.locator("#glossary-q")).toHaveValue("re.");
    const n = await sent(page);
    await page.locator("#stage-log").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#stage-info")).toContainText("LogLevel warn");
    await page.locator("#help summary").click();
    await page.locator("#shortcuts").uncheck();
    await page.locator("#sim").focus();
    await page.keyboard.press(".");
    expect(await sent(page)).toBe(n);
    // Tab from the traffic menu goes through the pipeline in the order of the packet.
    await page.locator("#preset").focus();
    const order = [];
    for (let i = 0; i < 13; i += 1) {
      await page.keyboard.press("Tab");
      order.push(await page.evaluate(() => document.activeElement.id));
    }
    expect(order).toEqual(["nic", "prerouting", "f2b", "input", "later", "socket", "app", "log", "filter", "jail", "set"].map((x) => `stage-${x}`).concat("play", "step"));
  });
  test("every control and picture has a name, ids are unique and links are safe", async ({ page }) => {
    await open(page);
    await page.locator('[data-act="edit"]').first().click();
    const faults = await page.evaluate(() => {
      const out = [];
      const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
      out.push(...ids.filter((id, i) => ids.indexOf(id) !== i).map((id) => `double id ${id}`));
      for (const el of document.querySelectorAll("button, select, input")) if (!(el.getAttribute("aria-label") || el.textContent.trim() || el.labels?.length)) out.push(`no name: ${el.id}`);
      for (const attr of ["aria-labelledby", "aria-describedby", "for"]) for (const el of document.querySelectorAll(`[${attr}]`)) for (const id of el.getAttribute(attr).split(" ")) if (!document.getElementById(id)) out.push(`${attr} ${id}`);
      for (const a of document.querySelectorAll("a[href^='#']")) if (!document.getElementById(a.getAttribute("href").slice(1))) out.push(a.getAttribute("href"));
      for (const el of document.querySelectorAll("svg")) if (!(el.getAttribute("aria-hidden") === "true" || el.getAttribute("aria-label"))) out.push("svg");
      return out;
    });
    expect(faults).toEqual([]);
  });
});
