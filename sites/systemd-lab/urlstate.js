// The choices of the page in the address, for example #t=timers&v=257&cal=Mon..Fri+08:00&tz=Europe/Stockholm
// The address is untrusted: every part is checked, and what does not fit is left out and reported.
// Pasted units, crontab lines and changes to the units under Order are never put in it.
import { VERSIONS } from './calendar.js?v=e5c169374e';
import { EXAMPLE_IDS } from './examples.js?v=e5c169374e';
import { allOff, choicesOf, PROFILE_IDS, SWITCHES } from './harden.js?v=e5c169374e';
import { LIMIT_DEFAULTS, LIMIT_IDS, LIMIT_RANGES } from './limits.js?v=e5c169374e';
import { SCENARIO_IDS } from './scenarios.js?v=e5c169374e';
import { toTime } from './words.js?v=e5c169374e';
import { zoneKind } from './zone.js?v=e5c169374e';

export const TABS = ['unit', 'harden', 'timers', 'order', 'limits'];
export const MAX_HASH = 1500;
export const DEFAULT_VERSION = '257';
export const TIMER_DEFAULTS = { calendar: 'Mon..Fri 08:00', boot: '', active: '', random: '', accuracy: '', run: '10s', persistent: true, wake: false, from: '' };
const DATE = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/;
/** A date and time that exist in the calendar, from 2001 to 2189. */
export function isMoment(text) {
  const found = DATE.exec(text);
  if (!found) return false;
  const [, year, month, day, hour, minute] = found.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  return year > 2000 && year < 2190 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day && hour < 24 && minute < 60;
}
const isSpan = (text) => text === '' || (/^[\w .]{1,40}$/.test(text) && toTime(text) !== null);
const TIMER_KEYS = { cal: ['calendar', (text) => /^[\w :*,./~+@-]{0,200}$/.test(text)], boot: ['boot', isSpan], act: ['active', isSpan], rnd: ['random', isSpan], acc: ['accuracy', isSpan], run: ['run', isSpan], from: ['from', isMoment] };

/** { state, invalid, plain }. `state` only holds what the address says; plain: a link to a place in the page. */
export function parseHash(hash) {
  const text = typeof hash === 'string' ? hash.replace(/^#/, '') : '';
  if (!text.includes('=')) return { state: null, invalid: [], plain: true };
  if (text.length > MAX_HASH) return { state: null, invalid: ['length'], plain: false };
  const params = new URLSearchParams(text);
  const invalid = [], state = {};
  const take = (key, good, use) => {
    const value = params.get(key);
    if (value === null) return;
    if (good(value)) use(value); else invalid.push(key);
  };
  const known = ['t', 'v', 'ex', 'p', 's', 'tz', 'per', 'wake', 'sc', 'lim', 'val', ...Object.keys(TIMER_KEYS)];
  for (const key of new Set(params.keys())) if (!known.includes(key)) invalid.push(key.replace(/[^\w-]/g, '?').slice(0, 12) || '?');
  take('t', (value) => TABS.includes(value), (value) => { state.tab = value; });
  take('v', (value) => VERSIONS.includes(value), (value) => { state.version = value; });
  take('ex', (value) => EXAMPLE_IDS.includes(value), (value) => { state.example = value; });
  take('p', (value) => PROFILE_IDS.includes(value), (value) => { state.profile = value; });
  if (state.profile) {
    const choices = allOff(state.profile);
    take('s', () => true, (value) => {
      for (const part of value.split(',').slice(0, SWITCHES.length)) {
        const [id, choice, ...rest] = part.split(':');
        const item = SWITCHES.find((one) => one.id === id);
        if (item && !rest.length && choicesOf(item, state.profile).includes(choice)) choices[id] = choice;
        else if (!invalid.includes('s')) invalid.push('s');
      }
    });
    state.choices = choices;
  }
  const timer = {};
  for (const [key, [name, good]] of Object.entries(TIMER_KEYS)) take(key, good, (value) => { timer[name] = value; });
  take('per', (value) => ['0', '1'].includes(value), (value) => { timer.persistent = value === '1'; });
  take('wake', (value) => value === '1', () => { timer.wake = true; });
  if (Object.keys(timer).length) state.timer = { ...TIMER_DEFAULTS, ...timer };
  take('tz', (value) => zoneKind(value) !== 'none', (value) => { state.zone = value; });
  take('sc', (value) => SCENARIO_IDS.includes(value), (value) => { state.scenario = value; });
  take('lim', (value) => LIMIT_IDS.includes(value), (value) => { state.limit = value; });
  if (state.limit) {
    const values = { ...LIMIT_DEFAULTS[state.limit] };
    take('val', () => true, (value) => {
      for (const part of value.split(',').slice(0, 10)) {
        const [, name, digits] = /^([a-z]{1,10}):(\d{1,4})$/.exec(part) || [];
        const range = name && Object.hasOwn(LIMIT_RANGES[state.limit], name) ? LIMIT_RANGES[state.limit][name] : null;
        const count = Number(digits);
        if (range && count >= range[0] && count <= range[1] && (count - range[0]) % range[2] === 0) values[name] = count;
        else if (!invalid.includes('val')) invalid.push('val');
      }
    });
    state.values = values;
  }
  return { state, invalid, plain: false };
}

/** The address for what the open tab shows. */
export function formatHash({ tab, version, example, profile, choices, timer, zone, scenario, limit, values }) {
  const params = new URLSearchParams();
  params.set('t', tab);
  params.set('v', version);
  if (tab === 'unit' && example) params.set('ex', example);
  if (tab === 'harden') {
    params.set('p', profile);
    const on = SWITCHES.filter(({ id }) => choices[id] !== 'off').map(({ id }) => `${id}:${choices[id]}`);
    if (on.length) params.set('s', on.join(','));
  }
  if (tab === 'timers') {
    for (const [key, [name, good]] of Object.entries(TIMER_KEYS)) if (timer[name] !== TIMER_DEFAULTS[name] && good(timer[name])) params.set(key, timer[name]);
    if (!timer.persistent) params.set('per', '0');
    if (timer.wake) params.set('wake', '1');
    params.set('tz', zone);
  }
  if (tab === 'order') params.set('sc', scenario);
  if (tab === 'limits') {
    params.set('lim', limit);
    const changed = Object.keys(values).filter((name) => values[name] !== LIMIT_DEFAULTS[limit][name]).map((name) => `${name}:${values[name]}`);
    if (changed.length) params.set('val', changed.join(','));
  }
  return `#${params.toString().replace(/%2F/g, '/').replace(/%3A/g, ':').replace(/%2C/g, ',')}`;
}

/** The id of a plain fragment ("#quiz" → "quiz") if it is a safe id. */
export function plainTarget(hash) {
  const text = typeof hash === 'string' ? hash.replace(/^#/, '') : '';
  return /^[a-z][\w-]{0,60}$/i.test(text) ? text : null;
}
