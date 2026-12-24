// The lines the page suggests. Pure. Every suggestion is loaded with nft in the fixtures, inside the chain it is
// meant for.
import { formatAddress, parseAddress } from "./addr.js?v=7b76a23bcf";
import { PROBE_DEFAULTS } from "./exposure.js?v=7b76a23bcf";

const admin = (s) => {
  const a = parseAddress(s?.admin ?? "") ?? parseAddress(PROBE_DEFAULTS.admin);
  return { word: a.fam === 4 ? "ip" : "ip6", text: formatAddress(a.fam, a.value) };
};
/** The rule for the login. With address translation the packet can have another port, or another sender, in the chain. */
const allow = (s, w, side, way) => `${w?.from === false ? "" : `${admin(s).word} ${side} ${admin(s).text} `}tcp ${way} ${w?.port ?? port(s)} accept`;
const port = (s) => (Number.isInteger(s?.port) && s.port > 0 && s.port < 65536 ? s.port : PROBE_DEFAULTS.port);

const whole = (s) => `table inet filter {
	chain input {
		type filter hook input priority filter; policy drop;
		ct state established,related accept
		iifname "lo" accept
		meta l4proto { icmp, ipv6-icmp } accept
		tcp dport ${port(s)} accept
	}
}`;
/** id → { at: where it goes when the review does not name a chain, code(settings, args, with) }. at: input, output, file or head. */
export const FIXES = Object.freeze({
  policyDrop: { at: "head", code: () => "type filter hook input priority filter; policy drop;" },
  established: { at: "input", code: () => "ct state established,related accept" },
  replies: { at: "input", code: () => "ct state established,related accept" },
  flagMask: { at: "input", code: () => "tcp flags & (fin | syn | rst | ack) == syn drop" },
  l4proto: { at: "input", code: () => "meta l4proto tcp drop" },
  dhcp6: { at: "input", code: () => "ip6 saddr fe80::/10 udp dport 546 accept" },
  loopback: { at: "input", code: () => 'iifname "lo" accept' },
  loopbackOut: { at: "output", code: () => 'oifname "lo" accept' },
  neighbour: { at: "input", code: () => "icmpv6 type { nd-neighbor-solicit, nd-neighbor-advert, nd-router-advert } accept" },
  neighbourOut: { at: "output", code: () => "icmpv6 type { nd-neighbor-solicit, nd-neighbor-advert, nd-router-solicit } accept" },
  ssh: { at: "input", code: (s, args, w) => allow(s, w, "saddr", "dport") },
  sshBack: { at: "output", code: (s, args, w) => allow(s, w, "daddr", "sport") },
  sshFrom: { at: "input", code: (s) => allow(s, null, "saddr", "dport") },
  listNot: { at: "input", code: () => "ct state != { established, related } counter" },
  statusBit: { at: "input", code: () => "ct status dnat counter" },
  byName: { at: "input", code: (s, args) => `iifname "${String(args?.names ?? "eth0").split(",")[0]}" counter` },
  useInet: { at: "file", code: whole },
  skeleton: { at: "file", code: whole },
  ownTable: {
    at: "file",
    code: () => `table inet filter
delete table inet filter
table inet filter {
	# …
}`,
  },
});
