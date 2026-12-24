// What is worth a second look in a rule set. Every finding says how sure it is: "certain" when the page
// can prove it for the file as written, otherwise "possible". Pure; the texts are in text-*.js.
import { scopeOf } from "./addr.js?v=7b76a23bcf";
import { reachable } from "./compile.js?v=7b76a23bcf";
import { AWAY4, AWAY6, HERE4, HERE6, Meter, ODD_PORT, PROBE_DEFAULTS, decidedLine, openPorts, opens, strangers, wideOpen } from "./exposure.js?v=7b76a23bcf";
import { login, stopper, whoIs, withData, worst } from "./login.js?v=7b76a23bcf";
import { TALK_LOOSE, neighbours, talk, without } from "./neighbours.js?v=7b76a23bcf";
import { walk } from "./regions.js?v=7b76a23bcf";

export const SEVERITIES = Object.freeze(["danger", "warn", "info"]);
/** How much the review may do: rules tried for packets, and ranges compared to find rules without packets. */
export const WORK = Object.freeze({ rules: 2_000_000, ranges: 40_000_000 });

const outer = (model, hook, fam) => model.bases.filter((c) => c.base.hook === hook && c.base.type !== "nat" && (c.table.fam === "inet" || c.table.fam === (fam === 4 ? "ip" : "ip6")));

/** The interface names a file mentions, except lo. */
export function interfaceNames(model) {
  const names = new Set();
  const add = (elements) => {
    for (const e of elements ?? []) for (const p of e.parts) if (p.name !== undefined && !p.wild && p.name !== "lo") names.add(p.name);
  };
  for (const rule of model.rules) for (const s of rule.stmts) add(s.test?.elements);
  for (const set of model.sets) add(set.elements);
  return [...names];
}
function allAtoms(model) {
  const names = new Set(["lo"]);
  const add = (elements) => {
    for (const e of elements ?? []) for (const p of e.parts) if (p.name) names.add(p.wild ? `${p.name}0` : p.name);
  };
  for (const rule of model.rules) for (const s of rule.stmts) {
    add(s.test?.elements);
    if (s.rest) add([s.rest]);
  }
  for (const set of model.sets) add(set.elements);
  return [...names].slice(0, 60);
}

/** Rules that no packet can reach or match: [{ rule, kind, by }]. kind: never, shadowed, unreached, fragments. */
export function deadRules(model, room = WORK.ranges) {
  const names = allAtoms(model);
  const results = new Map();
  let left = room;
  let tired = false;
  for (const base of model.bases) {
    for (const fam of [4, 6]) {
      if (base.table.fam === (fam === 6 ? "ip" : "ip6")) continue;
      const one = walk(base, fam, names, results, Math.max(left, 0));
      left -= one.work;
      tired ||= one.tired;
      // Chains that others jump to may not have been looked at from here.
      if (one.tired) for (const chain of reachable(base)) if (chain !== base) for (const rule of chain.rules) results.delete(rule.id);
    }
  }
  const out = [];
  for (const rule of model.rules) {
    const info = results.get(rule.id);
    if (!info || info.may || !rule.stmts.length) continue;
    const by = [...info.by.values()];
    const kind = info.rest ? "fragments" : !info.whole && info.own ? "never" : info.whole || by.length ? "shadowed" : "unreached";
    out.push({ rule, kind, by });
  }
  return { dead: out, tired };
}

/** Named packets that a server has to deal with, on the reader's interface. The SSH login is in login.js. */
export function probes({ iif, port, admin } = {}, away = { 4: AWAY4, 6: AWAY6 }) {
  const [away4, away6] = [away[4] ?? AWAY4, away[6] ?? AWAY6];
  const net = iif || PROBE_DEFAULTS.iif;
  const ssh = port || PROBE_DEFAULTS.port;
  // The reader may sit on the same network, perhaps with an address that is neither link-local nor global.
  const mine = whoIs({ admin }, PROBE_DEFAULTS);
  const near = mine.admin.fam === 6 && scopeOf(6, mine.admin.value) !== "link" ? mine.text : AWAY6;
  const tcp = (fam, dport, more = {}) => ({ path: "in", iif: net, saddr: fam === 4 ? away4 : away6, daddr: fam === 4 ? HERE4 : HERE6, proto: "tcp", sport: 51000, dport, flags: "syn", ct: "new", ...more });
  return {
    odd4: tcp(4, ODD_PORT),
    odd6: tcp(6, ODD_PORT),
    oddUdp4: { ...tcp(4, ODD_PORT), proto: "udp", flags: undefined },
    sshWorld4: tcp(4, ssh),
    sshWorld6: tcp(6, ssh),
    reply4: { path: "in", iif: net, saddr: away4, daddr: HERE4, proto: "tcp", sport: 443, dport: 40123, flags: "ack", ct: "established" },
    reply6: { path: "in", iif: net, saddr: away6, daddr: HERE6, proto: "tcp", sport: 443, dport: 40123, flags: "ack", ct: "established" },
    dns4: { path: "in", iif: net, saddr: away4, daddr: HERE4, proto: "udp", sport: 53, dport: 40123, ct: "established" },
    dns6: { path: "in", iif: net, saddr: away6, daddr: HERE6, proto: "udp", sport: 53, dport: 40123, ct: "established" },
    lo4: { path: "lo", saddr: "127.0.0.1", daddr: "127.0.0.1", proto: "tcp", sport: 40123, dport: ODD_PORT, flags: "syn", ct: "new" },
    lo6: { path: "lo", saddr: "::1", daddr: "::1", proto: "tcp", sport: 40123, dport: ODD_PORT, flags: "syn", ct: "new" },
    // The name server on the machine itself, as in systemd-resolved.
    loDns: { path: "lo", saddr: "127.0.0.1", daddr: "127.0.0.53", proto: "udp", sport: 40123, dport: 53, ct: "new" },
    ...talk(net, near),
    // The router speaks to everyone now and then, and may answer the server's question at start straight to it.
    ra: { path: "in", iif: net, saddr: "fe80::1", daddr: "ff02::1", proto: "icmpv6", icmpType: "nd-router-advert", icmpCode: 0, ct: "auto" },
    raOne: { path: "in", iif: net, saddr: "fe80::1", daddr: "fe80::10", proto: "icmpv6", icmpType: "nd-router-advert", icmpCode: 0, ct: "auto" },
    // The question went to a group, so tracking does not know the answer.
    dhcp6: { path: "in", iif: net, saddr: "fe80::1", daddr: "fe80::10", proto: "udp", sport: 547, dport: 546, ct: "new" },
    frag: { path: "in", iif: net, saddr: away4, daddr: HERE4, proto: "icmp", icmpType: "destination-unreachable", icmpCode: 4, ct: "related" },
    big: { path: "in", iif: net, saddr: away6, daddr: HERE6, proto: "icmpv6", icmpType: "packet-too-big", icmpCode: 0, ct: "related" },
    out4: { path: "out", oif: net, saddr: HERE4, daddr: away4, proto: "tcp", sport: 40123, dport: 443, flags: "syn", ct: "new" },
    out6: { path: "out", oif: net, saddr: HERE6, daddr: away6, proto: "tcp", sport: 40123, dport: 443, flags: "syn", ct: "new" },
    more4: { path: "out", oif: net, saddr: HERE4, daddr: away4, proto: "tcp", sport: 40123, dport: 443, flags: "ack", ct: "established" },
    dnsOut: { path: "out", oif: net, saddr: HERE4, daddr: away4, proto: "udp", sport: 40123, dport: 53, ct: "new" },
    dnsOut6: { path: "out", oif: net, saddr: HERE6, daddr: away6, proto: "udp", sport: 40123, dport: 53, ct: "new" },
  };
}
// Which side of a probe is the server's own address, and which of its ports was chosen freely, or the other address.
const LOOSE = {
  odd4: ["daddr", "sport"], odd6: ["daddr", "sport"], oddUdp4: ["daddr", "sport"], sshWorld4: ["daddr", "sport"], sshWorld6: ["daddr", "sport"],
  reply4: ["daddr", "dport"], reply6: ["daddr", "dport"], dns4: ["daddr", "dport"], dns6: ["daddr", "dport"], lo4: [], lo6: [], loDns: [], ...TALK_LOOSE,
  ra: [null, "saddr", { other: "link" }], raOne: ["daddr", "saddr", { own: "link", other: "link" }], dhcp6: ["daddr", "saddr", { own: "link", other: "link" }], frag: ["daddr"], big: ["daddr"], out4: ["saddr", "sport"], out6: ["saddr", "sport"], more4: ["saddr", "sport"], dnsOut: ["saddr", "sport"], dnsOut6: ["saddr", "sport"],
};

const SECONDS = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800 };
/** Would a person at a keyboard notice the limit of this rule? */
function slow(rule) {
  const limits = (rule?.stmts ?? []).flatMap((s) => (s.op === "limit" ? [s] : (s.inner ?? []).filter((x) => x.op === "limit")));
  return limits.some((l) => (l.rate * (l.scale || 1)) / SECONDS[l.unit] < (l.scale ? 100_000 : 200));
}

// The packets of a connection outward, without its first one, and the errors about it: [probe, the first packet].
const ANSWERS = { reply4: "out4", reply6: "out6", dns4: "dnsOut", dns6: "dnsOut6", frag: "out4", big: "out6" };
// What a connection outward consists of after its first packet, by flags. Rules may tell these apart.
const KINDS = { reply4: ["syn,ack", "ack", "psh,ack"], reply6: ["syn,ack", "ack", "psh,ack"], more4: ["ack", "psh,ack"] };
/**
 * Runs the probes. Tracking knows an answer only if it has seen the first packet and nothing exempts what follows
 * (notrack). Otherwise the state of the answer is unknown, and the rules have to manage without it.
 */
function probeAll(meter, P, model) {
  const exempt = model.rules.some((r) => r.stmts.some((s) => s.op === "notrack" || s.op === "opaque"));
  const out = {};
  const ask = (name, options) => {
    const each = (KINDS[name] ?? [P[name].flags]).map((flags) => meter.probe({ ...P[name], flags }, LOOSE[name], options));
    return KINDS[name] ? worst(withData(each)) : each[0];
  };
  for (const name of Object.keys(P)) if (!ANSWERS[name]) out[name] = ask(name);
  const tracked = (r, ct) => [r.any, r.fresh, r.full].every((run) => !run?.possible.includes("accept") || run.end.ct === ct);
  for (const [name, first] of Object.entries(ANSWERS)) {
    const p = P[name];
    let known = true;
    if (exempt) {
      const own = { ...P[first], ct: "established", ...(P[first].flags ? { flags: "ack" } : {}) };
      known = tracked(out[first], "new") && tracked(meter.probe(own, LOOSE[first]), "established") && tracked(meter.probe({ ...P[name], ...(P[name].flags ? { flags: "syn,ack" } : {}) }, LOOSE[name]), P[name].ct);
      if (known) known = tracked(meter.probe(p, LOOSE[name]), p.ct);
    }
    out[name] = ask(name, known ? {} : { start: { ct: undefined } });
  }
  return out;
}

/**
 * All findings for a compiled file. settings: { iif, admin, port }. A finding is { code, severity, line, args,
 * certain, fix, place, with }; place is the chain that the suggestion belongs in, with is what it needs to know.
 */
export function analyse(model, settings = {}, work = WORK) {
  const findings = [];
  const known = model.taint.length === 0;
  // What a line that is not understood could change is never certain.
  const add = (code, severity, line, args = {}, certain = true, remedy = null) => findings.push({ code, severity, line: line ?? null, args, certain, fix: null, place: null, ...(typeof remedy === "string" ? { fix: remedy } : remedy) });
  const judged = (code, severity, line, args, certain = true, remedy) => add(code, severity, line, args, certain && known, remedy);
  if (model.status === "error" || (model.empty && !model.taint.length)) return { findings, open: null, login: null, unchecked: [] };
  const meter = new Meter(model, work.rules);
  const away = strangers(model);
  const P = probes(settings, away);
  const unchecked = [];
  const none = Object.keys(P).filter((name) => ["odd4", "oddUdp4", "sshWorld4"].includes(name) ? !away[4] : ["odd6", "sshWorld6"].includes(name) ? !away[6] : false);

  // --- Shut out? The most important question comes first ---
  const who = whoIs(settings, PROBE_DEFAULTS);
  const [ssh, sshCut] = model.bases.length ? meter.within(work.rules * 0.5, () => login(model, who, { ask: meter.ask })) : [null, false];
  if (sshCut) unchecked.push("ssh");
  const [results, probesCut] = meter.within(work.rules * 0.2, () => probeAll(meter, P, model));
  if (probesCut) unchecked.push("probes");
  // Without any address that no rule names there is no "everyone" to speak of.
  const state = (name) => (none.includes(name) ? "unsure" : results[name].state);
  const input4 = outer(model, "input", 4);
  const input6 = outer(model, "input", 6);
  const inputs = [...new Set([...input4, ...input6])];
  const first = inputs[0]?.line ?? null;

  // An IPv6 address answers only if it can be found on the network, and finds the way back.
  const near = neighbours(state);
  const lost = who.admin.fam === 6 && model.bases.length && near.first ? { ...near, type: P[near.first].icmpType, result: results[near.first] } : null;
  sayLogin(model, ssh, who, judged, lost, opens(state("sshWorld4")) ? results.sshWorld4 : opens(state("sshWorld6")) ? results.sshWorld6 : null);

  // --- Who gets in. A chain on prerouting can stop strangers too ---
  const [v4, v6] = [state("odd4"), state("odd6")];
  const guards = (fam, list) => [...list, ...outer(model, "prerouting", fam)];
  if (!inputs.length && opens(v4) && opens(v6)) judged("noInput", model.bases.length ? "warn" : "danger", null, {}, true, "skeleton");
  else {
    const [four, six] = [guards(4, input4), guards(6, input6)];
    if (opens(v4) && four.length) judged("openInput", "danger", decidedLine(results.odd4) ?? first, { port: ODD_PORT }, true, "policyDrop");
    if (opens(v4) && !four.length) judged("noIpv4", "danger", six[0]?.line ?? first, {}, true, "useInet");
    if (opens(state("oddUdp4")) && !opens(v4) && four.length) judged("openUdp", "danger", decidedLine(results.oddUdp4) ?? first, { port: ODD_PORT, rest: v4 === "blocked" ? "tcpClosed" : "tcpOpen" }, true, "policyDrop");
    if (opens(v6) && !opens(v4)) judged("openInput6", "danger", (six[0] ?? four[0])?.line ?? first, {}, v4 === "blocked", six.length ? "policyDrop" : "useInet");
    for (const name of ["odd4", "odd6"]) {
      if (state(name) === "unsure" && !findings.some((f) => f.code === "openMaybe")) judged("openMaybe", "warn", results[name].any.unsure[0]?.args.line ?? first, {}, false);
    }
  }

  // --- What must get through. A chain on any hook can stop it ---
  const doubts = [];
  const limits = [];
  const endings = [];
  /** names: probes about the same thing. Returns those that never get through; the others are gathered. */
  const need = (topic, names) => {
    const stopped = names.filter((n) => state(n) === "blocked");
    if (stopped.length) return stopped;
    const odd = names.find((n) => state(n) !== "ok");
    if (odd) (state(odd) === "unsure" ? doubts : /end/i.test(state(odd)) ? endings : limits).push({ topic, ...results[odd] });
    return [];
  };
  const at = (name) => stopper(results[name].any)?.line;
  const reply4 = need("reply", ["reply4", "dns4"]);
  const reply6 = need("reply", ["reply6", "dns6"]);
  if (reply4.length) judged("noEstablished", "danger", at(reply4[0]), { fam: "IPv4" }, true, remedy("established", results[reply4[0]]));
  else if (reply6.length) judged("noEstablished", "danger", at(reply6[0]), { fam: "IPv6" }, true, remedy("established", results[reply6[0]]));
  const lo = need("lo", ["lo4", "lo6", "loDns"]);
  if (lo.length) judged("noLoopback", "danger", at(lo[0]), { fams: lo.map((n) => ({ lo4: "127.0.0.1", lo6: "::1", loDns: "DNS, 127.0.0.53" })[n]).join(", ") }, true, remedy("loopback", results[lo[0]]));
  const [ndOut, nd] = [true, false].map((out) => near.shut.filter((name) => name.startsWith("ndOut") === out));
  const types = (names) => names.map((name) => P[name].icmpType).join(", ");
  if (nd.length) judged("noNeighbour", "danger", at(nd[0]), { types: types(nd), rest: without(nd), parts: near.parts }, true, remedy("neighbour", results[nd[0]]));
  else if (state("ra") === "blocked") judged("noRouterAdvert", "warn", at("ra"), { rest: state("raOne") === "blocked" ? "raNever" : "raStart" }, true, remedy("neighbour", results.ra));
  else if (state("raOne") === "blocked") judged("noRouterAnswer", "info", at("raOne"), {}, true, remedy("neighbour", results.raOne));
  if (state("dhcp6") === "blocked") judged("noDhcp6", who.admin.fam === 6 ? "warn" : "info", at("dhcp6"), {}, true, remedy("dhcp6", results.dhcp6));
  if (ndOut.length) judged("noNeighbourOut", "danger", at(ndOut[0]), { types: types(ndOut), rest: without(ndOut) }, true, remedy("neighbour", results[ndOut[0]]));
  if (!near.shut.length && near.parts.length) judged("someNeighbours", "warn", at(near.stop), { parts: near.parts }, true, remedy("neighbour", results[near.stop]));
  need("nd", Object.keys(TALK_LOOSE));
  for (const [name, type, fam] of [["big", "packet-too-big", "IPv6"], ["frag", "frag-needed", "IPv4"]]) {
    if (need("big", [name]).length) judged("noTooBig", "warn", at(name), { type, fam }, true, remedy("established", results[name]));
  }
  const out = need("out", ["out4", "more4", "dnsOut"]);
  if (out.length) judged("outputShut", "info", at(out[0]), { dns: out.includes("dnsOut") }, true);
  const topics = (list) => [...new Set(list.map((d) => d.topic))];
  if (doubts.length) judged("maybeStopped", "warn", doubts[0].any.unsure[0]?.args.line ?? null, { topics: topics(doubts), reason: why(doubts[0].any, doubts[0].split) }, false);
  if (endings.length) {
    const set = firstToEnd(endings[0].fresh.timed);
    judged("ending", "warn", set.line, { topics: topics(endings), after: set.timed.first }, endings.every((e) => e.state === "ends"));
  }
  if (limits.length) judged("limited", "warn", (limits[0].full ?? limits[0].any).limited.at(-1)?.line, { topics: topics(limits) }, limits.every((l) => l.state === "stalls"));

  // --- IPv6 forgotten: rules for IPv4 only ---
  if (input4.length && !input6.length && v6 !== "blocked" && !findings.some((f) => f.code === "openInput6")) judged("noIpv6", "danger", input4[0].line, {}, opens(v6), "useInet");

  // --- Rules that never do anything ---
  const { dead, tired } = deadRules(model, work.ranges);
  if (tired) unchecked.push("dead");
  const unusedChains = [];
  for (const chain of model.chains) {
    if (chain.base || chain.lost || !["ip", "ip6", "inet"].includes(chain.table.fam)) continue;
    if (!model.chains.some((c) => (c.base || c.lost) && reachable(c).has(chain))) {
      unusedChains.push(chain);
      judged("unusedChain", "warn", chain.line, { name: chain.name, called: chain.used });
    }
  }
  for (const { rule, kind, by } of dead) {
    const wrong = kind === "never" ? wrongHook(rule, model) : null;
    if (wrong) judged("wrongHook", "warn", rule.line, wrong);
    else if (kind === "never") judged(contradiction(rule), "warn", rule.line, { text: rule.text });
    else if (kind === "fragments") judged("shadowed", "info", rule.line, { by: by.map((r) => r.line), text: rule.text }, false);
    else judged("shadowed", "warn", rule.line, { by: by.map((r) => r.line).sort((a, b) => a - b), text: rule.text });
  }
  for (const rule of model.rules) {
    for (const s of rule.stmts) {
      // "ct state != established,related" compares with the sum of both, which no packet has.
      if (s.op === "match" && s.exact && s.fields.length === 1 && ["ctState"].includes(s.fields[0].field) && s.fields[0].ops.length === 0 && s.bits & (s.bits - 1) && s.neg) add("listNot", "danger", rule.line, { text: rule.text }, true, "listNot");
      if (s.op === "match" && s.exact && s.fields[0].field === "ctStatus" && s.fields[0].ops.length === 0) add("statusExact", "warn", rule.line, { text: rule.text, neg: s.neg }, true, "statusBit");
      if (s.many && s.fields?.length === 1 && s.test.elements.length > 1) {
        const twice = redundant(s.test.elements);
        if (twice) add("overlapSet", "info", rule.line, twice);
      }
    }
  }

  // --- Names nobody uses ---
  for (const set of model.sets) if (!set.used && ["ip", "ip6", "inet"].includes(set.table.fam)) judged("unusedSet", "warn", set.line, { name: set.name, map: set.map });
  for (const d of model.defines) if (!d.used) judged("unusedDefine", "info", d.line, { name: d.name.slice(0, 60) });
  for (const set of model.sets) if (set.used && !set.elements?.length && !set.touched && !set.beyond && set.lookup && !set.vague) judged("emptySet", "info", set.line, { name: set.name });

  for (const set of model.sets) if (set.used && set.timed) add("timedSet", "warn", set.line, { name: set.name, after: set.timed.first }, set.timed.sure);

  // --- Loading the file ---
  if (model.flush) add("flush", "warn", model.flush.line, {}, true, "ownTable");
  else {
    if (model.flushes.length) add("flushFamily", "warn", model.flushes[0].line, { fam: model.flushes[0].fam }, true, "ownTable");
    const again = model.tables.filter((t) => !t.fresh && !t.emptied && [...t.chains.values()].some((c) => c.rules.length));
    if (again.length) judged("noFlush", "warn", again[0].line, { name: `${again[0].fam} ${again[0].name}` }, true, "ownTable");
  }
  for (const need of model.needs) judged("needs", "warn", need.line, { name: `${need.fam} ${need.name}`, word: need.word });
  const wanted = [...model.interfaces].filter(([name]) => name !== "lo");
  if (wanted.length) add("needsInterface", "warn", wanted[0][1] || null, { names: wanted.map(([n]) => n).slice(0, 6).join(", ") }, true, "byName");
  for (const n of model.notes) if (n.kind === "version") add("version", "info", n.line, { reason: n.reason, ...n.args });

  // --- Order between chains ---
  const slots = new Map();
  for (const c of model.bases) {
    for (const fam of c.table.fam === "inet" ? [4, 6] : [c.table.fam === "ip" ? 4 : 6]) {
      const key = `${c.base.hook} ${c.base.type === "nat"} ${c.base.priority} ${fam}`;
      const other = slots.get(key);
      if (other && other !== c) {
        if (!findings.some((f) => f.code === "samePriority" && f.line === c.line)) add("samePriority", "info", c.line, { a: `${other.table.name} ${other.name}`, b: `${c.table.name} ${c.name}`, hook: c.base.hook });
      } else slots.set(key, c);
    }
  }
  for (const hook of ["input", "forward", "output"]) {
    const filters = model.bases.filter((c) => c.base.hook === hook && c.base.type === "filter");
    if (filters.length > 1 && filters.some((c, i) => i > 0 && blocks(c))) add("acceptNotFinal", "info", filters[1].line, { hook, names: filters.map((c) => `${c.table.name} ${c.name}`).slice(0, 4).join(", ") });
  }
  const open = model.bases.some((c) => ["prerouting", "input"].includes(c.base.hook) && c.base.type !== "nat") ? openPorts(model, settings, meter) : null;
  if (open?.cut) unchecked.push("ports");
  // --- Doors that open for a stranger who does not send what an ordinary program sends ---
  for (const door of tricks(open?.ranges ?? [])) judged({ sport: "openSport", flags: "openFlags", header: "openHeader" }[door.choose], "danger", door.line, { sports: door.sports, n: door.ports, proto: door.protos.join(", ") }, true, { sport: "replies", flags: "flagMask", header: "l4proto" }[door.choose]);
  const [wide] = open ? meter.within(0, () => wideOpen(model, settings, meter)) : [null];
  if (wide && !findings.some((f) => ["openInput", "openInput6"].includes(f.code))) judged("openWide", "danger", wide.line, { fam: wide.fam === 4 ? "IPv4" : "IPv6", share: wide.share, port: ODD_PORT }, true, "established");
  if (unchecked.length) add("unchecked", "warn", null, { topics: unchecked }, true);
  const rank = { danger: 0, warn: 1, info: 2 };
  const top = (f) => (f.code === "partialSsh" ? -1 : rank[f.severity]);
  findings.sort((a, b) => top(a) - top(b) || (a.line ?? 0) - (b.line ?? 0));
  return { findings, open, login: ssh, unchecked };
}

/** The set whose elements with a timeout end first. */
const firstToEnd = (sets) => sets.reduce((a, b) => (b.timed.first < a.timed.first ? b : a));

const MANY_PORTS = 1000; // fewer than so many ports may well be meant, as for DHCP
/** The lines that open many ports to anyone who makes the right choice: [{ choose, line, sports, ports, protos }]. */
function tricks(ranges) {
  const doors = new Map();
  for (const r of ranges) {
    if (r.kind !== "trick") continue;
    for (const { line, sports } of r.by) {
      const key = `${r.choose} ${line}`;
      if (!doors.has(key)) doors.set(key, { choose: r.choose, line, sports, count: {} });
      const { count } = doors.get(key);
      count[`${r.proto} ${r.fam}`] = (count[`${r.proto} ${r.fam}`] ?? 0) + r.to - r.from + 1;
    }
  }
  return [...doors.values()].map((d) => ({ ...d, ports: Math.max(...Object.values(d.count)), protos: [...new Set(Object.keys(d.count).map((k) => k.split(" ")[0].toUpperCase()))] })).filter((d) => d.ports >= MANY_PORTS);
}

/** What the review says about the login: always something. lost: the neighbour message without which it fails. */
function sayLogin(model, ssh, who, judged, lost, world) {
  const args = { admin: who.text, port: who.port, iif: who.iif };
  const [taint] = model.taint;
  if (taint) judged("partialSsh", "danger", taint.line, { ...args, reason: model.notes.find((n) => n.line === taint.line) ?? { reason: taint.reason, args: taint }, state: ssh?.state ?? "ok" }, false);
  if (!ssh) return; // no chain, so nothing stops it
  const { steps, step, state, split } = ssh;
  const now = steps[step];
  if (state === "blocked") {
    judged("lockout", "danger", stopper(now.any)?.line, { ...args, step: split ? "split" : step }, true, cure(step, now.any, who));
    return;
  }
  if (state === "unsure") {
    judged("lockout", "warn", stopper(now.any)?.line ?? now.any.unsure[0]?.args.line, { ...args, step: split ? "split" : step, reason: why(now.any, split) }, false, cure(step, now.any, who));
    return;
  }
  if (state === "ends" || state === "mayEnd") {
    const set = firstToEnd(now.fresh.timed);
    const later = ["back", "more"].map((k) => steps[k]?.state);
    const rest = state !== "ends" ? "some" : later.includes("ends") ? "all" : later.every((s) => s === "ok") ? "new" : "some";
    judged("sshEnds", state === "ends" ? "danger" : "warn", set.line, { ...args, name: set.name, after: set.timed.first, rest }, state === "ends", cure(step, now.gone, who));
    return;
  }
  if (lost?.part === "taken") judged("sshTaken", "warn", stopper(lost.result.any)?.line, { ...args, parts: ["taken"] }, true, remedy("neighbour", lost.result));
  else if (lost) {
    judged("sshNeighbour", lost.sure ? "danger" : "warn", stopper(lost.result.any)?.line ?? lost.result.any.unsure[0]?.args.line, { ...args, type: lost.type, parts: lost.part ? [lost.part] : [] }, lost.sure, remedy("neighbour", lost.result));
  }
  const cut = ["stalls", "mayStall"].flatMap((s) => ["back", "more"].filter((k) => steps[k].state === s && !steps[k].opening))[0];
  if (cut) {
    const run = steps[cut].full;
    const limit = run.limited.at(-1);
    const sure = steps[cut].state === "stalls";
    judged("sshStall", sure && slow(limit) ? "danger" : "warn", limit?.line ?? stopper(steps[cut].any)?.line, args, sure, cure(cut, sure ? run : steps[cut].any, who));
  }
  else if (steps.in.state !== "ok" || steps.back.state !== "ok") {
    const slowed = [steps.in, steps.back].find((s) => s.state === "stalls") ?? [steps.in, steps.back].find((s) => s.state !== "ok");
    judged("sshLimited", "info", slowed.full.limited.at(-1)?.line ?? stopper(slowed.any)?.line, args, slowed.state === "stalls");
  } else if (!taint && !lost) judged("sshOk", "info", null, args, true);
  if (world) judged("sshWorld", "info", decidedLine(world), { port: who.port }, true, "sshFrom");
}
/** The rule that lets a packet of the login through the chain that stops it, or nothing if that is not so simple. */
function cure(step, run, who) {
  const stop = stopper(run);
  if (!stop || stop.chain.base.type === "nat") return null;
  const { chain, hook, seen } = stop;
  const place = { name: chain.name, hook, line: chain.line };
  if (step !== "in" && seen.ct === "established" && knows(chain)) return { fix: "established", place };
  const port = step === "back" ? seen.sport : seen.dport;
  if (port === undefined) return null; // changed by address translation, and the page does not know to what
  return { fix: step === "back" ? "sshBack" : "ssh", place, with: { port, from: seen[step === "back" ? "daddr" : "saddr"] === who.admin.value } };
}
/** Why there is no answer. */
const why = (run, split) => (split ? { reason: { address: "splitAddress", port: "splitPort", both: "splitBoth", neighbour: "splitNeighbour" }[split] } : (run.unsure[0] ?? null));
/** Does connection tracking know the packets before they reach this chain? */
const knows = (chain) => !["prerouting", "output"].includes(chain.base.hook) || chain.base.priority > -200;
/** The suggestion for something else that is stopped, in the chain that stops it. */
function remedy(id, result) {
  const stop = stopper(result.any);
  if (!stop || stop.chain.base.type === "nat" || (id === "established" && !knows(stop.chain))) return null;
  const outward = stop.hook === "output" || stop.hook === "postrouting";
  return { fix: { loopback: outward ? "loopbackOut" : id, neighbour: outward ? "neighbourOut" : id }[id] ?? id, place: { name: stop.chain.name, hook: stop.hook, line: stop.chain.line } };
}
const blocks = (chain) => chain.policy?.value === "drop" || [...reachable(chain)].some((c) => c.rules.some((r) => r.stmts.some((s) => s.op === "reject" || s.verdict === "drop" || s.op === "vmap")));

/** Is it the interface field that is always empty in this hook? */
function wrongHook(rule, model) {
  const hooks = new Set(model.bases.filter((b) => reachable(b).has(rule.chain)).map((b) => b.base.hook));
  for (const s of rule.stmts) {
    for (const f of s.fields ?? []) {
      if (s.neg) continue;
      if (f.field === "oif" && [...hooks].every((h) => h === "input" || h === "prerouting")) return { word: f.key.replace("meta ", ""), hook: [...hooks].join(", "), use: "iifname" };
      if (f.field === "iif" && [...hooks].every((h) => h === "output")) return { word: f.key.replace("meta ", ""), hook: "output", use: "oifname" };
    }
  }
  return null;
}
function contradiction(rule) {
  const s = rule.stmts.find((x) => x.op === "match" && x.exact && x.fields.length === 1 && ["ctState", "flags", "ctStatus"].includes(x.fields[0].field));
  return s && !s.neg ? "exactList" : "never";
}
/** An element that another one already covers. */
function redundant(elements) {
  const parts = elements.map((e) => e.parts[0]).filter((p) => p.lo !== undefined).sort((a, b) => (a.lo < b.lo ? -1 : a.lo > b.lo ? 1 : a.hi > b.hi ? -1 : 1));
  let end = null;
  for (const p of parts) {
    if (end !== null && p.hi <= end) return { twice: true };
    if (end === null || p.hi > end) end = p.hi;
  }
  return null;
}
