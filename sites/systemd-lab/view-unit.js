// The Unit part: a text on the left, what systemd and this page say about it on the right.
import { $, h } from './dom.js?v=e5c169374e';
import { lineAt, mergedLines, MOST_UNITS, readDesk } from './desk.js?v=e5c169374e';
import { buildUnits, EXAMPLE_IDS, EXAMPLES, FORM, FORM_DEFAULTS, goodName } from './examples.js?v=e5c169374e';
import { freeCommands, makeAccount } from './commands.js?v=e5c169374e';
import { fill, listOf } from './i18n.js?v=e5c169374e';
import { readTimer, timerRuns } from './timers.js?v=e5c169374e';
import { badge, codeBox, exposureTable, fold, localTime, options, page, scoreText, setText, t, word } from './ui.js?v=e5c169374e';
import { commandsOf, serviceType, timerValues } from './check.js?v=e5c169374e';
import { addOld, MAX_OLD, mergeOld } from './storage.js?v=e5c169374e';
import { FINDINGS } from './words-findings.js?v=e5c169374e';
import { SETTINGS, SPECIFIERS } from './words-settings.js?v=e5c169374e';

// How much of a very long text is drawn. Everything is read, but a browser cannot show 100,000 rows.
const MOST = { findings: 100, lines: 20, rows: 500, value: 1000, word: 300 };
/**
 * `own`: the text is the reader's, not an example or one that a link brought. `old`: earlier texts of the reader that something
 * else has replaced (see addOld in storage.js), where `stored` is false for those that the reader has emptied. `built`: what the form
 * has just written, so that the page can ask whether the name is free.
 */
const state = { desk: { files: [], units: [], long: false, left: 0 }, example: null, origin: null, row: 0, timer: 0, own: false, old: [], built: null };
const box = () => $('unit-text');

const cut = (text, most) => (text.length > most ? `${text.slice(0, most)}…` : text);
const more = (count, most) => (count > most ? h('p', { class: 'note', text: fill(t().moreItems, { n: count - most }) }) : null);
/** The text of a finding with its values put in. */
export const findingText = ({ code, args }) => word(FINDINGS[code]).replace(/\{(\d)\}/g, (whole, i) => cut(String(args[i] ?? ''), MOST.word));

function lineButtons(item) {
  const seen = new Set();
  return item.at.filter(({ row }) => !seen.has(row) && seen.add(row)).slice(0, MOST.lines).map(({ row }) => h('button', { type: 'button', class: 'line-link', text: fill(t().line, { n: row }), attrs: { 'data-row': row, 'aria-label': fill(t().goLine, { n: row }) } }));
}
const finding = (item) => h('li', { class: 'finding', attrs: { 'data-code': item.code, 'data-state': item.state } },
  h('p', { class: 'finding-head' }, item.code === 'unknownKey' ? badge('unknown', t().levels.unknown) : badge(item.state, t().levels[item.state]), ' ', ...lineButtons(item).flatMap((button) => [button, ' ']), h('span', { class: 'from', text: item.entry?.unread ? t().unread : item.code === 'unknownKey' ? '' : t().froms[item.from] })),
  h('p', { text: findingText(item) }));

const findings = (items) => [h('ul', { class: 'findings' }, ...items.slice(0, MOST.findings).map(finding)), more(items.length, MOST.findings)];

function mergedTable(unit) {
  const words = t(), all = mergedLines(unit, state.desk.files);
  return h('div', {}, h('div', { class: 'table-wrap', tabIndex: 0, attrs: { role: 'region', 'aria-label': words.merged } }, h('table', {},
    h('thead', {}, h('tr', {}, ...words.mergedHead.map((text) => h('th', { text, attrs: { scope: 'col' } })))),
    h('tbody', {}, ...all.slice(0, MOST.rows).map((row) => h('tr', { attrs: { 'data-merged': row.state } }, h('td', { class: 'number', text: String(row.row) }), h('th', { attrs: { scope: 'row' } }, h('code', { text: `${cut(row.key, MOST.word)}=` })), h('td', {}, h('code', { text: cut(row.value, MOST.value) })), h('td', { text: words.mergedStates[row.state] })))))), more(all.length, MOST.rows));
}

function unitCard(unit) {
  const words = t();
  const main = unit.items.filter((item) => ['stop', 'skip', 'warn'].includes(item.state));
  const tips = unit.items.filter((item) => !['stop', 'skip', 'warn'].includes(item.state));
  const card = h('section', { class: 'card unit', attrs: { 'data-unit': unit.name, 'aria-label': unit.name } }, h('h3', {}, h('code', { text: unit.name })));
  if (unit.unit.noMain) card.append(h('p', { text: words.noMain }));
  else card.append(h('p', { class: 'verdict', attrs: { 'data-verdict': unit.refused ? 'no' : 'yes' } }, badge(unit.refused ? 'stop' : 'good', fill(unit.refused ? words.refuses : words.loads, { v: page.version })), main.length || unit.refused ? null : ` ${words.clean}`));
  if (unit.triggers.length) card.append(h('p', { class: 'note', text: fill(words.triggers, { names: listOf(unit.triggers, page.lang) }) }));
  if (main.length) card.append(...findings(main).filter(Boolean));
  if (unit.type === 'timer' && !unit.refused) {
    const now = page.now() * 1000;
    const { runs } = timerRuns(readTimer(unit.unit, page.zone), { now, boot: now, count: 3, zone: page.zone, version: page.version });
    if (runs.length) card.append(h('p', { class: 'next' }, `${fill(words.nextOf, { zone: page.zone })}: `, h('span', { text: runs.map(({ at }) => localTime(at / 1e6, page.zone).text).join(' · ') })), h('p', {}, h('button', { type: 'button', class: 'btn', text: words.openTimers, attrs: { 'data-open-timer': unit.name } })));
  }
  if (tips.length) card.append(fold(`tips-${unit.name}`, fill(words.tips, { n: tips.length }), findings(tips)));
  if (unit.unit.files.length > 1 || unit.unit.covered.length) {
    card.append(h('p', { class: 'note', text: `${words.files}:` }), h('ol', { class: 'files' }, ...unit.unit.files.slice(0, MOST.findings).map((file) => h('li', {}, h('code', { text: cut(file.path, MOST.word) })))),
      ...unit.unit.covered.slice(0, MOST.findings).map(({ file, by }) => h('p', { class: 'note', text: fill(words.covered, { file: cut(file.path, MOST.word), by: cut(by.path, MOST.word) }) })));
  }
  if (unit.unit.entries.length) card.append(fold(`merged-${unit.name}`, words.merged, mergedTable(unit), { open: unit.unit.files.length > 1 }));
  if (unit.exposure) card.append(fold(`exposure-${unit.name}`, fill(words.exposureOf, { n: scoreText(unit.exposure.exposure), level: unit.exposure.level }), [h('p', { text: words.scoreNote }), ...exposureTable(unit.exposure), h('p', { text: words.hardenLink })]));
  return card;
}

function drawLine() {
  const words = t();
  const found = state.row ? lineAt(state.desk, state.row) : null;
  const out = [h('p', { class: 'line-head' }, h('strong', { text: state.row ? fill(words.line, { n: state.row }) : words.thisLine }), found?.kind === 'setting' ? h('code', { text: ` ${cut(found.key, MOST.word)}=` }) : null)];
  if (!state.desk.units.length || !found) out.push(h('p', { text: words.noLine }));
  else if (found.kind === 'section') out.push(h('p', { text: fill(words.lineSection, { name: cut(found.section || '?', MOST.word) }) }));
  else if (found.kind !== 'setting') out.push(h('p', { text: { path: words.linePath, lost: words.lineLost, blank: words.lineBlank, comment: words.lineComment }[found.kind] }));
  else {
    const text = Object.hasOwn(SETTINGS, found.key) ? word(SETTINGS[found.key]) : fill(found.page || found.versions.length ? words.noWords : words.unknownWords, { key: `${cut(found.key, MOST.word)}=` });
    out.push(h('p', { text }));
    for (const { letter, value } of found.specifiers.slice(0, MOST.lines)) out.push(h('p', { text: fill(value === null ? words.specifierOpen : words.specifierSure, { letter, what: word(SPECIFIERS[letter]), value: cut(value ?? '', MOST.word) }) }));
    if (found.page) out.push(h('p', { class: 'note' }, h('a', { href: `https://www.freedesktop.org/software/systemd/man/257/${found.page}.html#${encodeURIComponent(found.key)}=`, text: fill(words.manual, { page: `${found.page}(5)` }), attrs: { rel: 'noopener noreferrer' } }), found.since && found.since > 250 ? ` ${fill(words.sinceText, { n: found.since })}` : null));
  }
  $('unit-line').replaceChildren(...out);
}

function read() {
  state.desk = readDesk(box().value, { name: $('unit-name').value, version: page.version, now: page.now(), zone: page.zone });
}
export function drawUnit() {
  const words = t();
  read();
  const { units, long, left } = state.desk;
  const bad = units.filter((unit) => unit.refused && !unit.unit.noMain).map(({ name }) => name);
  setText($('unit-summary'), long ? words.tooLong : !units.length ? words.emptyDesk : bad.length ? fill(words.deskBad, { v: page.version, names: listOf(bad, page.lang) })
    : fill(units.length === 1 ? words.deskOkOne : words.deskOk, { n: units.length, v: page.version, w: units.reduce((sum, { counts }) => sum + counts.warn + counts.skip, 0) }));
  $('unit-results').replaceChildren(...units.map(unitCard), ...(left ? [h('p', { class: 'note', text: fill(words.moreUnits, { n: left, most: MOST_UNITS }) })] : []));
  drawLine();
  drawFree();
  drawOld();
}
/** The question that has to be answered before a new unit is used. A name can belong to somebody else already. */
function drawFree() {
  const words = t();
  if (!state.built) { $('unit-free').replaceChildren(); return; }
  const { name, account, types } = state.built;
  $('unit-free').replaceChildren(h('section', { class: 'card first', attrs: { 'aria-labelledby': 'free-title' } }, h('h3', { id: 'free-title', text: fill(words.freeTitle, { name }) }), h('p', { text: words.freeAsk }), codeBox(freeCommands(name, types, account).join('\n'), words.freeTitle.replace('{name}', name)),
    ...(account === 'user' ? [h('p', { text: words.freeMake }), codeBox(makeAccount(name), 'useradd')] : []), h('p', { class: 'note', text: words.freeSecret })));
}
export function drawOld() {
  $('unit-before').hidden = !state.old.length;
  const open = !$('unit-keep').checked || state.old.some(({ stored }) => !stored);
  setText($('unit-before-note'), state.old.length ? `${fill(t().keptBefore, { n: MAX_OLD })}${open ? ` ${t().keptOpen}` : ''}` : '');
}

/** Replaces the text. The reader's own text is put aside first, never thrown away. */
function setTextarea(text, example, { own = false, built = null } = {}) {
  if (state.own && box().value !== text && box().value !== state.built?.text) state.old = addOld(state.old, box().value, true);
  state.own = own;
  state.built = built;
  box().value = text;
  box().scrollTop = 0;
  state.example = example;
  state.origin = example;
  $('unit-example').value = example || '';
  state.row = 0;
  drawUnit();
}
export function showExample(id) { setTextarea(EXAMPLES[id], id); }
/** The reader's own text, from the memory of the browser. */
export function showText(text) { setTextarea(text, null, { own: true }); }
/** Puts earlier texts back in the list, for example those the browser remembers. */
export function keepOld(texts) { for (const text of texts) state.old = addOld(state.old, text); drawOld(); }
/** Takes back the latest of the earlier texts. The one it replaces goes last in the line, so that pressing again shows them all. */
function bringBack(draw) {
  const last = state.old.at(-1);
  if (!last) return;
  const now = state.own && box().value.trim() !== '' && box().value !== last.text ? [{ text: box().value, stored: true }] : [];
  state.old = [...now, ...state.old.slice(0, -1).filter(({ text }) => text !== now[0]?.text)];
  state.own = false; // it is in the list already
  draw(() => showText(last.text));
}
export const unitExample = () => state.example;
/**
 * What the browser may remember: the text to show the next time, or null, and the earlier ones. While the box holds an example,
 * that is still the text the reader had before it.
 */
export function unitTexts() {
  const old = state.old.filter(({ stored }) => stored), last = old.at(-1);
  const texts = (items) => items.map(({ text }) => text);
  if (state.own) return { text: box().value, old: texts(old) };
  return last?.latest ? { text: last.text, old: texts(old.slice(0, -1)) } : { text: null, old: texts(old) };
}

/** Takes in what another tab has stored since this one did (see mergeOld in storage.js). */
export function meetOthers(theirs, seen) { state.old = mergeOld(state.old, theirs, seen, state.own ? box().value : null); drawOld(); }

/** What the missions want to know. `example`: where the text started. */
export function unitFacts() {
  const [first] = state.desk.units;
  if (!first || !first.type) return null;
  const starts = first.type === 'service' ? commandsOf(first.unit, 'ExecStart') : [];
  return {
    example: state.origin, name: first.name, type: first.type, refused: first.refused, codes: new Set(first.items.map(({ code }) => code)), starts: starts.length, startFile: starts[0]?.entry.file,
    serviceType: first.type === 'service' ? serviceType(first.unit) : null, keys: new Set(first.unit.entries.filter((entry) => entry.state !== 'skip' && entry.value !== '').map(({ key }) => key)),
  };
}

const rowNow = () => box().value.slice(0, box().selectionStart).split('\n').length;
function goToRow(row) {
  const lines = box().value.split('\n');
  const from = lines.slice(0, row - 1).reduce((sum, line) => sum + line.length + 1, 0);
  box().focus();
  box().setSelectionRange(from, from + (lines[row - 1] || '').length);
  const height = parseFloat(getComputedStyle(box()).lineHeight) || 20;
  box().scrollTop = Math.max(0, (row - 3) * height);
  state.row = row;
  drawLine();
}

function buildLabels() {
  const words = t();
  options('unit-example', [['', words.ownText], ...EXAMPLE_IDS.map((id) => [id, words.exampleNames[id]])], state.example || '');
  const value = (id, fallback) => $(id).value || fallback;
  options('build-kind', FORM.kind.map((id) => [id, words.kinds[id]]), value('build-kind', FORM_DEFAULTS.kind));
  options('build-account', FORM.account.map((id) => [id, words.accounts[id]]), value('build-account', FORM_DEFAULTS.account));
  options('build-restart', FORM.restart.map((id) => [id, words.restarts[id]]), value('build-restart', FORM_DEFAULTS.restart));
  options('build-when', FORM.when.map((id) => [id, words.whens[id]]), value('build-when', FORM_DEFAULTS.when));
}
function formParts() {
  const kind = $('build-kind').value;
  $('build-restart').disabled = !['daemon', 'socket'].includes(kind);
  $('build-when').disabled = kind !== 'job';
}
export function labelUnit() { buildLabels(); formParts(); drawUnit(); }

/** `openTimer`: shows a timer in its own part. `careful`: does something with a stored text so that a browser that gives up on it does not try again. */
export function startUnit({ openTimer, careful }) {
  buildLabels();
  $('build-name').value = FORM_DEFAULTS.name;
  $('build-program').value = FORM_DEFAULTS.program;
  $('unit-name').value = 'my-app';
  formParts();
  const later = () => { window.clearTimeout(state.timer); state.timer = window.setTimeout(() => { drawUnit(); page.change(); }, 200); };
  box().addEventListener('input', () => {
    state.example = null;
    state.own = true;
    $('unit-example').value = '';
    state.row = rowNow();
    later();
  });
  $('unit-name').addEventListener('input', later);
  const moved = () => { const row = rowNow(); if (row !== state.row) { state.row = row; drawLine(); } };
  for (const name of ['keyup', 'click', 'select']) box().addEventListener(name, moved);
  $('unit-example').addEventListener('change', (event) => { if (event.target.value) showExample(event.target.value); page.change(); });
  $('unit-clear').addEventListener('click', () => {
    setTextarea('', null, { own: true });
    // emptying is also a way to get rid of a text: the browser forgets it, and only this open page can bring it back
    state.old = state.old.map(({ text }) => ({ text, stored: false }));
    drawOld();
    box().focus();
    page.change();
  });
  $('unit-back').addEventListener('click', () => { bringBack(careful); page.say(t().broughtBack); box().focus(); page.change(); });
  $('unit-results').addEventListener('click', (event) => {
    const link = event.target.closest('[data-row]');
    if (link) goToRow(Number(link.dataset.row));
    const timer = event.target.closest('[data-open-timer]');
    if (timer) {
      const { unit } = state.desk.units.find(({ name }) => name === timer.dataset.openTimer);
      openTimer(unit, timerValues(unit), !state.example);
    }
  });
  $('build-kind').addEventListener('change', formParts);
  $('build-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const words = t();
    const name = $('build-name').value.trim(), program = $('build-program').value.trim();
    const problem = !goodName(name) ? words.buildBadName : !program ? words.buildNoProgram : '';
    setText($('build-problem'), problem);
    if (problem) { $(goodName(name) ? 'build-program' : 'build-name').focus(); return; }
    const kind = $('build-kind').value, account = $('build-account').value;
    const text = buildUnits({ kind, name, program, account, restart: $('build-restart').value, when: $('build-when').value });
    setTextarea(text, null, { own: true, built: { text, name, account, types: { daemon: ['service'], job: ['timer', 'service'], socket: ['socket', 'service'], path: ['path', 'service'] }[kind] } });
    page.say(fill(words.built, { name }));
    page.change();
    $('unit-side').scrollIntoView({ block: 'nearest' });
  });
}
