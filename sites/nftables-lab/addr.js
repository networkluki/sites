// IPv4 and IPv6 addresses as numbers. IPv4 is a Number (0 … 2^32-1), IPv6 a BigInt (128 bits). Pure.

export const MAX4 = 0xffffffff;
export const MAX6 = (1n << 128n) - 1n;

/** "192.0.2.1" → number, or null. Leading zeros are refused: programs disagree on what they mean. */
export function parse4(text) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (!m) return null;
  let value = 0;
  for (let i = 1; i <= 4; i += 1) {
    if (Number(m[i]) > 255 || (m[i].length > 1 && m[i][0] === "0")) return null;
    value = value * 256 + Number(m[i]);
  }
  return value;
}

/** "2001:db8::1" or "::ffff:192.0.2.1" → BigInt, or null. */
export function parse6(text) {
  if (typeof text !== "string" || text.length > 45 || !/^[0-9a-f:.]+$/i.test(text) || !text.includes(":")) return null;
  let body = text;
  const dot = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (dot) {
    const v4 = parse4(dot[2]);
    if (v4 === null) return null;
    body = `${dot[1]}${Math.floor(v4 / 65536).toString(16)}:${(v4 % 65536).toString(16)}`;
  }
  if (body.includes(":::") || body.split("::").length > 2 || body.includes(".")) return null;
  const [head, tail] = body.split("::");
  const groups = (s) => (s ? s.split(":") : []);
  const a = groups(head);
  const b = tail === undefined ? [] : groups(tail);
  if (tail === undefined ? a.length !== 8 : a.length + b.length > 7) return null;
  let value = 0n;
  for (const group of [...a, ...Array(8 - a.length - b.length).fill("0"), ...b]) {
    if (!/^[0-9a-f]{1,4}$/i.test(group)) return null;
    value = (value << 16n) | BigInt(`0x${group}`);
  }
  return value;
}

/** An address of either kind: { fam: 4 | 6, value }, or null. */
export function parseAddress(text) {
  const raw = String(text ?? "").trim();
  if (raw.includes(":")) {
    const value = parse6(raw);
    return value === null ? null : { fam: 6, value };
  }
  const value = parse4(raw);
  return value === null ? null : { fam: 4, value };
}

export const format4 = (value) => [16777216, 65536, 256, 1].map((unit) => Math.floor(value / unit) % 256).join(".");

/** The short form of RFC 5952: the longest run of zero groups becomes "::". */
export function format6(value) {
  if (value >> 32n === 0xffffn) return `::ffff:${format4(Number(value & 0xffffffffn))}`; // an IPv4 address in IPv6 clothes, as nft writes it
  const groups = Array.from({ length: 8 }, (_, i) => ((value >> BigInt(112 - i * 16)) & 0xffffn).toString(16));
  let best = [0, 0];
  for (let i = 0; i < 8; i += 1) {
    let n = 0;
    while (i + n < 8 && groups[i + n] === "0") n += 1;
    if (n > best[1]) best = [i, n];
  }
  return best[1] > 1 ? `${groups.slice(0, best[0]).join(":")}::${groups.slice(best[0] + best[1]).join(":")}` : groups.join(":");
}
export const formatAddress = (fam, value) => (fam === 6 ? format6(value) : format4(value));

/** The first and last address of a prefix, whatever the host part says: [lo, hi]. */
export function prefixRange(fam, value, bits) {
  if (fam === 6) {
    const host = BigInt(128 - bits);
    const lo = (value >> host) << host;
    return [lo, lo | ((1n << host) - 1n)];
  }
  const size = 2 ** (32 - bits);
  const lo = Math.floor(value / size) * size;
  return [lo, lo + size - 1];
}

/** The shortest text for a range: an address, a prefix or "from-to". */
export function formatRange(fam, lo, hi) {
  if (lo === hi) return formatAddress(fam, lo);
  const width = fam === 6 ? 128 : 32;
  for (let bits = 0; bits < width; bits += 1) {
    const [a, b] = prefixRange(fam, lo, bits);
    if (a === lo && b === hi) return `${formatAddress(fam, lo)}/${bits}`;
  }
  return `${formatAddress(fam, lo)}-${formatAddress(fam, hi)}`;
}

/** What the address belongs to: "loopback", "link", "private", "docs", "multicast", "broadcast", "any" or "global". */
export function scopeOf(fam, value) {
  const inside = (text, bits) => {
    const [lo, hi] = prefixRange(fam, fam === 6 ? parse6(text) : parse4(text), bits);
    return value >= lo && value <= hi;
  };
  if (fam === 6) {
    if (value === 0n) return "any";
    if (value === 1n) return "loopback";
    if (inside("fe80::", 10)) return "link";
    if (inside("ff00::", 8)) return "multicast";
    if (inside("fc00::", 7)) return "private";
    if (inside("2001:db8::", 32)) return "docs";
    return "global";
  }
  if (value === 0) return "any";
  if (value === MAX4) return "broadcast";
  if (inside("127.0.0.0", 8)) return "loopback";
  if (inside("169.254.0.0", 16)) return "link";
  if (inside("224.0.0.0", 4)) return "multicast";
  if (inside("10.0.0.0", 8) || inside("172.16.0.0", 12) || inside("192.168.0.0", 16) || inside("100.64.0.0", 10)) return "private";
  if (inside("192.0.2.0", 24) || inside("198.51.100.0", 24) || inside("203.0.113.0", 24)) return "docs";
  return "global";
}
