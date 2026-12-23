// The page in the browser: the simulator, the faults, the tools, missions, quiz, languages, links,
// storage and keyboard.
import { buildBoot, shownAt } from "../boot.js";
import { FAULT_IDS, adapt } from "../faults.js";
import { DEFAULTS, normalize } from "../machine.js";
import { MISSIONS, getMission } from "../missions.js";
import { QUESTIONS } from "../quiz.js";
import { NS, PAGE, expect, expectNoBrokenText, frames, lines, open, stored, test } from "./helpers.mjs";

const normal = buildBoot(normalize(DEFAULTS).cfg);
const still = { reducedMotion: "reduce" };

test.describe("simulator", () => {
  test("plays by itself to the login, can be paused, and then stands still", async ({ page }) => {
    await open(page);
    await expect(page.locator("html")).toHaveAttribute("data-playing", "true");
    await expect.poll(() => lines(page)).toBeGreaterThan(2);
    await page.locator("#play").click();
    await expect(page.locator("#play")).toHaveText(/Play/);
    const before = await lines(page);
    await frames(page, 6);
    expect(await lines(page)).toBe(before);
    await page.locator("#speed").selectOption("5");
    expect(await stored(page, "speed")).toBe("5");
    await page.locator("#play").click();
    await expect(page.locator("#result")).toHaveAttribute("data-how", "login", { timeout: 20000 });
    expect(await lines(page)).toBe(normal.events.length);
    await expect(page.locator("html")).toHaveAttribute("data-playing", "false");
    await expect(page.locator("#live")).toContainText("Login after");
    // Play again from the end starts over.
    await page.locator("#play").click();
    await expect.poll(() => lines(page)).toBeLessThan(normal.events.length);
  });

  test("a long wait is shown faster, says so, and moves nothing on a small screen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, { hash: "#f=nodriver&d=arch", lang: "sv", local: { [`${NS}.speed`]: "5" } });
    const box = await page.locator("#screen").boundingBox();
    await expect(page.locator("#result")).toContainText("väntan visas snabbare");
    expect(await page.locator("#screen").boundingBox()).toEqual(box);
    await expect(page.locator("#live")).not.toContainText("snabbare");
    await expect(page.locator("#result")).toHaveAttribute("data-how", "stopped", { timeout: 15000 });
  });

  test("a hidden tab and a console off the screen stop the clock", async ({ page }) => {
    await open(page);
    await expect.poll(() => lines(page)).toBeGreaterThan(0);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const time = await page.locator("#time").textContent();
    await frames(page, 6);
    expect(await page.locator("#time").textContent()).toBe(time);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect.poll(() => page.locator("#time").textContent()).not.toBe(time);
    await page.locator("#sources").scrollIntoViewIfNeeded();
    await frames(page, 4);
    const count = await page.locator("#time").textContent();
    await frames(page, 6);
    expect(await page.locator("#time").textContent()).toBe(count);
  });

  test.describe("with reduced motion", () => {
    test.use(still);

    test("waits for the visitor; lines, stages and the strip move in the same boot", async ({ page }) => {
      await open(page);
      await expect(page.locator("html")).toHaveAttribute("data-playing", "false");
      await frames(page, 4);
      expect(await lines(page)).toBe(shownAt(normal, 0));
      await page.locator("#step").click();
      expect(await lines(page)).toBe(1);
      await expect(page.locator("#console .line")).toHaveText([normal.events[0].text]);
      await page.locator("#next-stage").click();
      await page.locator("#next-stage").click();
      await expect(page.locator('[data-stage="kernel"]')).toHaveAttribute("aria-current", "step");
      await expect(page.locator("#info-title")).toHaveText("3. Kernel");
      await page.locator('[data-stage="pid1"]').click();
      await expect(page.locator('[data-stage="kernel"]')).toHaveAttribute("data-state", "done");
      await expect(page.locator('[data-stage="pid1"]')).toHaveAttribute("data-state", "now");
      await expect(page.locator('[data-stage="login"]')).toHaveAttribute("data-state", "todo");
      await page.locator("#to-end").click();
      await expect(page.locator("#console")).toContainText("server01 login:");
      expect(await page.locator("#console").evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(3);
      await page.locator("#restart").click();
      expect(await lines(page)).toBe(shownAt(normal, 0));
    });

    test("the machine: choices change the messages, and choices that do not fit are changed and told", async ({ page }) => {
      await open(page);
      await page.locator("#cfg-loader").selectOption("sdboot");
      await page.locator("#cfg-luks").check();
      await page.locator("#to-end").click();
      await expect(page.locator("#console")).not.toContainText("GRUB");
      await expect(page).toHaveURL(/#l=sdboot&luks=1$/);
      await page.locator("#cfg-fw").selectOption("bios");
      await expect(page.locator("#cfg-loader")).toHaveValue("grub");
      await expect(page.locator("#setup-note")).toContainText("Boot loader: GRUB");
      await expect(page.locator("#cfg-sb")).toBeDisabled();
      await page.locator("#cfg-distro").selectOption("arch");
      await page.locator("#to-end").click();
      await expect(page.locator("#console")).toContainText("Arch Linux");
    });

    test("every fault: where it stops, the message, the cause, the repair and the prevention", async ({ page }) => {
      await open(page);
      for (const id of FAULT_IDS) {
        await page.locator("#fault").selectOption(id);
        await page.locator("#to-end").click();
        const { cfg } = normalize(adapt(id, normalize(DEFAULTS).cfg).cfg);
        const boot = buildBoot(cfg, id);
        await expect(page.locator("#result"), id).toHaveAttribute("data-how", boot.end.how === "stopped" ? "stopped" : "impaired");
        if (boot.end.how === "stopped") await expect(page.locator(`[data-stage="${boot.end.stage}"]`), id).toHaveAttribute("data-state", "failed");
        await expect(page.locator("#fault-card h4"), id).toHaveText(["Where in the boot", "Typical message", "Why", "Find out", "Repair", "Next time"]);
        expect(await page.locator("#fault-card .message").textContent(), id).not.toBe("");
        await expectNoBrokenText(page);
        await page.locator("#fault").selectOption("");
        await expect(page.locator("#fault-card")).toBeHidden();
        await page.evaluate(() => window.history.replaceState(null, "", "#fw=uefi"));
        await page.evaluate(() => window.dispatchEvent(new HashChangeEvent("hashchange")));
      }
      await page.locator("#fault").selectOption("fstab");
      await page.locator("#to-end").click();
      await expect(page.locator("#fault-card")).toContainText("nofail");
      await expect(page.locator("#fault-card .warn").first()).toContainText("backup");
    });
  });
});

test.describe("tools", () => {
  test.use(still);

  test("dependencies: the text, the form, the list and the picture follow each other", async ({ page }) => {
    await open(page);
    await expect(page.locator("#plan")).toContainText("2.9 s");
    await page.locator("#preset").selectOption("noafter");
    await expect(page.locator('#timeline [data-unit="app.service"]')).toContainText("500 ms");
    await page.locator("#dep-from").selectOption("app.service");
    await page.locator("#dep-kind").selectOption("After");
    await page.locator("#dep-to").selectOption("db.service");
    await page.locator("#dep-add").click();
    await expect(page.locator('#timeline [data-unit="app.service"]')).toContainText("2.5 s");
    await expect(page.locator("#live")).toContainText("app.service After=db.service");
    await page.locator('#timeline [data-unit="db.service"]').click();
    await expect(page.locator("#unit-info")).toContainText("Required by");
    await expect(page.locator('#graph .node.selected')).toHaveAttribute("data-unit", "db.service");
    // The other way round makes a cycle; one job is dropped or the start refused, and both are told.
    await page.locator("#dep-from").selectOption("db.service");
    await page.locator("#dep-to").selectOption("app.service");
    await page.locator("#dep-add").click();
    await expect(page.locator("#plan")).toContainText("Cycle");
    await page.locator("#unit-text").fill("# a.service\nnonsense");
    await expect(page.locator("#unit-errors")).toContainText("Line 2");
    await expect(page.locator("#unit-text")).toHaveAttribute("aria-invalid", "true");
    await page.locator("#unit-text").fill("");
    await expect(page.locator("#timeline li")).toHaveCount(0);
    await page.locator("#preset").selectOption("cycle");
    await expect(page.locator("#plan")).toHaveAttribute("data-how", "warn");
    await expect(page).toHaveURL(/#u=cycle$/);
    await page.locator("#preset").selectOption("failure");
    await expect(page.locator('#timeline [data-unit="app.service"]')).toContainText("is not started");
  });

  test("readers: samples and own lines, and markup stays text", async ({ page }) => {
    await open(page);
    await expect(page.locator("#fstab-out")).toContainText("srv-data.mount");
    for (const value of ["risky", "esp", "nfs", "space"]) {
      await page.locator("#fstab-sample").selectOption(value);
      await expect(page.locator("#fstab-out h4")).toHaveCount(1);
    }
    await page.locator("#fstab-line").fill("UUID=1 /<img/src=x> ext4 nofail,<b>x</b> 0 2");
    await expect(page.locator("#fstab-out")).toContainText("<b>x</b>");
    await expect(page.locator("#fstab-out b, #fstab-out img")).toHaveCount(0);
    await page.locator("#fstab-line").fill("only two");
    await expect(page.locator("#fstab-out .bad-line")).toHaveCount(1);
    await page.locator("#cmdline-sample").selectOption("rescue");
    await expect(page.locator("#cmdline-out")).toContainText("rescue.target");
    await page.locator("#cmdline-line").fill("root=/dev/sda1 init=/bin/sh");
    await expect(page.locator("#cmdline-out .warn")).not.toHaveCount(0);
    for (const value of ["simple", "mount", "timer", "hardened"]) {
      await page.locator("#unitfile-sample").selectOption(value);
      await expect(page.locator("#unitfile-out .u-unknown, #unitfile-out .u-error")).toHaveCount(0);
    }
    await page.locator("#unitfile-edit summary").click();
    await page.locator("#unitfile-text").fill("[Service]\nPrivateTmp=yes\nFoo=1");
    await expect(page.locator("#unitfile-out li")).toHaveCount(3);
    await expect(page.locator("#unitfile-out .u-unknown")).toHaveCount(1);
    await expectNoBrokenText(page);
  });

  test("security: what each protection stops", async ({ page }) => {
    await open(page);
    const level = (id) => page.locator(`[data-attack="${id}"]`);
    await expect(level("disk")).toHaveAttribute("data-level", "open");
    await expect(page.locator("#def-tpm")).toBeDisabled();
    await page.locator("#def-luks").check();
    await expect(level("disk")).toHaveAttribute("data-level", "stopped");
    await expect(level("initrd")).toHaveAttribute("data-level", "open");
    await page.locator("#def-sb").check();
    await page.locator("#def-uki").check();
    await expect(level("initrd")).toHaveAttribute("data-level", "stopped");
    await page.locator("#def-tpm").check();
    await page.locator("#def-luks").uncheck();
    await expect(page.locator("#def-tpm")).not.toBeChecked();
    await expect(page).toHaveURL(/sec=sb,uki/);
  });
});

test.describe("missions, quiz and glossary", () => {
  test.use(still);

  test("a boot mission: the fault stays hidden until it is found, and everything is put back", async ({ page }) => {
    await open(page, { hash: "#d=arch" });
    const m = getMission("night");
    await page.locator('[data-start="night"]').click();
    await expect(page.locator("#fault-card")).toBeHidden();
    await expect(page.locator("#setup")).toBeHidden();
    await expect(page.locator("#cfg-distro")).toHaveValue("debian");
    await expect(page.locator("#play")).toBeFocused();
    await page.locator("#to-end").click();
    await expect(page.locator("#console")).toContainText("emergency mode");
    await page.locator("#mission-check").click();
    await expect(page.locator("#mission-verdict")).toContainText("both questions");
    await page.locator('#mission input[value="rofs"]').check();
    await page.locator(`#mission input[name="mission-repair"][value="${m.answer}"]`).check();
    await page.locator("#mission-check").click();
    await expect(page.locator("#mission-verdict")).toHaveClass(/bad/);
    await page.locator(`#mission input[value="${m.fault}"]`).check();
    await page.locator("#mission-check").click();
    await expect(page.locator("#mission-verdict")).toHaveClass(/ok/);
    await expect(page.locator("#missions-score")).toHaveText("1 of 13 solved.");
    expect(JSON.parse(await stored(page, "progress")).solved).toEqual(["night"]);
    await page.locator("#mission-quit").click();
    await expect(page.locator("#mission")).toHaveCount(0);
    await expect(page.locator("#cfg-distro")).toHaveValue("arch");
    await expect(page.locator('[data-start="night"]')).toBeFocused();
    await page.reload();
    await expect(page.locator('[data-mission="night"]')).toContainText("Solved");
  });

  test("missions in the tools check the visitor's text and give it back", async ({ page }) => {
    await open(page);
    await page.locator("#fstab-line").fill("/dev/mine /mine ext4 defaults 0 2");
    await page.locator('[data-start="disk"]').click();
    await expect(page.locator("#mission-title")).toBeInViewport();
    await page.locator("#mission-check").click();
    await expect(page.locator("#mission-verdict")).toHaveClass(/bad/);
    await page.locator("#fstab-line").fill("UUID=c0ffee00-2222-4333-8444-555566667777 /srv/backup ext4 nofail,x-systemd.device-timeout=10s 0 2");
    await page.locator("#mission-check").click();
    await expect(page.locator("#mission-verdict")).toHaveClass(/ok/);
    // Straight on to the next one, in another tool.
    await page.locator('[data-start="order"]').click();
    await page.locator("#dep-from").selectOption("app.service");
    await page.locator("#dep-kind").selectOption("After");
    await page.locator("#dep-to").selectOption("db.service");
    await page.locator("#dep-add").click();
    await page.locator("#mission-check").click();
    await expect(page.locator("#mission-verdict")).toHaveClass(/ok/);
    await page.locator("#mission-quit").click();
    await expect(page.locator("#fstab-line")).toHaveValue("/dev/mine /mine ext4 defaults 0 2");
    for (const m of MISSIONS) {
      await page.locator(`[data-start="${m.id}"]`).click();
      await expect(page.locator("#mission-title")).toContainText(m.name.en);
    }
  });

  test("quiz and glossary", async ({ page }) => {
    await open(page);
    const [q, r] = QUESTIONS;
    await page.locator(`#${q.id}-${q.answer}`).check();
    await expect(page.locator(`#quiz-${q.id}`)).toContainText("Correct.");
    await expect(page.locator(`#${q.id}-${q.answer}`)).toBeFocused();
    await page.locator(`#${r.id}-${(r.answer + 1) % 3}`).check();
    await expect(page.locator(`#quiz-${r.id}`)).toContainText("The answer is");
    await expect(page.locator("#quiz-score")).toHaveText("2 of 12 answered, 1 correct.");
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-score")).toHaveText("0 of 12 answered, 0 correct.");
    await page.locator("#glossary-q").fill("uki");
    await expect(page.locator("#glossary-list dt").first()).toContainText("UKI");
    await page.locator("#glossary-q").fill("zzzz");
    await expect(page.locator("#glossary-count")).toHaveText("No term matches.");
  });
});

test.describe("languages, links, storage and keyboard", () => {
  test.use(still);

  test("the language follows the browser, can be switched and is remembered", async ({ browser }) => {
    const context = await browser.newContext({ locale: "sv-SE", reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page).toHaveTitle("Så startar Linux");
    await page.locator("#fault").selectOption("fstab");
    await page.locator("#to-end").click();
    const console_ = await page.locator("#console").textContent();
    await page.locator('[data-ui-lang="en"]').click();
    await expect(page.locator("h1")).toHaveText("How Linux Boots");
    await expect(page.locator("#fault-title")).not.toHaveText(/å|ä|ö/);
    expect(await page.locator("#console").textContent(), "the state is kept").toBe(console_);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await context.close();
  });

  test("a link gives back the state, and a bad one is told", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page, { hash: "#d=arch&st=raid&luks=1&f=rootuuid&u=cycle&sec=sb,luks" });
    await expect(page.locator("#cfg-storage")).toHaveValue("raid");
    await expect(page.locator("#fault")).toHaveValue("rootuuid");
    await expect(page.locator("#preset")).toHaveValue("cycle");
    await expect(page.locator("#def-luks")).toBeChecked();
    await page.locator("#share").click();
    await expect(page.locator("#notice")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("#d=arch&st=raid&luks=1&f=rootuuid&u=cycle&sec=sb,luks");
    await page.evaluate(() => (window.location.hash = "#fw=zz&f=lukspw"));
    await expect(page.locator("#notice-text")).toContainText("fw, f");
    await expect(page.locator("#fault")).toHaveValue("");
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
  });

  test("a plain link opens its section", async ({ page }) => {
    await open(page, { hash: "#glossary" });
    await expect(page.locator("#glossary-title")).toBeInViewport();
  });

  test("corrupt storage is set aside, and blocked storage does no harm", async ({ page, browser }) => {
    await open(page, { local: { [`${NS}.progress`]: "{broken" } });
    await expect(page.locator("#notice")).toBeVisible();
    expect(await stored(page, "progress.backup")).toBe("{broken");
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const other = await context.newPage();
    const errors = [];
    other.on("pageerror", (e) => errors.push(e.message));
    await other.addInitScript(() => Object.defineProperty(window, "localStorage", { get: () => { throw new Error("blocked"); } }));
    await other.goto(PAGE);
    await other.locator(`#${QUESTIONS[0].id}-${QUESTIONS[0].answer}`).check();
    await expect(other.locator("#quiz-score")).toContainText("1 of 12");
    expect(errors).toEqual([]);
    await context.close();
  });

  test("keyboard: shortcuts work, can be turned off, and leave fields and buttons alone", async ({ page }) => {
    await open(page);
    await page.keyboard.press(".");
    expect(await lines(page)).toBe(1);
    await page.keyboard.press("e");
    expect(await lines(page)).toBe(normal.events.length);
    await page.keyboard.press("r");
    expect(await lines(page)).toBe(0);
    await page.keyboard.press("n");
    expect(await lines(page)).toBeGreaterThan(1);
    await page.keyboard.press(" ");
    await expect(page.locator("html")).toHaveAttribute("data-playing", "true");
    await page.keyboard.press(" ");
    await expect(page.locator("html")).toHaveAttribute("data-playing", "false");
    const before = await lines(page);
    await page.locator("#unit-text").focus();
    await page.keyboard.type("e.n ");
    expect(await lines(page)).toBe(before);
    // Space on a button presses that button only.
    await page.locator("#restart").focus();
    await page.keyboard.press(" ");
    expect(await lines(page)).toBe(0);
    await expect(page.locator("html")).toHaveAttribute("data-playing", "false");
    await page.locator("#help summary").click();
    await page.locator("#shortcuts").uncheck();
    await page.locator("#share").focus();
    await page.keyboard.press("e");
    expect(await lines(page)).toBe(0);
    // The console can be reached and scrolled.
    await page.locator("#to-end").click();
    await page.locator("#console").focus();
    await page.keyboard.press("Home");
    await expect.poll(() => page.locator("#console").evaluate((el) => el.scrollTop)).toBe(0);
  });
});
