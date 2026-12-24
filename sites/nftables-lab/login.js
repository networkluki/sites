// Follows one SSH login through the rules: the first packet, the server's answers and the packets after that.
// Each of them has to get through with fresh limits, with used-up limits, whatever the sets hold that rules
// fill, whichever address the server has and whichever port the client got. Only then does the page say that it
// works. Pure. Checked against real handshakes in the kernel (see tests/).
import { parseAddress } from "./addr.js?v=7b76a23bcf";
import { reachable } from "./compile.js?v=7b76a23bcf";
import { evaluate } from "./engine.js?v=7b76a23bcf";
import { makePacket } from "./packet.js?v=7b76a23bcf";

const HERE = { 4: "192.0.2.10", 6: "2001:db8:1::10" };
const CLIENT_PORTS = [1024, 65535]; // what a client, or the router in front of it, may choose from
const MAX_POINTS = 40; // server addresses or client ports that are tried one by one
const MAX_TRIES = 120; // pairs of them

export const FRESH = Object.freeze({ limits: "free", sets: "text" });
export const FULL = Object.freeze({ limits: "full", sets: "text" });
export const GONE = Object.freeze({ limits: "free", sets: "gone" });
export const HELD = Object.freeze({ limits: "either", sets: "held" });
export const ANY = Object.freeze({ limits: "either", sets: "any" });

/** "pass", "block" or "unknown". */
export const kindOf = (run) => (!run.possible.includes("accept") ? "block" : run.possible.length === 1 ? "pass" : "unknown");

/**
 * Asks about one packet in every circumstance. run(options, name) evaluates it. The state is
 *   ok        it always gets through
 *   blocked   it never does
 *   ends      it gets through until an element of a set has timed out
 *   mayEnd    it gets through at first, and perhaps not when that has happened
 *   stalls    it gets through, but not when the limits are used up
 *   mayStall  it gets through at first, and perhaps not later
 *   unsure    the page cannot tell
 * flooded: somebody may have filled the sets that packets add to; otherwise "blocked" counts with room in them.
 */
export function judge(run, flooded = false) {
  const any = run(ANY, "any");
  if (kindOf(any) !== "unknown") return { state: kindOf(any) === "pass" ? "ok" : "blocked", any, fresh: null, full: null };
  const held = flooded ? any : run(HELD, "held");
  if (kindOf(held) === "block") return { state: "blocked", any: held, fresh: null, full: null };
  const fresh = run(FRESH, "fresh");
  if (kindOf(fresh) !== "pass") return { state: "unsure", any, fresh, full: null };
  const gone = fresh.timed?.length ? run(GONE, "gone") : null;
  if (gone && kindOf(gone) !== "pass") return { state: kindOf(gone) === "block" ? "ends" : "mayEnd", any, fresh, full: null, gone };
  const full = run(FULL, "full");
  return { state: kindOf(full) === "block" ? "stalls" : "mayStall", any, fresh, full };
}

/** Values that stand for all of them: the rules treat every value between two of these alike. null: cannot be done. */
export function points(model, wanted, spans, avoid) {
  const cuts = new Set(spans.map(([from]) => from));
  const one = typeof spans[0][0] === "bigint" ? 1n : 1;
  let asked = false;
  for (const base of model.bases) {
    const field = wanted[base.base.hook];
    if (!field) continue;
    for (const chain of reachable(base)) for (const rule of chain.rules) for (const s of rule.stmts) {
      if (s.op === "nat" && s.addr?.lo !== undefined && typeof s.addr.lo === typeof one) cuts.add(s.addr.lo);
      for (const [i, f] of (s.fields ?? []).entries()) {
        if (!field.includes(f.field) || typeof (s.set ?? s.test)?.elements?.[0]?.parts[i]?.lo !== typeof one) continue;
        asked = true;
        if (f.ops.length) return null;
        for (const e of (s.set ?? s.test).elements) {
          cuts.add(e.parts[i].lo);
          cuts.add(e.parts[i].hi + one);
        }
      }
    }
  }
  const out = [];
  for (const v of cuts) {
    if (!spans.some(([from, to]) => v >= from && v <= to)) continue;
    if (v !== avoid) out.push(v);
    else if (!cuts.has(v + one)) out.push(v + one);
  }
  return asked && out.length <= MAX_POINTS ? out : null;
}
const OWN = { prerouting: ["daddr"], input: ["daddr"], output: ["saddr"], postrouting: ["saddr"] };
const REMOTE = { prerouting: ["sport"], input: ["sport"], output: ["dport"], postrouting: ["dport"] };
const LOCAL = { prerouting: ["dport"], input: ["dport"], output: ["sport"], postrouting: ["sport"] };
const UNICAST = { 4: [[0x01000000, 0x7effffff], [0x80000000, 0xdfffffff]], 6: [[2n, (0xffn << 120n) - 1n]] };
// Other addresses that a packet may have: link-local ones, global ones, and the groups that IPv6 asks for neighbours.
const SPANS = { global: [[0x2000n << 112n, (0x4000n << 112n) - 1n]], link: [[0xfe80n << 112n, (0xfe80n << 112n) + (1n << 64n) - 1n]], group: [[(0xff02n << 112n) + 0x1_ff00_0000n, (0xff02n << 112n) + 0x1_ffff_ffffn]] };
const FROM = { prerouting: ["saddr"], input: ["saddr"] };
const TO = { output: ["daddr"], postrouting: ["daddr"] };

const LATER = { back: ["syn,ack", "ack", "psh,ack"], more: ["ack", "psh,ack"] };
const RANK = ["blocked", "unsure", "ends", "mayEnd", "stalls", "mayStall", "ok"];
export const worst = (list) => list.reduce((a, b) => (RANK.indexOf(b.state) < RANK.indexOf(a.state) ? b : a));
const SOFTER = { blocked: "unsure", ends: "mayEnd", stalls: "mayStall" };
/**
 * The last two of the list are a plain acknowledgement and a packet with data. If only the data gets through it
 * acknowledges too: a connection may work then, and hang when much is sent. So that is never certain.
 */
export function withData(list) {
  const [ack, data] = list.slice(-2);
  if (!data || !SOFTER[ack.state] || RANK.indexOf(data.state) <= RANK.indexOf(ack.state)) return list;
  const any = { ...ack.any, unsure: [{ reason: "onlyData", args: { line: stopper(ack.any)?.line ?? null } }, ...ack.any.unsure] };
  return [...list.slice(0, -2), { ...ack, state: SOFTER[ack.state], any }, data];
}

/** Has address translation left the packet alone, and is that certain? */
const plain = (end) => end.dstDone === false && end.srcDone === false && end.moved === false && end.redirected === false;

/** One login with one server address and one client port, undefined for "any". */
function follow(model, who, address, sport, { ask = evaluate, ...options }) {
  const { admin, port, iif } = who;
  const make = (input) => makePacket(input).packet;
  const orig = { saddr: admin.value, sport, daddr: address, dport: port };
  const own = { path: "in", iif, saddr: who.text, daddr: HERE[admin.fam], proto: "tcp", sport: 50000, dport: port };
  const first = judge((mode) => ask(model, make({ ...own, flags: "syn", ct: "new" }), { ...options, ...mode, trace: false, start: orig }));
  const steps = { in: first };
  if (first.state === "blocked") return steps;
  if (first.any.lost) return { in: { ...first, state: "unsure" } }; // it may go to another machine

  // The connection as it is after the first packet: with fresh limits, and in any circumstances.
  const good = first.fresh && kindOf(first.fresh) !== "block" ? first.fresh.end : first.any.end;
  const flags = model.rules.some((r) => r.stmts.some((s) => s.fields?.some((f) => f.field === "flags")));
  const begin = first.fresh?.filled ?? first.any.filled;
  const filled = { fresh: new Set(begin), gone: new Set(begin), full: new Set([...begin, ...(first.full?.filled ?? [])]) };
  const later = ({ marks, tracked }) => {
    const ends = [];
    const send = (dir, flag, place) => judge((mode, name) => {
      const end = Object.hasOwn(filled, name) ? good : first.any.end;
      const after = { saddr: end.saddr, sport: end.sport, daddr: end.daddr, dport: end.dport };
      const start = {
        ...(dir === "more" ? orig : { saddr: after.daddr, sport: after.dport, daddr: after.saddr, dport: after.sport }),
        // Tracking knows the connection as long as it has seen every packet of it. The first answer needs only the first packet.
        ct: end.ct === "new" && (tracked || (dir === "back" && place === 0)) ? "established" : undefined,
        ctMark: marks ? end.ctMark : undefined,
        statusV: 0x0a | (end.statusV & 0x30), statusU: (0x3ff & ~0x3a) | (end.statusU & 0x30),
        touched: new Set(filled[name]),
      };
      const input = dir === "more" ? own : { path: "out", oif: iif, saddr: own.daddr, daddr: own.saddr, proto: "tcp", sport: port, dport: own.sport };
      let run = ask(model, make({ ...input, flags: flag, ct: "established" }), { ...options, ...mode, trace: false, start, conn: { dir: dir === "more" ? "orig" : "reply", orig, after } });
      // A packet that tracking does not know keeps its addresses although the connection has been translated, or gets
      // new ones of its own. Then nobody at the other end recognises it.
      if (run.end.ct !== "established" && run.possible.includes("accept") && !(plain(end) && plain(run.end))) run = { ...run, possible: [...new Set([...run.possible, "drop"])], unsure: [{ reason: "pastTracking", args: {} }, ...run.unsure] };
      if (run.possible.includes("accept")) ends.push({ marks: run.end.ctMark === end.ctMark, tracked: run.end.ct === "established" });
      for (const set of run.filled) filled[name]?.add(set);
      return run;
    });
    const back = LATER.back.slice(0, flags || !tracked ? 3 : 1).map((f, i) => send("back", f, i));
    const more = LATER.more.slice(0, flags ? 2 : 1).map((f) => send("more", f));
    return { ends, back: withData(back), more: withData(more) };
  };
  let seen;
  const still = { marks: true, tracked: true };
  const count = () => filled.fresh.size + filled.gone.size + filled.full.size + Number(still.marks) + Number(still.tracked);
  for (let before = -1; before !== count(); ) {
    // Once more if the packets have filled sets, changed the mark of the connection or passed tracking by.
    before = count();
    seen = later(still);
    for (const k of ["marks", "tracked"]) if (seen.ends.some((end) => !end[k])) still[k] = false;
  }
  // Without an answer to the first packet nothing else is sent.
  const { back, more } = seen;
  steps.back = back[0].state === "blocked" ? back[0] : worst(back);
  // A limit that counts only the answer to the first packet slows down new logins, not sessions that are open.
  if (steps.back.state !== "ok" && back.length > 1 && back.slice(1).every((b) => b.state === "ok")) steps.back = { ...steps.back, opening: true };
  steps.more = worst(more);
  if (steps.back.state === "blocked" && steps.back !== back[0] && steps.more.state === "blocked") steps.back = back[0];
  return steps;
}

/**
 * Pairs of a server address and a port that together stand for all of them, or null if there are too many or the
 * rules do not tell them apart. local: the port is the server's own, chosen for a connection that it opened.
 * own, other: names of SPANS, for packets where the server's address is something else, or where the other end is one
 * of many addresses; then the pairs have that address in the place of the port.
 */
export function places(model, { fam, avoid = null, ports = CLIENT_PORTS, local = false, own: mine, other }) {
  const own = points(model, OWN, mine ? SPANS[mine] : UNICAST[fam], avoid);
  const theirs = other ? points(model, local ? TO : FROM, SPANS[other], null) : points(model, local ? LOCAL : REMOTE, [ports], null);
  const pairs = (own ?? [undefined]).flatMap((a) => (theirs ?? [undefined]).map((p) => [a, p]));
  if ((!own && !theirs) || pairs.length > MAX_TRIES) return null;
  return { pairs, by: other ? "neighbour" : own && theirs ? "both" : own ? "address" : "port" };
}
/**
 * run(address, port) for any address of the server and any port, or, if that settles nothing, for each of the
 * places. settled(result) says whether the answer is good enough, key(result) what has to be the same.
 * Returns { results, split, pairs }: more than one result only if they differ, and then one for each pair.
 */
export function everywhere(getPlaces, run, settled, key) {
  const one = run(undefined, undefined);
  const found = settled(one) ? null : getPlaces();
  if (!found) return { results: [one], split: null };
  const all = found.pairs.map((pair) => run(...pair));
  if (new Set(all.map(key)).size === 1) return { results: [all[0]], split: null };
  return { results: all, split: found.by, pairs: found.pairs };
}

/**
 * The login of the reader. who: see whoIs. Returns { steps: { in, back, more }, step, state, split }. A step is what
 * judge returns, with opening: true if of all answers only the one to the first packet is in danger. step is
 * where it goes wrong first, and split says that this depends on the server's address or the client's port.
 */
export function login(model, who, options = {}) {
  const overall = (s) => worst(Object.values(s)).state;
  const { results, split } = everywhere(
    () => places(model, { fam: who.admin.fam, avoid: who.admin.value }),
    (address, port) => follow(model, who, address, port, options),
    (s) => !["unsure", "mayStall", "mayEnd"].includes(overall(s)),
    (s) => Object.entries(s).map(([k, v]) => `${k} ${v.state}`).join(),
  );
  const steps = results.reduce((a, b) => (RANK.indexOf(overall(b)) < RANK.indexOf(overall(a)) ? b : a));
  const state = overall(steps);
  const step = ["in", "back", "more"].find((k) => steps[k]?.state === state);
  // Shut out everywhere is certain, even if it is not always the same packet that is stopped.
  return { steps, step, state: split && !results.every((s) => overall(s) === "blocked") ? "unsure" : state, split };
}

/**
 * Where a packet is stopped: { chain, hook, line, seen }, or null. That is the last chain it reached, or, if it is not
 * certain that it is stopped, the first one that may do it: the doubt begins there. seen: the packet at that point.
 */
export function stopper(run) {
  const may = run.chains.filter((c) => c.verdicts.some((v) => v !== "accept"));
  const where = kindOf(run) === "block" ? may.at(-1) : may[0];
  const by = [...(where?.by ?? [])].reverse().find((b) => b.v !== "accept");
  if (!by) return null;
  return { chain: where.chain, hook: where.hook, seen: where.seen, line: by.policy ? (by.policy.policy?.line ?? by.policy.line) : by.rule.line };
}
/** The reader's own address, port and interface, checked. */
export function whoIs({ iif, admin, port } = {}, defaults) {
  const mine = parseAddress(admin ?? "");
  const text = mine ? admin : defaults.admin;
  return { admin: mine ?? parseAddress(text), text, port: port || defaults.port, iif: iif || defaults.iif };
}
