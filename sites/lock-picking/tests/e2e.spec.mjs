import { colours, expect, hud, k, NS, open, run, set, state, test } from "./helpers.mjs";

const say = (page) => page.locator("#say");
/** Moves the real mouse to a height at a pin. */
const mouse = async (page, pin, mm) => {
  const box = await page.locator("#canvas").boundingBox();
  const [x, y] = await page.evaluate(([i, m]) => window.__site.at(i, m), [pin, mm]);
  await page.mouse.move(box.x + x, box.y + y);
};
const ready = (page) => page.locator("#canvas").evaluate((el) => el.scrollIntoView({ block: "center" }));
/** Picks the lock with the mouse, one binding pin at a time. D must already be down. */
async function pick(page, most = 12) {
  await run(page, 20);
  for (let n = 0; n < most; n += 1) {
    const s = await state(page);
    if (s.open || !s.bound.length) break;
    const [pin] = s.bound;
    await mouse(page, pin, -1);
    await run(page, 40);
    for (let mm = 0; mm < 5 && !(await state(page)).pins[pin].set; mm += 0.25) {
      await mouse(page, pin, mm);
      await run(page, 6);
    }
    await mouse(page, pin, -1);
    await run(page, 30);
  }
  await run(page, 60);
}

test("the mouse picks the lock while D is held, and letting go drops the pins", async ({ page }) => {
  await open(page);
  await ready(page);
  await k(page, "lock-pad").click();
  await k(page, "is-hints").check();
  await expect(say(page)).toContainText("Hold D");
  await page.keyboard.down("d");
  await expect(k(page, "hold")).toHaveAttribute("aria-pressed", "true");
  await expect(say(page)).toContainText("is binding");
  await pick(page, 2);
  await expect(hud(page, "pins")).toContainText("2 / 4");
  await page.keyboard.up("d");
  await expect(hud(page, "pins")).toContainText("0 / 4");
  await expect(say(page)).toContainText("You let go of D");
  await page.keyboard.down("d");
  await pick(page);
  await expect(say(page)).toContainText("Open! It took");
  await expect(hud(page, "angle")).toContainText("90°");
  expect(new Set((await state(page)).pins.map((p) => p.drive)).size).toBe(1); // all in line
  await page.keyboard.up("d");
  expect(await state(page)).toMatchObject({ open: true, jams: 0, goals: ["open", "clean"] });
  expect(await colours(page)).toBeGreaterThan(20);
  await page.reload();
  expect((await state(page)).best.pad).toBeGreaterThan(0);
  await expect(page.locator("#goal-clean")).toHaveClass("done");
});

test("a loose pin shakes as soon as the pick touches it, and the right one is still", async ({ page }) => {
  await open(page, { motion: "no-preference" });
  await k(page, "lock-door").click();
  await ready(page);
  await page.keyboard.down("d");
  await expect(say(page)).toContainText("If it shakes it is wrong");
  const s = await state(page);
  expect(s.bound).toHaveLength(1);
  expect([...s.bound, ...s.loose].sort()).toEqual([0, 1, 2, 3, 4]);
  expect(s.shaky).toEqual([]);
  // The colours in a thin strip across the point of a pin change from one moment to the next only if it shakes.
  const moves = (pin) => page.evaluate((i) => {
    const c = document.getElementById("canvas");
    const k2 = c.width / c.clientWidth;
    const [x, y] = window.__site.at(i, 0.5);
    const copy = new OffscreenCanvas(Math.round(48 * k2), 2).getContext("2d", { willReadFrequently: true });
    const looks = new Set();
    for (let n = 0; n < 12; n += 1) {
      window.__site.run(1);
      copy.drawImage(c, -Math.round((x - 24) * k2), -Math.round(y * k2));
      looks.add(copy.getImageData(0, 0, copy.canvas.width, 2).data.join());
    }
    return looks.size;
  }, pin);
  const feel = async (pin, mm = -0.3) => {
    await mouse(page, pin, -1);
    await run(page, 40);
    await mouse(page, pin, mm);
    await run(page, 40);
  };
  await run(page, 40);
  for (const pin of s.loose) expect(await moves(pin)).toBe(1); // nothing is touched yet
  for (const pin of s.loose) {
    await feel(pin);
    expect((await state(page)).pins[pin].lift).toBe(0);
    expect(await moves(pin)).toBeGreaterThan(5);
    expect(await moves(s.bound[0])).toBe(1);
    await expect(say(page)).toContainText(`Pin ${pin + 1} shakes`);
  }
  await feel(s.bound[0]);
  for (const pin of [...s.bound, ...s.loose]) expect(await moves(pin)).toBe(1);
  await expect(say(page)).toContainText(`Pin ${s.bound[0] + 1} is still`);
  await mouse(page, s.bound[0], -1);
  await run(page, 40);
  await k(page, "is-shake").uncheck();
  await ready(page);
  await feel(s.loose[0]);
  expect(await moves(s.loose[0])).toBe(1);
  await expect(say(page)).toContainText("Look for the one that binds");
});

test("with reduced motion nothing shakes, and loose pins are marked instead", async ({ page }) => {
  await open(page);
  await k(page, "lock-door").click();
  await page.keyboard.down("d");
  await run(page, 20);
  await ready(page);
  const [pin] = (await state(page)).loose;
  await mouse(page, pin, 0.2);
  await expect(say(page)).toContainText(`Pin ${pin + 1} is loose (~)`);
  const shot = () => page.locator("#canvas").evaluate((c) => c.toDataURL());
  await run(page, 30);
  const before = await shot();
  await run(page, 7);
  expect(await shot()).toBe(before);
});

test("a pin in place turns green and stays up without a sound", async ({ page }) => {
  await open(page);
  await ready(page);
  await page.keyboard.down("d");
  await run(page, 20);
  const [pin] = (await state(page)).bound;
  const colour = () => page.evaluate((i) => {
    const c = document.getElementById("canvas");
    const k2 = c.width / c.clientWidth;
    const [x, y] = window.__site.at(i, window.__site.state().pins[i].drive + 0.8);
    const copy = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
    copy.drawImage(c, -Math.round(x * k2), -Math.round(y * k2));
    return [...copy.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, pin);
  const [red, , blue] = await colour();
  expect(red).toBeGreaterThan(blue + 60); // brass
  await pick(page, 1);
  const s = await state(page);
  expect(s.pins[pin].set).toBe(true);
  expect(s.clicks).toBe(0);
  const [r, g, b] = await colour();
  expect(g).toBeGreaterThan(Math.max(r, b) + 30);
  expect(s.pins[pin]).toMatchObject({ lift: 0, drive: s.pins[pin].need }); // it stays up after the pick has gone down
});

test("one click is heard, and only when every pin is in place and the lock opens", async ({ page }) => {
  await open(page);
  await ready(page);
  await page.keyboard.down("d");
  await pick(page, 5);
  expect(await state(page)).toMatchObject({ open: false, clicks: 0 });
  await pick(page);
  expect(await state(page)).toMatchObject({ open: true, clicks: 1 });
  const loudest = await page.evaluate(async () => {
    const { sing } = await import(new URL("sound.js", location.href).href);
    const audio = new OfflineAudioContext(1, 22050, 44100);
    sing(audio);
    return (await audio.startRendering()).getChannelData(0).reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  });
  expect(loudest).toBeGreaterThan(0.3);
  expect(loudest).toBeLessThan(1);
});

test("lifting a shaking pin too far starts everything over, unless that is turned off", async ({ page }) => {
  await open(page);
  await ready(page);
  await page.keyboard.down("d");
  await pick(page, 2);
  const s = await state(page);
  expect(s.pins.filter((p) => p.set)).toHaveLength(2);
  const wrong = async () => {
    const [pin] = (await state(page)).loose;
    await mouse(page, pin, -1);
    await run(page, 40);
    await mouse(page, pin, 5);
    await run(page, 90);
  };
  await mouse(page, s.loose[0], -1);
  await run(page, 40);
  await mouse(page, s.loose[0], 1);
  await expect(say(page)).toContainText("if you go further you have to start over");
  await wrong();
  await expect(say(page)).toContainText("Too far!");
  await expect(hud(page, "pins")).toContainText("0 / 6");
  expect(await state(page)).toMatchObject({ slip: true, jams: 1 });
  await mouse(page, s.loose[0], -1); // the mouse goes down, and the next try works
  await run(page, 40);
  expect((await state(page)).slip).toBe(false);
  await pick(page);
  expect(await state(page)).toMatchObject({ open: true, clicks: 1 });
  await page.keyboard.up("d");
  await k(page, "again").click();
  await k(page, "is-strict").uncheck();
  await ready(page);
  await page.keyboard.down("d");
  await pick(page, 2);
  await wrong();
  expect(await state(page)).toMatchObject({ slip: false, jams: 0 });
  expect((await state(page)).pins.filter((p) => p.set)).toHaveLength(2);
});

test("which pin is right is drawn again at every new try, unless that is turned off", async ({ page }) => {
  await open(page);
  await k(page, "lock-master").click();
  const tries = async () => {
    const seen = new Set();
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.down("d");
      await run(page, 20);
      seen.add((await state(page)).bound[0]);
      await page.keyboard.up("d");
      await run(page, 60);
    }
    return seen.size;
  };
  expect(await tries()).toBeGreaterThan(1);
  await k(page, "is-mix").uncheck();
  expect(await tries()).toBe(1);
});

test("moving the mouse without D sets nothing", async ({ page }) => {
  await open(page);
  await ready(page);
  await mouse(page, 0, 4);
  await run(page, 60);
  const s = await state(page);
  expect(s.pins[0].lift).toBe(s.pins[0].need); // no higher than the line, though the mouse is above it
  expect(s.pins.some((p) => p.set)).toBe(false);
  expect(s.time).toBe(0);
});

test("the wheel changes how hard D turns, and frees a spool pin", async ({ page }) => {
  await open(page);
  await k(page, "lock-safe").click();
  await set(page, "count", 1);
  await set(page, "spool", 1);
  await set(page, "force", 0.65);
  await ready(page);
  await mouse(page, 0, -1);
  await page.keyboard.down("D"); // capitals work too
  await run(page, 20);
  await mouse(page, 0, 4.4);
  await run(page, 90);
  await expect(say(page)).toContainText("Spool pin 1 has caught");
  expect((await state(page)).angle).toBeCloseTo(10, 5);
  const top = await page.evaluate(() => scrollY);
  for (let i = 0; i < 3; i += 1) await page.mouse.wheel(0, 100);
  await expect.poll(async () => (await state(page)).want.force).toBe(0.5);
  expect(await page.evaluate(() => scrollY)).toBe(top);
  await run(page, 120);
  await expect(page.locator("#goal-spool")).toHaveClass("done");
  await page.keyboard.up("D");
  await page.mouse.wheel(0, 100);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(top);
});

test("the arrow keys can do everything the mouse can", async ({ page }) => {
  await open(page);
  await page.locator("#canvas").focus();
  await page.keyboard.down("d");
  await run(page, 20);
  for (let n = 0; n < 6; n += 1) {
    const [pin] = (await state(page)).bound;
    for (let i = 0; i < 7; i += 1) await page.keyboard.press("ArrowLeft");
    for (let i = 0; i < pin; i += 1) await page.keyboard.press("ArrowRight");
    await run(page, 30);
    expect((await state(page)).want.x).toBeCloseTo(pin, 9);
    for (let i = 0; i < 30 && !(await state(page)).pins[pin].set; i += 1) {
      await page.keyboard.press("ArrowUp");
      await run(page, 5);
    }
    await page.keyboard.press("ArrowLeft");
    await run(page, 30);
  }
  await run(page, 60);
  await expect(say(page)).toContainText("Open!");
});

test("D can stay down after one press, and the button does the same", async ({ page }) => {
  await open(page);
  await k(page, "is-latch").check();
  await page.keyboard.press("d");
  expect((await state(page)).want.down).toBe(true);
  await k(page, "hold").click();
  expect((await state(page)).want.down).toBe(false);
  await k(page, "is-latch").uncheck();
  await k(page, "hold").hover();
  await page.mouse.down();
  await expect(k(page, "hold")).toHaveText("Turning …");
  await page.mouse.up();
  expect((await state(page)).want.down).toBe(false);
  await k(page, "hold").focus();
  await page.keyboard.down("Space");
  expect((await state(page)).want.down).toBe(true);
  await page.keyboard.up("Space");
  expect((await state(page)).want.down).toBe(false);
});

test("D never sticks when the window loses focus", async ({ page }) => {
  await open(page);
  await page.keyboard.down("d");
  expect((await state(page)).want.down).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  expect((await state(page)).want.down).toBe(false);
});

test("the right key opens and the wrong key stops", async ({ page }) => {
  await open(page);
  await k(page, "lock-door").click();
  await k(page, "tool-wrong").click();
  await page.keyboard.down("d");
  await run(page, 200);
  await expect(say(page)).toContainText("Wrong key");
  await expect(page.locator("#goal-wrong")).toHaveClass("done");
  await page.keyboard.up("d");
  await k(page, "tool-key").click();
  await page.keyboard.down("d");
  await run(page, 200);
  await expect(say(page)).toContainText("The right key lifts every pin");
  expect(await state(page)).toMatchObject({ open: true, goals: ["wrong"], best: {} }); // a key is not picking
});

test("the lock can be rebuilt pin by pin", async ({ page }) => {
  await open(page);
  await set(page, "count", 6);
  await set(page, "spool", 5);
  await set(page, "serrated", 4);
  let s = await state(page);
  expect(s).toMatchObject({ kind: "own", spec: { count: 6, spool: 5, serrated: 1 } });
  await set(page, "count", 3);
  s = await state(page);
  expect(s.spec).toMatchObject({ count: 3, spool: 3, serrated: 0 });
  await k(page, "edit-2").click();
  await k(page, "type-plain").click();
  s = await state(page);
  expect(s.pins[2]).toMatchObject({ type: "plain" });
  await k(page, "type-spool").click();
  expect((await state(page)).pins[2]).toMatchObject({ type: "spool" });
  await k(page, "new").click();
  expect((await state(page)).spec).toMatchObject({ count: 3, spool: 3 });
});

test("only the pick is seen in the hard way, and it can still be opened", async ({ page }) => {
  await open(page);
  await k(page, "lock-pad").click();
  await k(page, "see-pick").click();
  await ready(page);
  await expect(hud(page, "pins")).toContainText("?");
  await page.keyboard.down("d");
  await run(page, 20);
  await expect(say(page)).toContainText("Feel your way");
  await pick(page);
  await page.keyboard.up("d");
  await expect(page.locator("#goal-blind")).toHaveClass("done");
});

test("odd saved values are ignored", async ({ page }) => {
  await open(page, { local: { [`${NS}goals`]: "constructor,open", [`${NS}times`]: "door:x,__proto__:3,pad:-1,first:4.2" } });
  expect(await state(page)).toMatchObject({ goals: ["open"], best: { first: 4.2 } });
  expect(Object.keys((await state(page)).best)).toEqual(["first"]);
});

test("the phone vibrates while a finger feels a wrong pin, and not at the right one", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.pulses = 0;
    Navigator.prototype.vibrate = () => Boolean(window.pulses += 1);
  });
  await open(page);
  await k(page, "is-latch").check();
  await page.keyboard.press("d");
  await run(page, 20);
  const s = await state(page);
  /** A finger drags the pick from under a pin up against it, and time goes on. */
  const feel = (pin) => page.evaluate((i) => {
    const el = document.getElementById("canvas");
    el.setPointerCapture = () => {};
    const send = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "touch", clientX: x, clientY: y, bubbles: true }));
    const { want } = window.__site.state();
    const [x0, y0] = window.__site.at(want.x, want.y);
    const go = (x, y) => {
      send("pointermove", x + 100, y + 100);
      window.__site.run(40);
    };
    send("pointerdown", x0 + 100, y0 + 100);
    go(...window.__site.at(want.x, -2));
    go(...window.__site.at(i, -2));
    window.pulses = 0;
    go(...window.__site.at(i, -0.3));
    const { pulses } = window;
    send("pointerup", 0, 0);
    return pulses;
  }, pin);
  expect(await feel(s.loose[0])).toBeGreaterThan(0);
  expect((await state(page)).pins[s.loose[0]].lift).toBe(0);
  expect(await feel(s.bound[0])).toBe(0);
  await k(page, "is-buzz").uncheck();
  expect(await feel(s.loose[1])).toBe(0);
  await context.close();
});

test("a finger pushes the pick along while the button is held", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await open(page);
  await page.locator("#canvas").evaluate((el) => {
    const send = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "touch", clientX: x, clientY: y, bubbles: true }));
    el.setPointerCapture = () => {};
    send("pointerdown", 200, 200);
    send("pointermove", 260, 130);
    send("pointerup", 260, 130);
  });
  await run(page, 60);
  const { want } = await state(page);
  expect(want.x).toBeGreaterThan(-0.7);
  expect(want.y).toBeGreaterThan(0);
  await context.close();
});
