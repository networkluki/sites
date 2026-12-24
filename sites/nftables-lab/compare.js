// Which packets get another verdict with the new rules than with the old ones? Pure. Besides the
// reader's own tests it tries packets built from every port, address, interface, protocol and state the two
// files mention, and the values just beside them. That finds most differences, but proves nothing.
import { MAX4, MAX6, formatAddress } from "./addr.js?v=7b76a23bcf";
import { interfaceNames } from "./analysis.js?v=7b76a23bcf";
import { evaluate } from "./engine.js?v=7b76a23bcf";
import { ICMP6_TYPES, ICMP_TYPES } from "./names.js?v=7b76a23bcf";
import { makePacket } from "./packet.js?v=7b76a23bcf";

export const MAX_PROBES = 6000;

/** Every constant compared with one of the fields, with its neighbours. */
function values(models, fields) {
  const out = new Set();
  const add = (elements, i) => {
    for (const e of elements ?? []) {
      const p = e.parts[i];
      if (!p || p.lo === undefined) continue;
      const one = typeof p.lo === "bigint" ? 1n : 1;
      for (const v of [p.lo, p.hi, p.hi + one, p.lo - one]) if (v >= 0) out.add(v);
    }
  };
  for (const model of models) {
    for (const rule of model.rules) for (const s of rule.stmts) (s.fields ?? []).forEach((f, i) => {
      if (fields.includes(f.key)) add(s.set ? s.set.elements : [...(s.test?.elements ?? []), ...(s.rest ? [s.rest] : [])], i);
    });
  }
  return out;
}
const spread = (set, max) => {
  const list = [...set];
  if (list.length <= max) return list;
  return Array.from({ length: max }, (_, i) => list[Math.floor((i * list.length) / max)]);
};

/** Test packets that are interesting for these rule sets. */
export function interesting(models, { iif = "eth0" } = {}) {
  const usable = models.filter((m) => m.status !== "error");
  const names = [...new Set([iif, ...usable.flatMap(interfaceNames)])].filter((n) => /^[^\s/*"']{1,15}$/.test(n)).slice(0, 8);
  const ports = spread(new Set([22, 47123, ...[...values(usable, ["tcp dport", "udp dport", "th dport", "sctp dport"])].filter((n) => n <= 65535)]), 120);
  const sports = spread(new Set([51000, ...[...values(usable, ["tcp sport", "udp sport", "th sport", "sctp sport"])].filter((n) => n <= 65535)]), 12);
  const v4 = spread(new Set([0xcb00714d, ...[...values(usable, ["ip saddr", "ip daddr"])].filter((n) => n <= MAX4)]), 40).map((n) => formatAddress(4, n));
  const v6 = spread(new Set([0x20010db8ffff00000000000000000077n, ...[...values(usable, ["ip6 saddr", "ip6 daddr"])].filter((n) => n <= MAX6)]), 30).map((n) => formatAddress(6, n));
  const here = { 4: "192.0.2.10", 6: "2001:db8:1::10" };
  const out = [];
  const seen = new Set();
  const add = (p) => {
    const key = Object.values(p).join(" ");
    if (out.length >= MAX_PROBES || seen.has(key)) return;
    seen.add(key);
    out.push(p);
  };
  const places = (fam, far, near = here[fam]) => [
    ...names.map((name) => ({ path: "in", iif: name, saddr: far, daddr: near })),
    { path: "out", oif: names[0], saddr: near, daddr: far },
    ...names.slice(0, 4).flatMap((a) => names.slice(0, 4).filter((b) => b !== a).map((b) => ({ path: "fwd", iif: a, oif: b, saddr: far, daddr: near }))),
  ];
  for (const fam of [4, 6]) {
    const far = fam === 4 ? v4 : v6;
    const lo = fam === 4 ? "127.0.0.1" : "::1";
    // Every port from a stranger, then every address at a few ports, then states, protocols and ICMP.
    for (const place of places(fam, far[0])) for (const proto of ["tcp", "udp"]) for (const dport of place.path === "in" && place.iif === names[0] ? ports : ports.slice(0, 40)) add({ ...place, proto, sport: 51000, dport, flags: "syn", ct: "new" });
    for (const address of far) {
      for (const dport of ports.slice(0, 8)) {
        add({ path: "in", iif: names[0], saddr: address, daddr: here[fam], proto: "tcp", sport: 51000, dport, flags: "syn", ct: "new" });
        add({ path: "in", iif: names[0], saddr: far[0], daddr: address, proto: "tcp", sport: 51000, dport, flags: "syn", ct: "new" });
      }
      if (names.length > 1) add({ path: "fwd", iif: names[0], oif: names[1], saddr: far[0], daddr: address, proto: "tcp", sport: 51000, dport: ports[0], flags: "syn", ct: "new" });
    }
    for (const place of places(fam, far[0])) {
      for (const ct of ["established", "related", "invalid", "untracked"]) for (const proto of ["tcp", "udp"]) add({ ...place, proto, sport: 443, dport: 40123, flags: "ack", ct });
      for (const type of Object.values(fam === 4 ? ICMP_TYPES : ICMP6_TYPES)) add({ ...place, proto: fam === 4 ? "icmp" : "icmpv6", icmpType: type, icmpCode: 0, ct: "auto" });
      for (const proto of [47, 50, 132]) add({ ...place, proto, sport: 51000, dport: 9, ct: "new" });
      for (const sport of sports) add({ ...place, proto: "udp", sport, dport: 47123, ct: "new" });
    }
    for (const flags of ["", "fin", "rst", "syn,ack", "syn,fin", "fin,psh,urg", "ack"]) add({ path: "in", iif: names[0], saddr: far[0], daddr: here[fam], proto: "tcp", sport: 51000, dport: 443, flags, ct: "auto" });
    for (const proto of ["tcp", "udp"]) for (const dport of ports.slice(0, 20)) add({ path: "lo", saddr: lo, daddr: lo, proto, sport: 40123, dport, flags: "syn", ct: "new" });
  }
  return out;
}

/**
 * Evaluates one packet with both rule sets: null if nothing changes, else { packet, before, after, unknown, limits }.
 * A packet that meets a rate limit is tried with the limits free and used up, and one that meets a set with timeouts
 * also when they have ended; limits says which of them it was ("gone" for the last).
 */
export function difference(before, after, packet, options = {}) {
  const asked = options.limits ?? "free";
  const both = (limits, more) => [before, after].map((m) => evaluate(m, packet, { ...options, limits, trace: false, ...more }));
  const judge = ([a, b], limits) => (a.verdict === b.verdict && a.verdict !== "unknown" ? null : { packet, before: a.verdict, after: b.verdict, unknown: a.verdict === "unknown" || b.verdict === "unknown", limits });
  const first = both(asked);
  const found = judge(first, asked) ?? (first.some((r) => r.timed?.length) ? judge(both(asked, { sets: "gone" }), "gone") : null);
  if (found || asked === "either" || !first.some((r) => r.limited.length)) return found;
  const other = asked === "free" ? "full" : "free";
  const second = judge(both(other), other);
  if (second) return second;
  // One limit used up and another not: enough to say that the answer is not known.
  const [a, b] = both("either");
  return String(a.possible) === String(b.possible) ? null : { packet, before: "unknown", after: "unknown", unknown: true, limits: "either" };
}
/** Everything at once (the page does the same in slices): { tried, changed, unknown }. */
export function compareRules(before, after, tests = [], options = {}) {
  const inputs = interesting([before, after], options);
  const packets = [...tests.map((t) => ({ packet: t.packet, name: t.name })), ...inputs.map((p) => ({ packet: makePacket(p).packet, name: "" })).filter((p) => p.packet)];
  const changed = [];
  let unknown = 0;
  for (const { packet, name } of packets) {
    const d = difference(before, after, packet, options);
    if (!d) continue;
    if (d.unknown) unknown += 1;
    if (!d.unknown || d.before !== d.after) changed.push({ ...d, name });
  }
  return { tried: packets.length, changed, unknown };
}
/** Groups of changes that are alike: the same path, protocol and verdicts. [{ key, items }] */
export function groups(changed) {
  const map = new Map();
  for (const c of changed) {
    const { packet: p } = c;
    const key = [p.path, p.iif, p.oif, p.fam, p.proto, p.ct, c.before, c.after, c.limits].join(" ");
    if (!map.has(key)) map.set(key, { key, before: c.before, after: c.after, limits: c.limits, items: [] });
    map.get(key).items.push(c);
  }
  return [...map.values()];
}
