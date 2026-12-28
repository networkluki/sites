// Follows one packet, and its answer, through the network. Pure, no DOM.
import { inNetwork, isPrivate } from "./addr.js?v=f20a57e8e7";
import { decide, wanLink } from "./firewall.js?v=f20a57e8e7";
import { SERVICES, activeRoutes, forwards, hostRoutes, ipOn, ipsOf, linkById, mainIp, nodeById, otherEnd, segment } from "./net.js?v=f20a57e8e7";

const TTL = 32;
const key = (p) => `${p.proto}|${p.src}|${p.dst}|${p.port}`;

/** One direction. Adds to steps and hops; returns { ok, reason }. */
function walk(net, tables, from, pkt, memory, leg, steps, hops) {
  let at = from;
  let ttl = TTL;
  const step = (type, more = {}) => steps.push({ type, node: at, leg, hop: hops.length, ...more });
  const fail = (reason, more = {}) => {
    step("drop", { reason, ...more });
    return { ok: false, reason, at };
  };
  for (;;) {
    const node = nodeById(net, at);
    if (!node.on) return fail("off");
    const states = memory[at];
    if (states && leg === "back") {
      // An answer to a translated connection: put the inside address back first.
      const inside = states.nat.get(`${pkt.proto}|${pkt.src}|${pkt.port}|${pkt.dst}`);
      if (inside) {
        step("unnat", { from: pkt.dst, to: inside });
        pkt.dst = inside;
      }
    }
    if (ipsOf(net, at).includes(pkt.dst)) {
      if (node.kind === "firewall" && at !== from) return fail("self");
      return { ok: true, at };
    }
    if (states && at !== from) {
      if (leg === "back") {
        if (!states.seen.has(key({ ...pkt, src: pkt.dst, dst: pkt.src }))) return fail("noState");
        step("state");
      } else {
        const d = decide(net, node.fw, pkt);
        if (!d.allow) return fail("firewall", { rule: d.rule });
        states.seen.add(key(pkt));
        step("allow", { rule: d.rule });
      }
    }
    const table = forwards(node) ? tables[at] ?? [] : hostRoutes(net, at);
    if (forwards(node) && at !== from) {
      ttl -= 1;
      if (ttl === 0) return fail("loop");
    }
    const route = table.find((r) => inNetwork(pkt.dst, r.net));
    if (!route) return fail(node.kind === "internet" && isPrivate(pkt.dst) ? "private" : "noRoute");
    const link = linkById(net, route.link);
    if (node.kind === "firewall" && node.fw.nat && isPrivate(pkt.src) && wanLink(net, at)?.id === link.id && leg === "out") {
      const outside = ipOn(link, at);
      states.nat.set(`${pkt.proto}|${pkt.dst}|${pkt.port}|${outside}`, pkt.src);
      step("nat", { from: pkt.src, to: outside });
      pkt.src = outside;
    }
    const target = route.via ?? pkt.dst;
    step("route", { net: route.net, via: route.via, link: link.id, routeType: route.type });
    const hit = segment(net, at, link).find((e) => e.ip === target);
    if (!hit) return fail(link.up ? "unreachable" : "cable", { target });
    let here = at;
    for (const l of hit.path) {
      const to = otherEnd(l, here);
      hops.push({ link: l.id, from: here, to, leg });
      here = to;
    }
    at = hit.node;
  }
}

/**
 * Tries to open a connection (or ping) from one device to another and get an answer back.
 * `dead` lists devices whose services have stopped. Returns
 * { ok, result, at, steps, hops, src, dst } where result is "open", "closed" or a drop reason.
 */
export function probe(net, { from, to, svc }, { tables = activeRoutes(net), dead = new Set() } = {}) {
  const [src, dst] = [mainIp(net, from), mainIp(net, to)];
  const steps = [];
  const hops = [];
  const base = { steps, hops, src, dst };
  if (!src || !dst) return { ...base, ok: false, result: "noAddress", at: src ? to : from };
  const s = svc === "icmp" ? { proto: "icmp", port: 0 } : svc === "flood" ? { proto: "udp", port: 40000 } : SERVICES[svc];
  const pkt = { src, dst, proto: s.proto, port: s.port };
  const memory = Object.fromEntries(net.nodes.filter((n) => n.fw).map((n) => [n.id, { seen: new Set(), nat: new Map() }]));
  steps.push({ type: "start", node: from, leg: "out", hop: 0, src, dst, proto: s.proto, port: s.port });
  const out = walk(net, tables, from, pkt, memory, "out", steps, hops);
  if (!out.ok) return { ...base, ok: false, result: out.reason, at: out.at };
  const host = nodeById(net, out.at);
  const listening = svc === "icmp" || (host.svc?.includes(svc) && !dead.has(host.id));
  steps.push({ type: listening ? "answer" : "closed", node: out.at, leg: "out", hop: hops.length, src: pkt.src });
  const reply = { src: pkt.dst, dst: pkt.src, proto: pkt.proto, port: pkt.port };
  const back = walk(net, tables, out.at, reply, memory, "back", steps, hops);
  if (!back.ok) return { ...base, ok: false, result: back.reason, at: back.at, delivered: true };
  steps.push({ type: listening ? "done" : "refused", node: back.at, leg: "back", hop: hops.length });
  return { ...base, ok: listening, result: listening ? "open" : "closed", at: out.at, delivered: true };
}
