// Findings about one unit. `from: 'systemd'` is what systemd itself says or does with it (compared with
// `systemd-analyze verify`); `from: 'advice'` is this page's own advice, which systemd does not give.
import { directive, groupValues, kindIn, lastValue, valuesOf, READ_TYPES } from './parse.js?v=e5c169374e';
import { capabilityNumber, envName, ENV_OPTIONS, fillSpecifiers, readCommands } from './values.js?v=e5c169374e';
import { nextRuns, parseCalendar } from './calendar.js?v=e5c169374e';
import { secretInCredential, secretInVariable, secretInWords, shellWords } from './secrets.js?v=e5c169374e';
import { toBool, toNumber, toTime, unitName, Unreadable, words } from './words.js?v=e5c169374e';

const own = (unit) => READ_TYPES[unit.type];
export const text = (unit, key, fallback = null, section = own(unit)) => {
  const entry = lastValue(unit, section, key);
  return entry ? entry.value : fallback;
};
export const flag = (unit, key, fallback = false, section = own(unit)) => {
  const value = text(unit, key, null, section);
  return value === null ? fallback : toBool(value);
};
export const span = (unit, key, fallback, section = own(unit)) => {
  const value = text(unit, key, null, section);
  return value === null ? fallback : toTime(value);
};
const linesOf = (entries) => entries.map((entry) => ({ file: entry.file, line: entry.line }));
const lineOf = (unit, key, section = own(unit)) => linesOf([lastValue(unit, section, key)].filter(Boolean));

/** All commands of one Exec setting: [{ entry, ...command }]. */
export function commandsOf(unit, key) {
  const out = [];
  for (const entry of valuesOf(unit, own(unit), key).kept) {
    let commands = [];
    try {
      commands = readCommands(entry.value, { version: unit.version, name: unit.name, unit: unit.parts }).commands;
    } catch (error) {
      if (!(error instanceof Unreadable)) throw error;
      commands = error.commands;
    }
    for (const command of commands) out.push({ entry, ...command });
  }
  return out;
}

const hasCredentials = (unit) => ['LoadCredential', 'LoadCredentialEncrypted', 'SetCredential', 'SetCredentialEncrypted', 'ImportCredential']
  .some((key) => valuesOf(unit, own(unit), key).kept.length > 0);

/** The type systemd uses, also when Type= is missing. */
export function serviceType(unit) {
  const given = text(unit, 'Type');
  if (given) return given;
  if (text(unit, 'BusName')) return 'dbus';
  if (unit.version !== '255' && hasCredentials(unit)) return 'exec';
  return commandsOf(unit, 'ExecStart').length ? 'simple' : 'oneshot';
}

/** What systemd says about the unit as a whole after reading it. */
export function wholeUnit(unit) {
  const out = [];
  const stop = (code, args = [], at = []) => out.push({ from: 'systemd', state: 'stop', code, args, at });
  const note = (code, args = [], at = []) => out.push({ from: 'systemd', state: 'note', code, args, at });
  const done = () => out;
  if (unit.type === 'service') {
    const type = serviceType(unit);
    const start = commandsOf(unit, 'ExecStart');
    const home = text(unit, 'WorkingDirectory');
    const pam = () => text(unit, 'PAMName') && !['control-group', 'mixed'].includes(text(unit, 'KillMode', 'control-group'));
    if (unit.version !== '255') {
      if (flag(unit, 'DynamicUser') && home && home.replace(/^-/, '') === '~') return stop('dynamicHome', [], lineOf(unit, 'WorkingDirectory')), done();
      if (pam()) return stop('pamKill', [], lineOf(unit, 'KillMode')), done();
    }
    const action = text(unit, 'SuccessAction', 'none', 'Unit') !== 'none';
    if (!start.length && !commandsOf(unit, 'ExecStop').length && !action) return stop('noExec'), done();
    if (type !== 'oneshot' && !start.length) return stop('noStart', [type]), done();
    if (!flag(unit, 'RemainAfterExit') && !start.length && !action) return stop('noStartNoRemain'), done();
    if (type !== 'oneshot' && start.length > 1) return stop('manyStart', [type], linesOf(start.map((command) => command.entry))), done();
    if (type === 'oneshot' && ['always', 'on-success'].includes(text(unit, 'Restart'))) return stop('oneshotRestart', [text(unit, 'Restart')], lineOf(unit, 'Restart')), done();
    if (unit.version === '255' && type === 'oneshot' && valuesOf(unit, 'Service', 'RestartForceExitStatus').kept.length) return stop('oneshotForce', [], lineOf(unit, 'RestartForceExitStatus')), done();
    if (type === 'oneshot' && text(unit, 'ExitType') === 'cgroup') return stop('oneshotExit', [], lineOf(unit, 'ExitType')), done();
    if (type === 'dbus' && !text(unit, 'BusName')) return stop('dbusName', [], lineOf(unit, 'Type')), done();
    if (type === 'forking' && toBool(text(unit, 'PrivatePIDs', 'no'))) return stop('forkingPids', [], lineOf(unit, 'PrivatePIDs')), done();
    if (unit.version === '255' && pam()) return stop('pamKill', [], lineOf(unit, 'KillMode')), done();
    const most = span(unit, 'RuntimeMaxSec', Infinity);
    if (most !== Infinity && type === 'oneshot') note('runtimeOneshot', [], lineOf(unit, 'RuntimeMaxSec'));
    if (most === Infinity && span(unit, 'RuntimeRandomizedExtraSec', 0)) note('runtimeExtra', [], lineOf(unit, 'RuntimeRandomizedExtraSec'));
    if (unit.version !== '255' && type === 'simple' && commandsOf(unit, 'ExecStartPost').length && hasCredentials(unit)) note('simplePost', [], lineOf(unit, 'ExecStartPost'));
    const longest = span(unit, 'RestartMaxDelaySec', Infinity);
    const steps = toNumber(text(unit, 'RestartSteps', '0')) || 0;
    if (longest === Infinity && steps > 0) note('stepsAlone', [], lineOf(unit, 'RestartSteps'));
    if (longest !== Infinity && steps === 0) note('maxDelayAlone', [], lineOf(unit, 'RestartMaxDelaySec'));
    if (longest < span(unit, 'RestartSec', 100000)) note('maxDelaySmall', [], lineOf(unit, 'RestartMaxDelaySec'));
  } else if (unit.type === 'timer') {
    if (!timerValues(unit).length && !flag(unit, 'OnClockChange') && !flag(unit, 'OnTimezoneChange')) stop('noTimer');
  } else if (unit.type === 'path') {
    if (!groupValues(unit, 'Path', PATH_KEYS).length) stop('noPath');
  } else if (unit.type === 'socket') {
    const listeners = groupValues(unit, 'Socket', LISTEN);
    const accept = flag(unit, 'Accept');
    const most = toNumber(text(unit, 'MaxConnections', '64'));
    if (!listeners.length) return stop('noListen'), done();
    const few = () => stop('maxConnections', [], lineOf(unit, 'MaxConnections'));
    if (unit.version !== '255' && most <= 0) return few(), done();
    if (accept && listeners.some((entry) => !['ListenStream', 'ListenSequentialPacket'].includes(entry.key))) return stop('acceptKind', [], linesOf(listeners)), done();
    if (accept && most <= 0) return few(), done();
    if (accept && text(unit, 'Service')) return stop('acceptService', [], lineOf(unit, 'Service')), done();
  }
  return done();
}

export const LISTEN = ['ListenStream', 'ListenDatagram', 'ListenSequentialPacket', 'ListenFIFO', 'ListenSpecial', 'ListenNetlink', 'ListenMessageQueue', 'ListenUSBFunction'];
export const PATH_KEYS = ['PathExists', 'PathExistsGlob', 'PathChanged', 'PathModified', 'DirectoryNotEmpty'];
const TIMER_KEYS = ['OnActiveSec', 'OnBootSec', 'OnStartupSec', 'OnUnitActiveSec', 'OnUnitInactiveSec', 'OnCalendar'];
/** The values of a timer. An empty line of any of the six settings clears all of them. */
export const timerValues = (unit) => groupValues(unit, 'Timer', TIMER_KEYS);

// ---- advice

const SHELLS = ['sh', 'bash', 'dash', 'zsh', 'ksh', 'busybox', 'fish'];
const base = (path) => path.slice(path.lastIndexOf('/') + 1);
export const DEPENDENCIES = ['Requires', 'Requisite', 'BindsTo', 'Wants', 'Upholds'];

const list = (unit, key, section = 'Unit') => valuesOf(unit, section, key).kept.flatMap((entry) => {
  try { return words(entry.value).map((word) => ({ word, entry })); } catch { return []; }
});

/** Signs that only a shell understands, read from the raw words of a command. */
function shellSigns(command) {
  const found = [];
  for (const arg of command.argv.slice(command.flags.includes('@') ? 0 : 1)) {
    if (/^(?:\||\|\||&&|&|\d?>>?|<|\d?>&\d|&>)$/.test(arg) || /^\d?>>?[^=]/.test(arg)) found.push(arg);
    else if (/\$\(|`/.test(arg)) found.push(arg);
    else if (/^~\//.test(arg)) found.push(arg);
    else if (arg.includes('*') && arg.includes('/') && !arg.includes('=')) found.push(arg);
    else if (/;$/.test(arg) && arg.length > 1) found.push(arg);
  }
  return found;
}

/**
 * This page's advice for one unit. `others` are the names of the units in the same text, `triggers` the units
 * there that start this one.
 */
export function advice(unit, { others = [], triggers = [], now = Date.now(), zone = 'UTC' } = {}) {
  const out = [];
  const say = (level, code, args = [], at = []) => out.push({ from: 'advice', state: level, code, args, at });
  const has = (section, key) => valuesOf(unit, section, key).kept.length > 0;
  const old = new Set(); // lines that already have the remark "oldPlace"

  for (const entry of unit.entries) {
    if (entry.state === 'stop' || entry.own) continue;
    const at = linesOf([entry]);
    if (/\s#/.test(entry.value) && !entry.key.startsWith('Exec') && !['Description', 'Environment', 'Documentation'].includes(entry.key)) say('warn', 'inlineComment', [entry.key], at);
    if (entry.reader === 'unit_deps' && entry.value === '') say('warn', 'depsStay', [entry.key], at);
    if (entry.key === 'Slice' && entry.state === 'ok' && entry.value) {
      const name = fillSpecifiers(entry.value, { version: unit.version, name: unit.name, unit: unit.parts }).text.replace(/\.slice$/, '');
      if (name !== '-' && (/^-|-$|--/.test(name))) say('warn', 'badSlice', [`${name}.slice`], at);
    }
    if (['CapabilityBoundingSet', 'AmbientCapabilities'].includes(entry.key) && entry.section === own(unit) && entry.value.replace(/^~/, '').trim()) {
      const names = entry.value.replace(/^~/, '').trim().split(/\s+/);
      if (names.every((name) => capabilityNumber(name) < 0)) say('warn', 'noCapability', [entry.key], at);
    }
    if (entry.state !== 'skip' && entry.section === 'Service' && ['StartLimitInterval', 'StartLimitBurst', 'StartLimitAction', 'RebootArgument', 'FailureAction'].includes(entry.key)) { say('info', 'oldPlace', [entry.key], at); old.add(entry.line); }
    if (entry.state !== 'skip' && entry.reader && !directive(entry.section, entry.key).page && entry.code !== 'oldPlace' && !old.has(entry.line)) say('info', 'undocumented', [entry.key], at);
  }

  // order next to requirement
  const ordered = new Set([...list(unit, 'After'), ...list(unit, 'Before')].map(({ word }) => word));
  for (const key of ['Requires', 'BindsTo', 'Requisite', 'Wants']) {
    const missing = list(unit, key).filter(({ word }) => !ordered.has(word) && !(unit.type !== 'service' && word === `${unit.parts?.prefix}.service`));
    if (missing.length) say(key === 'Wants' ? 'info' : 'warn', 'needsAfter', [key, missing.map(({ word }) => word).join(' ')], linesOf([...new Set(missing.map(({ entry }) => entry))]));
  }
  const wanted = new Set(DEPENDENCIES.flatMap((key) => list(unit, key)).map(({ word }) => word));
  const online = list(unit, 'After').find(({ word }) => word === 'network-online.target');
  if (online && !wanted.has('network-online.target')) say('warn', 'onlineWants', [], linesOf([online.entry]));

  // [Install]
  const installs = ['WantedBy', 'RequiredBy', 'UpheldBy', 'Alias', 'Also'].some((key) => has('Install', key));
  const template = unit.parts && unit.parts.instance === '';
  if (!installs && !triggers.length) say(unit.type === 'service' && serviceType(unit) === 'oneshot' ? 'info' : 'warn', 'noInstall', [{ timer: 'timers.target', socket: 'sockets.target', path: 'paths.target' }[unit.type] || 'multi-user.target']);
  if (installs && triggers.length && unit.type === 'service') say('info', 'installAndTrigger', [triggers.join(' ')], linesOf(['WantedBy', 'RequiredBy'].flatMap((key) => valuesOf(unit, 'Install', key).kept)));
  for (const { word, entry } of list(unit, 'WantedBy', 'Install')) {
    if (!unitName(word)) say('warn', 'badInstall', [word], linesOf([entry]));
    else if (unit.type === 'timer' && word !== 'timers.target') say('info', 'timerTarget', [word], linesOf([entry]));
  }

  if (unit.type === 'service') serviceAdvice(unit, { say, has, triggers, template });
  if (unit.type === 'timer') timerAdvice(unit, { say, others, now, zone });
  if (unit.type === 'socket' && flag(unit, 'Accept') && others.length && !others.includes(`${unit.parts.prefix}@.service`)) say('warn', 'acceptTemplate', [`${unit.parts.prefix}@.service`], lineOf(unit, 'Accept'));
  if (['timer', 'socket', 'path'].includes(unit.type) && others.length > 1) {
    const target = text(unit, unit.type === 'socket' ? 'Service' : 'Unit') || `${unit.parts.prefix}${unit.parts.instance === null ? '' : `@${unit.parts.instance}`}.service`;
    if (!others.includes(target) && !(unit.type === 'socket' && flag(unit, 'Accept')) && !target.includes('%')) say('info', 'startsOther', [target]);
  }
  return out;
}

function serviceAdvice(unit, { say, has, triggers }) {
  const type = serviceType(unit);
  const start = commandsOf(unit, 'ExecStart');
  const all = ['ExecCondition', 'ExecStartPre', 'ExecStart', 'ExecStartPost', 'ExecReload', 'ExecStop', 'ExecStopPost'].flatMap((key) => commandsOf(unit, key));
  for (const command of all) {
    const at = linesOf([command.entry]);
    const shell = SHELLS.includes(base(command.path)) || command.flags.includes('|');
    const signs = shell ? [] : shellSigns(command);
    if (signs.length) say('warn', 'shellSigns', [signs.join('  ')], at);
    if (!shell) {
      const glued = command.args.find((arg) => /[^\s$]\$[A-Za-z_]|^\$[A-Za-z_]\w*[^\w]/.test(arg) && !/\$\{/.test(arg) && !command.flags.includes(':'));
      if (glued) say('warn', 'gluedVariable', [glued], at);
    }
    if (/\s/.test(command.path)) say('warn', 'pathSpace', [command.path], at);
    else if (!command.path.startsWith('/') && command.path) say('info', 'bareName', [command.path], at);
    if (/^[A-Za-z_]\w*=/.test(command.path)) say('warn', 'assignFirst', [command.path.split('=')[0]], at);
    const secret = secretInWords(command.argv);
    if (secret) say('warn', 'secretArgument', [secret], at);
    if (/^\/(?:home|root)\//.test(command.path)) say('info', 'homeProgram', [command.path], at);
  }

  for (const entry of valuesOf(unit, 'Service', 'Environment').kept) {
    let pairs = [];
    try { pairs = words(entry.value, ENV_OPTIONS); } catch { pairs = []; }
    for (const pair of pairs) {
      const cut = pair.indexOf('=');
      // the value itself is never repeated
      if (cut > 0 && envName(pair.slice(0, cut)) && secretInVariable(pair.slice(0, cut), pair.slice(cut + 1))) say('warn', 'secretEnvironment', [pair.slice(0, cut)], linesOf([entry]));
    }
  }
  for (const entry of valuesOf(unit, 'Service', 'SetCredential').kept) {
    const cut = entry.value.indexOf(':');
    if (cut > 0 && secretInCredential(entry.value.slice(0, cut), entry.value.slice(cut + 1))) say('warn', 'secretCredential', [entry.value.slice(0, cut)], linesOf([entry]));
  }
  for (const entry of valuesOf(unit, 'Service', 'StandardInputText').kept) if (secretInWords(shellWords(entry.value))) say('warn', 'secretInput', [], linesOf([entry]));

  const words0 = start.flatMap((command) => command.args);
  const detaches = words0.find((arg) => /^--(?:daemon|daemonize|detach|fork|background)$/.test(arg));
  const stays = words0.find((arg) => /^(?:--?foreground|--nodaemon|--no-daemon|--no-daemonize|-DFOREGROUND)$/.test(arg)) || (words0.join(' ').includes('daemon off') ? 'daemon off' : null);
  if (type === 'forking') {
    if (stays) say('warn', 'forkingStays', [stays], lineOf(unit, 'Type'));
    else if (!has('Service', 'PIDFile')) say('info', 'forkingPid', [], lineOf(unit, 'Type'));
  } else if (detaches && type !== 'oneshot') say('warn', 'detaches', [detaches, type], linesOf(start.map((command) => command.entry)));
  if (['notify', 'notify-reload'].includes(type)) {
    if (start.some((command) => SHELLS.includes(base(command.path))) && !['exec', 'all'].includes(text(unit, 'NotifyAccess', ''))) say('warn', 'notifyShell', [], lineOf(unit, 'Type'));
    else say('info', 'notifyNeeds', [type], lineOf(unit, 'Type'));
  }
  if (type === 'simple' && start.length) say('info', 'simpleStart', []);
  if (type === 'oneshot' && start.length && !triggers.length && !flag(unit, 'RemainAfterExit')) say('info', 'oneshotState', []);
  const watchdog = span(unit, 'WatchdogSec', 0);
  if (watchdog && !['notify', 'notify-reload'].includes(type)) say('info', 'watchdogNeeds', [], lineOf(unit, 'WatchdogSec'));

  // restart and the start limit
  const restart = text(unit, 'Restart', 'no');
  const pause = span(unit, 'RestartSec', 100000);
  const interval = span(unit, 'StartLimitIntervalSec', span(unit, 'StartLimitInterval', 10000000, 'Unit'), 'Unit');
  const burst = toNumber(text(unit, 'StartLimitBurst', '5', 'Unit')) ?? 5;
  if (restart === 'no' && type !== 'oneshot' && !triggers.length) say('info', 'noRestart', []);
  if (restart !== 'no' && type !== 'oneshot') {
    if (interval === 0 || burst === 0) say('info', 'limitOff', [], lineOf(unit, 'StartLimitIntervalSec', 'Unit'));
    else if (pause !== Infinity && pause * burst >= interval) say('info', 'limitNever', [burst, interval / 1e6, pause / 1e6], lineOf(unit, 'RestartSec'));
    else if (pause < 1000000) say('warn', 'limitFast', [burst, interval / 1e6, pause / 1e6], [...lineOf(unit, 'Restart'), ...lineOf(unit, 'RestartSec')]);
  }

  const user = text(unit, 'User');
  if (!flag(unit, 'DynamicUser') && (!user || ['root', '0'].includes(user))) say('info', 'runsAsRoot', []);
  folderAdvice(unit, user, { say, has });
  if (flag(unit, 'PermissionsStartOnly')) say('info', 'permissionsStart', [], lineOf(unit, 'PermissionsStartOnly'));
}

/**
 * StateDirectory= and its like take over a folder that is already there: owner, mode and every file in it. Taking the line
 * away does not give them back. Seen on 255, 257 and 263 (tests/steps-corpus.py). ConfigurationDirectory= leaves it alone.
 * RuntimeDirectory= takes its folder over as well, and removes it with everything in it when the service stops.
 */
const FOLDERS = { StateDirectory: '/var/lib', CacheDirectory: '/var/cache', LogsDirectory: '/var/log' };
function folderAdvice(unit, user, { say, has }) {
  const dynamic = flag(unit, 'DynamicUser');
  for (const [key, root] of Object.entries(FOLDERS)) {
    const named = list(unit, key, 'Service');
    if (!named.length) continue;
    const at = linesOf([...new Set(named.map(({ entry }) => entry))]);
    const paths = named.map(({ word }) => `${root}/${word.split(':')[0]}`).join(' ');
    // with DynamicUser= the folder above it, /var/lib/private, keeps the others out
    if (!dynamic && !has('Service', `${key}Mode`)) say(key === 'StateDirectory' ? 'warn' : 'info', 'folderOpen', [paths, key], at);
    if (dynamic) say('warn', 'folderMoves', [paths, `${root}/private`, `sudo ls -ld ${named.flatMap(({ word }) => [root, `${root}/private`].map((place) => `${place}/${word.split(':')[0]}`)).join(' ')}`], at);
    else say('warn', 'folderTaken', [paths, user || 'root', `ls -ld ${paths}`], at);
  }
  const run = list(unit, 'RuntimeDirectory', 'Service');
  if (run.length) {
    const paths = run.map(({ word }) => `/run/${word.split(':')[0]}`).join(' '), stays = text(unit, 'RuntimeDirectoryPreserve', 'no') === 'yes';
    say('warn', stays ? 'folderTaken' : 'folderRun', [paths, user || (dynamic ? unit.parts?.prefix : 'root'), `ls -ld ${paths}`], linesOf([...new Set(run.map(({ entry }) => entry))]));
  }
}

function timerAdvice(unit, { say, now, zone }) {
  const calendars = timerValues(unit).filter((entry) => entry.key === 'OnCalendar');
  for (const entry of calendars.slice(0, 100)) {
    const read = parseCalendar(entry.value, { zone, near: now / 1000 });
    if (!read.ok) continue;
    const { runs, end } = nextRuns(read.spec, now * 1000, 1, { zone, version: unit.version });
    if (!runs.length) say('warn', end === 'stuck' ? 'calendarStuck' : 'calendarNever', [entry.value], linesOf([entry]));
  }
  const persistent = flag(unit, 'Persistent');
  if (calendars.length && !persistent) say('info', 'notPersistent', []);
  if (persistent && !calendars.length) say('info', 'persistentNothing', [], lineOf(unit, 'Persistent'));
  if (timerValues(unit).some((entry) => ['OnUnitActiveSec', 'OnUnitInactiveSec'].includes(entry.key))
    && !timerValues(unit).some((entry) => !['OnUnitActiveSec', 'OnUnitInactiveSec'].includes(entry.key))) say('warn', 'needsFirst', [], linesOf(timerValues(unit)));
}

/** True when systemd does not load the unit at all. A line it cannot accept in a drop-in only ends that drop-in. */
export const refused = (unit) => unit.noMain || unit.files[0].refused || wholeUnit(unit).some((item) => item.state === 'stop');

/** Everything for one unit, worst first. */
export function findings(unit, options) {
  const lines = unit.files.flatMap((file) => file.lines.filter((entry) => ['stop', 'skip', 'note', 'open'].includes(entry.state))
    .map((entry) => ({ from: 'systemd', state: entry.state, code: entry.code, args: entry.args || [], quiet: entry.quiet, at: [{ file: entry.file, line: entry.line }], entry })));
  const readable = !unit.noMain && !unit.files[0].refused;
  const order = { stop: 0, skip: 1, warn: 2, note: 3, info: 4, open: 5 };
  return [...lines, ...(readable ? wholeUnit(unit) : []), ...(unit.noMain ? [] : advice(unit, options))].sort((a, b) => order[a.state] - order[b.state]);
}

export const readerOf = (section, key, version) => kindIn(directive(section, key), version);

/** The names of units a [Unit] setting adds up to, with specifiers filled in. */
export function unitList(unit, key, section = 'Unit') {
  const out = new Set();
  for (const entry of valuesOf(unit, section, key).kept) {
    let read = [];
    try { read = words(entry.value, { unquote: true }); } catch (error) { if (!(error instanceof Unreadable)) throw error; }
    for (const word of read) {
      let name = fillSpecifiers(word, { version: unit.version, name: unit.name, unit: unit.parts }).text;
      const parts = unitName(name);
      if (!parts) continue;
      if (parts.instance === '') name = `${parts.prefix}@${unit.parts.instance || unit.parts.prefix}.${parts.type}`;
      if (name !== unit.name) out.add(name);
    }
  }
  return [...out];
}

/** The environment systemd builds from the Environment= lines: a later value of the same name wins. */
export function environmentOf(unit) {
  const out = new Map();
  for (const entry of valuesOf(unit, own(unit), 'Environment').kept) {
    let read = [];
    try { read = words(entry.value, ENV_OPTIONS); } catch (error) { if (!(error instanceof Unreadable)) throw error; }
    for (const pair of read) {
      const text = fillSpecifiers(pair, { version: unit.version, name: unit.name, unit: unit.parts }).text;
      const cut = text.indexOf('=');
      if (cut > 0 && envName(text.slice(0, cut))) out.set(text.slice(0, cut), text.slice(cut + 1));
    }
  }
  return out;
}
