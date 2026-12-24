// Shared helpers for the browser tests. Every test fails on a console error or warning, an uncaught exception, a dialog
// or a request to any other host (the page must make none).
import { test as base, expect } from '@playwright/test';

export const PAGE = '/sites/systemd-lab/';
export const NS = 'sites.systemd-lab';

export const test = base.extend({
  problems: [
    async ({ page }, use) => {
      const problems = [];
      page.on('console', (msg) => { if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`${msg.type()}: ${msg.text()}`); });
      page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
      page.on('dialog', (dialog) => { problems.push(`dialog: ${dialog.type()} ${dialog.message()}`); dialog.dismiss().catch(() => {}); });
      await page.route((url) => url.hostname !== '127.0.0.1', (route) => { problems.push(`request to another host: ${route.request().url()}`); return route.abort(); });
      // FRAME_DELAY=150 delays every animation frame, to prove that no test depends on a fast one.
      const delay = Number(process.env.FRAME_DELAY || 0);
      if (delay > 0) {
        await page.addInitScript((ms) => {
          const raf = window.requestAnimationFrame.bind(window);
          const timers = new Map();
          let next = 1;
          window.requestAnimationFrame = (callback) => { const id = next++; timers.set(id, window.setTimeout(() => raf(callback), ms)); return id; };
          window.cancelAnimationFrame = (id) => window.clearTimeout(timers.get(id));
        }, delay);
      }
      await use(problems);
      expect(problems, 'console problems, dialogs or outside requests').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** The moment the page believes it is: a Tuesday in winter. */
export const NOW = Date.UTC(2027, 0, 12, 9, 30);

/**
 * Opens the page (with a hash, and with localStorage seeded once per test) and waits until everything has been drawn.
 * lang: null leaves the choice to the browser's languages.
 */
export async function open(page, { hash = '', local = null, lang = 'en' } = {}) {
  const items = { ...(lang ? { [`${NS}.lang`]: lang } : {}), ...(local ?? {}) };
  await page.clock.setFixedTime(NOW);
  await page.addInitScript((seed) => {
    if (window.sessionStorage.getItem('__test-seeded')) return;
    window.sessionStorage.setItem('__test-seeded', '1');
    for (const [key, value] of Object.entries(seed)) window.localStorage.setItem(key, value);
  }, items);
  await page.goto(PAGE + hash);
  await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
}

/** Presses Step n times inside the page, so that nothing depends on the clock on the wall. */
export const step = (page, n = 1) => page.evaluate((count) => { for (let i = 0; i < count; i += 1) document.getElementById('order-step').click(); }, n);
export const stored = (page, key) => page.evaluate((k) => window.localStorage.getItem(k), `${NS}.${key}`);
export const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Text that must never reach the screen. */
export async function expectNoBrokenText(page) {
  const bad = await page.evaluate(() => {
    const found = [];
    const walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.nodeValue;
      if (/\bNaN\b|\bundefined\b|(?<!\/dev\/)\bnull\b|\[object |\{\w+\}/.test(text) && !walker.currentNode.parentElement.closest('pre, textarea')) found.push(text.trim().slice(0, 80));
    }
    return found;
  });
  expect(bad, 'NaN, undefined or an unfilled place in the text').toEqual([]);
}
