// The network model: devices, cables, addresses and routing. Pure, no DOM.
//
// A network is plain JSON so that it can be saved: { v, preset, routing, upstream, nodes, links }.
// Interfaces live on the cables: a cable end on a device with an address (aip/bip) is an interface.
// Switches have no addresses; everything joined by switches shares one network segment.
import { freeAddress, inNetwork, ipToInt, isPrivate, networkOf } from "./addr.js?v=f20a57e8e7";

export const KINDS = Object.freeze(["internet", "visitor", "cloud", "attacker", "firewall", "router", "switch", "server", "pc", "iot"]);
/** Kinds the visitor can add. */
export const BUILDABLE = Object.freeze(["router", "firewall", "switch", "server", "pc", "iot"]);
export const ROLES = Object.freeze(["web", "db", "files", "backup", "mail"]);
export const SERVICES = Object.freeze({
  https: { proto: "tcp", port: 443 },
  ssh: { proto: "tcp", port: 22 },
  smb: { proto: "tcp", port: 445 },
  db: { proto: "tcp", port: 5432 },
  smtp: { proto: "tcp", port: 25 },
});
export const ROLE_SERVICES = Object.freeze({ web: ["https", "ssh"], db: ["db", "ssh"], files: ["smb", "ssh"], backup: ["smb", "ssh"], mail: ["smtp", "ssh"] });
export const MAX_NODES = 60;
export const MAX_LINKS = 120;
export const MAX_RULES = 40;
export const AREA = 16; // devices stay within ±AREA on the floor
export const MAX_NAME = 24;

const FORWARDERS = new Set(["internet", "firewall", "router"]);
export const forwards = (node) => FORWARDERS.has(node.kind);
export const isHost = (node) => !forwards(node) && node.kind !== "switch";
/** Devices that belong to the Internet side and not to the visitor's own network. */
export const isOutside = (node) => ["internet", "visitor", "cloud", "attacker"].includes(node.kind);

export const nodeById = (net, id) => net.nodes.find((n) => n.id === id);
export const linkById = (net, id) => net.links.find((l) => l.id === id);
export const linksOf = (net, id) => net.links.filter((l) => l.a === id || l.b === id);
export const otherEnd = (link, id) => (link.a === id ? link.b : link.a);
export const ipOn = (link, id) => (link.a === id ? link.aip : link.bip);
export const ipsOf = (net, id) => linksOf(net, id).map((l) => ipOn(l, id)).filter(Boolean);
export const mainIp = (net, id) => ipsOf(net, id)[0] ?? null;
export const works = (net, link) => link.up && nodeById(net, link.a).on && nodeById(net, link.b).on;

/** Every addressed cable end reachable from `id` through `link` without passing a router. */
export function segment(net, id, link, usable = (l) => works(net, l)) {
  const found = [];
  const seen = new Set([link.id]);
  let queue = [{ link, at: otherEnd(link, id), path: [link] }];
  while (queue.length) {
    const next = [];
    for (const { link: l, at, path } of queue) {
      if (!usable(l)) continue;
      const ip = ipOn(l, at);
      if (ip) found.push({ node: at, ip, bits: l.bits, path });
      if (nodeById(net, at).kind !== "switch") continue;
      for (const m of linksOf(net, at)) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        next.push({ link: m, at: otherEnd(m, at), path: [...path, m] });
      }
    }
    queue = next;
  }
  return found;
}

/**
 * Routing tables for every router, firewall and the Internet: device id → routes, most specific
 * first. The shortest path wins (sum of cable costs), as in a link-state protocol such as OSPF.
 * With `ideal` every cable and device counts as working: those are the routes someone would have
 * typed in by hand while everything was fine.
 */
export function computeRoutes(net, { ideal = false } = {}) {
  const usable = ideal ? () => true : (l) => works(net, l);
  const routers = net.nodes.filter((n) => forwards(n) && (ideal || n.on));
  const near = new Map(); // direct neighbours
  const own = new Map(); // connected networks
  for (const r of routers) {
    const neighbours = [];
    const connected = [];
    for (const l of linksOf(net, r.id)) {
      const ip = ipOn(l, r.id);
      if (!ip || !usable(l)) continue;
      connected.push({ net: networkOf(ip, l.bits), link: l.id, via: null, cost: 0, type: "connected" });
      for (const e of segment(net, r.id, l, usable)) if (forwards(nodeById(net, e.node))) neighbours.push({ to: e.node, via: e.ip, link: l.id, cost: l.cost });
    }
    near.set(r.id, neighbours);
    own.set(r.id, connected);
  }
  const tables = {};
  for (const r of routers) {
    const best = new Map([[r.id, { cost: 0, via: null, link: null }]]);
    const done = new Set();
    for (;;) {
      let at = null;
      for (const [id, x] of best) if (!done.has(id) && (at === null || x.cost < best.get(at).cost)) at = id;
      if (at === null) break;
      done.add(at);
      // Other people's traffic does not take a detour through the Internet.
      if (at !== r.id && nodeById(net, at).kind === "internet") continue;
      for (const n of near.get(at) ?? []) {
        const cost = best.get(at).cost + n.cost;
        if (best.has(n.to) && best.get(n.to).cost <= cost) continue;
        best.set(n.to, { cost, via: at === r.id ? n.via : best.get(at).via, link: at === r.id ? n.link : best.get(at).link });
      }
    }
    const routes = new Map(own.get(r.id).map((x) => [x.net, x]));
    const offer = (cidr, x) => {
      const old = routes.get(cidr);
      if (!old || x.cost < old.cost) routes.set(cidr, { net: cidr, link: x.link, via: x.via, cost: x.cost, type: "learned" });
    };
    for (const [id, x] of best) {
      if (id === r.id) continue;
      const kind = nodeById(net, id).kind;
      if (kind === "internet") {
        offer("0.0.0.0/0", x);
        continue;
      }
      for (const c of own.get(id)) if (r.kind !== "internet" || !isPrivate(c.net.split("/")[0])) offer(c.net, x);
    }
    const bits = (x) => Number(x.net.split("/")[1]);
    tables[r.id] = [...routes.values()].sort((a, b) => bits(b) - bits(a) || ipToInt(a.net.split("/")[0]) - ipToInt(b.net.split("/")[0]));
  }
  return tables;
}

/** The tables in force: recomputed all the time, or fixed as they were when everything worked. */
export const activeRoutes = (net) => computeRoutes(net, { ideal: net.routing === "static" });

/** What a computer, server or other end device knows: its own network and one default gateway. */
export function hostRoutes(net, id) {
  const link = linksOf(net, id)[0];
  if (!link || !ipOn(link, id)) return [];
  const own = { net: networkOf(ipOn(link, id), link.bits), link: link.id, via: null, cost: 0, type: "connected" };
  const gateways = segment(net, id, link, () => true).filter((e) => forwards(nodeById(net, e.node))).sort((a, b) => ipToInt(a.ip) - ipToInt(b.ip));
  return gateways.length ? [own, { net: "0.0.0.0/0", link: link.id, via: gateways[0].ip, cost: 0, type: "default" }] : [own];
}

/** Networks with a switch in them, and who is on them: [{ id: cidr, sw, nodes }]. */
export function lans(net) {
  const out = [];
  const seen = new Set();
  for (const sw of net.nodes.filter((n) => n.kind === "switch")) {
    if (seen.has(sw.id)) continue;
    const members = new Set([sw.id]);
    const queue = [sw.id];
    const ends = [];
    while (queue.length) {
      const at = queue.pop();
      seen.add(at);
      for (const l of linksOf(net, at)) {
        const to = otherEnd(l, at);
        if (ipOn(l, to)) ends.push({ node: to, ip: ipOn(l, to), bits: l.bits });
        if (!members.has(to)) {
          members.add(to);
          if (nodeById(net, to).kind === "switch") queue.push(to);
        }
      }
    }
    if (ends.length) out.push({ id: networkOf(ends[0].ip, ends[0].bits), sw: sw.id, nodes: [...members].filter((id) => !forwards(nodeById(net, id))) });
  }
  return out;
}

/** Which device answers on an address, or null. */
export function ownerOf(net, ip) {
  const link = net.links.find((l) => l.aip === ip || l.bip === ip);
  return link ? (link.aip === ip ? link.a : link.b) : null;
}

/* ---- Building ---- */

const usedIps = (net) => new Set(net.links.flatMap((l) => [l.aip, l.bip]).filter(Boolean));
const usedNets = (net) => new Set(net.links.filter((l) => l.aip || l.bip).map((l) => networkOf(l.aip ?? l.bip, l.bits)));
const freshId = (list, prefix) => {
  for (let i = 1; ; i += 1) if (!list.some((x) => x.id === `${prefix}${i}`)) return `${prefix}${i}`;
};

/** A small network between two routers: public towards the Internet, otherwise private. */
function pointToPoint(net, isPublic) {
  const taken = usedNets(net);
  const base = isPublic ? "203.0.113." : "10.0.";
  const all = isPublic ? Array.from({ length: 32 }, (_, i) => `${base}${128 + i * 4}/30`) : Array.from({ length: 256 }, (_, i) => `${base}${Math.floor(i / 64)}.${(i % 64) * 4}/30`);
  return all.find((n) => !taken.has(n)) ?? null;
}
function officeNet(net) {
  const taken = usedNets(net);
  for (let i = 30; i < 200; i += 10) if (!taken.has(`10.${i}.0.0/24`)) return `10.${i}.0.0/24`;
  return null;
}
/** The network used on a switch, or null when nothing on it has an address yet. */
export const lanOfSwitch = (net, id) => lans(net).find((l) => l.sw === id || l.nodes.includes(id))?.id ?? null;

/** Joins two devices with a cable and hands out addresses. Returns { net } or { error }. */
export function connect(net, aId, bId) {
  const [a, b] = [nodeById(net, aId), nodeById(net, bId)];
  if (!a || !b || aId === bId) return { error: "bad" };
  if (net.links.length >= MAX_LINKS) return { error: "full" };
  if (net.links.some((l) => (l.a === aId && l.b === bId) || (l.a === bId && l.b === aId))) return { error: "already" };
  for (const [x, y] of [[a, b], [b, a]]) {
    if (isHost(x) && linksOf(net, x.id).length) return { error: "oneCable" };
    if (isHost(x) && isHost(y)) return { error: "hostToHost" };
    if (x.kind === "internet" && !["router", "firewall"].includes(y.kind)) return { error: "internet" };
  }
  const link = { id: freshId(net.links, "l"), a: aId, b: bId, aip: null, bip: null, bits: 24, up: true, cost: 10, cap: 1000, ms: 1 };
  const switches = [a, b].filter((n) => n.kind === "switch");
  if (switches.length === 2) {
    const [na, nb] = [lanOfSwitch(net, aId), lanOfSwitch(net, bId)];
    if (na && nb && na !== nb) return { error: "twoNets" };
    if (na && nb) return { error: "loop" };
  } else if (switches.length === 1) {
    const [sw, dev] = a.kind === "switch" ? [a, b] : [b, a];
    let cidr = lanOfSwitch(net, sw.id);
    if (!cidr) {
      if (isHost(dev)) return { error: "noGateway" };
      cidr = officeNet(net);
    }
    if (!cidr) return { error: "full" };
    const ip = freeAddress(cidr, usedIps(net));
    if (!ip) return { error: "full" };
    link.bits = Number(cidr.split("/")[1]);
    link[a === dev ? "aip" : "bip"] = ip;
  } else {
    const cidr = pointToPoint(net, a.kind === "internet" || b.kind === "internet");
    if (!cidr) return { error: "full" };
    const used = usedIps(net);
    // The router end gets the first address.
    const [first, second] = isHost(a) ? [b, a] : [a, b];
    const one = freeAddress(cidr, used);
    used.add(one);
    link.bits = 30;
    link[first === a ? "aip" : "bip"] = one;
    link[second === a ? "aip" : "bip"] = freeAddress(cidr, used);
  }
  return { net: { ...net, links: [...net.links, link] }, link: link.id };
}

export const cleanName = (text) => String(text).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);

export function newNode(kind, id, name, x, z, role = null) {
  const node = { id, kind, name, x, z, on: true };
  if (isHost(node)) Object.assign(node, { role: kind === "server" ? role ?? "web" : null, svc: [], keysOnly: false, autoblock: false, patched: false });
  if (kind === "server") node.svc = [...ROLE_SERVICES[node.role]];
  if (kind === "pc") node.svc = ["smb"];
  if (["cloud", "iot", "attacker"].includes(kind)) node.svc = ["https"];
  if (kind === "firewall") node.fw = { rules: [], policy: "deny", nat: true, limit: false, ids: false };
  return node;
}

const clampPos = (v) => Math.max(-AREA, Math.min(AREA, Math.round(v * 2) / 2));
/** A free spot on the floor near (x, z). */
function freeSpot(net, x, z) {
  for (let r = 2.5; r < 2 * AREA; r += 1) {
    for (let k = 0; k < 12; k += 1) {
      const [px, pz] = [clampPos(x + r * Math.cos((k * Math.PI) / 6 + 0.5)), clampPos(z + r * Math.sin((k * Math.PI) / 6 + 0.5))];
      if (net.nodes.every((n) => Math.hypot(n.x - px, n.z - pz) >= 2.2)) return [px, pz];
    }
  }
  return [0, 0];
}

/** Adds a device, joined to `parent`. Returns { net, id } or { error }. */
export function addNode(net, { kind, name, parent, role }) {
  if (!BUILDABLE.includes(kind)) return { error: "bad" };
  if (net.nodes.length >= MAX_NODES) return { error: "full" };
  const to = nodeById(net, parent);
  if (!to) return { error: "bad" };
  const id = freshId(net.nodes, kind);
  const [x, z] = freeSpot(net, to.x, to.z);
  const node = newNode(kind, id, cleanName(name) || id, x, z, ROLES.includes(role) ? role : undefined);
  const joined = connect({ ...net, nodes: [...net.nodes, node] }, parent, id);
  return joined.error ? joined : { net: joined.net, id };
}

export function removeNode(net, id) {
  const node = nodeById(net, id);
  if (!node || isOutside(node)) return { error: "bad" };
  const nodes = net.nodes.filter((n) => n.id !== id).map((n) => (n.fw ? { ...n, fw: { ...n.fw, rules: n.fw.rules.filter((r) => r.src !== `host:${id}` && r.dst !== `host:${id}`) } } : n));
  return { net: { ...net, nodes, links: net.links.filter((l) => l.a !== id && l.b !== id) } };
}
export const removeLink = (net, id) => ({ net: { ...net, links: net.links.filter((l) => l.id !== id) } });
export const patchNode = (net, id, change) => ({ ...net, nodes: net.nodes.map((n) => (n.id === id ? { ...n, ...change } : n)) });
export const patchLink = (net, id, change) => ({ ...net, links: net.links.map((l) => (l.id === id ? { ...l, ...change } : l)) });
export const moveNode = (net, id, x, z) => patchNode(net, id, { x: clampPos(x), z: clampPos(z) });

/* ---- Reading a saved network. Everything from a file is untrusted. ---- */

const isId = (v) => typeof v === "string" && /^[a-z][a-z0-9-]{0,23}$/.test(v);
const isNum = (v, lo, hi) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const bool = (v) => v === true;

export function parseNet(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== 1 || !Array.isArray(raw.nodes) || !Array.isArray(raw.links)) return null;
  if (raw.nodes.length < 1 || raw.nodes.length > MAX_NODES || raw.links.length > MAX_LINKS) return null;
  const nodes = [];
  for (const n of raw.nodes) {
    if (!n || typeof n !== "object" || !isId(n.id) || nodes.some((x) => x.id === n.id) || !KINDS.includes(n.kind)) return null;
    if (typeof n.name !== "string" || !cleanName(n.name) || !isNum(n.x, -AREA, AREA) || !isNum(n.z, -AREA, AREA)) return null;
    const node = newNode(n.kind, n.id, cleanName(n.name), n.x, n.z, ROLES.includes(n.role) ? n.role : undefined);
    node.on = bool(n.on);
    if (isHost(node)) {
      if (!Array.isArray(n.svc) || n.svc.some((s) => typeof s !== "string" || !Object.hasOwn(SERVICES, s))) return null;
      Object.assign(node, { svc: [...new Set(n.svc)], keysOnly: bool(n.keysOnly), autoblock: bool(n.autoblock), patched: bool(n.patched) });
    }
    if (n.kind === "firewall") {
      const fw = n.fw;
      if (!fw || !Array.isArray(fw.rules) || fw.rules.length > MAX_RULES || !["allow", "deny"].includes(fw.policy)) return null;
      const rules = [];
      for (const r of fw.rules) {
        if (!r || !["allow", "deny"].includes(r.act) || !isAlias(r.src) || !isAlias(r.dst) || !(r.svc === "any" || r.svc === "icmp" || (typeof r.svc === "string" && Object.hasOwn(SERVICES, r.svc)))) return null;
        rules.push({ act: r.act, src: r.src, dst: r.dst, svc: r.svc, on: bool(r.on) });
      }
      node.fw = { rules, policy: fw.policy, nat: bool(fw.nat), limit: bool(fw.limit), ids: bool(fw.ids) };
    }
    nodes.push(node);
  }
  const net = { v: 1, preset: isId(raw.preset) ? raw.preset : "company", routing: raw.routing === "static" ? "static" : "dynamic", upstream: bool(raw.upstream), nodes, links: [] };
  if (nodes.filter((n) => n.kind === "internet").length !== 1) return null;
  const ips = new Set();
  for (const l of raw.links) {
    if (!l || typeof l !== "object" || !isId(l.id) || net.links.some((x) => x.id === l.id) || l.a === l.b) return null;
    if (!isNum(l.bits, 8, 30) || !Number.isInteger(l.bits) || !isNum(l.cost, 1, 1000) || !isNum(l.cap, 1, 100000) || !isNum(l.ms, 0, 1000)) return null;
    for (const [end, ip] of [[l.a, l.aip], [l.b, l.bip]]) {
      const node = nodes.find((n) => n.id === end);
      if (!node || (node.kind === "switch") !== (ip === null)) return null;
      if (ip !== null && (ipToInt(ip) === null || ips.has(ip))) return null;
      if (ip !== null) ips.add(ip);
      if (isHost(node) && net.links.some((x) => x.a === end || x.b === end)) return null;
    }
    if (l.aip && l.bip && !inNetwork(l.aip, networkOf(l.bip, l.bits))) return null;
    net.links.push({ id: l.id, a: l.a, b: l.b, aip: l.aip, bip: l.bip, bits: l.bits, up: bool(l.up), cost: l.cost, cap: l.cap, ms: l.ms, ...(l.cut === true ? { cut: true } : {}) });
  }
  return net;
}

const isAlias = (v) => typeof v === "string" && (v === "any" || v === "internet" || (v.startsWith("host:") && isId(v.slice(5))) || (/^net:[\d.]+\/\d{1,2}$/.test(v) && ipToInt(v.slice(4).split("/")[0]) !== null && Number(v.split("/")[1]) <= 32));
