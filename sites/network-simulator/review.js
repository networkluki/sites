// The review: tries the network out and lists what is good and what is not. It does not read the
// rules; it sends test connections, so any way of solving a problem counts. Pure, no DOM.
import { activeRoutes, linksOf, forwards, mainIp, nodeById, otherEnd, patchLink } from "./net.js?v=f20a57e8e7";
import { publicHosts } from "./sim.js?v=f20a57e8e7";
import { probe } from "./trace.js?v=f20a57e8e7";

export function reach(net, from, to, svc) {
  return probe(net, { from, to, svc }).ok;
}

/** [{ id, ok, nodes, links }]; points that do not apply to the network are left out. */
export function review(net) {
  const out = [];
  const add = (id, ok, more = {}) => out.push({ id, ok, nodes: [], links: [], ...more });
  const first = (kind) => net.nodes.find((n) => n.kind === kind);
  const servers = net.nodes.filter((n) => n.kind === "server" && mainIp(net, n.id));
  const role = (r) => servers.filter((n) => n.role === r);
  const pcs = net.nodes.filter((n) => n.kind === "pc" && mainIp(net, n.id));
  const bad = first("attacker");
  const can = (from, to, svc) => reach(net, from.id, to.id, svc);

  if (bad && publicHosts(net).length) {
    const ssh = publicHosts(net).filter((s) => can(bad, s, "ssh"));
    add("ssh", ssh.length === 0, { nodes: ssh.map((n) => n.id) });
  }
  if (servers.length) {
    const weak = servers.filter((s) => s.svc.includes("ssh") && !s.keysOnly);
    add("keys", weak.length === 0, { nodes: weak.map((n) => n.id) });
  }
  const machines = [...servers, ...pcs];
  if (machines.length) {
    const old = machines.filter((n) => !n.patched);
    add("patched", old.length === 0, { nodes: old.map((n) => n.id) });
  }
  if (pcs.length && role("backup").length) {
    const open = role("backup").filter((b) => pcs.some((p) => can(p, b, "smb")));
    add("backup", open.length === 0, { nodes: open.map((n) => n.id) });
  } else if (servers.length) add("backup", false);
  if (pcs.length && role("db").length) {
    const open = role("db").filter((d) => pcs.some((p) => can(p, d, "db")));
    add("database", open.length === 0, { nodes: open.map((n) => n.id) });
  }
  if (bad && role("web").length) {
    const out2 = role("web").filter((w) => can(w, bad, "https"));
    add("egress", out2.length === 0, { nodes: out2.map((n) => n.id) });
  }
  if (publicHosts(net).length) {
    add("limit", net.nodes.some((n) => n.fw?.limit && linksOf(net, n.id).some((l) => nodeById(net, otherEnd(l, n.id)).kind === "internet")));
    add("upstream", net.upstream);
  }
  if (net.nodes.some((n) => n.fw)) add("watch", net.nodes.some((n) => n.fw?.ids && n.on));
  const weak = singlePoints(net);
  if (weak) add("spare", weak.length === 0, { links: weak });
  return out;
}

/** Cables between the visitor's own routers whose loss cuts a router off, or null when there are none. */
export function singlePoints(net) {
  const inner = net.links.filter((l) => [l.a, l.b].every((id) => forwards(nodeById(net, id)) && nodeById(net, id).kind !== "internet"));
  if (!inner.length) return null;
  const size = (n) => Object.values(activeRoutes(n)).reduce((s, t) => s + t.filter((r) => r.net === "0.0.0.0/0").length, 0);
  const before = size({ ...net, routing: "dynamic" });
  return inner.filter((l) => l.up && size({ ...patchLink(net, l.id, { up: false }), routing: "dynamic" }) < before).map((l) => l.id);
}
