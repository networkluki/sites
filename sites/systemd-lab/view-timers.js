// The timer part: what is typed on the left, the explanation and the next runs on the right, crontab lines below.
import { $, h } from './dom.js?v=e5c169374e';
import { calendarText, nextRuns, parseCalendar } from './calendar.js?v=e5c169374e';
import { clockChanges, wallSeconds } from './clock-change.js?v=e5c169374e';
import { secretFile, timerCommands } from './commands.js?v=e5c169374e';
import { explainCalendar, valuesIn } from './explain-time.js?v=e5c169374e';
import { fill, howLong, listOf } from './i18n.js?v=e5c169374e';
import { cronSetting, cronToUnits, forEnvironment, goodUser, parseCron, readTimer, timerRuns, unitNameFor } from './timers.js?v=e5c169374e';
import { readDesk } from './desk.js?v=e5c169374e';
import { readUnit, splitFiles } from './parse.js?v=e5c169374e';
import { badge, codeBox, localTime, nameCode, option, options, page, setText, t, wallText } from './ui.js?v=e5c169374e';
import { findingText } from './view-unit.js?v=e5c169374e';
import { isMoment, TIMER_DEFAULTS } from './urlstate.js?v=e5c169374e';
import { toTime } from './words.js?v=e5c169374e';
import { loadZone, makeTime, zoneChanges, zoneNames } from './zone.js?v=e5c169374e';

const SECOND = 1e6;
const EXAMPLES = ['daily', 'Mon..Fri 08:00', '*:0/15', 'Sat,Sun 10:30', '*-*-01 06:00', 'Mon *-*-1..7 04:00', '*-*~1 18:00', '*-02-29 12:00', '02:30'];
const FIELDS = { calendar: 'timer-calendar', boot: 'timer-boot', active: 'timer-active', random: 'timer-random', accuracy: 'timer-accuracy', run: 'timer-run', from: 'timer-from' };
const KEYS = { boot: 'OnBootSec', active: 'OnUnitActiveSec', random: 'RandomizedDelaySec', accuracy: 'AccuracySec' };
// `pasted`: the fields whose values come from a unit of the reader. They stay out of the link.
const state = { timer: { ...TIMER_DEFAULTS }, pasted: new Set(), facts: {}, cron: null, wait: 0, waitCron: 0 };

/** The moment the timer starts, in whole seconds. */
export function startMoment() {
  const { from } = state.timer;
  if (!isMoment(from)) return Math.floor(page.now() / 1000);
  const [year, month, day, hour, minute] = from.split(/[-T:]/).map(Number);
  return makeTime(loadZone(page.zone), { year: year - 1900, mon: month - 1, mday: day, hour, min: minute, sec: 0, isdst: -1 }, { offset: 0 }) ?? Math.floor(page.now() / 1000);
}

/** The timer unit for what is typed. */
export function timerText(timer = state.timer) {
  const line = (key, value) => (value.trim() ? [`${key}=${value.trim()}`] : []);
  return ['[Unit]', 'Description=My timer', '', '[Timer]', ...line('OnCalendar', timer.calendar), ...line('OnBootSec', timer.boot), ...line('OnUnitActiveSec', timer.active), ...(timer.persistent && timer.calendar.trim() ? ['Persistent=yes'] : []),
    ...line('RandomizedDelaySec', timer.random), ...line('AccuracySec', timer.accuracy), ...(timer.wake ? ['WakeSystem=yes'] : []), '', '[Install]', 'WantedBy=timers.target', ''].join('\n');
}

function calendarProblem(text, read) {
  const words = t();
  if (read.code === 'invalid') { const rest = text.slice(read.at, read.at + 20).trim(); return rest ? fill(words.calendarErrors.invalid, { rest: `“${rest}”` }) : words.calendarErrors.invalidEnd; }
  return fill(words.calendarErrors[read.code], { field: words.fields[read.field] || '' });
}

/** What the clock changes do, as paragraphs. */
function changesList(spec, from) {
  const words = t();
  if (spec.utc) return [h('p', { text: words.gapUtc })];
  const changes = clockChanges(spec, { zone: page.zone, from, version: page.version });
  if (!changes.length) return [h('p', { text: words.gapNone })];
  const clock = (wall) => wallText(wall, { day: false, date: false, seconds: wall % 60 !== 0 });
  const some = (list) => listOf(list.map(clock), page.lang);
  return [h('ul', { class: 'notes' }, ...changes.map((change) => {
    const out = [fill(change.shift > 0 ? words.gapForward : words.gapBack, { date: wallText(change.a).split(' ').slice(0, 2).join(' '), a: clock(change.a), b: clock(change.b) })];
    const say = (list, few, many) => { if (list.length) out.push(list.length > 4 ? fill(many, { n: change.many ? `${list.length}+` : list.length, span: howLong(Math.abs(change.shift) * SECOND, page.lang) }) : fill(few, { times: some(list) })); };
    say(change.missed, words.gapMissed, words.gapMissedMany);
    say(change.first, words.gapFirst, words.gapFirstMany);
    say(change.second, words.gapSecond, words.gapSecondMany);
    say(change.twice, words.gapTwice, words.gapTwiceMany);
    if (out.length === 1) out.push(words.gapFine);
    if (change.stuck) out.push(words.gapStuck);
    state.facts.missed ||= change.missed.length > 0;
    return h('li', { attrs: { 'data-change': change.shift > 0 ? 'forward' : 'back' }, text: out.join(' ') });
  }))];
}

/** A date and a time that only break between their parts. */
const whenCell = (text) => h('td', { class: 'when' }, ...text.split(' ').flatMap((part, i) => [i ? ' ' : '', h('span', { text: part })]));

export function drawTimers() {
  const words = t();
  const { timer } = state;
  $('timer-own').hidden = !state.pasted.size;
  const now = startMoment();
  const problems = [], explain = [];
  const text = timer.calendar.trim();
  const read = text ? parseCalendar(text, { zone: page.zone, near: now }) : null;
  state.facts = { lastDay: false, missed: false };
  if (read && !read.ok) problems.push(calendarProblem(text, read));
  for (const [name, key] of Object.entries(KEYS)) if (timer[name].trim() && toTime(timer[name]) === null) problems.push(fill(words.spanError, { key: `${key}=` }));
  if (timer.run.trim() && toTime(timer.run) === null) problems.push(fill(words.spanError, { key: words.timerRun }));
  setText($('timer-problem'), problems.join(' '));
  $('timer-example').value = EXAMPLES.includes(text) ? text : '';
  $('timer-calendar').setAttribute('aria-invalid', String(Boolean(read && !read.ok)));
  const unit = readUnit(splitFiles(timerText(), 'my-timer.timer'), 'my-timer.timer', page.version);
  const set = readTimer(unit, page.zone);
  if (read?.ok) explain.push(`${explainCalendar(read.spec, page.lang)}.`);
  if (!set.values.length) explain.push(words.nothingSet);
  setText($('timer-explain'), explain.join(' '));

  // the next runs
  const out = [];
  if (read?.ok) out.push(h('p', { class: 'note' }, `${fill(words.normal, { text: '' }).trim()} `, h('code', { text: calendarText(read.spec) })));
  if (set.values.some((value) => value.spec || value.span !== undefined && value.span !== null)) {
    const { runs, end } = timerRuns(set, { now: now * SECOND, boot: now * SECOND, run: toTime(timer.run) ?? 0, count: 10, zone: page.zone, version: page.version });
    const mixed = set.values.length > 1;
    if (runs.length) {
      const head = words.runsHead.concat(mixed ? [words.runsWhy] : []);
      out.push(h('div', { class: 'table-wrap', tabIndex: 0, attrs: { role: 'region', 'aria-label': words.runsTitle } }, h('table', { class: 'runs', id: 'runs' }, h('caption', { text: words.runsTitle }),
        h('thead', {}, h('tr', {}, ...head.map((name, i) => h(i ? 'th' : 'td', { text: name, attrs: i ? { scope: 'col' } : {} })))),
        h('tbody', {}, ...runs.map((run, i) => {
          const local = localTime(run.at / SECOND, page.zone);
          return h('tr', { attrs: { 'data-run': run.at / SECOND } }, h('td', { class: 'number', text: String(i + 1) }), whenCell(`${local.text} ${local.name}`), whenCell(localTime(run.at / SECOND, 'UTC', { day: false }).text),
            h('td', { text: `+${howLong(run.at - now * SECOND, page.lang)}${run.late ? ` (${words.runLate})` : ''}` }), mixed ? h('td', {}, nameCode(`${run.key}=${run.text}`)) : null);
        })))));
      out.push(h('p', { class: 'note', text: set.random ? fill(words.plusDelay, { span: howLong(set.random + set.accuracy, page.lang) }) : fill(words.exactly, { span: howLong(set.accuracy, page.lang) }) }));
    } else out.push(h('p', { text: set.values.every(({ key }) => key === 'OnUnitActiveSec') ? words.onlyAgain : words.neverRuns }));
    if (end && !(end === 'elapsed' && !runs.length)) out.push(h('p', { attrs: { 'data-end': end }, text: fill(words.ends[end], { v: page.version }) }));
    if (read?.ok) {
      const days = valuesIn(read.spec.day, 31);
      state.facts.lastDay = read.spec.fromEnd && days?.length === 1 && days[0] === 1 && !read.spec.month && !read.spec.year && !(read.spec.days > 0 && read.spec.days < 127) && runs.length === 10;
    }
  }
  $('timer-runs').replaceChildren(...out);
  $('timer-dst').replaceChildren(...(read?.ok ? [h('h3', { text: words.gapTitle }), ...changesList(read.spec, now)] : []));
  const notes = ['accuracy', ...(timer.random.trim() ? ['random'] : []), timer.persistent ? 'persistent' : 'noPersistent', ...(timer.wake ? ['wake'] : []), ...(timer.boot.trim() ? ['boot'] : []), 'longJob'];
  $('timer-notes').replaceChildren(...notes.map((id) => h('li', { text: words.timerNotes[id], attrs: { 'data-note': id } })));
  $('timer-file').replaceChildren(codeBox(timerText(), words.timerFiles), h('p', { class: 'note', text: words.timerFileNote }));
}

/** How a variable in a crontab gets to the service. A value that looks like a secret is not written out again. */
function settingHelp(line) {
  const words = t(), found = cronSetting(line);
  if (!found) return [];
  if (found.own) return [h('p', { text: fill(words.cronOwn, { name: found.name }) })];
  const file = 'my-job';
  return [
    ...(found.secret ? [h('p', { attrs: { 'data-note': 'secret' } }, badge('warn', words.levels.warn), ` ${fill(words.cronLooksSecret, { name: found.name })}`)] : [h('p', { text: words.cronPlain }), codeBox(`[Service]\n${forEnvironment(found.name, found.value)}\n`, 'Environment=')]),
    h('p', { text: words.cronHidden }), codeBox(secretFile(file).join('\n'), `/etc/${file}.env`), h('p', { text: fill(words.cronInFile, { line: `${found.name}='…'` }) }),
    h('p', { text: words.cronHiddenLine }), codeBox(`[Service]\nEnvironmentFile=/etc/${file}.env\n`, 'EnvironmentFile='), h('p', { text: words.cronFileToo }),
  ];
}
/** What the checks of the Unit part say about the new units: only what is refused, skipped or warned about. */
const checksOf = (made) => readDesk(`# /etc/systemd/system/${made.unit}.service\n${made.service}${made.timer ? `\n# /etc/systemd/system/${made.unit}.timer\n${made.timer}` : ''}`, { version: page.version, now: page.now(), zone: page.zone }).units.flatMap(({ items }) => items.filter(({ state: kind }) => ['stop', 'skip', 'warn'].includes(kind)));

export function drawCron() {
  const words = t();
  const line = $('cron-line').value, system = $('cron-system').checked, who = $('cron-who').value.trim();
  const cron = parseCron(line, { system });
  const wrong = !cron.ok && line.trim() !== '', nobody = who !== '' && !goodUser(who);
  $('cron-who-field').hidden = system;
  $('cron-line').setAttribute('aria-invalid', String(wrong && cron.code !== 'cronVariable'));
  $('cron-who').setAttribute('aria-invalid', String(nobody));
  setText($('cron-problem'), [wrong ? fill(words.cronErrors[cron.code], { field: words.cronFields[cron.field] || cron.field || '' }) : '', nobody && !system ? words.cronWhoBad : ''].filter(Boolean).join(' '));
  state.cron = null;
  if (!cron.ok) { $('cron-result').replaceChildren(...(cron.code === 'cronVariable' ? settingHelp(line) : [])); return; }
  const made = cronToUnits(cron, { exact: $('cron-exact').checked, who });
  state.cron = { lines: made.calendars.length };
  const note = ([code, ...args]) => h('li', { text: words.cronNotes[code].replace('{0}', args[0] ?? '').replace('{unit}', made.unit), attrs: { 'data-note': code } });
  const FIRST = ['looksSystem', 'whichUser', 'readable'];
  const checks = checksOf(made);
  const out = [h('div', { class: 'first', id: 'cron-checks' }, h('h4', { text: words.cronChecks }), h('ul', { class: 'notes' },
    ...checks.map((item) => h('li', { attrs: { 'data-check': item.code } }, badge(item.state, words.levels[item.state]), ` ${findingText(item)}`)), ...made.notes.filter(([code]) => FIRST.includes(code)).map(note)))];
  if (made.timer) {
    const start = Math.floor(page.now() / 1000);
    const runs = made.calendars.flatMap((text) => nextRuns(parseCalendar(text, { zone: page.zone, near: start }).spec, start * SECOND, 3, { zone: page.zone, version: page.version }).runs);
    const next = [...new Set(runs)].sort((a, b) => a - b).slice(0, 3);
    out.push(h('p', { text: made.calendars.map((text) => `${explainCalendar(parseCalendar(text, { zone: page.zone, near: start }).spec, page.lang)}.`).join(' ') }));
    out.push(h('p', { class: 'note', text: next.length ? fill(words.cronRuns, { list: next.map((at) => localTime(at / SECOND, page.zone, { seconds: false }).text).join(' · ') }) : words.neverRuns }));
    out.push(h('p', { class: 'note' }, h('code', { text: `/etc/systemd/system/${made.unit}.timer` })), codeBox(made.timer, `${made.unit}.timer`));
  }
  out.push(h('p', { class: 'note' }, h('code', { text: `/etc/systemd/system/${made.unit}.service` })), codeBox(made.service, `${made.unit}.service`));
  out.push(h('ul', { class: 'notes' }, ...made.notes.filter(([code]) => !FIRST.includes(code)).map(note)));
  const { free, on, off } = timerCommands(made.unit, !made.timer);
  out.push(h('p', { text: words.cronFree }), codeBox(free.join('\n'), words.cronFree), h('p', { text: made.timer ? words.cronInstall : words.cronInstallBoot }), codeBox(on.join('\n'), `${made.unit}: ${words.timerFiles}`), h('p', { text: words.cronUndo }), codeBox(off.join('\n'), words.cronUndo));
  $('cron-result').replaceChildren(...out);
}

function show() {
  for (const [name, id] of Object.entries(FIELDS)) $(id).value = state.timer[name];
  $('timer-persistent').checked = state.timer.persistent;
  $('timer-wake').checked = state.timer.wake;
  $('timer-more').open ||= ['boot', 'active', 'random', 'accuracy'].some((name) => state.timer[name]) || state.timer.wake;
}
/** `keep`: the fields that came from a pasted unit stay marked. */
export function setTimer(timer, { keep = false } = {}) {
  state.timer = { ...TIMER_DEFAULTS, ...timer };
  if (!keep) state.pasted.clear();
  show();
  drawTimers();
}
/** What the link may hold. */
export const timerState = () => ({ ...state.timer, ...Object.fromEntries([...state.pasted].map((name) => [name, TIMER_DEFAULTS[name]])) });
export const timerFacts = () => state.facts;
export const cronFacts = () => state.cron;
export function labelTimers() {
  options('timer-example', [['', t().choose], ...EXAMPLES.map((text) => [text, text])], '');
  drawTimers();
  drawCron();
}

/** The timer lines of a unit: the first of each kind the form has room for. `own`: the reader has written or pasted it. */
export function timerFrom(unit, values, own) {
  const first = (key) => values.find((entry) => entry.key === key)?.value || '';
  const one = (key) => [...unit.entries].reverse().find((entry) => entry.key === key && entry.state === 'ok')?.value || '';
  setTimer({ calendar: first('OnCalendar'), boot: first('OnBootSec') || first('OnStartupSec') || first('OnActiveSec'), active: first('OnUnitActiveSec') || first('OnUnitInactiveSec'), random: one('RandomizedDelaySec'), accuracy: one('AccuracySec'), persistent: /^(?:1|yes|y|true|t|on)$/i.test(one('Persistent')), wake: /^(?:1|yes|y|true|t|on)$/i.test(one('WakeSystem')) });
  if (own) { state.pasted = new Set(['calendar', 'boot', 'active', 'random', 'accuracy', 'persistent', 'wake']); drawTimers(); }
}

export function fillZones() {
  const groups = new Map();
  for (const name of ['UTC', ...zoneNames().filter((zone) => zone !== 'UTC').sort()]) {
    const area = name.includes('/') ? name.slice(0, name.indexOf('/')) : 'UTC';
    if (!groups.has(area)) groups.set(area, []);
    groups.get(area).push(name);
  }
  $('timer-zone').replaceChildren(...[...groups].map(([area, names]) => h('optgroup', { label: area }, ...names.map((name) => option(name, name.replaceAll('_', ' '))))));
  if (![...$('timer-zone').options].some(({ value }) => value === page.zone)) $('timer-zone').prepend(option(page.zone, page.zone));
  $('timer-zone').value = page.zone;
}

export function startTimers() {
  fillZones();
  show();
  $('cron-line').value = '30 4 * * 1-5 /usr/local/bin/report.sh --quiet';
  const mine = (name, value) => { state.timer = { ...state.timer, [name]: value }; state.pasted.delete(name); };
  const later = () => { window.clearTimeout(state.wait); state.wait = window.setTimeout(() => { drawTimers(); page.change(); }, 150); };
  for (const [name, id] of Object.entries(FIELDS)) $(id).addEventListener('input', (event) => { mine(name, event.target.value); later(); });
  $('timer-persistent').addEventListener('change', (event) => { mine('persistent', event.target.checked); later(); });
  $('timer-wake').addEventListener('change', (event) => { mine('wake', event.target.checked); later(); });
  $('timer-example').addEventListener('change', (event) => { if (event.target.value) { mine('calendar', event.target.value); setTimer(state.timer, { keep: true }); } page.change(); });
  $('timer-zone').addEventListener('change', (event) => { page.zone = event.target.value; drawTimers(); drawCron(); page.change(); });
  $('timer-now').addEventListener('click', () => { setTimer({ ...state.timer, from: '' }, { keep: true }); page.change(); });
  $('timer-change').addEventListener('click', () => {
    const zone = loadZone(page.zone);
    const from = Math.max(startMoment(), Math.floor(page.now() / 1000)) + 86400;
    const [change] = zoneChanges(zone, from, from + 86400 * 800);
    if (!change) { page.say(t().noChange); return; }
    const wall = wallSeconds(zone, change.at - 1) - 86400;
    setTimer({ ...state.timer, from: new Date(Math.floor(wall / 3600) * 3600000).toISOString().slice(0, 16) }, { keep: true });
    page.say(t().changeSet);
    page.change();
  });
  const cronLater = () => { window.clearTimeout(state.waitCron); state.waitCron = window.setTimeout(() => { drawCron(); page.change(); }, 150); };
  $('cron-line').addEventListener('input', cronLater);
  $('cron-who').addEventListener('input', cronLater);
  $('cron-system').addEventListener('change', () => { drawCron(); page.change(); });
  $('cron-exact').addEventListener('change', () => { drawCron(); page.change(); });
}
