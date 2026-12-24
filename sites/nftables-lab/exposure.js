// Which ports are open, and to whom. A stranger is not honest: besides the port that he wants to reach he chooses
// his own port, extra TCP flags, headers in front of the first one in IPv6, and whom on the network a UDP packet is
// sent to. A port counts as closed only if none of that opens it. Pure; the texts are in text.js and messages.js.
import { formatAddress, parseAddress } from "./addr.js?v=7b76a23bcf";
import { reachable } from "./compile.js?v=7b76a23bcf";
import { evaluate, transform } from "./engine.js?v=7b76a23bcf";
import { everywhere, judge, places, points } from "./login.js?v=7b76a23bcf";
import { makePacket } from "./packet.js?v=7b76a23bcf";

export const PROBE_DEFAULTS = Object.freeze({ iif: "eth0", admin: "198.51.100.7", port: 22 });
export const HERE4 = "192.0.2.10";
export const HERE6 = "2001:db8:1::10";
export const AWAY4 = "203.0.113.77";
export const AWAY6 = "2001:db8:ffff::77";
export const ODD_PORT = 47123; // a port that hardly any rule names
const REPLY_PORTS = [32768, 60999]; // where Linux takes the port of an outgoing connection from
const ORDINARY = [1024, 65535]; // where programs that call out have their own port
const EVERY_PORT = [0, 65535];

/** Does the packet get through at least while the limits are fresh and nothing has timed out? */
export const opens = (state) => ["ok", "stalls", "mayStall", "ends", "mayEnd"].includes(state);

/** Counts the work, and answers "cannot tell" when it has been used up. */
export class Meter {
  constructor(model, work) {
    this.model = model;
    this.left = work;
    this.floor = 0; // what has to be left for the checks that follow
    this.out = false;
    this.places = new Map();
    this.ask = (m, packet, options) => {
      if (this.left <= this.floor) {
        this.out = true;
        return { verdict: "unknown", possible: ["accept", "drop", "reject"], chains: [], filled: new Set(), limited: [], unsure: [{ reason: "budget", args: {} }], end: {}, lost: "budget" };
      }
      const run = evaluate(m, packet, { ...options, readable: true, trace: false });
      this.left -= run.work + 20;
      return run;
    };
  }
  /** Runs a check that has to leave a share of the work to the others. Returns [result, was it cut short?]. */
  within(share, check) {
    this.floor = share;
    this.out = false;
    const result = check();
    return [result, this.out];
  }
  /** Addresses of the server, or of the sender with whose: "sender", and ports that together stand for all of them. */
  placesFor(spec) {
    const key = JSON.stringify(spec);
    if (!this.places.has(key)) this.places.set(key, places(this.model, spec));
    return this.places.get(key);
  }
  /** One packet in every circumstance. */
  judge(packet, start, { flooded, ...options } = {}) {
    return judge((mode) => this.ask(this.model, packet, { ...options, ...mode, start }), flooded);
  }
  /**
   * One packet in every circumstance and for every address and port: { packet, state, any, fresh, full, split, some },
   * where some has the addresses at which it gets through from any port, if that differs.
   * side, port: the fields with the server's own address and with the port that somebody chose freely, if any;
   * among: { own, other }, see places: then port is the field with the address of the other end;
   * start: other fields it begins with; ports: what the port is chosen from; options: for the engine, and flooded: see judge.
   */
  probe(input, [side, port, among = {}] = [], { ports, start = {}, ...options } = {}) {
    const { packet } = makePacket(input);
    const local = side === "saddr" || port === "dport";
    const { results, split, pairs } = everywhere(
      () => (side || port ? this.placesFor({ fam: packet.fam, ports: ports ?? (local ? REPLY_PORTS : ORDINARY), local, ...among }) : null),
      (address, chosen) => this.judge(packet, { ...start, ...(side ? { [side]: address } : {}), ...(port ? { [port]: chosen } : {}) }, options),
      (r) => !["unsure", "mayStall", "mayEnd"].includes(r.state),
      (r) => r.state,
    );
    if (results.length === 1) return { packet: input, split, ...results[0] };
    const shut = new Set(pairs.filter((_, i) => !opens(results[i].state)).map(([address]) => address));
    return { packet: input, split, some: new Set(pairs.map(([address]) => address).filter((address) => !shut.has(address))), ...(results.find((r) => r.state === "unsure") ?? results.find((r) => !opens(r.state)) ?? results[0]), state: "unsure" };
  }
}

/** The line that lets a packet in, or stops it. */
export function decidedLine(result) {
  const last = [...(result.fresh ?? result.any).chains].reverse().find((c) => c.by.length);
  const by = last?.by.at(-1);
  if (!by) return null;
  return by.policy ? (by.policy.policy?.line ?? by.policy.line) : by.rule.line;
}

/** Calls each(field, rule) for every field that rules ask incoming packets about. */
function* asked(model) {
  for (const base of model.bases) {
    if (!["prerouting", "input"].includes(base.base.hook)) continue;
    for (const chain of reachable(base)) for (const rule of chain.rules) for (const stmt of rule.stmts) for (const f of stmt.fields ?? []) yield f.field;
  }
}

/** Do these ranges together hold every public address? Then a rule that names them speaks of anyone. */
function everyone(fam, parts) {
  const size = ([from, to]) => Number(to - from) + 1;
  if (parts.reduce((n, p) => n + size([p.lo, p.hi]), 0) < PUBLIC[fam].reduce((n, span) => n + size(span), 0)) return false;
  const sorted = [...parts].sort((a, b) => (a.lo < b.lo ? -1 : a.lo > b.lo ? 1 : 0));
  return PUBLIC[fam].every(([from, to]) => {
    let next = from;
    for (const p of sorted) {
      if (p.lo > next) break;
      if (p.hi >= to) return true;
      if (p.hi >= next) next = p.hi + (fam === 4 ? 1 : 1n);
    }
    return false;
  });
}
/**
 * Addresses for a stranger: { 4, 6 }, the first of a list that no rule for incoming packets names, or null. Ranges
 * that hold every address name nobody.
 */
export function strangers(model) {
  const tests = { 4: [], 6: [] };
  for (const base of model.bases) {
    const theirs = { prerouting: "saddr", input: "saddr", output: "daddr", postrouting: "daddr" }[base.base.hook];
    if (!theirs) continue;
    for (const chain of reachable(base)) for (const rule of chain.rules) for (const s of rule.stmts) {
      (s.fields ?? []).forEach((f, i) => {
        const fam = { ipv4_addr: 4, ipv6_addr: 6 }[f.type];
        const elements = s.set ? s.set.elements : s.test?.elements;
        if (!fam || !elements || f.field !== theirs) return;
        const parts = elements.map((e) => e.parts[i]).filter((p) => p?.lo !== undefined && !p.any);
        if (f.ops.length || !everyone(fam, parts)) tests[fam].push([f.ops, parts]);
      });
    }
  }
  const free = (fam, value) => tests[fam].every(([ops, parts]) => {
    const v = transform(value, ops);
    return !parts.some((p) => p.lo <= v && v <= p.hi);
  });
  const far = (fam, list) => {
    const v = list.map((a) => parseAddress(a).value).find((x) => free(fam, x));
    return v === undefined ? null : formatAddress(fam, v);
  };
  return {
    4: far(4, [AWAY4, ...Array.from({ length: 222 }, (_, i) => `${i + 1}.77.77.77`).filter((a) => !/^(10|127|100|169|172|192)\./.test(a))]),
    6: far(6, [AWAY6, ...Array.from({ length: 60 }, (_, i) => `2${(i * 17 + 0x100).toString(16).padStart(3, "0")}:77::77`)]),
  };
}

// What may stand before the TCP or UDP header in IPv6 and still be let through by the kernel: hop-by-hop options,
// a routing header that has been used up, a fragment header with the whole packet in it, and destination options.
const HEADERS = [0, 43, 44, 60];
// Tracking takes the fragment header away before most rules see it, so nothing is promised on the strength of it.
const SURE_HEADERS = HEADERS.filter((h) => h !== 44);
const SPARE = ["psh", "urg", "ecn", "cwr"];
const FLAGS = Array.from({ length: 15 }, (_, i) => ["syn", ...SPARE.filter((_, k) => (i + 1) & (1 << k))].join());
const FRAMES = [1, 2]; // to everyone on the network, to a group
const GROUPS = { 4: [[0xe0000000, 0xefffffff], [0xffffffff, 0xffffffff]], 6: [[0xffn << 120n, (1n << 128n) - 1n]] };

/** Neighbouring values that are treated alike, as ranges: chosen from starts, each good up to the next one. */
function rangesOf(chosen, starts, last) {
  const out = [];
  starts.forEach((from, i) => {
    if (!chosen.has(from)) return;
    const to = i + 1 < starts.length ? starts[i + 1] - 1 : last;
    if (out.length && out.at(-1)[1] === from - 1) out.at(-1)[1] = to;
    else out.push([from, to]);
  });
  return out;
}

/** Who can reach a port, for one kind of packet: see openPorts. */
class Exposure {
  constructor(model, iif, away, meter) {
    Object.assign(this, { model, iif, away, meter, asks: new Set(asked(model)) });
  }
  packet(proto, fam, dport, more = {}) {
    return { path: "in", iif: this.iif, saddr: this.away[fam], daddr: fam === 4 ? HERE4 : HERE6, proto, sport: 51000, dport, flags: proto === "tcp" ? "syn" : undefined, ct: "new", ...more };
  }
  /** Is the port closed whatever the sender chooses, or has sent before? With named: even from the addresses that rules name. */
  closed(proto, fam, dport, { named = false, daddr } = {}) {
    const first = fam === 6 && this.asks.has("nexthdr") ? [undefined, ...HEADERS] : [undefined];
    const start = named ? { saddr: undefined } : {};
    return first.every((nexthdr) => this.meter.probe(this.packet(proto, fam, dport, daddr ? { daddr } : {}), daddr ? [null, "sport"] : ["daddr", "sport"], { ports: EVERY_PORT, start, flooded: true, wild: true, twist: { nexthdr } }).state === "blocked");
  }
  /** One way to get in with a choice that an ordinary program does not make, or null. known: addresses that are open. */
  trick(proto, fam, dport, known = new Set()) {
    const ways = [
      { choose: "sport" },
      ...(proto === "tcp" && this.asks.has("flags") ? FLAGS.map((flags) => ({ choose: "flags", flags })) : []),
      ...(fam === 6 && this.asks.has("nexthdr") ? SURE_HEADERS.map((nexthdr) => ({ choose: "header", twist: { nexthdr } })) : []),
      ...(proto === "udp" && this.asks.has("pkttype") ? FRAMES.map((frame) => ({ choose: "group", twist: { frame } })) : []),
    ];
    const pairs = (this.meter.placesFor({ fam, ports: EVERY_PORT })?.pairs ?? [[undefined, undefined]]).filter(([address]) => !known.has(address));
    const starts = [...new Set(pairs.map(([, p]) => p))].sort((a, b) => a - b);
    for (const { choose, flags, twist } of ways) {
      const { packet } = makePacket(this.packet(proto, fam, dport, flags ? { flags } : {}));
      const good = new Map();
      for (const [daddr, sport] of pairs) {
        if (good.has(sport)) continue;
        const r = this.meter.judge(packet, { daddr, sport }, { twist });
        if (opens(r.state)) good.set(sport, decidedLine(r));
      }
      if (!good.size) continue;
      const from = (list) => {
        const sports = list.has(undefined) ? null : rangesOf(list, starts, EVERY_PORT[1]);
        return sports?.length === 1 && sports[0][0] === 0 && sports[0][1] === EVERY_PORT[1] ? null : sports;
      };
      const sports = from(good);
      const by = [...new Set(good.values())].map((line) => ({ line, sports: from(new Map([...good].filter(([, l]) => l === line))) }));
      if (choose === "sport" && !sports) return { kind: "some" }; // it was the address of the server that mattered
      return choose === "group" ? { kind: "group" } : { kind: "trick", choose, sports, by };
    }
    return null;
  }
  /** Packets to a group or to everyone on the network. TCP throws them away. */
  group(fam, dport) {
    const states = this.groups(fam).map((daddr) => {
      if (this.closed("udp", fam, dport, { daddr })) return "blocked";
      const r = this.meter.probe(this.packet("udp", fam, dport, { daddr }), [null, "sport"], { ports: EVERY_PORT });
      return opens(r.state) ? "open" : "unknown";
    });
    return states.includes("open") ? { kind: "group" } : states.includes("unknown") ? { kind: "unknown" } : null;
  }
  /** Group addresses that stand for all of them. */
  groups(fam) {
    if (!this.asks.has("daddr") && !this.asks.has("pkttype")) return [];
    this.meter.groups ??= {};
    return (this.meter.groups[fam] ??= (points(this.model, { prerouting: ["daddr"], input: ["daddr"] }, GROUPS[fam], null) ?? GROUPS[fam].map(([from]) => from)).map((v) => formatAddress(fam, v)));
  }
  look(proto, fam, dport) {
    const plain = this.meter.probe(this.packet(proto, fam, dport), ["daddr", "sport"]);
    if (opens(plain.state)) return { kind: "pass" };
    if (plain.some?.size || !this.closed(proto, fam, dport)) return this.trick(proto, fam, dport, plain.some) ?? { kind: plain.some?.size ? "some" : "unknown" };
    const group = proto === "udp" ? this.group(fam, dport) : null;
    if (group) return group;
    if (!this.asks.has("saddr")) return null;
    const goals = [undefined, ...(proto === "udp" ? this.groups(fam) : [])];
    return goals.every((daddr) => this.closed(proto, fam, dport, { named: true, daddr })) ? null : { kind: "named" };
  }
}

/**
 * Ports where new connections are let in: { ranges: [{ proto, fam, kind, from, to, … }], upTo }. The kinds:
 *   pass     from anywhere
 *   some     only at some of the server's addresses
 *   trick    to anyone who chooses something: choose is "sport" with the ranges in sports, "flags" or "header"
 *   group    UDP packets to a group or to everyone on the network
 *   unknown  the page cannot tell
 *   named    closed to strangers, but perhaps not to all the addresses that rules name
 * by: the lines that a trick uses, each with its source ports. upTo: the last port that was tried. who: the strangers that were tried.
 * strangers: was there one for IPv4 and one for IPv6?
 */
export function openPorts(model, { iif } = {}, meter = new Meter(model, 2_000_000)) {
  const away = strangers(model);
  const cuts = new Set([0, 65536]);
  let coarse = 0; // a mask on the port repeats itself with this step
  const add = (elements) => {
    for (const e of elements ?? []) for (const p of e.parts) if (typeof p.lo === "number" && p.hi <= 65535) {
      cuts.add(p.lo);
      cuts.add(p.hi + 1);
    }
  };
  for (const rule of model.rules) for (const s of rule.stmts) {
    if (s.fields?.some((f) => f.field === "dport")) add(s.set ? s.set.elements : s.test?.elements);
    for (const f of s.fields ?? []) if (f.field === "dport") for (const { value } of f.ops) if (value) coarse = Math.min(coarse || 65536, value & -value);
  }
  for (let p = coarse; coarse && p < 65536; p += coarse) cuts.add(p);
  const edges = [...cuts].sort((a, b) => a - b);
  const lines = ["tcp", "udp"].flatMap((proto) => [4, 6].filter((fam) => away[fam]).map((fam) => ({ proto, fam, ranges: [], run: null })));
  const exposure = new Exposure(model, iif || PROBE_DEFAULTS.iif, away, meter);
  let upTo = 65535;
  const [, cut] = meter.within(0, () => {
    for (let i = 0; i < edges.length - 1; i += 1) {
      const found = lines.map(({ proto, fam }) => exposure.look(proto, fam, edges[i]));
      if (meter.out) {
        upTo = edges[i] - 1;
        return;
      }
      lines.forEach((line, k) => {
        const what = found[k];
        const same = JSON.stringify(what);
        if (what && line.run && line.same === same) line.run.to = edges[i + 1] - 1;
        else {
          line.run = what && { proto: line.proto, fam: line.fam, ...what, from: edges[i], to: edges[i + 1] - 1 };
          line.same = same;
          if (line.run) line.ranges.push(line.run);
        }
      });
    }
  });
  return { ranges: lines.flatMap((l) => l.ranges), upTo, cut, who: [away[4], away[6]].filter(Boolean), strangers: away[4] !== null && away[6] !== null };
}

// The public addresses: everything that is not set aside for private networks, examples, groups and so on.
const four = (text) => parseAddress(text).value;
const RESERVED = ["0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24", "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/3"].map((net) => {
  const [address, bits] = net.split("/");
  return [four(address), four(address) + 2 ** (32 - bits) - 1];
});
const PUBLIC = { 4: RESERVED.slice(1).map(([from], i) => [RESERVED[i][1] + 1, from - 1]).filter(([from, to]) => from <= to), 6: [[0x2000n << 112n, (0x4000n << 112n) - 1n]] };
/** So many addresses are no longer "some addresses": a /8 in IPv4, a /16 in IPv6. */
const MANY = { 4: 2 ** 24, 6: 1n << 112n };

/**
 * Rules may name so large a part of the internet that it is open to strangers all the same. Returns
 * { proto, fam, line, share } if a port that no rule names can be reached from so many public addresses, or null.
 */
export function wideOpen(model, { iif } = {}, meter = new Meter(model, 2_000_000)) {
  const exposure = new Exposure(model, iif || PROBE_DEFAULTS.iif, { 4: AWAY4, 6: AWAY6 }, meter);
  if (!exposure.asks.has("saddr")) return null;
  for (const fam of [4, 6]) {
    const starts = points(model, { prerouting: ["saddr"], input: ["saddr"] }, PUBLIC[fam], null)?.sort((a, b) => (a < b ? -1 : 1));
    if (!starts) continue;
    for (const proto of ["tcp", "udp"]) {
      const one = fam === 4 ? 1 : 1n;
      let sum = one - one;
      let line = null;
      starts.forEach((from, i) => {
        const span = PUBLIC[fam].find(([a, b]) => a <= from && from <= b);
        const to = i + 1 < starts.length && starts[i + 1] <= span[1] ? starts[i + 1] - one : span[1];
        const r = meter.probe(exposure.packet(proto, fam, ODD_PORT, { saddr: formatAddress(fam, from) }), ["daddr", "sport"]);
        if (!opens(r.state)) return;
        sum += to - from + one;
        line ??= decidedLine(r);
      });
      const total = PUBLIC[fam].reduce((n, [from, to]) => n + to - from + one, one - one);
      if (sum >= MANY[fam]) return { proto, fam, line, share: Number(sum) / Number(total) };
    }
  }
  return null;
}
