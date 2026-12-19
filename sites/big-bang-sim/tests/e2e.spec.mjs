// Browser tests of the simulator. Nothing here depends on how fast the clock runs on the wall:
// tests wait for a state with polling assertions, and compare rates rather than durations.
// (FRAME_DELAY=150 delays every animation frame, to prove it; see helpers.mjs.)
import { readFileSync } from "node:fs";
import { EPOCHS, stopOf } from "../epochs.js";
import { formatEnergy, formatScale, formatTemperature } from "../format.js";
import { UI } from "../i18n.js";
import { formatRedshift } from "../readout.js";
import { SOURCE_IDS } from "../sources.js";
import { expect, expectNoBrokenNumbers, frames, logT, open, picture, playing, stored, test } from "./helpers.mjs";

const fixtures = JSON.parse(readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"));
const MAX = fixtures.clock.max;
const time = (page) => page.locator("#time");
const state = (page) => page.locator("#play-state");
const label = (page) => page.locator("#play-label");

/** Decades per millisecond of real time, measured over some frames while the clock runs. */
const rate = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const slider = document.getElementById("time");
        let count = 0;
        let t0 = 0;
        let v0 = 0;
        const next = (now) => {
          if (count === 0) {
            t0 = now;
            v0 = Number(slider.value);
          }
          count += 1;
          if (count > 24 && now - t0 > 300) resolve((Number(slider.value) - v0) / (now - t0));
          else window.requestAnimationFrame(next);
        };
        window.requestAnimationFrame(next);
      }),
  );

test.describe("start, play and pause", () => {
  test("starts paused at the beginning with a clear Start button", async ({ page }) => {
    await open(page);
    await expect(label(page)).toHaveText("Start");
    await expect(state(page)).toHaveText("Ready");
    expect(await playing(page)).toBe("false");
    expect(await logT(page)).toBe(-44);
    await expect(page.locator("#out-time")).toHaveText("1.0\u00a0×\u00a010⁻⁴⁴\u00a0s");
    await expect(page.locator("#hud-epoch")).toHaveText("Planck");
    await expect(page.locator("#stage-badge")).toHaveText("Physics unknown");
    await expect(page.locator("#out-temperature")).toHaveText("unknown");
    await frames(page, 6);
    expect(await logT(page), "nothing plays by itself").toBe(-44);
    expect(await playing(page)).toBe("false");
    expect(new URL(page.url()).hash).toBe("");
    await expectNoBrokenNumbers(page);
  });

  test("Play advances the time, Pause freezes it", async ({ page }) => {
    await open(page);
    await page.locator("#play").click();
    await expect(label(page)).toHaveText("Pause");
    await expect(state(page)).toHaveText("Playing");
    await expect.poll(() => logT(page)).toBeGreaterThan(-43.9);
    await page.locator("#play").click();
    await expect(label(page)).toHaveText("Play");
    await expect(state(page)).toHaveText("Paused");
    const before = { t: await logT(page), text: await page.locator("#out-time").textContent(), value: await time(page).getAttribute("aria-valuetext"), picture: await picture(page) };
    await frames(page, 8);
    const after = { t: await logT(page), text: await page.locator("#out-time").textContent(), value: await time(page).getAttribute("aria-valuetext"), picture: await picture(page) };
    expect(after).toEqual(before);
    expect(before.t).toBeGreaterThan(-44);
    // The address follows once the clock stands still.
    await expect.poll(() => new URL(page.url()).hash).toBe(`#t=${Number(before.t.toFixed(2))}`);
    // And it goes on from where it stopped.
    await page.locator("#play").click();
    await expect.poll(() => logT(page)).toBeGreaterThan(before.t);
  });

  test("the numbers on the page follow the clock while it plays", async ({ page }) => {
    await open(page, { hash: "#t=-13&v=4" });
    const first = await page.locator("#out-time").textContent();
    await page.locator("#play").click();
    await expect(page.locator("#out-time")).not.toHaveText(first);
    await expect(page.locator("#hud-epoch")).toHaveText("Quarks", { timeout: 15_000 });
    await expect(page.locator("#out-temperature")).toContainText("about 10");
    await expectNoBrokenNumbers(page);
  });

  test("at the end the clock stops at today, and Play starts over", async ({ page }) => {
    await open(page, { hash: "#t=17.3&v=8" });
    await page.locator("#play").click();
    await expect(state(page)).toHaveText("Reached today", { timeout: 15_000 });
    await expect(label(page)).toHaveText("Play again");
    expect(await playing(page)).toBe("false");
    await expect.poll(() => logT(page)).toBe(Number("17.64"));
    await expect(page.locator("#out-time")).toHaveText("13.8\u00a0billion\u00a0years");
    await expect(page.locator("#out-temperature")).toHaveText("2.73\u00a0K");
    await expect(page.locator("#out-redshift")).toHaveText("0");
    await expect(page.locator("#out-scale")).toHaveText("100%");
    await frames(page, 5);
    await expect.poll(() => logT(page)).toBe(Number("17.64"));
    await page.locator("#play").click();
    await expect(state(page)).toHaveText("Playing");
    await expect.poll(() => logT(page)).toBeLessThan(0);
  });
});

test.describe("speed", () => {
  test("slower and faster change the shown speed and stop at the ends", async ({ page }) => {
    await open(page);
    const now = page.locator("#speed-now");
    await expect(now).toHaveText("Speed: 1×");
    await expect(page.locator("#speed")).toHaveValue("1");
    await expect(page.locator("#speed option")).toHaveText(["0.1×", "0.25×", "0.5×", "1×", "2×", "4×", "8×"]);
    const down = ["0.5×", "0.25×", "0.1×"];
    for (const text of down) {
      await page.locator("#slower").click();
      await expect(now).toHaveText(`Speed: ${text}`);
    }
    await expect(page.locator("#slower")).toBeDisabled();
    await expect(page.locator("#speed")).toHaveValue("0.1");
    await page.locator("#slower").click({ force: true });
    await expect(now).toHaveText("Speed: 0.1×");
    for (const text of ["0.25×", "0.5×", "1×", "2×", "4×", "8×"]) {
      await page.locator("#faster").click();
      await expect(now).toHaveText(`Speed: ${text}`);
    }
    await expect(page.locator("#faster")).toBeDisabled();
    await expect(page.locator("#slower")).toBeEnabled();
    await page.locator("#speed").selectOption("0.25");
    await expect(now).toHaveText("Speed: 0.25×");
    expect(await stored(page, "speed")).toBe("0.25");
    await expect.poll(() => new URL(page.url()).hash).toBe("#v=0.25");
    expect(await playing(page), "changing the speed does not start anything").toBe("false");
  });

  test("a lower speed advances less than a higher one in the same time", async ({ page }) => {
    await open(page, { hash: "#t=-30&v=0.25" });
    await page.locator("#play").click();
    await expect.poll(() => logT(page)).toBeGreaterThan(-30);
    const slow = await rate(page);
    await page.locator("#speed").selectOption("4");
    await expect(page.locator("#speed-now")).toHaveText("Speed: 4×");
    expect(await playing(page), "changing the speed does not pause").toBe("true");
    const fast = await rate(page);
    await page.locator("#play").click();
    expect(slow).toBeGreaterThan(0);
    // Sixteen times in theory; the slider shows hundredths, so allow a wide margin.
    expect(fast / slow).toBeGreaterThan(6);
    expect(fast / slow).toBeLessThan(40);
  });

  test("a frame that took very long does not make the clock jump", async ({ page }) => {
    await open(page, { hash: "#t=-30" });
    await page.locator("#play").click();
    await expect.poll(() => logT(page)).toBeGreaterThan(-30);
    const before = await logT(page);
    // Block the page for a second: one long frame, which may count for 100 ms at most.
    await page.evaluate(() => {
      const end = performance.now() + 1000;
      while (performance.now() < end);
    });
    await frames(page, 2);
    const jumped = (await logT(page)) - before;
    await page.locator("#play").click();
    // A second at 1× would be 0.69 decades; a capped frame and a few normal ones are far less.
    expect(jumped).toBeLessThan(0.5);
  });
});

test.describe("stepping and jumping", () => {
  test("every jump lands on the epoch's stop with the values of the fixtures", async ({ page }) => {
    await open(page);
    for (const { id, stop } of fixtures.epochs) {
      const words = UI.en.epochs[id];
      await page.locator(`[data-jump="${id}"]`).click();
      await expect.poll(() => logT(page)).toBe(Number(Math.min(stop.log_seconds, MAX).toFixed(2)));
      await expect(page.locator(`[data-jump="${id}"]`)).toHaveAttribute("aria-current", "true");
      await expect(page.locator("[data-jump][aria-current]")).toHaveCount(1);
      await expect(page.locator("#hud-epoch")).toHaveText(words.short);
      await expect(page.locator(".epoch-card:not(.off) h3")).toHaveText(words.name);
      await expect(page.locator(".epoch-card:not(.off)")).toContainText(words.exists);
      if (!stop.established) {
        for (const key of ["temperature", "energy", "scale", "redshift"]) await expect(page.locator(`#out-${key}`)).toHaveText("unknown");
        continue;
      }
      const order = stop.precision === "order";
      const about = (text) => (id === "today" ? text : `about ${text}`);
      await expect(page.locator("#out-temperature")).toHaveText(about(formatTemperature(stop.temperature, "en", { order, digits: id === "today" ? 3 : 2 })));
      await expect(page.locator("#out-energy")).toHaveText(about(formatEnergy(stop.energy_ev, "en", { order })));
      await expect(page.locator("#out-scale")).toHaveText(about(formatScale(stop.scale, "en", { order })));
      await expect(page.locator("#out-redshift")).toHaveText(about(formatRedshift(stop.redshift, "en", { order })));
    }
    expect(await playing(page)).toBe("false");
    await expectNoBrokenNumbers(page);
  });

  test("epoch steps go from stop to stop in both directions and stay inside the timeline", async ({ page }) => {
    await open(page);
    const stops = EPOCHS.map((e) => Math.min(stopOf(e.id), MAX).toFixed(2));
    for (const value of stops.slice(1)) {
      await page.locator("#next-epoch").click();
      await expect.poll(() => logT(page)).toBe(Number(value));
    }
    await page.locator("#next-epoch").click();
    await expect.poll(() => logT(page)).toBe(Number(stops.at(-1)));
    for (const value of stops.slice(0, -1).reverse()) {
      await page.locator("#prev-epoch").click();
      await expect.poll(() => logT(page)).toBe(Number(value));
    }
    await page.locator("#prev-epoch").click();
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    // From between two stops: back to the one behind, forward to the one ahead.
    await open(page, { hash: "#t=-8" });
    await page.locator("#prev-epoch").click();
    await expect.poll(() => logT(page)).toBe(Number("-11.00"));
    await page.locator("#step-forward").click();
    await page.locator("#next-epoch").click();
    await expect.poll(() => logT(page)).toBe(Number("-4.00"));
  });

  test("fine steps move a tenth of a decade and are clamped", async ({ page }) => {
    await open(page);
    await page.locator("#step-back").click();
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await page.locator("#step-forward").click();
    await expect.poll(() => logT(page)).toBe(Number("-43.90"));
    await page.locator("#step-forward").click();
    await expect.poll(() => logT(page)).toBe(Number("-43.80"));
    await page.locator("#step-back").click();
    await expect.poll(() => logT(page)).toBe(Number("-43.90"));
    await expect(label(page)).toHaveText("Play");
    await open(page, { hash: "#t=17.6" });
    await page.locator("#step-forward").click();
    await expect.poll(() => logT(page)).toBe(Number("17.64"));
    await page.locator("#step-forward").click();
    await expect.poll(() => logT(page)).toBe(Number("17.64"));
    await expect(page.locator("#out-time")).toHaveText("13.8\u00a0billion\u00a0years");
  });

  test("stepping while it plays pauses it there", async ({ page }) => {
    await open(page, { hash: "#t=-30&v=0.1" });
    await page.locator("#play").click();
    await expect(state(page)).toHaveText("Playing");
    await page.locator('[data-jump="bbn"]').click();
    await expect(state(page)).toHaveText("Paused");
    await expect.poll(() => logT(page)).toBe(Number("2.26"));
    await frames(page, 5);
    await expect.poll(() => logT(page)).toBe(Number("2.26"));
  });

  test("Restart goes back to the beginning and to the Start state", async ({ page }) => {
    await open(page, { hash: "#t=5" });
    await expect(label(page)).toHaveText("Play");
    await page.locator("#play").click();
    await expect.poll(() => logT(page)).toBeGreaterThan(5);
    await page.locator("#restart").click();
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await expect(label(page)).toHaveText("Start");
    await expect(state(page)).toHaveText("Ready");
    expect(await playing(page)).toBe("false");
    await expect.poll(() => new URL(page.url()).hash).toBe("");
    await frames(page, 4);
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
  });
});

test.describe("the time slider", () => {
  test("works from the keyboard and says the time and the epoch", async ({ page }) => {
    await open(page);
    await time(page).focus();
    await expect(time(page)).toHaveAttribute("aria-valuetext", "1.0\u00a0×\u00a010⁻⁴⁴\u00a0s: The Planck epoch");
    await expect(page.getByRole("slider", { name: "Cosmic time (logarithmic scale)" })).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => logT(page)).toBe(Number("-43.90"));
    await page.keyboard.press("ArrowUp");
    await expect.poll(() => logT(page)).toBe(Number("-43.80"));
    await page.keyboard.press("ArrowLeft");
    await expect.poll(() => logT(page)).toBe(Number("-43.90"));
    await page.keyboard.press("PageUp");
    await expect.poll(() => logT(page)).toBe(Number("-42.90"));
    await expect(time(page)).toHaveAttribute("aria-valuetext", /: Grand unification \(hypothesis\)$/);
    await page.keyboard.press("PageDown");
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await page.keyboard.press("End");
    await expect.poll(() => logT(page)).toBe(Number("17.64"));
    await expect(time(page)).toHaveAttribute("aria-valuetext", "13.8\u00a0billion\u00a0years: Today");
    await expect(page.locator("#out-temperature")).toHaveText("2.73\u00a0K");
    await page.keyboard.press("Home");
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await expect(time(page)).toBeFocused();
    // Space and letters on the slider are the slider's own: nothing starts.
    await page.keyboard.press("Space");
    await page.keyboard.press("k");
    await page.keyboard.press("l");
    await frames(page, 3);
    expect(await playing(page)).toBe("false");
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
  });

  test("dragging it sets the time, pauses, and updates everything", async ({ page }) => {
    await open(page, { hash: "#v=0.1" });
    await page.locator("#play").click();
    await expect(state(page)).toHaveText("Playing");
    await time(page).evaluate((el) => {
      el.value = "13.08";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await expect(state(page)).toHaveText("Paused");
    await expect(page.locator("#hud-epoch")).toHaveText("Atoms");
    await expect(page.locator("#out-time")).toHaveText("380,000\u00a0years");
    await expect(page.locator("#out-redshift")).toHaveText("about 1,100");
    await expect.poll(() => new URL(page.url()).hash).toBe("#t=13.08&v=0.1");
    const box = await time(page).boundingBox();
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);
    const middle = await logT(page);
    expect(middle).toBeGreaterThan(-18);
    expect(middle).toBeLessThan(-8);
  });

  test("has a tick for every epoch in the right place", async ({ page }) => {
    await open(page);
    await expect(page.locator("#ticks .tick")).toHaveCount(EPOCHS.length);
    const positions = await page.locator("#ticks .tick").evaluateAll((ticks) => ticks.map((tick) => Number(tick.style.getPropertyValue("--pos"))));
    fixtures.epochs.forEach((epoch, i) => expect(Math.abs(positions[i] - (epoch.from + 44) / (MAX + 44))).toBeLessThan(1e-3));
    await expect(page.locator("#ticks")).toHaveAttribute("aria-hidden", "true");
  });
});

test.describe("keyboard shortcuts", () => {
  test("Space and K play and pause; + and − change the speed", async ({ page }) => {
    await open(page);
    await page.keyboard.press("Space");
    await expect(state(page)).toHaveText("Playing");
    await page.keyboard.press("Space");
    await expect(state(page)).toHaveText("Paused");
    expect(await page.evaluate(() => window.scrollY), "Space did not scroll the page").toBe(0);
    await page.keyboard.press("k");
    await expect(state(page)).toHaveText("Playing");
    await page.keyboard.press("Shift+K");
    await expect(state(page)).toHaveText("Paused");
    const now = page.locator("#speed-now");
    await page.keyboard.press("+");
    await expect(now).toHaveText("Speed: 2×");
    await page.keyboard.press(".");
    await expect(now).toHaveText("Speed: 4×");
    await page.keyboard.press("=");
    await expect(now).toHaveText("Speed: 8×");
    await page.keyboard.press("+");
    await expect(now).toHaveText("Speed: 8×");
    await page.keyboard.press("-");
    await expect(now).toHaveText("Speed: 4×");
    await page.keyboard.press(",");
    await expect(now).toHaveText("Speed: 2×");
  });

  test("J, L, P, N and R step, and ? opens the list", async ({ page }) => {
    await open(page);
    await page.keyboard.press("l");
    await expect.poll(() => logT(page)).toBe(Number("-43.90"));
    await page.keyboard.press("j");
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await page.keyboard.press("n");
    await expect.poll(() => logT(page)).toBe(Number("-40.00"));
    await page.keyboard.press("n");
    await expect.poll(() => logT(page)).toBe(Number("-34.00"));
    await page.keyboard.press("p");
    await expect.poll(() => logT(page)).toBe(Number("-40.00"));
    await page.keyboard.press("r");
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await expect(label(page)).toHaveText("Start");
    await expect(page.locator("#help")).not.toHaveAttribute("open", "");
    await page.keyboard.press("?");
    await expect(page.locator("#help")).toHaveAttribute("open", "");
    await expect(page.locator("#help summary")).toBeFocused();
    await expect(page.locator("#keys tbody tr")).toHaveCount(9);
    await expect(page.locator("#keys")).toContainText("Space or K");
  });

  test("are ignored in a menu, a slider or a checkbox, and with Ctrl, Alt or Cmd", async ({ page }) => {
    await open(page);
    for (const selector of ["#speed", "#time", "#opt-pause"]) {
      await page.locator(selector).focus();
      for (const key of ["k", "n", "r", "+", "-"]) await page.keyboard.press(key);
    }
    await frames(page, 3);
    expect(await playing(page)).toBe("false");
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await expect(page.locator("#speed-now")).toHaveText("Speed: 1×");
    await page.locator("h1").click();
    for (const key of ["Control+k", "Alt+k", "Meta+k", "Control+r", "Control+l", "Control+Shift+K", "Control++", "Control+-"]) {
      await page.evaluate((combo) => {
        const parts = combo.split("+");
        const key = parts.pop() || "+";
        document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ctrlKey: parts.includes("Control"), altKey: parts.includes("Alt"), metaKey: parts.includes("Meta"), shiftKey: parts.includes("Shift") }));
      }, key);
    }
    await frames(page, 3);
    expect(await playing(page)).toBe("false");
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await expect(page.locator("#speed-now")).toHaveText("Speed: 1×");
  });

  test("Space on a button presses that button only", async ({ page }) => {
    await open(page);
    await page.locator("#play").focus();
    await page.keyboard.press("Space");
    await expect(state(page)).toHaveText("Playing");
    await page.keyboard.press("Space");
    await expect(state(page)).toHaveText("Paused");
    await page.locator("#restart").focus();
    await page.keyboard.press("Space");
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await frames(page, 3);
    expect(await playing(page), "Space on Restart restarts and does not also play").toBe("false");
    await page.locator("#faster").focus();
    await page.keyboard.press("Space");
    await expect(page.locator("#speed-now")).toHaveText("Speed: 2×");
    expect(await playing(page)).toBe("false");
    // A letter on a button is still a shortcut.
    await page.keyboard.press("k");
    await expect(state(page)).toHaveText("Playing");
  });

  test("can be switched off, and the choice is remembered", async ({ page }) => {
    await open(page);
    await page.locator("#opt-keys").uncheck();
    await page.locator("h1").click();
    for (const key of ["k", "Space", "n", "+", "?"]) await page.keyboard.press(key);
    await frames(page, 3);
    expect(await playing(page)).toBe("false");
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await expect(page.locator("#speed-now")).toHaveText("Speed: 1×");
    expect(await stored(page, "shortcuts")).toBe("0");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#opt-keys")).not.toBeChecked();
    await page.keyboard.press("k");
    await frames(page, 3);
    expect(await playing(page)).toBe("false");
    await page.locator("#opt-keys").check();
    await page.locator("h1").click();
    await page.keyboard.press("k");
    await expect(state(page)).toHaveText("Playing");
  });
});

test.describe("pause at each epoch", () => {
  test("stops at every stop on the way and goes on when asked", async ({ page }) => {
    await open(page, { hash: "#t=-11.6&v=8" });
    await page.locator("#opt-pause").check();
    expect(await stored(page, "pauseAtEpoch")).toBe("1");
    await page.locator("#play").click();
    await expect(state(page)).toHaveText("Paused", { timeout: 15_000 });
    await expect.poll(() => logT(page)).toBe(Number("-11.00"));
    await expect(page.locator("#out-temperature")).toHaveText("about 10¹⁵\u00a0K");
    await frames(page, 5);
    await expect.poll(() => logT(page)).toBe(Number("-11.00"));
    await page.locator("#play").click();
    await expect.poll(() => logT(page)).toBeGreaterThan(-11);
    await expect(state(page)).toHaveText("Paused", { timeout: 20_000 });
    await expect.poll(() => logT(page)).toBe(Number("-4.00"));
    await expect(page.locator("#hud-epoch")).toHaveText("Protons");
  });

  test("is off by default, remembered, and does not stop a clock restored next to a stop", async ({ page }) => {
    await open(page, { hash: "#t=-11.4&v=8" });
    await expect(page.locator("#opt-pause")).not.toBeChecked();
    await page.locator("#play").click();
    await expect.poll(() => logT(page), { timeout: 15_000 }).toBeGreaterThan(-10.5);
    expect(await playing(page)).toBe("true");
    await page.locator("#play").click();
    await page.locator("#opt-pause").check();
    // 15.80 in the address is a hair before the stop at 15.8001: Play must leave it, not stop on it.
    await page.goto("/sites/big-bang-sim/#t=15.8&v=0.1");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect(page.locator("#opt-pause")).toBeChecked();
    await page.locator("#play").click();
    await expect.poll(() => logT(page), { timeout: 20_000 }).toBeGreaterThan(15.8);
    expect(await playing(page)).toBe("true");
  });
});

test.describe("state in the address and in storage", () => {
  test("position, speed, options and language survive a reload", async ({ page }) => {
    await open(page);
    await page.locator('[data-jump="recombination"]').click();
    await page.locator("#speed").selectOption("0.5");
    await page.locator("#opt-pause").check();
    await page.getByRole("button", { name: "Svenska" }).click();
    await expect.poll(() => new URL(page.url()).hash).toBe("#t=13.08&v=0.5");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect.poll(() => logT(page)).toBe(Number("13.08"));
    await expect(page.locator("#speed-now")).toHaveText("Fart: 0,5×");
    await expect(page.locator("#opt-pause")).toBeChecked();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#hud-epoch")).toHaveText("Atomer");
    await expect(page.locator("#out-temperature")).toHaveText("omkring 2\u202f900\u00a0K");
    expect(await playing(page), "a restored position does not start playing").toBe("false");
    await expect(label(page)).toHaveText("Spela");
    // Without the hash the stored speed still applies, and the clock is at the start.
    await page.goto("/sites/big-bang-sim/");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await expect(page.locator("#speed-now")).toHaveText("Fart: 0,5×");
  });

  test("a hash edited by hand is applied, and pauses", async ({ page }) => {
    await open(page, { hash: "#v=0.1" });
    await page.locator("#play").click();
    await expect(state(page)).toHaveText("Playing");
    await page.evaluate(() => {
      window.location.hash = "#t=2.26&v=4";
    });
    await expect.poll(() => logT(page)).toBe(Number("2.26"));
    await expect(page.locator("#speed-now")).toHaveText("Speed: 4×");
    await expect(state(page)).toHaveText("Paused");
    await expect(page.locator("#hud-epoch")).toHaveText("Nuclei");
  });

  for (const hash of ["#t=999&v=3", "#t=NaN&v=fast&x=1", "#t=<script>alert(1)</script>&v=%00", "#t=-44.5", "#t=1e1&v=1e0", `#t=1&${"a=1&".repeat(30)}`, "#t=&v=", "#%E0%A4%A=1"]) {
    test(`a bad hash is ignored and reported: ${hash.slice(0, 24)}`, async ({ page }) => {
      await open(page, { hash });
      await expect.poll(() => logT(page)).toBe(Number("-44.00"));
      await expect(page.locator("#speed-now")).toHaveText("Speed: 1×");
      await expect(label(page)).toHaveText("Start");
      await expect(page.locator("#notice")).toBeVisible();
      await expect(page.locator("#notice-text")).toContainText("Part of the link was not valid and has been ignored");
      expect(await page.locator("#notice script, #notice img").count()).toBe(0);
      await expectNoBrokenNumbers(page);
      await page.locator("#notice-close").click();
      await expect(page.locator("#notice")).toBeHidden();
      // The simulator works as usual.
      await page.locator("#step-forward").click();
      await expect.poll(() => logT(page)).toBe(Number("-43.90"));
    });
  }

  test("the valid part of a hash is used and the rest reported", async ({ page }) => {
    await open(page, { hash: "#t=-11&v=77&evil=1" });
    await expect.poll(() => logT(page)).toBe(Number("-11.00"));
    await expect(page.locator("#speed-now")).toHaveText("Speed: 1×");
    await expect(page.locator("#notice-text")).toHaveText("Part of the link was not valid and has been ignored: v and evil.");
  });

  test("a plain hash is a place in the page and changes nothing", async ({ page }) => {
    await open(page, { hash: "#src-planck2018" });
    await expect(page.locator("#notice")).toBeHidden();
    await expect.poll(() => logT(page)).toBe(Number("-44.00"));
    await expect(page.locator("#src-planck2018")).toBeInViewport();
  });

  test("corrupt stored settings are ignored", async ({ page }) => {
    await open(page, { lang: null, local: { "sites.big-bang-sim.lang": "<b>xx</b>", "sites.big-bang-sim.speed": "fast", "sites.big-bang-sim.pauseAtEpoch": "yes", "sites.big-bang-sim.shortcuts": '{"a":1}' } });
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("#speed-now")).toHaveText("Speed: 1×");
    await expect(page.locator("#opt-pause")).not.toBeChecked();
    await expect(page.locator("#opt-keys")).toBeChecked();
    await expect(page.locator("#notice")).toBeHidden();
    await page.keyboard.press("k");
    await expect(state(page)).toHaveText("Playing");
  });

  test("the hash wins over the stored speed", async ({ page }) => {
    await open(page, { hash: "#v=4", local: { "sites.big-bang-sim.speed": "0.25" } });
    await expect(page.locator("#speed-now")).toHaveText("Speed: 4×");
  });

  test("with storage blocked everything works for the visit", async ({ page }) => {
    await page.addInitScript(() => {
      const refuse = () => {
        throw new DOMException("blocked", "SecurityError");
      };
      Object.defineProperty(window, "localStorage", { get: refuse });
    });
    await page.goto("/sites/big-bang-sim/");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    await page.locator("#faster").click();
    await expect(page.locator("#speed-now")).toHaveText("Speed: 2×");
    await page.locator("#opt-pause").check();
    await page.getByRole("button", { name: "Svenska" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#speed-now")).toHaveText("Fart: 2×");
    await page.locator("#play").click();
    await expect(state(page)).toHaveText("Spelar");
    await expect.poll(() => logT(page)).toBeGreaterThan(-44);
  });
});

test.describe("reduced motion, hidden tab and scrolling away", () => {
  test("with reduced motion nothing plays until it is allowed, and stepping works", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    await frames(page, 5);
    expect(await playing(page)).toBe("false");
    await expect(page.locator("#reduced-note")).toBeHidden();
    await expect(page.locator("#opt-motion-row")).toBeVisible();
    await page.locator("#play").click();
    await expect(page.locator("#reduced-note")).toBeVisible();
    await expect(page.locator("#reduced-note")).toContainText("reduced motion");
    await page.keyboard.press("k");
    await frames(page, 5);
    expect(await playing(page)).toBe("false");
    expect(await logT(page)).toBe(-44);
    // Stepping, jumping and the slider still work, and the picture changes.
    const before = await picture(page);
    await page.locator("#next-epoch").click();
    await page.locator("#next-epoch").click();
    await expect.poll(() => logT(page)).toBe(Number("-34.00"));
    await expect.poll(async () => (await picture(page)).sum).not.toBe(before.sum);
    await page.locator('[data-jump="today"]').click();
    await expect(page.locator("#out-time")).toHaveText("13.8\u00a0billion\u00a0years");
    // Allowed by the visitor: now it plays; withdrawn: it stops.
    await page.locator("#restart").click();
    await page.locator("#opt-motion").check();
    await expect(page.locator("#reduced-note")).toBeHidden();
    await page.locator("#play").click();
    await expect(state(page)).toHaveText("Playing");
    await expect.poll(() => logT(page)).toBeGreaterThan(-44);
    await page.locator("#opt-motion").uncheck();
    await expect(state(page)).toHaveText("Paused");
  });

  test("switching reduced motion on while it plays pauses it", async ({ page }) => {
    await open(page, { hash: "#v=0.1" });
    await expect(page.locator("#opt-motion-row")).toBeHidden();
    await page.locator("#play").click();
    await expect(state(page)).toHaveText("Playing");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(state(page)).toHaveText("Paused");
    await expect(page.locator("#opt-motion-row")).toBeVisible();
  });

  test("a hidden tab pauses the clock, and it stays paused when the tab comes back", async ({ page }) => {
    await open(page, { hash: "#t=-30&v=0.1" });
    await page.locator("#play").click();
    await expect.poll(() => logT(page)).toBeGreaterThan(-30);
    const setHidden = (hidden) =>
      page.evaluate((value) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (value ? "hidden" : "visible") });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await setHidden(true);
    await expect(state(page)).toHaveText("Paused");
    const at = await logT(page);
    // Play is refused while hidden.
    await page.locator("#play").click();
    expect(await playing(page)).toBe("false");
    await setHidden(false);
    await frames(page, 5);
    expect(await logT(page)).toBe(at);
    expect(await playing(page)).toBe("false");
    await page.locator("#play").click();
    await expect.poll(() => logT(page)).toBeGreaterThan(at);
  });

  test("scrolling the picture off the screen pauses the clock", async ({ page }) => {
    await open(page, { hash: "#t=-30&v=0.1" });
    await page.locator("#play").click();
    await expect(state(page)).toHaveText("Playing");
    await page.locator(".site-footer").scrollIntoViewIfNeeded();
    await expect(state(page)).toHaveText("Paused");
    // Started from the keyboard down here, the picture comes back into view.
    await page.keyboard.press("k");
    await expect(state(page)).toHaveText("Playing");
    await expect(page.locator("#stage")).toBeInViewport();
  });
});

test.describe("the picture", () => {
  test("is painted, differs between epochs, and is the same again at the same time", async ({ page }) => {
    await open(page);
    const start = await picture(page);
    expect(start.colours, "the question mark on a dark background").toBeGreaterThan(1);
    const seen = new Map([["planck", start.sum]]);
    for (const id of ["inflation", "soup", "quark", "hadron", "bbn", "plasma", "recombination", "darkAges", "firstStars", "galaxies", "today"]) {
      await page.locator(`[data-jump="${id}"]`).click();
      await expect.poll(async () => [...seen.values()].includes((await picture(page)).sum), { message: `${id} looks different from the epochs before` }).toBe(false);
      const now = await picture(page);
      expect(now.colours, id).toBeGreaterThan(3);
      seen.set(id, now.sum);
    }
    await page.locator('[data-jump="quark"]').click();
    await expect.poll(async () => (await picture(page)).sum).toBe(seen.get("quark"));
  });

  test("has an accessible name and a text summary that follows the epoch", async ({ page }) => {
    await open(page);
    const canvas = page.getByRole("img", { name: "Animated picture of a small patch of the universe at the chosen time" });
    await expect(canvas).toBeVisible();
    await expect(canvas).toHaveAttribute("aria-describedby", "view-summary");
    await expect(page.locator("#view-summary")).toHaveText("The picture now shows: The Planck epoch, before about 10⁻⁴³ s after the start. Nothing is drawn but a question mark, because nothing is known.");
    await page.locator('[data-jump="recombination"]').click();
    await expect(page.locator("#view-summary")).toContainText("Electrons settle in rings around the nuclei");
    await expect(page.locator(".stage-note")).toHaveText("Illustration, not to scale");
  });

  test("marks what is not established on the picture itself", async ({ page }) => {
    await open(page);
    const badge = page.locator("#stage-badge");
    const expected = { planck: "Physics unknown", gut: "Hypothesis: not established", inflation: "Hypothesis: not established", soup: "Extrapolation: not established" };
    for (const [id, text] of Object.entries(expected)) {
      await page.locator(`[data-jump="${id}"]`).click();
      await expect(badge).toBeVisible();
      await expect(badge).toHaveText(text);
      await expect(page.locator("#hud-status")).toHaveText("Not established");
    }
    await page.locator('[data-jump="quark"]').click();
    await expect(badge).toBeHidden();
    await expect(page.locator("#hud-status")).toHaveText("Tested physics");
    await page.locator('[data-jump="bbn"]').click();
    await expect(page.locator("#hud-status")).toHaveText("Observed");
  });

  test("the legend names the shapes in view, with a drawn symbol each", async ({ page }) => {
    await open(page);
    for (const epoch of EPOCHS) {
      await page.locator(`[data-jump="${epoch.id}"]`).click();
      const legend = page.locator(".legend:not(.off)");
      await expect(legend).toHaveCount(1);
      await expect(legend.locator("li")).toHaveText(epoch.kinds.map((kind) => UI.en.kinds[kind]));
    }
    await page.locator('[data-jump="recombination"]').click();
    const icons = await page.locator(".legend:not(.off) canvas").evaluateAll((list) =>
      list.map((canvas) => {
        const data = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
        const colours = new Set();
        for (let i = 0; i < data.length; i += 4) colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
        return { kind: canvas.dataset.kind, colours: colours.size, hidden: canvas.getAttribute("aria-hidden") };
      }),
    );
    expect(icons.map((icon) => icon.kind)).toEqual(["atom", "proton", "helium", "electron", "photon"]);
    for (const icon of icons) {
      expect(icon.colours, icon.kind).toBeGreaterThan(2);
      expect(icon.hidden).toBe("true");
    }
  });

  test("is drawn at the screen's pixel density and follows the size of its box", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await page.goto("/sites/big-bang-sim/#t=-11");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    const size = () => page.evaluate(() => { const c = document.getElementById("view"); const box = c.getBoundingClientRect(); return { w: c.width, h: c.height, cw: Math.round(box.width), ch: Math.round(box.height) }; });
    const wide = await size();
    expect(wide.w).toBe(wide.cw * 2);
    expect(wide.h).toBe(wide.ch * 2);
    await page.setViewportSize({ width: 400, height: 700 });
    await expect.poll(async () => (await size()).cw).toBeLessThan(400);
    await expect.poll(async () => { const s = await size(); return s.w === s.cw * 2 && s.h === s.ch * 2; }).toBe(true);
    await expect.poll(async () => (await picture(page)).colours).toBeGreaterThan(3);
    await context.close();
  });
});

test.describe("announcements", () => {
  test("the live region speaks when the epoch changes, and only then", async ({ page }) => {
    // Slow enough that the next boundary (seven decades on) is seconds away when the clock is paused.
    await open(page, { hash: "#t=-12.3&v=2" });
    const live = page.locator("#live");
    await expect(live).toHaveAttribute("aria-live", "polite");
    await expect(live).toHaveText("");
    await page.evaluate(() => {
      window.__changes = 0;
      new MutationObserver((records) => {
        window.__changes += records.length;
      }).observe(document.getElementById("live"), { childList: true, characterData: true, subtree: true });
    });
    await page.locator("#play").click();
    await expect(live).toHaveText("The quark epoch. about 10⁻¹² to 10⁻⁵ s.", { timeout: 15_000 });
    await expect.poll(() => logT(page), { timeout: 15_000 }).toBeGreaterThan(-11.9);
    await page.locator("#play").click();
    expect(await logT(page)).toBeLessThan(-6);
    expect(await page.evaluate(() => window.__changes), "one epoch boundary crossed: one announcement").toBe(1);
    // Steps inside the epoch say nothing; the next epoch does.
    for (let i = 0; i < 5; i += 1) await page.locator("#step-forward").click();
    await page.locator("#faster").click({ force: true });
    await page.locator("#slower").click();
    expect(await page.evaluate(() => window.__changes)).toBe(1);
    await page.locator('[data-jump="hadron"]').click();
    await expect(live).toHaveText("Quarks become protons and neutrons. about 10⁻⁵ s to 10 s.");
    expect(await page.evaluate(() => window.__changes)).toBe(2);
  });
});

test.describe("language", () => {
  test("follows the browser when nothing is stored", async ({ browser }) => {
    for (const [locale, lang, title] of [["sv-SE", "sv", "Big Bang-simulator"], ["en-GB", "en", "Big Bang Simulator"], ["de-DE", "en", "Big Bang Simulator"]]) {
      const context = await browser.newContext({ locale });
      const page = await context.newPage();
      await page.goto("/sites/big-bang-sim/");
      await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator("h1")).toHaveText(title);
      await expect(page).toHaveTitle(title);
      await context.close();
    }
  });

  test("switching changes every text, the numbers and the slider's spoken value, and keeps the state", async ({ page }) => {
    await open(page, { hash: "#t=13.08&v=0.25" });
    // The announcement of the switch itself is left out: it is only there after a switch.
    const texts = () => page.evaluate(() => [...document.querySelectorAll("main, .site-header, .site-footer")].map((el) => el.innerText).join("\n").split("\n").map((line) => line.trim()).filter((line) => line && line !== document.getElementById("status").textContent).join("\n"));
    const english = await texts();
    await page.getByRole("button", { name: "Svenska" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "sv");
    await expect(page.locator("#status")).toHaveText("Sidan är nu på svenska.");
    await expect(page.getByRole("button", { name: "Svenska" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "false");
    await expect.poll(() => logT(page)).toBe(Number("13.08"));
    await expect(time(page)).toHaveAttribute("aria-valuetext", "380\u202f000\u00a0år: De första atomerna: ljuset släpps fritt");
    await expect(page.locator("#out-time")).toHaveText("380\u202f000\u00a0år");
    await expect(page.locator("#out-energy")).toHaveText("omkring 0,25\u00a0eV");
    await expect(page.locator("#out-scale")).toHaveText("omkring 1/1\u202f100");
    await expect(page.locator("#speed-now")).toHaveText("Fart: 0,25×");
    await expect(page.locator("#speed option")).toHaveText(["0,1×", "0,25×", "0,5×", "1×", "2×", "4×", "8×"]);
    await expect(label(page)).toHaveText("Spela");
    await expect(state(page)).toHaveText("Pausad");
    await expect(page.getByRole("slider", { name: "Kosmisk tid (logaritmisk skala)" })).toBeVisible();
    await expect(page.getByRole("img", { name: "Rörlig bild av en liten del av universum vid den valda tiden" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Föregående epok" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Långsammare" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Uppspelningsreglage" })).toBeVisible();
    await expect(page.locator("#view-summary")).toContainText("Bilden visar nu: De första atomerna");
    await expect(page.locator(".stage-note")).toHaveText("Illustration, inte skalenlig");
    await expect(page.locator("#clock-note")).toContainText("ungefär 5 gånger äldre");
    await expect(page.locator(".ref").first()).toHaveAttribute("aria-label", "Källa: Planck Collaboration 2020");
    expect(await stored(page, "lang")).toBe("sv");
    // No English sentence is left anywhere on the page (names of sources and of the language aside).
    const swedish = await texts();
    const left = english.split("\n").map((line) => line.trim()).filter((line) => line.length > 14 && /[a-z] [a-z]/.test(line) && swedish.includes(line));
    expect(left.filter((line) => !/^\S+( \S+)* \d{4}\.|Planck|NASA|PDG|CERN|CODATA|HotQCD/.test(line))).toEqual([]);
    await expectNoBrokenNumbers(page);
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.locator("#status")).toHaveText("The page is now in English.");
    await expect(page.locator("#out-time")).toHaveText("380,000\u00a0years");
    expect(await texts()).toBe(english);
  });
});

test.describe("readouts, sources, table and help", () => {
  test("every readout and every epoch links to a source that is in the list", async ({ page }) => {
    await open(page);
    await expect(page.locator("#sources li")).toHaveCount(SOURCE_IDS.length);
    for (const key of ["time", "temperature", "energy", "scale", "redshift"]) {
      const links = page.locator(`.readout-${key} .ref`);
      expect(await links.count(), key).toBeGreaterThan(0);
    }
    const refs = await page.locator(".ref").evaluateAll((links) => links.map((a) => ({ href: a.getAttribute("href"), text: a.textContent, label: a.getAttribute("aria-label"), target: Boolean(document.getElementById(a.getAttribute("href").slice(1))), number: [...document.querySelectorAll("#sources li")].indexOf(document.getElementById(a.getAttribute("href").slice(1))) + 1 })));
    expect(refs.length).toBeGreaterThan(30);
    for (const ref of refs) {
      expect(ref.href).toMatch(/^#src-\w+$/);
      expect(ref.target, ref.href).toBe(true);
      expect(Number(ref.text), ref.href).toBe(ref.number);
      expect(ref.label).toMatch(/^Source: /);
    }
    for (const epoch of EPOCHS) expect(await page.locator(`[data-epoch-card="${epoch.id}"] .ref`).count(), epoch.id).toBe(epoch.sources.length);
    // Following one goes to the source and leaves the simulator as it was.
    await page.locator('[data-jump="recombination"]').click();
    await page.locator(".readout-temperature .ref").first().click();
    await expect(page.locator("#src-fixsen2009")).toBeInViewport();
    await expect(page.locator("#notice")).toBeHidden();
    await expect.poll(() => logT(page)).toBe(Number("13.08"));
    const links = await page.locator("#sources a").evaluateAll((list) => list.map((a) => a.href));
    expect(links).toHaveLength(SOURCE_IDS.length);
    for (const href of links) expect(href).toMatch(/^https:\/\//);
  });

  test("the table lists every epoch with its values", async ({ page }) => {
    await open(page);
    await expect(page.locator("#table")).toBeHidden();
    await page.locator("#table-details summary").click();
    await expect(page.locator("#table")).toBeVisible();
    await expect(page.locator("#table tbody tr")).toHaveCount(EPOCHS.length);
    await expect(page.locator("#table thead th")).toHaveText(["Epoch", "When", "Values at", "How well known", "Temperature", "Particle energy", "Size compared with today", "Redshift", "What exists"]);
    await expect(page.locator('[data-row="recombination"] > *')).toHaveText(["The first atoms: the light is released", "about 380,000 years", "380,000\u00a0years", "Observed", "about 2,900\u00a0K", "about 0.25\u00a0eV", "about 1/1,100", "about 1,100", /^Neutral hydrogen/]);
    await expect(page.locator('[data-row="planck"] > *')).toHaveText(["The Planck epoch", "before about 10⁻⁴³ s", "1.0\u00a0×\u00a010⁻⁴⁴\u00a0s", "Not established", "unknown", "unknown", "unknown", "unknown", "Unknown."]);
    await expect(page.locator('[data-row="today"] > *')).toHaveText(["Today", "13.8 billion years", "13.8\u00a0billion\u00a0years", "Observed", "2.73\u00a0K", "0.23\u00a0meV", "100%", "0", /^Galaxies/]);
    await expect(page.getByRole("region", { name: "All epochs with the values at the time the simulator stops for each" })).toBeVisible();
    await expectNoBrokenNumbers(page);
  });

  test("the page says plainly what it is and is not, and links to the full story", async ({ page }) => {
    await open(page);
    await expect(page.locator("#clock-note")).toContainText("The clock is logarithmic: at 1× every second of playback multiplies the age of the universe by about 5, and the whole history takes about 90 seconds.");
    await expect(page.locator("#how")).toContainText("comoving patch");
    await expect(page.locator("#how")).toContainText("there is no centre and no edge");
    await expect(page.locator("#how")).toContainText("not an explosion out into empty space");
    await expect(page.locator("#how")).toContainText("The background colour follows the temperature only loosely.");
    await expect(page.locator("#known dt")).toHaveText(["Observed", "Tested physics", "Hypothesis or extrapolation", "Unknown"]);
    await expect(page.locator("#story-link")).toHaveAttribute("href", "../big-bang/");
    await expect(page.locator(".back")).toHaveAttribute("href", "../../");
    await expect(page.locator(".skip")).toHaveAttribute("href", "#sim");
  });
});
