// IPv4 addresses and networks. Pure, no DOM.

/** "10.0.0.1" → unsigned 32-bit number, or null when it is not a plain IPv4 address. */
export function ipToInt(text) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(text));
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((p, i) => p > 255 || String(p) !== m[i + 1])) return null;
  return parts.reduce((n, p) => n * 256 + p, 0);
}
export const intToIp = (n) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join(".");
const mask = (bits) => (bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0);

/** The network an address belongs to, as "10.0.0.0/24". */
export const networkOf = (ip, bits) => `${intToIp((ipToInt(ip) & mask(bits)) >>> 0)}/${bits}`;

export function inNetwork(ip, cidr) {
  const [base, bits] = cidr.split("/");
  const [a, b] = [ipToInt(ip), ipToInt(base)];
  if (a === null || b === null) return false;
  const m = mask(Number(bits));
  return ((a & m) >>> 0) === ((b & m) >>> 0);
}

/** The private ranges of RFC 1918. They are not routed on the Internet. */
export const PRIVATE = Object.freeze(["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"]);
export const isPrivate = (ip) => PRIVATE.some((net) => inNetwork(ip, net));

/** The first usable host address in a network that is not in `used`, or null when it is full. */
export function freeAddress(cidr, used) {
  const [base, bits] = cidr.split("/");
  const first = ipToInt(base);
  const size = 2 ** (32 - Number(bits));
  for (let i = 1; i < size - 1; i += 1) {
    const ip = intToIp(first + i);
    if (!used.has(ip)) return ip;
  }
  return null;
}
