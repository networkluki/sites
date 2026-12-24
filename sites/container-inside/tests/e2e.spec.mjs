// The page as a visitor uses it: the walls, images, the way in, limits, risks, the run line, missions, and
// what happens with bad links, broken or blocked storage, the keyboard and less motion.
import { runLimits } from "../limits.js";
import { NS, PAGE, expect, expectNoBrokenNumbers, explain, open, playing, solved, step, stored, test } from "./helpers.mjs";

const LEAK = runLimits({ load: "leak", memory: 128, cpu: 0.5, pids: 100 }, 300).step; // steps until the program is killed
const calm = { reducedMotion: "reduce" };
const pressed = (page, group) => page.locator(`#${group} [aria-pressed=true]`).evaluateAll((list) => list.map((el) => el.dataset.wall ?? el.dataset.view));

test.describe("the walls", () => {
  test.beforeEach(({ page }) => page.emulateMedia(calm));

  test("a wall goes up, both panes change, and the leak is gone", async ({ page }) => {
    await open(page);
    await expect(page.locator("#reach-count")).toHaveText("16 of 17 reach the machine");
    await expect(page.locator("#inside .leak").first()).toContainText("init");
    await expect(page.locator("#inside .leak .sr-only").first()).not.toBeEmpty();
    await page.locator("#wall-net").click();
    expect(await pressed(page, "views")).toEqual(["net"]);
    await expect(page.locator("#inside")).toContainText("10.99.0.2/24");
    await expect(page.locator("#inside .leak")).toHaveCount(0);
    await expect(page.locator("#host .self").first()).toContainText("br-demo");
    // One wall alone: root can still step into the namespaces of another process.
    await expect(page.locator('#questions [data-q="ifaces"] .q-answer')).toHaveText("yes, detour");
    await expect(page.locator('#questions [data-q="files"] .q-answer')).toHaveText("yes, outside");
    await expect(page.locator("#wall-count")).toHaveText("1 of 11 walls");
    // Exactly one of the stacked texts can be seen, and it is the right one.
    for (const [id, text] of [["view-text", "virtual cable"], ["wall-text", "Its own network"], ["limit-state", "Not started"]]) {
      await expect(page.locator(`#${id} > :visible`), id).toHaveCount(1);
      await expect(page.locator(`#${id} > :visible`)).toContainText(text);
    }
    await expect(page.locator("#live")).toContainText("reach the machine");
    await page.locator("#wall-net").click();
    await expect(page.locator("#inside .leak").first()).toContainText("127.0.0.1");
    expect(await pressed(page, "walls")).toEqual([]);
  });
  test("next wall, the presets, and a switch that waits for another wall", async ({ page }) => {
    await open(page);
    for (let i = 0; i < 11; i += 1) await page.locator("#next").click();
    expect((await pressed(page, "walls")).length).toBe(11);
    await page.locator("#next").click();
    await expect(page.locator("#reach-count")).toHaveText("0 of 17 reach the machine");
    await page.locator("#preset-docker").click();
    expect(await pressed(page, "walls")).toEqual(["mnt", "pid", "uts", "ipc", "net", "caps", "seccomp"]);
    await page.locator("#preset-none").click();
    await page.locator("#wall-ro").click();
    await expect(page.locator("#wall-ro")).toHaveClass(/waits/);
    await expect(page.locator("#wall-text > .on")).toContainText("waits");
    await expect(page.locator('#questions [data-q="write"]')).toHaveAttribute("data-a", "host");
  });
  test("when one thing is enough to take over the machine, no other answer is a plain no", async ({ page }) => {
    await open(page);
    await page.locator("#preset-docker").click();
    await expect(page.locator("#reach-over > :visible")).toHaveText("Nothing that reaches the machine here is enough by itself to take it over.");
    // Without the wall Processes that sentence would say too much: files of ordinary users are reached by way of /proc.
    await page.locator("#wall-pid").click();
    await expect(page.locator("#reach-over > :visible")).toContainText("it read and changed the private files of an ordinary user");
    await expect(page.locator('#questions [data-q="files"] .q-answer')).toHaveText("not directly");
    await page.locator("#wall-pid").click();
    await expect(page.locator('#questions [data-q="files"] .q-answer')).toHaveText("no");
    await page.locator("#wall-seccomp").click();
    await expect(page.locator("#reach-over > :visible")).toHaveCount(1);
    await expect(page.locator("#reach-over > :visible")).toContainText("take over the whole machine: change the kernel's settings. After");
    await expect(page.locator('#questions [data-q="files"] .q-answer')).toHaveText("not directly");
    await expect(page.locator("#live")).toContainText("take over the whole machine");
    expect(await page.locator("#questions .q-answer").allTextContents()).not.toContain("no");
    await page.locator("#wall-user").click();
    await expect(page.locator('#questions [data-q="settings"] .q-answer')).toHaveText("no");
  });
  test("the commands follow the walls, and what they make is taken away again", async ({ page }) => {
    await open(page);
    await page.locator("#commands > summary").click();
    await expect(page.locator("#command-list")).not.toContainText("cgroup");
    await page.locator("#wall-cg").click();
    await page.locator("#wall-net").click();
    await expect(page.locator("#command-list")).toContainText("rmdir /sys/fs/cgroup/demo");
    await expect(page.locator("#command-list")).toContainText("--net");
    // First of all: is anything in the way?
    await expect(page.locator("#command-list > h4").first()).toHaveText("Look first: is anything in the way?");
    await expect(page.locator("#command-list .checks code")).toHaveText(["ls -d /sys/fs/cgroup/demo", "cat /sys/fs/cgroup/cgroup.subtree_control", "pgrep -x web", "ip link show br-demo", "nft list table ip demo", "ip route show 10.99.0.0/24", "sysctl -ar 'ipv4.(ip_forward|conf.*[.](forwarding|accept_redirects))$'"]);
    for (const why of await page.locator("#command-list .why").allTextContents()) expect(why.trim()).not.toBe("");
    await expect(page.locator("#seccomp-note")).toBeHidden();
    await page.locator("#wall-seccomp").click();
    await expect(page.locator("#seccomp-note")).toBeVisible();
  });
  test("each part of the commands is copied alone, and there is no button for all of it", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    for (const wall of ["mnt", "net", "cg"]) await page.locator(`#wall-${wall}`).click();
    await page.locator("#commands > summary").click();
    const buttons = page.locator("#commands button");
    await expect(buttons).toHaveCount(7);
    expect(await buttons.evaluateAll((list) => list.map((b) => b.dataset.part))).toEqual(["checks", "before", "start", "inside", "network", "networkBack", "cleanup"]);
    const lists = page.locator("#command-list .commands");
    for (let i = 0; i < 7; i += 1) {
      await buttons.nth(i).click();
      await expect(page.locator("#toast")).toContainText("Copied");
      const text = await page.evaluate(() => navigator.clipboard.readText());
      expect(text, "exactly what is shown above the button").toBe((await lists.nth(i).locator("code").allTextContents()).join("\n"));
      // Only the third part goes into the new shell, and it begins with the proof that it is there.
      expect(text.includes("pivot_root"), `part ${i}`).toBe(i === 3);
      expect(text.startsWith('[ "$DEMO_OUT" ] && [ "$DEMO_OUT" != '), `part ${i}`).toBe(i === 3);
      expect(/\bunshare --mount/.test(text), `part ${i}`).toBe(i === 2);
    }
    // What to do when unshare prints an error stands beside it.
    await expect(page.locator("#command-list")).toContainText("If unshare prints an error");
  });
  test("the link brings back the walls and the choices", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await open(page);
    await page.locator("#wall-user").click();
    await page.locator("#publish").selectOption("host");
    await page.locator("#share").click();
    await expect(page.locator("#toast")).toContainText("Link copied");
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toContain("#w=00000100000&v=user&p=host");
    const other = await context.newPage();
    await other.goto(link);
    await expect(other.locator("#wall-user")).toHaveAttribute("aria-pressed", "true");
    await expect(other.locator("#publish")).toHaveValue("host");
  });
  test("Swedish and English: chosen by the browser, switched, and remembered", async ({ browser }) => {
    const context = await browser.newContext({ locale: "sv-SE" });
    const page = await context.newPage();
    await page.goto(PAGE);
    await expect(page.locator("h1")).toHaveText("Containrar inifrån");
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await page.locator("#wall-mnt").click();
    await page.locator("[data-ui-lang=en]").click();
    await expect(page.locator("h1")).toHaveText("Containers from the Inside");
    await expect(page).toHaveTitle("Containers from the Inside");
    await expect(page.locator("#wall-mnt")).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await context.close();
  });
});

test.describe("images, the network and the limits", () => {
  test.beforeEach(({ page }) => page.emulateMedia(calm));

  test("two containers share an image: copied up in one, untouched in the other", async ({ page }) => {
    await open(page);
    const act = async (op, file) => {
      if (file) await page.locator("#file").selectOption(file);
      await page.locator(`[data-op="${op}"]`).click();
    };
    await act("read", "/app/config");
    await expect(page.locator("#ov-text")).toHaveText("color=red");
    await act("change");
    await expect(page.locator("#ov-log")).toContainText("copied up");
    await expect(page.locator(".layer.upper").first()).toContainText("/app/config");
    await expect(page.locator(".layer.upper").nth(1)).not.toContainText("/app/config");
    await page.locator('#who [data-who="b"]').click();
    await act("read");
    await expect(page.locator("#ov-text")).toHaveText("color=red");
    await act("delete");
    await expect(page.locator(".layer.upper").nth(1).locator(".gone")).toContainText("/app/config");
    await expect(page.locator(".layer.merged").nth(1)).not.toContainText("/app/config");
    await expect(page.locator(".layer.merged").first()).toContainText("/app/config");
    expect(await solved(page)).toEqual(["whiteout"]);
    await page.locator("#ov-reset").click();
    await expect(page.locator(".gone")).toHaveCount(0);
  });
  test("a build, a changed file, another order, and a layer that stays open", async ({ page }) => {
    await open(page);
    const states = () => page.locator("#dockerfile .step").evaluateAll((list) => list.map((el) => el.className.replace("step ", "")));
    await page.locator("#do-build").click();
    expect(await states()).toEqual(["from", "run", "run", "run", "meta"]);
    await page.locator("#build-result summary").nth(2).click();
    await page.locator("#edit").selectOption("code");
    await page.locator("#do-build").click();
    expect(await states()).toEqual(["from", "cached", "run", "run", "meta"]);
    await expect(page.locator("#build-result details").nth(2)).toHaveAttribute("open", "");
    await expect(page.locator("#build-result details").nth(1)).not.toHaveAttribute("open", "");
    await page.locator("#recipe").selectOption("order");
    await expect(page.locator("#build-result")).toContainText("Not built yet.");
    for (let i = 0; i < 2; i += 1) await page.locator("#do-build").click();
    expect(await states()).toEqual(["from", "cached", "cached", "cached", "run", "meta"]);
    expect(await solved(page)).toEqual(["cache"]);
    // A line that is moved takes the focus with it, and an impossible order says why.
    await page.locator('[data-move="3:-1"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-move="2:-1"]')).toBeFocused();
    await expect(page.locator("#dockerfile code").nth(2)).toHaveText("RUN npm ci");
    await page.locator("#reset-cache").click();
    await page.locator("#do-build").click();
    await expect(page.locator("#build-result .bad")).toBeVisible();
    expect(await states()).toEqual(["from", "run", "error", "skipped", "skipped", "skipped"]);
    await expectNoBrokenNumbers(page);
  });
  test("a secret that is deleted later is found in its layer", async ({ page }) => {
    await open(page, { hash: "#w=00000000000&r=secret" });
    await page.locator("#do-build").click();
    await expect(page.locator("#build-result .verdict")).toHaveClass(/bad/);
    await page.locator("#build-result summary").nth(2).click();
    await expect(page.locator("#build-result details[open]")).toContainText("NOT-A-REAL-TOKEN");
    await expect(page.locator("#build-result")).toContainText("sha256:efb861b4f6128ecd6e039dacc5cb6c473a48a9b16bc78f9d7c4f5ad2e793420b");
    await page.locator("#recipe").selectOption("mount");
    await page.locator("#do-build").click();
    await expect(page.locator("#build-result .verdict")).toHaveClass(/good/);
    await expect(page.locator("#build-result")).not.toContainText("NOT-A-REAL-TOKEN");
  });
  test("a packet gets past the filter for incoming traffic, and is stopped by a filter in the right place", async ({ page }) => {
    await open(page);
    await page.locator("#fw").selectOption("input");
    await expect(page.locator("#net-verdict")).toHaveClass(/through/);
    await expect(page.locator('[data-box="input"]')).toHaveAttribute("data-mark", "");
    await expect(page.locator('[data-box="dnat"]')).toHaveAttribute("data-mark", "pass");
    await expect(page.locator("#who-list li").nth(1)).toHaveClass("out"); // IPv6: docker-proxy, so the input chain is asked
    await page.locator("#fw").selectOption("user");
    await expect(page.locator("#net-verdict")).toHaveClass(/stopped/);
    await expect(page.locator('[data-box="forward"]')).toHaveAttribute("data-mark", "stop");
    await expect(page.locator("#who-list li").nth(1)).toHaveClass("in");
    await expect(page.locator("#rules")).toContainText("iptables -D DOCKER-USER");
    await page.locator("#backend").selectOption("nftables");
    await expect(page.locator("#rules")).not.toContainText("DOCKER-USER");
    await expect(page.locator("#rules")).toContainText("nft delete table inet my-docker");
    await page.locator("#publish").selectOption("local");
    await page.locator("#fw").selectOption("none");
    await expect(page.locator("#who-list li.in")).toHaveCount(1);
    expect(await solved(page)).toEqual(["past", "filter"]);
    await expectNoBrokenNumbers(page);
  });
  test("the limits: stepped to the end, with the files that belong to them", async ({ page }) => {
    await open(page);
    expect(await playing(page)).toBe("false");
    await expect(page.locator("#limit-files")).toContainText("134217728");
    await step(page, LEAK);
    await expect(page.locator("#limit-state > .on")).toContainText("137");
    expect(await solved(page)).toEqual(["oom"]);
    await page.locator("#load").selectOption("bomb");
    await page.locator("#memory").selectOption("0");
    await step(page, 30);
    await expect(page.locator('[data-meter="pids"]')).toHaveClass(/full/);
    await expect(page.locator('[data-meter="pids"] .meter-text')).toHaveText("100 of 100");
    await page.locator("#limit-reset").click();
    await expect(page.locator('[data-meter="pids"] .meter-text')).toHaveText("2 of 100");
    await expect(page.locator("#limit-files")).toContainText("memory.max      max");
    await expectNoBrokenNumbers(page);
  });
});

test("the limits play when asked, stop at the end, and pause off the screen", async ({ page }) => {
  await open(page);
  const seen = () => page.locator("#meters").textContent();
  const start = await seen();
  await page.locator("#play").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  expect(await seen(), "nothing moves by itself").toBe(start);
  await page.locator("#play").click();
  await expect(page.locator("#play-label")).toHaveText("Pause");
  await expect(page.locator("#limit-state > .on")).toContainText("137", { timeout: 20_000 });
  expect(await playing(page)).toBe("false");
  // Off the screen the clock stands still, and it goes on when it is seen again.
  await page.locator("#memory").selectOption("0");
  await page.locator("#play").click();
  const first = await seen();
  await expect.poll(seen).not.toBe(first);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(async () => {
    const before = await seen();
    await page.waitForTimeout(700);
    return (await seen()) === before;
  }).toBe(true);
  expect(await playing(page)).toBe("true");
  const still = await seen();
  await page.locator("#play").scrollIntoViewIfNeeded();
  await expect.poll(seen).not.toBe(still);
  await page.locator("#play").click();
  expect(await playing(page)).toBe("false");
});

test("the clock stops off the screen even if a frame was already on its way", async ({ page }) => {
  // The worst case: no frame can be called back.
  await page.addInitScript(() => { window.cancelAnimationFrame = () => {}; });
  await open(page);
  const seen = () => page.locator("#meters").textContent();
  const first = await seen();
  await page.locator("#play").click();
  await expect.poll(seen).not.toBe(first);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(async () => {
    const before = await seen();
    await page.waitForTimeout(700);
    return (await seen()) === before;
  }).toBe(true);
  expect(await playing(page), "it is still playing, only waiting").toBe("true");
});

test.describe("risks, the run line and the missions", () => {
  test.beforeEach(({ page }) => page.emulateMedia(calm));

  test("a risk card opens the builder with the hole it makes", async ({ page }) => {
    await open(page);
    await page.locator('[data-risk="host"]').click();
    await expect(page.locator("#sim")).toBeFocused();
    await expect(page.locator("#wall-net")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#wall-mnt")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#inside .leak").first()).toContainText("127.0.0.1");
    await expect(page.locator('[data-risk="socket"]')).toHaveCount(0);
    await page.locator("#measured").selectOption("pid-host");
    await expect(page.locator("#measured-result")).toContainText("Stop another program");
    await page.locator("#measured").selectOption("remap");
    await expect(page.locator("#measured-result li")).toHaveCount(0);
    await expect(page.locator("#measured-result")).toContainText("100000");
  });
  test("a run line is explained, unknown flags are called unknown, and nothing of it is kept", async ({ page }) => {
    await open(page);
    await explain(page, "docker run -d --privileged -v /var/run/docker.sock:/s -e DB_PASSWORD=hunter2 --frobnicate web:1");
    await expect(page.locator('[data-id="privileged"]')).toHaveClass(/is-danger/);
    await expect(page.locator('[data-id="socket"]')).toBeVisible();
    await expect(page.locator("#run-trouble")).toContainText("--frobnicate");
    await expect(page.locator("#run-result")).not.toContainText("hunter2");
    // What is read aloud says the sum and that a flag is unknown, once each.
    await expect(page.locator("#run-live")).toContainText(/^This line cannot be added up.*Dangerous: at least 2\..*--frobnicate is not a flag that this page knows/);
    expect((await page.locator("#run-live").textContent()).split("--frobnicate").length).toBe(2);
    // What stands after the unknown flag is only possible, and the same without anything certain gives no zero.
    await explain(page, "docker run --frobnicate --privileged web:1");
    await expect(page.locator('[data-id="privileged"]')).toHaveAttribute("data-maybe", "true");
    await expect(page.locator('[data-id="privileged"]')).toContainText("Possible");
    await expect(page.locator("#run-result .run-sum")).toHaveText("This line cannot be added up, because the page cannot read all of it. Possibly dangerous: 1.");
    await expect(page.locator("#run-trouble")).toContainText("An older or a newer version may know the flag");
    await explain(page, "docker run --frobnicate web:1");
    await expect(page.locator("#run-result .run-sum")).not.toContainText(/\d/);
    // A variable before the flags: nothing after it is passed over, and no zero is written.
    // What Podman's own filter stopped is said with the right, but not when the line turns the filter off.
    await explain(page, "podman run --cap-add PERFMON --cap-add BPF web:1");
    for (const id of ["capPerfmon", "capExtra"]) await expect(page.locator(`[data-id="${id}"]`)).toContainText("In a test with Podman 4.9.3 its filter for system calls stopped this.");
    for (const line of ["podman run --cap-add PERFMON --security-opt seccomp=unconfined web:1", "docker run --cap-add PERFMON web:1"]) {
      await explain(page, line);
      await expect(page.locator('[data-id="capPerfmon"]')).toContainText("only another program had in its memory.");
      await expect(page.locator('[data-id="capPerfmon"]')).not.toContainText("stopped this");
    }
    await explain(page, "docker run -d nginx:1 sh -c x");
    await expect(page.locator("#run-rest")).toContainText("3 words are handed to the program inside");
    await explain(page, "docker run -d $OPTS -v /var/run/docker.sock:/var/run/docker.sock --privileged nginx:1");
    await expect(page.locator("#run-rest")).toContainText("cannot tell what these 4 words are");
    await expect(page.locator("#run-result .run-sum")).toHaveText(/^This line cannot be added up.*Possibly dangerous: 2\./);
    for (const id of ["privileged", "socket"]) await expect(page.locator(`[data-id="${id}"]`)).toHaveAttribute("data-maybe", "true");
    await explain(page, "docker run \u2013privileged web:1");
    await expect(page.locator("#run-trouble")).toContainText("begins with a dash that is not the ordinary one");
    await expect(page.locator('[data-id="privileged"]')).toHaveAttribute("data-maybe", "true");
    await page.locator("#share").click();
    const kept = await page.evaluate(() => JSON.stringify({ ...window.localStorage, ...window.sessionStorage }) + window.location.href);
    expect(kept).not.toMatch(/hunter2|frobnicate|privileged/);
    await page.locator("[data-ui-lang=sv]").click();
    await expect(page.locator('[data-id="privileged"]')).toContainText("Farligt");
    await page.locator("#run-clear").click();
    await expect(page.locator("#run-line")).toHaveValue("");
    await expect(page.locator(".finding")).toHaveCount(0);
  });
  test("an example, a link or another language never takes away a line that the reader has typed", async ({ page }) => {
    await open(page, { local: { [`${NS}.progress`]: '{"v":1,"answers":{},"solved":["oom"]}' } });
    const [first, second] = ["docker run --name first web:1", "docker run --name second web:1"];
    await page.locator("#run-line").fill(first);
    await page.locator("#run-example").selectOption("good");
    await expect(page.locator("#run-line")).toHaveValue(/--read-only/);
    await expect(page.locator("#run-own")).toContainText("You can get it back");
    // From one example to another: there is nothing more to keep.
    await page.locator("#run-example").selectOption("risky");
    await expect(page.locator("#run-example option")).toHaveCount(5);
    await page.locator("#run-line").fill(second);
    await page.locator("#run-example").selectOption("web");
    await expect(page.locator("#run-example option")).toHaveCount(6);
    // A link that somebody sent changes the choices, and nothing else.
    await page.evaluate(() => { window.location.hash = "#w=11111011100&v=net&p=host"; });
    await expect(page.locator("#wall-net")).toHaveAttribute("aria-pressed", "true");
    expect(await solved(page)).toEqual(["oom"]);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.locator("[data-ui-lang=sv]").click();
    await page.locator("#run-example").selectOption({ label: "Din egen rad 1" });
    await expect(page.locator("#run-line")).toHaveValue(first);
    await expect(page.locator("#run-result")).toContainText("--name first");
    await page.locator("#run-example").selectOption({ label: "Din egen rad" });
    await expect(page.locator("#run-line")).toHaveValue(second);
    await page.locator("#run-example").selectOption({ label: "Din egen rad" });
    await expect(page.locator("#run-line")).toHaveValue(first);
    // In memory only, and "Clear" clears all of it.
    expect(await page.evaluate(() => JSON.stringify({ ...window.localStorage }) + window.location.href)).not.toMatch(/first|second/);
    await page.locator("#run-clear").click();
    await expect(page.locator("#run-example option")).toHaveCount(4);
    await expect(page.locator("#run-own")).toBeEmpty();
  });
  test("a hostile line at full length does not freeze the page, and little of it is read aloud", async ({ page }) => {
    await open(page);
    for (const part of ["--a", "-d ", "-v /$A:/x ", "--x1 --x2 --x3 --x4 --x5 --x6 --x7 --x8 --x9 ", "-e A=password= ", "://a:", "$("]) {
      const took = await page.evaluate((text) => {
        const [box, go] = [document.getElementById("run-line"), document.getElementById("run-go")];
        const started = performance.now();
        box.value = `docker run ${text.repeat(200_000 / text.length)}`.slice(0, 4000);
        go.click();
        void document.getElementById("run-result").getBoundingClientRect().height;
        box.value = `docker run ${text.repeat(200_000 / text.length)}`;
        go.click();
        return performance.now() - started;
      }, part);
      expect(took, part).toBeLessThan(3000);
      await expect(page.locator("#run-result")).toContainText("too long");
    }
    await explain(page, `docker run ${Array.from({ length: 300 }, (_, i) => `--x${i}`).join(" ")} web:1`);
    await expect(page.locator("#run-trouble")).toContainText("And 294 more unknown flags.");
    await expect(page.locator("#run-result .unknown")).toHaveCount(300);
    expect((await page.locator("#run-live").textContent()).length).toBeLessThan(1500);
  });
  test("what gets lost, where secrets can be read, and what a tighter container does to a real program", async ({ page }) => {
    await open(page);
    await expect(page.locator("#keep li")).toHaveCount(6);
    for (const text of ["Before Docker 23, docker volume prune deletes the named volumes too", "docker volume ls -f dangling=true", "docker container prune and docker system prune remove every stopped container"]) await expect(page.locator("#keep")).toContainText(text);
    await expect(page.locator("#keep")).toContainText("docker compose down -v deletes it");
    await expect(page.locator("#leaks")).toContainText("docker history shows the value");
    await expect(page.locator("#survives li")).toHaveCount(8);
    await expect(page.locator("#survives li").first()).toContainText("✕ Stops at once");
    await page.locator("#measured").selectOption("seccomp-off");
    await expect(page.locator("#measured-result")).toContainText("enough to take over the whole machine");
    await page.locator("#measured").selectOption("nnp");
    await expect(page.locator("#measured-result")).not.toContainText("take over");
    // Before the reader's own rules: what is there already?
    await page.locator("#fw").selectOption("both");
    await expect(page.locator("#rules h4").first()).toHaveText("Look first");
    await expect(page.locator("#rules pre").first()).toHaveText("ip route show default\nip -6 route show default\nnft list ruleset\niptables -S DOCKER-USER\nip6tables -S DOCKER-USER\nss -tlnp");
    for (const text of ["Change eth0 to that name", "No chain/target/match by that name", "Test from outside", "docker-proxy"]) await expect(page.locator("#rules")).toContainText(text);
    // The way back that comes by itself stands before the rules, and is called off after them.
    const lines = await page.locator("#rules pre").allTextContents();
    const at = (part) => lines.findIndex((text) => text.includes(part));
    expect([at("sleep 120; nft delete table inet my-filter"), at("table inet my-filter {"), at("nft list table inet my-filter"), lines.length - 1]).toEqual([1, at("table inet my-filter {"), lines.length - 2, at("iptables -D DOCKER-USER")]);
    expect(at("table inet my-filter {")).toBeGreaterThan(1);
    // An earlier timer is stopped before a new one is set, and at the end the reader sees whether the rules are still there.
    expect([lines[1].split("\n")[0], lines.at(-2)]).toEqual(["pkill -xf 'sh -c sleep 120; nft delete table inet my-filter'", "pkill -xf 'sh -c sleep 120; nft delete table inet my-filter'\nnft list table inet my-filter"]);
    await expect(page.locator("#network")).toContainText("flush ruleset");
    await expect(page.locator("#rules")).toContainText("lock yourself out");
  });
  test("code in a run line is shown as text", async ({ page }) => {
    await open(page);
    await explain(page, 'docker run --name "<img src=x onerror=alert(1)>" -v "/<b>x</b>:/a" "<script>alert(2)</script>:1"');
    await expect(page.locator("#run-result")).toContainText("<img src=x onerror=alert(1)>");
    expect(await page.locator("#run-result :is(img, script, b)").count()).toBe(0);
    await explain(page, "ls -l");
    await expect(page.locator("#run-result .bad")).toContainText("docker or podman");
    await page.locator("#run-example").selectOption("risky");
    await expect(page.locator(".finding.is-danger")).toHaveCount(3);
  });
  test("all ten missions can be solved, and are remembered", async ({ page }) => {
    await open(page);
    await expect(page.locator("#missions-score")).toHaveText(/0/);
    for (const id of ["mnt", "pid", "net", "user", "cg"]) await page.locator(`#wall-${id}`).click();
    expect(await solved(page)).toEqual(["alone", "five"]);
    for (const id of ["user", "cg", "uts", "ipc", "caps", "seccomp"]) await page.locator(`#wall-${id}`).click();
    await page.locator('[data-op="delete"]').click();
    await page.locator("#recipe").selectOption("order");
    await page.locator("#do-build").click();
    await page.locator("#edit").selectOption("code");
    await page.locator("#do-build").click();
    await page.locator("#recipe").selectOption("secret");
    await page.locator("#do-build").click();
    for (const fw of ["input", "user"]) await page.locator("#fw").selectOption(fw);
    await step(page, LEAK);
    // A finished example does not count: the line has to be changed.
    await page.locator("#run-example").selectOption("good");
    expect((await solved(page)).length).toBe(9);
    await explain(page, "docker run -d --user 1000 --read-only --memory 128m --cpus 1 --pids-limit 50 -p 127.0.0.1:8080:8080 web:1.2");
    expect((await solved(page)).length).toBe(10);
    await page.reload();
    expect((await solved(page)).length).toBe(10);
    expect(JSON.parse(await stored(page, "progress")).solved.length).toBe(10);
  });
  test("a mission leads to its place, the quiz answers and the glossary searches", async ({ page }) => {
    await open(page);
    await page.locator('[data-go="oom"]').click();
    await expect(page.locator("#limits")).toBeFocused();
    await page.locator("#quiz-list input").first().check();
    await expect(page.locator("#quiz-list .feedback")).toHaveCount(1);
    await expect(page.locator("#quiz-list input").first()).toBeFocused();
    await expect(page.locator("#quiz-score")).toContainText("12");
    await page.locator("#quiz-reset").click();
    await expect(page.locator("#quiz-list .feedback")).toHaveCount(0);
    await page.locator("#glossary-q").fill("whiteout");
    await expect(page.locator("#glossary-list dt").first()).toContainText(/whiteout/i);
    await page.locator("#glossary-q").fill("<zzz>");
    await expect(page.locator("#glossary-list dt")).toHaveCount(0);
  });
});

test.describe("robustness", () => {
  test.beforeEach(({ page }) => page.emulateMedia(calm));

  test("bad links are reported; corrupt progress is set aside once", async ({ page }) => {
    await open(page, { hash: "#w=11000000000&v=%3Cimg%3E&zz=1", local: { [`${NS}.progress`]: "{broken" } });
    await expect(page.locator("#wall-mnt")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#notice")).toContainText("Parts of the link");
    expect(await stored(page, "progress.backup")).toBe("{broken");
    expect(JSON.parse(await stored(page, "progress"))).toEqual({ v: 1, answers: {}, solved: [] });
    await page.locator("#notice-close").click();
    await expect(page.locator("#notice")).toBeHidden();
    await page.evaluate(() => (window.location.hash = "#w=00001000000&v=net"));
    await expect(page.locator("#wall-net")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#wall-mnt")).toHaveAttribute("aria-pressed", "false");
    // The name of a part of the page leaves the choices alone.
    await page.locator('[data-nav="quiz"]').click();
    await expect(page.locator("#wall-net")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#quiz-title")).toBeInViewport();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#notice")).toBeHidden();
    await expect(page.locator("#quiz-title")).toBeInViewport();
  });
  test("works when storage is blocked", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });
    });
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await page.locator("[data-ui-lang=sv]").click();
    await page.locator("#wall-mnt").click();
    await page.locator("#wall-pid").click();
    expect(await solved(page)).toEqual(["alone"]);
    await expect(page.locator("#notice")).toBeVisible();
    await page.locator("[data-ui-lang=en]").click();
    await expect(page.locator("#notice")).toContainText("does not let the page save");
  });
  test("the keyboard reaches everything, and shortcuts keep out of fields and can be turned off", async ({ page }) => {
    await open(page);
    await page.locator("#sim").focus();
    await page.keyboard.press("n");
    expect(await pressed(page, "walls")).toEqual(["mnt"]);
    await page.keyboard.press("d");
    expect((await pressed(page, "walls")).length).toBe(7);
    await page.keyboard.press("8");
    expect(await pressed(page, "views")).toEqual(["ipc"]);
    await page.keyboard.press("0");
    expect(await pressed(page, "walls")).toEqual([]);
    for (const field of ["#run-line", "#glossary-q"]) {
      await page.locator(field).focus();
      await page.keyboard.type("nd0");
      await expect(page.locator(field)).toHaveValue("nd0");
    }
    expect(await pressed(page, "walls")).toEqual([]);
    await page.locator("#run-line").fill("docker run web:1");
    await page.keyboard.press("Control+Enter");
    await expect(page.locator(".finding").first()).toBeVisible();
    await page.locator("#help summary").click();
    await page.locator("#shortcuts").uncheck();
    await page.locator("#sim").focus();
    await page.keyboard.press("n");
    expect(await pressed(page, "walls")).toEqual([]);
    expect(await stored(page, "shortcuts")).toBe("0");
    // Tab goes through the walls in the order in which they are built, and Enter or Space puts them up.
    await page.locator("#preset-all").focus();
    const order = [];
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press("Tab");
      order.push(await page.evaluate(() => document.activeElement.dataset.wall ?? document.activeElement.dataset.view));
    }
    expect(order).toEqual(["mnt", "pid", "uts", "ipc", "net", "user", "cg", "caps", "seccomp", "nnp", "ro", "ps"]);
    await page.locator("#wall-uts").focus();
    await page.keyboard.press("Space");
    await expect(page.locator("#wall-uts")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#wall-uts")).toBeFocused();
  });
  test("less motion: a note, and nothing starts by itself", async ({ page }) => {
    await open(page);
    await expect(page.locator("#reduced-note")).toBeVisible();
    expect(await playing(page)).toBe("false");
  });
  test("every control and picture has a name, ids are unique and links are safe", async ({ page }) => {
    await open(page);
    await page.locator("#do-build").click();
    await page.locator("#run-example").selectOption("web");
    const faults = await page.evaluate(() => {
      const out = [];
      const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
      out.push(...ids.filter((id, i) => ids.indexOf(id) !== i).map((id) => `double id ${id}`));
      for (const el of document.querySelectorAll("button, select, input, textarea")) if (!(el.getAttribute("aria-label") || el.textContent.trim() || el.labels?.length)) out.push(`no name: ${el.id}`);
      for (const attr of ["aria-labelledby", "aria-describedby", "for"]) for (const el of document.querySelectorAll(`[${attr}]`)) for (const id of el.getAttribute(attr).split(" ")) if (!document.getElementById(id)) out.push(`${attr} ${id}`);
      for (const a of document.querySelectorAll("a[href^='#']")) if (!document.getElementById(a.getAttribute("href").slice(1))) out.push(a.getAttribute("href"));
      for (const a of document.querySelectorAll("a[href^='http']")) if (!a.href.startsWith("https://") || !a.rel.includes("noopener")) out.push(a.href);
      for (const el of document.querySelectorAll("svg")) if (!(el.getAttribute("aria-hidden") === "true" || el.getAttribute("aria-label"))) out.push("svg");
      for (const el of document.querySelectorAll("[data-i18n]")) if (!el.textContent.trim()) out.push(`empty: ${el.dataset.i18n}`);
      if (document.querySelector("[style]")) out.push("inline style");
      return out;
    });
    expect(faults).toEqual([]);
  });
  test("the links to the other pages lead somewhere", async ({ page, request }) => {
    await open(page);
    const links = await page.locator("#more-list a").evaluateAll((list) => list.map((a) => a.href));
    expect(links.length).toBeGreaterThanOrEqual(4);
    for (const link of links) expect((await request.get(link)).status(), link).toBe(200);
    expect(await page.locator(".back").getAttribute("href")).toBe("../../");
  });
});
