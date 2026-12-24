// Compares whole units (main file and drop-ins) with answers written by unit-corpus.py: remarks per line, the
// reason a unit is refused, the notes about the unit as a whole and the values systemd ended up with.
import { readUnit } from '../parse.js';
import { commandsOf, environmentOf, flag, refused, serviceType, span, text, timerValues, unitList, wholeUnit } from '../check.js';
import { calendarText, parseCalendar } from '../calendar.js';
import { fillSpecifiers } from '../values.js';
import { timeText, toBool, toSize, toTime, toNumber } from '../words.js';

const REASONS = [
  ['noExec', /^Service has no ExecStart=, ExecStop=, or SuccessAction=/], ['noStart', /^Service has no ExecStart= setting, which is only allowed/], ['noStartNoRemain', /^Service has no ExecStart= and no SuccessAction=/],
  ['manyStart', /^Service has more than one ExecStart=/], ['oneshotRestart', /^Service has Restart= set to either always or on-success|^Service has Restart= setting other than no/], ['oneshotForce', /RestartForceExitStatus= set, which isn't/],
  ['oneshotExit', /^Service has ExitType=cgroup set, which/], ['dbusName', /is of type D-Bus but no/], ['forkingPids', /Type=forking does not support PrivatePIDs/], ['pamKill', /PAM enabled\. Kill mode/], ['dynamicHome', /WorkingDirectory=~ is not allowed/],
  ['pamPids', /^PAM is not supported under PrivatePIDs/], ['noTimer', /^Timer unit lacks value/], ['noPath', /^Path unit lacks path/], ['noListen', /^Unit has no Listen setting/], ['maxConnections', /^MaxConnection= setting too small/],
  ['acceptKind', /configured for accepting sockets, but/], ['acceptService', /^Explicit service configuration/],
  ['runtimeOneshot', /^RuntimeMaxSec= has no effect/], ['runtimeExtra', /RuntimeRandomizedExtraSec= setting, but no/], ['simplePost', /combination of Type=simple, ExecStartPost=/], ['stepsAlone', /RestartSteps= but no/],
  ['maxDelayAlone', /RestartMaxDelaySec= but no/], ['maxDelaySmall', /^RestartMaxDelaySec= has a value smaller/],
];
// About the computer that ran the program, or told again for the whole unit.
const OTHER = /bad unit file setting|configuration has fatal error|failed to load properly|has no name|Command .* is not executable|service .* not loaded|Binding to IPv6|Failed to load|not found|cannot be started|ordering cycle|Found dependency|Unable to break cycle/;

const seconds = (value) => (value === null || value === undefined ? null : timeText(value, 1e6));
const yes = (value) => (value ? 'yes' : 'no');
const BIG = '18446744073709551615';

/** The page's idea of the state, in the words the program uses. */
function state(unit) {
  const out = {};
  const set = (key, ...values) => { out[key] = values; };
  const fill = (value) => fillSpecifiers(value, { version: unit.version, name: unit.name, unit: unit.parts }).text;
  const size = (key) => { const value = text(unit, key); return value === null || value === 'infinity' ? BIG : String(toSize(value)); };
  set('Description', fill(text(unit, 'Description', '', 'Unit')) || unit.name);
  set('DropIn Path', ...unit.files.slice(1).map((file) => file.path));
  for (const key of ['Wants', 'Requires', 'BindsTo', 'PartOf', 'After', 'Before', 'Conflicts']) out[key] = unitList(unit, key);
  // a timer and a path are ordered before the unit they name
  if (['timer', 'path'].includes(unit.type)) {
    const target = text(unit, 'Unit') && fill(text(unit, 'Unit'));
    if (target && !out.Before.includes(target)) out.Before.push(target);
  }
  if (unit.type === 'service') {
    const type = serviceType(unit);
    const watchdog = span(unit, 'WatchdogSec', 0);
    const notify = ['notify', 'notify-reload'].includes(type) || (watchdog > 0 && watchdog !== Infinity);
    const access = text(unit, 'NotifyAccess', 'none');
    const longest = span(unit, 'RestartMaxDelaySec', Infinity);
    set('Type', type);
    set('Restart', text(unit, 'Restart', 'no'));
    set('RestartSec', seconds(Math.min(longest, span(unit, 'RestartSec', 100000))));
    set('RestartSteps', String(toNumber(text(unit, 'RestartSteps', '0'))));
    set('RestartMaxDelaySec', seconds(longest));
    set('User', ...(text(unit, 'User') ? [fill(text(unit, 'User'))] : flag(unit, 'DynamicUser') ? [unit.parts.prefix] : []));
    set('Environment', ...[...environmentOf(unit)].map(([name, value]) => `${name}=${value}`));
    set('KillMode', text(unit, 'KillMode', 'control-group'));
    set('NotifyAccess', notify && access === 'none' ? 'main' : access);
    set('RuntimeMaxSec', seconds(span(unit, 'RuntimeMaxSec', Infinity)));
    set('RemainAfterExit', yes(flag(unit, 'RemainAfterExit')));
    set('ProtectSystem', flag(unit, 'DynamicUser') ? 'strict' : text(unit, 'ProtectSystem', 'no'));
    set('UMask', text(unit, 'UMask', '0022').padStart(4, '0'));
    set('WorkingDirectory', text(unit, 'WorkingDirectory', '/').replace(/^-/, '').replace(/^~$/, '/'));
    set('MemoryHigh', size('MemoryHigh'));
    set('MemoryMax', size('MemoryMax'));
    if (text(unit, 'TasksMax')) set('TasksMax', text(unit, 'TasksMax'));
    set('CPUWeight', text(unit, 'CPUWeight') || BIG);
    set('OOMPolicy', text(unit, 'OOMPolicy', 'stop'));
    set('Command Line', ...['ExecCondition', 'ExecStartPre', 'ExecStart', 'ExecStartPost', 'ExecReload', 'ExecStop', 'ExecStopPost'].flatMap((key) => commandsOf(unit, key))
      .map((command) => command.argv.map((word) => (/[\s"'\\$`;&|<>*?()[\]{}~#!]/.test(word) || word === '' ? '?' : word)).join(' ')));
    const start = lastSpan(unit, 'TimeoutStartSec'), stop = lastSpan(unit, 'TimeoutStopSec');
    set('TimeoutStartSec', seconds(start === null ? (type === 'oneshot' ? Infinity : 9e7) : start));
    set('TimeoutStopSec', seconds(stop === null ? 9e7 : stop));
  } else if (unit.type === 'timer') {
    set('Persistent', yes(flag(unit, 'Persistent')));
    set('WakeSystem', yes(flag(unit, 'WakeSystem')));
    set('Accuracy', timeText(span(unit, 'AccuracySec', 6e7)));
    for (const key of ['OnCalendar', 'OnBootSec', 'OnUnitActiveSec', 'OnActiveSec', 'OnStartupSec', 'OnUnitInactiveSec']) out[key] = [];
    for (const entry of [...timerValues(unit)].reverse()) out[entry.key].push(entry.key === 'OnCalendar' ? calendarText(parseCalendar(entry.value, {}).spec) : timeText(toTime(entry.value)));
  } else if (unit.type === 'path') {
    set('MakeDirectory', yes(flag(unit, 'MakeDirectory')));
  }
  return out;
}
/** TimeoutSec= sets both; the last line that is about this one counts. */
function lastSpan(unit, key) {
  let found = null;
  for (const entry of unit.entries) if (entry.section === 'Service' && !entry.unread && (entry.key === key || entry.key === 'TimeoutSec') && entry.state === 'ok') found = entry.value === '' ? null : toTime(entry.value) || Infinity;
  return found;
}

export function compareUnits(corpus) {
  const wrong = [];
  const count = { units: 0, refused: 0, remarks: 0, values: 0 };
  for (const row of corpus.cases) {
    const files = Object.entries(row.files).map(([path, body]) => ({ path, start: 0, lines: body.split(/\r\n|\n/) }));
    for (const [names, want] of Object.entries(row.said)) {
      for (const version of names.split('+')) {
        const bad = (about, page, said) => wrong.push({ version, name: row.name, about, page, said, files: row.files });
        const unit = readUnit(files, row.name, version);
        count.units += 1;
        const page = new Set();
        for (const file of unit.files) for (const entry of file.lines) if (!entry.unread && ['skip', 'stop', 'note'].includes(entry.state) && !entry.quiet && !(entry.key === 'PAMName' && version !== '255')) page.add(`${file.path}:${entry.line}`);
        const read = unit.files.map((file) => file.path);
        const marked = new Set(Object.entries(want.lines).flatMap(([path, lines]) => lines.map((line) => `${path}:${line}`)));
        for (const place of new Set([...page, ...marked])) {
          const from = place.replace(/:\d+$/, '');
          if (!read.includes(from) || (unit.files[0].refused && from.endsWith(`/${unit.type}.d/${from.split('/').pop()}`))) continue; // service.d also counts for the other units the program loads
          count.remarks += 1;
          if (page.has(place) !== marked.has(place)) bad(`line ${place}`, page.has(place), marked.has(place));
        }
        const said = want.rest.filter((message) => !OTHER.test(message)).map((message) => REASONS.find(([, test]) => test.test(message))?.[0] || message);
        const mine = unit.files[0].refused ? [] : wholeUnit(unit).map((item) => item.code);
        if (version !== '255' && mine.includes('pamKill')) continue; // the other two programs were built without PAM
        if (JSON.stringify(mine) !== JSON.stringify(said)) bad('unit', mine, said);
        const gone = want.rest.some((message) => /bad unit file setting|failed to load properly/.test(message));
        if (gone) count.refused += 1;
        if (gone !== refused(unit)) bad('refused', refused(unit), gone);
        if (gone) continue;
        const ours = state(unit);
        for (const [key, values] of Object.entries(ours)) {
          const order = ['DropIn Path', 'Environment', 'Command Line', 'OnCalendar'].includes(key);
          let theirs = want.state[key] || [];
          if (key === 'Command Line') theirs = theirs.map((line) => splitShown(line));
          count.values += 1;
          const [a, b] = order ? [values, theirs] : [[...values].sort(), [...theirs].sort()];
          if (JSON.stringify(a) !== JSON.stringify(b)) bad(key, values, theirs);
        }
      }
    }
  }
  return { wrong, count };
}
/** The program quotes words with odd characters; those are only counted. */
function splitShown(line) {
  return (line.match(/\$'(?:\\.|[^'])*'|"(?:\\.|[^"])*"|'[^']*'|\S+/g) || []).map((word) => (/^(?:"|'|\$')/.test(word) || /[\\$]/.test(word) ? '?' : word)).join(' ');
}
