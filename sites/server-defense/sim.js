// The whole server: traffic → nftables → socket → sshd or Apache → log → fail2ban → an nft set. Pure.
// nextPacket() sends one packet all the way and returns a record of what happened at every stage.
import { addTemp, filterPacket, forget, loadRules, makeKernel } from "./netfilter.js?v=9f23131f69";
import { DEFAULTS, JAILS, JAIL_PORTS, addFailure, configureJail, isBanned, makeJail, service, setName } from "./fail2ban.js?v=9f23131f69";
import { ADMIN4, MONITOR, PROBES, PROXY, SERVER4, SERVER6, isHostile, isNeutral, makeTraffic } from "./scenarios.js?v=9f23131f69";

/** The stages in the order a packet can pass them. */
export const STAGES = Object.freeze(["nic", "prerouting", "f2b", "input", "later", "socket", "app", "log", "filter", "jail", "set"]);
export const IGNORABLE = Object.freeze({ admin: ADMIN4, monitor: MONITOR, proxy: PROXY });
export const DEFAULT_F2B = Object.freeze({ sshd: true, apache: true, maxretry: DEFAULTS.maxretry, findtime: DEFAULTS.findtime, bantime: DEFAULTS.bantime, increment: false, ignore: Object.freeze([]), edge: false });
export const DEFAULT_WEB = Object.freeze({ deny: true, remoteip: false });
/** Made up for this page: how many requests the small web server can answer in one second. */
export const CAPACITY = 25;
const KEEP_RECORDS = 60;
const KEEP_MARKS = 1500;
const START = Date.UTC(2027, 0, 12, 3, 14, 0);

const jailConfig = (f) => ({ maxretry: f.maxretry, findtime: f.findtime, bantime: f.bantime, increment: f.increment, ignore: ["127.0.0.0/8", "::1", ...f.ignore.map((k) => IGNORABLE[k])] });
const enabled = (sim, name) => (name === "sshd" ? sim.f2b.sshd : sim.f2b.apache);
/** The jails whose bans end up in fail2ban's own table on this server. */
export const localJails = (sim) => JAILS.filter((n) => enabled(sim, n) && !(n === "apache-auth" && sim.f2b.edge)).map((n) => sim.jails[n]);

export function makeSim({ scenario, seed, config, f2b = DEFAULT_F2B, web = DEFAULT_WEB }) {
  const traffic = makeTraffic(scenario, seed);
  return {
    scenario, seed, f2b, web, traffic,
    at: 0, // the next event
    now: 0,
    sent: 0,
    mixed: false, // were the settings changed while the traffic was running?
    lines: 0, // log lines written, and how many of them matched a filter that is on
    matches: 0,
    kernel: makeKernel(config, 0),
    jails: Object.fromEntries(JAILS.map((n) => [n, makeJail(n, jailConfig(f2b))])),
    dead: new Set(), // connections that never opened, or were cut
    neighbour: false, // has the router found the server's link address (IPv6)?
    needsNeighbour: traffic.events.some((e) => e.kind === "nd"),
    busy: [], // times of the requests Apache answered during the last second
    score: { legit: 0, legitOk: 0, hostile: 0, hostileStopped: 0, requests: 0, handled: 0 },
    records: [],
    marks: { failures: [], bans: [] }, // for the timeline
    facts: new Set(), // things that have happened, for the missions
  };
}
export const isDone = (sim) => sim.at >= sim.traffic.events.length;

const changed = (sim) => {
  if (sim.sent) sim.mixed = true;
};
/** Loads other rules while the traffic goes on, like `nft -f`: open connections stay. */
export function setRules(sim, config) {
  changed(sim);
  loadRules(sim.kernel, config, sim.now);
}
export function setF2b(sim, f2b) {
  changed(sim);
  sim.f2b = f2b;
  for (const name of JAILS) {
    configureJail(sim.jails[name], jailConfig(f2b));
    if (!enabled(sim, name)) {
      endMarks(sim, name, [...sim.jails[name].bans.keys()], sim.now);
      sim.jails[name].bans.clear();
      sim.jails[name].failures.clear();
    }
  }
}
export const setWeb = (sim, web) => {
  changed(sim);
  sim.web = web;
};
/** Puts an address in the set temp4 or temp6 for ten minutes. */
export const blockForNow = (sim, address) => addTemp(sim.kernel, address, sim.now);

// --- Log lines ------------------------------------------------------------------------------------------------
const two = (n) => String(n).padStart(2, "0");
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function stamps(t) {
  const d = new Date(START + Math.floor(t) * 1000);
  const clock = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`;
  const day = two(d.getUTCDate());
  return { journal: `Jan ${day} ${clock}`, access: `${day}/Jan/2027:${clock} +0000`, error: `${DAYS[d.getUTCDay()]} Jan ${day} ${clock}.${String(Math.floor((t % 1) * 1e6)).padStart(6, "0")} 2027` };
}
const sshd = (t, event, text) => ({ file: "journal", text: `${stamps(t).journal} srv sshd[${1200 + event.c}]: ${text}` });
const access = (t, ip, path, status) => ({ file: "access.log", text: `${ip} - - [${stamps(t).access}] "GET ${path} HTTP/1.1" ${status} ${status === 200 ? 5120 : 437}` });
const denied = (t, ip, port, path) => ({ file: "error.log", text: `[${stamps(t).error}] [authz_core:error] [pid 811:tid 811] [client ${ip}:${port}] AH01630: client denied by server configuration: /var/www/html${path}` });

// --- The programs behind the sockets -----------------------------------------------------------------------------
function runSshd(sim, e, record) {
  if (e.kind === "syn") return "handshake";
  if (e.kind === "data") return "session";
  const from = `from ${e.src} port ${e.sport} ssh2`;
  if (e.ok) {
    record.logs.push(sshd(e.t, e, `Accepted publickey for ${e.user} ${from}`));
    return "login";
  }
  // An unknown user gives two lines, and fail2ban's filter counts both.
  if (e.user === "test") record.logs.push(sshd(e.t, e, `Invalid user test from ${e.src} port ${e.sport}`));
  record.logs.push(sshd(e.t, e, `Failed password for ${e.user === "test" ? "invalid user " : ""}${e.user} ${from}`));
  report(sim, record, "sshd", e.src, e.user === "test" ? 2 : 1);
  return "authfail";
}
function runApache(sim, e, record) {
  if (e.kind === "syn") return "handshake";
  sim.busy = sim.busy.filter((t) => t > e.t - 1);
  if (sim.busy.length >= CAPACITY) return "overload";
  sim.busy.push(e.t);
  sim.score.handled += 1;
  // Behind a proxy the socket only knows the proxy; mod_remoteip takes the visitor from X-Forwarded-For.
  const real = e.via && sim.web.remoteip;
  const ip = real ? e.client : e.src;
  const forbidden = e.path === "/server-status" || (sim.web.deny && PROBES.includes(e.path));
  const status = forbidden ? 403 : PROBES.includes(e.path) || e.path.endsWith(".zip") ? 404 : 200;
  record.logs.push(access(e.t, ip, e.path, status));
  record.status = status;
  if (forbidden) {
    record.logs.push(denied(e.t, ip, real ? 0 : e.sport, e.path));
    report(sim, record, "apache-auth", ip, 1);
  }
  return { 200: "ok", 403: "denied", 404: "missing" }[status];
}

// --- fail2ban --------------------------------------------------------------------------------------------------------
function endMarks(sim, jail, ips, now) {
  for (const ip of ips) {
    const mark = sim.marks.bans.findLast((m) => m.jail === jail && m.ip === ip);
    if (mark && now < mark.end) mark.end = now;
  }
}
/** Log lines that match a filter: the jail counts them, and may ban. */
function report(sim, record, name, ip, lines) {
  if (!enabled(sim, name)) return;
  const jail = sim.jails[name];
  for (let i = 0; i < lines; i += 1) {
    const result = addFailure(jail, ip, record.t);
    record.failures.push({ jail: name, ip, ...result });
    if (!result.ignored && sim.marks.failures.length < KEEP_MARKS) sim.marks.failures.push({ t: record.t, jail: name, ip });
    if (result.ban) {
      sim.marks.bans.push({ jail: name, ip, start: record.t, end: record.t + result.ban.length, count: result.ban.count });
      sim.facts.add(`ban:${ip}`);
      if (result.ban.count > 1) sim.facts.add("longer");
    } else if (jail.bans.has(ip)) {
      const mark = sim.marks.bans.findLast((m) => m.jail === name && m.ip === ip);
      if (mark) mark.end = jail.bans.get(ip).start + jail.bans.get(ip).length;
    }
  }
}
function lift(sim, now) {
  const lifted = [];
  for (const name of JAILS) for (const ip of service(sim.jails[name], now)) lifted.push({ jail: name, ip });
  for (const { ip } of lifted) sim.facts.add(`unban:${ip}`);
  return lifted;
}

// --- One packet ---------------------------------------------------------------------------------------------------------
function toPacket(e) {
  const v6 = e.src.includes(":");
  const p = { src: e.src, dst: v6 ? SERVER6 : SERVER4, sport: e.sport, iif: "eth0" };
  if (e.kind === "ping") return { ...p, proto: v6 ? "icmpv6" : "icmp", icmp: "echo" };
  if (e.kind === "nd") return { ...p, proto: "icmpv6", icmp: e.icmp };
  if (e.kind === "probe") return { ...p, proto: e.proto, dport: e.port, flags: e.flags };
  return { ...p, proto: "tcp", dport: e.port, flags: e.kind === "syn" ? "S" : "A" };
}
const SERVICES = { 22: "sshd", 80: "apache", 443: "apache" };
/** Does the event count in the score? Opening a connection and neighbour discovery are only means to an end. */
const isUnit = (e) => e.kind !== "syn" && e.kind !== "nd" && !isNeutral(e.role);

function settle(sim, e, record) {
  const { score } = sim;
  const reached = record.stop === null;
  if (e.kind === "syn") {
    if (reached) return;
    // The connection never opens, so everything that was going to be sent in it fails.
    sim.dead.add(e.c);
    for (const later of sim.traffic.events.filter((x) => x.c === e.c && isUnit(x))) unit(sim, later, false);
    return;
  }
  if (isUnit(e)) unit(sim, e, reached && record.end !== "overload" && record.end !== "closed", record.end === "overload");
  if (score.handled > score.requests) score.requests = score.handled;
}
function unit(sim, e, good, overload = false) {
  const { score } = sim;
  if (e.kind === "req") score.requests += 1;
  if (isHostile(e.role)) {
    score.hostile += 1;
    if (!good && !overload) score.hostileStopped += 1;
  } else {
    score.legit += 1;
    if (good) score.legitOk += 1;
  }
}

/** Sends the next packet. Returns its record, or null when the traffic is over. */
export function nextPacket(sim) {
  const { events } = sim.traffic;
  while (!isDone(sim) && sim.dead.has(events[sim.at].c)) sim.at += 1;
  if (isDone(sim)) {
    sim.now = Math.max(sim.now, sim.traffic.end);
    return null;
  }
  const e = events[sim.at];
  sim.at += 1;
  sim.sent += 1;
  sim.now = e.t;
  const record = { n: sim.sent, t: e.t, event: e, packet: toPacket(e), lifted: lift(sim, e.t), result: null, stop: null, end: null, status: null, logs: [], failures: [], path: ["nic"] };
  sim.records.push(record);
  if (sim.records.length > KEEP_RECORDS) sim.records.shift();
  travel(sim, e, record);
  settle(sim, e, record);
  sim.lines += record.logs.length;
  sim.matches += record.failures.length;
  if (isDone(sim)) sim.now = Math.max(sim.now, sim.traffic.end);
  return record;
}
function travel(sim, e, record) {
  const stopAt = (stage, end) => Object.assign(record, { stop: stage, end });
  if (e.via && sim.f2b.edge && sim.f2b.apache && isBanned(sim.jails["apache-auth"], e.client)) {
    sim.facts.add("edge");
    return stopAt("nic", "edge");
  }
  if (sim.needsNeighbour && e.kind !== "nd" && e.src.includes(":") && !sim.neighbour) return stopAt("nic", "unreachable");
  const service_ = SERVICES[record.packet.dport];
  const locals = localJails(sim);
  const table = locals.some((jail) => jail.history.size > 0); // fail2ban makes its table at the first ban
  const bans = table
    ? (p) => {
        if (p.proto !== "tcp") return null;
        const jail = locals.find((j) => JAIL_PORTS[j.name].includes(p.dport) && isBanned(j, p.src));
        return jail ? setName(jail.name, p.src) : null;
      }
    : null;
  const result = filterPacket(sim.kernel, record.packet, e.t, { bans });
  record.result = result;
  for (const chain of result.chains) record.path.push(chain.chain);
  if (!record.path.includes("prerouting")) record.path.splice(1, 0, "prerouting"); // conntrack is there in any case
  if (result.verdict !== "accept") {
    if (e.kind === "nd" && e.icmp === "ns") sim.neighbour = false;
    if (result.chains.at(-1).chain === "later" && result.chains.some((c) => c.chain === "input" && c.verdict === "accept")) sim.facts.add("twochains");
    return stopAt(result.chains.at(-1).chain, result.verdict);
  }
  record.path.push("socket");
  if (sim.facts.has(`unban:${e.src}`)) sim.facts.add("returned");
  if (e.kind === "nd") {
    if (e.icmp === "ns") sim.neighbour = true;
    record.end = "nd";
    return undefined;
  }
  if (e.kind === "ping") {
    record.end = "pong";
    return undefined;
  }
  if (e.kind === "probe" && (!service_ || e.flags === "F")) {
    forget(sim.kernel, record.packet);
    return stopAt("socket", "closed");
  }
  record.path.push("app");
  record.end = service_ === "sshd" ? runSshd(sim, e, record) : runApache(sim, e, record);
  if (record.logs.length) record.path.push("log");
  if (record.failures.length) record.path.push("filter", "jail");
  if (record.failures.some((f) => f.ban)) record.path.push("set");
  return undefined;
}

/** Sends everything that is left. */
export function runToEnd(sim) {
  let last = null;
  for (let record = nextPacket(sim); record; record = nextPacket(sim)) last = record;
  return last;
}
/** Shares from 0 to 1, or null when there is nothing to count yet. */
export function shares({ score }) {
  const part = (a, b) => (b > 0 ? a / b : null);
  return { legit: part(score.legitOk, score.legit), hostile: part(score.hostileStopped, score.hostile), spared: part(score.requests - score.handled, score.requests) };
}
