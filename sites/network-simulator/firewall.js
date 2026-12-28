// Firewall rules: first match wins, answers to allowed connections pass. Pure, no DOM.
import { PRIVATE, inNetwork } from "./addr.js?v=f20a57e8e7";
import { SERVICES, ipOn, ipsOf, isHost, isOutside, lans, linksOf, mainIp, nodeById, otherEnd } from "./net.js?v=f20a57e8e7";

/** Networks that belong to the visitor's side: every private range and the public server networks. */
export function internalNets(net) {
  const own = lans(net).map((l) => l.id).filter((id) => !PRIVATE.some((p) => inNetwork(id.split("/")[0], p)));
  return [...PRIVATE, ...own];
}

/** Does an address match "any", "internet", "net:<cidr>" or "host:<id>"? */
export function matchesAlias(net, alias, ip) {
  if (alias === "any") return true;
  if (alias === "internet") return !internalNets(net).some((n) => inNetwork(ip, n));
  if (alias.startsWith("net:")) return inNetwork(ip, alias.slice(4));
  return ipsOf(net, alias.slice(5)).includes(ip);
}
function matchesService(svc, pkt) {
  if (svc === "any") return true;
  if (svc === "icmp") return pkt.proto === "icmp";
  const s = SERVICES[svc];
  return s.proto === pkt.proto && s.port === pkt.port;
}

/** The first matching rule decides: { allow, rule } where rule is an index, or -1 for the policy. */
export function decide(net, fw, pkt) {
  const i = fw.rules.findIndex((r) => r.on && matchesService(r.svc, pkt) && matchesAlias(net, r.src, pkt.src) && matchesAlias(net, r.dst, pkt.dst));
  return i < 0 ? { allow: fw.policy === "allow", rule: -1 } : { allow: fw.rules[i].act === "allow", rule: i };
}

/** Choices for a rule's source and destination. */
export function aliases(net) {
  return ["any", "internet", ...lans(net).map((l) => `net:${l.id}`), ...net.nodes.filter((n) => isHost(n) && !isOutside(n) && mainIp(net, n.id)).map((n) => `host:${n.id}`)];
}

/** The cable from a firewall to the Internet, or undefined. */
export const wanLink = (net, id) => linksOf(net, id).find((l) => nodeById(net, otherEnd(l, id)).kind === "internet");

/** The same rules as an nftables file. A learning example: it only covers forwarded traffic. */
export function toNft(net, id) {
  const { fw } = nodeById(net, id);
  const lines = [
    "#!/usr/sbin/nft -f",
    "# Learning example: forwarded traffic only. There is no input chain, so the",
    "# firewall itself is not protected. Check with: nft -c -f <file>",
    "",
    "table inet netsim {",
    "  set internal {",
    "    type ipv4_addr",
    "    flags interval",
    `    elements = { ${internalNets(net).join(", ")} }`,
    "  }",
  ];
  if (fw.limit) lines.push("", "  set flood4 {", "    type ipv4_addr", "    size 65535", "    flags dynamic,timeout", "    timeout 1m", "  }");
  lines.push("", "  chain forward {", `    type filter hook forward priority filter; policy ${fw.policy === "allow" ? "accept" : "drop"};`, "    ct state established,related accept", "    ct state invalid drop");
  if (fw.limit) lines.push("    ct state new add @flood4 { ip saddr limit rate over 10/second burst 20 packets } drop");
  const side = (alias, word) => {
    if (alias === "any") return "";
    if (alias === "internet") return `ip ${word} != @internal `;
    if (alias.startsWith("net:")) return `ip ${word} ${alias.slice(4)} `;
    const ip = mainIp(net, alias.slice(5));
    return ip ? `ip ${word} ${ip} ` : null;
  };
  const service = (svc) => (svc === "any" ? "" : svc === "icmp" ? "ip protocol icmp " : `${SERVICES[svc].proto} dport ${SERVICES[svc].port} `);
  fw.rules.forEach((r, i) => {
    const [s, d] = [side(r.src, "saddr"), side(r.dst, "daddr")];
    if (s === null || d === null) return;
    lines.push(`    ${r.on ? "" : "# "}${s}${d}${service(r.svc)}${r.act === "allow" ? "accept" : "drop"} comment "rule ${i + 1}"`);
  });
  lines.push("  }", "}");
  const wan = wanLink(net, id);
  if (fw.nat && wan) {
    lines.push("", "table ip netsim_nat {", "  chain postrouting {", "    type nat hook postrouting priority srcnat; policy accept;", `    ip saddr { ${PRIVATE.join(", ")} } oifname "wan0" snat to ${ipOn(wan, id)}`, "  }", "}");
  }
  return `${lines.join("\n")}\n`;
}
