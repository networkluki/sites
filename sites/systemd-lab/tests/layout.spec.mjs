// The page at phone, landscape-phone and desktop sizes, in both languages, with everything unfolded.
import { PROFILE_IDS } from '../harden.js';
import { expect, open, overflow, step, test } from './helpers.mjs';

const SIZES = [{ width: 320, height: 640, touch: true }, { width: 390, height: 844, touch: true }, { width: 844, height: 390, touch: true }, { width: 1280, height: 800, touch: false }];
const TABS = ['unit', 'harden', 'timers', 'order', 'limits'];

// Runs in the page: visible controls smaller than `min` px, running text wider than 75 characters, and cut-off labels.
function problems(min) {
  const out = [];
  const shown = (el) => el.checkVisibility() && el.getBoundingClientRect().width > 0;
  for (const el of document.querySelectorAll('a[href], button, input, select, textarea, summary')) {
    if (el.closest('p, dd, .more, .sources') || getComputedStyle(el).display === 'inline' || !shown(el) || el.classList.contains('skip')) continue;
    const target = ['checkbox', 'radio'].includes(el.type) && el.closest('label') ? el.closest('label') : el;
    const box = target.getBoundingClientRect();
    const fine = !matchMedia('(pointer: coarse)').matches;
    const least = fine && (el.type === 'range' || el.matches('.line-link, .ref')) ? 24 : min;
    if (box.width < least - 0.5 || box.height < least - 0.5) out.push(`small: ${el.tagName} ${el.id || el.className} "${(el.getAttribute('aria-label') || el.textContent).trim().slice(0, 25)}" ${Math.round(box.width)}x${Math.round(box.height)}`);
  }
  for (const p of document.querySelectorAll('main p, main li, main dd, .site-footer p')) {
    if (!shown(p) || !p.textContent.trim() || p.closest('table') || p.matches('.fold *') && p.querySelector('pre') || p.matches('.card, .finding, .reach > li, .steps > li, .links > li')) continue;
    const probe = document.createElement('span');
    probe.textContent = '0'.repeat(75);
    probe.style.setProperty('font', getComputedStyle(p).font);
    probe.style.setProperty('position', 'absolute');
    probe.style.setProperty('white-space', 'pre');
    document.body.append(probe);
    const most = probe.getBoundingClientRect().width;
    probe.remove();
    if (p.getBoundingClientRect().width > most + 1) out.push(`wide: ${p.tagName}.${p.className} ${Math.round(p.getBoundingClientRect().width)} > ${Math.round(most)}`);
  }
  for (const el of document.querySelectorAll('.btn, .tab, .badge, .field > span, .check, .switch > span, .lane-state, th, td')) {
    if (shown(el) && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push(`cut: ${el.tagName} ${el.id || el.className} "${el.textContent.trim().slice(0, 30)}" ${el.scrollWidth} > ${el.clientWidth}`);
  }
  return [...new Set(out)];
}

for (const size of SIZES) for (const lang of ['en', 'sv']) {
  test.describe(`${size.width}×${size.height} ${lang}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: false, reducedMotion: 'reduce' });
    test('no sideways scrolling, big enough targets, readable lines and nothing cut off, in every tool', async ({ page }) => {
      await open(page, { lang, hash: '#t=unit&ex=errors' });
      await page.locator('#quiz-list input').first().check();
      for (const tab of TABS) {
        await page.locator(`#tab-${tab}`).click();
        if (tab === 'order') await step(page, 5);
        if (tab === 'harden') await page.locator('[data-preset="all"]').click();
        await page.evaluate(() => { for (const details of document.querySelectorAll('details')) details.open = true; });
        expect(await overflow(page), `${tab}: sideways scrolling`).toBe(0);
        expect(await page.evaluate(problems, 44), tab).toEqual([]);
      }
      // every service with its recommendation: the unit it is about, the steps and their long commands
      await page.locator('#tab-harden').click();
      for (const id of PROFILE_IDS) {
        await page.locator('#harden-profile').selectOption(id);
        await page.locator('[data-preset="best"]').click();
        await page.evaluate(() => { for (const details of document.querySelectorAll('#panel-harden details')) details.open = true; });
        expect(await overflow(page), id).toBe(0);
        expect(await page.evaluate(problems, 44), id).toEqual([]);
      }
      await page.locator('#tab-unit').click();
      for (const id of ['dropin', 'socket', 'timer']) { await page.locator('#unit-example').selectOption(id); expect(await overflow(page), id).toBe(0); }
      await page.locator('#tab-limits').click();
      for (const kind of ['cpu', 'tasks', 'io']) { await page.locator(`[data-kind-limit="${kind}"]`).click(); expect(await overflow(page), kind).toBe(0); expect(await page.evaluate(problems, 44), kind).toEqual([]); }
      await page.locator('#tab-order').click();
      for (const id of ['boot', 'stop']) { await page.locator('#order-scenario').selectOption(id); expect(await overflow(page), id).toBe(0); }
    });
    if (size.width > 320) test('the picture and the main controls of every tool are on one screen', async ({ page }) => {
      await open(page, { lang });
      const main = { unit: ['#unit-example', '#unit-text', '#unit-summary'], harden: ['#harden-profile', '#score-value', '[data-preset="best"]'], timers: ['#timer-calendar', '#timer-explain'], order: ['#graph', '#order-play', '#order-step', '#order-reset', '#order-speed'], limits: ['#limit-kinds', '#limit-summary', '#limit-chart svg', '#limit-max'] };
      for (const [tab, ids] of Object.entries(main)) {
        await page.locator(`#tab-${tab}`).click();
        await page.locator('#lab').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY));
        for (const id of ids) await expect(page.locator(id), `${tab} ${id}`).toBeInViewport({ ratio: 0.99 });
      }
    });
    test('nothing moves under the pointer when time goes on or a switch is changed', async ({ page }) => {
      await open(page, { lang, hash: '#t=order' });
      const places = () => page.evaluate(() => [...document.querySelectorAll('.panel:not([hidden]) :is(button, select, input[type="range"], .lane)')].filter((el) => !el.closest('#order-editor, #harden-side')).map((el) => { const box = el.getBoundingClientRect(); return [el.id, Math.round(box.left + window.scrollX), Math.round(box.top + window.scrollY)]; }));
      for (const id of ['three', 'stop']) {
        await page.locator('#order-scenario').selectOption(id);
        const before = await places();
        for (let i = 0; i < 8; i += 1) { await step(page, 2); expect(await places(), `${id} ${i}`).toEqual(before); }
      }
      await page.locator('#tab-harden').click();
      const before = await places();
      await page.locator('[data-switch="nnp"]').check();
      expect(await places()).toEqual(before);
    });
  });
}

for (const scheme of ['light', 'dark']) {
  test(`${scheme}: text has enough contrast with its background`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await open(page, { hash: '#t=unit&ex=errors' });
    await page.locator('#quiz-list input').first().check();
    for (const tab of TABS) {
      await page.locator(`#tab-${tab}`).click();
      if (tab === 'harden') await page.locator('[data-preset="all"]').click();
      await page.evaluate(() => { for (const details of document.querySelectorAll('details')) details.open = true; });
      const low = await page.evaluate(() => {
        const parse = (value) => (value.match(/[\d.]+/g) ?? []).map(Number);
        const light = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
        const behind = (el) => { for (let node = el; node; node = node.parentElement) { const c = parse(getComputedStyle(node).backgroundColor); if (c.length >= 3 && (c[3] === undefined || c[3] > 0.9)) return c; } return [255, 255, 255]; };
        const out = [];
        for (const el of document.querySelectorAll('main *, .site-header *, .site-footer p')) {
          if (!el.checkVisibility() || el.closest('svg, option') || el.disabled || ![...el.childNodes].some((node) => node.nodeType === 3 && node.nodeValue.trim())) continue;
          const a = light(parse(getComputedStyle(el).color)), b = light(behind(el));
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          if (ratio < 4.5) out.push(`${el.tagName}.${el.className} "${el.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}`);
        }
        return [...new Set(out)];
      });
      expect(low, tab).toEqual([]);
    }
  });
}
