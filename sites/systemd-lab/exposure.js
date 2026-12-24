// The exposure table of `systemd-analyze security`, worked out from the unit text alone, as `--offline=true` does.
// Weights and rules are those of analyze-security.c (the same in 255, 257.13 and 263); the results are compared with
// the program itself in tests/security.json. System calls are those of x86-64.
import { groupValues, valuesOf } from './parse.js?v=e5c169374e';
import { flag, serviceType, span, text } from './check.js?v=e5c169374e';
import { NATIVE, SETS, CHANGES, FOREIGN } from './syscalls.js?v=e5c169374e';
import { capabilityNumber, familyName, fillSpecifiers, listOptions, parseAddress } from './values.js?v=e5c169374e';
import { tidyPath, toBool, toNumber, Unreadable, words } from './words.js?v=e5c169374e';

// name, weight, range, rule, what it is about, "d" when it does not count with DefaultDependencies=no
const TABLE = `
User=/DynamicUser= 2000 10 user - -
SupplementaryGroups= 200 1 groups - -
PrivateDevices= 1000 1 bool - -
PrivateMounts= 1000 1 bool - -
PrivateNetwork= 2500 1 bool - -
PrivateTmp= 1000 1 bool - d
PrivateUsers= 1000 1 bool - -
ProtectControlGroups= 1000 1 bool - -
ProtectKernelModules= 1000 1 bool - -
ProtectKernelTunables= 1000 1 bool - -
ProtectKernelLogs= 1000 1 bool - -
ProtectClock= 1000 1 bool - -
ProtectHome= 1000 10 home - d
ProtectHostname= 50 1 bool - -
ProtectSystem= 1000 10 system - d
RootDirectory=/RootImage= 200 1 root - d
LockPersonality= 100 1 bool - -
MemoryDenyWriteExecute= 100 1 bool - -
NoNewPrivileges= 1000 1 bool - -
CapabilityBoundingSet=~CAP_SYS_ADMIN 1500 1 cap SYS_ADMIN -
CapabilityBoundingSet=~CAP_SET(UID|GID|PCAP) 1500 1 cap SETUID+SETGID+SETPCAP -
CapabilityBoundingSet=~CAP_SYS_PTRACE 1500 1 cap SYS_PTRACE -
CapabilityBoundingSet=~CAP_SYS_TIME 1000 1 cap SYS_TIME -
CapabilityBoundingSet=~CAP_NET_ADMIN 1000 1 cap NET_ADMIN -
CapabilityBoundingSet=~CAP_SYS_RAWIO 1000 1 cap SYS_RAWIO -
CapabilityBoundingSet=~CAP_SYS_MODULE 1000 1 cap SYS_MODULE -
CapabilityBoundingSet=~CAP_AUDIT_* 500 1 cap AUDIT_CONTROL+AUDIT_READ+AUDIT_WRITE -
CapabilityBoundingSet=~CAP_SYSLOG 500 1 cap SYSLOG -
CapabilityBoundingSet=~CAP_SYS_(NICE|RESOURCE) 500 1 cap SYS_NICE+SYS_RESOURCE -
CapabilityBoundingSet=~CAP_MKNOD 500 1 cap MKNOD -
CapabilityBoundingSet=~CAP_(CHOWN|FSETID|SETFCAP) 1000 1 cap CHOWN+FSETID+SETFCAP -
CapabilityBoundingSet=~CAP_(DAC_*|FOWNER|IPC_OWNER) 1000 1 cap DAC_OVERRIDE+DAC_READ_SEARCH+FOWNER+IPC_OWNER -
CapabilityBoundingSet=~CAP_KILL 500 1 cap KILL -
CapabilityBoundingSet=~CAP_NET_(BIND_SERVICE|BROADCAST|RAW) 500 1 cap NET_BIND_SERVICE+NET_BROADCAST+NET_RAW -
CapabilityBoundingSet=~CAP_SYS_BOOT 100 1 cap SYS_BOOT -
CapabilityBoundingSet=~CAP_MAC_* 100 1 cap MAC_ADMIN+MAC_OVERRIDE -
CapabilityBoundingSet=~CAP_LINUX_IMMUTABLE 75 1 cap LINUX_IMMUTABLE -
CapabilityBoundingSet=~CAP_IPC_LOCK 50 1 cap IPC_LOCK -
CapabilityBoundingSet=~CAP_SYS_CHROOT 50 1 cap SYS_CHROOT -
CapabilityBoundingSet=~CAP_BLOCK_SUSPEND 25 1 cap BLOCK_SUSPEND -
CapabilityBoundingSet=~CAP_WAKE_ALARM 25 1 cap WAKE_ALARM -
CapabilityBoundingSet=~CAP_LEASE 25 1 cap LEASE -
CapabilityBoundingSet=~CAP_SYS_TTY_CONFIG 25 1 cap SYS_TTY_CONFIG -
CapabilityBoundingSet=~CAP_SYS_PACCT 25 1 cap SYS_PACCT -
CapabilityBoundingSet=~CAP_BPF 25 1 cap BPF -
UMask= 100 10 umask - -
KeyringMode= 1000 1 keyring - -
ProtectProc= 1000 3 proc - -
ProcSubset= 10 1 subset - -
NotifyAccess= 1000 1 notify - -
RemoveIPC= 100 1 ipc - -
Delegate= 100 1 delegate - -
RestrictRealtime= 500 1 bool - -
RestrictSUIDSGID= 1000 1 bool - -
RestrictNamespaces=~user 1500 1 ns user -
RestrictNamespaces=~mnt 500 1 ns mnt -
RestrictNamespaces=~ipc 500 1 ns ipc -
RestrictNamespaces=~pid 500 1 ns pid -
RestrictNamespaces=~cgroup 500 1 ns cgroup -
RestrictNamespaces=~net 500 1 ns net -
RestrictNamespaces=~uts 100 1 ns uts -
RestrictAddressFamilies=~AF_(INET|INET6) 1500 1 family inet -
RestrictAddressFamilies=~AF_UNIX 25 1 family unix -
RestrictAddressFamilies=~AF_NETLINK 200 1 family netlink -
RestrictAddressFamilies=~AF_PACKET 1000 1 family packet -
RestrictAddressFamilies=~… 1250 1 family other -
SystemCallArchitectures= 1000 10 archs - -
SystemCallFilter=~@swap 1000 10 calls swap -
SystemCallFilter=~@obsolete 250 10 calls obsolete -
SystemCallFilter=~@clock 1000 10 calls clock -
SystemCallFilter=~@cpu-emulation 250 10 calls cpu-emulation -
SystemCallFilter=~@debug 1000 10 calls debug -
SystemCallFilter=~@mount 1000 10 calls mount -
SystemCallFilter=~@module 1000 10 calls module -
SystemCallFilter=~@raw-io 1000 10 calls raw-io -
SystemCallFilter=~@reboot 1000 10 calls reboot -
SystemCallFilter=~@privileged 700 10 calls privileged -
SystemCallFilter=~@resources 700 10 calls resources -
IPAddressDeny= 1000 10 ip - -
DeviceAllow= 1000 10 device - -
AmbientCapabilities= 500 1 ambient - -
`;
/** The rows in the order of the program. `name` is what it prints. */
export const ROWS = TABLE.trim().split('\n').map((line) => {
  const [name, weight, range, rule, about, late] = line.split(' ');
  return { name, weight: Number(weight), range: Number(range), rule, about: about === '-' ? null : about, late: late === 'd', key: name.split('=')[0].split('/')[0] };
});

const NATIVE_CALLS = new Set(NATIVE.split(' '));
const KNOWN_CALLS = new Set([...NATIVE_CALLS, ...FOREIGN.split(' ')]);
// Calls libseccomp knows that are not in the group @known; @known also holds the group @obsolete.
const RETIRED = ('_sysctl afs_syscall create_module get_kernel_syms getpmsg nfsservctl putpmsg query_module security tuxcall uselib vserver '
  + 'bdflush break ftime gtty idle lock mpx prof profil stty ulimit').split(' ');
const RETIRED_255 = ['breakpoint', 'get_tls', 'set_tls', 'usr26', 'usr32'];
const known = (version) => [...callsIn('obsolete', version), ...KNOWN_CALLS].filter((name) => callsIn('obsolete', version).has(name) || (!RETIRED.includes(name) && !(version === '255' && RETIRED_255.includes(name))));

const setCache = new Map();
/** Names in a system call group of one version, groups inside it included. */
export function callsIn(group, version) {
  const key = `${version} ${group}`;
  if (!setCache.has(key)) {
    const out = new Set();
    let list = (SETS[group] || '').split(' ').filter(Boolean);
    for (const change of (CHANGES[version]?.[group] || '').split(' ').filter(Boolean)) {
      if (change[0] === '-') list = list.filter((name) => name !== change.slice(1));
      else list.push(change.slice(1));
    }
    for (const name of list) {
      if (name[0] === '@') for (const inner of callsIn(name.slice(1), version)) out.add(inner);
      else out.add(name);
    }
    setCache.set(key, out);
  }
  return setCache.get(key);
}

const SECTION = { service: 'Service', socket: 'Socket' };
/** Every line of one setting that counts, also the empty ones, in reading order. */
const lines = (unit, key, every = false) => unit.entries.filter((entry) => entry.section === SECTION[unit.type] && entry.key === key && !entry.unread && entry.reader
  && (every || ['ok', 'note', 'open'].includes(entry.state) || entry.partial));
const safeWords = (value, options) => {
  try { return words(value, options); } catch (error) { if (error instanceof Unreadable) return []; throw error; }
};

const ALL = (1n << 64n) - 1n;
const KNOWN = (1n << 41n) - 1n;
/** A capability set as systemd builds it from several lines. */
export function capabilitySet(unit, key) {
  const start = key === 'CapabilityBoundingSet' ? ALL : 0n;
  let set = start;
  // a line with only unknown names is read like an empty one: nothing is left
  for (const { value } of lines(unit, key, true)) {
    const deny = value.startsWith('~');
    let sum = 0n;
    for (const word of safeWords(deny ? value.slice(1) : value, { unquote: true })) {
      const number = capabilityNumber(word);
      if (number >= 0) sum |= 1n << BigInt(number);
    }
    // 263 writes "all but these" with the 41 known capabilities only, so a later line adds to it instead of starting over
    if (value === '' || sum === 0n || set === start) set = deny ? (unit.version === '263' ? KNOWN : ALL) & ~sum : sum;
    else if (deny) set &= ~sum;
    else set |= sum;
  }
  return set;
}
export const hasCapability = (set, name) => (set & (1n << BigInt(capabilityNumber(name.startsWith('CAP_') ? name : `CAP_${name}`)))) !== 0n;

/** { allow, names } where names are the families on the list. */
export function addressFamilies(unit) {
  let allow = false, names = null;
  // the first line decides the kind of list, also when it holds no known name: then the list is empty
  for (const { value } of lines(unit, 'RestrictAddressFamilies', true)) {
    if (value === '' || value === 'none') { names = null; allow = value === 'none'; continue; }
    const deny = value.startsWith('~');
    if (!names) { names = new Set(); allow = !deny; }
    for (const word of safeWords(deny ? value.slice(1) : value, { ...listOptions(unit.version), unquote: true })) {
      const name = familyName(word, unit.version);
      if (!name) continue;
      if (!deny === allow) names.add(name === 'AF_LOCAL' ? 'AF_UNIX' : name);
      else names.delete(name);
    }
  }
  return { allow, names: names || new Set() };
}
export function familyAllowed({ allow, names }, name) { return allow === names.has(name); }

const SPACES_ALL = ['cgroup', 'ipc', 'net', 'mnt', 'pid', 'user', 'uts'];
/** Kinds of namespaces the service may still make. */
export function namespacesLeft(unit) {
  let left = new Set(SPACES_ALL), first = true;
  for (const { value } of lines(unit, 'RestrictNamespaces')) {
    const all = toBool(value);
    // "no" allows all and stays that way: a later list adds to it. Only an empty line starts over.
    if (value === '' || all !== null) { left = new Set(all ? [] : SPACES_ALL); first = value === ''; continue; }
    const deny = value.startsWith('~');
    const given = safeWords(deny ? value.slice(1) : value, { unquote: true });
    if (first) left = new Set(deny ? SPACES_ALL.filter((name) => !given.includes(name)) : given);
    else for (const name of given) { if (deny) left.delete(name); else left.add(name); }
    first = false;
  }
  return left;
}

/** { allow, names } of the system call filter; names with an own answer on an allow list do not count as allowed. */
export function callFilter(unit) {
  let allow = false, map = null;
  const put = (name, answer, deny) => {
    if (name[0] === '@') { for (const inner of name === '@known' ? known(unit.version) : callsIn(name.slice(1), unit.version)) put(inner, answer, deny); return; }
    if (!KNOWN_CALLS.has(name)) return;
    if (!deny === allow || (deny && allow && answer)) map.set(name, answer);
    else map.delete(name);
  };
  for (const { value } of lines(unit, 'SystemCallFilter', true)) {
    if (value === '') { map = null; allow = false; continue; }
    const deny = value.startsWith('~');
    if (!map) {
      map = new Map(); allow = !deny;
      if (allow) put('@default', false, false);
    }
    for (const word of safeWords(deny ? value.slice(1) : value, listOptions(unit.version))) {
      const [name, answer] = word.split(/:(.*)/s);
      if (answer !== undefined && (!deny || !validAnswer(answer))) continue;
      put(name, answer !== undefined && answer !== 'kill', deny);
    }
  }
  const names = new Set();
  for (const [name, answer] of map || []) if (!(allow && answer)) names.add(name);
  return { allow, names, any: Boolean(map) };
}
const validAnswer = (answer) => answer === 'kill' || /^e[a-z0-9]+$/i.test(answer) || toNumber(answer, { max: 4095 }) !== null;
/** A call on x86-64 that a group holds and the filter lets through, or null. */
export function callThrough({ allow, names }, group, version) {
  for (const name of callsIn(group, version)) if (NATIVE_CALLS.has(name) && names.has(name) === allow) return name;
  return null;
}

const addressWords = (unit, key) => {
  let out = [];
  for (const { value } of lines(unit, key)) out = value === '' ? [] : [...out, ...safeWords(value)];
  return out;
};
/** ::1 in any spelling. */
const isLoop = (address) => /^(?:0{1,4}:|:)*:?0{0,3}1$/i.test(address);
const NOT_LOCAL = ['any', 'link-local', 'multicast'];
export function addressRules(unit) {
  const deny = addressWords(unit, 'IPAddressDeny').map((word) => ({ word, read: parseAddress(word) }));
  const allow = addressWords(unit, 'IPAddressAllow').map((word) => ({ word, read: parseAddress(word) })).filter(({ word, read }) => read || word === 'localhost' || NOT_LOCAL.includes(word));
  const whole = (family) => deny.some(({ word, read }) => word === 'any' || (read?.family === family && read.bits === 0));
  const local = ({ word, read }) => word === 'localhost' || Boolean(read && (read.family === 4 ? /^0*127\./.test(word) && read.bits >= 8 : isLoop(read.text) && read.bits === 128));
  return { denyAll: whole(4) && whole(6), allowLocal: allow.some(local), allowOther: allow.some((item) => !local(item)), words: allow.map(({ word }) => word) };
}

/** The two settings fill one list by name, so the later line of a name decides. */
function hasEncrypted(unit, keys) {
  const last = new Map(groupValues(unit, SECTION[unit.type], keys).map((entry) => [entry.value.split(':')[0], entry.key === keys[1]]));
  return [...last.values()].some(Boolean);
}

/** What counts for the table after systemd has put all files together, implied settings included. */
export function securityState(unit) {
  const on = (key, fallback = false) => {
    const value = text(unit, key);
    return value === null ? fallback : toBool(value) !== false; // "strict", "private" and the like count as on
  };
  const fill = (value) => fillSpecifiers(value, { version: unit.version, name: unit.name, unit: unit.parts }).text;
  const dynamic = flag(unit, 'DynamicUser');
  const given = text(unit, 'User');
  const user = given ? fill(given) : dynamic ? unit.parts.prefix : '';
  const root = ['0', 'root'].includes(user) || (user === '' && !dynamic);
  let bounding = capabilitySet(unit, 'CapabilityBoundingSet');
  const drop = (...names) => { for (const name of names) bounding &= ~(1n << BigInt(capabilityNumber(name))); };
  const devices = on('PrivateDevices');
  if (devices) drop('CAP_MKNOD', 'CAP_SYS_RAWIO');
  if (on('ProtectKernelModules')) drop('CAP_SYS_MODULE');
  if (on('ProtectKernelLogs')) drop('CAP_SYSLOG');
  if (on('ProtectClock')) drop('CAP_SYS_TIME', 'CAP_WAKE_ALARM');
  let policy = text(unit, 'DevicePolicy') || 'auto';
  if (devices && policy === 'auto') policy = 'closed';
  const allowed = valuesOf(unit, SECTION[unit.type], 'DeviceAllow').kept.map((entry) => safeWords(entry.value, { unquote: true })[0]).filter(Boolean);
  if (policy !== 'auto' || allowed.length) {
    if (text(unit, 'RootImage') || valuesOf(unit, SECTION[unit.type], 'MountImages').kept.length) allowed.push('/dev/loop-control', '/dev/mapper/control', 'block-loop', 'block-blkext', 'block-device-mapper');
    if (on('ProtectClock')) allowed.push('char-rtc');
    if (unit.version !== '263' && [['LoadCredential', 'LoadCredentialEncrypted'], ['SetCredential', 'SetCredentialEncrypted']].some((keys) => hasEncrypted(unit, keys))) allowed.push('char-tpm');
  }
  let delegate = false;
  for (const { value } of lines(unit, 'Delegate', true)) delegate = toBool(value) !== false; // also an empty or unknown value turns it on
  const type = unit.type === 'service' ? serviceType(unit) : null;
  const watchdog = unit.type === 'service' ? span(unit, 'WatchdogSec', 0) : 0;
  const notify = text(unit, 'NotifyAccess') || 'none';
  const archs = new Set();
  for (const { value } of lines(unit, 'SystemCallArchitectures')) { if (value === '') archs.clear(); else for (const word of safeWords(value, { unquote: true })) archs.add(word); }
  const home = text(unit, 'ProtectHome') || 'no';
  let groups = [];
  for (const { value } of lines(unit, 'SupplementaryGroups')) groups = value === '' ? [] : [...groups, ...safeWords(value, { unquote: true })];
  const asBool = (value) => (toBool(value) === null ? value : toBool(value) ? 'yes' : 'no');
  // Without a PrivateMounts= line the offline table counts it as closed: the value is still "not decided" there
  const mounts = text(unit, 'PrivateMounts') === null || toBool(text(unit, 'PrivateMounts'));
  return {
    type, user, dynamic, root, groups, bounding, archs, delegate, policy, devices: allowed,
    defaults: flag(unit, 'DefaultDependencies', true, 'Unit'),
    on: {
      ...Object.fromEntries(['PrivateNetwork', 'PrivateUsers', 'ProtectControlGroups', 'ProtectKernelModules', 'ProtectKernelTunables', 'ProtectKernelLogs', 'ProtectClock', 'ProtectHostname',
        'LockPersonality', 'MemoryDenyWriteExecute', 'RestrictRealtime'].map((key) => [key, on(key)])),
      PrivateMounts: mounts, PrivateDevices: devices, PrivateTmp: on('PrivateTmp') || dynamic, NoNewPrivileges: on('NoNewPrivileges') || dynamic, RestrictSUIDSGID: on('RestrictSUIDSGID') || dynamic,
    },
    home: dynamic && asBool(home) === 'no' ? 'read-only' : asBool(home),
    system: dynamic ? 'strict' : asBool(text(unit, 'ProtectSystem') || 'no'),
    rooted: ['RootDirectory', 'RootImage'].some((key) => !['', '/'].includes(tidyPath(fill(text(unit, key) || '')))),
    umask: parseInt(text(unit, 'UMask') || '0022', 8),
    keyring: text(unit, 'KeyringMode') || 'private',
    proc: text(unit, 'ProtectProc') || 'default',
    subset: text(unit, 'ProcSubset') || 'all',
    notify: notify === 'none' && (['notify', 'notify-reload'].includes(type) || (watchdog > 0 && watchdog !== Infinity)) ? 'main' : notify,
    ipc: on('RemoveIPC') || dynamic,
    namespaces: namespacesLeft(unit),
    families: addressFamilies(unit),
    calls: callFilter(unit),
    addresses: addressRules(unit),
    filters: groupValues(unit, SECTION[unit.type], ['IPIngressFilterPath']).length > 0 || groupValues(unit, SECTION[unit.type], ['IPEgressFilterPath']).length > 0,
    ambient: capabilitySet(unit, 'AmbientCapabilities'),
  };
}

const NA = null;
const RULES = {
  user: (s) => (s.user === 'nobody' ? 9 : s.root || s.user === '' ? 10 : 0),
  groups: (s) => (s.root ? NA : Number(s.groups.length > 0)),
  bool: (s, row) => Number(!s.on[row.key]),
  home: (s) => ({ yes: 0, tmpfs: 1, 'read-only': 5 }[s.home] ?? 10),
  system: (s) => ({ strict: 0, full: 3, yes: 5 }[s.system] ?? 10),
  root: (s) => Number(!s.rooted),
  cap: (s, row) => Number(row.about.split('+').some((name) => hasCapability(s.bounding, name))),
  umask: ({ umask }) => (!(umask & 0o002) ? 10 : !(umask & 0o004) ? 5 : !(umask & 0o020) ? 2 : !(umask & 0o040) ? 1 : 0),
  keyring: (s) => Number(s.keyring !== 'private'),
  proc: (s) => ({ noaccess: 1, invisible: 0, ptraceable: 0 }[s.proc] ?? 3),
  subset: (s) => Number(s.subset !== 'pid'),
  notify: (s) => Number(s.notify === 'all'),
  ipc: (s) => (s.root ? NA : Number(!s.ipc)),
  delegate: (s) => Number(s.delegate),
  ns: (s, row) => Number(s.namespaces.has(row.about)),
  family: ({ families }, row) => {
    const named = { inet: ['AF_INET', 'AF_INET6'], unix: ['AF_UNIX'], netlink: ['AF_NETLINK'], packet: ['AF_PACKET'] };
    const known = Object.values(named).flat();
    const listed = row.about === 'other' ? [...families.names].some((name) => !known.includes(name)) : named[row.about].some((name) => families.names.has(name));
    return Number(listed === families.allow); // one of the group is enough, also on a deny list
  },
  archs: (s) => (s.archs.size === 0 ? 10 : s.archs.size === 1 && s.archs.has('native') ? 0 : 8),
  calls: (s, row, version) => (!s.calls.allow && !s.calls.names.size ? 10 : callThrough(s.calls, row.about, version) ? (s.calls.allow ? 9 : 10) : 0),
  ip: ({ addresses, filters }) => (filters ? 0 : !addresses.denyAll ? 10 : addresses.allowOther ? 5 : addresses.allowLocal ? 2 : 0),
  device: (s) => (['strict', 'closed'].includes(s.policy) ? (s.devices.length ? 5 : 0) : 10),
  ambient: (s) => Number(s.ambient !== 0n),
};

const up = (value, by) => Math.floor((value + by - 1) / by);
const LEVELS = [[100, 'DANGEROUS'], [90, 'UNSAFE'], [75, 'EXPOSED'], [50, 'MEDIUM'], [10, 'OK'], [1, 'SAFE'], [0, 'PERFECT']];
export const levelOf = (exposure) => LEVELS.find(([from]) => exposure >= from)[1];
export const tenths = (value) => `${Math.floor(value / 10)}.${value % 10}`;

/** { rows: [{ row, badness, state, exposure }], exposure (tenths), level }. badness null: does not count here. */
export function assess(unit, state = securityState(unit)) {
  const rows = ROWS.map((row) => ({ row, badness: row.late && !state.defaults ? NA : RULES[row.rule](state, row, unit.version) }));
  let bad = 0, weight = 0;
  for (const { row, badness } of rows) {
    if (badness === NA) continue;
    bad += up(badness * row.weight, row.range);
    weight += row.weight;
  }
  for (const item of rows) {
    const { row, badness } = item;
    item.state = badness === NA ? 'na' : badness === 0 ? 'good' : badness === row.range ? 'bad' : 'part';
    item.exposure = badness ? up(up(badness * row.weight * 100, row.range), weight) : 0;
  }
  const exposure = up(bad * 100, weight);
  return { rows, exposure, level: levelOf(exposure), state };
}
