import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import * as addr from "../addr.js";
import * as fw from "../firewall.js";
import { MISSIONS, checkGoals, missionById } from "../missions.js";
import * as N from "../net.js";
import { PRESETS, makePreset } from "../presets.js";
import { reach, review, singlePoints } from "../review.js";
import * as sim from "../sim.js";
import { SOURCES } from "../sources.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";
import { probe } from "../trace.js";
import { computeToken, references } from "./version.mjs";

const company = () => makePreset("company");
const go = (net, from, to, svc = "https") => probe(net, { from, to, svc });
const rules = (net, id, list, more = {}) => N.patchNode(net, id, { fw: { ...N.nodeById(net, id).fw, ...more, rules: list } });
const rule = (act, src, dst, svc = "any") => ({ act, src, dst, svc, on: true });
const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
/** Runs an attack for a while and returns { s, last }. */
function attack(net, ids, seconds) {
  const s = sim.newSim();
  for (const id of [ids].flat()) sim.setAttack(s, id, true);
  let last;
  for (let i = 0; i < seconds; i += 1) last = sim.tick(net, s);
  return { s, last };
}

test.describe("addresses", () => {
  test("parsing is strict", () => {
    expect(addr.ipToInt("255.255.255.255")).toBe(4294967295);
    for (const bad of ["", "1.2.3", "1.2.3.4.5", "256.1.1.1", "01.2.3.4", "1.2.3.x", null, undefined, "::1"]) expect(addr.ipToInt(bad)).toBeNull();
    expect(addr.intToIp(addr.ipToInt("203.0.113.18"))).toBe("203.0.113.18");
  });
  test("networks", () => {
    expect(addr.networkOf("203.0.113.18", 28)).toBe("203.0.113.16/28");
    expect(addr.inNetwork("203.0.113.31", "203.0.113.16/28")).toBe(true);
    expect(addr.inNetwork("203.0.113.32", "203.0.113.16/28")).toBe(false);
    expect(addr.inNetwork("8.8.8.8", "0.0.0.0/0")).toBe(true);
    expect(["10.1.2.3", "172.31.0.1", "192.168.9.9"].every(addr.isPrivate)).toBe(true);
    expect(["172.32.0.1", "11.0.0.1", "192.169.0.1"].some(addr.isPrivate)).toBe(false);
    expect(addr.freeAddress("10.0.0.0/30", new Set(["10.0.0.1", "10.0.0.2"]))).toBeNull();
  });
  test("the ready-made networks only use private and documentation addresses", () => {
    const docs = ["192.0.2.0/24", "198.51.100.0/24", "203.0.113.0/24"];
    for (const id of PRESETS) for (const l of makePreset(id).links) for (const ip of [l.aip, l.bip]) if (ip) expect(addr.isPrivate(ip) || docs.some((d) => addr.inNetwork(ip, d)), ip).toBe(true);
  });
});

test.describe("routing", () => {
  test("the shortest way wins, and a broken cable gives a new way", () => {
    const way = (net) => go(net, "web", "db", "db").hops.filter((h) => h.leg === "out").map((h) => h.to);
    expect(way(company())).toEqual(["sw-dmz", "fw1", "r1", "r3", "fw2", "sw-srv", "db"]);
    expect(way(N.patchLink(company(), "l7", { up: false }))).toEqual(["sw-dmz", "fw1", "r1", "r2", "r3", "fw2", "sw-srv", "db"]);
    expect(way(N.patchLink(company(), "l7", { cost: 50 }))).toContain("r2");
  });
  test("fixed routes do not find a new way", () => {
    const net = { ...N.patchLink(company(), "l7", { up: false }), routing: "static" };
    expect(go(net, "web", "db", "db")).toMatchObject({ ok: false, result: "cable", at: "r1" });
    expect(go({ ...net, routing: "dynamic" }, "web", "db", "db").ok).toBe(true);
  });
  test("a router that is off is passed by, and one without a way around cuts the net", () => {
    expect(go(N.patchNode(company(), "r1", { on: false }), "pc1", "files", "smb").ok).toBe(true);
    expect(go(N.patchNode(company(), "r1", { on: false }), "pc1", "cloud").ok).toBe(false);
    expect(go(N.patchNode(company(), "r2", { on: false }), "pc1", "cloud")).toMatchObject({ result: "unreachable", at: "pc1" });
  });
  test("the Internet knows no private networks", () => {
    const nets = N.computeRoutes(company()).internet.map((r) => r.net);
    expect(nets).toContain("203.0.113.16/28");
    expect(nets.some((n) => addr.isPrivate(n.split("/")[0]))).toBe(false);
    expect(go(company(), "attacker", "db", "db")).toMatchObject({ result: "private", at: "internet" });
  });
  test("tables are sorted with the most specific line first and end with the default way", () => {
    for (const table of Object.values(N.computeRoutes(company()))) {
      const bits = table.map((r) => Number(r.net.split("/")[1]));
      expect(bits).toEqual([...bits].sort((a, b) => b - a));
    }
    expect(N.computeRoutes(company()).r3.at(-1)).toMatchObject({ net: "0.0.0.0/0", via: "10.0.0.9", cost: 30 });
  });
});

test.describe("firewall and packets", () => {
  test("the first matching rule decides", () => {
    const base = company();
    const a = rules(base, "fw1", [rule("deny", "internet", "host:web", "https"), rule("allow", "any", "any")]);
    expect(go(a, "visitor", "web")).toMatchObject({ result: "firewall", at: "fw1" });
    expect(go(a, "visitor", "web").steps.at(-1)).toMatchObject({ type: "drop", rule: 0 });
    expect(go(rules(base, "fw1", [rule("allow", "any", "any"), rule("deny", "internet", "host:web", "https")]), "visitor", "web").ok).toBe(true);
  });
  test("a rule that is off counts for nothing, and the policy decides the rest", () => {
    const base = company();
    const off = { ...rule("allow", "any", "any"), on: false };
    expect(go(rules(base, "fw1", [off]), "visitor", "web").steps.at(-1)).toMatchObject({ rule: -1 });
    expect(go(rules(base, "fw1", [off], { policy: "allow" }), "visitor", "web").ok).toBe(true);
  });
  test("answers pass because the firewall remembers the question, but the other end cannot start", () => {
    const net = rules(company(), "fw1", [rule("allow", "net:10.10.0.0/24", "internet", "https")]);
    expect(go(net, "pc1", "cloud").ok).toBe(true);
    expect(go(net, "pc1", "cloud").steps.map((s) => s.type)).toContain("state");
    expect(go(net, "web", "cloud").ok).toBe(false);
  });
  test("an answer that comes back through another firewall is stopped", () => {
    // Two firewalls side by side: out through one, home through the other.
    let net = company();
    net = N.patchLink(net, "l13", { cost: 1 });
    const wall = N.addNode(net, { kind: "firewall", parent: "r2", name: "Side" });
    net = N.connect(wall.net, wall.id, "sw-srv").net;
    const p = go(rules(net, wall.id, [rule("allow", "any", "any")], { nat: false }), "pc1", "files", "smb");
    // The file server's gateway is still the inner firewall, which never saw the question.
    expect(p).toMatchObject({ ok: false, result: "noState", at: "fw2" });
  });
  test("NAT swaps the private sender on the way out and back again", () => {
    const p = go(company(), "pc1", "cloud");
    expect(p.steps.find((s) => s.type === "nat")).toMatchObject({ node: "fw1", from: "10.10.0.11", to: "203.0.113.2" });
    expect(p.steps.find((s) => s.type === "unnat")).toMatchObject({ to: "10.10.0.11" });
    const without = N.patchNode(company(), "fw1", { fw: { ...N.nodeById(company(), "fw1").fw, nat: false } });
    expect(go(without, "pc1", "cloud")).toMatchObject({ ok: false, result: "private", delivered: true });
  });
  test("neighbours on a switch reach each other whatever the firewalls say", () => {
    expect(go(rules(rules(company(), "fw1", []), "fw2", []), "pc1", "pc2", "smb").ok).toBe(true);
  });
  test("a port that nobody listens on answers no", () => {
    expect(go(company(), "pc1", "files", "https")).toMatchObject({ ok: false, result: "closed", delivered: true });
  });
  test("the path is a chain of real cables", () => {
    const net = company();
    for (const a of net.nodes.filter(N.isHost)) for (const b of net.nodes.filter(N.isHost)) for (const svc of ["icmp", "smb"]) {
      let at = a.id;
      for (const hop of go(net, a.id, b.id, svc).hops) {
        const l = N.linkById(net, hop.link);
        expect(hop.from).toBe(at);
        expect(N.otherEnd(l, hop.from)).toBe(hop.to);
        at = hop.to;
      }
    }
  });
  test("the nftables text follows the rules in order and leaves out unused parts", () => {
    const text = fw.toNft(company(), "fw1");
    expect(text).toContain("policy drop;");
    expect(text.indexOf("tcp dport 443 accept")).toBeLessThan(text.indexOf("tcp dport 22 accept"));
    expect(text).toContain("ip saddr 203.0.113.18 ip daddr 10.20.0.11 tcp dport 5432 accept");
    expect(text).toContain('oifname "wan0" snat to 203.0.113.2');
    expect(text).not.toContain("flood4");
    expect(fw.toNft(company(), "fw2")).not.toContain("snat");
    expect(fw.toNft(N.patchNode(company(), "fw1", { name: 'x"; drop' }), "fw1")).toBe(text); // names never reach the file
  });
});

test.describe("simulation", () => {
  test("a calm day works in every ready-made network", () => {
    for (const id of PRESETS) {
      const { last } = attack(makePreset(id), [], 5);
      expect(last.availability, id).toBeCloseTo(1, 6);
      expect(last.peak.share).toBeLessThan(0.7);
    }
  });
  test("the same network always gives the same result", () => {
    const once = () => JSON.stringify(attack(company(), [...sim.ATTACKS], 40).last);
    expect(once()).toBe(once());
  });
  test("a request flood: the limit per sender helps, filtering at the provider does not", () => {
    const limited = N.patchNode(company(), "fw1", { fw: { ...N.nodeById(company(), "fw1").fw, limit: true } });
    expect(attack(company(), "httpflood", 3).last.availability).toBeLessThan(0.8);
    expect(attack(limited, "httpflood", 3).last.availability).toBeGreaterThan(0.99);
    expect(attack({ ...company(), upstream: true }, "httpflood", 3).last.availability).toBeLessThan(0.8);
  });
  test("a full line: no firewall setting helps, filtering at the provider does", () => {
    const strict = N.patchNode(company(), "fw1", { fw: { ...N.nodeById(company(), "fw1").fw, limit: true } });
    expect(attack(company(), "pipeflood", 3).last.peak).toMatchObject({ link: "l1" });
    expect(attack(strict, "pipeflood", 3).last.availability).toBeLessThan(0.8);
    expect(attack({ ...company(), upstream: true }, "pipeflood", 3).last.availability).toBeGreaterThan(0.99);
  });
  test("password guessing: 30 seconds without protection, never with keys, slowly with blocking", () => {
    expect(attack(company(), "login", 28).last.broken).toEqual([]);
    expect(attack(company(), "login", 32).last.broken).toEqual(["web"]);
    expect(attack(N.patchNode(company(), "web", { keysOnly: true }), "login", 200).last.broken).toEqual([]);
    const slow = attack(N.patchNode(company(), "web", { autoblock: true }), "login", 200);
    expect(slow.last.broken).toEqual([]);
    expect(slow.s.hosts.web.guesses).toBeGreaterThan(10);
    expect(slow.s.hosts.web.guesses).toBeLessThan(30);
  });
  test("the infection reaches what it can reach, and stops at rules and updates", () => {
    expect(attack(company(), "worm", 40).last.infected.sort()).toEqual(["backup", "files", "pc1", "pc2", "pc3"]);
    const walled = rules(company(), "fw2", [rule("deny", "net:10.10.0.0/24", "any", "smb"), rule("allow", "any", "any")]);
    expect(attack(walled, "worm", 40).last.infected.sort()).toEqual(["pc1", "pc2", "pc3"]);
    const patched = { ...company(), nodes: company().nodes.map((n) => (n.kind === "server" ? { ...n, patched: true } : n)) };
    expect(attack(patched, "worm", 40).last.infected.sort()).toEqual(["pc1", "pc2", "pc3"]);
  });
  test("data theft needs a way out", () => {
    expect(attack(company(), "theft", 10).last.leaked).toBeCloseTo(60, 0);
    const shut = rules(company(), "fw1", N.nodeById(company(), "fw1").fw.rules.filter((r) => r.dst !== "internet"));
    expect(attack(shut, "theft", 10).last.leaked).toBe(0);
  });
  test("the mapping finds exactly what is open to the Internet", () => {
    expect(attack(company(), "scan", 12).s.found.sort()).toEqual(["mail:smtp", "web:https", "web:ssh"]);
  });
  test("warnings about attacks only come when a firewall watches", () => {
    const keys = (net) => attack(net, ["scan", "httpflood"], 3).s.log.map((e) => e.key);
    expect(keys(company())).not.toContain("floodSeen");
    const watching = N.patchNode(company(), "fw1", { fw: { ...N.nodeById(company(), "fw1").fw, ids: true } });
    expect(keys(watching)).toEqual(expect.arrayContaining(["floodSeen", "scanSeen"]));
  });
  test("restoring needs a healthy backup", () => {
    const { s } = attack(company(), "worm", 12);
    expect(sim.restore(company(), s, "pc2")).toBe("ok");
    const late = attack(company(), "worm", 40).s;
    expect(sim.restore(company(), late, "files")).toBe("noBackup");
    expect(sim.restore(company(), late, "web")).toBe("clean");
  });
  test("the log and the history stay limited", () => {
    const { s } = attack(company(), [...sim.ATTACKS], 400);
    expect(s.history).toHaveLength(sim.LIMITS.history);
    expect(s.log.length).toBeLessThanOrEqual(sim.LIMITS.log);
  });
  test("every logged event has a text in both languages", () => {
    const source = file("sim.js");
    const keys = [...source.matchAll(/(?:logEvent\(sim, "\w+", |edge\([^;]*?, "(?:good|warn|crit)", )"(\w+)"/g)].map((m) => m[1]);
    expect(new Set(keys).size).toBeGreaterThan(12);
    for (const k of keys) for (const t of [SV, EN]) expect(t.log.events[k], k).toBeTruthy();
  });
});

test.describe("missions", () => {
  // One solution for each, made with the same functions as the buttons use.
  const drop = (net, id, test_) => rules(net, id, N.nodeById(net, id).fw.rules.filter((r) => !test_(r)));
  const SOLVE = {
    open: (n) => rules(n, "fw1", [rule("allow", "internet", "host:web", "https"), ...N.nodeById(n, "fw1").fw.rules]),
    cable: (n) => ({ ...n, routing: "dynamic" }),
    login: (n) => drop(n, "fw1", (r) => r.svc === "ssh"),
    httpflood: (n) => N.patchNode(n, "fw1", { fw: { ...N.nodeById(n, "fw1").fw, limit: true } }),
    pipeflood: (n) => ({ ...n, upstream: true }),
    worm: (n) => ["files", "pc1", "pc2", "pc3"].reduce((x, id) => N.patchNode(x, id, { patched: true }), rules(n, "fw2", [rule("deny", "net:10.10.0.0/24", "host:backup", "smb"), rule("allow", "any", "any")])),
    theft: (n) => drop(n, "fw1", (r) => r.src === "net:203.0.113.16/28"),
  };
  for (const m of MISSIONS) {
    test(`${m.id} starts unsolved and can be solved`, () => {
      const start = m.make();
      const ctx = (net, tests = []) => {
        const { s, last } = attack(net, m.attacks, Math.max(1, m.hold));
        if (m.id === "worm") sim.restore(net, s, "pc1");
        return { net, sim: s, last, tests };
      };
      expect(checkGoals(m, ctx(start)).every((g) => g.ok)).toBe(false);
      const tests = m.id === "ping" ? [["pc1", "cloud"], ["attacker", "pc1"]].map(([from, to]) => ({ from, to, ...probe(start, { from, to, svc: "https" }) })) : [];
      const solved = SOLVE[m.id] ? SOLVE[m.id](start) : start;
      expect(checkGoals(m, ctx(solved, tests)).filter((g) => !g.ok)).toEqual([]);
      expect(N.parseNet(JSON.parse(JSON.stringify(start)))).toEqual(start);
    });
  }
  test("cutting everything off solves nothing", () => {
    for (const id of ["login", "worm", "theft"]) {
      const net = rules(rules(missionById(id).make(), "fw1", []), "fw2", []);
      const { s, last } = attack(net, missionById(id).attacks, 5);
      expect(checkGoals(missionById(id), { net, sim: s, last, tests: [] }).every((g) => g.ok), id).toBe(false);
    }
  });
});

test.describe("building", () => {
  test("a new computer gets a free address in the right network and reaches the Internet", () => {
    const r = N.addNode(company(), { kind: "pc", parent: "sw-office", name: "New" });
    expect(N.mainIp(r.net, r.id)).toBe("10.10.0.2");
    expect(go(r.net, r.id, "cloud").ok).toBe(true);
  });
  test("a whole new branch works", () => {
    let r = N.addNode(company(), { kind: "router", parent: "r2", name: "" });
    const router = r.id;
    r = N.addNode(r.net, { kind: "switch", parent: router, name: "" });
    const sw = r.id;
    r = N.addNode(r.net, { kind: "server", role: "files", parent: sw, name: "" });
    expect(go(r.net, "pc1", r.id, "smb").ok).toBe(true);
    expect(N.nodeById(r.net, router).name).toBe(router);
    expect(N.parseNet(JSON.parse(JSON.stringify(r.net)))).toEqual(r.net);
  });
  test("cables that make no sense are refused with a reason that has a text", () => {
    const net = company();
    const cases = [["pc1", "pc2", "oneCable"], ["pc1", "r3", "oneCable"], ["r1", "r2", "already"], ["r1", "r1", "bad"], ["internet", "sw-office", "internet"], ["sw-office", "sw-srv", "twoNets"], ["r1", "nope", "bad"]];
    for (const [a, b, error] of cases) {
      expect(N.connect(net, a, b), `${a}-${b}`).toEqual({ error });
      for (const t of [SV, EN]) expect(t.build.error[error]).toBeTruthy();
    }
    const alone = { ...net, nodes: [...net.nodes, N.newNode("switch", "lone", "Lone", 0, 0), N.newNode("pc", "pc9", "P", 1, 1)] };
    expect(N.connect(alone, "lone", "pc9")).toEqual({ error: "noGateway" });
  });
  test("addresses never collide, whatever is built", () => {
    let net = company();
    const parents = ["sw-office", "r1", "fw2", "sw-dmz", "r3"];
    for (let i = 0; i < 80; i += 1) {
      const r = N.addNode(net, { kind: N.BUILDABLE[i % N.BUILDABLE.length], parent: parents[i % parents.length], role: "db", name: `n${i}` });
      if (!r.error) net = r.net;
      else expect(["full"]).toContain(r.error);
    }
    expect(net.nodes).toHaveLength(N.MAX_NODES);
    const ips = net.links.flatMap((l) => [l.aip, l.bip]).filter(Boolean);
    expect(new Set(ips).size).toBe(ips.length);
    expect(N.parseNet(JSON.parse(JSON.stringify(net)))).toEqual(net);
  });
  test("removing a device also removes its cables and rules, but the Internet stays", () => {
    const { net } = N.removeNode(company(), "web");
    expect(net.links.some((l) => l.a === "web" || l.b === "web")).toBe(false);
    expect(N.nodeById(net, "fw1").fw.rules.some((r) => [r.src, r.dst].includes("host:web"))).toBe(false);
    expect(N.removeNode(company(), "internet")).toEqual({ error: "bad" });
    expect(() => attack(net, [...sim.ATTACKS], 5)).not.toThrow();
  });
  test("damaged and hostile files are refused", () => {
    const change = (f) => {
      const x = JSON.parse(JSON.stringify(company()));
      f(x);
      return N.parseNet(x);
    };
    expect(change(() => {})).toEqual(company());
    for (const bad of [null, 1, "x", [], {}, { v: 1 }, { v: 1, nodes: [], links: [] }]) expect(N.parseNet(bad)).toBeNull();
    const cases = [
      (x) => { x.v = 2; }, (x) => { x.nodes[0].kind = "__proto__"; }, (x) => { x.nodes[1].id = "internet"; }, (x) => { x.nodes[3].x = 1e9; }, (x) => { x.nodes[3].name = " "; },
      (x) => { x.links[0].aip = "999.1.1.1"; }, (x) => { x.links[0].aip = null; }, (x) => { x.links[0].bip = x.links[0].aip; }, (x) => { x.links[0].a = "ghost"; }, (x) => { x.links[0].bits = 24.5; }, (x) => { x.links[0].cap = -1; },
      (x) => { x.nodes[4].fw.rules[0].svc = "constructor"; }, (x) => { x.nodes[4].fw.rules[0].src = "net:1.2.3.4/99"; }, (x) => { x.nodes[4].fw.policy = "maybe"; }, (x) => { x.nodes[6].svc = ["toString"]; },
      (x) => { x.nodes = x.nodes.filter((n) => n.kind !== "internet"); x.links = x.links.filter((l) => l.a !== "internet"); },
    ];
    cases.forEach((f, i) => expect(change(f), `case ${i}`).toBeNull());
    expect(change((x) => { x.nodes[3].name = "a\u202eb\u0000c"; }).nodes[3].name).toBe("abc");
    expect(change((x) => { x.extra = 1; x.nodes[0].evil = 2; })).toEqual(company());
  });
});

test.describe("review", () => {
  test("points out the mistakes in the ready-made company and accepts the fixes", () => {
    const bad = (net) => review(net).filter((x) => !x.ok).map((x) => x.id);
    expect(bad(company())).toEqual(["ssh", "keys", "patched", "backup", "database", "egress", "limit", "upstream", "watch", "spare"]);
    let net = { ...company(), upstream: true, nodes: company().nodes.map((n) => ({ ...n, ...(n.kind === "server" ? { keysOnly: true } : {}), ...(N.isHost(n) ? { patched: true } : {}) })) };
    net = rules(net, "fw1", [rule("allow", "internet", "host:web", "https"), rule("allow", "host:web", "host:db", "db"), rule("allow", "net:10.10.0.0/24", "any")], { limit: true, ids: true });
    net = rules(net, "fw2", [rule("allow", "host:web", "host:db", "db"), rule("allow", "net:10.10.0.0/24", "host:files", "smb")]);
    net = N.connect(N.connect(net, "fw1", "r2").net, "fw2", "r2").net;
    expect(bad(net)).toEqual([]);
    expect(reach(net, "pc1", "files", "smb") && reach(net, "visitor", "web", "https")).toBe(true);
  });
  test("finds the cables without a spare way", () => expect(singlePoints(company())).toEqual(["l5", "l13"]));
  test("works for every ready-made network and has texts for every point", () => {
    for (const id of PRESETS) for (const x of review(makePreset(id))) for (const t of [SV, EN]) expect(t.review.items[x.id]).toHaveLength(3);
  });
});

test.describe("texts and files", () => {
  test("both languages have the same keys, lists and placeholders", () => {
    const shape = (v) => (Array.isArray(v) ? v.map(shape) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : (String(v).match(/\{\w+\}/g) ?? []).sort().join());
    expect(shape(SV)).toEqual(shape(EN));
    for (const t of [SV, EN]) {
      expect(Object.keys(t.kinds)).toEqual([...N.KINDS]);
      expect(Object.keys(t.roles)).toEqual([...N.ROLES]);
      expect(Object.keys(t.attack.items)).toEqual([...sim.ATTACKS]);
      expect(Object.keys(t.mission.items)).toEqual(MISSIONS.map((m) => m.id));
      for (const m of MISSIONS) expect(Object.keys(t.mission.items[m.id].goals)).toEqual(m.goals.map((g) => g[0]));
      for (const id of PRESETS) expect(Object.keys(t.names[id]).sort()).toEqual(makePreset(id).nodes.map((n) => n.id).sort());
      expect(t.learn.cards.every((c) => missionById(c[2]))).toBe(true);
    }
    for (const id of PRESETS) for (const n of makePreset(id).nodes) expect(EN.names[id][n.id]).toBe(n.name);
  });
  test("sources are https links without duplicates", () => {
    expect(SOURCES.every((s) => s.url.startsWith("https://") && s.title)).toBe(true);
    expect(new Set(SOURCES.map((s) => s.url)).size).toBe(SOURCES.length);
  });
  test("every own file carries the current version (run tests/version.mjs --write after a change)", () => {
    const token = computeToken();
    const refs = references();
    expect(refs.length).toBeGreaterThan(25);
    expect(refs.filter((r) => r.token !== token)).toEqual([]);
  });
  test("text colours reach a contrast of 4.5 on every surface in both themes", () => {
    const css = file("style.css");
    const vars = (selector) => Object.fromEntries([...css.slice(css.indexOf(`\n${selector} {`)).split("}")[0].matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})\b/g)].map((m) => [m[1], m[2]]));
    const lum = (hex) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const dark = vars(":root");
    for (const [name, v] of [["dark", dark], ["light", { ...dark, ...vars(':root[data-theme="light"]') }]]) {
      for (const text of ["--text", "--muted", "--accent", "--good", "--warn", "--bad"]) for (const bg of ["--bg", "--surface"]) expect(ratio(v[text], v[bg]), `${name} ${text} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v["--on-accent"], v["--accent"])).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v["--text"], v["--surface2"])).toBeGreaterThanOrEqual(4.5);
      expect(ratio(v["--control"], v["--surface2"]), `${name} control`).toBeGreaterThanOrEqual(3);
      for (const c of ["--s-good", "--s-info", "--s-warn", "--s-bad", "--s-cable"]) expect(ratio(v[c], v["--s-floor"]), `${name} ${c}`).toBeGreaterThanOrEqual(2.5);
    }
  });
});
