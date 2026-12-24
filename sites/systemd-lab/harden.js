// The hardening bench: five made-up services and one from a package, the sandbox settings that can be switched on for them,
// what somebody who has taken over the service could still do, and what stops working. The rules follow systemd.exec(5) and
// are compared with a real systemd that runs a test program under these settings (tests/sandbox.json).
import { readUnit, splitFiles } from './parse.js?v=e5c169374e';
import { callsIn, hasCapability, securityState } from './exposure.js?v=e5c169374e';

const service = (description, lines, unit = '') => `[Unit]\nDescription=${description}\nAfter=network.target\n${unit}\n[Service]\n${lines}\n`;
const daemon = 'Restart=on-failure\nRestartSec=2s\n\n[Install]\nWantedBy=multi-user.target';
const PHP_BEST = { account: 'off', write: 'all', state: 'off', caps: 'needed', users: 'off', calls: 'service', umask: 'off', nnp: 'off', tmp: 'off', memory: 'off', families: 'netlink', addresses: 'off', ipc: 'off' };

// `caps` are the capabilities the service needs, `needs` what has to keep working (see NEEDS). `data` is a folder that is
// there before the drop-in: `owner` is whose it is, `mode` what StateDirectory= should set (without StateDirectoryMode= it
// becomes 0755, also when it was 0700). `places` are other folders the program writes in; a dash in front means that it may be
// missing. `writer` is the account the work is handed to when that is not the one of the service. `job`: starting it runs the
// job. `reads`: the program and its files. `pool`: the other file the service is made of. `from`: where the unit is, when it
// comes with a package.
export const PROFILES = {
  web: {
    name: 'site', account: 'site', data: null, owner: null, mode: null, caps: [], ambient: [], needs: ['listenLocal'],
    text: service('Static web app', `ExecStart=/usr/local/bin/webserver --listen 127.0.0.1:8080 --root /srv/site\n${daemon}`),
    reads: ['/usr/local/bin/webserver', '/srv/site'],
    best: { account: 'dynamic', addresses: 'local', caps: 'none', ambient: 'off' },
  },
  api: {
    name: 'api', account: 'api', data: '/var/lib/api', owner: 'root', mode: '0700', caps: [], ambient: [], needs: ['listenLocal', 'database', 'outside', 'data', 'temp', 'memoryFigures', 'codeLibraries'],
    text: service('Python API', `WorkingDirectory=/opt/api\nExecStart=/opt/api/venv/bin/gunicorn --bind 127.0.0.1:8000 app:api\n${daemon}`),
    reads: ['/opt/api'],
    best: { account: 'dynamic', state: 'yes', addresses: 'off', caps: 'none', subset: 'off', memory: 'off' },
  },
  go: {
    name: 'shop', account: 'shop', data: '/var/lib/shop', owner: 'root', mode: '0700', caps: ['CAP_NET_BIND_SERVICE'], ambient: ['CAP_NET_BIND_SERVICE'], needs: ['listenAll', 'lowPort', 'data', 'temp'],
    text: service('Web shop in Go', `LoadCredential=cert.pem:/etc/ssl/shop/cert.pem\nLoadCredential=key.pem:/etc/ssl/private/shop.pem\nExecStart=/usr/local/bin/shop -listen :443 -cert %d/cert.pem -key %d/key.pem\n${daemon}`),
    reads: ['/usr/local/bin/shop'],
    best: { account: 'dynamic', state: 'yes', caps: 'needed', ambient: 'needed', users: 'off', addresses: 'off' },
  },
  backup: {
    name: 'backup-job', account: 'backup-job', job: true, data: '/var/lib/backup-job', owner: 'root', mode: '0700', caps: ['CAP_DAC_READ_SEARCH'], ambient: ['CAP_DAC_READ_SEARCH'], needs: ['readAll', 'data', 'temp', 'outside'],
    text: service('Nightly backup', 'Type=oneshot\nLoadCredential=ssh_key:/etc/backup-job/ssh_key\nLoadCredential=known_hosts:/etc/backup-job/known_hosts\nExecStart=/usr/local/bin/backup.sh', 'Wants=network-online.target\nAfter=network-online.target\n'),
    reads: ['/usr/local/bin/backup.sh'],
    best: { account: 'dynamic', state: 'yes', caps: 'needed', ambient: 'needed', home: 'read-only', users: 'off', addresses: 'off' },
  },
  php: {
    name: 'php-shop', account: 'www-data', data: '/var/lib/php-shop', owner: 'www-data', mode: '0750', writer: 'www-data', caps: ['CAP_SETUID', 'CAP_SETGID', 'CAP_CHOWN', 'CAP_KILL'], ambient: [],
    // uploads, sessions, the log of the main process, and the queue of the mail program (postdrop of Postfix, or Exim)
    places: ['/tmp', '/var/tmp', '/var/log', '-/var/lib/php/sessions', '-/var/spool/postfix/maildrop', '-/var/spool/exim4'],
    needs: ['notify', 'workers', 'database', 'workerData', 'uploads', 'sessions', 'logFile', 'sharedFiles', 'mail', 'dropFolder', 'jit'],
    text: service('PHP-FPM for the shop', `Type=notify\nExecStart=/usr/sbin/php-fpm8.4 --nodaemonize --fpm-config /etc/php/8.4/fpm/shop.conf\nRuntimeDirectory=php-shop\n${daemon}`),
    pool: { path: '/etc/php/8.4/fpm/shop.conf', text: '[global]\nerror_log = /var/log/php-shop.log\n\n[shop]\nuser = www-data\ngroup = www-data\nlisten = /run/php-shop/fpm.sock\nlisten.owner = www-data\nlisten.group = www-data\npm = dynamic\npm.max_children = 10\npm.start_servers = 2\npm.min_spare_servers = 1\npm.max_spare_servers = 3\n' },
    best: PHP_BEST,
  },
  // the unit php8.3-fpm of Ubuntu 24.04 with another version number. Its pid file and sockets are in /run/php, which belongs to www-data
  // and is shared by all versions of PHP, and a script links /run/php/php-fpm.sock to one of them by way of /etc/alternatives
  phppkg: {
    name: 'php8.4-fpm', from: '/usr/lib/systemd/system', account: 'www-data', data: null, owner: null, mode: null, writer: 'www-data', caps: ['CAP_SETUID', 'CAP_SETGID', 'CAP_CHOWN', 'CAP_KILL', 'CAP_DAC_OVERRIDE'], ambient: [],
    places: ['-/run/php', '-/etc/alternatives', '-/var/lib/dpkg/alternatives', '/tmp', '/var/tmp', '/var/log', '-/var/lib/php/sessions', '-/var/spool/postfix/maildrop', '-/var/spool/exim4'],
    needs: ['notify', 'workers', 'runFolder', 'socketLink', 'database', 'siteFolders', 'uploads', 'sessions', 'logFile', 'mail', 'dropFolder', 'jit'],
    text: '[Unit]\nDescription=The PHP 8.4 FastCGI Process Manager\nDocumentation=man:php-fpm8.4(8)\nAfter=network.target\n\n[Service]\nType=notify\nExecStart=/usr/sbin/php-fpm8.4 --nodaemonize --fpm-config /etc/php/8.4/fpm/php-fpm.conf\nExecStartPost=-/usr/lib/php/php-fpm-socket-helper install /run/php/php-fpm.sock /etc/php/8.4/fpm/pool.d/www.conf 84\nExecStopPost=-/usr/lib/php/php-fpm-socket-helper remove /run/php/php-fpm.sock /etc/php/8.4/fpm/pool.d/www.conf 84\nExecReload=/bin/kill -USR2 $MAINPID\n\n[Install]\nWantedBy=multi-user.target\n',
    best: { ...PHP_BEST, system: 'full' },
  },
};
export const PROFILE_IDS = Object.keys(PROFILES);

const yes = (key) => [['yes', () => [`${key}=yes`]]];
// These settings are lists: a line adds to what the unit has already. An empty line first makes the result the same as here.
const list = (key, ...values) => [`${key}=`, ...values.map((value) => `${key}=${value}`)];
/** Every switch: id, group, and the choices next to "off" with the lines they write. */
export const SWITCHES = [
  ['account', 'account', [['user', (p) => [`User=${p.account}`]], ['dynamic', () => ['DynamicUser=yes']]]],
  ['nnp', 'account', yes('NoNewPrivileges')],
  ['caps', 'account', [['needed', (p) => list('CapabilityBoundingSet', p.caps.join(' '))], ['none', () => list('CapabilityBoundingSet')]]],
  ['ambient', 'account', [['needed', (p) => list('AmbientCapabilities', p.ambient.join(' '))]]],
  ['system', 'files', [['yes', () => ['ProtectSystem=yes']], ['full', () => ['ProtectSystem=full']], ['strict', () => ['ProtectSystem=strict']]]],
  ['home', 'files', [['read-only', () => ['ProtectHome=read-only']], ['tmpfs', () => ['ProtectHome=tmpfs']], ['yes', () => ['ProtectHome=yes']]]],
  ['tmp', 'files', yes('PrivateTmp')],
  ['write', 'files', [['yes', (p) => [`ReadWritePaths=${p.data}`]], ['all', (p) => [...(p.data ? [`ReadWritePaths=${p.data}`] : []), `ReadWritePaths=${p.places.join(' ')}`]]]],
  ['state', 'files', [['yes', (p) => [`StateDirectory=${p.name}`, `StateDirectoryMode=${p.mode}`]]]],
  ['umask', 'files', [['yes', () => ['UMask=0077']]]],
  ['suid', 'files', yes('RestrictSUIDSGID')],
  ['devices', 'kernel', yes('PrivateDevices')],
  ['tunables', 'kernel', yes('ProtectKernelTunables')],
  ['modules', 'kernel', yes('ProtectKernelModules')],
  ['logs', 'kernel', yes('ProtectKernelLogs')],
  ['cgroups', 'kernel', yes('ProtectControlGroups')],
  ['clock', 'kernel', yes('ProtectClock')],
  ['hostname', 'kernel', yes('ProtectHostname')],
  ['proc', 'process', [['yes', () => ['ProtectProc=invisible']]]],
  ['subset', 'process', [['yes', () => ['ProcSubset=pid']]]],
  ['users', 'process', yes('PrivateUsers')],
  ['namespaces', 'process', yes('RestrictNamespaces')],
  ['realtime', 'process', yes('RestrictRealtime')],
  ['personality', 'process', yes('LockPersonality')],
  ['ipc', 'process', yes('RemoveIPC')],
  ['memory', 'process', yes('MemoryDenyWriteExecute')],
  ['calls', 'process', [
    // @system-service holds io_uring, and what is asked for through it passes no filter
    ['service', () => [...list('SystemCallFilter', '@system-service', '~io_uring_setup'), 'SystemCallErrorNumber=EPERM']],
    ['strict', () => [...list('SystemCallFilter', '@system-service', '~@privileged @resources io_uring_setup'), 'SystemCallErrorNumber=EPERM']],
  ]],
  ['archs', 'process', [['yes', () => list('SystemCallArchitectures', 'native')]]],
  ['families', 'network', [
    ['netlink', () => list('RestrictAddressFamilies', 'AF_UNIX AF_INET AF_INET6 AF_NETLINK')],
    ['usual', () => list('RestrictAddressFamilies', 'AF_UNIX AF_INET AF_INET6')],
    ['ip', () => list('RestrictAddressFamilies', 'AF_INET AF_INET6')],
    ['unix', () => list('RestrictAddressFamilies', 'AF_UNIX')],
  ]],
  ['addresses', 'network', [['local', () => [...list('IPAddressDeny', 'any'), ...list('IPAddressAllow', 'localhost')]], ['none', () => [...list('IPAddressDeny', 'any'), ...list('IPAddressAllow')]]]],
  ['network', 'network', yes('PrivateNetwork')],
].map(([id, group, choices]) => ({ id, group, choices: choices.map(([name, lines]) => ({ name, lines })) }));
export const GROUPS = ['account', 'files', 'kernel', 'process', 'network'];

/** The choices of a switch that make sense for a profile, "off" first. */
export function choicesOf(item, profile) {
  const p = PROFILES[profile];
  if (item.id === 'caps') return p.caps.length ? ['off', 'needed', 'none'] : ['off', 'none'];
  if (item.id === 'ambient') return p.ambient.length ? ['off', 'needed'] : ['off'];
  if (item.id === 'write') return ['off', ...(p.data ? ['yes'] : []), ...(p.places ? ['all'] : [])];
  if (item.id === 'state') return p.data ? ['off', 'yes'] : ['off'];
  return ['off', ...item.choices.map(({ name }) => name)];
}
const fill = (profile, pick) => Object.fromEntries(SWITCHES.map((item) => {
  const choices = choicesOf(item, profile);
  const wanted = pick(item, choices);
  return [item.id, choices.includes(wanted) ? wanted : 'off'];
}));
export const allOff = (profile) => fill(profile, () => 'off');
/** As much as this profile takes without anything breaking. */
export function recommended(profile) {
  const { best } = PROFILES[profile];
  return fill(profile, ({ id }, choices) => best[id] ?? ({ system: 'strict', home: 'yes', calls: 'strict', families: 'usual', network: 'off', write: 'off', tmp: 'yes' }[id] ?? choices.at(-1)));
}
export const everything = (profile) => fill(profile, ({ id }, choices) => (id === 'write' ? 'off' : choices.at(-1)));
/** Choices from outside: only known ones are kept. */
export const cleanChoices = (profile, given) => fill(profile, ({ id }, choices) => (choices.includes(given?.[id]) ? given[id] : 'off'));

/** The lines a switch writes for a choice. */
export const linesOf = (profile, item, choice) => (choice === 'off' ? [] : item.choices.find(({ name }) => name === choice).lines(PROFILES[profile]));
export const dropinLines = (profile, choices) => SWITCHES.flatMap((item) => linesOf(profile, item, choices[item.id]));
export const dropinText = (profile, choices) => { const lines = dropinLines(profile, choices); return lines.length ? `[Service]\n${lines.join('\n')}\n` : ''; };
export const DROPIN = '50-hardening.conf';

/** The service with its drop-in, read by the same parser as pasted units. */
export function readProfile(profile, choices, version) {
  const { name, text } = PROFILES[profile];
  const extra = dropinText(profile, choices);
  const files = splitFiles(`# /etc/systemd/system/${name}.service\n${text}${extra ? `\n# /etc/systemd/system/${name}.service.d/${DROPIN}\n${extra}` : ''}`, `${name}.service`);
  return readUnit(files, `${name}.service`, version);
}

/** What the rules below need to know, worked out from the unit. */
export function sandboxOf(unit) {
  const s = securityState(unit);
  const held = s.root ? s.bounding : s.ambient & s.bounding;
  const can = (name) => hasCapability(held, name);
  const left = ({ allow, names }) => (name) => names.has(name) === allow;
  const call = left(s.calls), family = left(s.families);
  // RestrictAddressFamilies= looks at socket() of 64-bit programs only. A 32-bit call goes past it, and so does io_uring on a kernel before 7.0
  const ring = call('io_uring_setup') && call('io_uring_enter');
  const call32 = (!s.archs.size || s.archs.has('x86')) && (call('socketcall') || call('socket'));
  const around = [...(call32 ? ['call32'] : []), ...(ring ? ['ring'] : [])];
  /** Whether a socket of one of these families can be made: "open", "part" when only by a way round, or "closed". */
  const socket = (...names) => (names.some(family) ? 'open' : around.length ? 'part' : 'closed');
  // systemd adds NoNewPrivileges=yes by itself only when the filter leaves no way to give up rights later
  const nnp = s.on.NoNewPrivileges || (!s.root && !['capget', 'capset', 'prctl'].every(call));
  return { ...s, held, can, nnp, call, family, ring, around, socket, host: (name) => can(name) && !s.on.PrivateUsers, version: unit.version, unit, path: writablePaths(unit) };
}
const writablePaths = (unit) => unit.entries.filter((entry) => ['ReadWritePaths', 'StateDirectory'].includes(entry.key) && entry.value)
  .flatMap(({ key, value }) => value.split(' ').map((word) => (key === 'StateDirectory' ? `/var/lib/${word}` : word.replace(/^[-+]*/, ''))));
/** Up to 257, ProtectSystem=strict passes over /run when one of these gives the service mounts of its own for /proc and /sys (apivfs_table in namespace.c). */
const runStaysOpen = (s) => ['255', '257'].includes(s.version) && (s.on.ProtectControlGroups || s.on.ProtectKernelTunables || s.proc !== 'default' || s.subset === 'pid');
/** Whether the settings leave a folder below /etc, /run, /var or /tmp writable. File rights come on top of that. */
const writableAt = (s, path) => (path.startsWith('/run/') && runStaysOpen(s)) || (s.system !== 'strict' && !(s.system === 'full' && path.startsWith('/etc/'))) || (s.on.PrivateTmp && ['/tmp', '/var/tmp'].includes(path)) || s.path.some((open) => path === open || path.startsWith(`${open}/`));

/** Root with CAP_SYS_ADMIN can take its read-only and hidden places away again. */
const canMount = (s) => s.can('CAP_SYS_ADMIN') && !s.on.PrivateUsers && s.call('mount');
const undo = (s) => (canMount(s) ? ['part', 'mount'] : 'closed');
/** IPAddressDeny= and the list of devices belong to the cgroup of the service. Root can move to another one. */
const leavesGroup = (s) => s.root && (!s.on.ProtectControlGroups || canMount(s));
const inetOf = (s) => (s.on.PrivateNetwork ? 'closed' : s.socket('AF_INET', 'AF_INET6'));
const partly = (...ways) => (ways.length ? ['part', ...ways] : 'closed');
/** Opens a file or a folder by its number, wherever it is on a disk the service can see some part of. */
const byHandle = (s) => s.host('CAP_DAC_READ_SEARCH') && s.call('open_by_handle_at');
/** Whether a folder on a disk is left writable: one that is named, or a /tmp of its own. That of a temporary user is in memory from version 257. */
const writesOnDisk = (s) => s.path.length > 0 || (s.on.PrivateTmp && (!s.dynamic || s.version === '255' || s.unit.entries.some(({ key }) => key === 'PrivateTmp')));
const viaSocket = (s, state) => (state === 'part' ? partly(...s.around) : state);

/**
 * What somebody in control of the service could still do by itself. Each rule gives "open", "part" or "closed", and for
 * "part" the ways round (see WAYS). `shut` names the settings that close it.
 */
export const REACH = [
  // Root with CAP_SYS_ADMIN and mount() can make a read-only mount writable again
  ['root', ['User=', 'DynamicUser=', 'CapabilityBoundingSet='], (s) => (!s.root ? (s.held ? 'part' : 'closed') : s.on.PrivateUsers || !s.can('CAP_SYS_ADMIN') ? 'part' : 'open')],
  // systemd takes orders from user 0 over a socket, with or without capabilities
  ['ask', ['User=', 'DynamicUser=', 'RestrictAddressFamilies='], (s) => (s.root ? viaSocket(s, s.socket('AF_UNIX')) : 'closed')],
  ['gain', ['NoNewPrivileges='], (s) => (s.root || !s.nnp ? 'open' : 'closed')],
  ['system', ['User=', 'DynamicUser=', 'ProtectSystem='], (s) => (!s.root ? 'closed' : s.system === 'no' ? 'open' : undo(s))],
  ['etc', ['User=', 'DynamicUser=', 'ProtectSystem=full', 'ProtectSystem=strict'], (s) => (!s.root ? 'closed' : ['no', 'yes'].includes(s.system) ? 'open' : undo(s))],
  ['files', ['ProtectSystem=strict'], (s) => (s.system !== 'strict' ? (s.root ? 'open' : 'part') : s.root ? undo(s) : partly(...(byHandle(s) && writesOnDisk(s) ? ['handle'] : [])))],
  ['homes', ['ProtectHome=yes', 'ProtectHome=tmpfs'], (s) => (['yes', 'tmpfs'].includes(s.home) ? (s.root ? undo(s) : 'closed') : !s.on.PrivateUsers && (s.can('CAP_DAC_OVERRIDE') || s.can('CAP_DAC_READ_SEARCH')) ? 'open' : 'part')],
  ['tmp', ['PrivateTmp='], (s) => (s.on.PrivateTmp ? (s.root ? undo(s) : 'closed') : 'open')],
  // a file made through io_uring gets the mode it asks for
  ['suid', ['RestrictSUIDSGID='], (s) => (s.on.RestrictSUIDSGID ? partly(...(s.ring ? ['ring'] : [])) : 'open')],
  ['disks', ['User=', 'DynamicUser=', 'PrivateDevices='], (s) => (s.policy === 'auto' && (s.root || s.can('CAP_DAC_READ_SEARCH') || s.can('CAP_DAC_OVERRIDE')) ? 'open' : 'closed')],
  ['module', ['User=', 'DynamicUser=', 'ProtectKernelModules='], (s) => (s.host('CAP_SYS_MODULE') && s.call('finit_module') ? 'open' : 'closed')],
  ['tunables', ['User=', 'DynamicUser=', 'ProtectKernelTunables='], (s) => (!s.root ? 'closed' : s.on.ProtectKernelTunables || s.subset === 'pid' ? undo(s) : 'open')],
  ['clock', ['User=', 'DynamicUser=', 'ProtectClock='], (s) => (s.host('CAP_SYS_TIME') && s.call('clock_settime') ? 'open' : 'closed')],
  // systemd tells anybody who asks over the message bus which processes a unit has, with their command lines
  ['see', ['ProtectProc=invisible'], (s) => (s.proc === 'default' || s.root ? 'open' : partly(...(s.socket('AF_UNIX') === 'open' ? ['bus'] : s.around)))],
  // no system call filter helps: the memory of a process is also a file in /proc
  ['trace', ['User=', 'DynamicUser=', 'CapabilityBoundingSet=', 'PrivateUsers='], (s) => (s.host('CAP_SYS_PTRACE') ? 'open' : s.dynamic || s.on.PrivateUsers ? 'closed' : 'part')],
  // clone() makes them as well, so a filter for unshare() does not count
  ['namespaces', ['RestrictNamespaces='], (s) => (s.namespaces.has('user') ? 'open' : 'closed')],
  ['memory', ['MemoryDenyWriteExecute='], (s) => (s.on.MemoryDenyWriteExecute ? 'part' : 'open')],
  ['calls', ['SystemCallFilter='], (s) => (s.calls.allow || s.calls.names.size ? 'part' : 'open')],
  ['outside', ['PrivateNetwork=', 'IPAddressDeny=any', 'RestrictAddressFamilies='], (s) => {
    const inet = inetOf(s);
    if (!s.addresses.denyAll) return viaSocket(s, inet);
    // IPAddressDeny= does not see packets that are put together by hand
    const raw = s.host('CAP_NET_RAW') && !s.on.PrivateNetwork ? s.socket('AF_PACKET') : 'closed';
    return partly(...new Set([...(raw !== 'closed' ? ['raw'] : []), ...(leavesGroup(s) && inet !== 'closed' ? ['cgroup'] : [])]));
  }],
  ['local', ['PrivateNetwork=', 'IPAddressDeny=any', 'RestrictAddressFamilies='], (s) => localReach(s)],
  ['sniff', ['User=', 'DynamicUser=', 'CapabilityBoundingSet=', 'RestrictAddressFamilies=', 'PrivateNetwork='], (s) => {
    if (!s.host('CAP_NET_RAW') || s.on.PrivateNetwork) return 'closed';
    if (s.family('AF_PACKET')) return 'open';
    // a raw IP socket sees what comes in to this computer
    return partly(...(inetOf(s) === 'open' && (!s.addresses.denyAll || s.addresses.allowLocal) ? ['rawIp'] : []), ...s.around);
  }],
  ['own', [], () => 'open'],
].map(([id, shut, rule]) => ({ id, shut, rule: (s) => { const [state, ...ways] = [rule(s)].flat(); return { state, ways }; } }));
function localReach(s) {
  const cut = s.addresses.denyAll && !s.addresses.allowLocal;
  const inet = inetOf(s), sockets = s.socket('AF_UNIX');
  const ip = inet === 'open' && !cut;
  if (ip && sockets === 'open') return 'open';
  const ways = [...(sockets === 'part' || (inet === 'part' && !cut) ? s.around : []), ...(cut && inet !== 'closed' && leavesGroup(s) ? ['cgroup'] : [])];
  return ip || sockets === 'open' ? ['part', ...ways] : partly(...ways);
}
const ruleOf = (id) => REACH.find((item) => item.id === id).rule;

/** What a program outside the sandbox can do as an ordinary account: every row was tried from there. It may use setuid programs, and ask for a systemd of its own. */
const AS_ACCOUNT = ['ask', 'gain', 'files', 'homes', 'tmp', 'suid', 'see', 'trace', 'namespaces', 'memory', 'calls', 'outside', 'local'];
/**
 * The ways out of a sandbox as a whole: through a program that runs outside it. `rows` are the rows they open, all of them
 * when it is null: then it runs as root. tests/ways-table.mjs has every row and way, and tells what was tried for real and what is
 * worked out from that.
 */
export const WAYS = [
  ['ask', null, (s) => ruleOf('ask')(s).state !== 'closed'],
  // the root folder and the memory of every other process, also those of systemd itself
  ['processes', null, (s) => s.host('CAP_SYS_PTRACE')],
  // the kernel starts the program that kernel.core_pattern names as root, outside every sandbox
  ['tunables', null, (s) => ruleOf('tunables')(s).state !== 'closed'],
  ['module', null, (s) => ruleOf('module')(s).state !== 'closed'],
  ['disks', null, (s) => s.root && ruleOf('disks')(s).state !== 'closed'],
  // a cron job, a unit in /run, or a file in /etc: root starts it outside the sandbox
  ['plant', null, (s) => s.root && (s.system !== 'strict' || canMount(s) || runStaysOpen(s) || s.path.some((path) => path.startsWith('/etc/')))],
  // becomes another user, and goes on in a process of that user
  ['users', AS_ACCOUNT, (s) => s.host('CAP_SETUID') && s.host('CAP_SETGID') && s.call('setuid')],
  // root without any special power can still enter a process of root that has no more than itself. /etc is open there, so a cron job does the rest
  ['same', null, (s) => s.root && !s.on.PrivateUsers],
  ['handle', ['homes', 'tmp'], byHandle],
  ['disk', ['homes', 'tmp'], (s) => !s.root && ruleOf('disks')(s).state !== 'closed'],
  // the account asks logind for a systemd of its own, which starts what it is told to outside the sandbox. A temporary user is refused
  // by the PAM settings of the distribution, not by systemd
  ['linger', AS_ACCOUNT, (s) => !s.root && !s.dynamic && canLinger(s)],
  // crontab and at are setgid and setuid programs: cron or atd starts the job outside the sandbox
  ['crontab', AS_ACCOUNT, (s) => !s.root && !s.nnp && !s.on.PrivateUsers && writableAt(s, '/var/spool/cron/crontabs')],
].map(([id, rows, open]) => ({ id, rows, open }));

/** Whether a fixed account reaches logind and the systemd it gets: the socket files of both, the second one through /proc when /run/user is hidden. */
export function canLinger(s) { return s.socket('AF_UNIX') !== 'closed' && !(s.on.PrivateUsers && ['yes', 'tmpfs'].includes(s.home)); }

/** `direct` is what the service can do by itself, `ways` how it gets round what looks closed. */
export function reachOf(s) {
  const wide = WAYS.filter(({ open }) => open(s));
  return REACH.map(({ id, shut, rule }) => {
    const { state: direct, ways } = rule(s);
    // a way that starts with the row itself is not a way round it
    const all = direct === 'open' ? ways : [...ways, ...wide.filter((way) => way.id !== id && (!way.rows || way.rows.includes(id))).map((way) => way.id)];
    return { id, shut, direct, ways: all, state: direct === 'closed' && all.length ? 'part' : direct };
  });
}
/** Number of x86-64 system calls that are left, and of all of them. */
export function callsLeft(s, all) {
  const { allow, names } = s.calls;
  const total = all.length;
  return { left: all.filter((name) => names.has(name) === allow).length, total };
}

/**
 * The data folder once the service has started, when it was there before: whose it is and which mode it has. "dynamic" is
 * the temporary user. A mode of null is the one it had. StateDirectory= gives every file away, to root when there is no
 * User=; without it nothing changes. Compared with the real folders in tests/sandbox.json.
 */
export function folderAfter(s, p) {
  if (!hasState(s)) return { owner: p.owner, mode: null, moved: false };
  const mode = s.unit.entries.filter((entry) => entry.key === 'StateDirectoryMode' && entry.value).at(-1)?.value ?? '0755';
  return { owner: s.dynamic ? 'dynamic' : s.user || 'root', mode, moved: s.dynamic };
}
/** What the steps have to take care of: see dropinSteps() in commands.js. */
export function stepParts({ name, account, data, job, mode, owner, writer, reads }, choices, after, sandbox) {
  const taken = choices.state === 'yes', user = choices.account === 'user' ? account : null;
  return {
    account: user, dynamic: choices.account === 'dynamic' ? name : null, job,
    works: user || (choices.account === 'off' && writer) || null,
    linger: (choices.account !== 'off' || Boolean(writer)) && canLinger(sandbox),
    reads: (choices.account !== 'off' && reads) || null,
    rootHome: choices.account !== 'off' || ['yes', 'tmpfs'].includes(choices.home),
    data: taken ? (after.moved ? 'private' : 'owner') : null,
    folder: data && !taken && ['yes', 'all'].includes(choices.write) ? { owner: owner === 'root' && user ? user : owner, mode } : null,
  };
}
/** Whether the one who writes the data still can: the folder has to be writable in the sandbox and belong to the writer. */
function writes(s, p) {
  const open = writableAt(s, p.data);
  const writer = s.dynamic ? 'dynamic' : s.root ? p.writer || 'root' : s.user;
  return open && (writer === 'root' || writer === folderAfter(s, p).owner);
}
const inet = (s) => (s.family('AF_INET') || s.family('AF_INET6')) && !s.on.PrivateNetwork;
/** What a profile needs. True when it still works, "maybe" when it depends on the program. */
export const NEEDS = {
  listenLocal: (s) => inet(s) && (!s.addresses.denyAll || s.addresses.allowLocal),
  listenAll: (s) => inet(s) && !s.addresses.denyAll,
  lowPort: (s) => s.host('CAP_NET_BIND_SERVICE'),
  // Gunicorn, large uploads in Go and shell scripts make files in /tmp
  temp: (s) => writableAt(s, '/tmp') && writableAt(s, '/var/tmp'),
  uploads: (s) => writableAt(s, '/tmp'),
  sessions: (s) => writableAt(s, '/var/lib/php/sessions'),
  logFile: (s) => writableAt(s, '/var/log'),
  // /run/php belongs to www-data: without CAP_DAC_OVERRIDE root is one of the others there
  runFolder: (s, p) => writableAt(s, '/run/php') && (s.root ? s.host('CAP_DAC_OVERRIDE') : s.user === p.writer),
  socketLink: (s) => ['/run/php', '/etc/alternatives', '/var/lib/dpkg/alternatives', '/var/log'].every((path) => writableAt(s, path)) && s.root && s.host('CAP_DAC_OVERRIDE'),
  siteFolders: (s) => writableAt(s, '/var/www'),
  database: (s) => s.family('AF_UNIX'),
  notify: (s) => s.family('AF_UNIX'),
  outside: (s) => inet(s) && !s.addresses.denyAll,
  data: writes,
  workerData: writes,
  readAll: (s) => !['yes', 'tmpfs'].includes(s.home) && !s.on.PrivateUsers && (s.can('CAP_DAC_READ_SEARCH') || s.can('CAP_DAC_OVERRIDE')),
  workers: (s) => s.root && !s.on.PrivateUsers && ['CAP_SETUID', 'CAP_SETGID', 'CAP_CHOWN', 'CAP_KILL'].every((name) => s.can(name)) && [...callsIn('setuid', s.version), 'chown'].every((name) => s.call(name)),
  // the web server runs as the owner the folder had
  sharedFiles: (s, p) => !(s.umask & 0o004) && folderAfter(s, p).owner === p.owner,
  // the mail program is setgid, writes in its queue, and that of Postfix first asks netlink for the addresses of the computer
  mail: (s) => !s.nnp && !s.on.PrivateUsers && s.family('AF_NETLINK') && writableAt(s, '/var/spool/postfix/maildrop'),
  dropFolder: (s) => !s.on.PrivateTmp,
  jit: (s) => !s.on.MemoryDenyWriteExecute,
  memoryFigures: (s) => s.subset !== 'pid',
  codeLibraries: (s) => (s.on.MemoryDenyWriteExecute ? 'maybe' : true),
};
function hasState(s) { return s.unit.entries.some((entry) => entry.key === 'StateDirectory' && entry.value); }

/**
 * What stops working, and because of which switches: those that give the answer back when they are turned off. When no
 * single one does, those that are enough on their own to cause it.
 */
export function breaksOf(profile, choices, version) {
  const p = PROFILES[profile];
  const cache = new Map();
  const state = (picked) => {
    const key = JSON.stringify(picked);
    if (!cache.has(key)) cache.set(key, sandboxOf(readProfile(profile, picked, version)));
    return cache.get(key);
  };
  const now = state(choices);
  const on = SWITCHES.filter(({ id }) => choices[id] !== 'off').map(({ id }) => id);
  const out = [];
  for (const id of p.needs) {
    const answer = NEEDS[id](now, p);
    if (answer === true) continue;
    let because = on.filter((name) => NEEDS[id](state({ ...choices, [name]: 'off' }), p) === true);
    if (!because.length) because = on.filter((name) => NEEDS[id](state({ ...allOff(profile), [name]: choices[name] }), p) !== true);
    out.push({ id, level: answer === 'maybe' ? 'maybe' : 'breaks', because });
  }
  return out;
}
