// Text that is made to be slow: the longest the page takes, in shapes that make a careless pattern or loop go through it
// again and again. Found that way once: a line that took 55 seconds. Here nothing may take longer than LIMIT.
import { performance } from 'node:perf_hooks';
import { nextRuns, parseCalendar } from '../calendar.js';
import { mergedLines, readDesk } from '../desk.js';
import { MAX_TEXT } from '../parse.js';
import { secretInCredential, secretInVariable, secretInWords, shellWords } from '../secrets.js';
import { parseOld, parseProgress } from '../storage.js';
import { cronSetting, cronToUnits, parseCron, unitNameFor } from '../timers.js';
import { parseHash } from '../urlstate.js';
import { toTime, trimBlank, unitName } from '../words.js';
import { expect, NS, open, stored, test } from './helpers.mjs';

const LIMIT = 4000; // milliseconds. The slowest takes about one second on a busy computer, and what this looks for takes far longer
const rep = (piece, length = MAX_TEXT) => piece.repeat(Math.ceil(length / piece.length)).slice(0, length);
/** One line each. */
const SHAPES = {
  letters: rep('a'), variable: `X=${rep('a')}`, stars: `/${rep('*')}=`, slashes: rep('/'), colons: rep('a:'), addresses: rep('a://'), people: rep('a:a@'), words: rep('a '), blanks: `a${rep(' ')}b`, tabs: `a${rep('\t')}b`,
  quotes: rep('"'), open: `"${rep('a')}`, backslashes: rep('\\'), percent: rep('%'), specifiers: rep('%n'), dollars: rep('$'), braces: rep('${a'), equals: rep('a='), dashes: rep('-'), numbers: rep('1.'), digits: rep('1'), lists: rep('1,'), ranges: rep('1..'),
  commands: rep('; '), comments: `a${rep(' #')}`, names: rep('PASS_'), camels: rep('aB'), shells: rep('$('), times: rep('1min '), escapes: rep('\\x20'), options: rep('-a '), brackets: rep('['), hard: rep('\u00a0'), dots: rep('.'), base: rep('QUJD'),
  json: rep('"password" : '), jsonValues: rep('"a":"'), headers: rep('X-Key:'), bots: `a://${rep('api.telegram.org/bot1')}`, hooks: `a://${rep('hooks.slack.com/services/aaa/')}`,
};
const timed = (work) => { const from = performance.now(); work(); return performance.now() - from; };
/** Runs every piece of work until one takes too long, and tells which. With a bad pattern all of them could take hours. */
function slow(jobs) {
  for (const [name, work] of jobs) { const took = timed(work); if (took > LIMIT) return `${name}: ${Math.round(took)} ms`; }
  return null;
}
const read = (text) => { const desk = readDesk(text.slice(0, MAX_TEXT), { name: 'x', version: '257', now: Date.UTC(2027, 0, 12), zone: 'Europe/Stockholm' }); for (const unit of desk.units) mergedLines(unit, desk.files); return desk; };

test('one long line in a unit is read in a moment, whatever is in it', () => {
  test.setTimeout(240_000);
  // one setting of each kind of reader, the name of a file, of a section and of a setting, and text outside a section
  const places = {
    ...Object.fromEntries(['Environment', 'ExecStart', 'StateDirectory', 'SystemCallFilter', 'RestrictAddressFamilies', 'ReadWritePaths', 'MemoryMax', 'RestartSec', 'User', 'SetCredential', 'IPAddressDeny', 'StandardInputText'].map((key) => [key, (line) => `[Service]\nExecStart=/bin/a\n${key}=${line}\n`])),
    After: (line) => `[Unit]\nAfter=${line}\n`, OnCalendar: (line) => `[Timer]\nOnCalendar=${line}\n`, ListenStream: (line) => `[Socket]\nListenStream=${line}\n`,
    file: (line) => `# /etc/systemd/system/${line}.service\n`, section: (line) => `[${line}]\n`, setting: (line) => `[Service]\n${line}=1\n`, bare: (line) => line,
  };
  expect(slow(Object.entries(places).flatMap(([place, make]) => Object.entries(SHAPES).map(([shape, line]) => [`${place} ${shape}`, () => read(make(line.slice(0, MAX_TEXT - 60)))])))).toBeNull();
});

test('very many lines, files and units are read in a moment', () => {
  test.setTimeout(120_000);
  const many = (make, size) => Array.from({ length: Math.floor(MAX_TEXT / size) }, (_, i) => make(i)).join('');
  const service = (text) => `[Service]\nExecStart=/bin/a\n${text}`;
  expect(slow(Object.entries({
    blank: rep('\n'), windows: rep('\r\n'), comments: rep('#\n'), headers: rep('\n# a.service\n'), sections: rep('[Service]\n'), nothing: rep('a\n'), joined: service(`Environment=${rep('\\\n')}`), joinedWords: service(`ExecStartPre=/bin/a ${rep('b\\\n')}`),
    same: service(rep('Environment=A=1\n')), cleared: service(rep('Environment=A=1\nEnvironment=\n')), single: service(rep('MemoryMax=1\n')), unknown: service(many((i) => `Rest${i}=1\n`, 12)), starts: service(rep('ExecStart=/a\n')), calls: service(rep('SystemCallFilter=~@privileged\n')),
    never: `[Timer]\n${rep('OnCalendar=*-02-30\n')}`, minutes: `[Timer]\n${rep('OnCalendar=*:0\n')}`, needs: `[Unit]\nRequires=${many((i) => `a${i}.service `, 14)}`,
    units: many((i) => `\n# /etc/systemd/system/a${i}.timer\n[Timer]\nOnCalendar=daily\n`, 62), files: many((i) => `\n# a.service.d/${i}.conf\n[Service]\nNice=1\n`, 42), longName: `# /etc/systemd/system/${'n'.repeat(247)}.service\n${service(`ExecStartPre=/bin/a ${rep('%n')}`)}`,
  }).map(([name, text]) => [name, () => read(text)]))).toBeNull();
});

test('every other reader takes long text in its stride', () => {
  test.setTimeout(120_000);
  const readers = {
    parseCron, cronSetting, cron: (text) => parseCron(`0 3 * * * ${text}`), system: (text) => parseCron(`0 3 * * * ${text}`, { system: true }), minutes: (text) => parseCron(`${text} 3 * * * x`), ends: (text) => parseCron(`${text}${rep('\n')}`), units: (text) => cronToUnits({ ok: true, reboot: true, command: text }), unitNameFor,
    calendar: (text) => { const found = parseCalendar(text); if (found.ok) nextRuns(found.spec, 1.8e15, 3); }, toTime, trimBlank, unitName, parseHash: (text) => parseHash(`#cal=${text}`), parseOld, parseProgress, shellWords: (text) => secretInWords(shellWords(text)), argument: (text) => secretInWords(['/usr/bin/mysql', text, `--${text}`, text]),
    variable: (text) => secretInVariable('X', text), name: (text) => secretInVariable(text, text), credential: (text) => secretInCredential(text, text),
  };
  expect(slow(Object.entries(readers).flatMap(([name, reader]) => Object.entries(SHAPES).map(([shape, line]) => [`${name} ${shape}`, () => { try { reader(line); } catch (error) { if (error.name !== 'Error') throw error; } }])))).toBeNull();
});

// ---------- in the browser: drawing, and what is remembered ----------

const line = (length) => `[Service]\nExecStart=/bin/a\nEnvironment=X=${'a'.repeat(length)}\n`;
const HEAVY = {
  'one long variable': line(MAX_TEXT - 60), 'a path of stars': `[Service]\nExecStart=/bin/a /${rep('*', MAX_TEXT - 60)}=\n`, '50,000 lines nobody knows': rep('a\n'), 'thousands of settings': `[Service]\n${rep('Nice=1\n', MAX_TEXT - 20)}`,
  'thousands of units': Array.from({ length: 3000 }, (_, i) => `\n# /etc/systemd/system/a${i}.timer\n[Timer]\nOnCalendar=daily\n`).join(''),
};
/** Puts a text in the box and waits until it has been drawn. Gives the longest time the page did not answer. */
const paste = (page, value) => page.evaluate(async (text) => {
  let last = window.performance.now(), worst = 0;
  const beat = window.setInterval(() => { const now = window.performance.now(); worst = Math.max(worst, now - last); last = now; }, 10);
  const box = document.getElementById('unit-text');
  box.value = text;
  box.dispatchEvent(new Event('input'));
  await new Promise((done) => { window.setTimeout(done, 500); });
  await new Promise((done) => { window.setTimeout(done, 100); });
  window.clearInterval(beat);
  return worst;
}, value);

test('a hostile text is drawn in a moment, is cut where a browser could not show it, and does not lock the page', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, { local: { [`${NS}.keep`]: '1' } });
  for (const [name, text] of Object.entries(HEAVY)) {
    expect(await paste(page, text), name).toBeLessThan(LIMIT);
    await expect(page.locator('#unit-summary'), name).not.toBeEmpty();
    expect(await page.locator('#unit-results *').count(), name).toBeLessThan(20_000);
    // it is remembered, and opening the page again works just as fast
    expect((await stored(page, 'text')).length, name).toBe(text.length);
    const from = Date.now();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-ready', 'true');
    await expect(page.locator('#unit-text')).toHaveValue(text);
    expect(Date.now() - from, name).toBeLessThan(LIMIT * 2);
  }
});

test('a stored text that the browser gave up on is put aside, not shown again and not lost', async ({ page }) => {
  const mine = '[Service]\nExecStart=/bin/mine\n';
  await open(page, { local: { [`${NS}.keep`]: '1', [`${NS}.text`]: mine, [`${NS}.text.open`]: '1' } });
  await expect(page.locator('#notice-text')).toContainText('Your saved text was put aside');
  await expect(page.locator('#unit-text')).not.toHaveValue(mine);
  expect(await stored(page, 'text')).toBeNull();
  expect(JSON.parse(await stored(page, 'text.old'))).toEqual([mine]);
  // the other parts work, and the text comes back when the reader asks for it
  await page.locator('#tab-limits').click();
  await expect(page.locator('#limit-summary')).not.toBeEmpty();
  await page.locator('#tab-unit').click();
  await page.locator('#unit-back').click();
  await expect(page.locator('#unit-text')).toHaveValue(mine);
  await expect.poll(() => stored(page, 'text.open')).toBeNull();
  expect(await stored(page, 'text')).toBe(mine);
  await page.reload();
  await expect(page.locator('#unit-text')).toHaveValue(mine);
  await expect(page.locator('#notice')).toBeHidden();
});
