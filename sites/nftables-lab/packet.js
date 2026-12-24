// A test packet: checking what the reader (or an imported file) says, and what the kernel's connection
// tracking would call it. Pure.
import { formatAddress, parseAddress } from "./addr.js?v=7b76a23bcf";
import { CT_STATES, ICMP6_CODES, ICMP6_TYPES, ICMP_CODES, ICMP_TYPES, PROTOCOLS, TCP_FLAGS, bitNames, nameOf } from "./names.js?v=7b76a23bcf";

export const PATHS = Object.freeze(["in", "fwd", "out", "lo"]);
export const CT_CHOICES = Object.freeze(["auto", "new", "established", "related", "invalid", "untracked"]);
export const PORT_PROTOS = new Set([6, 17, 33, 132, 136]);
export const NAME_LIMIT = 80;
const IFNAME = /^[^\s/"'*\\<>\u0000-\u001f\u200b-\u200f\u202a-\u202e]{1,15}$/;

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const whole = (v, max) => {
  const n = typeof v === "string" && /^\d{1,10}$/.test(v.trim()) ? Number(v) : v;
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null;
};
const clean = (v) => String(v ?? "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim();

/** A value from a table of names, or a number. */
function named(v, names, max) {
  if (typeof v === "string" && Object.hasOwn(names, v.trim().toLowerCase())) return names[v.trim().toLowerCase()];
  return whole(v, max);
}
function flagBits(v) {
  if (Number.isInteger(v)) return v >= 0 && v <= 255 ? v : null;
  const words = String(v ?? "").toLowerCase().split(/[\s,|]+/).filter(Boolean);
  if (words.some((w) => !Object.hasOwn(TCP_FLAGS, w))) return null;
  return words.reduce((sum, w) => sum | TCP_FLAGS[w], 0);
}

/**
 * Checks a packet description. Returns { packet } with numbers in it, or { errors: [field, …] }.
 * Unknown keys are ignored; nothing is guessed.
 */
export function makePacket(input) {
  if (!isObject(input)) return { packet: null, errors: ["packet"] };
  const errors = [];
  const path = PATHS.includes(input.path) ? input.path : (errors.push("path"), "in");
  const s = parseAddress(clean(input.saddr));
  const d = parseAddress(clean(input.daddr));
  if (!s) errors.push("saddr");
  if (!d) errors.push("daddr");
  if (s && d && s.fam !== d.fam) errors.push("family");
  const fam = d?.fam ?? s?.fam ?? 4;
  const needIn = path === "in" || path === "fwd";
  const needOut = path === "out" || path === "fwd";
  const iif = path === "lo" ? "lo" : needIn ? clean(input.iif) : null;
  const oif = path === "lo" ? "lo" : needOut ? clean(input.oif) : null;
  if (needIn && !IFNAME.test(iif)) errors.push("iif");
  else if (needIn && iif === "lo") errors.push("iifLo");
  if (needOut && !IFNAME.test(oif)) errors.push("oif");
  else if (needOut && oif === "lo") errors.push("oifLo");
  let proto = named(input.proto, { ...PROTOCOLS, icmp: fam === 6 ? 58 : 1 }, 255);
  if (proto === null) {
    errors.push("proto");
    proto = 6;
  }
  if ((proto === 1 && fam === 6) || (proto === 58 && fam === 4)) errors.push("icmpFamily");
  // Extension headers of IPv6 (and "no next header") are outside the model.
  if (fam === 6 && [0, 43, 44, 51, 59, 60].includes(proto)) errors.push("proto");
  const packet = { path, fam, iif, oif, saddr: s?.value ?? 0, daddr: d?.value ?? 0, proto, mark: 0, ct: "auto" };
  if (PORT_PROTOS.has(proto)) {
    for (const key of ["sport", "dport"]) {
      const n = whole(input[key], 65535);
      if (n === null) errors.push(key);
      packet[key] = n ?? 0;
    }
  }
  if (proto === 6) {
    const flags = flagBits(input.flags ?? "syn");
    if (flags === null) errors.push("flags");
    packet.flags = flags ?? 2;
  }
  if (proto === 1 || proto === 58) {
    const type = named(input.icmpType, proto === 1 ? ICMP_TYPES : ICMP6_TYPES, 255);
    const code = named(input.icmpCode ?? 0, proto === 1 ? ICMP_CODES : ICMP6_CODES, 255);
    if (type === null) errors.push("icmpType");
    if (code === null) errors.push("icmpCode");
    packet.icmpType = type ?? 8;
    packet.icmpCode = code ?? 0;
  }
  if (input.mark !== undefined && input.mark !== null && input.mark !== "") {
    const text = typeof input.mark === "string" ? input.mark.trim() : input.mark;
    const mark = typeof text === "string" && /^0x[0-9a-f]{1,8}$/i.test(text) ? Number(text) : whole(text, 0xffffffff);
    if (mark === null) errors.push("mark");
    packet.mark = mark ?? 0;
  }
  if (input.ct !== undefined) {
    if (CT_CHOICES.includes(input.ct)) packet.ct = input.ct;
    else errors.push("ct");
  }
  return errors.length ? { packet: null, errors: [...new Set(errors)] } : { packet, errors };
}

/** The reverse: a packet as the plain JSON object that is saved and exported. */
export function describePacket(p) {
  const out = { path: p.path };
  if (p.path === "in" || p.path === "fwd") out.iif = p.iif;
  if (p.path === "out" || p.path === "fwd") out.oif = p.oif;
  Object.assign(out, { saddr: formatAddress(p.fam, p.saddr), daddr: formatAddress(p.fam, p.daddr), proto: protoName(p.proto) });
  if (p.sport !== undefined) Object.assign(out, { sport: p.sport, dport: p.dport });
  if (p.flags !== undefined) out.flags = p.flags ? bitNames(TCP_FLAGS, p.flags) : "";
  if (p.icmpType !== undefined) {
    const v6 = p.proto === 58;
    Object.assign(out, { icmpType: nameOf(v6 ? "icmpv6_type" : "icmp_type", p.icmpType), icmpCode: p.icmpCode });
  }
  out.ct = p.ct;
  if (p.mark) out.mark = p.mark;
  return out;
}
/** Two packets are the same when their keys are. */
export const packetKey = (packet) => JSON.stringify(describePacket(packet));
export function protoName(n) {
  if (n === 58) return "icmpv6";
  if (n === 108) return "comp";
  return nameOf("inet_proto", n);
}

/**
 * The state conntrack gives a packet that belongs to no known connection: "new", "invalid" or "untracked".
 * From the kernel's rules (tcp_valid_flags and the state table, icmp.c, icmpv6.c); see the tests.
 */
export function loneState(p) {
  if (p.proto === 6) {
    const f = p.flags & 0x37; // without psh, ecn and cwr
    const VALID = [0x02, 0x22, 0x12, 0x04, 0x14, 0x11, 0x31, 0x10, 0x30]; // the kernel's list of sane combinations
    if (!VALID.includes(f)) return "invalid";
    if (f === 0x02 || f === 0x22) return "new";
    // A lone ACK is taken for a connection that began before the firewall did (nf_conntrack_tcp_loose = 1).
    if (f === 0x10 || f === 0x30) return "new";
    return "invalid";
  }
  if (p.proto === 1) return [8, 13, 15, 17].includes(p.icmpType) ? "new" : "invalid";
  if (p.proto === 58) {
    if ((p.icmpType >= 130 && p.icmpType <= 136) || p.icmpType === 143) return "untracked";
    return p.icmpType === 128 || p.icmpType === 139 ? "new" : "invalid";
  }
  return "new";
}
export const stateOf = (p) => (p.ct === "auto" ? loneState(p) : p.ct);
export const stateBit = (name) => CT_STATES[name];
