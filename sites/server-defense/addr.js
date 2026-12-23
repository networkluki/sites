// IPv4 and IPv6 addresses and prefixes as { fam: 4 | 6, value: BigInt, bits }. Pure.
// The page only works with addresses that are reserved for documentation or for private networks.

function parseV4(text) {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^(?:0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255) return null;
    value = (value << 8n) | BigInt(part);
  }
  return value;
}
function parseV6(text) {
  if (!/^[0-9a-f:]{2,39}$/i.test(text) || text.includes(":::") || text.split("::").length > 2) return null;
  const [head, tail] = text.split("::");
  const groups = (s) => (s ? s.split(":") : []);
  const a = groups(head);
  const b = tail === undefined ? [] : groups(tail);
  if (tail === undefined ? a.length !== 8 : a.length + b.length > 7) return null;
  const all = [...a, ...Array(8 - a.length - b.length).fill("0"), ...b];
  let value = 0n;
  for (const group of all) {
    if (!/^[0-9a-f]{1,4}$/i.test(group)) return null;
    value = (value << 16n) | BigInt(`0x${group}`);
  }
  return value;
}

/** "192.0.2.0/28" → { fam, value, bits } with the host part cleared, or null. */
export function parseNet(raw) {
  if (typeof raw !== "string" || raw.length > 45) return null;
  const m = /^([0-9a-f.:]+)(?:\/(0|[1-9]\d{0,2}))?$/i.exec(raw.trim());
  if (!m) return null;
  const fam = m[1].includes(":") ? 6 : 4;
  const value = fam === 6 ? parseV6(m[1]) : parseV4(m[1]);
  if (value === null) return null;
  const width = fam === 6 ? 128 : 32;
  const bits = m[2] === undefined ? width : Number(m[2]);
  if (bits > width) return null;
  const host = BigInt(width - bits);
  return { fam, value: (value >> host) << host, bits };
}

const cache = new Map();
/** The same for a trusted, often repeated single address (kept in a small cache). */
export function addr(text) {
  let a = cache.get(text);
  if (!a) {
    a = parseNet(text);
    if (!a) throw new RangeError("not an address");
    if (cache.size > 2000) cache.clear();
    cache.set(text, a);
  }
  return a;
}

export function contains(net, a) {
  if (net.fam !== a.fam) return false;
  const width = net.fam === 6 ? 128 : 32;
  const host = BigInt(width - net.bits);
  return a.bits >= net.bits && a.value >> host === net.value >> host;
}

export function formatNet({ fam, value, bits }) {
  if (fam === 4) {
    const text = [24n, 16n, 8n, 0n].map((s) => String((value >> s) & 255n)).join(".");
    return bits === 32 ? text : `${text}/${bits}`;
  }
  const groups = Array.from({ length: 8 }, (_, i) => ((value >> BigInt(112 - i * 16)) & 0xffffn).toString(16));
  // The longest run of zero groups (at least two, the first if equal) becomes "::" (RFC 5952).
  let best = [0, 0];
  for (let i = 0; i < 8; i += 1) {
    let n = 0;
    while (i + n < 8 && groups[i + n] === "0") n += 1;
    if (n > best[1]) best = [i, n];
  }
  const text = best[1] > 1 ? `${groups.slice(0, best[0]).join(":")}::${groups.slice(best[0] + best[1]).join(":")}` : groups.join(":");
  return bits === 128 ? text : `${text}/${bits}`;
}

/** The /64 network of an IPv6 address, as text. */
export const net64 = (text) => formatNet(parseNet(`${text}/64`));

const ALLOWED = ["192.0.2.0/24", "198.51.100.0/24", "203.0.113.0/24", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.0/8", "2001:db8::/32", "fc00::/7", "fe80::/10", "::1"].map(parseNet);
/** Documentation, private, link-local and loopback ranges only. */
export const isExample = (net) => ALLOWED.some((range) => contains(range, net));

export const MAX_LIST = 12;
/** Reads "192.0.2.10, 2001:db8:a::/64": { ok, list (normal form), bad (first part that did not fit) }. */
export function parseList(raw) {
  const parts = String(raw ?? "").slice(0, 700).split(/[\s,]+/).filter(Boolean);
  const list = [];
  for (const part of parts) {
    const net = parseNet(part);
    if (!net || !isExample(net) || list.length >= MAX_LIST) return { ok: false, list: [], bad: part.slice(0, 45) };
    const text = formatNet(net);
    if (!list.includes(text)) list.push(text);
  }
  return { ok: true, list, bad: null };
}
