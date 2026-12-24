// Splitting and small value readers with the same rules as systemd's own (quotes, escapes, times, sizes).
// Nothing here changes the page; every function takes text and returns plain data.

export const SPACES = ' \t\n\r';

/** Without blanks at either end. A pattern for the end would try every blank in the text again and again. */
export function trimBlank(text) {
  let from = 0, to = text.length;
  while (from < to && SPACES.includes(text[from])) from += 1;
  while (to > from && SPACES.includes(text[to - 1])) to -= 1;
  return text.slice(from, to);
}

export class Unreadable extends Error {
  constructor(code, ...args) { super(code); this.code = code; this.args = args; }
}

const SIMPLE = { a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', '"': '"', "'": "'", s: ' ' };

/** One C escape after the backslash. Returns [text, characters used] or null. */
function escapeAt(text, at) {
  const char = text[at];
  if (Object.hasOwn(SIMPLE, char)) return [SIMPLE[char], 1];
  const size = { x: 2, u: 4, U: 8 }[char];
  if (size) {
    const hex = text.slice(at + 1, at + 1 + size);
    if (hex.length !== size || !/^[0-9a-f]+$/i.test(hex)) return null;
    const code = parseInt(hex, 16);
    if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code < 0xe000)) return null;
    return [String.fromCodePoint(code), size + 1];
  }
  const octal = text.slice(at, at + 3);
  if (!/^[0-7]{3}$/.test(octal)) return null;
  const code = parseInt(octal, 8);
  return code === 0 || code > 255 ? null : [String.fromCodePoint(code), 3];
}

/**
 * The next word. Options: separators, unquote, escapes (C escapes), relaxEscapes, keepEscapes, single (every
 * separator counts), separatorEscapes. Returns [word, rest] with rest null at the end, or null when there is no word.
 */
export function nextWord(text, options = {}) {
  if (text === null) return null;
  const { separators = SPACES, unquote, escapes, relaxEscapes, keepEscapes, single, separatorEscapes } = options;
  let at = 0, out = '', any = Boolean(single), quote = '';
  if (!single) while (at < text.length && separators.includes(text[at])) at += 1;
  if (at >= text.length) return any ? ['', null] : null;
  if (single && separators.includes(text[at])) return ['', text.slice(at + 1)];
  for (; at < text.length; at += 1) {
    const char = text[at];
    if (char === '\\' && !keepEscapes) {
      at += 1;
      if (at >= text.length) {
        if (relaxEscapes && !quote) { out += '\\'; break; }
        throw new Unreadable('quote');
      }
      if (escapes || separatorEscapes) {
        const found = escapes ? escapeAt(text, at) : null;
        if (found) { out += found[0]; at += found[1] - 1; }
        else if (separatorEscapes && (separators.includes(text[at]) || text[at] === '\\')) out += text[at];
        else if (relaxEscapes) out += `\\${text[at]}`;
        else throw new Unreadable('escape');
      } else out += text[at];
    } else if (quote) {
      if (char === quote) quote = '';
      else out += char;
    } else if (unquote && (char === '"' || char === "'")) quote = char;
    else if (separators.includes(char)) {
      at += 1;
      if (!single) while (at < text.length && separators.includes(text[at])) at += 1;
      if (!single && at >= text.length) return [out, null];
      return [out, text.slice(at)];
    } else out += char;
  }
  if (quote) throw new Unreadable('quote');
  return [out, null];
}

export function words(text, options) {
  const out = [];
  for (let next = nextWord(text, options); next; next = nextWord(next[1], options)) out.push(next[0]);
  return out;
}

const TRUE = ['1', 'yes', 'y', 'true', 't', 'on'];
const FALSE = ['0', 'no', 'n', 'false', 'f', 'off'];

export function toBool(text) {
  const word = text.toLowerCase();
  return TRUE.includes(word) ? true : FALSE.includes(word) ? false : null;
}

const UNITS = [
  ['seconds', 1e6], ['second', 1e6], ['sec', 1e6], ['s', 1e6], ['minutes', 6e7], ['minute', 6e7], ['min', 6e7],
  ['months', 2629800e6], ['month', 2629800e6], ['M', 2629800e6], ['msec', 1e3], ['ms', 1e3], ['m', 6e7],
  ['hours', 3600e6], ['hour', 3600e6], ['hr', 3600e6], ['h', 3600e6], ['days', 86400e6], ['day', 86400e6], ['d', 86400e6],
  ['weeks', 604800e6], ['week', 604800e6], ['w', 604800e6], ['years', 31557600e6], ['year', 31557600e6], ['y', 31557600e6],
  ['usec', 1], ['us', 1], ['\u03bcs', 1], ['\u00b5s', 1],
];

/** A time span in microseconds, Infinity, or null. `unit` is what a plain number means. */
export function toTime(text, unit = 1e6) {
  let rest = text.replace(/^[ \t\n\r]+/, '');
  if (rest.startsWith('infinity')) return rest.slice(8).trim() === '' ? Infinity : null;
  let total = 0, any = false;
  for (;;) {
    rest = rest.replace(/^[ \t\n\r]+/, '');
    if (rest === '') return any ? total : null;
    // strtoll takes a sign; a minus is refused, also before 0
    const match = /^(\+?\d+|(?=\.\d))/.exec(rest);
    if (!match) return null;
    rest = rest.slice(match[0].length);
    const whole = match[0] === '' ? 0 : Number(match[0]);
    if (whole > 9.2e18) return null;
    let part = '';
    if (rest[0] === '.') {
      part = /^\.(\d*)/.exec(rest)[1];
      rest = rest.slice(part.length + 1);
      if (part === '') return null;
    }
    const spaced = rest.replace(/^[ \t\n\r]+/, '');
    const found = UNITS.find(([name]) => spaced.startsWith(name));
    let factor = unit;
    if (found) { rest = spaced.slice(found[0].length); factor = found[1]; }
    else if (spaced !== '' && spaced === rest) return null; // 12.34.56, 5x
    else rest = spaced;
    let value = whole * factor;
    for (let i = 0, step = Math.trunc(factor / 10); i < part.length; i += 1, step = Math.trunc(step / 10)) value += Number(part[i]) * step;
    if (total + value >= 18446744073709551615) return null;
    total += value;
    any = true;
  }
}

const SIZE_1024 = [['E', 2 ** 60], ['P', 2 ** 50], ['T', 2 ** 40], ['G', 2 ** 30], ['M', 2 ** 20], ['K', 2 ** 10], ['B', 1], ['', 1]];
const SIZE_1000 = [['E', 1e18], ['P', 1e15], ['T', 1e12], ['G', 1e9], ['M', 1e6], ['K', 1e3], ['B', 1], ['', 1]];

/** Bytes, or null. Parts must get smaller: 1G500M. */
export function toSize(text, base = 1024) {
  const table = base === 1000 ? SIZE_1000 : SIZE_1024;
  let rest = text, total = 0, from = 0;
  if (rest.trim() === '') return null;
  do {
    rest = rest.replace(/^[ \t\n\r]+/, '');
    const match = /^\+?\d+/.exec(rest);
    if (!match) return null;
    rest = rest.slice(match[0].length);
    let part = '';
    if (rest[0] === '.' && !(rest[1] === '.')) {
      part = /^\.(\d*)/.exec(rest)[1];
      rest = rest.slice(part.length + 1);
    }
    rest = rest.replace(/^[ \t\n\r]+/, '');
    const at = table.findIndex(([name], i) => i >= from && rest.startsWith(name));
    if (at < 0) return null;
    rest = rest.slice(table[at][0].length);
    total += Number(match[0]) * table[at][1] + (part ? Math.floor(Number(`0.${part}`) * table[at][1]) : 0);
    if (total >= 18446744073709551615) return null;
    from = at + 1;
  } while (rest !== '');
  return total;
}

/** 12.5% as parts of 10000; also ‰ and ‱. null when it is not a share. */
export function toShare(text, limit = 10000) {
  const match = /^(\d+)(?:\.(\d{1,2}))?(%|\u2030|\u2031)$/.exec(text);
  if (!match) return null;
  const [, whole, part = '', sign] = match;
  const places = { '%': 2, '\u2030': 1, '\u2031': 0 }[sign];
  if (part.length > places) return null;
  const value = Number(whole) * 10 ** places + Number(part.padEnd(places, '0') || 0);
  return value > Math.min(limit, 2147483647) ? null : value;
}

/** Whole number as systemd reads it: 0x, 0b and 0o work, and an old leading 0 means octal. */
export function toNumber(text, { min = 0, max = 4294967295 } = {}) {
  const match = /^[ \t\n\r]*([+-]?)(0x[0-9a-f]+|0b[01]+|0o[0-7]+|\d+)$/i.exec(text);
  if (!match) return null;
  let digits = match[2];
  if (/^0[0-9]+$/.test(digits)) {
    if (/[89]/.test(digits)) return null;
    digits = `0o${digits.slice(1)}`;
  }
  const value = BigInt(digits.toLowerCase()) * (match[1] === '-' ? -1n : 1n);
  return value >= BigInt(min) && value <= BigInt(max) ? Number(value) + 0 : null;
}

export const isAbsolute = (path) => path.startsWith('/');
export const tidyPath = (path) => {
  const parts = path.split('/').filter((part) => part !== '' && part !== '.');
  return (path.startsWith('/') ? '/' : '') + parts.join('/');
};
const hasUp = (path) => path.split('/').includes('..');

/** null when the path is fine, else the reason. */
export function pathProblem(path, { relative = false } = {}) {
  if (!relative && !isAbsolute(path)) return 'pathAbsolute';
  if (relative && isAbsolute(path)) return 'pathRelative';
  const tidy = tidyPath(path);
  if (tidy === '' || tidy.length > 4095 || tidy.split('/').some((part) => part.length > 255)) return 'pathShape';
  if (hasUp(tidy)) return 'pathUp';
  return null;
}

export const UNIT_TYPES = ['service', 'socket', 'target', 'device', 'mount', 'automount', 'swap', 'timer', 'path', 'slice', 'scope'];

/** { prefix, instance, type } or null. instance is null without @ and '' for a template. */
export function unitName(name) {
  if (name.length > 255) return null;
  const match = /^([A-Za-z0-9:_.\\-]+)(@([A-Za-z0-9:_.\\@-]*))?\.([a-z]+)$/.exec(name);
  if (!match || !UNIT_TYPES.includes(match[4])) return null;
  return { prefix: match[1], instance: match[2] === undefined ? null : match[3], type: match[4] };
}

/** The reverse of systemd-escape. */
export const unescapeName = (text) => text.replace(/-/g, '/').replace(/\\x([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

/** A time span as systemd prints it: 1min 30s. `accuracy` as in format_timespan(). */
export function timeText(time, accuracy = 1) {
  if (time === Infinity) return 'infinity';
  if (time <= 0) return '0';
  const steps = [['y', 31557600e6], ['month', 2629800e6], ['w', 604800e6], ['d', 86400e6], ['h', 3600e6], ['min', 6e7], ['s', 1e6], ['ms', 1e3], ['us', 1]];
  const out = [];
  let left = time;
  for (const [name, size] of steps) {
    if (left <= 0 || (left < accuracy && out.length)) break;
    if (left < size) continue;
    const whole = Math.floor(left / size);
    let part = left % size;
    if (left < 6e7 && part > 0) {
      let places = Math.round(Math.log10(size));
      for (let step = accuracy; step > 1; step /= 10) { part = Math.floor(part / 10); places -= 1; }
      if (places > 0) { out.push(`${whole}.${String(part).padStart(places, '0')}${name}`); break; }
      part = left % size;
    }
    out.push(`${whole}${name}`);
    left = part;
  }
  return out.join(' ');
}
