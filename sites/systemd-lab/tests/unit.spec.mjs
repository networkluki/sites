// Tests that need no browser: the models against answers from real systemd programs (the .json files next to this one
// say which versions wrote them), the two parsers against random text, and the texts, links and stored data.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { calendarText, nextRuns, parseCalendar, VERSIONS } from '../calendar.js';
import { clockChanges } from '../clock-change.js';
import { COMMAND_GROUPS, COMMANDS, dropinSteps, freeCommands, limitCommands, limitLook, makeAccount, safeUnit, secretFile, timerCommands } from '../commands.js';
import { lineAt, mergedLines, MOST_UNITS, nameFor, readDesk } from '../desk.js';
import { TABLE } from '../directives.js';
import { circles, outcomes, restartDelay, simulate, tracks, unitDefaults } from '../engine.js';
import { environmentOf } from '../check.js';
import { buildUnits, EXAMPLES, FORM, FORM_DEFAULTS, goodName } from '../examples.js';
import { explainCalendar, timesOfDay } from '../explain-time.js';
import { ROWS } from '../exposure.js';
import { allOff, breaksOf, choicesOf, cleanChoices, DROPIN, dropinText, everything, folderAfter, NEEDS, PROFILE_IDS, PROFILES, REACH, reachOf, readProfile, recommended, sandboxOf, stepParts, SWITCHES, WAYS } from '../harden.js';
import { fill, howLong, pickUiLang, seconds, UI } from '../i18n.js';
import { GLOSSARY, MISSION_IDS, MISSIONS, QUESTIONS, searchTerms } from '../learn.js';
import { cpuRun, ioShare, LIMIT_DEFAULTS, LIMIT_IDS, limitLines, memoryRun, tasksRun } from '../limits.js';
import { readUnit, splitFiles } from '../parse.js';
import { SCENARIO_IDS, SCENARIOS, clonePlan } from '../scenarios.js';
import { isSafeUrl, SOURCES } from '../sources.js';
import { addOld, emptyProgress, formatProgress, KEYS, MAX_OLD, mergeOld, NS, openStore, parseOld, parseProgress, parseText, score } from '../storage.js';
import { cronMatches, cronSetting, cronToUnits, forEnvironment, goodUser, parseCron, readTimer, timerRuns, unitNameFor } from '../timers.js';
import { formatHash, isMoment, MAX_HASH, parseHash, plainTarget, TABS, TIMER_DEFAULTS } from '../urlstate.js';
import { edges, layers, LOOK, unitAsText } from '../view-order.js';
import { FINDINGS } from '../words-findings.js';
import { CHOICE_WORDS, NEED_WORDS, PROFILE_FITS, PROFILE_WORDS, REACH_WORDS, ROW_WORDS, WAY_WORDS } from '../words-harden.js';
import { SETTINGS, SPECIFIERS } from '../words-settings.js';
import { specifiersIn } from '../values.js';
import { loadZone, makeTime, toLocal, zoneAt, zoneNames } from '../zone.js';
import { compareCalendar } from './calendar-compare.mjs';
import { compareManager } from './manager-compare.mjs';
import { compareSandbox, outsideDid } from './sandbox-compare.mjs';
import { compareExposure } from './security-compare.mjs';
import { compareTimers } from './timer-compare.mjs';
import { cronAnswer, pageAnswer, same, stricter } from './cron-compare.mjs';
import { compareUnits } from './unit-compare.mjs';
import { compareValues } from './verify-compare.mjs';
import { random } from './manager-plans.mjs';
import { checkLines, stepsPlans } from './steps-plans.mjs';
import { OPENS, TABLE as WAY_TABLE, TRIED, WHY } from './ways-table.mjs';
import { assetFiles, computeToken, references } from './version.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const site = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const START = Date.UTC(2026, 11, 23) / 1000;
const S = 1e6;
const spec = (text, zone = 'UTC') => { const read = parseCalendar(text, { zone, near: START }); expect(read.ok, text).toBe(true); return read.spec; };
const LANGS = ['en', 'sv'];

// ---------- the real programs ----------

test.describe('answers from real systemd programs', () => {
  test('systemd-analyze calendar: normal form, next ten runs and refusals', () => {
    const corpus = json('calendar.json');
    expect(Object.keys(corpus.versions).sort()).toEqual(VERSIONS);
    expect(corpus.cases.length).toBeGreaterThan(1000);
    const { wrong, runs } = compareCalendar(corpus);
    expect(wrong.slice(0, 3)).toEqual([]);
    expect(runs).toBeGreaterThan(20000);
  });
  test('systemd-analyze verify: single settings', () => {
    const { wrong, count } = compareValues(json('verify.json'));
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(Object.values(count).reduce((a, b) => a + b, 0)).toBeGreaterThan(20000);
  });
  test('systemd-analyze verify: whole units with drop-ins', () => {
    const { wrong, count } = compareUnits(json('unit.json'));
    expect(wrong.slice(0, 3)).toEqual([]);
    expect(count.units).toBe(960);
    expect(count.refused).toBeGreaterThan(100);
  });
  test('systemd-analyze security --offline=true: total, level and every row', () => {
    const { wrong, count } = compareExposure(json('security.json'));
    expect(wrong.slice(0, 3)).toEqual([]);
    expect(count.rows).toBeGreaterThan(70000);
  });
  test('a real service manager: start, crash, restart, limits, watchdog and stopping', () => {
    const { wrong, count } = compareManager(json('manager.json'));
    expect(wrong.slice(0, 2)).toEqual([]);
    expect(count.plans).toBeGreaterThan(300);
  });
  test('a real service manager: timers with spans and commands from crontab lines', () => {
    const { wrong, count } = compareTimers(json('manager-timers.json'));
    expect(wrong.slice(0, 2)).toEqual([]);
    expect(count.starts).toBeGreaterThan(200);
    expect(count.commands).toBe(126);
  });
  test('a program inside real sandboxes: what it reached and what stopped working', () => {
    const { wrong, count } = compareSandbox(json('sandbox.json'));
    expect(wrong.slice(0, 3)).toEqual([]);
    expect(count.runs).toBe(1764);
    expect(count.folders).toBeGreaterThan(1000);
    expect(count.workers).toBeGreaterThan(400);
    // what a program outside could do, row by row: started by a systemd of the account's own
    expect(count.outside).toBeGreaterThan(3000);
    expect(count.pairs).toBeGreaterThan(2000);
  });
  test('a fixed account gets a systemd of its own outside the sandbox, until the polkit rule of the page is there', () => {
    const { rule } = json('sandbox.json');
    expect(Object.keys(rule)).toEqual(VERSIONS);
    for (const [version, seen] of Object.entries(rule)) {
      // 0: the program ran a job outside. 13: logind said no
      for (const who of ['fixed', 'www-data']) expect(seen[who], `${version} ${who}`).toEqual({ before: 0, with: 13, after: 0 });
      expect([seen.temporary.before === 0, seen.temporary.with], version).toEqual([false, 13]);
      // what the page tells the reader to try, and that root can still switch it on for somebody
      expect([seen.command, seen.root], version).toEqual([{ before: 0, with: 1, after: 0 }, { before: 0, with: 0, after: 0 }]);
    }
    for (const lang of LANGS) {
      const words = UI[lang].steps.linger.join(' ');
      for (const part of ['loginctl enable-linger $USER', 'sudo loginctl disable-linger {works}', 'sudo chage -E 1 {works}', 'sudo chage -E -1 {works}', 'www-data', 'sudo rm {rule}', '0.106']) expect(words, part).toContain(part);
      expect(WAY_WORDS.linger[lang]).toContain('polkit');
      expect(PROFILE_WORDS.php[lang][2]).toMatch(/www-data .*polkit/);
      expect(UI[lang].freeMake).toMatch(/systemd/);
    }
    // the corpus holds every preset with every account
    const tried = new Set(json('sandbox.json').cases.map(({ profile, choices }) => dropinText(profile, cleanChoices(profile, choices)) + profile));
    for (const profile of PROFILE_IDS) for (const preset of [allOff, recommended, everything]) for (const account of choicesOf(SWITCHES[0], profile)) expect(tried.has(dropinText(profile, { ...preset(profile), account }) + profile), `${profile} ${account}`).toBe(true);
    // what a reader sees: the way is told for a fixed account, and the step is there for everybody who could need the rule
    for (const profile of PROFILE_IDS) for (const preset of [allOff, recommended, everything]) for (const account of choicesOf(SWITCHES[0], profile)) {
      const p = PROFILES[profile], choices = { ...preset(profile), account }, s = sandboxOf(readProfile(profile, choices, '257'));
      const open = s.socket('AF_UNIX') !== 'closed' && !(s.on.PrivateUsers && s.home === 'yes'), at = `${profile} ${preset.name} ${account}`;
      expect(reachOf(s).some(({ ways }) => ways.includes('linger')), at).toBe(account === 'user' && open);
      const steps = dropinSteps(p.name, DROPIN, stepParts(p, choices, folderAfter(s, p), s)).map(({ id }) => id);
      expect(steps.includes('linger'), at).toBe(open && (account !== 'off' || Boolean(p.writer)));
      expect(steps.includes('works'), at).toBe(account === 'user' || (account === 'off' && Boolean(p.writer)));
      expect(steps.includes('reads'), at).toBe(account !== 'off' && Boolean(p.reads));
      // the texts speak of step 1 and step 2
      expect(steps.slice(0, 2), at).toEqual(['base', 'look']);
    }
    // the recommendations are for accounts that are gone when the service is, except where the work is handed to www-data
    for (const profile of PROFILE_IDS) expect(recommended(profile).account, profile).toBe(PROFILES[profile].writer ? 'off' : 'dynamic');
  });
  test('every way out of the sandbox and every row: which it opens is tried or worked out, and none is left out', () => {
    const corpus = json('sandbox.json'), field = (name) => corpus.fields.indexOf(name);
    const rows = REACH.map(({ id }) => id).filter((id) => id !== 'own');
    expect(Object.keys(WAY_TABLE).sort()).toEqual(WAYS.map(({ id }) => id).sort());
    expect(Object.keys(WHY).sort()).toEqual(Object.keys(WAY_TABLE).sort());
    for (const way of WAYS) {
      expect(Object.keys(WAY_TABLE[way.id]).sort(), way.id).toEqual([...rows].sort());
      const { as, field: name } = WHY[way.id];
      const open = name && corpus.cases.flatMap(({ seen }) => Object.values(seen)).map((text) => text.split(',')).filter((values) => values[field(name)] === '0');
      if (name) expect(open.length, `${way.id} was open in some of the cases`).toBeGreaterThan(5);
      for (const [row, letter] of Object.entries(WAY_TABLE[way.id])) {
        const at = `${way.id} and ${row}`;
        expect(letter, at).toMatch(/^[TtRrF=]$/);
        // the page tells the same
        if (letter !== '=') expect(!way.rows || way.rows.includes(row), at).toBe(OPENS.test(letter));
        // and so does a program outside, as root or as an account. "reader": there is no program outside
        if (as === 'reader' || letter === '=') continue;
        for (const version of VERSIONS) {
          const did = outsideDid(row, corpus.outside[version][as][row]);
          if (did === null) expect(letter, at).toMatch(/[Rr]/); else expect(did, `${at} ${version}`).toBe(OPENS.test(letter));
        }
      }
    }
    // what is called tried was tried: there is a value for it, and it was open in some of the cases
    for (const { id } of WAYS.filter((way) => !['ask', 'linger'].includes(way.id))) expect(Object.entries(WAY_TABLE[id]).filter(([, letter]) => /[Tt]/.test(letter)).map(([row]) => row).sort(), id).toEqual(Object.keys(TRIED[id] || {}).sort());
    for (const [way, name] of Object.entries(TRIED).flatMap(([way, names]) => Object.values(names).map((name) => [way, name]))) expect(corpus.cases.flatMap(({ seen }) => Object.values(seen)).filter((text) => text.split(',')[field(name)] === '0').length, `${way} ${name}`).toBeGreaterThan(5);
    // linger by the very program it started, in each case; the others in the field that says so
    for (const [row, letter] of Object.entries(WAY_TABLE.linger)) {
      const answers = new Set(corpus.cases.flatMap(({ seen }) => Object.values(seen)).map((text) => text.split(',')).filter((values) => values[field('linger')] === '0' && values[field('uid')] !== '0').map((values) => outsideDid(row, Number(values[field(`row-${row}`)]))));
      expect([...answers], row).toEqual([letter === 'T' ? true : letter === 't' ? false : null]);
    }
    const seen = (name, uid) => new Set(corpus.cases.flatMap((item) => Object.values(item.seen)).map((text) => text.split(',')).filter((values) => values[field('handle')] === '0' && values[field('srv')] !== '0' && (values[field('uid')] === '0') === uid).map((values) => values[field(name)]));
    expect([...seen('handleTmp', false)]).toEqual(['0']);
    expect(seen('handleWrite', false).has('0') && seen('handleWrite', false).size > 1).toBe(true);
    // what the table says of root with the ways "handle" and "users": it always has the way "same", and nobody else has "users"
    for (const profile of PROFILE_IDS) for (const caps of ['off', 'needed']) for (const users of ['off', 'yes']) {
      const ways = WAYS.filter(({ open }) => open(sandboxOf(readProfile(profile, cleanChoices(profile, { caps, users }), '257')))).map(({ id }) => id);
      if (ways.includes('handle') || ways.includes('users')) expect(ways, profile).toContain('same');
    }
  });
  test('every option and verb in the commands is in the manual pages of all three versions', () => {
    const help = json('help.json');
    const lines = COMMANDS.flatMap((item) => [...item.run('api.service'), ...(item.undo?.('api.service') || [])]);
    lines.push(...stepsPlans().flatMap(({ steps }) => steps.flatMap(({ commands }) => commands)));
    for (const boot of [true, false]) { const { free, on, off } = timerCommands('report', boot); lines.push(...free, ...on, ...off); }
    lines.push(...freeCommands('api', ['timer', 'service'], 'user'), makeAccount('api'), ...secretFile('api'));
    for (const kind of LIMIT_IDS) for (const line of limitLines(kind, LIMIT_DEFAULTS[kind])) { const { on, off } = limitCommands('api.service', line); lines.push(on, off, limitLook('api.service', [line])); }
    let seen = 0;
    // one command at a time, also those inside sh -c '…'
    const alone = lines.flatMap((text) => text.split('\n')).flatMap((line) => line.replace(/"[^"]*"/g, 'Q').replace(/awk '[^']*'/, 'awk Q').replace(/sh -c '([^']*)'/, '$1').replace(/ [<>] ?[^\s;]+/g, '').split(/\s*(?:&&|\|\||[;|{}])\s*/)).map((line) => line.trim()).filter(Boolean);
    for (const line of alone) {
      const parts = line.split(' ').filter((part) => part !== 'sudo');
      const [tool] = parts;
      if (!help[tool]) { expect(['mkdir', 'rm', 'ls', 'mv', 'tar', 'chown', 'chmod', 'useradd', 'getent', 'stat', 'cat', 'head', 'read', 'cd', 'set', 'umask', 'awk', 'sort', 'uniq', 'sudoedit', 'grep', 'find', 'id', 'crontab', 'echo', 'test', '-l'], line).toContain(tool); continue; }
      const cut = tool === 'systemd-run' ? parts.indexOf('/bin/sh') : parts.length;
      for (const version of VERSIONS) {
        const { options, verbs } = help[tool][version];
        for (const part of parts.slice(1, cut)) if (/^-/.test(part) && !/^-\d$/.test(part)) { seen += 1; expect(options, `${version}: ${line}`).toContain(part.split('=')[0]); }
        const verb = parts.slice(1).find((part) => !part.startsWith('-'));
        if (['systemctl', 'systemd-analyze'].includes(tool) && verb) { seen += 1; expect(verbs, `${version}: ${line}`).toContain(verb); }
      }
    }
    expect(seen).toBeGreaterThan(200);
    expect(alone.filter((line) => line.includes('set -C')).length).toBeGreaterThan(20);
  });
});

// ---------- time ----------

test.describe('timers', () => {
  test('clock changes by hand: Stockholm, New York and Lord Howe', () => {
    const at = (text, zone) => clockChanges(spec(text, zone), { zone, from: START, version: '263' });
    const clock = (list) => list.map((wall) => new Date(wall * 1000).toISOString().slice(0, 16));
    const [spring, autumn] = at('02:30', 'Europe/Stockholm');
    expect([spring.shift, clock(spring.missed), autumn.shift, clock(autumn.first)]).toEqual([3600, ['2027-03-28T02:30'], -3600, ['2027-10-31T02:30']]);
    expect(at('08:00', 'Europe/Stockholm').every((change) => !change.planned.length)).toBe(true);
    expect(clock(at('Sun 02:30', 'America/New_York')[0].missed)).toEqual(['2027-03-14T02:30']);
    expect(at('02:15', 'Australia/Lord_Howe').map(({ shift }) => Math.abs(shift))).toEqual([1800, 1800]);
    expect(at('02:30', 'UTC')).toEqual([]);
    const [, many] = at('*:0/15', 'Europe/Stockholm');
    expect([many.planned.length, many.first.length]).toEqual([4, 4]);
  });
  test('leap days and the last day of the month', () => {
    const days = (text, n, version = '257') => nextRuns(spec(text), START * S, n, { zone: 'UTC', version }).runs.map((run) => new Date(run / 1000).toISOString().slice(0, 10));
    expect(days('*-02-29', 3)).toEqual(['2028-02-29', '2032-02-29', '2036-02-29']);
    expect(days('*-*~1', 4)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31']);
    expect(days('Mon *-*-1..7', 3)).toEqual(['2027-01-04', '2027-02-01', '2027-03-01']);
  });
  test('the explanation names exactly the times and days that run', () => {
    const texts = ['Mon..Fri 08:00', '*:0/15', '*-*-* 06..09:00,30', 'Sat,Sun 10:30:15', '*-*-01,15 04:05', '*-02-29 12:00', 'hourly', '*:7/20', '8/3:00', '*-*-* 23:59:59', '*-1,7-01 00:00'];
    for (const text of texts) {
      const one = spec(text);
      const times = new Set(timesOfDay(one).map(([h, m, s]) => (h * 60 + m) * 60 + s / S));
      const { runs } = nextRuns(one, START * S, times.size * 3, { zone: 'UTC', version: '257' });
      const seen = new Set(runs.map((run) => (run / S) % 86400));
      expect([...seen].every((time) => times.has(time)), text).toBe(true);
      if (runs.length >= times.size * 3) expect(seen.size, text).toBe(times.size);
    }
    const say = (text, lang) => explainCalendar(spec(text), lang);
    expect(say('Mon..Fri 08:00', 'en')).toBe('Monday to Friday, at 08:00');
    expect(say('Mon..Fri 08:00', 'sv')).toBe('Måndag till fredag, kl. 08:00');
    expect(say('*:0/15', 'sv')).toBe('Varje dag, var 15:e minut');
    expect(say('*-*~1 18:00', 'en')).toBe('On the last day of every month, at 18:00');
    expect(say('Mon *-*-1..7 04:00', 'en')).toBe('On day 1–7 of every month, but only if that is a Monday, at 04:00');
    for (const row of json('calendar.json').cases) {
      const read = parseCalendar(row.text, { zone: row.zone, near: START });
      if (read.ok) for (const lang of LANGS) expect(explainCalendar(read.spec, lang), row.text).not.toMatch(/undefined|NaN|null|, ,|^\s|\s$/);
    }
  });
  test('crontab lines are read as cron 3.0 in Ubuntu 24.04 reads them', () => {
    const rows = json('cron.json');
    const wrong = [], strict = {};
    let read = 0;
    for (const [line, system, answer] of rows) {
      const ours = pageAnswer(line, Boolean(system)), theirs = cronAnswer(answer);
      if (!same(line, ours, theirs)) wrong.push({ line, ours, theirs });
      const why = stricter(line, ours, theirs);
      if (why && theirs.includes(' .')) strict[why] = (strict[why] || 0) + 1;
      if (ours.includes(' .')) read += 1;
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(read).toBeGreaterThan(400);
    expect(Object.keys(strict)).toHaveLength(3);
    // cron takes 22-6 but never picks those hours: the page says so instead of making a timer that never starts
    expect(parseCron('0 22-6 * * * x')).toMatchObject({ ok: false, code: 'cronBackwards', field: '22-6' });
    expect(parseCron('0 0 * * * * x').code).toBe('cronSix');
    expect(cronToUnits(parseCron('0 0 * * * root /bin/x')).notes.slice(0, 2)).toEqual([['looksSystem'], ['whichUser']]);
  });
  test('crontab lines run at the same minutes as before', () => {
    const next = random(7);
    const int = (max) => Math.floor(next() * max);
    const field = (min, max) => { const kind = int(6); const a = min + int(max - min + 1), b = a + int(max - a + 1); return ['*', `*/${1 + int(Math.min(max - min, 20))}`, `${a}`, `${a}-${b}`, `${a}-${b}/${1 + int(4)}`, `${a},${min + int(max - min + 1)}`][kind]; };
    const from = Date.UTC(2027, 0, 1) / 1000, days = 400;
    let runs = 0, either = 0;
    for (let round = 0; round < 250; round += 1) {
      const line = `${field(0, 59)} ${field(0, 23)} ${field(1, 31)} ${field(1, 12)} ${field(0, 7)} /bin/true`;
      const cron = parseCron(line);
      expect(cron.ok, line).toBe(true);
      const { calendars } = cronToUnits(cron);
      if (calendars.length > 1) either += 1;
      const { fields } = cron;
      const wanted = [];
      const minutes = fields.hour.values.flatMap((hour) => fields.minute.values.map((minute) => ({ hour, minute })));
      for (let day = 0; day < days && wanted.length < 60; day += 1) {
        const date = new Date((from + day * 86400) * 1000);
        for (const { hour, minute } of minutes) if (cronMatches(fields, { minute, hour, day: date.getUTCDate(), month: date.getUTCMonth() + 1, weekday: date.getUTCDay() })) wanted.push(from + day * 86400 + hour * 3600 + minute * 60);
      }
      wanted.length = Math.min(wanted.length, 60);
      for (const version of VERSIONS) {
        const got = [...new Set(calendars.flatMap((text) => nextRuns(spec(text), from * S - 1, 60, { zone: 'UTC', version }).runs))].sort((a, b) => a - b).map((run) => run / S).filter((run) => run < from + days * 86400).slice(0, 60);
        expect(got.slice(0, wanted.length), `${line} → ${calendars.join(' and ')} (${version})`).toEqual(wanted);
      }
      runs += wanted.length;
    }
    expect(runs).toBeGreaterThan(5000);
    expect(either).toBeGreaterThan(20);
  });
  test('crontab lines: names, short words, percent signs, users and what is refused', () => {
    expect(cronToUnits(parseCron('0 9 * jan-mar mon-fri /usr/bin/x')).calendars).toEqual(['Mon..Fri *-01..03-* 09:00:00']);
    expect(cronToUnits(parseCron('@weekly /usr/bin/x')).calendars).toEqual(['Sun *-*-* 00:00:00']);
    expect(cronToUnits(parseCron('@reboot /usr/bin/x'))).toMatchObject({ timer: null, calendars: [] });
    const made = cronToUnits(parseCron('5 4 * * * www-data echo "$HOME" 100\\% it\'s', { system: true }));
    expect(made.service).toContain('User=www-data');
    expect(made.service).toContain(`ExecStart=/bin/sh -c 'echo "$$HOME" 100%% it\\'s'`);
    for (const [line, code] of [['', 'cronEmpty'], ['# x', 'cronEmpty'], ['PATH=/bin', 'cronVariable'], ['@often /bin/x', 'cronWord'], ['* * * *', 'cronFields'], ['* * * * *', 'cronCommand'], ['61 * * * * x', 'cronField'], ['5/10 * * * * x', 'cronField'], ['* * * * 8 x', 'cronField'], ['*/0 * * * * x', 'cronField'], ['5-1 * * * * x', 'cronBackwards']]) expect(parseCron(line).code, line).toBe(code);
    // what is made is a unit without remarks
    for (const line of ['*/5 * * * * /usr/bin/x | logger', '30 4 1,15 * 5 /usr/local/bin/report.sh --quiet', '@daily cd /srv && ./x %a%b']) {
      const units = cronToUnits(parseCron(line), { who: 'anna' });
      const desk = readDesk(`# /etc/systemd/system/a.timer\n${units.timer}\n# /etc/systemd/system/a.service\n${units.service}`, { now: START * 1000 });
      expect(desk.units.map(({ refused, counts }) => [refused, counts.stop, counts.skip, counts.warn]), line).toEqual([[false, 0, 0, 0], [false, 0, 0, 0]]);
    }
  });
  test('a crontab line of a user never becomes a service that runs as root by itself', () => {
    const user = (line, options, how) => { const made = cronToUnits(parseCron(line, how), options); return [/^User=(.*)$/m.exec(made.service)?.[1] ?? 'root', made.notes[0][0]]; };
    // nobody has the name CHANGE-ME: real systemd 255, 257 and 263 stop such a service with 217/USER before the program runs
    for (const who of [undefined, '', 'two words', 'a\nUser=root', '-x', '$(id)']) expect(user('@reboot /home/anna/run.sh', { who }), String(who)).toEqual(['CHANGE-ME', 'whichUser']);
    expect(user('@reboot /home/anna/run.sh', { who: 'anna' })).toEqual(['anna', 'readable']);
    expect(user('5 4 * * * /root/x.sh', { who: 'root' })).toEqual(['root', 'readable']);
    expect(user('5 4 1 * 5 /home/anna/run.sh', {})).toEqual(['CHANGE-ME', 'whichUser']);
    expect(user('5 4 * * * www-data /usr/bin/x', { who: 'anna' }, { system: true })).toEqual(['www-data', 'readable']);
    expect(user('5 4 * * * root /usr/bin/x', {}, { system: true })).toEqual(['root', 'readable']);
    expect(['anna', '_apt', 'svc-1'].every(goodUser) && !['', '1a', 'a b', 'a/b', 'a:b', 'a%i'].some(goodUser)).toBe(true);
  });
  test('a crontab line is one line, and a variable in it does not have to end up where everybody can read it', () => {
    for (const line of ['0 3 * * * /bin/a\nExecStartPre=/bin/b', '@reboot /bin/a\r\nUser=root', '0 3 * * *\n/bin/a', '@daily\r/bin/a', 'A=1\nB=2', '\n\n@reboot x\ny', '@reboot /bin/a\0User=root']) for (const system of [false, true]) expect(parseCron(line, { system }).code, JSON.stringify(line)).toBe('cronLines');
    for (const line of ['0 3 * * * /bin/a\n', '0 3 * * * /bin/a\r\n', '\n0 3 * * * /bin/a']) expect(parseCron(line), JSON.stringify(line)).toMatchObject({ ok: true, command: '/bin/a' });
    expect(cronSetting('MYSQL_PWD=hunter2')).toEqual({ name: 'MYSQL_PWD', value: 'hunter2', secret: true, own: false });
    expect(cronSetting(' "LC_ALL" = \'C.UTF-8\' ')).toEqual({ name: 'LC_ALL', value: 'C.UTF-8', secret: false, own: false });
    expect(cronSetting('MAILTO=ops')).toMatchObject({ own: true });
    for (const line of ['A-B=1', '=1', '0 3 * * * a=b', 'A=1\nB=2']) expect(cronSetting(line), line).toBeNull();
    // what is written is read back as the same value
    for (const value of ['a"b\\c%d $e #f \'g\'', '100%', 'C:\\x', '']) {
      const desk = readDesk(`[Service]\nExecStart=/bin/a\n${forEnvironment('X', value)}\n`, { name: 'a.service' });
      expect(desk.units[0].items.filter(({ state }) => ['stop', 'skip'].includes(state)), value).toEqual([]);
      expect([...environmentOf(desk.units[0].unit)], value).toEqual([['X', value]]);
    }
  });
  test('time zones: the page agrees with this computer about the offset', () => {
    // the browser's own zone data may be another edition; only years that are settled in both are compared
    let compared = 0;
    const wrong = [];
    for (const name of ['Europe/Stockholm', 'America/New_York', 'Asia/Kolkata', 'Australia/Lord_Howe', 'America/St_Johns', 'Pacific/Auckland', 'Europe/London']) {
      const zone = loadZone(name);
      const format = new Intl.DateTimeFormat('en-GB', { timeZone: name, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
      for (let at = Date.UTC(2015, 0, 1) / 1000; at < Date.UTC(2025, 0, 1) / 1000; at += 86400 * 3.37) {
        const second = Math.floor(at);
        const part = Object.fromEntries(format.formatToParts(new Date(second * 1000)).map(({ type, value }) => [type, Number(value)]));
        if (second + zoneAt(zone, second).offset !== Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) / 1000 || makeTime(zone, { ...toLocal(zone, second) }, { offset: 0 }) !== second) wrong.push(`${name} ${second}`);
        compared += 1;
      }
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(compared).toBeGreaterThan(5000);
    expect(zoneNames().length).toBeGreaterThan(300);
  });
  test('random text never breaks the calendar reader, and what it reads means the same when written out', () => {
    const next = random(11);
    const pieces = ['*', '-', ':', ',', '/', '..', '~', ' ', 'Mon', 'Fri', '1', '02', '29', '31', '2027', '60', '99999999', '0', '.5', 'UTC', 'Europe/Stockholm', 'daily', '@', '1e9', 'é', '\0', '-1', '+', '\t'];
    const real = json('calendar.json').cases.map(({ text }) => text);
    let good = 0;
    for (let i = 0; i < 6000; i += 1) {
      const some = () => pieces[Math.floor(next() * pieces.length)];
      let text = Array.from({ length: 1 + Math.floor(next() * 9) }, some).join('');
      if (i % 2) { text = real[Math.floor(next() * real.length)]; const at = Math.floor(next() * text.length); text = text.slice(0, at) + some() + text.slice(at + Math.floor(next() * 3)); }
      const read = parseCalendar(text, { zone: 'Europe/Stockholm', near: START });
      if (!read.ok) { expect(typeof read.code).toBe('string'); continue; }
      good += 1;
      const again = parseCalendar(calendarText(read.spec), { zone: 'Europe/Stockholm', near: START });
      expect(again.ok, `${text} → ${calendarText(read.spec)}`).toBe(true);
      expect(calendarText(again.spec), text).toBe(calendarText(read.spec));
      if (i % 5 === 0) for (const version of VERSIONS) expect(nextRuns(again.spec, START * S, 3, { zone: 'Europe/Stockholm', version }), text).toEqual(nextRuns(read.spec, START * S, 3, { zone: 'Europe/Stockholm', version }));
    }
    expect(good).toBeGreaterThan(200);
  });
  test('a long job makes the next run late, and Persistent= does not add runs', () => {
    const unit = (lines) => readTimer(readUnit(splitFiles(`[Timer]\n${lines}`, 'a.timer'), 'a.timer', '257'), 'UTC');
    const { runs } = timerRuns(unit('OnCalendar=*:0/1\nAccuracySec=1us'), { now: START * S, boot: START * S, run: 90 * S, count: 3 });
    expect(runs[1].late).toBe(true);
    expect(timerRuns(unit('OnUnitActiveSec=1h'), { now: START * S, boot: START * S, count: 3 }).runs).toEqual([]);
  });
});

// ---------- units ----------

test.describe('units', () => {
  test('every example is what it says, and all that is left to look at in what the form writes is its data folder', () => {
    const counts = Object.fromEntries(Object.entries(EXAMPLES).map(([id, text]) => [id, readDesk(text, { now: START * 1000 }).units.map(({ refused, counts: c }) => (refused ? 'refused' : c.skip + c.warn))]));
    // the only remark: the data folder may be there already
    expect(counts.api).toEqual([1]);
    expect(counts.pipe.some((n) => n > 0)).toBe(true);
    expect(counts.secret[0]).toBeGreaterThan(0);
    expect(counts.dropin).toEqual(['refused']);
    expect(counts.errors.some((n) => n === 'refused' || n > 2)).toBe(true);
    let forms = 0;
    const folder = { dynamic: ['folderMoves'], user: ['folderTaken'], root: [] };
    for (const kind of FORM.kind) for (const account of FORM.account) for (const restart of FORM.restart) for (const when of FORM.when) for (const version of VERSIONS) {
      for (const unit of readDesk(buildUnits({ ...FORM_DEFAULTS, kind, account, restart, when }), { version, now: START * 1000 }).units) expect([unit.refused, ...unit.items.filter(({ state }) => ['stop', 'skip', 'warn'].includes(state)).map(({ code }) => code)], `${kind} ${account} ${restart} ${when} ${version} ${unit.name}`).toEqual([false, ...(unit.type === 'service' ? folder[account] : [])]);
      forms += 1;
    }
    expect(forms).toBe(FORM.kind.length * FORM.account.length * FORM.restart.length * FORM.when.length * 3);
    expect(['my-app', 'a1'].every(goodName)).toBe(true);
    expect(['', 'My', '-a', 'a-', 'a b', 'a/b', 'a%i', 'é'].some(goodName)).toBe(false);
  });
  test('the advice the page is asked to give', () => {
    const codes = (text, name = 'a.service') => new Set(readDesk(text, { name, now: START * 1000 }).units.flatMap(({ items }) => items.map(({ code }) => code)));
    const service = (lines, unit = '') => `[Unit]\nDescription=x\n${unit}\n[Service]\n${lines}\n[Install]\nWantedBy=multi-user.target\n`;
    for (const [code, text] of [
      ['shellSigns', service('ExecStart=/usr/bin/a | /usr/bin/b')], ['secretEnvironment', service('Environment=DB_PASSWORD=hunter2\nExecStart=/usr/bin/a')],
      ['needsAfter', service('ExecStart=/usr/bin/a', 'Requires=db.service')], ['noInstall', '[Service]\nExecStart=/usr/bin/a\n'],
    ]) expect(codes(text), code).toContain(code);
    // what this page has never heard of is called unknown to systemd only where the program said so
    const unknown = readDesk(service('ExecStart=/usr/bin/a\nFooBar=1')).units[0].items.find(({ at }) => at.some(({ row }) => row === 6));
    expect(unknown.state).toBe('skip');
    expect(readDesk('[Service]\nExecStart=bin/a b\n', { name: 'a' }).units[0].items.some(({ state, from }) => state !== 'info' && from === 'systemd')).toBe(true);
  });
  test('a data folder that is already there: who gets it, and who can open it', () => {
    const say = (lines) => readDesk(`[Service]\nExecStart=/usr/bin/a\n${lines}\n`, { name: 'a.service', now: START * 1000 }).units[0].items.filter(({ code }) => code.startsWith('folder')).map(({ code, state, args }) => [code, state, ...args].join(' '));
    expect(say('StateDirectory=a')).toEqual(['folderOpen warn /var/lib/a StateDirectory', 'folderTaken warn /var/lib/a root ls -ld /var/lib/a']);
    expect(say('User=shop\nStateDirectory=a b:c')).toEqual(['folderOpen warn /var/lib/a /var/lib/b StateDirectory', 'folderTaken warn /var/lib/a /var/lib/b shop ls -ld /var/lib/a /var/lib/b']);
    expect(say('User=shop\nStateDirectory=a\nStateDirectoryMode=0750')).toEqual(['folderTaken warn /var/lib/a shop ls -ld /var/lib/a']);
    expect(say('DynamicUser=yes\nStateDirectory=a')).toEqual(['folderMoves warn /var/lib/a /var/lib/private sudo ls -ld /var/lib/a /var/lib/private/a']);
    expect(say('LogsDirectory=a\nCacheDirectory=b\nCacheDirectoryMode=0700')).toEqual(['folderTaken warn /var/cache/b root ls -ld /var/cache/b', 'folderTaken warn /var/log/a root ls -ld /var/log/a', 'folderOpen info /var/log/a LogsDirectory']);
    // what is in /run/NAME already is taken over too, and gone when the service stops, unless it is to stay
    expect(say('RuntimeDirectory=a')).toEqual(['folderRun warn /run/a root ls -ld /run/a']);
    expect(say('DynamicUser=yes\nRuntimeDirectory=a b')).toEqual(['folderRun warn /run/a /run/b a ls -ld /run/a /run/b']);
    expect(say('User=shop\nRuntimeDirectory=a\nRuntimeDirectoryPreserve=yes')).toEqual(['folderTaken warn /run/a shop ls -ld /run/a']);
    expect(say('StateDirectory=a\nStateDirectory=\nConfigurationDirectory=a')).toEqual([]);
    for (const code of ['folderTaken', 'folderMoves', 'folderRun']) { expect(FINDINGS[code][0]).toContain('pick another name'); expect(FINDINGS[code][1]).toContain('väljer du ett annat namn'); }
  });
  test('what is left after all files', () => {
    const desk = readDesk('# /usr/lib/systemd/system/a.service\n[Unit]\nAfter=x.service\n[Service]\nExecStart=/bin/a\nRestart=no\nEnvironment=A=1\n# /etc/systemd/system/a.service.d/10.conf\n[Unit]\nAfter=\n[Service]\nExecStart=\nExecStart=/bin/b\nRestart=always\nEnvironment=B=2\nNope=1\n');
    const rows = mergedLines(desk.units[0], desk.files);
    expect(rows.map(({ key, value, state }) => `${key}=${value} ${state}`)).toEqual(['After=x.service used', 'ExecStart=/bin/a cleared', 'Restart=no replaced', 'Environment=A=1 used', 'After= empty', 'ExecStart= empty', 'ExecStart=/bin/b used', 'Restart=always used', 'Environment=B=2 used', 'Nope=1 skipped']);
    expect(rows.find(({ value }) => value === '/bin/b').row).toBe(13);
    expect(lineAt(desk, 13).key).toBe('ExecStart');
    expect(lineAt(desk, 1).kind).toBe('path');
    expect(lineAt(desk, 2)).toMatchObject({ kind: 'section', section: 'Unit' });
    expect(nameFor('web', '[Timer]\nOnCalendar=daily')).toBe('web.timer');
  });
  test('random text never breaks the unit reader', () => {
    const next = random(3);
    const names = Object.values(TABLE).flatMap((line) => line.split(' ').map((item) => item.split(':')[0]));
    const pieces = ['[Unit]', '[Service]', '[Timer]', '[Install]', '[X-a]', '[', ']', '\n', '\n', '\n', '\\\n', '=', '=', '%i', '%', '%%', '"', "'", '\\x4', '\\', ';', '#', 'ExecStart=/bin/a', 'ExecStart=', 'OnCalendar=*:0/', 'Environment=A', '/etc/systemd/system/a.service', '# /etc/systemd/system/b.service.d/x.conf\n', 'é', '\0', '\r\n', '\u2028', ' ', '-', ':', '@', '99999999999999999999', 'infinity', '${A}', '$$'];
    for (let i = 0; i < 2500; i += 1) {
      const text = Array.from({ length: Math.floor(next() * 40) }, () => (next() < 0.15 ? names[Math.floor(next() * names.length)] : pieces[Math.floor(next() * pieces.length)])).join('');
      const desk = readDesk(text, { name: 'a', version: VERSIONS[i % 3], now: START * 1000 });
      const rows = text.split(/(?:\r\n|\n\r|\n|\r)\0?|\0/).length;
      for (const unit of desk.units) {
        for (const item of unit.items) for (const { row } of item.at) expect(row >= 1 && row <= rows, JSON.stringify(text)).toBe(true);
        for (const { row } of mergedLines(unit, desk.files)) expect(row >= 1 && row <= rows).toBe(true);
      }
      for (let row = 1; row <= Math.min(rows, 8); row += 1) lineAt(desk, row);
    }
    expect(readDesk('x'.repeat(200001)).long).toBe(true);
    // systemd-analyze verify 255, 257 and 263 read these as settings on lines of their own
    const zero = readDesk('[Service]\nExecStart=/bin/true a\0Nonsense1=1\nType=oneshot\r\n\0Nonsense2=1\0\0Nonsense3=1\rNonsense4=1\n', { name: 'a.service' }).units[0].unit.entries;
    expect(zero.map(({ key, value, line }) => `${line} ${key}=${value}`)).toEqual(['2 ExecStart=/bin/true a', '3 Nonsense1=1', '4 Type=oneshot', '5 Nonsense2=1', '7 Nonsense3=1', '8 Nonsense4=1']);
    const crowd = readDesk(Array.from({ length: 130 }, (_, i) => `# /etc/systemd/system/a${i}.service\n[Service]\nExecStart=/bin/a\n`).join('\n'));
    expect([crowd.units.length, crowd.left]).toEqual([MOST_UNITS, 130 - MOST_UNITS]);
  });
  test('every remark that can come up has words in both languages with all places filled', () => {
    const seen = new Set(), wrong = new Set();
    const take = (desk) => {
      for (const unit of desk.units) for (const { code, args } of unit.items) {
        seen.add(code);
        if (FINDINGS[code]?.length !== 2) wrong.add(code);
        else for (const text of FINDINGS[code]) for (const [, at] of text.matchAll(/\{(\d)\}/g)) if ((args[at] ?? null) === null) wrong.add(`${code} {${at}}`);
      }
    };
    for (const text of Object.values(EXAMPLES)) take(readDesk(text, { now: START * 1000 }));
    for (const { files, name } of json('unit.json').cases) for (const version of ['255', '263']) take(readDesk(Object.entries(files).map(([path, body]) => `# ${path}\n${body}`).join('\n'), { name, version, now: START * 1000 }));
    expect([...wrong]).toEqual([]);
    expect(seen.size).toBeGreaterThan(40);
    for (const [code, pair] of Object.entries(FINDINGS)) {
      expect(pair.every((text) => typeof text === 'string' && text.trim()), code).toBe(true);
      const holes = pair.map((text) => [...text.matchAll(/\{\d\}/g)].map(([hole]) => hole).sort().join());
      expect(holes[0], code).toBe(holes[1]);
    }
    for (const [key, pair] of Object.entries({ ...SETTINGS, ...SPECIFIERS })) expect(pair.length === 2 && pair.every(Boolean), key).toBe(true);
    for (const letter of specifiersIn('%i %n %h %%')) expect(SPECIFIERS[letter]).toBeTruthy();
  });
});

// ---------- hardening, order and limits ----------

test.describe('hardening', () => {
  test('the recommended settings break nothing and are far better than none', () => {
    for (const profile of PROFILE_IDS) for (const version of VERSIONS) {
      const total = (choices) => compareLevel(profile, choices, version);
      expect(breaksOf(profile, recommended(profile), version), `${profile} ${version}`).toEqual([]);
      expect(total(recommended(profile))).toBeLessThan(total(allOff(profile)) / 2);
      expect(breaksOf(profile, everything(profile), version).length, profile).toBeGreaterThan(0);
    }
  });
  test('what a profile writes to stays writable, and the page says so when it does not', () => {
    // which of these really break is in sandbox.json: there the probe writes in every folder. Here: that the page tells
    const broken = (profile, choices) => breaksOf(profile, { ...allOff(profile), ...choices }, '257').map(({ id }) => id);
    expect(broken('php', { system: 'strict', write: 'yes' })).toEqual(['uploads', 'sessions', 'logFile', 'mail']);
    expect(broken('php', { system: 'strict', write: 'yes', tmp: 'yes' })).toEqual(['sessions', 'logFile', 'mail', 'dropFolder']);
    expect(broken('php', { system: 'strict' })).toEqual(['workerData', 'uploads', 'sessions', 'logFile', 'mail']);
    expect(broken('php', { system: 'strict', write: 'all' })).toEqual([]);
    expect(broken('php', { system: 'full' })).toEqual([]);
    for (const change of [{ families: 'usual' }, { nnp: 'yes' }]) expect(broken('php', change)).toEqual(['mail']);
    for (const profile of ['api', 'go', 'backup']) { expect(broken(profile, { system: 'strict' }), profile).toEqual(['data', 'temp']); expect(broken(profile, { system: 'strict', state: 'yes', tmp: 'yes' }), profile).toEqual([]); }
    const lines = dropinText('php', recommended('php'));
    for (const place of ['/tmp', '/var/tmp', '/var/log', '-/var/lib/php/sessions', '-/var/spool/postfix/maildrop', '-/var/spool/exim4']) expect(lines).toMatch(new RegExp(`^ReadWritePaths=(?:.* )?${place}(?: .*)?$`, 'm'));
    for (const profile of PROFILE_IDS) for (const lang of LANGS) expect(PROFILE_WORDS[profile][lang]).toHaveLength(3);
  });
  test('a way round a setting is never shown as closed', () => {
    // every one of these was tried by a program in a real sandbox (sandbox.json), the lines here say what a reader sees
    const rows = (choices, version = '263') => Object.fromEntries(reachOf(sandboxOf(readProfile('web', { ...allOff('web'), ...choices }, version))).map((row) => [row.id, row]));
    // root without AF_UNIX, with everything hidden and read-only: /proc leads out as long as it has CAP_SYS_PTRACE
    const shut = { families: 'ip', archs: 'yes', calls: 'strict', system: 'strict', home: 'yes', tmp: 'yes', tunables: 'yes', proc: 'yes', subset: 'yes', devices: 'yes', cgroups: 'yes', modules: 'yes' };
    for (const id of ['homes', 'tmp', 'etc', 'files', 'system', 'tunables']) expect([id, rows(shut)[id].state, rows(shut)[id].ways.includes('processes')]).toEqual([id, 'part', true]);
    // that way leads to systemd as well, so the row about systemd says so itself
    expect(rows(shut).ask).toMatchObject({ direct: 'closed', state: 'part', ways: ['processes', 'same'] });
    expect(rows({ ...shut, caps: 'none', users: 'yes' }).ask).toMatchObject({ state: 'closed', ways: [] });
    // without capabilities it can still go into another program of root, until it has its own users or is not root
    expect(rows({ ...shut, caps: 'none' }).homes).toMatchObject({ state: 'part', ways: ['same'] });
    for (const more of [{ caps: 'none', users: 'yes' }, { account: 'user' }, { account: 'dynamic' }]) for (const id of ['homes', 'tmp', 'etc', 'files', 'system', 'tunables']) expect(rows({ ...shut, ...more })[id].state, `${JSON.stringify(more)} ${id}`).toBe('closed');
    // RestrictAddressFamilies= alone: 32-bit programs and io_uring go past it
    const unix = { account: 'dynamic', families: 'unix', nnp: 'yes' };
    expect(rows(unix).outside).toMatchObject({ state: 'part', ways: ['call32', 'ring'] });
    expect(rows({ ...unix, archs: 'yes' }).outside).toMatchObject({ state: 'part', ways: ['ring'] });
    expect(rows({ ...unix, calls: 'service' }).outside).toMatchObject({ state: 'part', ways: ['call32'] });
    expect(rows({ ...unix, archs: 'yes', calls: 'service' }).outside.state).toBe('closed');
    // files made through io_uring get the mode they ask for
    expect(rows({ account: 'dynamic', nnp: 'yes', suid: 'yes' }).suid).toMatchObject({ state: 'part', ways: ['ring'] });
    expect(rows({ account: 'dynamic', nnp: 'yes', suid: 'yes', calls: 'service' }).suid.state).toBe('closed');
    // a fixed account goes past all of it with a systemd of its own, as long as it can open a socket file
    expect(rows({ account: 'user', nnp: 'yes', suid: 'yes', calls: 'service' }).suid).toMatchObject({ state: 'part', ways: ['linger'] });
    expect(rows({ account: 'user', nnp: 'yes', suid: 'yes', calls: 'service', families: 'ip', archs: 'yes' }).suid.state).toBe('closed');
    // so NoNewPrivileges= alone does not keep it from sudo and setuid programs, whatever the service is. Two ways out have to be shut
    const fixed = (profile, choices) => Object.fromEntries(reachOf(sandboxOf(readProfile(profile, { ...choices, account: 'user' }, '263'))).map((row) => [row.id, row]));
    expect(rows({ account: 'user', nnp: 'yes' }).gain).toMatchObject({ direct: 'closed', state: 'part', ways: ['linger'] });
    for (const [profile, more] of [['go', {}], ['backup', {}], ['api', { users: 'off' }]]) for (const id of ['gain', 'ask']) expect(fixed(profile, { ...recommended(profile), ...more })[id], profile).toMatchObject({ state: 'part', ways: ['linger'] });
    for (const id of ['gain', 'ask']) { expect(fixed('api', recommended('api'))[id].state).toBe('closed'); expect(rows({ account: 'user', nnp: 'yes', families: 'ip', archs: 'yes', calls: 'service' })[id].state).toBe('closed'); }
    // a temporary user is refused, and nothing a fixed account does this way makes it root
    for (const id of ['gain', 'ask']) expect(rows({ account: 'dynamic', nnp: 'yes' })[id].state).toBe('closed');
    for (const id of ['root', 'system', 'etc', 'tunables', 'module', 'clock', 'sniff']) expect(rows({ account: 'user', nnp: 'yes' })[id].state, id).toBe('closed');
    // files by their number: past a hidden folder, and past a read-only one when the service may write in another place on that disk
    const night = { ...allOff('backup'), account: 'dynamic', ambient: 'needed', system: 'strict', home: 'yes', tmp: 'yes', nnp: 'yes', devices: 'yes' };
    const nightRows = (more, version = '263') => Object.fromEntries(reachOf(sandboxOf(readProfile('backup', { ...night, ...more }, version))).map((row) => [row.id, row]));
    for (const id of ['homes', 'tmp', 'files']) { expect(nightRows({})[id], id).toMatchObject({ state: 'part', ways: ['handle'] }); expect(nightRows({ calls: 'service' })[id].state, id).toBe('closed'); }
    // the /tmp a temporary user gets by itself is in memory from version 257
    for (const [version, state] of [['255', 'part'], ['257', 'closed'], ['263', 'closed']]) expect(nightRows({ tmp: 'off' }, version).files.state, version).toBe(state);
    // the bus tells about other processes, and root can leave the group its addresses belong to
    expect(rows({ account: 'dynamic', nnp: 'yes', proc: 'yes' }).see).toMatchObject({ state: 'part', ways: ['bus'] });
    expect(rows({ addresses: 'none', caps: 'none' }).outside.ways).toContain('cgroup');
    // with ProtectSystem=strict and one of these, /run is open to root up to 257
    for (const [version, state] of [['255', 'part'], ['257', 'part'], ['263', 'closed']]) { const root = { ...shut, caps: 'none', users: 'yes' }; expect(rows(root, version).etc.state, version).toBe(state); }
    for (const lang of LANGS) expect(WAY_WORDS.plant[lang]).toMatch(/255.*257.*\/run/);
    expect(REACH_WORDS.ask.en[1]).toMatch(/fixed account can ask for a systemd of its own/);
    expect(REACH_WORDS.ask.sv[1]).toMatch(/fast konto kan .* egen systemd/);
    // what "closed" means: nothing the page knows leads there, tried or worked out (ways-table.mjs)
    expect(UI.en.reachNote).toMatch(/none of the ways this page knows leads there.*tried for real.*where each one leads is partly worked out/);
    expect(UI.sv.reachNote).toMatch(/ingen av de vägar som sidan känner till leder dit.*provade på riktigt.*vart var och en leder är delvis uträknat/);
  });
  test('the lists in a drop-in end up the same when the unit had such lists before', () => {
    // read back from real systemd: with the empty lines nothing of the old lists is left, without them something is
    const lists = json('steps.json').lists['255 257 263'];
    let needed = 0;
    for (const { id } of stepsPlans()) { const [ours, without] = lists[id]; expect(ours, id).toEqual([]); needed += without.length; }
    expect(needed).toBeGreaterThan(30);
    for (const profile of PROFILE_IDS) for (const item of SWITCHES) for (const choice of choicesOf(item, profile).slice(1)) {
      const lines = dropinText(profile, { ...allOff(profile), [item.id]: choice }).split('\n').slice(1, -1);
      for (const key of ['CapabilityBoundingSet', 'AmbientCapabilities', 'SystemCallFilter', 'SystemCallArchitectures', 'RestrictAddressFamilies', 'IPAddressAllow', 'IPAddressDeny']) { const at = lines.findIndex((line) => line.startsWith(`${key}=`)); if (at >= 0) expect(lines[at], `${item.id} ${choice}`).toBe(`${key}=`); }
    }
  });
  test('the drop-in is what the exposure was worked out from, and systemd reads every line', () => {
    const next = random(5);
    for (let i = 0; i < 300; i += 1) {
      const profile = PROFILE_IDS[i % PROFILE_IDS.length];
      const choices = Object.fromEntries(SWITCHES.map((item) => { const all = choicesOf(item, profile); return [item.id, all[Math.floor(next() * all.length)] ?? 'off']; }));
      const text = dropinText(profile, choices);
      if (!text) continue;
      const desk = readDesk(`# /etc/systemd/system/a.service\n[Service]\nExecStart=/bin/a\n# /etc/systemd/system/a.service.d/50-hardening.conf\n${text}`, { version: VERSIONS[i % 3] });
      expect(desk.units[0].items.filter(({ state }) => ['stop', 'skip'].includes(state)), text).toEqual([]);
    }
  });
  test('the steps for data that is already there are the ones that ran on real systemd', () => {
    const corpus = json('steps.json');
    const plans = stepsPlans();
    // word for word: a changed command has to go through steps-corpus.py before the page may print it
    expect(plans.map(({ id, steps }) => ({ id, steps }))).toEqual(corpus.cases.map(({ id, steps }) => ({ id, steps })));
    const wrote = (plan) => [plan.worker ? 'worker' : 'main'];
    let runs = 0;
    for (const [index, { id, seen }] of corpus.cases.entries()) {
      const plan = plans[index], unmoded = id.startsWith('no mode'), link = Boolean(plan.before?.link);
      for (const [where, real] of Object.entries(seen).flatMap(([places, answer]) => places.split(', ').map((place) => [`${id}: ${place}`, answer]))) {
        runs += 1;
        // the rule for polkit is there, and polkit can read it
        expect(real.rule, where).toEqual(plan.steps.some((step) => step.id === 'linger') ? [['10-no-self-linger.rules', '644']] : undefined);
        // the copies: only root can read them, a second run is refused, and nothing in them changes
        for (const mode of Object.values(real.copies)) expect(mode, where).toBe('600');
        expect(Object.keys(real.copies).includes('data.tar.gz'), where).toBe(Boolean(plan.before && plan.steps.some((step) => step.id.startsWith('data'))));
        expect(real.exit.refused.slice(0, Object.keys(real.copies).length).every((item) => item === true), where).toBe(true);
        expect(real.exit.refused, where).not.toContain('changed');
        if (real.after && !link) {
          // whose the folder is afterwards, and that others are shut out when the page says so
          const [owner, , mode] = real.after.folder.split(':');
          expect({ dynamic: ['dynamic', 'nobody'] }[plan.after.owner] ?? [plan.after.owner], where).toContain(owner);
          expect(mode, where).toBe(unmoded ? '755' : plan.after.mode?.slice(1) ?? '750');
          expect(real.after.link, where).toBe(plan.after.moved ? `private/${plan.name}` : null);
          expect(real.after.others, where).toBe(unmoded && !plan.after.moved);
          // every file changes hands, but only when the folder itself does
          if (plan.after.mode) expect(real.after.owners, where).toEqual(plan.before && real.before.folder.split(':')[0] === owner ? real.before.owners : [owner]);
          // undoing the drop-in alone leaves the folder as it is
          expect(real.undone.folder, where).toBe(real.after.folder);
          const choices = { ...allOff(plan.profile), ...Object.fromEntries(SWITCHES.flatMap((item) => choicesOf(item, plan.profile).slice(1).filter((choice) => dropinText(plan.profile, { ...allOff(plan.profile), [item.id]: choice }).split('\n').slice(1, -1).every((line) => plan.dropin.split('\n').includes(line))).map((choice) => [item.id, choice]))) };
          const need = plan.worker ? 'workerData' : 'data';
          if (!unmoded) expect(NEEDS[need](sandboxOf(readProfile(plan.profile, choices, where.split(': ')[1].split(' ')[0])), PROFILES[plan.profile]), where).toBe(real.wrote.join() === wrote(plan).join());
        }
        if (link) expect([real.service, real.undone, real.undoneService], where).toEqual(['failed exit-code 238', real.before, 'active success 0']);
        if (!plan.back) continue;
        // no folder before: nothing to give back, and the service runs on as if nothing had been asked
        if (!plan.before) { expect([real.back, real.backService, real.untouched], where).toEqual([real.after, 'active success 0', true]); continue; }
        // a second time does no harm, and never leaves the service stopped. The copy is not even put back again
        expect(real.againService, where).toBe(plan.job ? 'inactive success 0' : 'active success 0');
        if (plan.back === 'undoCopy') expect(real.untouched, where).toBe(true);
        // the way back: every file has its owner, mode and contents again, and what is newer is still there
        expect([real.back.folder, real.back.owners, real.same, real.exit.back, real.exit.backAgain], where).toEqual([real.before.folder, real.before.owners, true, 0, true]);
        expect(real.newer, where).toBe(plan.back === 'undoCopy' ? 'aside' : 'live');
        expect(real.backWrote, where).toEqual(plan.job ? [] : wrote(plan)); // undoing does not run a nightly job
        expect(new Set(real.counted.map((line) => line.split(' ')[1])).size > 1, where).toBe(Boolean(plan.before.mixed));
      }
    }
    expect(runs).toBe(corpus.cases.length * 6);
    // a misspelled setting is found before the restart, not after it. Every unit there names a manual page that is missing, and that
    // must stop nothing. Without --man=no the same line never restarts the service, so this lab does notice
    const { Mistake, Checks, Rule } = corpus.folders['255 257 263'];
    for (const man of ['no man', 'a man that fails']) {
      expect(Mistake[man], man).toEqual([[1, 'left alone'], [0, 'restarted']]);
      expect(Mistake[`${man}, without --man=no`], man).toEqual([[1, 'left alone'], [1, 'left alone']]);
      expect(Checks[man], man).toEqual(Object.fromEntries(checkLines().map((line) => [line, [0, 'silent']])));
      expect(Object.values(Checks[`${man}, without --man=no`]), man).toEqual(checkLines().map(() => [1, 'misses the page']));
    }
    expect(checkLines().length).toBe(3);
    for (const lang of LANGS) for (const id of ['use', 'useJob']) { expect(UI[lang].steps[id].at(-1), id).toContain('--man=no'); expect(UI[lang].steps[id].at(-1), id).toMatch(/249.*--recursive-errors=no:/); }
    // the rule for polkit a second time: it is refused, nothing changes, and the page has the very words the shell uses
    expect(Rule).toEqual({ dash: [[0, ''], [2, 'File exists'], 'kept'], bash: [[0, ''], [1, 'cannot overwrite existing file'], 'kept'] });
    for (const lang of LANGS) for (const [, [, words]] of Object.values(Rule)) expect(UI[lang].steps.linger.slice(1).some((line) => line.includes(words) && /rule is already there|finns regeln redan/.test(line)), `${lang} ${words}`).toBe(true);
    // capabilities and notes of files are in the copy: one of them has both
    expect(plans.filter(({ before }) => before?.mixed).every(({ steps }) => steps.flatMap(({ commands }) => commands).filter((command) => / tar .*--acls|&& tar /.test(command)).every((command) => command.includes('--xattrs --xattrs-include="*"')))).toBe(true);
    // an account that is there already is shown and left alone
    for (const real of Object.values(corpus.cases.find(({ id }) => id === 'fixed user that exists').seen)) expect(real.account).toContain('777:777:somebody else');
    // the names are free when systemctl cat finds nothing
    for (const [status, text] of Object.values(corpus.free)) expect([status, text]).toEqual([1, 'No files found for nobody-has-this.timer.']);
  });
  test('no step can lose data or open it to others', () => {
    for (const { id, name, steps } of stepsPlans()) for (const step of steps) for (const command of step.commands) {
      const at = `${id}: ${step.id}: ${command}`;
      if (step.id === 'linger' && command !== 'ls -A /var/lib/systemd/linger') expect(command, at).toMatch(/^sudo sh -c 'set -C; umask 022; echo "polkit\.addRule\([^']*" > \/etc\/polkit-1\/rules\.d\/10-no-self-linger\.rules'$/);
      else if (/>\s*\/(?!dev\/null)/.test(command)) expect(command, at).toMatch(/^sudo sh -c 'set -C; umask 077; .* > \/root\/[a-z0-9.-]+-(?:before\.txt|data\.tar\.gz)'$/);
      expect(command, at).not.toMatch(/\brm -|\btee\b|chown -R \w|install -d|mkdir -p(?! \/etc\/systemd\/system\/[a-z0-9.-]+\.service\.d$)/);
      // rm takes away the drop-in, or a link after the folder behind it is safe
      for (const [, path] of command.matchAll(/\brm (\S+)/g)) expect([`/etc/systemd/system/${name}.service.d/50-hardening.conf`, `/var/lib/${name}`], at).toContain(path);
      if (command.includes(`rm /var/lib/${name}`)) expect(command.indexOf(`/var/lib/private/${name}`), at).toBeLessThan(command.indexOf(`rm /var/lib/${name}`));
      if (step.id === 'undoCopy') { const order = ['tar -tzf', 'test ! -e', 'systemctl stop', 'mv -T', 'mkdir -m 700', 'tar -C'].map((word) => command.indexOf(word)); expect(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1])) && !/\brm [\s\S]*mv -T/.test(command), at).toBe(true); }
      if (['undoOwner', 'undoCopy'].includes(step.id)) {
        // each line waits for the one before, everything before the stop only looks, and a service that is left stopped is shown
        const lines = command.split('\n');
        expect([lines.slice(0, -2).every((line) => line.endsWith(' &&')), lines.at(-2).endsWith(' ||'), lines.at(-1)], at).toEqual([true, true, `systemctl --no-pager status ${name}.service`]);
        for (const line of lines.slice(0, lines.findIndex((text) => text.includes('systemctl stop')))) expect(line, at).toMatch(/^sudo (?:sh -c 'head -n 1 [^>]*\| grep -E |ls -ld |test ! -e |tar -tzf )/);
      }
      if (step.id.startsWith('use') && command === step.commands[0]) expect(command, at).toMatch(/^sudo systemd-analyze verify --man=no --recursive-errors=no (\S+) &&\nsudo systemctl (?:re)?start \1$/);
    }
    for (const lang of LANGS) {
      const steps = Object.keys(UI[lang].steps);
      expect(new Set(stepsPlans().flatMap((plan) => plan.steps.map(({ id }) => id)))).toEqual(new Set(steps));
      for (const id of ['dataMove', 'dataOwner']) expect(UI[lang].steps[id].join(' ')).toContain('/root/{unit}-data.tar.gz');
      const filled = Object.values(UI[lang].steps).flat().map((text) => fill(text, { unit: 'u', name: 'n', owner: 'o', mode: 'm', aside: 'a', works: 'w', rule: 'r' }));
      for (const text of filled) expect(text).not.toMatch(/\{\w*\}/);
    }
  });
  test('nothing the page writes leaves a data folder open to everybody', () => {
    const folders = json('steps.json').folders['255 257 263'];
    // real systemd: 0700 becomes 0755 and every file changes hands. Only ConfigurationDirectory= leaves the folder alone.
    for (const key of ['StateDirectory', 'CacheDirectory', 'LogsDirectory']) { expect(folders[key]).toBe('.=root:root:755 file=root:root:600'); expect(folders[`${key} 0750`]).toBe('.=root:root:750 file=root:root:600'); }
    expect(folders.ConfigurationDirectory).toBe('.=www-data:www-data:700 file=lab:lab:600');
    // a folder in /run changes hands and is gone when the service stops, unless it is to stay; an account with the name of the unit is used
    expect(folders.RuntimeDirectory).toEqual([[['www-data'], []], [['www-data'], ['.', 'other']]]);
    expect(folders.DynamicUser).toEqual(['dynamic', 'kept']);
    const closed = (text, at) => {
      const count = (word) => text.split('\n').filter((line) => line.startsWith(word)).length;
      expect(count('StateDirectory='), at).toBe(count('StateDirectoryMode='));
      for (const [, mode] of text.matchAll(/^StateDirectoryMode=(.*)$/gm)) expect(mode, at).toMatch(/^07[05]0$/);
      return count('StateDirectory=');
    };
    let seen = 0;
    for (const profile of PROFILE_IDS) for (const preset of [recommended, everything]) seen += closed(dropinText(profile, preset(profile)), profile);
    for (const kind of FORM.kind) for (const account of FORM.account) seen += closed(buildUnits({ ...FORM_DEFAULTS, kind, account }), `${kind} ${account}`);
    for (const [id, text] of Object.entries(EXAMPLES)) seen += closed(text, id);
    expect(seen).toBeGreaterThan(12);
    for (const line of ['0 3 * * * root /usr/bin/a', '@reboot root /usr/bin/a']) { const made = cronToUnits(parseCron(line, { system: true })); expect(`${made.timer ?? ''}${made.service}`).not.toMatch(/Directory=/); }
    // the drop-in never claims a folder in /run, and an account is looked for before it is used
    for (const profile of PROFILE_IDS) for (const preset of [recommended, everything]) expect(dropinText(profile, preset(profile))).not.toMatch(/RuntimeDirectory|LogsDirectory|CacheDirectory/);
    for (const { id, dropin, steps } of stepsPlans()) {
      const names = steps.map((step) => step.id);
      expect(names.includes('dynamic'), id).toBe(dropin.includes('DynamicUser=yes'));
      expect(names.includes('account'), id).toBe(/^User=/m.test(dropin));
      expect(names.indexOf('dynamic'), id).toBeLessThan(names.indexOf('edit'));
      // version 252 has no --drop-in=, and the exposure is looked at when it is running
      expect(steps.find((step) => step.id === 'editOld').commands.join(' '), id).toMatch(/sudoedit .*50-hardening\.conf sudo systemctl daemon-reload$/);
      expect(steps.find((step) => step.id.startsWith('use')).commands.at(-1), id).toMatch(/^systemd-analyze security /);
    }
    for (const lang of LANGS) { expect(UI[lang].steps.edit.join(' ')).toContain('SystemCallFilter='); expect(UI[lang].steps.editOld.join(' ')).toMatch(/252.*253/s); }
    // PHP-FPM: its workers write as www-data, so the folder must not be given to root
    expect(dropinText('php', recommended('php'))).toContain('ReadWritePaths=/var/lib/php-shop');
    expect(dropinText('php', recommended('php'))).not.toContain('StateDirectory=');
    expect(breaksOf('php', { ...recommended('php'), state: 'yes' }, '257')).toEqual([{ id: 'workerData', level: 'breaks', because: ['state'] }, { id: 'sharedFiles', level: 'breaks', because: ['state'] }]);
    expect(breaksOf('api', { ...allOff('api'), account: 'user' }, '257')).toEqual([{ id: 'data', level: 'breaks', because: ['account'] }]);
  });
  test('what the recommendation takes from PHP-FPM is said, with lines that give it back', () => {
    // tried with php8.3-fpm of Ubuntu 24.04 on 255, 257 and 263, as the package has it and as a unit of one's own: the slow log, chroot= and
    // a negative process.priority fail with the recommendation, a line alone is not enough where two are named, and both together are
    const more = { 'request_slowlog_timeout': [['CAP_SYS_PTRACE'], ['ptrace']], 'chroot=': [['CAP_SYS_CHROOT'], ['chroot']], 'process.priority': [['CAP_SYS_NICE'], []] };
    for (const profile of ['php', 'phppkg']) {
      const box = (choices, lines = []) => sandboxOf(readUnit(splitFiles(`# /etc/systemd/system/a.service\n${PROFILES[profile].text}\n# /etc/systemd/system/a.service.d/${DROPIN}\n${dropinText(profile, choices)}${lines.join('\n')}\n`, 'a.service'), 'a.service', '263'));
      const best = box(recommended(profile));
      expect(best.subset, profile).toBe('pid');
      expect(box({ ...recommended(profile), subset: 'off' }).subset, profile).not.toBe('pid');
      for (const lang of LANGS) {
        const text = PROFILE_FITS[profile][lang].join('\n');
        expect(text, profile).toMatch(/\/proc\/meminfo.*\/proc\/cpuinfo.*ProcSubset=/);
        for (const [word, [caps, calls]] of Object.entries(more)) {
          const lines = [...caps.map((cap) => `CapabilityBoundingSet=${cap}`), ...calls.map((call) => `SystemCallFilter=${call}`)];
          for (const part of [word, ...lines]) expect(text, `${profile} ${lang}`).toContain(part);
          const after = box(recommended(profile), lines);
          for (const cap of caps) expect([best.can(cap), after.can(cap), after.can('CAP_SETUID')], cap).toEqual([false, true, true]);
          for (const call of calls) expect([best.call(call), after.call(call), after.call('openat')], call).toEqual([false, true, true]);
        }
      }
    }
  });
  test('words for every profile, choice, row, way in and need, in both languages', () => {
    for (const id of PROFILE_IDS) for (const lang of LANGS) { expect(PROFILE_WORDS[id][lang].every(Boolean), id).toBe(true); expect([PROFILE_FITS[id][lang].length > 0, PROFILE_FITS[id][lang].length], id).toEqual([true, PROFILE_FITS[id].en.length]); }
    for (const [id, words] of Object.entries(CHOICE_WORDS)) for (const profile of PROFILE_IDS) for (const choice of choicesOf(SWITCHES.find((item) => item.id === id), profile)) for (const lang of LANGS) expect(words[lang][choice], `${id} ${choice}`).toBeTruthy();
    for (const { id } of reachOf(sandboxOf(readProfile('web', allOff('web'), '257')))) for (const lang of LANGS) expect(REACH_WORDS[id][lang].every(Boolean), id).toBe(true);
    for (const { id } of WAYS) for (const lang of LANGS) expect(WAY_WORDS[id]?.[lang], id).toBeTruthy();
    for (const id of new Set(PROFILE_IDS.flatMap((profile) => PROFILES[profile].needs))) { expect(typeof NEEDS[id]).toBe('function'); for (const lang of LANGS) expect(NEED_WORDS[id][lang].every(Boolean), id).toBe(true); }
    expect(ROWS.every((row) => ROW_WORDS[row.name]?.every(Boolean))).toBe(true);
  });
});
const compareLevel = (profile, choices, version) => readDesk(`# /etc/systemd/system/a.service\n${readProfileText(profile, choices)}`, { version }).units[0].exposure.exposure;
const readProfileText = (profile, choices) => `[Service]\nExecStart=/bin/a\n${dropinText(profile, choices).replace('[Service]\n', '')}`;

test.describe('order', () => {
  test('the situations show what they promise', () => {
    const run = (id, version = '257') => { const plan = clonePlan(SCENARIOS[id]); const units = Object.fromEntries(Object.entries(plan.units).map(([name, unit]) => [name, { ...unitDefaults(), ...unit }])); return { units, plan, ...outcomes({ units, events: plan.events }, { version, until: plan.until }, 16) }; };
    for (const version of VERSIONS) {
      for (const id of SCENARIO_IDS) expect(run(id, version).others > 0, `${id} ${version}`).toBe(id === 'circle');
      const codes = (id) => new Set(run(id, version).result.log.map(({ code }) => code));
      expect(codes('watchdog')).toContain('watchdog');
      expect(codes('circle')).toContain('circle');
      expect(codes('loop')).not.toContain('limit');
      expect(circles(run('circle').units).length).toBeGreaterThan(0);
    }
    const { plan, units, result } = run('stop');
    const all = tracks({ units }, result, plan.until);
    for (const [name, steps] of Object.entries(all)) { expect(steps[0].from, name).toBe(0); expect(steps.at(-1).to).toBe(plan.until); for (const { state } of steps) expect(LOOK[state], state).toBeTruthy(); }
  });
  test('the start limit by hand: burst 5 in 10 s, and the growing wait', () => {
    const unit = { ...unitDefaults(), restart: 'always', restartSec: 100, fails: 99, failAfter: 0, type: 'simple' };
    const { log } = simulate({ units: { 'a.service': unit }, events: [{ at: 0, do: 'start', unit: 'a.service' }] }, { version: '257', until: 20000 });
    expect(log.filter(({ code, args }) => code === 'state' && args.to === 'running').length).toBe(5);
    expect(log.some(({ code }) => code === 'limit')).toBe(true);
    const grow = { restartSec: 1000, steps: 4, maxDelay: 16000 };
    expect([0, 1, 2, 3, 4, 9].map((n) => Math.round(restartDelay(grow, n) / 100) / 10)).toEqual([0, 1, 2, 3, 4, 9].map((n) => Math.round(restartDelay(grow, n) / 100) / 10).sort((a, b) => a - b));
    expect(restartDelay(grow, 99)).toBe(16000);
  });
  test('the picture: rows follow the order, and the file of a unit is read back without remarks', () => {
    for (const id of SCENARIO_IDS) {
      const { units } = clonePlan(SCENARIOS[id]);
      const rows = layers(units);
      expect(rows.flat().sort()).toEqual(Object.keys(units).sort());
      const row = (name) => rows.findIndex((list) => list.includes(name));
      if (id !== 'circle') for (const { from, to, order } of edges(units)) if (order) expect(row(from), `${id}: ${from} before ${to}`).toBeLessThan(row(to));
      for (const [name, unit] of Object.entries(units)) {
        if (name.endsWith('.target')) continue; // the page reads four kinds of units, a target is not one of them
        const desk = readDesk(`# /etc/systemd/system/${name}\n${unitAsText(name, { ...unitDefaults(), ...unit })}`);
        expect(desk.units, name).toHaveLength(1);
        for (const one of desk.units) expect(one.items.filter(({ state }) => ['stop', 'skip'].includes(state)).map(({ code }) => code), name).toEqual([]);
      }
    }
  });
});

test.describe('limits', () => {
  test('memory, processor, processes and disk by hand', () => {
    const calm = memoryRun({ high: 400, max: 500, start: 100, growth: 0 });
    expect(calm.events).toEqual([]);
    const over = memoryRun({ high: 2000, max: 200, start: 100, growth: 10 });
    expect(over.kills).toBeGreaterThan(0);
    expect(Math.max(...over.samples.map(({ used }) => used))).toBeLessThanOrEqual(200);
    // half a processor for one thread with 100 ms of work: 50 ms in the first period, 50 ms in the second
    expect(cpuRun({ quota: 50, threads: 1, work: 100 })).toMatchObject({ total: 150, free: 100 });
    expect(cpuRun({ quota: 200, threads: 1, work: 300 })).toMatchObject({ total: 300, free: 300 });
    // two threads share the 40 ms: 20 ms each in every period, so 100 ms of work take two whole periods and 10 ms
    expect(cpuRun({ quota: 40, threads: 2, work: 100 })).toMatchObject({ total: 210, free: 50 });
    for (const quota of [10, 40, 100, 150, 400]) {
      for (const threads of [1, 2, 3, 8]) {
        const { bars } = cpuRun({ quota, threads, work: 700 });
        const runs = bars.filter(({ state }) => state === 'run').map(({ from, to }) => (to - from) * threads);
        expect(Math.max(...runs), `${quota} ${threads}`).toBeLessThanOrEqual(quota + 1e-6);
        expect(runs.reduce((sum, run) => sum + run, 0)).toBeCloseTo(700, 6);
      }
    }
    expect(tasksRun({ max: 60, wanted: 90 })).toEqual({ made: 60, refused: 30 });
    expect(ioShare({ mine: 50, other: 150 })).toBe(0.25);
    for (const kind of LIMIT_IDS) {
      const desk = readDesk(`[Service]\nExecStart=/bin/a\n${limitLines(kind, LIMIT_DEFAULTS[kind]).join('\n')}\n`, { name: 'a' });
      expect(desk.units[0].items.filter(({ state }) => ['stop', 'skip'].includes(state)), kind).toEqual([]);
    }
  });
});

// ---------- words, links and stored data ----------

test.describe('texts and data', () => {
  test('both languages have the same keys, places and lists', () => {
    const shape = (value, path = '') => (typeof value === 'string' ? [`${path} ${[...value.matchAll(/\{\w+\}/g)].map(([hole]) => hole).sort().join('')}`] : Object.entries(value).flatMap(([key, inner]) => shape(inner, `${path}.${key}`)));
    expect(shape(UI.sv)).toEqual(shape(UI.en));
    const same = shape(UI.en).length;
    expect(same).toBeGreaterThan(300);
    // every text the page asks for by name in the HTML exists
    const html = site('index.html');
    for (const [, key] of html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)) expect(typeof UI.en[key], key).toBe('string');
    // and every t().x or words.x in the scripts too
    for (const name of assetFiles().filter((file) => /^(?:view-|sections|app|ui)/.test(file))) for (const [, key] of site(name).matchAll(/\b(?:words|t\(\))\.(\w+)/g)) if (key !== 'js') expect(UI.en[key] ?? null, `${name}: ${key}`).not.toBeNull();
    // the text in the page before the scripts run is the English one
    for (const [, key, text] of html.matchAll(/data-i18n="(\w+)">([^<]+)</g)) expect(text.replace(/&amp;/g, '&'), key).toBe(UI.en[key]);
  });
  test('missions, quiz, glossary and sources', () => {
    expect([MISSIONS.length, QUESTIONS.length]).toEqual([10, 12]);
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(30);
    for (const list of [MISSIONS, QUESTIONS, GLOSSARY, SOURCES, COMMANDS]) expect(new Set(list.map(({ id }) => id)).size).toBe(list.length);
    for (const { en, sv, answer, src } of QUESTIONS) {
      expect(sv.options).toHaveLength(en.options.length);
      expect(en.options[answer]).toBeTruthy();
      expect(SOURCES.some(({ id }) => id === src), src).toBe(true);
    }
    expect(new Set(QUESTIONS.map(({ answer }) => answer)).size).toBeGreaterThan(2);
    for (const mission of MISSIONS) { expect(TABS).toContain(mission.tab); expect(mission.done({ unit: null, harden: null, timer: null, cron: null, order: null })).toBeFalsy(); for (const lang of LANGS) expect(mission[lang]).toHaveLength(3); }
    for (const { id, group, risk, en, sv } of COMMANDS) { expect(COMMAND_GROUPS, id).toContain(group); expect(['reads', 'changes', 'careful']).toContain(risk); expect([...en, ...sv].every(Boolean)).toBe(true); }
    for (const { url, how } of SOURCES) { expect(isSafeUrl(url), url).toBe(true); expect(UI.en.how[how]).toBeTruthy(); }
    for (const url of ['http://a.org', 'javascript:alert(1)', 'https://a', 'https://u:p@a.org', '//a.org', '']) expect(isSafeUrl(url), url).toBe(false);
    expect(searchTerms('DROP', 'en').length).toBeGreaterThan(0);
    expect(searchTerms('zzz', 'sv')).toEqual([]);
  });
  test('a name for the commands is checked before it is used', () => {
    expect(['nginx', 'nginx.service', 'a@b.service', ' x.timer '].map(safeUnit)).toEqual(['nginx.service', 'nginx.service', 'a@b.service', 'x.timer']);
    for (const text of ['', 'a b', 'a;rm -rf /', '$(id).service', '-rf', "a'b", 'a\nb', '../x', 'x'.repeat(300)]) expect(safeUnit(text), text).toBeNull();
  });
  test('the address: there and back, and untrusted parts are left out', () => {
    const base = { version: '263', example: 'timer', profile: 'go', choices: recommended('go'), timer: { ...TIMER_DEFAULTS, calendar: 'Sat *-*-1..7 03:00', random: '5min', persistent: false, wake: true, from: '2027-03-27T12:30' }, zone: 'America/St_Johns', scenario: 'loop', limit: 'cpu', values: { ...LIMIT_DEFAULTS.cpu, quota: 150 } };
    for (const tab of TABS) {
      const hash = formatHash({ tab, ...base });
      const { state, invalid } = parseHash(hash);
      expect(invalid, hash).toEqual([]);
      expect(hash.length).toBeLessThan(MAX_HASH);
      expect(state.tab).toBe(tab);
      expect(formatHash({ ...base, ...state })).toBe(hash);
    }
    expect(formatHash({ tab: 'timers', ...base, timer: { ...TIMER_DEFAULTS, calendar: 'secret "x"' } })).not.toContain('secret');
    for (const bad of ['#t=evil', '#v=1', '#ex=<img>', '#p=x', '#p=web&s=account:god', '#cal=%00', '#tz=Mars/Base', '#lim=memory&val=high:99999', '#lim=cpu&val=__proto__:1', '#sc=constructor', '#from=2027-02-30T00:00', '#zz=1', `#cal=${'x'.repeat(3000)}`]) expect(parseHash(bad).invalid.length, bad).toBeGreaterThan(0);
    expect(parseHash('#p=web&s=system:strict').state.choices.system).toBe('strict');
    expect(parseHash('#quiz')).toMatchObject({ plain: true, state: null });
    expect([plainTarget('#quiz'), plainTarget('#a b'), plainTarget('#<x>')]).toEqual(['quiz', null, null]);
    expect(isMoment('2028-02-29T00:00') && !isMoment('2027-02-29T00:00')).toBe(true);
    const next = random(9);
    for (let i = 0; i < 3000; i += 1) parseHash(`#${Array.from({ length: Math.floor(next() * 30) }, () => 't=v&ps:,%0lim+cal*-é'[Math.floor(next() * 20)]).join('')}`);
  });
  test('stored data is checked, and a blocked store becomes memory', () => {
    expect(parseProgress(null)).toEqual({ status: 'none', progress: emptyProgress() });
    const good = { answers: { [QUESTIONS[0].id]: 1 }, solved: ['shell'] };
    expect(parseProgress(formatProgress(good))).toEqual({ status: 'ok', progress: good });
    expect(parseProgress('{"v":1,"answers":{"nope":1,"__proto__":2},"solved":["x","shell",3]}').progress).toEqual({ answers: {}, solved: ['shell'] });
    for (const bad of ['', '{', '[]', '{"v":2}', 'null', '{"v":1,"answers":[],"solved":[]}', 'x'.repeat(5000), 7]) expect(parseProgress(bad).status, String(bad).slice(0, 20)).toBe('corrupt');
    expect(score(Object.fromEntries(QUESTIONS.map(({ id, answer }) => [id, answer])))).toEqual({ answered: 12, correct: 12, total: 12 });
    expect(parseText('x'.repeat(300000))).toBe('');
    // the earlier texts of the reader: only texts, not too many, none twice
    expect(parseOld(JSON.stringify(['a', 7, '', null, ['b'], 'x'.repeat(300000), 'c']))).toEqual(['a', 'c']);
    for (const bad of [null, '', '{', '{"0":"a"}', '"a"', '7', 'x'.repeat(5e6)]) expect(parseOld(bad)).toEqual([]);
    expect(parseOld(JSON.stringify(Array.from({ length: 9 }, (_, i) => `${i}`)))).toEqual(['4', '5', '6', '7', '8']);
    let kept = [];
    for (const text of ['a', 'b', ' ', 'a', 'c', 'd', 'e', 'f']) kept = addOld(kept, text, text === 'f');
    expect([kept.map(({ text }) => text).join(''), kept.length, kept.findIndex(({ latest }) => latest)]).toEqual(['acdef', MAX_OLD, 4]);
    // two tabs: what the other one has stored is taken in, what it has emptied or changed is not stored again, and nothing is lost
    const own = [{ text: 'a', stored: true }, { text: 'b', stored: true, latest: true }];
    const texts = (list) => list.map(({ text, stored: there }) => (there ? text : `(${text})`));
    expect(texts(mergeOld(own, ['a', 'b'], ['a', 'b'], null))).toEqual(['a', 'b']);
    expect(texts(mergeOld(own, ['a', 'b', 'other'], ['a', 'b'], null))).toEqual(['a', 'other', 'b']);
    expect(texts(mergeOld(own, ['b'], ['a', 'b'], 'mine'))).toEqual(['(a)', 'b']);
    expect(texts(mergeOld([], ['mine', ' ', 'other'], [], 'mine'))).toEqual(['other']);
    let tab = mergeOld([], ['one'], [], 'mine');
    for (const [before, now] of [['one', 'one two'], ['one two', 'one two three']]) tab = mergeOld(tab, [now], ['mine', before], 'mine');
    expect(texts(tab)).toEqual(['one two three']);
    expect(mergeOld(Array.from({ length: MAX_OLD }, (_, i) => ({ text: `${i}`, stored: true })), ['new'], [], null).at(-1).text).toBe('new');
    // what another tab has taken away is gone, also when this one has written it
    const shared = new Map(), disk = { getItem: (key) => shared.get(key) ?? null, setItem: (key, value) => shared.set(key, value), removeItem: (key) => shared.delete(key) };
    const [here, there] = [openStore(() => disk), openStore(() => disk)];
    here.set('a', '1'); there.remove('a');
    expect(here.get('a')).toBeNull();
    const blocked = openStore(() => { throw new Error('blocked'); });
    expect(blocked.set('a', '1')).toBe(false);
    expect(blocked.get('a')).toBe('1');
    blocked.remove('a');
    expect(blocked.get('a')).toBeNull();
    expect(Object.values(KEYS).every((key) => key.startsWith(`${NS}.`))).toBe(true);
    expect(MISSION_IDS).toHaveLength(10);
  });
  test('a value for a file with variables can hold every sign', () => {
    // tried with EnvironmentFile= in systemd 255: NAME='it's broken' gives "its broken'". In double quotes with these four signs marked, the value comes out whole
    for (const lang of LANGS) {
      const text = fill(UI[lang].cronInFile, { line: "NAME='…'" });
      expect(text).toMatch(/NAME='…' .*' .* " .* \\ .* " \\ \$ .* `/);
    }
  });
  test('small helpers', () => {
    expect([pickUiLang('sv', ['en']), pickUiLang('xx', ['nb', 'sv-FI']), pickUiLang(null, ['de']), pickUiLang(null, [])]).toEqual(['sv', 'sv', 'en', 'en']);
    expect(fill('{a} {b} {c}', { a: 1, b: '{a}' })).toBe('1 {a} {c}');
    expect([seconds(500, 'sv'), seconds(1500, 'sv'), seconds(1500, 'en')]).toEqual(['500 ms', '1,5 s', '1.5 s']);
    expect(howLong(90061e6, 'en')).toMatch(/^1 d 1 h/);
  });
  test('only the site\'s own files, no inline code or styles, and no private data', () => {
    const html = site('index.html');
    expect(html).toContain("default-src 'self'");
    expect(html).not.toMatch(/\sstyle=|\son\w+=|<script(?![^>]*src=)/);
    for (const name of assetFiles()) {
      const text = site(name);
      expect(text, name).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|\beval\(|new Function|document\.write|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/);
      expect(text, name).not.toMatch(/\/home\/user\/|\/tmp\/[a-z]+-\d+\/|[\w.]+@(?!networkluki)[\w-]+\.(?:com|se|net|org)\b/);
    }
  });
  test('scripts and styles carry the current version', () => {
    const token = computeToken();
    const all = references();
    expect(all.length).toBeGreaterThan(50);
    expect(all.filter((item) => item.token !== token), 'run: node sites/systemd-lab/tests/version.mjs --write').toEqual([]);
  });
});
