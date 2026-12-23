// The rule set: what a rule can say, how it is written as nftables text, and the ready-made sets. Pure.
import { MAX_LIST, isExample, formatNet, parseNet } from "./addr.js?v=9f23131f69";

export const MAX_RULES = 24;
export const PROTOS = Object.freeze(["any", "tcp", "udp", "icmp", "icmpv6"]);
export const SOURCES_4 = Object.freeze(["admin4", "block4", "temp4"]);
export const SOURCES_6 = Object.freeze(["admin6", "block6", "temp6"]);
export const SRC = Object.freeze(["any", "admin4", "admin6", "block4", "block6", "temp4", "temp6"]);
export const CT = Object.freeze(["any", "new", "established", "invalid"]);
export const ICMP_TYPES = Object.freeze(["any", "echo", "nd"]);
export const VERDICTS = Object.freeze(["accept", "drop", "reject", "none"]);
export const PER = Object.freeze(["second", "minute", "hour"]);
export const LIMIT_BY = Object.freeze(["all", "ip", "ip6"]);
export const LIMIT_MAX = 10000;

const blank = Object.freeze({ iif: "any", proto: "any", ports: Object.freeze([]), icmp: "any", src: "any", ct: "any", limit: null, counter: false, verdict: "accept" });

/** Sorts and merges port ranges; nft refuses overlapping ones in a set. */
function mergePorts(ports) {
  const out = [];
  for (const [a, b] of [...ports].sort((x, y) => x[0] - y[0] || x[1] - y[1])) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
/** Reads "22, 80, 8000-8100": a list of [from, to], or null. An empty text is an empty list. */
export function parsePorts(raw) {
  const parts = String(raw ?? "").slice(0, 120).split(/[\s,]+/).filter(Boolean);
  if (parts.length > 8) return null;
  const ports = [];
  for (const part of parts) {
    const m = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(part);
    if (!m) return null;
    const a = Number(m[1]);
    const b = m[2] === undefined ? a : Number(m[2]);
    if (a < 1 || b > 65535 || a > b) return null;
    ports.push([a, b]);
  }
  return mergePorts(ports);
}
export const formatPorts = (ports) => ports.map(([a, b]) => (a === b ? String(a) : `${a}-${b}`)).join(", ");

const familyOf = (rule) => {
  const fams = new Set();
  if (rule.proto === "icmp") fams.add(4);
  if (rule.proto === "icmpv6") fams.add(6);
  if (SOURCES_4.includes(rule.src)) fams.add(4);
  if (SOURCES_6.includes(rule.src)) fams.add(6);
  if (rule.limit?.by === "ip") fams.add(4);
  if (rule.limit?.by === "ip6") fams.add(6);
  return fams;
};

/**
 * A complete rule from parts. Fields that make no sense together are put back to "any" (ports
 * without TCP or UDP; an IPv4 set in an ICMPv6 rule, which nft refuses as conflicting protocols).
 */
export function makeRule(parts = {}) {
  const r = { ...blank, ...parts, ports: mergePorts((parts.ports ?? []).map((p) => (Array.isArray(p) ? [...p] : [p, p]))) };
  if (r.limit) r.limit = { over: false, by: "all", burst: 5, ...r.limit };
  if (r.proto !== "tcp" && r.proto !== "udp") r.ports = [];
  if (r.proto !== "icmp" && r.proto !== "icmpv6") r.icmp = "any";
  if (r.proto === "icmp" && r.icmp === "nd") r.icmp = "any";
  if (familyOf(r).size > 1 && r.limit?.by !== undefined && r.limit?.by !== "all") r.limit = { ...r.limit, by: "all" };
  if (familyOf(r).size > 1) r.src = "any";
  if (r.verdict === "none") r.counter = true; // otherwise the rule would do nothing at all
  return Object.freeze(r);
}

const setElements = (values) => (values.length > 1 ? `{ ${values.join(", ")} }` : values[0]);
const ND_TYPES = "{ nd-neighbor-solicit, nd-neighbor-advert, nd-router-advert }";
const limitText = (l) => `limit rate ${l.over ? "over " : ""}${l.n}/${l.per} burst ${l.burst} packets`;

/** The parts of a rule in the order nft evaluates them: [[field, text], …]. The index names its dynamic set. */
export function ruleParts(rule, index) {
  const parts = [];
  if (rule.iif === "lo") parts.push(["iif", "iif lo"]);
  if (rule.proto === "tcp" || rule.proto === "udp") {
    parts.push(rule.ports.length ? ["ports", `${rule.proto} dport ${setElements(rule.ports.map((p) => formatPorts([p])))}`] : ["proto", `meta l4proto ${rule.proto}`]);
  } else if (rule.proto === "icmp") parts.push(rule.icmp === "echo" ? ["icmp", "icmp type echo-request"] : ["proto", "meta l4proto icmp"]);
  else if (rule.proto === "icmpv6") {
    const text = { echo: "icmpv6 type echo-request", nd: `icmpv6 type ${ND_TYPES}`, any: "meta l4proto ipv6-icmp" }[rule.icmp];
    parts.push([rule.icmp === "any" ? "proto" : "icmp", text]);
  }
  if (rule.src !== "any") parts.push(["src", `${rule.src.endsWith("6") ? "ip6" : "ip"} saddr @${rule.src}`]);
  if (rule.ct !== "any") parts.push(["ct", `ct state ${rule.ct === "established" ? "established,related" : rule.ct}`]);
  if (rule.limit) {
    const key = { ip: "ip saddr", ip6: "ip6 saddr & ffff:ffff:ffff:ffff::" }[rule.limit.by];
    parts.push(["limit", key ? `update @${limitSet(index)} { ${key} ${limitText(rule.limit)} }` : limitText(rule.limit)]);
  }
  if (rule.counter) parts.push(["counter", "counter"]);
  if (rule.verdict !== "none") parts.push(["verdict", rule.verdict]);
  return parts;
}
export const limitSet = (index) => `limit_r${index + 1}`;
export const ruleText = (rule, index) => ruleParts(rule, index).map(([, text]) => text).join(" ");

// --- The whole rule set ---------------------------------------------------------------------------------
export const TEMP_SECONDS = 600; // timeout of the sets temp4 and temp6

export const splitFamilies = (list) => [list.filter((x) => !x.includes(":")), list.filter((x) => x.includes(":"))];
export const EARLY = Object.freeze({ name: "prerouting", hook: "prerouting", priority: -300, text: "raw", rules: Object.freeze([makeRule({ src: "block4", counter: true, verdict: "drop" }), makeRule({ src: "block6", counter: true, verdict: "drop" })]) });
export const LATER = Object.freeze({ name: "later", hook: "input", priority: 10, text: "10", rules: EARLY.rules });

/** Every line of the file, with the rule it belongs to: { text, rule: "input:0" | null }. temp: [[address, seconds left]]. */
export function rulesetLines(config, temp = []) {
  const lines = [];
  const add = (depth, text, rule = null) => lines.push({ text: "\t".repeat(depth) + text, rule });
  const used = new Set(config.rules.map((r) => r.src));
  if (config.early || config.later) used.add("block4").add("block6");
  const [admin4, admin6] = splitFamilies(config.admin);
  const [block4, block6] = splitFamilies(config.block);
  const fixed = { admin4, admin6, block4, block6 };
  add(0, "#!/usr/sbin/nft -f");
  add(0, "table inet filter");
  add(0, "delete table inet filter");
  add(0, "");
  add(0, "table inet filter {");
  for (const [name, elements] of Object.entries(fixed)) {
    if (!used.has(name)) continue;
    add(1, `set ${name} {`);
    add(2, `type ${name.endsWith("6") ? "ipv6_addr" : "ipv4_addr"}`);
    add(2, "flags interval");
    add(2, "auto-merge");
    if (elements.length) add(2, `elements = { ${elements.join(", ")} }`);
    add(1, "}");
  }
  for (const name of ["temp4", "temp6"]) {
    if (!used.has(name)) continue;
    const elements = temp.filter(([a]) => a.includes(":") === (name === "temp6"));
    add(1, `set ${name} {`);
    add(2, `type ${name === "temp6" ? "ipv6_addr" : "ipv4_addr"}`);
    add(2, "flags timeout");
    add(2, "timeout 10m");
    if (elements.length) add(2, `elements = { ${elements.map(([a, left]) => `${a} expires ${Math.max(1, Math.round(left))}s`).join(", ")} }`);
    add(1, "}");
  }
  config.rules.forEach((rule, i) => {
    if (!rule.limit || rule.limit.by === "all") return;
    add(1, `set ${limitSet(i)} {`);
    add(2, `type ${rule.limit.by === "ip6" ? "ipv6_addr" : "ipv4_addr"}`);
    add(2, "size 65535");
    add(2, "flags dynamic,timeout");
    add(2, "timeout 1m");
    add(1, "}");
  });
  const chain = ({ name, hook, text, rules }, policy) => {
    add(1, `chain ${name} {`);
    add(2, `type filter hook ${hook} priority ${text}; policy ${policy};`, `${name}:policy`);
    rules.forEach((rule, i) => add(2, ruleText(rule, i), `${name}:${i}`));
    add(1, "}");
  };
  if (config.early) chain(EARLY, "accept");
  chain({ name: "input", hook: "input", text: "filter", rules: config.rules }, config.policy);
  if (config.later) chain(LATER, "accept");
  add(0, "}");
  return lines;
}
export const rulesetText = (config, temp) => `${rulesetLines(config, temp).map((l) => l.text).join("\n")}\n`;

// --- Ready-made rule sets -----------------------------------------------------------------------------------
const R = makeRule;
const EST = R({ ct: "established" });
const INVALID = R({ ct: "invalid", verdict: "drop" });
const LO = R({ iif: "lo" });
const ND = R({ proto: "icmpv6", icmp: "nd" });
const PING = [R({ proto: "icmp", icmp: "echo", limit: { n: 5, per: "second" } }), R({ proto: "icmpv6", icmp: "echo", limit: { n: 5, per: "second" } })];
const WEB = R({ proto: "tcp", ports: [80, 443] });
const SSH_ALL = R({ proto: "tcp", ports: [22] });
const SSH_ADMIN = [R({ proto: "tcp", ports: [22], src: "admin4" }), R({ proto: "tcp", ports: [22], src: "admin6" })];
const REST = R({ verdict: "none" });
const perSource = (by) => R({ proto: "tcp", ports: [80, 443], ct: "new", limit: { n: 5, per: "second", burst: 10, over: true, by }, counter: true, verdict: "drop" });

export const DEFAULT_ADMIN = Object.freeze(["192.0.2.10", "2001:db8:a::/64"]);
export const DEFAULT_BLOCK = Object.freeze(["203.0.113.192/27"]);
const preset = (rules, more = {}) => Object.freeze({ policy: "drop", rules: Object.freeze(rules), early: false, later: false, admin: DEFAULT_ADMIN, block: DEFAULT_BLOCK, ...more });
export const PRESETS = Object.freeze({
  web: preset([EST, INVALID, LO, ND, ...PING, SSH_ALL, WEB, REST]),
  adminssh: preset([EST, INVALID, LO, ND, ...PING, ...SSH_ADMIN, WEB, REST]),
  persource: preset([EST, INVALID, LO, ND, ...PING, ...SSH_ADMIN, perSource("ip"), perSource("ip6"), WEB, REST]),
  global: preset([EST, INVALID, LO, ND, ...PING, ...SSH_ADMIN, R({ proto: "tcp", ports: [80, 443], ct: "new", limit: { n: 20, per: "second", burst: 40 } }), REST]),
  blocklist: preset([EST, INVALID, LO, ND, ...PING, SSH_ALL, WEB, REST], { early: true }),
  twochains: preset([EST, INVALID, LO, ND, ...PING, SSH_ALL, WEB, REST], { later: true }),
  nond: preset([EST, INVALID, LO, ...PING, ...SSH_ADMIN, WEB, REST]),
  noestablished: preset([LO, ND, ...PING, ...SSH_ADMIN, WEB, REST]),
  nossh: preset([EST, INVALID, LO, ND, ...PING, WEB, REST]),
  open: preset([], { policy: "accept" }),
});
export const PRESET_IDS = Object.freeze(Object.keys(PRESETS));

// --- Short text for the address ---------------------------------------------------------------------------------
// One rule is nine fields with "." between: iif.proto.ports.icmp.src.ct.limit.counter.verdict
const letter = (list, value) => String(list.indexOf(value));
export function encodeRule(r) {
  const l = r.limit;
  return [r.iif === "lo" ? 1 : 0, letter(PROTOS, r.proto), r.ports.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join("_"), letter(ICMP_TYPES, r.icmp), letter(SRC, r.src), letter(CT, r.ct),
    l ? `${l.over ? "o" : "u"}${l.n}${l.per[0]}${l.burst}${{ all: "a", ip: "4", ip6: "6" }[l.by]}` : "", r.counter ? 1 : 0, letter(VERDICTS, r.verdict)].join(".");
}
/** The rule behind such a text, or null when any part of it is not exactly right. */
export function decodeRule(text) {
  const m = /^([01])\.([0-4])\.([\d_-]*)\.([0-2])\.([0-6])\.([0-3])\.((?:[ou]\d{1,5}[smh]\d{1,5}[a46])?)\.([01])\.([0-3])$/.exec(String(text));
  if (!m) return null;
  const ports = parsePorts(m[3].replaceAll("_", ","));
  if (!ports) return null;
  let limit = null;
  if (m[7]) {
    const l = /^([ou])(\d+)([smh])(\d+)([a46])$/.exec(m[7]);
    limit = checkLimit({ over: l[1] === "o", n: Number(l[2]), per: PER.find((p) => p[0] === l[3]), burst: Number(l[4]), by: { a: "all", 4: "ip", 6: "ip6" }[l[5]] });
    if (!limit) return null;
  }
  const rule = makeRule({ iif: m[1] === "1" ? "lo" : "any", proto: PROTOS[m[2]], ports, icmp: ICMP_TYPES[m[4]], src: SRC[m[5]], ct: CT[m[6]], limit, counter: m[8] === "1", verdict: VERDICTS[m[9]] });
  return encodeRule(rule) === text ? rule : null;
}
/** A limit with whole numbers from 1 to LIMIT_MAX, or null. */
export function checkLimit(l) {
  const whole = (n) => Number.isInteger(n) && n >= 1 && n <= LIMIT_MAX;
  return l && whole(l.n) && whole(l.burst) && PER.includes(l.per) && LIMIT_BY.includes(l.by) ? { over: Boolean(l.over), n: l.n, per: l.per, burst: l.burst, by: l.by } : null;
}
export const sameConfig = (a, b) => configKey(a) === configKey(b);
export const configKey = (c) => JSON.stringify([c.policy, c.early, c.later, c.admin, c.block, c.rules.map(encodeRule)]);
export const presetOf = (config) => PRESET_IDS.find((id) => sameConfig(PRESETS[id], config)) ?? null;
/** A list of example addresses, checked again (used for the address and stored data). */
export const checkNets = (list) => list.length <= MAX_LIST && list.every((x) => { const n = parseNet(x); return n && isExample(n) && formatNet(n) === x; });
