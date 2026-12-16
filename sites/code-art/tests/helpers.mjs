// Shared helpers for the browser tests. Every test fails on a console error or warning, an
// uncaught exception, a dialog (alert/confirm/prompt) or a request to any other host.
import { test as base, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fnv1a32, hex8 } from "../hash.js";
import { limitInput } from "../tokenizer.js";

export const PAGE = "/sites/code-art/";
export const NS = "sites.code-art";

/** The fingerprint the page shows for some code. */
export const fp = (code) => hex8(fnv1a32(limitInput(code).text));

export const test = base.extend({
  problems: [
    async ({ page }, use) => {
      const problems = [];
      page.on("console", (msg) => {
        if (msg.type() === "error" || msg.type() === "warning") problems.push(`${msg.type()}: ${msg.text()}`);
      });
      page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
      page.on("dialog", (dialog) => {
        problems.push(`dialog: ${dialog.type()} ${dialog.message()}`);
        dialog.dismiss().catch(() => {});
      });
      await page.route(
        (url) => url.hostname !== "127.0.0.1",
        (route) => {
          problems.push(`request to another host: ${route.request().url()}`);
          return route.abort();
        },
      );
      await use(problems);
      expect(problems, "console problems, dialogs or outside requests").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Opens the page, optionally with localStorage seeded once (kept across reloads). */
export async function open(page, { hash = "", local = null } = {}) {
  if (local) {
    await page.addInitScript((items) => {
      if (window.sessionStorage.getItem("__test-seeded")) return;
      window.sessionStorage.setItem("__test-seeded", "1");
      for (const [key, value] of Object.entries(items)) window.localStorage.setItem(key, value);
    }, local);
  }
  await page.goto(PAGE + hash);
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
}

/** Replaces the code and waits until the art for it is drawn. */
export async function setCode(page, code) {
  await page.locator("#code").fill(code);
  await expect(page.locator("#art-canvas")).toHaveAttribute("data-fp", fp(code));
}

/**
 * A hash of a canvas's pixels (from getImageData), with its size. The pixels are copied to a
 * fresh canvas first, so repeated reads never warn about readback performance.
 */
export function canvasHash(page, selector) {
  return page.evaluate((sel) => {
    const source = document.querySelector(sel);
    const copy = document.createElement("canvas");
    copy.width = source.width;
    copy.height = source.height;
    const ctx = copy.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
    let h = 0x811c9dc5;
    const colours = new Set();
    for (let i = 0; i < data.length; i += 4) {
      h = Math.imul(h ^ data[i], 0x01000193);
      h = Math.imul(h ^ data[i + 1], 0x01000193);
      h = Math.imul(h ^ data[i + 2], 0x01000193);
      h = Math.imul(h ^ data[i + 3], 0x01000193);
      if (colours.size < 64) colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    }
    return { hash: `${copy.width}x${copy.height}:${(h >>> 0).toString(16)}`, colours: colours.size };
  }, selector);
}

/** Clicks a button that starts a download; returns { name, bytes, type }. */
export async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator(selector).click()]);
  const bytes = await readFile(await file.path());
  return { name: file.suggestedFilename(), bytes };
}

/** Counts requestAnimationFrame calls in window.__rafCalls. */
export async function countFrames(page) {
  await page.addInitScript(() => {
    window.__rafCalls = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      window.__rafCalls++;
      return raf(cb);
    };
  });
}

export const frames = (page) => page.evaluate(() => window.__rafCalls);

export async function storageKeys(page) {
  return page.evaluate((ns) => Object.keys(window.localStorage).filter((k) => k.startsWith(ns)).sort(), NS);
}
