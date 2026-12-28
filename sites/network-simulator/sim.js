// Traffic, load and attacks, one simulated second at a time. Pure and without randomness, so the
// same network always gives the same result. Attacks are bookkeeping only ("so many guesses arrived"):
// the model decides from reachability and settings, not from any real technique.
import { isPrivate } from "./addr.js?v=f20a57e8e7";
import { activeRoutes, isOutside, linkById, mainIp, nodeById } from "./net.js?v=f20a57e8e7";
import { probe } from "./trace.js?v=f20a57e8e7";

export const ATTACKS = Object.freeze(["scan", "login", "httpflood", "pipeflood", "worm", "theft"]);
export const LIMITS = Object.freeze({
  guessesToBreak: 300, // password guesses that reach the server before a weak password falls
  guessesPerSecond: 10,
  blockAfter: 5, // failed logins before automatic blocking
  blockSeconds: 60, // then the attacker comes back from another address
  spreadSeconds: { server: 20, other: 8 }, // of contact before a device without updates is infected
  serverRps: { web: 8000, other: 2000 },
  limitKeeps: 0.1, // share of a request flood that a limit per source lets through
  upstreamKeeps: 0.02,
  leakPerSecond: 6, // MB
  history: 180,
  log: 200,
});
const SCAN_SERVICES = ["ssh", "smtp", "https", "smb", "db"];

export function newSim() {
  return { t: 0, attacks: {}, hosts: {}, found: [], leaked: 0, history: [], log: [], logId: 0, flags: {}, last: null };
}
const host = (sim, id) => (sim.hosts[id] ??= { guesses: 0, banUntil: 0, tries: 0, broken: false, infected: false, exposure: 0 });

export function logEvent(sim, sev, key, p = {}) {
  sim.logId += 1;
  sim.log.unshift({ id: sim.logId, t: sim.t, sev, key, p });
  sim.log.length = Math.min(sim.log.length, LIMITS.log);
}
/** Logs something when it starts being true, and forgets it when it stops. */
function edge(sim, flag, value, sev, key, p) {
  if (value && !sim.flags[flag]) logEvent(sim, sev, key, p);
  sim.flags[flag] = Boolean(value);
}

export function setAttack(sim, id, on) {
  if (on) sim.attacks[id] = { since: sim.t, step: 0 };
  else delete sim.attacks[id];
}

const servers = (net, role) => net.nodes.filter((n) => n.kind === "server" && n.role === role);
const pcs = (net) => net.nodes.filter((n) => n.kind === "pc");
export const publicHosts = (net) => net.nodes.filter((n) => n.kind === "server" && mainIp(net, n.id) && !isPrivate(mainIp(net, n.id)));

/** Everyday traffic: who talks to whom. rps = requests a second, up/down in Mbit/s. */
export function everyday(net) {
  const out = [];
  const add = (cls, from, to, svc, rps, up, down) => out.push({ id: `${cls}:${from}:${to}`, cls, from, to, svc, rps, up, down, legit: true });
  const visitor = net.nodes.find((n) => n.kind === "visitor");
  const cloud = net.nodes.find((n) => n.kind === "cloud");
  const open = new Set(publicHosts(net).map((n) => n.id));
  for (const w of servers(net, "web")) {
    if (visitor && open.has(w.id)) add("web", visitor.id, w.id, "https", 300, 6, 120);
    for (const d of servers(net, "db")) add("db", w.id, d.id, "db", 100, 4, 10);
  }
  for (const m of servers(net, "mail")) if (visitor && open.has(m.id)) add("mail", visitor.id, m.id, "smtp", 5, 5, 0.5);
  for (const pc of pcs(net)) {
    if (cloud) add("cloud", pc.id, cloud.id, "https", 10, 1, 20);
    for (const f of servers(net, "files")) add("files", pc.id, f.id, "smb", 5, 5, 15);
  }
  return out;
}

function attackTraffic(net, sim) {
  const out = [];
  const bad = net.nodes.find((n) => n.kind === "attacker");
  if (!bad) return out;
  const add = (cls, from, to, svc, rps, up, down) => out.push({ id: `${cls}:${from}:${to}`, cls, from, to, svc, rps, up, down, legit: false });
  const targets = publicHosts(net);
  const front = targets.find((n) => n.role === "web") ?? targets[0] ?? net.nodes.find((n) => n.kind === "firewall");
  if (sim.attacks.scan && targets.length) {
    const i = sim.attacks.scan.step % (targets.length * SCAN_SERVICES.length);
    add("scan", bad.id, targets[Math.floor(i / SCAN_SERVICES.length)].id, SCAN_SERVICES[i % SCAN_SERVICES.length], 1, 0.01, 0.01);
  }
  if (sim.attacks.login) for (const t of targets) if (t.svc.includes("ssh")) add("login", bad.id, t.id, "ssh", LIMITS.guessesPerSecond, 0.05, 0.05);
  if (sim.attacks.httpflood && front) add("httpflood", bad.id, front.id, "https", 50000, 80, 2000);
  if (sim.attacks.pipeflood && front) add("pipeflood", bad.id, front.id, "flood", 0, 3000, 0);
  if (sim.attacks.theft) for (const w of servers(net, "web")) add("theft", w.id, bad.id, "https", 20, 50, 1);
  if (sim.attacks.worm) {
    for (const from of net.nodes) {
      if (!sim.hosts[from.id]?.infected || !from.on) continue;
      for (const to of net.nodes) if (to.id !== from.id && to.svc?.includes("smb") && !isOutside(to) && !sim.hosts[to.id]?.infected) add("worm", from.id, to.id, "smb", 1, 0.1, 0.1);
    }
  }
  return out;
}

/** Runs one second. Changes `sim` and returns the picture of that second. */
export function tick(net, sim) {
  sim.t += 1;
  const tables = activeRoutes(net);
  const dead = new Set(Object.keys(sim.hosts).filter((id) => sim.hosts[id].infected));
  for (const id of Object.keys(sim.hosts)) if (!nodeById(net, id)) delete sim.hosts[id];
  const watching = net.nodes.some((n) => n.fw?.ids && n.on);

  if (sim.attacks.worm && !Object.values(sim.hosts).some((h) => h.infected) && sim.attacks.worm.step === 0) {
    const first = pcs(net).find((n) => n.on);
    if (first) {
      host(sim, first.id).infected = true;
      dead.add(first.id);
      logEvent(sim, "crit", "firstInfected", { node: first.id });
    }
  }

  const flows = [...everyday(net), ...attackTraffic(net, sim)].map((d) => {
    // Infected and broken-down machines do no useful work.
    const idle = d.legit && dead.has(d.from);
    const p = idle ? { ok: false, result: "infected", hops: [], steps: [], at: d.from } : probe(net, d, { tables, dead });
    const banned = d.cls === "login" && p.delivered && nodeById(net, d.to).autoblock && host(sim, d.to).banUntil > sim.t;
    return { ...d, probe: p, banned };
  });
  const load = spread(net, sim, flows);
  consequences(net, sim, flows, watching);

  const legit = flows.filter((f) => f.legit);
  const asked = legit.reduce((s, f) => s + weight(f), 0);
  const served = legit.reduce((s, f) => s + weight(f) * f.share, 0);
  const speed = legit.reduce((s, f) => s + weight(f) * f.share * f.ms, 0);
  let peak = { link: null, share: 0 };
  for (const [id, x] of Object.entries(load)) if (x > peak.share) peak = { link: id, share: x };
  const all = Object.entries(sim.hosts);
  const picture = {
    t: sim.t, flows, load, peak,
    availability: asked ? served / asked : 1,
    ms: served ? speed / served : null,
    blocked: flows.filter((f) => !f.legit && !f.probe.delivered).length,
    hostile: flows.filter((f) => !f.legit).length,
    infected: all.filter(([, h]) => h.infected).map(([id]) => id),
    broken: all.filter(([, h]) => h.broken).map(([id]) => id),
    leaked: sim.leaked,
    watching,
  };
  edge(sim, "slow", picture.availability < 0.95, "warn", "slow", { share: picture.availability });
  edge(sim, "fine", picture.availability >= 0.95 && sim.t > 1, "good", "fine", {});
  edge(sim, `full`, peak.share > 1, "warn", "full", { link: peak.link });
  sim.history.push({ t: sim.t, availability: picture.availability });
  if (sim.history.length > LIMITS.history) sim.history.shift();
  for (const a of Object.values(sim.attacks)) a.step += 1;
  sim.last = picture;
  return picture;
}
/** Each kind of traffic counts as much as the others, whatever its number of requests. */
const weight = (f) => ({ web: 6, db: 2, mail: 1, cloud: 1, files: 1 })[f.cls] ?? 1;

/** Shares out cables and servers. Sets share (0–1) and ms on every flow; returns load per cable. */
function spread(net, sim, flows) {
  const dir = (h) => `${h.link}>${h.to}`;
  const cap = (h) => linkById(net, h.link).cap;
  for (const f of flows) {
    let keep = 1;
    f.keep = f.probe.hops.map((hop) => {
      const from = nodeById(net, hop.from);
      if (!f.legit && hop.leg === "out") {
        if (f.cls === "pipeflood" && from.kind === "internet" && net.upstream) keep = LIMITS.upstreamKeeps;
        if (f.cls === "httpflood" && from.fw?.limit) keep = Math.min(keep, LIMITS.limitKeeps);
      }
      return keep;
    });
    f.finalKeep = keep;
  }
  let share = new Map(); // direction of a cable → share that fits
  let serverShare = new Map();
  let offered = new Map();
  for (let round = 0; round < 6; round += 1) {
    offered = new Map();
    const asked = new Map();
    for (const f of flows) {
      if (f.banned) continue;
      let left = 1;
      f.probe.hops.forEach((hop, i) => {
        if (hop.leg === "back" && f.probe.hops[i - 1]?.leg !== "back") {
          asked.set(f.to, (asked.get(f.to) ?? 0) + f.rps * f.finalKeep * left);
          left *= f.probe.result === "closed" ? 0.01 : serverShare.get(f.to) ?? 1;
        }
        const mbit = (hop.leg === "out" ? f.up : f.down) * f.keep[i] * left;
        offered.set(dir(hop), (offered.get(dir(hop)) ?? 0) + mbit);
        left *= share.get(dir(hop)) ?? 1;
      });
      f.left = left;
    }
    share = new Map(flows.flatMap((f) => f.probe.hops.map((h) => [dir(h), Math.min(1, cap(h) / Math.max(1e-9, offered.get(dir(h)) ?? 0))])));
    serverShare = new Map([...asked].map(([id, rps]) => [id, Math.min(1, (nodeById(net, id).role === "web" ? LIMITS.serverRps.web : LIMITS.serverRps.other) / Math.max(1e-9, rps))]));
  }
  const load = {};
  for (const [k, mbit] of offered) {
    const id = k.split(">")[0];
    load[id] = Math.max(load[id] ?? 0, mbit / linkById(net, id).cap);
  }
  for (const f of flows) {
    f.share = f.probe.ok && !f.banned ? f.left : 0;
    f.ms = f.probe.hops.reduce((s, h) => {
      const busy = Math.min(0.98, (offered.get(dir(h)) ?? 0) / cap(h));
      return s + linkById(net, h.link).ms * (1 + (busy * busy) / (1 - busy));
    }, 1);
  }
  return load;
}

function consequences(net, sim, flows, watching) {
  const of = (cls) => flows.filter((f) => f.cls === cls);

  for (const f of of("scan")) {
    const id = `${f.to}:${f.svc}`;
    if (f.probe.ok && !sim.found.includes(id)) {
      sim.found.push(id);
      if (watching) logEvent(sim, "warn", "scanFound", { node: f.to, svc: f.svc });
    }
  }
  edge(sim, "scan", watching && of("scan").length, "warn", "scanSeen", {});

  for (const f of of("login")) {
    const h = host(sim, f.to);
    const node = nodeById(net, f.to);
    if (!f.probe.ok || f.banned) continue;
    const allowed = node.autoblock ? Math.max(0, LIMITS.blockAfter - h.tries) : LIMITS.guessesPerSecond;
    const now = Math.min(LIMITS.guessesPerSecond, allowed) * f.share;
    h.tries += now;
    if (!node.keysOnly) h.guesses += now;
    if (watching) edge(sim, `login:${f.to}`, true, "warn", "loginSeen", { node: f.to });
    if (node.autoblock && h.tries >= LIMITS.blockAfter - 0.01) {
      h.banUntil = sim.t + LIMITS.blockSeconds;
      h.tries = 0;
      logEvent(sim, "good", "banned", { node: f.to });
    }
    if (!h.broken && h.guesses >= LIMITS.guessesToBreak) {
      h.broken = true;
      logEvent(sim, "crit", "broken", { node: f.to });
    }
  }
  if (!sim.attacks.login) for (const k of Object.keys(sim.flags)) if (k.startsWith("login:")) sim.flags[k] = false;

  const reached = new Map();
  for (const f of of("worm")) if (f.probe.ok && !nodeById(net, f.to).patched) reached.set(f.to, (reached.get(f.to) ?? 0) + 1);
  for (const [id] of reached) {
    const h = host(sim, id);
    h.exposure += 1;
    if (h.exposure >= (LIMITS.spreadSeconds[nodeById(net, id).kind] ?? LIMITS.spreadSeconds.other)) {
      h.infected = true;
      logEvent(sim, "crit", "infected", { node: id });
    }
  }

  for (const f of of("theft")) {
    const canRead = flows.some((x) => x.cls === "db" && x.from === f.from && x.probe.ok);
    const leaking = f.probe.ok && canRead;
    if (leaking) sim.leaked += LIMITS.leakPerSecond * f.share;
    if (watching) edge(sim, `theft:${f.from}`, leaking, "crit", "leakSeen", { node: f.from });
    edge(sim, `stopped:${f.from}`, !f.probe.delivered, "good", "leakStopped", { node: f.from });
  }
  edge(sim, "httpflood", watching && of("httpflood").length, "warn", "floodSeen", {});
  edge(sim, "pipeflood", watching && of("pipeflood").length, "warn", "pipeSeen", {});
}

/**
 * Cleans a machine. An infected one needs a backup that works and is not infected itself.
 * Returns "ok", "noBackup" or "clean".
 */
export function restore(net, sim, id) {
  const h = sim.hosts[id];
  if (!h || (!h.infected && !h.broken)) return "clean";
  const backup = servers(net, "backup").some((b) => b.id !== id && b.on && !sim.hosts[b.id]?.infected);
  if (h.infected && !backup) {
    logEvent(sim, "warn", "noBackup", { node: id });
    return "noBackup";
  }
  delete sim.hosts[id];
  logEvent(sim, "good", "restored", { node: id });
  return "ok";
}
