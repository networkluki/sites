// Time zones from the compiled zone files (see zones.js), without the browser's own zone data,
// so a run here uses the same rules as the server tool it was compared with.
import { RULES, NAMES, START } from './zones.js?v=e5c169374e';

const DAY = 86400;
const INDEX = new Map();
for (const item of NAMES.split(' ')) {
  const legacy = item.startsWith('~');
  const cut = item.lastIndexOf(':');
  INDEX.set(item.slice(legacy ? 1 : 0, cut), { rule: Number(item.slice(cut + 1)), legacy });
}

export const zoneNames = () => [...INDEX].filter(([, zone]) => !zone.legacy).map(([name]) => name);
export const zoneKind = (name) => (name === 'UTC' ? 'main' : !INDEX.has(name) ? 'none' : INDEX.get(name).legacy ? 'legacy' : 'main');

const offsetSeconds = (text) => {
  const [, sign, hours, minutes, seconds] = /^([+-]?)(\d+)(?::(\d+))?(?::(\d+))?$/.exec(text);
  return (sign === '-' ? -1 : 1) * (hours * 3600 + (minutes || 0) * 60 + Number(seconds || 0));
};

const daysOf = (year, month, day) => Date.UTC(year, month, day) / 86400000;

function ruleDay(text, year) {
  if (text[0] === 'M') {
    const [month, week, weekday] = text.slice(1).split('.').map(Number);
    const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    let day = 1 + ((weekday - first + 7) % 7) + (week - 1) * 7;
    while (day > last) day -= 7;
    return daysOf(year, month - 1, day);
  }
  if (text[0] === 'J') {
    const day = Number(text.slice(1));
    const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
    return daysOf(year, 0, 1) + day - 1 + (leap && day >= 60 ? 1 : 0);
  }
  return daysOf(year, 0, 1) + Number(text);
}

function parseRule(text) {
  const [footer, kindText, stepText] = text.split('|');
  const kinds = kindText.split(';').map((kind) => {
    const [offset, dst, name] = kind.split(',');
    return { offset: Number(offset), dst: Number(dst), name };
  });
  let at = START;
  const steps = stepText.split(' ').filter(Boolean).map((step) => {
    const [span, kind] = step.split('.');
    at += span.endsWith('s') ? Number(span.slice(0, -1)) : span * 60;
    return { at, kind: kinds[kind] };
  });
  const name = '(<[^>]+>|[A-Za-z]+)';
  const match = new RegExp(`^${name}([-+\\d:]+)(?:${name}([-+\\d:]+)?,([^,/]+)(?:/([^,]+))?,([^,/]+)(?:/(.+))?)?$`).exec(footer);
  const clean = (part) => part.replace(/[<>]/g, '');
  const std = { offset: -offsetSeconds(match[2]) + 0, dst: 0, name: clean(match[1]) };
  const rule = match[3] ? {
    dst: { offset: match[4] ? -offsetSeconds(match[4]) : std.offset + 3600, dst: 1, name: clean(match[3]) },
    start: match[5], startAt: offsetSeconds(match[6] || '2'), end: match[7], endAt: offsetSeconds(match[8] || '2'),
  } : null;
  return { first: kinds[0], steps, std, rule, years: new Map() };
}

const UTC = { first: { offset: 0, dst: 0, name: 'UTC' }, steps: [], std: { offset: 0, dst: 0, name: 'UTC' }, rule: null, years: new Map() };
const loaded = new Map([['UTC', UTC]]);

export function loadZone(name) {
  if (!loaded.has(name)) {
    if (!INDEX.has(name)) return null;
    loaded.set(name, parseRule(RULES[INDEX.get(name).rule]));
  }
  return loaded.get(name);
}

function ruleYear(zone, year) {
  if (!zone.years.has(year)) {
    const { rule, std } = zone;
    zone.years.set(year, [
      ruleDay(rule.start, year) * DAY + rule.startAt - std.offset,
      ruleDay(rule.end, year) * DAY + rule.endAt - rule.dst.offset,
    ]);
  }
  return zone.years.get(year);
}

/** What the clock in the zone shows at a moment: offset in seconds, summer time 0/1, short name. */
export function zoneAt(zone, seconds) {
  const { steps } = zone;
  if (steps.length && seconds < steps[steps.length - 1].at) {
    let kind = zone.first;
    for (const step of steps) {
      if (seconds < step.at) break;
      kind = step.kind;
    }
    return kind;
  }
  if (!zone.rule) return zone.std;
  const year = new Date((seconds + zone.std.offset) * 1000).getUTCFullYear();
  const [start, end] = ruleYear(zone, year);
  const summer = start < end ? seconds >= start && seconds < end : seconds >= start || seconds < end;
  return summer ? zone.rule.dst : zone.std;
}

/** Changes of the clock between two moments, for the explanations. */
export function zoneChanges(zone, from, to) {
  const out = [];
  const add = (at) => {
    if (at <= from || at > to) return;
    const before = zoneAt(zone, at - 1);
    const after = zoneAt(zone, at);
    if (before.offset !== after.offset) out.push({ at, before, after });
  };
  for (const step of zone.steps) add(step.at);
  if (zone.rule) {
    const last = zone.steps.length ? zone.steps[zone.steps.length - 1].at : -Infinity;
    for (let year = new Date(from * 1000).getUTCFullYear() - 1; year <= new Date(to * 1000).getUTCFullYear() + 1; year += 1) {
      for (const at of ruleYear(zone, year)) if (at > last) add(at);
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Broken-down local time, with C's months from 0 and years from 1900. */
export function toLocal(zone, seconds) {
  const kind = zoneAt(zone, seconds);
  const date = new Date((seconds + kind.offset) * 1000);
  return {
    year: date.getUTCFullYear() - 1900, mon: date.getUTCMonth(), mday: date.getUTCDate(), hour: date.getUTCHours(),
    min: date.getUTCMinutes(), sec: date.getUTCSeconds(), wday: date.getUTCDay(), isdst: kind.dst,
  };
}

const utcSeconds = (tm) => {
  const years = tm.year + 1900 + Math.floor(tm.mon / 12);
  const month = ((tm.mon % 12) + 12) % 12;
  return daysOf(years, month, 1) * DAY + (tm.mday - 1) * DAY + tm.hour * 3600 + tm.min * 60 + tm.sec;
};

const PROBE = 601200;
const PROBE_END = Math.trunc(457243209 / 2) + PROBE;
const differ = (a, b) => (a !== 0) !== (b !== 0) && a >= 0 && b >= 0;

/**
 * mktime() as glibc does it: guess with the offset of the last call, then correct the guess until
 * the clock shows the wanted time. Changes tm like the C function. `memory.offset` is what the last call added.
 */
export function makeTime(zone, tm, memory) {
  const wanted = utcSeconds(tm);
  const first = wanted + memory.offset;
  let t = first, t1 = first, t2 = first, dst2 = 0, probes = 6, now;
  for (;;) {
    now = zoneAt(zone, t);
    const missing = wanted - (t + now.offset);
    if (missing === 0) break;
    if (t === t1 && t !== t2 && (tm.isdst < 0 ? dst2 <= (now.dst !== 0 ? 1 : 0) : (tm.isdst !== 0) !== (now.dst !== 0))) {
      return finish();
    }
    probes -= 1;
    if (probes === 0) return null;
    t1 = t2; t2 = t; t += missing; dst2 = now.dst !== 0 ? 1 : 0;
  }
  if (differ(tm.isdst, now.dst)) {
    for (let delta = PROBE; delta < PROBE_END; delta += PROBE) {
      for (const direction of [-1, 1]) {
        const other = t + delta * direction;
        const kind = zoneAt(zone, other);
        if (!differ(tm.isdst, kind.dst)) {
          t = other + wanted - (other + kind.offset);
          return finish();
        }
      }
    }
    t += 3600 * ((tm.isdst === 0 ? 1 : 0) - (now.dst === 0 ? 1 : 0));
  }
  return finish();

  function finish() {
    memory.offset = t - wanted;
    Object.assign(tm, toLocal(zone, t));
    return t < 0 ? null : t;
  }
}
