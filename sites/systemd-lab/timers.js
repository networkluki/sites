// Timer units: when they start their unit, and crontab lines turned into timers.
// The runs follow src/core/timer.c and were compared with a real manager (tests/manager-timers.json).
import { flag, span, text, timerValues } from './check.js?v=e5c169374e';
import { nextRuns, parseCalendar } from './calendar.js?v=e5c169374e';
import { secretInVariable } from './secrets.js?v=e5c169374e';
import { toTime } from './words.js?v=e5c169374e';

const SECOND = 1000000;
export const MONOTONIC = ['OnActiveSec', 'OnBootSec', 'OnStartupSec', 'OnUnitActiveSec', 'OnUnitInactiveSec'];

/** What a timer unit asks for, with systemd's defaults (AccuracySec=1min, no random delay). */
export function readTimer(unit, zone) {
  const values = timerValues(unit).map((entry) => {
    if (entry.key === 'OnCalendar') {
      const read = parseCalendar(entry.value, { zone });
      return { key: entry.key, text: entry.value, line: entry.line, spec: read.ok ? read.spec : null };
    }
    return { key: entry.key, text: entry.value, line: entry.line, span: toTime(entry.value) };
  });
  return {
    values,
    persistent: flag(unit, 'Persistent') && values.some((value) => value.spec),
    accuracy: Math.max(1, span(unit, 'AccuracySec', 60 * SECOND)),
    random: span(unit, 'RandomizedDelaySec', 0),
    fixedRandom: flag(unit, 'FixedRandomDelay'),
    wake: flag(unit, 'WakeSystem'),
    unit: text(unit, 'Unit') || `${unit.parts.prefix}${unit.parts.instance === null ? '' : `@${unit.parts.instance}`}.service`,
  };
}

/**
 * The next starts of the unit. All times in microseconds since 1970. `now`: the timer is started; `boot`: the
 * computer was started; `run`: how long the started unit is active; `last`: the last run a Persistent= timer has
 * written down. A run is { at, planned, key, text, late }. AccuracySec= and RandomizedDelaySec= only add to `at`.
 */
export function timerRuns(timer, { now, boot, run = 0, last = null, count = 10, zone = 'UTC', version = '257' }) {
  const values = timer.values.map((value) => ({ ...value, off: false, memory: null }));
  const runs = [];
  let trigger = timer.persistent ? last : null; // last_trigger: from the stamp file or from this session
  let mine = false; // started by this timer in this session
  let ended = 0;
  let at = now;
  let end = null;
  while (runs.length < count) {
    let best = null;
    end = 'elapsed';
    for (const value of values) {
      if (value.off || (value.span === null && !value.spec)) continue;
      let next;
      if (value.spec) {
        const found = nextRuns(value.spec, trigger ?? now, 1, { zone, version });
        if (!found.runs.length) { end = found.end; continue; }
        next = Math.max(found.runs[0], boot);
      } else {
        const from = { OnActiveSec: now, OnBootSec: boot, OnStartupSec: boot, OnUnitActiveSec: mine ? trigger : null, OnUnitInactiveSec: mine ? Math.max(ended, trigger) : null }[value.key];
        if (from === null || value.span === Infinity) continue;
        next = from + value.span;
        // these three count once: after a first run a moment that is over does not come back
        if (mine && next < at && ['OnActiveSec', 'OnBootSec', 'OnStartupSec'].includes(value.key)) { value.off = true; continue; }
      }
      if (!best || next < best.planned) best = { planned: next, key: value.key, text: value.text };
    }
    if (!best) break;
    const start = Math.max(best.planned, at);
    runs.push({ at: start, ...best, late: start > best.planned });
    end = null;
    trigger = start;
    mine = true;
    ended = start + run;
    at = ended;
  }
  return { runs, end };
}

// ---------- crontab ----------

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WEEK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const FIELDS = [
  { name: 'minute', min: 0, max: 59 }, { name: 'hour', min: 0, max: 23 }, { name: 'day', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, words: MONTHS, base: 1 }, { name: 'weekday', min: 0, max: 7, words: WEEK, base: 0 },
];
export const CRON_WORDS = {
  '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *',
};

function readField(text, { name, min, max, words = [], base }) {
  const values = new Set();
  const one = (word) => {
    const at = words.indexOf(word.toLowerCase());
    if (at >= 0) return at + base;
    if (!/^\d{1,9}$/.test(word)) return null;
    const value = Number(word);
    return value >= min && value <= max ? value : null;
  };
  for (const part of text.split(',')) {
    const found = /^(\*|[^-/]+(?:-[^-/]+)?)(?:\/(\d{1,9}))?$/.exec(part);
    if (!found) return { error: name };
    const step = found[2] === undefined ? 1 : Number(found[2]);
    let from, to;
    if (found[1] === '*') [from, to] = [min, name === 'weekday' ? 6 : max];
    else {
      const [a, b] = found[1].split('-');
      from = one(a);
      to = b === undefined ? from : one(b);
      if (b === undefined && found[2] !== undefined) return { error: name }; // 5/10 has no fixed meaning
    }
    if (from === null || to === null || step < 1) return { error: name };
    if (from > to) return { error: name, backwards: found[1] };
    for (let value = from; value <= to; value += step) values.add(name === 'weekday' ? value % 7 : value);
  }
  return { values: [...values].sort((a, b) => a - b), star: text.startsWith('*') };
}

/** The line without blanks before it and without the line break that ends it, or null when it is more than one line. */
function oneLine(text) {
  let to = text.length;
  while (to > 0 && '\r\n\0'.includes(text[to - 1])) to -= 1;
  const body = text.slice(0, to).trimStart();
  return /[\r\n\0]/.test(body) ? null : body; // systemd ends a line at each of them
}
const VARIABLE = /^('[^'=]*'|"[^"=]*"|[^\s='"][^\s=]*)\s*=/;
/** What cron sets for itself from a variable in the crontab. A service does not read them. */
const FOR_CRON = ['MAILTO', 'MAILFROM', 'SHELL', 'CRON_TZ', 'RANDOM_DELAY', 'CONTENT_TYPE', 'CONTENT_TRANSFER_ENCODING'];
/** A crontab line that sets a variable: { name, value, secret, own } or null when the name cannot be a variable of a service. */
export function cronSetting(line) {
  const body = oneLine(line) ?? '', found = VARIABLE.exec(body);
  if (!found) return null;
  const bare = (text) => (text.length > 1 && `"'`.includes(text[0]) && text.at(-1) === text[0] ? text.slice(1, -1) : text);
  const name = bare(found[1]), value = bare(body.slice(found[0].length).trim());
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,99}$/.test(name)) return null;
  return { name, value, secret: secretInVariable(name, value) !== null, own: FOR_CRON.includes(name) };
}
/** NAME=value for Environment=, with everything that means something to systemd written out. */
export const forEnvironment = (name, value) => `Environment="${name}=${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/%/g, '%%')}"`;

/**
 * One line of a crontab: { ok, fields, command, user, reboot } or { ok: false, code, field }.
 * `system` is for /etc/crontab and /etc/cron.d, where a user name stands before the command.
 */
export function parseCron(line, { system = false } = {}) {
  const body = oneLine(line);
  // a line break in the command would become a line of its own in the unit
  if (body === null) return { ok: false, code: 'cronLines' };
  if (body === '' || body.startsWith('#')) return { ok: false, code: 'cronEmpty' };
  if (VARIABLE.test(body)) return { ok: false, code: 'cronVariable' };
  let rest = body, times, word = null;
  if (body.startsWith('@')) {
    word = body.split(/\s+/, 1)[0];
    rest = body.slice(word.length).trimStart();
    if (word !== '@reboot' && !Object.hasOwn(CRON_WORDS, word)) return { ok: false, code: 'cronWord', field: word.slice(0, 20) };
    times = word === '@reboot' ? null : CRON_WORDS[word].split(' ');
  } else {
    const found = /^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)(?:\s+(.*))?$/.exec(body);
    if (!found) return { ok: false, code: 'cronFields' };
    times = found.slice(1, 6);
    rest = found[6] || '';
  }
  let user = null;
  if (system) {
    const found = /^([A-Za-z_][\w.-]*\$?)\s+(.*)$/.exec(rest);
    if (!found) return { ok: false, code: 'cronUser' };
    [, user, rest] = found;
  }
  if (rest === '' || (!system && rest.startsWith('*'))) return { ok: false, code: rest ? 'cronSix' : 'cronCommand' };
  if (!times) return { ok: true, reboot: true, fields: null, command: rest, user };
  const fields = {};
  for (const [index, field] of FIELDS.entries()) {
    const read = readField(times[index], field);
    if (read.error) return read.backwards ? { ok: false, code: 'cronBackwards', field: read.backwards } : { ok: false, code: 'cronField', field: field.name };
    fields[field.name] = read;
  }
  return { ok: true, reboot: false, fields, command: rest, user };
}

/** cron's rule: with both day fields limited it is enough that one of them fits; a field that starts with * is not limited. */
export function cronMatches({ minute, hour, day, month, weekday }, time) {
  const either = !day.star && !weekday.star;
  const inMonth = day.values.includes(time.day), inWeek = weekday.values.includes(time.weekday);
  return minute.values.includes(time.minute) && hour.values.includes(time.hour) && month.values.includes(time.month) && (either ? inMonth || inWeek : inMonth && inWeek);
}

const pad = (value) => String(value).padStart(2, '0');

/** Values as systemd writes them. A step is only used when it fits the range evenly: 255 and 257 lose runs otherwise. */
function chain(values, { min, max }) {
  const size = max - min + 1;
  if (values.length === size) return '*';
  const step = values.length > 2 ? values[1] - values[0] : 0;
  if (step > 1 && values[0] === min && size % step === 0 && values.length === size / step && values.every((value, index) => value === min + index * step)) return `${pad(min)}/${step}`;
  const parts = [];
  for (let index = 0; index < values.length;) {
    let to = index;
    while (to + 1 < values.length && values[to + 1] === values[to] + 1) to += 1;
    if (to - index >= 2) { parts.push(`${pad(values[index])}..${pad(values[to])}`); index = to + 1; } else { parts.push(pad(values[index])); index += 1; }
  }
  return parts.join(',');
}

/** The OnCalendar= values that run at the same minutes as a crontab line. */
export function cronToCalendar({ minute, hour, day, month, weekday }) {
  const time = `${chain(hour.values, FIELDS[1])}:${chain(minute.values, FIELDS[0])}:00`;
  const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const week = weekday.values.length === 7 ? '' : (() => {
    const days = weekday.values.map((value) => (value + 6) % 7).sort((a, b) => a - b);
    const parts = [];
    for (let index = 0; index < days.length;) {
      let to = index;
      while (to + 1 < days.length && days[to + 1] === days[to] + 1) to += 1;
      if (to - index >= 2) { parts.push(`${names[days[index]]}..${names[days[to]]}`); index = to + 1; } else { parts.push(names[days[index]]); index += 1; }
    }
    return `${parts.join(',')} `;
  })();
  const date = (days) => `*-${chain(month.values, FIELDS[3])}-${days} `;
  const days = chain(day.values, FIELDS[2]);
  if (!day.star && !weekday.star && week && days !== '*') return [`${date(days)}${time}`, `${week}${date('*')}${time}`];
  // with both limited, a full field already fits every day
  if (!day.star && !weekday.star) return [`${date('*')}${time}`];
  return [`${week}${date(days)}${time}`];
}

/** A command for ExecStart=/bin/sh -c '…': % and $ mean something to systemd, \ and ' to its quoting. */
export const forShell = (command) => `/bin/sh -c '${command.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/%/g, '%%').replace(/\$/g, '$$$$')}'`;

/**
 * What cron 3.0 in Debian and Ubuntu does with a command: \% is a plain %, \\ is one \, and the text after the first
 * plain % is what the program reads. In that text only \% changes. `halved`: there was a \\, which other crons may keep.
 */
export function cronCommand(line) {
  let command = '', index = 0, halved = false;
  for (; index < line.length && line[index] !== '%'; index += 1) {
    if (line[index] === '\\' && '\\%'.includes(line[index + 1] ?? ' ')) { index += 1; halved ||= line[index] === '\\'; }
    command += line[index];
  }
  if (index >= line.length) return { command, input: null, halved };
  const input = [''];
  for (index += 1; index < line.length; index += 1) {
    if (line[index] === '\\' && line[index + 1] === '%') { input[input.length - 1] += '%'; index += 1; } else if (line[index] === '%') input.push('');
    else input[input.length - 1] += line[index];
  }
  // cron ends the last line itself
  if (input.at(-1) === '') input.pop();
  return { command, input: input.length ? input : null, halved };
}
/** Lines for StandardInputText=: \ and % mean something there, and blanks at either end would be cut off. */
export const forInput = (lines) => lines.map((line) => line.replace(/\\/g, '\\\\').replace(/%/g, '%%').replace(/\t/g, '\\t')).join('\\n').replace(/^ | $/g, '\\x20');

/** A name for the new units, from the program in the command. */
export function unitNameFor(command) {
  const program = command.slice(0, 500).split(/\s+/).find((word) => /^[^=]+$/.test(word) && !['cd', 'nice', 'env', 'sudo', 'test', '['].includes(word)) || 'job';
  const name = program.slice(program.lastIndexOf('/') + 1).slice(0, 100).replace(/\.(?:sh|py|pl|php|rb)$/, '').replace(/[^A-Za-z0-9_.-]/g, '').replace(/^[-.]+|[-.]+$/g, '');
  return (name || 'job').slice(0, 60);
}

/** A user name that a crontab can belong to. */
export const goodUser = (name) => /^[A-Za-z_][A-Za-z0-9_-]{0,30}$/.test(name);
/** Stands for the user until the reader has written who it is. Nobody has this name, so the service stops with 217/USER instead of running as root. */
export const NO_USER = 'CHANGE-ME';

/**
 * Both units for a crontab line, plus what the reader has to know: [code, ...args]. `who`: whose crontab it is, when the
 * line itself does not tell.
 */
export function cronToUnits(cron, { name, who = '', exact = false } = {}) {
  const { command, input, halved } = cronCommand(cron.command);
  const unit = name || unitNameFor(command);
  const user = cron.user || (goodUser(who) ? who : NO_USER);
  const notes = [['readable'], ['overlap'], ['mail'], ['shell'], ['environment']];
  if (user === NO_USER) notes.unshift(['whichUser']);
  else notes.push(['cronUserNote', user]);
  if (!cron.user && /^root\s/.test(command)) notes.unshift(['looksSystem']);
  if (input) notes.push(['percent']);
  if (halved) notes.push(['halved']);
  const service = ['[Unit]', `Description=${unit} (from crontab)`, '', '[Service]', 'Type=oneshot', ...(user !== 'root' ? [`User=${user}`] : []),
    `ExecStart=${forShell(command)}`, ...(input ? ['StandardInput=data', input.length === 1 && input[0] === '' ? 'StandardInputData=Cg==' : `StandardInputText=${forInput(input)}`] : [])];
  if (cron.reboot) {
    notes.push(['reboot']);
    return { unit, notes, service: [...service, '', '[Install]', 'WantedBy=multi-user.target', ''].join('\n'), timer: null, calendars: [] };
  }
  const calendars = cronToCalendar(cron.fields);
  if (calendars.length > 1) notes.splice(notes.findIndex(([code]) => code === 'readable') + 1, 0, ['eitherDay']);
  notes.push(['summer'], ['accuracy'], ['persistent']);
  const timer = ['[Unit]', `Description=Timer for ${unit}`, '', '[Timer]', ...calendars.map((value) => `OnCalendar=${value}`), ...(exact ? ['AccuracySec=1s'] : []), '', '[Install]', 'WantedBy=timers.target', ''];
  return { unit, notes, service: [...service, ''].join('\n'), timer: timer.join('\n'), calendars };
}
