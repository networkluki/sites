// Which way a packet takes to a container, and what a firewall on the way does with it. Pure.
// route() is checked against real packets: tests/net-real.json holds what a client got in every
// combination, with Docker 29.9.3 in a virtual machine and both of its firewall backends.

export const PUBLISH = Object.freeze(["all", "local", "addr", "none", "host"]);
export const FROM = Object.freeze(["inet4", "inet6", "near", "admin", "self", "box", "far"]);
export const FIREWALLS = Object.freeze(["none", "input", "user", "both", "fwddrop", "wrongport", "origport"]);
export const BACKENDS = Object.freeze(["iptables", "nftables"]);

export const HOST4 = "203.0.113.10";
export const ADDRESS = Object.freeze({ inet4: "198.51.100.7", inet6: "2001:db8:2::7", near: "203.0.113.50", admin: "192.0.2.10", self: "127.0.0.1", box: "172.17.0.6", far: "172.18.0.2" });
export const FLAGS = Object.freeze({ all: "-p 8080:80", local: "-p 127.0.0.1:8080:80", addr: `-p ${HOST4}:8080:80`, none: "", host: "--network host" });

/** Where this visitor aims, for this way of publishing. */
export function target(publish, from) {
  if (publish === "none") return from === "inet6" ? "–" : "172.17.0.2:80";
  const port = publish === "host" ? 80 : 8080;
  if (from === "self") return publish === "addr" ? `${HOST4}:${port}` : `127.0.0.1:${port}`;
  if (from === "inet6") return `[2001:db8:1::10]:${port}`;
  if (publish === "local" && from === "near") return `127.0.0.1:${port}`; // a crafted route, see the text
  return `${HOST4}:${port}`;
}

/**
 * The stops of the first packet: { open, path: [{ at, ok, why }] }. at: nic, bridge0 (it comes from a
 * container), lo, raw, dnat, input, proxy, forward, bridge, app. The last stop with ok: false is where it ends.
 */
export function route({ publish, from, fw }) {
  const path = [];
  const pass = (at, why) => path.push({ at, ok: true, why });
  const end = (at, why) => {
    path.push({ at, ok: false, why });
    return { open: false, path };
  };
  const arrive = () => {
    pass("app", publish === "host" ? "appHost" : "app");
    return { open: true, path };
  };
  const outside = from !== "self" && from !== "box" && from !== "far"; // comes in on eth0
  const inputDrops = fw === "input" || fw === "both"; // the chain lets lo and SSH in, nothing else
  const local = from === "self";

  /** The packet is for the machine itself: INPUT, then a program with an open port. */
  const toMachine = (listens) => {
    if (inputDrops && !local) return end("input", "inputDrop");
    pass("input", local ? "inputLo" : fw === "none" ? "inputOpen" : "inputNoRule");
    if (!listens) return end("app", "nobody");
    if (publish === "host") return arrive();
    pass("proxy", from === "inet6" ? "proxy6" : local ? "proxyLo" : "proxyBox");
    pass("bridge", "bridge");
    return arrive();
  };
  /** The packet is for another address: FORWARD, never INPUT. */
  const toContainer = () => {
    if (fw === "fwddrop") return end("forward", "fwdDrop");
    if (outside && (fw === "user" || fw === "both") && from !== "admin") return end("forward", "userDrop");
    if (outside && fw === "origport" && publish !== "none") return end("forward", "origDrop");
    pass("forward", outside && (fw === "user" || fw === "both") ? "userAllow" : outside && fw === "wrongport" ? "wrongPort" : outside && fw === "input" ? "fwdPastInput" : from === "box" ? "fwdIcc" : "fwdAccept");
    pass("bridge", "bridge");
    return arrive();
  };

  if (local) pass("lo", publish === "none" || publish === "addr" ? "selfOut" : "selfLo");
  else pass(outside ? "nic" : "bridge0", outside ? (from === "inet6" ? "nic6" : "nic") : "fromBox");

  if (publish === "host") {
    if (!local) pass("dnat", "dnatHost");
    return toMachine(true);
  }
  if (publish === "none") {
    if (from === "inet6") return end("nic", "noAddress6");
    if (local) {
      pass("bridge", "bridge");
      return arrive();
    }
    if (from !== "box") return end("raw", "rawDirect");
    return toContainer();
  }
  if (local) {
    if (publish !== "addr") return toMachine(true);
    pass("dnat", "dnatOut");
    pass("bridge", "bridge");
    return arrive();
  }
  if (publish === "local") {
    if (from === "near") return end("raw", "rawLoopback");
    pass("dnat", "dnatLocal");
    return toMachine(false);
  }
  if (from === "inet6") {
    pass("dnat", publish === "addr" ? "dnatNo6" : "dnat6");
    return toMachine(publish === "all");
  }
  if (from === "box") {
    pass("dnat", "dnatSame");
    return toMachine(true);
  }
  pass("dnat", "dnat");
  return toContainer();
}

const INPUT_RULES = ["table inet my-filter {", "  chain input {", "    type filter hook input priority filter; policy drop;", "    ct state established,related accept", '    iifname "lo" accept', "    icmpv6 type { nd-neighbor-solicit, nd-neighbor-advert, nd-router-advert, mld-listener-query } accept", "    ip6 saddr fe80::/10 udp dport 546 accept", "    tcp dport 22 accept", "  }", "}"];
const forwardTable = (...rules) => ["table inet my-docker {", "  chain forward {", "    type filter hook forward priority filter; policy accept;", ...rules.map((rule) => `    ${rule}`), "  }", "}"];
const FORWARD_RULES = {
  iptables: {
    // The answers to what is already going on come first, so that nothing is cut off between two lines.
    user: ["iptables -I DOCKER-USER -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT", "iptables -I DOCKER-USER 2 -i eth0 ! -s 192.0.2.0/24 -j DROP", "ip6tables -I DOCKER-USER -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT", "ip6tables -I DOCKER-USER 2 -i eth0 -j DROP"],
    wrongport: ["iptables -I DOCKER-USER -i eth0 -p tcp --dport 8080 -j DROP"],
    origport: ["iptables -I DOCKER-USER -i eth0 -p tcp -m conntrack --ctorigdstport 8080 --ctdir ORIGINAL -j DROP"],
  },
  nftables: {
    user: forwardTable('iifname "eth0" ct state established,related accept', 'iifname "eth0" ip saddr != 192.0.2.0/24 drop', 'iifname "eth0" meta nfproto ipv6 drop'),
    wrongport: forwardTable('iifname "eth0" tcp dport 8080 drop'),
    origport: forwardTable('iifname "eth0" meta l4proto tcp ct original proto-dst 8080 ct direction original drop'),
  },
};
const FORWARD_DROP = ["table inet my-forward {", "  chain forward {", "    type filter hook forward priority filter; policy drop;", "  }", "}"];

/** The rules of a firewall choice: [{ how: "nft" | "sh", lines }]; nft parts are files for "nft -f". */
export function firewallRules(fw, backend = "iptables") {
  const parts = [];
  if (fw === "input" || fw === "both") parts.push({ how: "nft", lines: INPUT_RULES });
  if (fw === "fwddrop") parts.push({ how: "nft", lines: FORWARD_DROP });
  const forward = FORWARD_RULES[backend][fw === "both" ? "user" : fw];
  if (forward) parts.push({ how: backend === "iptables" ? "sh" : "nft", lines: forward });
  return parts;
}
/** Look first: what is there already? A table with the same name is added to, not replaced, and the way back removes all of it. */
export function lookFirst(fw, backend = "iptables") {
  const parts = firewallRules(fw, backend);
  return [
    ...(parts.some((part) => part.lines.some((line) => line.includes("eth0"))) ? ["ip route show default", "ip -6 route show default"] : []),
    ...(parts.some((part) => part.how === "nft") ? ["nft list ruleset"] : []),
    ...(parts.some((part) => part.how === "sh") ? ["iptables -S DOCKER-USER", ...(parts.some((part) => part.lines.some((line) => line.startsWith("ip6tables"))) ? ["ip6tables -S DOCKER-USER"] : [])] : []),
    ...(fw === "input" || fw === "both" ? ["ss -tlnp"] : []),
  ];
}
/** The way back: exactly what the choice added is taken away again, last things first. */
export function undoRules(fw, backend = "iptables") {
  return firewallRules(fw, backend).flatMap(({ how, lines }) => (how === "nft" ? [`nft delete ${lines[0].slice(0, -2)}`] : [...lines].reverse().map((line) => line.replace(/ -I DOCKER-USER( \d+)? /, " -D DOCKER-USER "))));
}
const TIMED = "sleep 120; nft delete table inet my-filter";
/** Stops every timer of this kind, also one that was set in another terminal. -x: the whole command line must be the same. */
const STOP_TIMED = `pkill -xf 'sh -c ${TIMED}'`;
/**
 * A chain that refuses everything else can lock its owner out. set comes before the rules, stop when a new login
 * works. set first stops an earlier one: otherwise that one takes away the rules later. The last line of stop shows
 * whether the rules are still there, because the time may have run out.
 */
export const timedUndo = (fw) => (["input", "both"].includes(fw) ? { set: [STOP_TIMED, `nohup sh -c '${TIMED}' > /dev/null 2>&1 &`], stop: [STOP_TIMED, "nft list table inet my-filter"] } : null);
