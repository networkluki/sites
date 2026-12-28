// Ready-made networks. Addresses outside the private ranges are the ones RFC 5737 reserves for
// documentation, so nothing here points at a real computer.
import { newNode } from "./net.js?v=f20a57e8e7";

export const PRESETS = Object.freeze(["company", "home", "start"]);

function build(preset, nodes, links) {
  return {
    v: 1, preset, routing: "dynamic", upstream: false,
    nodes: nodes.map(([kind, id, name, x, z, more = {}]) => {
      const { role, fw, ...rest } = more;
      const node = Object.assign(newNode(kind, id, name, x, z, role), rest);
      if (fw) node.fw = { ...node.fw, ...fw };
      return node;
    }),
    links: links.map(([id, a, aip, b, bip, bits, more = {}]) => ({ id, a, b, aip, bip, bits, up: true, cost: 10, cap: 1000, ms: 1, ...more })),
  };
}
const rule = (act, src, dst, svc) => ({ act, src, dst, svc, on: true });

const OUTSIDE = [
  ["internet", "internet", "Internet", 0, -9],
  ["visitor", "visitor", "Visitors", -6, -12],
  ["cloud", "cloud", "Cloud service", 0, -14],
  ["attacker", "attacker", "Attacker", 6, -12],
];
const OUTSIDE_LINKS = [
  ["w1", "internet", "198.51.100.1", "visitor", "198.51.100.10", 28, { cap: 10000, ms: 8 }],
  ["w2", "internet", "198.51.100.17", "cloud", "198.51.100.18", 28, { cap: 10000, ms: 6 }],
  ["w3", "internet", "192.0.2.65", "attacker", "192.0.2.66", 28, { cap: 10000, ms: 12 }],
];

const MAKERS = {
  // A small company: public servers in a zone of their own, three routers in a triangle, an office
  // and a server room. It starts with a few mistakes that the review tab points out.
  company: () => build("company", [
    ...OUTSIDE,
    ["firewall", "fw1", "Edge firewall", 0, -5, { fw: { rules: [
      rule("allow", "internet", "host:web", "https"),
      rule("allow", "internet", "host:web", "ssh"),
      rule("allow", "internet", "host:mail", "smtp"),
      rule("allow", "host:web", "host:db", "db"),
      rule("allow", "net:203.0.113.16/28", "internet", "any"),
      rule("allow", "net:10.10.0.0/24", "any", "any"),
    ] } }],
    ["switch", "sw-dmz", "DMZ switch", 6, -5],
    ["server", "web", "Web server", 10, -6.5, { role: "web" }],
    ["server", "mail", "Mail server", 10, -3.5, { role: "mail", keysOnly: true, patched: true }],
    ["router", "r1", "Core router", 0, -1],
    ["router", "r2", "Office router", -5, 3],
    ["router", "r3", "Server router", 5, 3],
    ["switch", "sw-office", "Office switch", -8, 6.5],
    ["pc", "pc1", "Computer 1", -11.5, 5],
    ["pc", "pc2", "Computer 2", -11.5, 8.5],
    ["pc", "pc3", "Computer 3", -8, 10.5],
    ["firewall", "fw2", "Inner firewall", 6, 6.5, { fw: { rules: [rule("allow", "any", "any", "any")], nat: false } }],
    ["switch", "sw-srv", "Server switch", 7, 10],
    ["server", "db", "Database", 11, 8, { role: "db" }],
    ["server", "files", "File server", 11.5, 11.5, { role: "files" }],
    ["server", "backup", "Backup", 7, 13.5, { role: "backup" }],
  ], [
    ...OUTSIDE_LINKS,
    ["l1", "internet", "203.0.113.1", "fw1", "203.0.113.2", 30, { ms: 4 }],
    ["l2", "fw1", "203.0.113.17", "sw-dmz", null, 28],
    ["l3", "sw-dmz", null, "web", "203.0.113.18", 28],
    ["l4", "sw-dmz", null, "mail", "203.0.113.19", 28],
    ["l5", "fw1", "10.0.0.1", "r1", "10.0.0.2", 30],
    ["l6", "r1", "10.0.0.5", "r2", "10.0.0.6", 30],
    ["l7", "r1", "10.0.0.9", "r3", "10.0.0.10", 30],
    ["l8", "r2", "10.0.0.13", "r3", "10.0.0.14", 30],
    ["l9", "r2", "10.10.0.1", "sw-office", null, 24],
    ["l10", "sw-office", null, "pc1", "10.10.0.11", 24],
    ["l11", "sw-office", null, "pc2", "10.10.0.12", 24],
    ["l12", "sw-office", null, "pc3", "10.10.0.13", 24],
    ["l13", "r3", "10.0.0.17", "fw2", "10.0.0.18", 30],
    ["l14", "fw2", "10.20.0.1", "sw-srv", null, 24],
    ["l15", "sw-srv", null, "db", "10.20.0.11", 24],
    ["l16", "sw-srv", null, "files", "10.20.0.12", 24],
    ["l17", "sw-srv", null, "backup", "10.20.0.13", 24],
  ]),
  home: () => build("home", [
    ...OUTSIDE,
    ["firewall", "fw1", "Home router", 0, -4, { fw: { rules: [rule("allow", "net:192.168.1.0/24", "any", "any")] } }],
    ["switch", "sw1", "Home network", 0, 1],
    ["pc", "pc1", "Laptop", -5, 3],
    ["pc", "pc2", "Desktop", -2, 6],
    ["server", "files", "Home server", 3, 6, { role: "files" }],
    ["iot", "camera", "Camera", 6, 2],
  ], [
    ...OUTSIDE_LINKS,
    ["l1", "internet", "203.0.113.1", "fw1", "203.0.113.2", 30, { cap: 250, ms: 5 }],
    ["l2", "fw1", "192.168.1.1", "sw1", null, 24],
    ["l3", "sw1", null, "pc1", "192.168.1.11", 24],
    ["l4", "sw1", null, "pc2", "192.168.1.12", 24],
    ["l5", "sw1", null, "files", "192.168.1.20", 24],
    ["l6", "sw1", null, "camera", "192.168.1.30", 24],
  ]),
  // Just enough to build on.
  start: () => build("start", [
    ...OUTSIDE,
    ["firewall", "fw1", "Firewall", 0, -4, { fw: { rules: [rule("allow", "any", "internet", "https")] } }],
    ["switch", "sw1", "Switch", 0, 1],
    ["pc", "pc1", "Computer 1", -4, 3],
  ], [
    ...OUTSIDE_LINKS,
    ["l1", "internet", "203.0.113.1", "fw1", "203.0.113.2", 30, { ms: 4 }],
    ["l2", "fw1", "10.10.0.1", "sw1", null, 24],
    ["l3", "sw1", null, "pc1", "10.10.0.11", 24],
  ]),
};
export const makePreset = (id) => MAKERS[id]();
