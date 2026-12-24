// Ready-made test packets and the standard test list. Addresses are from the ranges set aside for
// documentation (RFC 5737 and RFC 3849). Pure.
import { stateOf } from "./packet.js?v=7b76a23bcf";

const SERVER4 = "192.0.2.10";
const SERVER6 = "2001:db8:1::10";
const ADMIN = "198.51.100.7";
const STRANGER = "203.0.113.77";
const STRANGER6 = "2001:db8:ffff::77";
const tcp = (saddr, daddr, dport, more = {}) => ({ path: "in", iif: "eth0", saddr, daddr, proto: "tcp", sport: 51000, dport, flags: "syn", ct: "new", ...more });

/** id → the packet, and what a careful web server with SSH should answer (used by the standard tests). */
const ROWS = [
  ["ssh", tcp(ADMIN, SERVER4, 22), "accept"],
  ["sshOther", tcp(STRANGER, SERVER4, 22), null],
  ["https", tcp(STRANGER, SERVER4, 443), "accept"],
  ["https6", tcp(STRANGER6, SERVER6, 443), "accept"],
  ["http", tcp(STRANGER, SERVER4, 80), null],
  ["http3", { ...tcp(STRANGER, SERVER4, 443), proto: "udp", flags: undefined }, null],
  ["database", tcp(STRANGER, SERVER4, 5432), "block"],
  ["database6", tcp(STRANGER6, SERVER6, 5432), "block"],
  ["reply", { path: "in", iif: "eth0", saddr: STRANGER, daddr: SERVER4, proto: "tcp", sport: 443, dport: 40123, flags: "ack", ct: "established" }, "accept"],
  ["dns", { path: "in", iif: "eth0", saddr: STRANGER, daddr: SERVER4, proto: "udp", sport: 53, dport: 40123, ct: "established" }, "accept"],
  ["loop", { path: "lo", saddr: "127.0.0.1", daddr: "127.0.0.1", proto: "tcp", sport: 40123, dport: 5432, flags: "syn", ct: "new" }, "accept"],
  ["ping", { path: "in", iif: "eth0", saddr: STRANGER, daddr: SERVER4, proto: "icmp", icmpType: "echo-request", icmpCode: 0, ct: "new" }, null],
  ["ping6", { path: "in", iif: "eth0", saddr: STRANGER6, daddr: SERVER6, proto: "icmpv6", icmpType: "echo-request", icmpCode: 0, ct: "new" }, null],
  ["neighbour", { path: "in", iif: "eth0", saddr: "fe80::1", daddr: SERVER6, proto: "icmpv6", icmpType: "nd-neighbor-solicit", icmpCode: 0, ct: "auto" }, "accept"],
  ["tooBig", { path: "in", iif: "eth0", saddr: STRANGER6, daddr: SERVER6, proto: "icmpv6", icmpType: "packet-too-big", icmpCode: 0, ct: "related" }, "accept"],
  ["fragNeeded", { path: "in", iif: "eth0", saddr: STRANGER, daddr: SERVER4, proto: "icmp", icmpType: "destination-unreachable", icmpCode: 4, ct: "related" }, "accept"],
  ["xmas", tcp(STRANGER, SERVER4, 443, { flags: "fin,psh,urg", ct: "auto" }), null],
  ["out", { path: "out", oif: "eth0", saddr: SERVER4, daddr: STRANGER, proto: "tcp", sport: 40123, dport: 443, flags: "syn", ct: "new" }, "accept"],
  ["outDns", { path: "out", oif: "eth0", saddr: SERVER4, daddr: STRANGER, proto: "udp", sport: 40123, dport: 53, ct: "new" }, null],
  ["lanOut", { path: "fwd", iif: "lan0", oif: "eth0", saddr: "10.0.0.20", daddr: STRANGER, proto: "tcp", sport: 40123, dport: 443, flags: "syn", ct: "new" }, null],
  ["wanIn", { path: "fwd", iif: "eth0", oif: "lan0", saddr: STRANGER, daddr: "10.0.0.20", proto: "tcp", sport: 51000, dport: 445, flags: "syn", ct: "new" }, null],
  ["dnat", tcp(STRANGER, SERVER4, 8080, {}), null],
];
const freeze = (p) => Object.freeze(Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)));
export const PACKETS = Object.freeze(Object.fromEntries(ROWS.map(([id, p]) => [id, freeze(p)])));
export const PACKET_IDS = Object.freeze(Object.keys(PACKETS));
/** The standard tests: [{ id, packet, want }]. */
export const STANDARD = Object.freeze(ROWS.filter((r) => r[2]).map(([id, , want]) => Object.freeze({ id, packet: PACKETS[id], want })));

/** The answer to a packet (a checked one), as an input object; null when no answer is expected. */
export function replyTo(p) {
  if (stateOf(p) === "invalid" || stateOf(p) === "untracked") return null;
  const answer = { path: { in: "out", out: "in", fwd: "fwd", lo: "lo" }[p.path], fam: p.fam, iif: p.oif, oif: p.iif, saddr: p.daddr, daddr: p.saddr, proto: p.proto, ct: "established", mark: 0 };
  if (p.sport !== undefined) Object.assign(answer, { sport: p.dport, dport: p.sport });
  if (p.proto === 6) answer.flags = p.flags === 2 ? 18 : 16;
  if (p.proto === 1 || p.proto === 58) {
    const pairs = p.proto === 1 ? { 8: 0, 0: 8, 13: 14, 14: 13 } : { 128: 129, 129: 128 };
    if (!Object.hasOwn(pairs, p.icmpType)) return null;
    Object.assign(answer, { icmpType: pairs[p.icmpType], icmpCode: 0 });
  }
  return answer;
}
