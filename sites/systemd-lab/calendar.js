// Calendar expressions (OnCalendar=): own parser and next-run search that follow systemd.time(7) and
// were compared with `systemd-analyze calendar`. All times are microseconds since 1970 in UTC.
import { loadZone, makeTime, toLocal, zoneAt, zoneKind } from './zone.js?v=e5c169374e';

export const VERSIONS = ['255', '257', '263'];
const SECOND = 1000000;
const INT_MAX = 2147483647;
const ALL_DAYS = 127;
const LAST_YEAR = 2199;
const ROUNDS = 1000;
const COMPONENTS = 240;
const DAY_NAMES = [
  ['monday', 0], ['mon', 0], ['tuesday', 1], ['tue', 1], ['wednesday', 2], ['wed', 2], ['thursday', 3], ['thu', 3],
  ['friday', 4], ['fri', 4], ['saturday', 5], ['sat', 5], ['sunday', 6], ['sun', 6],
];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

class Refused extends Error {
  constructor(code, at = 0) { super(code); this.code = code; this.at = at; }
}

const digit = (char) => char >= '0' && char <= '9';
const only = (value, repeat = 0) => [{ start: value, stop: -1, repeat }];

class Reader {
  constructor(text) { this.text = text; this.at = 0; }
  get char() { return this.text[this.at] || ''; }
  peek(step) { return this.text[this.at + step] || ''; }
  spaces() { while (this.char === ' ') this.at += 1; }
  fail(code = 'invalid') { throw new Refused(code, this.at); }
}

function readNumber(reader, micro) {
  if (!digit(reader.char)) reader.fail();
  const from = reader.at;
  while (digit(reader.char)) reader.at += 1;
  let value = Number(reader.text.slice(from, reader.at));
  if (value > INT_MAX) reader.fail('range');
  if (!micro) return value;
  value *= SECOND;
  if (reader.char === '.' && reader.peek(1) !== '.') {
    reader.at += 1;
    if (!digit(reader.char)) reader.fail();
    let part = 0;
    for (let i = 0; i < 6; i += 1) {
      part *= 10;
      if (digit(reader.char)) { part += Number(reader.char); reader.at += 1; }
    }
    if (reader.char >= '5' && reader.char <= '9') part += 1;
    while (digit(reader.char)) reader.at += 1;
    value += part;
  }
  if (value > INT_MAX) reader.fail('range');
  return value;
}

function readChain(reader, micro) {
  if (reader.char === '*') {
    reader.at += 1;
    return micro ? only(0, SECOND) : null;
  }
  const chain = [];
  for (;;) {
    if (chain.length > COMPONENTS) reader.fail('many');
    const start = readNumber(reader, micro);
    let stop = -1, repeat = 0;
    if (reader.char === '.' && reader.peek(1) === '.') {
      reader.at += 2;
      stop = readNumber(reader, micro);
      repeat = micro ? SECOND : 1;
    }
    if (reader.char === '/') {
      reader.at += 1;
      repeat = readNumber(reader, micro);
      if (repeat === 0) reader.fail('range');
    } else {
      if (start > INT_MAX - repeat) reader.fail('range');
      if (micro && stop >= 0 && start + repeat > stop) reader.fail();
    }
    if (!['', ' ', ',', '-', '~', ':'].includes(reader.char)) reader.fail();
    chain.unshift({ start, stop, repeat });
    if (reader.char !== ',') return chain;
    reader.at += 1;
  }
}

function readDays(reader, spec) {
  let open = -1, first = true;
  for (;;) {
    const rest = reader.text.slice(reader.at, reader.at + 10).toLowerCase();
    const found = DAY_NAMES.find(([name]) => rest.startsWith(name));
    if (!found) { if (first) return; reader.fail(); }
    const [name, day] = found;
    if (!['', '-', '.', ',', ' '].includes(reader.peek(name.length))) { reader.at += name.length; reader.fail(); }
    spec.days |= 1 << day;
    if (open >= 0) {
      if (open > day) reader.fail('dayorder');
      for (let j = open + 1; j < day; j += 1) spec.days |= 1 << j;
    }
    reader.at += name.length;
    if (reader.char === '') return;
    if (reader.char === ' ') { reader.spaces(); return; }
    if (reader.char === '.') {
      if (open >= 0 || reader.peek(1) !== '.') reader.fail();
      open = day;
      reader.at += 2;
    } else if (reader.char === '-') {
      if (open >= 0) reader.fail();
      open = day;
      reader.at += 1;
    } else {
      open = -1;
      reader.at += 1;
    }
    if (reader.char === '' || reader.char === ' ') {
      reader.spaces();
      if (open >= 0) reader.fail();
      return;
    }
    first = false;
  }
}

/** Returns true when the whole expression is done (@seconds). */
function readDate(reader, spec) {
  if (reader.char === '') return false;
  if (reader.char === '@') {
    const match = /^\s*([+-]?)(\d+)/.exec(reader.text.slice(reader.at + 1));
    if (!match) reader.fail();
    const seconds = Number(match[2]);
    if (match[1] === '-' && seconds > 0) reader.fail('range');
    if (seconds > 18446744073709) reader.fail('range');
    reader.at += 1 + match[0].length;
    const date = new Date(seconds * 1000);
    if (Number.isNaN(date.getTime())) reader.fail('range');
    Object.assign(spec, {
      utc: true, year: only(date.getUTCFullYear()), month: only(date.getUTCMonth() + 1), day: only(date.getUTCDate()),
      hour: only(date.getUTCHours()), minute: only(date.getUTCMinutes()), micro: only(date.getUTCSeconds() * SECOND),
    });
    return true;
  }
  const from = reader.at;
  const first = readChain(reader, false);
  if (reader.char === '' || reader.char === ':') { reader.at = from; return false; }
  const mark = () => {
    if (reader.char === '~') spec.fromEnd = true;
    else if (reader.char !== '-') reader.fail();
    reader.at += 1;
  };
  mark();
  const second = readChain(reader, false);
  if (reader.char === '' || reader.char === ' ') {
    reader.spaces();
    spec.month = first; spec.day = second;
    return false;
  }
  if (spec.fromEnd) reader.fail();
  mark();
  const third = readChain(reader, false);
  if (reader.char !== '' && reader.char !== ' ') reader.fail();
  reader.spaces();
  spec.year = first; spec.month = second; spec.day = third;
  return false;
}

function readTime(reader, spec) {
  if (reader.char === '') {
    spec.hour = only(0); spec.minute = only(0); spec.micro = only(0);
    return;
  }
  const colon = () => { if (reader.char !== ':') reader.fail(); reader.at += 1; };
  const hour = readChain(reader, false);
  colon();
  const minute = readChain(reader, false);
  let micro = only(0);
  if (reader.char !== '') {
    colon();
    micro = readChain(reader, true);
    if (reader.char !== '') reader.fail();
  }
  spec.hour = hour; spec.minute = minute; spec.micro = micro;
}

const SHORT = {
  minutely: { micro: [0] }, hourly: { minute: [0], micro: [0] }, daily: { hour: [0], minute: [0], micro: [0] },
  monthly: { day: [1], hour: [0], minute: [0], micro: [0] }, weekly: { days: 1, hour: [0], minute: [0], micro: [0] },
  yearly: { month: [1], day: [1], hour: [0], minute: [0], micro: [0] },
  quarterly: { month: [1, 4, 7, 10], day: [1], hour: [0], minute: [0], micro: [0] },
  semiannually: { month: [1, 7], day: [1], hour: [0], minute: [0], micro: [0] },
};
SHORT.annually = SHORT.yearly;
SHORT.anually = SHORT.yearly;
for (const name of ['biannually', 'bi-annually', 'semi-annually']) SHORT[name] = SHORT.semiannually;
export const SHORT_NAMES = Object.keys(SHORT);

const compare = (a, b) => a.start - b.start || a.stop - b.stop || a.repeat - b.repeat;

function tidy(chain) {
  if (!chain) return null;
  for (const item of chain) {
    if (item.stop > item.start && item.repeat > 0) item.stop -= (item.stop - item.start) % item.repeat;
    // `| 0`: the tool adds with 32 bits
    if ((item.stop > item.start && item.repeat > 0 && ((item.start + item.repeat) | 0) > item.stop) || item.start === item.stop) {
      item.repeat = 0;
      item.stop = -1;
    }
  }
  chain.sort(compare);
  return chain.filter((item, i) => i === 0 || compare(chain[i - 1], item) !== 0);
}

function chainFits(chain, from, to, fromEnd = false) {
  return !chain || chain.every(({ start, stop, repeat }, at) => {
    // counted from the end of the month, the tool takes 3 more days off for every part of the list
    const last = fromEnd ? to - 3 * (at + 1) : to;
    if (start < from || start > last || repeat > last - from) return false;
    if (stop >= 0) return stop >= from && stop <= last && start + repeat <= stop;
    return fromEnd ? start - repeat >= from : start + repeat <= last;
  });
}

/**
 * Reads one expression. `zone` is the zone of the computer that runs the timer; the expression may end in
 * "UTC", a zone name, or a short name of that zone (CET).
 */
export function parseCalendar(text, { zone = 'UTC', near = Date.now() / 1000 } = {}) {
  const spec = { days: 0, year: null, month: null, day: null, hour: null, minute: null, micro: null, fromEnd: false, utc: false, dst: -1, zone: null };
  let body = text;
  try {
    if (/ utc$/i.test(body)) {
      spec.utc = true;
      body = body.slice(0, -4);
    } else {
      const names = shortNames(zone, near);
      const lower = body.toLowerCase();
      const hit = names.findIndex((name) => name && lower.endsWith(` ${name.toLowerCase()}`));
      if (hit >= 0) {
        spec.dst = hit;
        spec.dstName = names[hit];
        body = body.slice(0, -names[hit].length - 1);
      } else {
        const space = body.lastIndexOf(' ');
        const name = body.slice(space + 1);
        if (space >= 0 && zoneKind(name) !== 'none') {
          spec.zone = name;
          spec.legacyZone = zoneKind(name) === 'legacy';
          body = body.slice(0, space);
        }
      }
    }
    if (body === '') throw new Refused('empty');
    const short = Object.hasOwn(SHORT, body.toLowerCase()) ? SHORT[body.toLowerCase()] : null;
    if (short) {
      for (const [key, value] of Object.entries(short)) spec[key] = key === 'days' ? value : value.map((start) => only(start)[0]);
    } else {
      const reader = new Reader(body);
      readDays(reader, spec);
      if (!readDate(reader, spec)) readTime(reader, spec);
      if (reader.char !== '') reader.fail();
    }
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    return { ok: false, code: error.code, at: error.at };
  }
  if (spec.zone === 'UTC') { spec.utc = true; spec.zone = null; }
  if (spec.days <= 0 || spec.days >= ALL_DAYS) spec.days = -1;
  if (spec.fromEnd && !spec.day) spec.fromEnd = false;
  for (const item of spec.year || []) {
    for (const key of ['start', 'stop']) {
      if (item[key] >= 0 && item[key] < 70) item[key] += 2000;
      else if (item[key] >= 70 && item[key] < 100) item[key] += 1900;
    }
  }
  for (const key of ['year', 'month', 'day', 'hour', 'minute', 'micro']) spec[key] = tidy(spec[key]);
  const field = [
    ['year', chainFits(spec.year, 1970, LAST_YEAR)], ['month', chainFits(spec.month, 1, 12)], ['day', chainFits(spec.day, 1, 31, spec.fromEnd)],
    ['hour', chainFits(spec.hour, 0, 23)], ['minute', chainFits(spec.minute, 0, 59)], ['micro', chainFits(spec.micro, 0, 60 * SECOND - 1)],
  ].find(([, fits]) => !fits);
  return field ? { ok: false, code: 'outside', field: field[0], at: 0 } : { ok: true, spec };
}

/** The short names (CET, CEST) of a zone around a moment: [normal time, summer time]. */
export function shortNames(name, near) {
  const zone = loadZone(name);
  if (!zone) return [null, null];
  const names = [null, null];
  for (let day = 0; day < 366; day += 30) {
    const kind = zoneAt(zone, near + day * 86400);
    names[kind.dst] ||= kind.name;
  }
  if (!names[0]) names[0] = names[1];
  return names[0] === 'UTC' ? [null, null] : names;
}

const pad = (value, size) => String(value).padStart(size, '0');
const fraction = (value) => `.${pad(value, 6)}`;

function chainText(chain, size, micro) {
  const unit = micro ? SECOND : 1;
  if (!chain || (micro && chain.some((item) => item.start === 0 && item.stop < 0 && item.repeat === SECOND))) return '*';
  return chain.map(({ start, stop, repeat }) => {
    let out = pad(Math.trunc(start / unit), size);
    if (start % unit > 0) out += fraction(start % unit);
    if (stop > 0) out += `..${pad(Math.trunc(stop / unit), size)}`;
    if (stop % unit > 0) out += fraction(stop % unit);
    if (repeat > 0 && !(stop > 0 && repeat === unit)) out += `/${Math.trunc(repeat / unit)}`;
    if (repeat % unit > 0) out += fraction(repeat % unit);
    return out;
  }).join(',');
}

export function daysText(days, names = DAYS, range = '..') {
  const parts = [];
  for (let from = 0; from < 7; from += 1) {
    if (!(days & (1 << from))) continue;
    let to = from;
    while (to < 6 && days & (1 << (to + 1))) to += 1;
    if (to === from) parts.push(names[from]);
    else parts.push(to === from + 1 ? `${names[from]},${names[to]}` : `${names[from]}${range}${names[to]}`);
    from = to;
  }
  return parts.join(',');
}

/** The "Normalized form" line of the tool. */
export function calendarText(spec) {
  let out = spec.days > 0 ? `${daysText(spec.days)} ` : '';
  out += `${chainText(spec.year, 4)}-${chainText(spec.month, 2)}${spec.fromEnd ? '~' : '-'}${chainText(spec.day, 2)} `;
  out += `${chainText(spec.hour, 2)}:${chainText(spec.minute, 2)}:${chainText(spec.micro, 2, true)}`;
  if (spec.utc) out += ' UTC';
  else if (spec.zone) out += ` ${spec.zone}`;
  else if (spec.dst >= 0) out += ` ${spec.dstName}`;
  return out;
}

const NONE = -1;
const STUCK = -2;
const FIELDS = ['year', 'mon', 'mday', 'hour', 'min', 'sec'];

/** One next run, or NONE/STUCK. `memory` keeps the last zone offset between calls, like the C library. */
function searchNext(spec, zone, afterMicro, version, memory) {
  const time = (tm) => {
    if (tm.year < 69) return null;
    return makeTime(zone, tm, memory);
  };
  const micros = afterMicro + 1;
  const start = toLocal(zone, Math.floor(micros / SECOND));
  let part = micros % SECOND;
  const startPart = part;
  let c = { ...start };
  let keepDst = false;

  const endOfMonth = (tm, day) => {
    const t = { ...tm, mon: tm.mon + 1, mday: 1 - day };
    return time(t) === null || t.mon !== tm.mon ? -1 : t.mday;
  };
  /** [changed, value], or null when nothing fits. */
  const match = (chain, tm, value) => {
    if (!chain) return [false, value];
    const fromEnd = spec.fromEnd && chain === spec.day;
    let best = null;
    for (const item of chain) {
      let from = item.start, to = item.stop;
      if (fromEnd) {
        from = endOfMonth(tm, item.start);
        to = endOfMonth(tm, item.stop);
        if (to > 0) [from, to] = [to, from];
      }
      if (from >= value) {
        if (best === null || from < best) best = from;
      } else if (item.repeat > 0) {
        const next = from + Math.ceil((value - from) / item.repeat) * item.repeat;
        if ((best === null || next < best) && (to < 0 || next <= to)) best = next;
      }
    }
    return best === null ? null : [best !== value, best];
  };
  /** 1 inside, 0 moved forward (c is changed), -1 refused. */
  const inside = () => {
    if (c.year + 1900 > LAST_YEAR) return -1;
    const t = { ...c };
    if (time(t) === null) return -1;
    let order = 0, at = 0;
    for (; at < FIELDS.length; at += 1) {
      order = Math.sign(t[FIELDS[at]] - c[FIELDS[at]]);
      if (order !== 0) break;
    }
    if (order < 0) return -1;
    if (order === 0) return 1;
    if (version === '263') {
      if (at === 0) t.mon = 0;
      if (at <= 1) t.mday = 1;
      if (at <= 2) t.hour = 0;
      if (at <= 3) t.min = 0;
      if (at <= 4) t.sec = 0;
      t.isdst = -1;
    } else if (at === 0) {
      t.mon = 0;
      if (version === '257') t.mday = 1;
    } else if (at === 1) t.mday = 1;
    else if (at === 2) t.hour = 0;
    else if (at === 3) t.min = 0;
    else if (at === 4) t.sec = 0;
    c = t;
    return 0;
  };
  const clear = (...keys) => { for (const key of keys) c[key] = 0; part = 0; };

  for (let round = 0; round < ROUNDS; round += 1) {
    time(c);
    if (!keepDst) c.isdst = spec.dst;

    let found = match(spec.year, c, c.year + 1900);
    if (!found) return NONE;
    c.year = found[1] - 1900;
    if (found[0]) { c.mday = 1; clear('mon', 'hour', 'min', 'sec'); }
    if (inside() <= 0) return NONE;

    found = match(spec.month, c, c.mon + 1);
    if (found) {
      c.mon = found[1] - 1;
      if (found[0]) { c.mday = 1; clear('hour', 'min', 'sec'); }
    }
    let state = found ? inside() : -1;
    if (state < 0) { c.year += 1; c.mday = 1; clear('mon', 'hour', 'min', 'sec'); continue; }
    if (state === 0) continue;

    found = match(spec.day, c, c.mday);
    if (found) {
      c.mday = found[1];
      if (found[0]) clear('hour', 'min', 'sec');
    }
    state = found ? inside() : -1;
    if (state < 0) { c.mon += 1; c.mday = 1; clear('hour', 'min', 'sec'); continue; }
    if (state === 0) continue;

    if (spec.days > 0) {
      const t = { ...c };
      if (time(t) === null || !(spec.days & (1 << (t.wday === 0 ? 6 : t.wday - 1)))) {
        c.mday += 1;
        clear('hour', 'min', 'sec');
        continue;
      }
    }

    found = match(spec.hour, c, c.hour);
    if (found) {
      c.hour = found[1];
      if (found[0]) clear('min', 'sec');
    }
    state = found ? inside() : -1;
    if (state < 0) { c.mday += 1; clear('hour', 'min', 'sec'); continue; }
    if (state === 0) continue;

    found = match(spec.minute, c, c.min);
    if (found) {
      c.min = found[1];
      if (found[0]) clear('sec');
    }
    state = found ? inside() : -1;
    if (state < 0) { c.hour += 1; clear('min', 'sec'); continue; }
    if (state === 0) continue;

    found = match(spec.micro, c, c.sec * SECOND + part);
    const value = found ? found[1] : c.sec * SECOND + part;
    part = value % SECOND;
    c.sec = Math.floor(value / SECOND);
    state = found ? inside() : -1;
    if (state < 0) { c.min += 1; clear('sec'); continue; }
    if (state === 0) { if (version === '263') part = 0; continue; }

    if (version !== '255') {
      let order = 0;
      for (const key of FIELDS) { order = Math.sign(start[key] - c[key]); if (order) break; }
      if (order === 0) order = Math.sign(startPart - (part + 1));
      if (order >= 0) { keepDst = true; c.hour += 1; continue; }
    }
    const seconds = time(c);
    return seconds === null ? NONE : seconds * SECOND + part;
  }
  return STUCK;
}

/**
 * The next runs after a moment. Returns { runs, end }, where end is null, 'never' (the tool prints "never")
 * or 'stuck' (the tool gives up).
 */
export function nextRuns(spec, afterMicro, count, { zone = 'UTC', version = '257' } = {}) {
  const used = loadZone(spec.utc ? 'UTC' : spec.zone || zone);
  if (!used) return { runs: [], end: 'zone' };
  const runs = [];
  let memory = { offset: 0 };
  let from = afterMicro;
  while (runs.length < count) {
    // 255 and 257 start a new process for each run when the expression names a zone
    if (spec.zone && version !== '263') memory = { offset: 0 };
    const next = searchNext(spec, used, from, version, memory);
    if (next === NONE) return { runs, end: 'never' };
    if (next === STUCK) return { runs, end: 'stuck' };
    runs.push(next);
    from = next;
  }
  return { runs, end: null };
}

/** A weekday together with one fixed date it is not: 263 warns about it. Returns the real day 0–6 or null. */
export function weekdayConflict(spec) {
  const fixed = (chain) => chain && chain.length === 1 && chain[0].repeat === 0 && chain[0].stop < 0;
  if (spec.days <= 0 || spec.fromEnd || !fixed(spec.year) || !fixed(spec.month) || !fixed(spec.day)) return null;
  const date = new Date(Date.UTC(spec.year[0].start, spec.month[0].start - 1, spec.day[0].start));
  if (date.getUTCDate() !== spec.day[0].start) return null;
  const day = (date.getUTCDay() + 6) % 7;
  return spec.days & (1 << day) ? null : day;
}
