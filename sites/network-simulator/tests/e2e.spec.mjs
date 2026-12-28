import { readFileSync } from "node:fs";
import { expect, net, NS, open, run, test } from "./helpers.mjs";

const TABS = ["device", "firewall", "packet", "attack", "build", "review", "log"];
const tab = (page, id) => page.locator(`#tab-${id}`).click();
const k = (page, key) => page.locator(`[data-k="${key}"]`);
const hud = (page, id) => page.locator(`#hud-${id} dd`);

test("starts paused with the company network and a running clock on request", async ({ page }) => {
  await open(page);
  await expect(page.locator("#flat .dev")).toHaveCount(20);
  await expect(hud(page, "clock")).toHaveText("0:00");
  await k(page, "step").click();
  await expect(hud(page, "clock")).toHaveText("0:01");
  await expect(hud(page, "availability")).toHaveText("100%");
  await k(page, "speed").selectOption("5");
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Pause");
  await expect(hud(page, "clock")).not.toHaveText("0:01");
  await k(page, "play").click();
  await expect(k(page, "play")).toHaveText("Start");
  await k(page, "reset").click();
  await expect(hud(page, "clock")).toHaveText("0:00");
});

test("a test packet is explained step by step", async ({ page }) => {
  await open(page);
  await tab(page, "packet");
  await k(page, "send").click();
  await expect(page.locator("#verdict")).toHaveText("✓ It worked. Cloud service answered.");
  await expect(page.locator("#status")).toHaveText("It worked. Cloud service answered.");
  await expect(page.locator("#steps")).toContainText("changes the sender from 10.10.0.11 to 203.0.113.2 (NAT)");
  await expect(page.locator("#flat .cable.path")).toHaveCount(6);
  await k(page, "swap").click();
  await expect(page.locator("#verdict")).toHaveCount(0);
  await k(page, "send").click();
  await expect(page.locator("#verdict")).toContainText("Private addresses cannot be reached from the Internet");
});

test("firewall rules can be added, changed, moved, removed and undone", async ({ page }) => {
  await open(page);
  await tab(page, "firewall");
  await expect(page.locator(".rule")).toHaveCount(6);
  await k(page, "add-rule").click();
  await expect(k(page, "rule-0-act")).toBeFocused();
  await k(page, "rule-0-src").selectOption("internet");
  await k(page, "rule-0-dst").focus();
  await k(page, "rule-0-dst").selectOption("host:web");
  await expect(k(page, "rule-0-dst")).toBeFocused();
  await k(page, "rule-0-on").check();
  await tab(page, "packet");
  await k(page, "from").selectOption("visitor");
  await k(page, "to").selectOption("web");
  await k(page, "send").click();
  await expect(page.locator("#steps li").last()).toContainText("Edge firewall drops the packet with rule 1");
  await tab(page, "firewall");
  await k(page, "rule-0-down").click();
  await expect(k(page, "rule-1-down")).toBeFocused();
  expect((await net(page)).nodes.find((n) => n.id === "fw1").fw.rules[1]).toEqual({ act: "deny", src: "internet", dst: "host:web", svc: "https", on: true });
  await k(page, "rule-1-del").click();
  await expect(page.locator(".rule")).toHaveCount(6);
  await tab(page, "build");
  await k(page, "undo").click();
  await tab(page, "firewall");
  await expect(page.locator(".rule")).toHaveCount(7);
  await page.locator('[data-k="nft"]').click();
  await expect(page.locator("#nft")).toContainText("ip saddr != @internal ip daddr 203.0.113.18 tcp dport 443 drop");
});

test("a broken cable gives a new way, and the routing table shows it", async ({ page }) => {
  await open(page);
  await tab(page, "device");
  await k(page, "pick").selectOption("r1");
  const row = page.locator("tr", { hasText: "10.20.0.0/24" });
  await expect(row).toContainText("10.0.0.10");
  await k(page, "up-l7").uncheck();
  await expect(k(page, "up-l7")).toBeFocused();
  await expect(row).toContainText("10.0.0.6");
  await expect(page.locator('[data-load="l7"]')).toHaveText("not working");
  await expect(page.locator("#flat .cable.down")).toHaveCount(1);
  await k(page, "cost-l6").fill("-5");
  await k(page, "cost-l6").press("Tab");
  await expect(k(page, "cost-l6")).toHaveValue("1");
});

test("builds a branch from the form, and explains a refused cable", async ({ page }) => {
  await open(page, { url: "?net=start" });
  await tab(page, "build");
  await k(page, "kind").selectOption("server");
  await k(page, "role").selectOption("files");
  await k(page, "newname").fill("<b>Archive</b>");
  await k(page, "add").click();
  await expect(page.locator("#status")).toHaveText("<b>Archive</b> has been added.");
  await expect(page.locator("#flat text", { hasText: "<b>Archive</b>" })).toHaveCount(1);
  await k(page, "kind").selectOption("pc");
  await k(page, "add").click();
  await expect(page.locator("#status")).toHaveText("Computer has been added.");
  await k(page, "ca").selectOption("pc1");
  await k(page, "cb").selectOption("fw1");
  await k(page, "connect").click();
  await expect(page.locator("#status")).toHaveText("That device already has its cable.");
  const x = (await net(page)).nodes.at(-1).x;
  await k(page, "move-right").click();
  expect((await net(page)).nodes.at(-1).x).toBe(x + 1);
  await k(page, "remove").click();
  await expect(k(page, "undo")).toBeFocused();
  await expect(page.locator("#flat .dev")).toHaveCount(8);
});

test("the network is saved, exported and opened again; a bad file is refused", async ({ page }) => {
  await open(page, { url: "?net=home" });
  await k(page, "pick").selectOption("camera");
  await k(page, "name").fill("Porch camera");
  await k(page, "name").press("Tab");
  await page.goto("/sites/network-simulator/");
  await expect(page.locator("#flat text", { hasText: "Porch camera" })).toHaveCount(1);
  await tab(page, "build");
  const [download] = await Promise.all([page.waitForEvent("download"), k(page, "save").click()]);
  expect(download.suggestedFilename()).toBe("network.json");
  const text = readFileSync(await download.path(), "utf8");
  await k(page, "load-start").click();
  await expect(page.locator("#flat .dev")).toHaveCount(7);
  const file = (body) => ({ name: "n.json", mimeType: "application/json", buffer: Buffer.from(body) });
  await k(page, "open").setInputFiles(file("{\"v\":1}"));
  await expect(page.locator("#status")).toHaveText("The file is not a network from this page.");
  await expect(page.locator("#flat .dev")).toHaveCount(7);
  await k(page, "open").setInputFiles(file(text));
  await expect(page.locator("#flat text", { hasText: "Porch camera" })).toHaveCount(1);
});

test("damaged saved data does not stop the page", async ({ page }) => {
  await open(page, { local: { [`${NS}net`]: "{broken", [`${NS}done`]: "nope,login", [`${NS}theme`]: "x" } });
  await expect(page.locator("#flat .dev")).toHaveCount(20);
  await expect(page.locator("#missions .score")).toHaveText("1 of 8 done");
});

test("attacks show their effect, and everything can be cleaned up", async ({ page }) => {
  await open(page);
  await tab(page, "attack");
  await k(page, "attack-pipeflood").check();
  await expect(k(page, "play")).toHaveText("Pause");
  await k(page, "play").click();
  await run(page, 3);
  await expect(hud(page, "peak")).toContainText("Internet – Edge firewall");
  await expect(page.locator("#hud-availability")).toHaveClass("bad");
  await expect(page.locator('[data-attack="pipeflood"]')).toContainText("Working traffic:");
  await k(page, "upstream").check();
  await run(page, 1);
  await expect(hud(page, "availability")).toHaveText("100%");
  await k(page, "attack-worm").check();
  await k(page, "play").click();
  await run(page, 12);
  await expect(page.locator('[data-attack="worm"]')).toContainText("Computer 1, Computer 2, Computer 3");
  await tab(page, "log");
  await expect(page.locator(".log .crit").first()).toContainText("was infected by another device");
  await tab(page, "device");
  await k(page, "pick").selectOption("pc2");
  await expect(page.locator("#dev-live")).toContainText("Infected");
  await k(page, "restore").click();
  await expect(page.locator("#status")).toHaveText("Computer 2 has been restored.");
  await tab(page, "attack");
  await k(page, "stop").click();
  await run(page, 1);
  await expect(hud(page, "trouble")).toHaveText("0");
});

test("the review names what is wrong and turns good when it is fixed", async ({ page }) => {
  await open(page);
  await tab(page, "review");
  const ssh = page.locator('[data-point="ssh"]');
  await expect(ssh).toContainText("Fix this");
  await expect(ssh).toContainText("Remote login is open to the Internet");
  await tab(page, "firewall");
  await k(page, "rule-1-on").uncheck();
  await tab(page, "review");
  await expect(ssh).toContainText("Remote login is closed to the Internet");
  await expect(ssh).toHaveClass("good");
});

test("the first mission can be finished through the packet tab", async ({ page }) => {
  await open(page);
  await k(page, "m-ping").click();
  await expect(page.locator("#mission-title")).toBeFocused();
  await expect(page).toHaveURL(/\?m=ping$/);
  await k(page, "from").selectOption("pc1");
  await k(page, "to").selectOption("cloud");
  await k(page, "send").click();
  await expect(page.locator('[data-goal="sent"]')).toHaveText(/^✓/);
  await k(page, "from").selectOption("attacker");
  await k(page, "to").selectOption("pc1");
  await k(page, "send").click();
  await expect(page.locator(".win")).toContainText("private address");
  await expect(page.locator("#missions .score")).toHaveText("1 of 8 done");
  await k(page, "next").click();
  await expect(page.locator("#mission-title")).toHaveText("Open the shop");
  await k(page, "quit").click();
  await expect(page.locator("#mission")).toBeHidden();
  await expect(page).not.toHaveURL(/m=/);
});

test("a timed mission is won by holding on, and a mission link opens it", async ({ page }) => {
  await open(page, { url: "?m=login" });
  await run(page, 3);
  await expect(page.locator('[data-goal="closed"]')).toHaveText(/^○/);
  await k(page, "rule-1-del").click();
  await run(page, 19);
  await expect(page.locator("#hold")).toHaveText("Hold on: 19 of 20 seconds");
  await run(page, 1);
  await expect(page.locator(".win")).toContainText("Keys stop guessing");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-ready", "flat");
  await expect(page.locator("#mission-title")).toHaveText("Close the door");
});

test("the network saved before a mission comes back afterwards", async ({ page }) => {
  await open(page, { url: "?net=start" });
  await k(page, "m-worm").click();
  await expect(page.locator("#flat .dev")).toHaveCount(20);
  await k(page, "quit").click();
  await expect(page.locator("#flat .dev")).toHaveCount(7);
});

test("tabs follow the arrow keys, and panels keep their place while the clock runs", async ({ page }) => {
  await open(page);
  await page.locator("#tab-device").focus();
  for (const id of [...TABS.slice(1), "device"]) {
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(`#tab-${id}`)).toBeFocused();
    await expect(page.locator("#panel")).toHaveAttribute("data-tab", id);
  }
  await tab(page, "firewall");
  await k(page, "rule-2-svc").focus();
  await run(page, 5);
  await expect(k(page, "rule-2-svc")).toBeFocused();
});

test("switches language everywhere, but keeps names the visitor chose", async ({ page }) => {
  await open(page);
  await k(page, "pick").selectOption("web");
  await k(page, "name").fill("Shop");
  await k(page, "name").press("Tab");
  await page.locator('[data-lang="sv"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
  await expect(page.locator("#flat text", { hasText: "Yttre brandvägg" })).toHaveCount(1);
  await expect(page.locator("#flat text", { hasText: "Shop" })).toHaveCount(1);
  for (const id of TABS) {
    await tab(page, id);
    await run(page, 1);
    expect(await page.locator("main").evaluate((el) => el.textContent)).not.toMatch(/undefined|NaN|\[object|\{\w+\}|Choose a|Everyday/);
  }
  await page.reload();
  await expect(page.locator("#tab-firewall")).toHaveText("Brandvägg");
});

test("theme and text size are applied and remembered", async ({ page }) => {
  await open(page);
  await page.locator("#display summary").click();
  await page.locator('[data-set="theme"]').selectOption("light");
  await page.locator('[data-set="size"]').selectOption("l");
  await page.keyboard.press("Escape");
  await expect(page.locator("#display summary")).toBeFocused();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveAttribute("data-size", "l");
});

test("works when storage is blocked", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/sites/network-simulator/?net=home");
  await expect(page.locator("html")).toHaveAttribute("data-ready", /3d|flat/);
  await tab(page, "packet");
  await k(page, "send").click();
  await expect(page.locator("#verdict")).toBeVisible();
});

test("without WebGL the flat map takes over", async ({ page, problems }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function get(type, ...rest) {
      return String(type).includes("webgl") ? null : real.call(this, type, ...rest);
    };
  });
  await page.addInitScript((ns) => localStorage.setItem(`${ns}lang`, "en"), NS);
  await page.goto("/sites/network-simulator/");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "flat");
  await expect(page.locator("#flat .dev")).toHaveCount(20);
  await expect(page.locator("#view-help")).toContainText("cannot show 3D");
  await expect(k(page, "v3d")).toBeDisabled();
  // three.js itself reports the missing WebGL on the console; anything else is a fault.
  expect(problems.filter((p) => !/WebGL/i.test(p))).toEqual([]);
  problems.length = 0;
});

test.describe("3D", () => {
  test("draws, picks a device by click, turns and zooms from the keyboard", async ({ page }) => {
    await open(page, { view: "3d" });
    const canvas = page.locator("#canvas");
    await expect.poll(async () => Number(await canvas.getAttribute("data-frames"))).toBeGreaterThan(0);
    await expect(page.locator(".tag3d", { hasText: "Edge firewall" })).toBeVisible();
    await canvas.scrollIntoViewIfNeeded();
    const [x, y] = await page.evaluate(() => window.__netsim.toPx("r2"));
    await canvas.click({ position: { x, y } });
    await expect(k(page, "pick")).toHaveValue("r2");
    await expect(page.locator(".tag3d.sel")).toHaveText("Office router");
    await canvas.focus();
    const [turn, far] = [await canvas.getAttribute("data-turn"), Number(await canvas.getAttribute("data-far"))];
    await page.keyboard.press("ArrowRight");
    await expect(canvas).not.toHaveAttribute("data-turn", turn);
    await page.keyboard.press("+");
    expect(Number(await canvas.getAttribute("data-far"))).toBeLessThan(far);
    await k(page, "home").click();
    await expect(canvas).toHaveAttribute("data-turn", turn);
  });

  test("dragging turns the view, and in the Build tab it moves a device", async ({ page }) => {
    await open(page, { view: "3d" });
    const canvas = page.locator("#canvas");
    await canvas.scrollIntoViewIfNeeded();
    const drag = async (id) => {
      const [x, y] = await page.evaluate((i) => window.__netsim.toPx(i), id);
      const box = await canvas.boundingBox();
      await page.mouse.move(box.x + x, box.y + y);
      await page.mouse.down();
      await page.mouse.move(box.x + x + 60, box.y + y + 30, { steps: 4 });
      await page.mouse.up();
    };
    const before = (await net(page)).nodes.find((n) => n.id === "r2");
    const turn = await canvas.getAttribute("data-turn");
    await drag("r2");
    await expect(canvas).not.toHaveAttribute("data-turn", turn);
    expect((await net(page)).nodes.find((n) => n.id === "r2")).toEqual(before);
    await tab(page, "build");
    await canvas.scrollIntoViewIfNeeded();
    await drag("r2");
    const after = (await net(page)).nodes.find((n) => n.id === "r2");
    expect([after.x, after.z]).not.toEqual([before.x, before.z]);
    await k(page, "undo").click();
    expect((await net(page)).nodes.find((n) => n.id === "r2")).toEqual(before);
  });

  test("traffic moves while the clock runs and rests when it is paused", async ({ page }) => {
    await open(page, { view: "3d" });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const frames = async () => Number(await page.locator("#canvas").getAttribute("data-frames"));
    await page.locator("#canvas").scrollIntoViewIfNeeded();
    await k(page, "step").click();
    await k(page, "play").click();
    const n = await frames();
    await expect.poll(frames, { timeout: 15000 }).toBeGreaterThan(n + 3);
    await k(page, "play").click();
    await expect.poll(async () => {
      const a = await frames();
      await page.waitForTimeout(250);
      return (await frames()) - a;
    }).toBe(0);
  });

  test("switching between 3D and the flat map keeps the choice", async ({ page }) => {
    await open(page, { view: "3d" });
    await k(page, "vflat").click();
    await expect(page.locator("#flat svg")).toBeVisible();
    await expect(page.locator("#canvas")).toBeHidden();
    await page.locator('#flat .dev[data-id="db"]').click();
    await expect(k(page, "pick")).toHaveValue("db");
    await k(page, "v3d").click();
    await expect(page.locator("#canvas")).toBeVisible();
    await expect(page.locator(".tag3d.sel")).toHaveText("Database");
  });
});

for (const lang of ["sv", "en"]) {
  for (const [width, size] of [[320, "m"], [360, "l"], [820, "m"], [1280, "l"]]) {
    test(`no sideways scrolling and large enough controls: ${lang}, ${width} px, text ${size}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 740 });
      await open(page, { url: "?m=worm", lang, local: { [`${NS}size`]: size } });
      await run(page, 12);
      for (const id of TABS) {
        await tab(page, id);
        if (id === "packet") await k(page, "send").click();
        const found = await page.evaluate(() => {
          const shown = (el) => el.checkVisibility() && !el.closest("svg, .sr, .scroll, .code");
          const wide = [...document.querySelectorAll("main *, header *")].filter((el) => shown(el) && el.getBoundingClientRect().right > innerWidth + 0.5).map((el) => `${el.tagName}.${el.className}`);
          const small = [...document.querySelectorAll("button, select, input:not(.sr), summary, .btn")].filter((el) => el.checkVisibility()).filter((el) => {
            const b = (el.type === "checkbox" ? el.closest("label") : el).getBoundingClientRect();
            return b.height < 43.5 || b.width < 43.5;
          }).map((el) => `${el.tagName} ${el.dataset.k ?? el.id}`);
          return { wide, small, over: document.documentElement.scrollWidth - innerWidth };
        });
        expect(found, id).toEqual({ wide: [], small: [], over: 0 });
      }
    });
  }
}

test("on a phone a tap picks a device in 3D", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, reducedMotion: "reduce", locale: "sv-SE" });
  const page = await context.newPage();
  await page.goto("/sites/network-simulator/");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "3d");
  await page.locator("#canvas").scrollIntoViewIfNeeded();
  const [x, y] = await page.evaluate(() => window.__netsim.toPx("db"));
  await page.locator("#canvas").tap({ position: { x, y } });
  await expect(k(page, "pick")).toHaveValue("db");
  await context.close();
});
