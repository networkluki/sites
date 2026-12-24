// Language choice and small helpers for texts. The words live in text-en.js and text-sv.js.
import { EN } from './text-en.js?v=e5c169374e';
import { SV } from './text-sv.js?v=e5c169374e';

export const UI_LANGS = ['sv', 'en'];
/** A valid stored choice wins, then the browser's languages, then English. */
export function pickUiLang(stored, browserLanguages = []) {
  if (UI_LANGS.includes(stored)) return stored;
  for (const tag of browserLanguages ?? []) {
    const base = String(tag || '').toLowerCase().split('-')[0];
    if (UI_LANGS.includes(base)) return base;
  }
  return 'en';
}
export const UI = { en: EN, sv: SV };
/** fill("{a} of {b}", { a: 1, b: 2 }) */
export const fill = (text, values) => text.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(values, key) ? String(values[key]) : whole));
/** The text of a word list entry [en, sv]. */
export const pick = (pair, lang) => pair[lang === 'sv' ? 1 : 0];
/** 1.5 → "1.5" or "1,5" */
export const number = (value, lang, digits = 2) => { const text = String(Math.round(value * 10 ** digits) / 10 ** digits); return lang === 'sv' ? text.replace('.', ',') : text; };
/** Milliseconds → "2 s", "1.5 s", "100 ms" */
export const seconds = (ms, lang) => (ms > 0 && ms < 1000 ? `${Math.round(ms)} ms` : `${number(ms / 1000, lang)} s`);
/** Microseconds as a length of time in whole words: "3 d 4 h", "15 min", "20 s". At most two parts. */
export function howLong(micro, lang) {
  let left = Math.max(0, Math.round(micro / 1e6));
  if (left === 0) return micro >= 1000 ? `${number(micro / 1e3, lang)} ms` : '0 s';
  const parts = [];
  for (const [size, name] of [[86400, lang === 'sv' ? 'd' : 'd'], [3600, 'h'], [60, 'min'], [1, 's']]) {
    const count = Math.floor(left / size);
    if (count) parts.push(`${count} ${lang === 'sv' && name === 'h' ? 'tim' : name}`);
    left -= count * size;
  }
  return parts.slice(0, 2).join(' ');
}
export const listOf = (items, lang) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${lang === 'sv' ? 'och' : 'and'} ${items.at(-1)}`);
