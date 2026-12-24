// Parts that several tools share. Everything the page needs to know about itself is in `page`; app.js fills it in.
import { $, h } from './dom.js?v=e5c169374e';
import { tenths } from './exposure.js?v=e5c169374e';
import { fill, number, pick, UI } from './i18n.js?v=e5c169374e';
import { ROW_WORDS } from './words-harden.js?v=e5c169374e';
import { loadZone, toLocal, zoneAt } from './zone.js?v=e5c169374e';

export const page = { lang: 'en', version: '257', say: () => {}, change: () => {}, zone: 'UTC' };
export const t = () => UI[page.lang];
export const word = (pair) => pick(pair, page.lang);

/** A foldable part. Whether it is open is read from the one it replaces, so that drawing again does not close it. */
export function fold(key, summary, children, { open = false, label = null } = {}) {
  const before = document.querySelector(`details[data-fold="${CSS.escape(key)}"]`);
  return h('details', { class: 'fold', open: before ? before.open : open, attrs: { 'data-fold': key } }, h('summary', { text: summary, attrs: label ? { 'aria-label': label } : {} }), ...[children].flat());
}

/** Text to copy, with its button. The button's work is done in app.js. */
export function codeBox(text, name) {
  return h('div', { class: 'codebox' }, h('pre', { class: 'code', tabIndex: 0, attrs: { role: 'region', 'aria-label': name } }, h('code', { text })), h('button', { type: 'button', class: 'btn copy', text: t().copy, attrs: { 'data-copy': text, 'aria-label': fill(t().copyOf, { name }) } }));
}

const SIGNS = { stop: '✖', skip: '▲', warn: '▲', note: '●', info: '●', open: '?', unknown: '?', good: '✔', part: '◆', bad: '✖', na: '–', closed: '✔', breaks: '✖', maybe: '▲' };
/** A mark with a sign, a word and a colour. */
export const badge = (kind, text) => h('span', { class: 'badge', attrs: { 'data-kind': kind } }, h('span', { text: SIGNS[kind] || '●', attrs: { 'aria-hidden': 'true' } }), h('span', { class: 'say', text: ` ${text}` }));

export const scoreText = (value) => (page.lang === 'sv' ? tenths(value).replace('.', ',') : tenths(value));

/** A long setting name as code that breaks between its words first. */
export const nameCode = (text) => h('code', {}, ...text.split(/(?<=[a-z=/_])(?=[A-Z~@])/).flatMap((part, i) => (i ? [h('wbr'), part] : [part])));

/** The table of systemd-analyze security. */
export function exposureTable({ rows }) {
  const words = t();
  return [
    h('p', { class: 'note', text: fill(words.tableNote, { v: page.version }) }),
    h('div', { class: 'table-wrap', tabIndex: 0, attrs: { role: 'region', 'aria-label': words.tableTitle } }, h('table', { class: 'rows' },
      h('thead', {}, h('tr', {}, ...words.tableHead.map((text, i) => h(i ? 'th' : 'td', { text, attrs: i ? { scope: 'col' } : {} })))),
      h('tbody', {}, ...rows.map(({ row, state, exposure }) => h('tr', { attrs: { 'data-state': state } }, h('td', {}, badge(state, words.rowStates[state])), h('th', { attrs: { scope: 'row' } }, nameCode(row.name)), h('td', { text: word(ROW_WORDS[row.name]) }), h('td', { class: 'number', text: exposure ? scoreText(exposure) : '' })))))),
  ];
}

const DAYS = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], sv: ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'] };
const two = (value) => String(value).padStart(2, '0');
/** "Mon 2027-03-29 02:30:00", from seconds on a clock without changes. */
export function wallText(wall, { day = true, date = true, seconds = true } = {}) {
  const at = new Date(Math.floor(wall) * 1000);
  const clock = `${two(at.getUTCHours())}:${two(at.getUTCMinutes())}${seconds ? `:${two(at.getUTCSeconds())}` : ''}`;
  return `${day ? `${DAYS[page.lang][at.getUTCDay()]} ` : ''}${date ? `${at.getUTCFullYear()}-${two(at.getUTCMonth() + 1)}-${two(at.getUTCDate())} ` : ''}${clock}`.trim();
}
/** A moment (seconds) by the clock of a zone: { text, name }. */
export function localTime(seconds, zoneName, options) {
  const zone = loadZone(zoneName);
  const tm = toLocal(zone, Math.floor(seconds));
  return { text: wallText(Date.UTC(tm.year + 1900, tm.mon, tm.mday, tm.hour, tm.min, tm.sec) / 1000, options), name: zoneAt(zone, seconds).name };
}

export const amount = (value, digits) => number(value, page.lang, digits);
export const option = (value, text, selected = false) => h('option', { value, text, selected });
/** Fills a select and keeps the value. */
export function options(id, entries, value) {
  $(id).replaceChildren(...entries.map(([key, text]) => option(key, text)));
  $(id).value = value;
}
/** A summary for screen readers and eyes: only written when it has changed. */
export function setText(node, text) { if (node.textContent !== text) node.textContent = text; }

const SVG = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) if (value !== null && value !== undefined) node.setAttribute(name, value);
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}
