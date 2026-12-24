// Reads the value of one setting the way systemd's own reader for it does. The result says what systemd
// does with the line: 'ok' (used), 'skip' (warns and ignores it), 'stop' (refuses the unit), 'note' (used,
// with a remark), or 'open' (this page does not check this kind of value).
import { parseCalendar } from './calendar.js?v=e5c169374e';
import { FOREIGN, NATIVE, NEWER, SETS } from './syscalls.js?v=e5c169374e';
import { nextWord, pathProblem, tidyPath, toBool, toNumber, toShare, toSize, toTime, unescapeName, unitName, Unreadable, words } from './words.js?v=e5c169374e';

const ok = { state: 'ok' };
const open = { state: 'open', code: 'open' };
const skip = (code, ...args) => ({ state: 'skip', code, args });
const stop = (code, ...args) => ({ state: 'stop', code, args });
const note = (code, ...args) => ({ state: 'note', code, args });
/** Ignored without a word at the normal log level. */
const quiet = (code, ...args) => ({ state: 'skip', code, args, quiet: true });
const newer = (context, version) => Number(context.version) >= version;

/** The worst of several results: one bad word makes systemd warn about the line. */
const RANK = { ok: 0, open: 1, note: 2, skip: 3, stop: 4 };
const worst = (results) => results.reduce((a, b) => (RANK[b.state] > RANK[a.state] ? b : a), ok);

// ---- specifiers

const NAME_LETTERS = 'iIjJnNpP';
const SYSTEM_LETTERS = 'aAbBHlqmMovwW';
const FULL_LETTERS = `${NAME_LETTERS}${SYSTEM_LETTERS}fyYcrRCdDELSTVtguGUhs`;

export function specifierValue(letter, context) {
  const { name = '', unit = null } = context;
  const instance = unit && unit.instance ? unit.instance : '';
  const prefix = unit ? unit.prefix : '';
  const last = (text) => text.slice(text.lastIndexOf('-') + 1);
  switch (letter) {
    case 'n': return name;
    case 'N': return name.replace(/\.[a-z]+$/, '');
    case 'p': return prefix;
    case 'P': return unescapeName(prefix);
    case 'i': return instance;
    case 'I': return unescapeName(instance);
    case 'j': return last(prefix);
    case 'J': return unescapeName(last(prefix));
    case 't': return '/run';
    case 'S': return '/var/lib';
    case 'C': return '/var/cache';
    case 'L': return '/var/log';
    case 'E': return '/etc';
    case 'T': return '/tmp';
    case 'V': return '/var/tmp';
    case 'd': return `/run/credentials/${name}`;
    case 'u': case 'g': return 'root';
    case 'U': case 'G': return '0';
    case 'h': return '/root';
    case '%': return '%';
    default: return null;
  }
}

/**
 * Replaces %x. `sure` is false when a value depends on the computer (%H, %m ...). `bad` is a letter or digit
 * that means nothing here: systemd refuses such a text. Other signs after % are kept as they are.
 */
export function fillSpecifiers(text, context, letters = FULL_LETTERS) {
  let sure = true, bad = null;
  const out = text.replace(/%(.)/gsu, (whole, letter) => {
    if (letter === '%') return '%';
    if (!letters.includes(letter) || (letter === 'D' && !newer(context, 257))) {
      if (/[A-Za-z0-9]/.test(letter)) bad ??= letter;
      return whole;
    }
    const value = specifierValue(letter, context);
    if (value === null) sure = false;
    return value === null ? whole : value;
  });
  return { text: out, sure, bad };
}

export function specifiersIn(text) {
  return [...text.matchAll(/%(.)/gsu)].map((match) => match[1]);
}
export const knownSpecifier = (letter) => letter === '%' || FULL_LETTERS.includes(letter);

// ---- small readers

const oneOf = (list, { bool = false } = {}) => (value) => (list.includes(value) || (bool && toBool(value) !== null) ? ok : skip('oneOf', (bool && !list.includes('yes') ? ['yes', ...list] : list).join(', ')));
const byVersion = (choose) => (value, context) => choose(context)(value, context);
const emptyOk = (read) => (value, context) => (value === '' ? ok : read(value, context));
const number = (min, max) => (value) => (toNumber(value, { min, max }) === null ? skip('number', min, max) : ok);
const time = (value) => (toTime(value) === null ? skip('time') : ok);
const mode = (value) => (/^[0-7]+$/.test(value) && parseInt(value, 8) <= 0o7777 ? ok : skip('mode'));

/** /var/run is /run; the versions after 255 say so at the normal log level. */
const oldRun = (path, context) => (path.startsWith('/var/run/') ? { ...note('varRun'), quiet: !newer(context, 257) } : ok);

const pathValue = (options = {}) => (value, context) => {
  const { text, sure } = fillSpecifiers(value, context);
  if (!sure) return open;
  const problem = pathProblem(text, options);
  if (!problem) return ok;
  return options.stop ? stop(problem, text) : skip(problem, text);
};

const bool = (value) => (toBool(value) === null ? skip('bool') : ok);
const triBool = (value) => (value === '' ? ok : bool(value));

const SIGNALS = ['HUP', 'INT', 'QUIT', 'ILL', 'TRAP', 'ABRT', 'BUS', 'FPE', 'KILL', 'USR1', 'SEGV', 'USR2', 'PIPE', 'ALRM', 'TERM', 'STKFLT', 'CHLD',
  'CONT', 'STOP', 'TSTP', 'TTIN', 'TTOU', 'URG', 'XCPU', 'XFSZ', 'VTALRM', 'PROF', 'WINCH', 'IO', 'PWR', 'SYS'];
export function toSignal(value) {
  if (/^\d+$/.test(value)) return Number(value) >= 1 && Number(value) <= 64 ? Number(value) : null;
  const name = value.startsWith('SIG') ? value.slice(3) : value;
  if (SIGNALS.includes(name)) return SIGNALS.indexOf(name) + 1;
  if (name === 'RTMIN') return 34;
  if (name === 'RTMAX') return 64;
  const real = /^RT(MIN\+|MAX-)(\d+)$/.exec(name);
  if (real && Number(real[2]) <= 30) return real[1] === 'MIN+' ? 34 + Number(real[2]) : 64 - Number(real[2]);
  return null;
}

const STATUS = ('SUCCESS FAILURE CHDIR NICE FDS EXEC MEMORY LIMITS OOM_ADJUST SIGNAL_MASK STDIN STDOUT CHROOT IOPRIO TIMERSLACK SECUREBITS SETSCHEDULER '
  + 'CPUAFFINITY GROUP USER CAPABILITIES CGROUP SETSID CONFIRM STDERR PAM NETWORK NAMESPACE NO_NEW_PRIVILEGES SECCOMP SELINUX_CONTEXT PERSONALITY APPARMOR '
  + 'ADDRESS_FAMILIES RUNTIME_DIRECTORY CHOWN SMACK_PROCESS_LABEL KEYRING STATE_DIRECTORY CACHE_DIRECTORY LOGS_DIRECTORY CONFIGURATION_DIRECTORY NUMA_POLICY '
  + 'CREDENTIALS BPF KSM EXCEPTION INVALIDARGUMENT NOTIMPLEMENTED NOPERMISSION NOTINSTALLED NOTCONFIGURED NOTRUNNING USAGE DATAERR NOINPUT NOUSER NOHOST '
  + 'UNAVAILABLE SOFTWARE OSERR OSFILE CANTCREAT IOERR TEMPFAIL PROTOCOL NOPERM CONFIG').split(' ');
const isStatus = (word) => STATUS.includes(word) || (toNumber(word, { max: 255 }) !== null);

const eachWord = (options, read) => (value, context) => {
  const results = [];
  try {
    for (let next = nextWord(value, options); next; next = nextWord(next[1], options)) results.push(read(next[0], context));
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    results.push(skip(error.code));
  }
  // systemd goes on after a word it cannot use; the other words still count
  const result = worst(results);
  return result.state === 'skip' && results.some((item) => item.state !== 'skip') ? { ...result, partial: true } : result;
};

// ---- names

export function userProblem(value) {
  if (/^\d+$/.test(value)) return toNumber(value) === null || [65535, 4294967295].includes(Number(value)) || /^0./.test(value) ? 'user' : null;
  // the relaxed rule: no control signs, no : or /, not . or .., not only digits after a minus
  if (value === '' || value === '.' || value === '..' || /[\x00-\x1f\x7f:/]/.test(value) || value !== value.trim() || /^-?\d+$/.test(value)) return 'user';
  return null;
}
const user = (value, context) => {
  const { text, sure } = fillSpecifiers(value, context);
  if (!sure) return open;
  return userProblem(text) ? stop('user', text) : context.key.includes('User') && text === 'nobody' ? note('nobody') : ok;
};

const dependency = (word, context) => {
  const { text, sure } = fillSpecifiers(word, context, `${NAME_LETTERS}${SYSTEM_LETTERS}`);
  if (!sure) return open;
  const parts = unitName(text);
  if (!parts) return skip('unitName', text);
  return ok; // systemd fills in a template (x@.service) with this unit's own instance or name
};

const credentialName = (name) => name !== '' && name !== '.' && name !== '..' && name.length <= 255 && !/[/:\x00-\x1f\x7f]/.test(name);

export function envName(name) { return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name); }
const envPair = (word) => {
  const cut = word.indexOf('=');
  if (cut <= 0 || !envName(word.slice(0, cut))) return skip('env', word);
  return /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(word.slice(cut + 1)) ? skip('env', word) : ok;
};
export const ENV_OPTIONS = { escapes: true, unquote: true };

// ---- commands

export const EXEC_WORDS = { unquote: true, escapes: true };
const PREFIX = /^[-@:+!|]$/;

/**
 * The commands of one Exec line: [{ flags, path, argv, args }]. Throws Unreadable with a code; `ignore` on the
 * error says whether a leading minus turns the refusal into a warning.
 */
export function readCommands(value, context) {
  const commands = [];
  let rest = value;
  let relaxed = false;
  const word = (text) => {
    try { return nextWord(text, EXEC_WORDS); } catch (error) {
      if (error.code !== 'escape') throw error;
      relaxed = true;
      return nextWord(text, { ...EXEC_WORDS, relaxEscapes: true });
    }
  };
  let again = true;
  while (again) {
    again = false;
    let first;
    try { first = word(rest); } catch (error) { error.soft = true; error.commands = commands; throw error; }
    if (!first) break;
    rest = first[1];
    if (first[0] === ';') { again = true; continue; }
    const flags = new Set();
    let at = 0;
    for (; at < first[0].length && PREFIX.test(first[0][at]); at += 1) {
      const sign = first[0][at];
      const full = flags.has('+') || flags.has('!') || flags.has('!!');
      if (sign === '!' && flags.has('!') && !flags.has('!!')) { flags.delete('!'); flags.add('!!'); }
      else if ((sign === '+' || sign === '!') && full) break;
      else if (sign === '|' && !newer(context, 263)) break;
      else if (flags.has(sign)) break;
      else flags.add(sign);
    }
    const fail = (code, ...args) => {
      const error = new Unreadable(code, ...args);
      error.ignore = flags.has('-');
      error.commands = commands;
      return error;
    };
    const { text: path, sure } = fillSpecifiers(first[0].slice(at), context);
    const argv = [];
    if (flags.has('|')) {
      if (path) argv.push(path);
    } else {
      if (path === '') throw fail('execEmpty');
      if (sure) {
        if (/[\x00-\x1f\x7f"'\\]/.test(path)) throw fail('execSigns', path);
        if (path.endsWith('/') || path.endsWith('/.') || path === '.' || path === '..' || path.endsWith('/..')) throw fail('execFolder', path);
        if (path.startsWith('/') ? path.length > 4095 : path.includes('/')) throw fail('execRelative', path);
      }
      if (!flags.has('@')) argv.push(path);
    }
    const args = [];
    while (rest !== null && rest !== '') {
      if (/^;(?:[ \t\n\r]|$)/.test(rest)) {
        rest = rest.slice(1).replace(/^[ \t\n\r]+/, '');
        again = true;
        break;
      }
      if (/^\\;(?:[ \t\n\r]|$)/.test(rest)) {
        rest = rest.slice(2).replace(/^[ \t\n\r]+/, '');
        args.push(';');
        continue;
      }
      let next;
      try { next = word(rest); } catch (error) { error.ignore = flags.has('-'); error.commands = commands; throw error; }
      if (!next) break;
      args.push(fillSpecifiers(next[0], context).text);
      rest = next[1];
    }
    if (!argv.length && !args.length && !flags.has('|')) throw fail('execEmpty');
    commands.push({ flags: [...flags], path: path.startsWith('/') ? tidyPath(path) : path, argv: [...argv, ...args], args, sure });
  }
  return { commands, relaxed };
}

const exec = (value, context) => {
  try {
    const { commands, relaxed } = readCommands(value, context);
    if (relaxed) return note('escapeKept');
    if (newer(context, 263) && commands.some((command) => command.flags.includes('!!'))) return note('ambientGone');
    return commands.some((command) => !command.sure) ? open : ok;
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    if (error.soft || error.ignore) return { ...skip(error.code, ...error.args), partial: error.commands.length > 0 };
    return stop(error.code, ...error.args);
  }
};

// ---- limits

const NEVER_ZERO = ['MemoryMax', 'MemoryHigh', 'MemoryLimit', 'StartupMemoryMax', 'StartupMemoryHigh', 'DefaultStartupMemoryLow'];
const memory = (value, context) => {
  if (value === '' || value === 'infinity') return context.key === 'MemoryLimit' && !newer(context, 263) ? note('replaced', 'MemoryMax=') : ok;
  const share = toShare(value);
  const bytes = share === null ? toSize(value) : share;
  if (bytes === null) return skip('size');
  if (bytes === 0 && NEVER_ZERO.includes(context.key)) return skip('sizeZero');
  return context.key === 'MemoryLimit' ? note('replaced', 'MemoryMax=') : ok;
};

const RLIMIT_TIME = { LimitCPU: 1e6, LimitRTTIME: 1 };
const RLIMIT_SIZE = ['LimitFSIZE', 'LimitDATA', 'LimitSTACK', 'LimitCORE', 'LimitRSS', 'LimitAS', 'LimitMEMLOCK', 'LimitMSGQUEUE'];
const rlimit = (value, { key }) => {
  const one = (text) => {
    if (text === 'infinity') return key === 'LimitNICE' ? null : Infinity;
    if (key in RLIMIT_TIME) return toTime(text, RLIMIT_TIME[key]);
    if (RLIMIT_SIZE.includes(key)) return toSize(text);
    if (key === 'LimitNICE') {
      const signed = /^([+-])(\d+)$/.exec(text);
      if (signed) return Number(signed[2]) <= (signed[1] === '-' ? 20 : 19) ? 20 - Number(text) : null;
      const plain = toNumber(text, { max: 40 });
      return plain;
    }
    return toNumber(text, { max: 18446744073709551615n });
  };
  const parts = value.split(':');
  const [soft, hard = soft] = [parts[0], parts.length > 1 ? parts.slice(1).join(':') : undefined].map((part) => (part === undefined ? undefined : one(part)));
  if (soft === null || hard === null) return skip('limit');
  return soft > hard ? skip('limitOrder') : ok;
};

const cpuWeight = (value) => (value === '' || value === 'idle' ? ok : number(1, 10000)(value));
const tasks = (value) => {
  if (value === '' || value === 'infinity') return ok;
  const share = toShare(value);
  if (share !== null) return ok;
  const count = toNumber(value, { max: 18446744073709551615n });
  return count === null ? skip('number', 1, 'infinity') : count === 0 ? skip('sizeZero') : ok;
};
const quota = (value) => (value === '' ? ok : (toShare(value, Infinity) || 0) > 0 ? ok : skip('quota'));

// ---- sandbox

export const CAPABILITIES = ('chown dac_override dac_read_search fowner fsetid kill setgid setuid setpcap linux_immutable net_bind_service net_broadcast net_admin net_raw '
  + 'ipc_lock ipc_owner sys_module sys_rawio sys_chroot sys_ptrace sys_pacct sys_admin sys_boot sys_nice sys_resource sys_time sys_tty_config mknod lease '
  + 'audit_write audit_control setfcap mac_override mac_admin syslog wake_alarm block_suspend audit_read perfmon bpf checkpoint_restore').split(' ');
export const capabilityNumber = (word) => {
  if (/^\d+$/.test(word)) return Number(word) <= 62 ? Number(word) : -1;
  const at = CAPABILITIES.indexOf(word.toLowerCase().replace(/^cap_/, ''));
  return word.toLowerCase().startsWith('cap_') ? at : -1;
};
const capabilities = (value) => eachWord({ unquote: true }, (word) => (capabilityNumber(word) < 0 ? quiet('capability', word) : ok))(value.replace(/^~/, ''));

export const FAMILIES = ('AF_ALG AF_APPLETALK AF_ASH AF_ATMPVC AF_ATMSVC AF_AX25 AF_BLUETOOTH AF_BRIDGE AF_CAIF AF_CAN AF_DECnet AF_ECONET AF_FILE AF_IB '
  + 'AF_IEEE802154 AF_INET AF_INET6 AF_IPX AF_IRDA AF_ISDN AF_IUCV AF_KCM AF_KEY AF_LLC AF_LOCAL AF_MCTP AF_MPLS AF_NETBEUI AF_NETLINK AF_NETROM AF_NFC AF_PACKET '
  + 'AF_PHONET AF_PPPOX AF_QIPCRTR AF_RDS AF_ROSE AF_ROUTE AF_RXRPC AF_SECURITY AF_SMC AF_SNA AF_TIPC AF_UNIX AF_VSOCK AF_WANPIPE AF_X25 AF_XDP').split(' ');
/** Lower case works; 263 also takes names without AF_ and commas between them. */
export function familyName(word, version) {
  const upper = word.toUpperCase();
  return FAMILIES.find((name) => name.toUpperCase() === upper || (Number(version) >= 263 && name.toUpperCase() === `AF_${upper}`)) || null;
}
const families = (value, context) => (value === '' || value === 'none' ? ok
  : eachWord({ ...listOptions(context.version), unquote: true }, (word) => (familyName(word, context.version) ? ok : skip('family', word)))(value.replace(/^~/, '')));

const CALLS = new Set([...NATIVE.split(' '), ...FOREIGN.split(' ')]);
const NEW_CALLS = new Set(NEWER.split(' '));
const ERRORS = new Set(('2BIG ACCES ADDRINUSE ADDRNOTAVAIL ADV AFNOSUPPORT AGAIN ALREADY BADE BADF BADFD BADMSG BADR BADRQC BADSLT BFONT BUSY CANCELED CHILD CHRNG '
  + 'COMM CONNABORTED CONNREFUSED CONNRESET DEADLOCK DESTADDRREQ DOM DOTDOT DQUOT EXIST FAULT FBIG HOSTDOWN HOSTUNREACH IDRM ILSEQ INPROGRESS '
  + 'INTR INVAL IO ISCONN ISDIR ISNAM KEYEXPIRED KEYREJECTED KEYREVOKED L2HLT L2NSYNC L3HLT L3RST LIBACC LIBBAD LIBEXEC LIBMAX LIBSCN LNRNG LOOP '
  + 'MEDIUMTYPE MFILE MLINK MSGSIZE MULTIHOP NAMETOOLONG NAVAIL NETDOWN NETRESET NETUNREACH NFILE NOANO NOBUFS NOCSI NODATA NODEV NOENT NOEXEC '
  + 'NOKEY NOLCK NOLINK NOMEDIUM NOMEM NOMSG NONET NOPKG NOPROTOOPT NOSPC NOSR NOSTR NOSYS NOTBLK NOTCONN NOTDIR NOTEMPTY NOTNAM NOTRECOVERABLE '
  + 'NOTSOCK NOTSUP NOTTY NOTUNIQ NXIO OVERFLOW OWNERDEAD PERM PFNOSUPPORT PIPE PROTO PROTONOSUPPORT PROTOTYPE RANGE REMCHG REMOTE REMOTEIO '
  + 'RESTART RFKILL ROFS SHUTDOWN SOCKTNOSUPPORT SPIPE SRCH SRMNT STALE STRPIPE TIME TIMEDOUT TOOMANYREFS TXTBSY UCLEAN UNATCH USERS XDEV XFULL '
  + 'WOULDBLOCK CANCELLED HWPOISON').split(' '));
const isErrno = (word) => /^e/i.test(word) && ERRORS.has(word.slice(1).toUpperCase());
const syscallWord = (allow) => (word) => {
  const [name, answer] = word.split(/:(.*)/s);
  if (answer !== undefined && !isErrno(answer) && answer !== 'kill' && toNumber(answer, { max: 4095 }) === null) return skip('errno', answer);
  if (name === '') return skip('syscall', word);
  if (allow && answer !== undefined) return skip('allowErrno', word);
  if (name.startsWith('@')) return Object.hasOwn(SETS, name.slice(1)) || name === '@known' ? ok : skip('syscallSet', name);
  return CALLS.has(name) ? ok : NEW_CALLS.has(name) ? open : skip('syscall', name);
};
const COMMAS = { separators: ' \t\n\r,' };
export const listOptions = (version) => (Number(version) >= 263 ? COMMAS : {});
const syscalls = (value, context) => {
  const deny = value.startsWith('~');
  return eachWord(listOptions(context.version), syscallWord(!deny))(deny ? value.slice(1) : value);
};
const ARCHS = ('native x86 x86-64 x32 arm arm64 loongarch64 mips mips-le mips64 mips64-le mips64-le-n32 mips64-n32 parisc parisc64 ppc ppc64 ppc64-le riscv64 s390 s390x').split(' ');

const NAMESPACES = ['cgroup', 'ipc', 'net', 'mnt', 'pid', 'user', 'uts', 'time'];
const namespaces = (value, context) => {
  if (context.key === 'DelegateNamespaces' && /(^|\s)user(\s|$)/.test(value) && !value.startsWith('~')) return skip('delegateUser');
  if (value === '' || toBool(value) !== null) return ok;
  const list = newer(context, 255) ? NAMESPACES : NAMESPACES.slice(0, 7);
  // one unknown word drops the whole line
  return { ...eachWord({ unquote: true }, (word) => (list.includes(word) ? ok : skip('oneOf', list.join(', '))))(value.replace(/^~/, '')), partial: false };
};

const address = (word) => {
  if (['any', 'localhost', 'link-local', 'multicast'].includes(word)) return ok;
  return parseAddress(word) ? ok : skip('address', word);
};

/** 192.0.2.0/24, 2001:db8::/32 → { family, bits } or null. */
export function parseAddress(word) {
  const cut = word.indexOf('/');
  const text = cut < 0 ? word : word.slice(0, cut);
  const family = isIPv4(text) ? 4 : isIPv6(text) ? 6 : 0;
  if (!family) return null;
  const bits = cut < 0 ? (family === 4 ? 32 : 128) : toNumber(word.slice(cut + 1), { max: family === 4 ? 32 : 128 });
  return bits === null ? null : { family, bits, text };
}
const isIPv4 = (text) => /^(?:(?:0|[1-9]\d{0,2})\.){3}(?:0|[1-9]\d{0,2})$/.test(text) && text.split('.').every((part) => Number(part) < 256);
function isIPv6(text) {
  if (!/^[0-9a-f:.]+$/i.test(text) || text.split('::').length > 2) return false;
  let body = text;
  let groups = 0;
  const last = body.slice(body.lastIndexOf(':') + 1);
  if (last.includes('.')) {
    if (!isIPv4(last)) return false;
    body = `${body.slice(0, body.lastIndexOf(':') + 1)}0:0`;
  }
  const halves = body.split('::');
  for (const half of halves) {
    if (half === '') continue;
    const parts = half.split(':');
    if (!parts.every((part) => /^[0-9a-f]{1,4}$/i.test(part))) return false;
    groups += parts.length;
  }
  return halves.length === 2 ? groups <= 7 : groups === 8;
}

const device = (value, context) => {
  let next;
  try { next = nextWord(value, { unquote: true }); } catch { return skip('quote'); }
  if (!next) return skip('device', value);
  const { text, sure } = fillSpecifiers(next[0], context);
  if (!sure) return open;
  if (!/^(?:block|char)-/.test(text) && (pathProblem(text) || !/^\/(?:dev|run\/systemd\/inaccessible)(?:\/|$)/.test(tidyPath(text)))) return skip('device', text);
  return !next[1] || /^[rwm]+$/.test(next[1].trim()) ? ok : skip('deviceRights', next[1]);
};

const mountPaths = eachWord({ unquote: true }, (word, context) => {
  const { text, sure } = fillSpecifiers(word.replace(/^-/, '').replace(/^\+/, ''), context);
  if (!sure) return open;
  const problem = pathProblem(text);
  return problem ? skip(problem, text) : ok;
});

const binds = (value, context) => {
  const options = { separators: `: \t\n\r`, unquote: true, single: true };
  const results = [];
  const path = (word) => {
    const { text, sure } = fillSpecifiers(word, context);
    if (!sure) return open;
    const problem = pathProblem(text);
    return problem ? skip(problem, text) : ok;
  };
  let rest = value;
  try {
    while (rest !== null && rest !== '') {
      const source = nextWord(rest, options);
      const colon = source[1] !== null && rest[rest.length - source[1].length - 1] === ':';
      const before = rest;
      rest = source[1];
      const first = path(source[0].replace(/^-/, ''));
      results.push(first);
      if (first.state === 'skip' || !colon) continue;
      const target = nextWord(rest, options);
      if (!target) { results.push(skip('bind', before)); break; }
      const more = target[1] !== null && rest[rest.length - target[1].length - 1] === ':';
      rest = target[1];
      const second = path(target[0]);
      results.push(second);
      if (second.state === 'skip' || !more) continue;
      const choice = nextWord(rest, { unquote: true });
      rest = choice ? choice[1] : null;
      if (choice && !['', 'rbind', 'norbind'].includes(choice[0])) results.push(skip('oneOf', 'rbind, norbind'));
    }
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    results.push(skip(error.code));
  }
  return worst(results);
};

const temporary = eachWord({ unquote: true }, (word, context) => {
  const path = nextWord(word, { separators: ':', single: true });
  const { text, sure } = fillSpecifiers(path[0], context);
  if (!sure) return open;
  const problem = pathProblem(text);
  return problem ? skip(problem, text) : ok;
});

const directories = (value, context) => eachWord({ unquote: true, keepEscapes: true }, (word) => {
  const [source, target, flags] = word.split(':');
  const { text, sure } = fillSpecifiers(source, context);
  if (!sure) return open;
  const problem = pathProblem(text, { relative: true });
  if (problem) return skip(problem, text);
  if (tidyPath(text).split('/')[0] === 'private') return skip('private');
  if (target) {
    if (context.key === 'ConfigurationDirectory') return skip('configLink');
    const link = pathProblem(fillSpecifiers(target, context).text, { relative: true });
    if (link) return skip(link, target);
  }
  if (!flags) return ok;
  if (!newer(context, 257)) return context.key === 'ConfigurationDirectory' ? skip('configLink') : quiet('directoryFlag', flags); // 255 drops the third part without a word
  return flags === 'ro' ? ok : skip('oneOf', 'ro');
})(value, context);

// ---- the rest

const credential = (kind) => (value, context) => {
  const next = nextWord(value, { separators: ':', single: true });
  const id = fillSpecifiers(next[0], context);
  if (kind === 'set' && (next[1] === null || next[1] === '')) return skip('credentialData');
  if (!id.sure) return open;
  if (kind === 'import') {
    if (!credentialName(id.text.replace(/\*$/, 'x')) || /[*?[]/.test(id.text.replace(/\*$/, ''))) return skip('credentialName', id.text);
    if (next[1] && !newer(context, 257)) return skip('credentialName', value);
    return next[1] && !credentialName(next[1]) ? skip('credentialName', next[1]) : ok;
  }
  if (!credentialName(id.text)) return skip('credentialName', id.text);
  if (kind === 'load' && next[1]) {
    const source = fillSpecifiers(next[1], context);
    if (!source.sure) return open;
    if (source.text.startsWith('/') ? /\/\.\.?(?:\/|$)|\/\//.test(source.text) : !credentialName(source.text)) return skip('credentialSource', source.text);
  }
  return kind === 'set' && context.key.endsWith('Encrypted') ? open : ok;
};

const environmentFile = (value, context) => {
  const { text, sure } = fillSpecifiers(value, context);
  if (!sure) return open;
  const problem = pathProblem(text.replace(/^-/, ''));
  return problem ? skip(problem, text) : ok;
};

const workingDirectory = (value, context) => {
  const soft = value.startsWith('-');
  const path = soft ? value.slice(1) : value;
  if (path === '~') return ok;
  const result = pathValue({ stop: !soft })(path, context);
  return result;
};

const OUTPUT = ['inherit', 'null', 'tty', 'journal', 'journal+console', 'kmsg', 'kmsg+console', 'socket'];
const output = (value, context) => {
  if (value.startsWith('fd:') || value === 'fd') {
    const { text, sure } = fillSpecifiers(value.slice(3), context);
    return !sure ? open : text === '' || fdName(text) ? ok : skip('fdName', text);
  }
  const file = /^(file|append|truncate):(.*)$/s.exec(value);
  if (file) return pathValue()(file[2], context);
  if (value === 'syslog' || value === 'syslog+console') return note('syslogGone', value.replace('syslog', 'journal'));
  return OUTPUT.includes(value) ? ok : skip('oneOf', [...OUTPUT, 'fd:', 'file:', 'append:', 'truncate:'].join(', '));
};
const INPUT = ['null', 'tty', 'tty-force', 'tty-fail', 'socket', 'data'];
const input = (value, context) => {
  if (value.startsWith('fd:') || value === 'fd') return output(value, context);
  if (value.startsWith('file:')) return pathValue()(value.slice(5), context);
  return INPUT.includes(value) ? ok : value === 'tty-graceful' && newer(context, 263) ? ok : skip('oneOf', [...INPUT, 'fd:', 'file:'].join(', '));
};
const fdName = (text) => text !== '' && text.length <= 255 && !/[\x00-\x1f\x7f:]/.test(text);

/** ListenStream= and friends: 'path', 'abstract', 'port', 'address', 'vsock' or null. */
export function listenKind(text) {
  if (text.startsWith('/')) return tidyPath(text).length > 107 ? null : 'path';
  if (text.startsWith('@')) return text.length > 1 && text.length <= 108 ? 'abstract' : null;
  const port = (part) => toNumber(part, { min: 1, max: 65535 }) !== null;
  if (/^vsock(?:-stream|-dgram|-seqpacket)?:/.test(text)) return 'vsock';
  const six = /^\[([^\]]*)\](?::(.*))?$/s.exec(text);
  if (six) return isIPv6(six[1].split('%')[0]) && six[2] !== undefined && port(six[2]) ? 'address' : null;
  const cut = text.lastIndexOf(':');
  if (cut >= 0 && isIPv4(text.slice(0, cut))) return port(text.slice(cut + 1)) ? 'address' : null;
  return port(text) ? 'port' : null;
}
const listen = (value, context) => {
  const { text, sure } = fillSpecifiers(value, context);
  if (!sure) return open;
  const { key } = context;
  if (key === 'ListenNetlink') return open;
  if (['ListenFIFO', 'ListenSpecial', 'ListenUSBFunction', 'ListenMessageQueue'].includes(key)) {
    const problem = pathProblem(text);
    if (problem) return skip(problem, text);
    if (newer(context, 257) && key !== 'ListenSpecial' && /^\/(?:proc|sys|dev)(?:\/|$)/.test(tidyPath(text))) return skip('apiPath', text);
    return key === 'ListenFIFO' ? oldRun(text, context) : ok;
  }
  const kind = listenKind(text.replace(/^\/var\/run\//, '/run/'));
  if (kind === 'vsock') return open;
  if (!kind) return skip('listen', text);
  if (key === 'ListenSequentialPacket' && kind !== 'path' && kind !== 'abstract') return skip('listenPacket', text);
  return oldRun(text, context);
};

const timer = (value, context) => {
  const { text, sure } = fillSpecifiers(value, context);
  if (!sure) return open;
  if (context.key !== 'OnCalendar') return time(text);
  return parseCalendar(text, { zone: context.zone || 'UTC' }).ok ? ok : skip('calendar', text);
};

const triggered = (value, context) => {
  const { text, sure } = fillSpecifiers(value, context, `${NAME_LETTERS}${SYSTEM_LETTERS}`);
  if (!sure) return open;
  const type = text.slice(text.lastIndexOf('.') + 1);
  if (!text.includes('.') || !unitName(`a.${type}`)) return skip('unitType', text);
  if (text === context.name) return skip('unitSelf', text);
  return dependency(text, context);
};

const pidFile = (value, context) => {
  const { text, sure } = fillSpecifiers(value, context);
  if (!sure) return open;
  const path = text.startsWith('/') ? text : `/run/${text}`;
  if (pathProblem(path)) return stop(pathProblem(path), text); // the tool says "ignoring" but refuses the unit
  return oldRun(path, context);
};

const condition = (kind) => (value, context) => {
  if (value === '') return ok;
  const { text, sure } = fillSpecifiers(value.replace(/^\|/, '').trimStart().replace(/^!/, ''), context);
  if (!sure) return open;
  if (kind !== 'path') return ok;
  const problem = pathProblem(text);
  return problem ? skip(problem, text) : ok;
};

const cpuList = (value) => (/^\d+(?:-\d+)?(?:[ ,\t]+\d+(?:-\d+)?)*$/.test(value) ? ok : open);
const documentation = eachWord({ unquote: true }, (word) => (/^(?:https?:\/\/|file:\/|info:|man:)./.test(word) ? ok : skip('docs', word)));
const busName = (value, context) => {
  const { text, sure } = fillSpecifiers(value, context);
  if (!sure) return open;
  return text.length <= 255 && /^(?::[\w-]+(?:\.[\w-]+)+|[A-Za-z_-][\w-]*(?:\.[A-Za-z_-][\w-]*)+)$/.test(text) ? ok : skip('busName', text);
};

const ACTIONS = ['none', 'reboot', 'reboot-force', 'reboot-immediate', 'poweroff', 'poweroff-force', 'poweroff-immediate', 'exit', 'exit-force',
  'soft-reboot', 'soft-reboot-force', 'kexec', 'kexec-force', 'halt', 'halt-force', 'halt-immediate'];
const JOB_MODES = ['fail', 'replace', 'replace-irreversibly', 'isolate', 'flush', 'ignore-dependencies', 'ignore-requirements', 'triggering', 'restart-dependencies'];
export const TYPES = ['simple', 'exec', 'forking', 'oneshot', 'dbus', 'notify', 'notify-reload', 'idle'];
export const RESTARTS = ['no', 'on-success', 'on-failure', 'on-abnormal', 'on-watchdog', 'on-abort', 'always'];
const LEVELS = ['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'];
const FACILITIES = ('kern user mail daemon auth syslog lpr news uucp cron authpriv ftp local0 local1 local2 local3 local4 local5 local6 local7').split(' ');
const SECURE = ['keep-caps', 'keep-caps-locked', 'no-setuid-fixup', 'no-setuid-fixup-locked', 'noroot', 'noroot-locked'];
const CONTROLLERS = ['cpu', 'cpuacct', 'cpuset', 'io', 'blkio', 'memory', 'devices', 'pids', 'bpf-firewall', 'bpf-devices', 'bpf-foreign', 'bpf-socket-bind', 'bpf-restrict-network-interfaces'];

const READERS = {
  bool,
  'bool!': (value) => (toBool(value) === null ? stop('bool') : ok),
  tristate: triBool,
  unit_condition_string: condition('string'),
  unit_condition_path: condition('path'),
  sec: time,
  sec_fix_0: time,
  sec_def_infinity: emptyOk(time),
  nsec: (value) => (toTime(value, 1e-3) === null ? skip('time') : ok),
  job_timeout_sec: time,
  job_running_timeout_sec: time,
  service_timeout: time,
  service_timeout_abort: emptyOk(time),
  unit_deps: eachWord({ keepEscapes: true }, dependency),
  obsolete_unit_deps: () => note('obsoleteDeps'),
  unit_requires_mounts_for: eachWord({ unquote: true }, (word, context) => pathValue()(word, context)),
  unit_mounts_for: eachWord({ unquote: true }, (word, context) => pathValue()(word, context)),
  rlimit,
  memory_limit: memory,
  unit_path_printf: emptyOk(pathValue()),
  'unit_path_printf!': emptyOk(pathValue({ stop: true })),
  unsigned: number(0, 4294967295),
  int: number(-2147483648, 2147483647),
  long: number(-9223372036854775808n, 9223372036854775807n),
  unit_string_printf: () => ok,
  unit_description: () => ok,
  string: () => ok,
  exec: emptyOk(exec),
  namespace_path_strv: emptyOk(mountPaths),
  bind_paths: emptyOk(binds),
  temporary_filesystems: emptyOk(temporary),
  exec_directories: emptyOk(directories),
  mode,
  socket_listen: emptyOk(listen),
  timer: emptyOk(timer),
  install: () => ok,
  signal: (value) => (toSignal(value) === null ? skip('signal') : ok),
  path_spec: emptyOk(pathValue()),
  emergency_action: oneOf(ACTIONS),
  job_mode: byVersion((context) => oneOf(newer(context, 263) ? [...JOB_MODES, 'lenient'] : JOB_MODES)),
  job_mode_isolate: bool,
  user_group_compat: emptyOk(user),
  user_group_strv_compat: emptyOk((value, context) => {
    try { return worst(words(value).map((word) => user(word, context))); } catch { return stop('quote'); }
  }),
  set_status: emptyOk(eachWord({}, (word) => (isStatus(word) || toSignal(word) !== null ? ok : skip('status', word)))),
  exit_status: emptyOk((value) => (toNumber(value, { max: 255 }) === null ? skip('number', 0, 255) : ok)),
  service_type: oneOf(TYPES),
  service_exit_type: oneOf(['main', 'cgroup']),
  service_restart: oneOf(RESTARTS),
  service_restart_mode: byVersion((context) => oneOf(newer(context, 257) ? ['normal', 'direct', 'debug'] : ['normal', 'direct'])),
  service_timeout_failure_mode: oneOf(['terminate', 'abort', 'kill']),
  notify_access: oneOf(['none', 'main', 'exec', 'all']),
  kill_mode: (value) => (value === 'none' ? note('killNone') : value === '' ? ok : oneOf(['control-group', 'process', 'mixed', 'none'])(value)),
  oom_policy: oneOf(['continue', 'stop', 'kill']),
  collect_mode: oneOf(['inactive', 'inactive-or-failed']),
  exec_preserve_mode: byVersion((context) => oneOf(newer(context, 263) ? ['no', 'yes', 'restart', 'on-success'] : ['no', 'yes', 'restart'], { bool: true })),
  exec_output: output,
  exec_input: input,
  log_level: oneOf([...LEVELS, '0', '1', '2', '3', '4', '5', '6', '7']),
  log_facility: (value) => (FACILITIES.includes(value) || toNumber(value, { max: 127 }) !== null ? ok : skip('oneOf', FACILITIES.join(', '))),
  capability_set: capabilities,
  load_credential: emptyOk(credential('load')),
  set_credential: emptyOk(credential('set')),
  import_credential: emptyOk(credential('import')),
  cg_cpu_weight: cpuWeight,
  cg_weight: emptyOk(number(1, 10000)),
  cpu_quota: quota,
  tasks_max: tasks,
  in_addr_prefixes: emptyOk(eachWord({}, address)),
  working_directory: emptyOk(workingDirectory),
  exec_nice: emptyOk(number(-20, 19)),
  exec_oom_score_adjust: emptyOk(number(-1000, 1000)),
  exec_io_class: emptyOk(oneOf(['none', 'realtime', 'best-effort', 'idle', '0', '1', '2', '3', '4', '5', '6', '7'])),
  exec_io_priority: emptyOk(number(0, 7)),
  exec_cpu_sched_policy: emptyOk(byVersion((context) => oneOf(['other', 'batch', 'idle', 'fifo', 'rr', ...(newer(context, 263) ? ['ext'] : [])]))),
  exec_cpu_sched_prio: open,
  environ: emptyOk(eachWord(ENV_OPTIONS, (word, context) => {
    const { text, sure } = fillSpecifiers(word, context);
    return sure || word.indexOf('=') > 0 ? envPair(text) : open;
  })),
  unit_env_file: emptyOk(environmentFile),
  pass_environ: emptyOk(eachWord(ENV_OPTIONS, (word, context) => (envName(fillSpecifiers(word, context).text) ? ok : skip('envName', word)))),
  unset_environ: emptyOk(eachWord(ENV_OPTIONS, (word, context) => {
    const { text } = fillSpecifiers(word, context);
    return envName(text) || envPair(text).state === 'ok' ? ok : skip('envName', word);
  })),
  exec_keyring_mode: oneOf(['inherit', 'private', 'shared']),
  protect_proc: oneOf(['default', 'noaccess', 'invisible', 'ptraceable']),
  proc_subset: oneOf(['all', 'pid']),
  syscall_filter: emptyOk(syscalls),
  syscall_log: emptyOk(syscalls),
  syscall_archs: emptyOk(eachWord({ unquote: true }, (word) => (ARCHS.includes(word) ? ok : skip('arch', word)))),
  syscall_errno: emptyOk((value) => (value === 'kill' || isErrno(value) || toNumber(value, { min: 1, max: 4095 }) !== null ? ok : skip('errno', value))),
  restrict_namespaces: namespaces,
  namespace_flags: namespaces,
  address_families: families,
  protect_system: oneOf(['no', 'yes', 'full', 'strict'], { bool: true }),
  protect_home: oneOf(['no', 'yes', 'read-only', 'tmpfs'], { bool: true }),
  private_tmp: oneOf(['no', 'connected', 'disconnected'], { bool: true }),
  private_users: byVersion((context) => oneOf(['no', 'self', 'identity', ...(newer(context, 263) ? ['full', 'managed'] : [])], { bool: true })),
  private_pids: oneOf(['no', 'yes'], { bool: true }),
  private_bpf: oneOf(['no', 'yes'], { bool: true }),
  protect_control_groups: oneOf(['no', 'yes', 'private', 'strict'], { bool: true }),
  protect_hostname: (value) => (value === '' || toBool(value) !== null || value === 'private' ? ok : value.includes(':') ? open : skip('oneOf', 'no, yes, private')),
  unit_slice: (value, context) => {
    const { text, sure } = fillSpecifiers(value, context, `${NAME_LETTERS}${SYSTEM_LETTERS}`);
    if (!sure) return open;
    const parts = unitName(text);
    return parts && parts.type === 'slice' && parts.instance === null ? ok : skip('slice', text);
  },
  device_allow: emptyOk(device),
  device_policy: oneOf(['auto', 'closed', 'strict']),
  delegate: (value, context) => (context.type !== 'service' ? skip('unitKind') : toBool(value) !== null || value === '' ? ok : eachWord({ unquote: true }, (word) => (CONTROLLERS.includes(word) ? ok : skip('controller', word)))(value)),
  exec_secure_bits: emptyOk(eachWord({ unquote: true }, (word) => (SECURE.includes(word) ? ok : quiet('oneOf', SECURE.join(', '))))),
  documentation: emptyOk(documentation),
  pid_file: emptyOk(pidFile),
  bus_name: busName,
  trigger_unit: triggered,
  socket_service: (value, context) => {
    const { text, sure } = fillSpecifiers(value, context);
    if (!sure) return open;
    return text.endsWith('.service') ? dependency(text, context) : skip('unitType', text);
  },
  service_sockets: eachWord({ unquote: true }, (word, context) => {
    const { text, sure } = fillSpecifiers(word, context);
    return !sure ? open : text.endsWith('.socket') ? dependency(text, context) : skip('unitType', text);
  }),
  fdname: emptyOk((value, context) => {
    const { text, sure } = fillSpecifiers(value, context);
    return !sure ? open : fdName(text) ? ok : skip('fdName', text);
  }),
  socket_bind: (value) => (toBool(value) !== null ? ok : oneOf(['default', 'both', 'ipv6-only'])(value)),
  socket_protocol: (value, context) => (value === '' && newer(context, 263) ? ok : oneOf(['udplite', 'sctp'])(value)),
  iec_size: (value) => (toSize(value) === null ? skip('size') : ok),
  managed_oom_mode: (value, context) => (context.type !== 'service' ? skip('unitKind') : value === '' ? ok : oneOf(['auto', 'kill'])(value)),
  managed_oom_preference: oneOf(['none', 'avoid', 'omit']),
  exec_mount_propagation_flag: emptyOk(oneOf(['shared', 'slave', 'private'])),
  exec_utmp_mode: oneOf(['init', 'login', 'user']),
  unit_cpu_set: emptyOk(cpuList),
  allowed_cpuset: emptyOk(cpuList),
  exec_cpu_affinity: emptyOk((value) => (value === 'numa' ? ok : cpuList(value))),
  personality: open,
  removed: () => note('removed'),
  off: () => note('off'),
};

const NAMED = `${NAME_LETTERS}${SYSTEM_LETTERS}`;
/** Readers that fill in %x: the letters they know, and whether an unknown one refuses the unit. */
const FILLS = {
  unit_deps: NAMED, trigger_unit: NAMED, unit_slice: NAMED, bus_name: NAMED, exec: FULL_LETTERS, environ: FULL_LETTERS, unit_env_file: FULL_LETTERS,
  pass_environ: FULL_LETTERS, unset_environ: FULL_LETTERS, namespace_path_strv: FULL_LETTERS, bind_paths: FULL_LETTERS, temporary_filesystems: FULL_LETTERS,
  exec_directories: FULL_LETTERS, socket_listen: FULL_LETTERS, timer: FULL_LETTERS, path_spec: FULL_LETTERS, user_group_compat: FULL_LETTERS,
  user_group_strv_compat: FULL_LETTERS, load_credential: FULL_LETTERS, set_credential: FULL_LETTERS, import_credential: FULL_LETTERS, exec_output: FULL_LETTERS,
  exec_input: FULL_LETTERS, unit_condition_string: FULL_LETTERS, unit_condition_path: FULL_LETTERS, unit_path_printf: FULL_LETTERS, 'unit_path_printf!': FULL_LETTERS,
  unit_string_printf: FULL_LETTERS, unit_description: FULL_LETTERS, working_directory: FULL_LETTERS, device_allow: FULL_LETTERS, pid_file: FULL_LETTERS,
  fdname: FULL_LETTERS, socket_service: FULL_LETTERS, service_sockets: FULL_LETTERS, unit_requires_mounts_for: FULL_LETTERS, unit_mounts_for: FULL_LETTERS,
};
const FATAL_FILLS = ['exec', 'user_group_compat', 'user_group_strv_compat', 'working_directory', 'unit_path_printf!'];

/** What systemd of `context.version` does with this value. */
export function readValue(kind, value, context) {
  if (Object.hasOwn(FILLS, kind)) {
    const { bad } = fillSpecifiers(value, context, FILLS[kind]);
    if (bad) return FATAL_FILLS.includes(kind) && !value.startsWith('-') ? stop('specifier', bad) : skip('specifier', bad);
  }
  const reader = Object.hasOwn(READERS, kind) ? READERS[kind] : open;
  return typeof reader === 'function' ? reader(value, context) : reader;
}
export const checkedKind = (kind) => typeof READERS[kind] === 'function';
