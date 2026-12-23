// A model of fail2ban 1.0.2: counting failures, banning, unbanning and longer bans for repeat
// offenders. It follows the code of the real program (failmanager.py, ticket.py, banmanager.py,
// observer.py) and is compared with it in tests/f2b-replay.json. Pure; time in seconds.
import { addr, contains, parseNet } from "./addr.js?v=37851ccf2d";

/** The values in the upstream jail.conf, in seconds. */
export const DEFAULTS = Object.freeze({ maxretry: 5, findtime: 600, bantime: 600 });
export const JAILS = Object.freeze(["sshd", "apache-auth"]);
export const JAIL_PORTS = Object.freeze({ sshd: Object.freeze([22]), "apache-auth": Object.freeze([80, 443]) });
const MAX_SOURCES = 5000;

/** Python's round(): a half goes to the even neighbour. */
export function pyRound(x) {
  const low = Math.floor(x);
  const rest = x - low;
  if (rest !== 0.5) return Math.round(x);
  return low % 2 === 0 ? low : low + 1;
}
/** The length of the next ban for an address that has been banned `count` times: bantime × 1, 2, 4, 8 … */
export const nextBanTime = (bantime, count) => Math.max(bantime, bantime * 2 ** Math.min(count, 20));
/** With bantime.increment a failure from a known offender counts as 2, 3, 5, 9 … (at most maxretry). */
export const failureWeight = (count, maxretry) => (count > 0 ? Math.min(2 ** Math.min(count, 20) / 2 + 1, maxretry) : 1);

/** config: { maxretry, findtime, bantime, increment, ignore: [addresses or networks] }. */
export function makeJail(name, config) {
  return { name, config, ignore: config.ignore.map(parseNet), failures: new Map(), bans: new Map(), history: new Map() };
}
/** New settings for a jail that is running; what it has counted and banned is kept. */
export function configureJail(jail, config) {
  jail.config = config;
  jail.ignore = config.ignore.map(parseNet);
}

/** Forgets old failures and lifts the bans that are over. Returns the addresses that were unbanned. */
export function service(jail, now) {
  for (const [ip, f] of jail.failures) if (f.last <= now - jail.config.findtime) jail.failures.delete(ip);
  const lifted = [];
  for (const [ip, ban] of jail.bans) {
    if (now > ban.start + ban.length) {
      jail.bans.delete(ip);
      lifted.push(ip);
    }
  }
  return lifted;
}
export const isIgnored = (jail, ip) => jail.ignore.some((net) => contains(net, addr(ip)));

/** Adds failures to an address; returns the count, which may be an estimate (see below). */
function count(jail, ip, now, weight, known = false) {
  const { findtime } = jail.config;
  let f = jail.failures.get(ip);
  if (!f) {
    if (known) return 0;
    if (jail.failures.size >= MAX_SOURCES) jail.failures.delete(jail.failures.keys().next().value);
    f = { first: now, last: now, n: 0 };
    jail.failures.set(ip, f);
  } else if (now > f.last) {
    // When the first failure is older than findtime, fail2ban does not drop single failures: it
    // scales the count down to what the same rate would have given within findtime.
    if (f.first < now - findtime) {
      f.n = pyRound((f.n / (now - f.first)) * findtime);
      f.first = now - findtime;
    }
    f.last = now;
  }
  f.n += weight;
  return f.n;
}
function ban(jail, ip, now) {
  jail.failures.delete(ip);
  const running = jail.bans.get(ip);
  if (running) {
    // Its failures still reach the log (a proxy, for example): the ban that is running gets longer.
    running.length = Math.max(running.length, now + jail.config.bantime - running.start);
    return null;
  }
  const before = jail.config.increment ? (jail.history.get(ip) ?? 0) : 0;
  const length = before > 0 ? nextBanTime(jail.config.bantime, before) : jail.config.bantime;
  jail.history.set(ip, before + 1);
  const made = { ip, start: now, length, count: before + 1 };
  jail.bans.set(ip, made);
  return made;
}

/** One log line that matched the filter. Returns { ignored, count, ban: {…} | null }. */
export function addFailure(jail, ip, now) {
  if (isIgnored(jail, ip)) return { ignored: true, count: 0, ban: null };
  const { maxretry, increment } = jail.config;
  let n = count(jail, ip, now, 1);
  if (n >= maxretry) return { ignored: false, count: n, ban: ban(jail, ip, now) };
  const before = jail.history.get(ip) ?? 0;
  if (increment && before > 0) {
    const weight = failureWeight(before, maxretry);
    n = count(jail, ip, now, weight - 1, true);
    if (n >= maxretry) return { ignored: false, count: n, ban: ban(jail, ip, now) };
  }
  return { ignored: false, count: n, ban: null };
}
export const isBanned = (jail, ip) => jail.bans.has(ip);

// --- Text --------------------------------------------------------------------------------------------------
export const TIMES = Object.freeze([60, 600, 3600, 43200]);
export const formatTime = (s) => (s % 3600 === 0 ? `${s / 3600}h` : `${s / 60}m`);

/** jail.local as it would be written for a server where the web log is a file and sshd logs to the journal. */
export function jailLocal(f2b) {
  const { config, jails, edge } = f2b;
  const lines = [
    "[DEFAULT]",
    "banaction = nftables",
    "banaction_allports = nftables[type=allports]",
    `maxretry = ${config.maxretry}`,
    `findtime = ${formatTime(config.findtime)}`,
    `bantime = ${formatTime(config.bantime)}`,
    ...(config.increment ? ["bantime.increment = true"] : []),
    `ignoreip = 127.0.0.1/8 ::1${config.ignore.map((x) => ` ${x}`).join("")}`,
    "",
    "[sshd]",
    `enabled = ${jails.sshd}`,
    "backend = systemd",
    "",
    "[apache-auth]",
    `enabled = ${jails["apache-auth"]}`,
    "backend = auto",
  ];
  if (edge) lines.push("# your own action, that asks the proxy to block <ip>", "action = proxy-block");
  return `${lines.join("\n")}\n`;
}

export const setName = (jail, ip) => `${ip.includes(":") ? "addr6-set" : "addr-set"}-${jail}`;
/** The table that fail2ban's own nftables action has made so far, as `nft list table inet f2b-table` shows it. */
export function f2bTable(jails) {
  const sets = [];
  const rules = [];
  for (const jail of jails) {
    for (const v6 of [false, true]) {
      if (![...jail.history.keys()].some((ip) => ip.includes(":") === v6)) continue; // made at the first ban
      const name = `${v6 ? "addr6-set" : "addr-set"}-${jail.name}`;
      const elements = [...jail.bans.keys()].filter((ip) => ip.includes(":") === v6);
      sets.push(`\tset ${name} {`, `\t\ttype ${v6 ? "ipv6_addr" : "ipv4_addr"}`, ...(elements.length ? [`\t\telements = { ${elements.join(", ")} }`] : []), "\t}", "");
      const ports = JAIL_PORTS[jail.name];
      rules.push(`\t\ttcp dport ${ports.length > 1 ? `{ ${ports.join(", ")} }` : ports[0]} ${v6 ? "ip6" : "ip"} saddr @${name} reject with ${v6 ? "icmpv6" : "icmp"} port-unreachable`);
    }
  }
  if (!sets.length) return "";
  return `${["table inet f2b-table {", ...sets, "\tchain f2b-chain {", "\t\ttype filter hook input priority filter - 1; policy accept;", ...rules, "\t}", "}"].join("\n")}\n`;
}
