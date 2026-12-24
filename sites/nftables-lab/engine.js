// Runs a packet through the compiled rules. Everything the page does not know for certain is followed
// both ways, so the answer is a set of possible verdicts; only a set with one member is a verdict.
// Pure. The order of the hooks and the odd cases were checked against two real kernels (see tests/).
import { stateBit, stateOf } from "./packet.js?v=7b76a23bcf";

export const MAX_STEPS = 20000; // rules tried for one packet
export const MAX_EVENTS = 1500; // lines of the trace that are kept
const CONNTRACK = -200;

/** The hooks a packet passes, by path. */
export const HOOKS_OF = Object.freeze({
  in: ["prerouting", "input"],
  fwd: ["prerouting", "forward", "postrouting"],
  out: ["output", "postrouting"],
  lo: ["output", "postrouting", "prerouting", "input"],
});
const MAX_PACKET = 65535; // bytes in an IP packet
const DEFRAG = -400; // where connection tracking puts the pieces of a packet together
/** What a sender can set next to syn without the packet being anything else than the start of a connection. */
export const SPARE_FLAGS = 0xe8; // psh, urg, ecn and cwr
export const LIMITS = Object.freeze(["free", "full", "either"]);

const BREAK = Symbol("break"); // the kernel cannot read the field: the rule does not match, not even with !=
const LOST = undefined; // the page does not know the value

// --- State: what rules can change on the way ---------------------------------------------------------------------------
const FIELDS = ["saddr", "daddr", "sport", "dport", "mark", "ctMark", "statusV", "statusU", "dstDone", "srcDone", "ct", "notrack", "moved", "oifLost", "redirected"];
function join(a, b) {
  if (!a) return b;
  if (!b || a === b) return a;
  const out = { ...a };
  for (const f of FIELDS) if (a[f] !== b[f]) out[f] = f === "moved" || f === "oifLost" ? true : LOST;
  if (a.statusV !== b.statusV || a.statusU !== b.statusU) {
    out.statusU = a.statusU | b.statusU | (a.statusV ^ b.statusV);
    out.statusV = a.statusV & ~out.statusU;
  }
  if (a.touched !== b.touched) out.touched = new Set([...a.touched, ...b.touched]);
  return out;
}
const blur = (st) => ({ ...st, saddr: LOST, daddr: LOST, sport: LOST, dport: LOST, mark: LOST, ctMark: LOST, statusV: 0, statusU: 0xffff, dstDone: LOST, srcDone: LOST, ct: LOST, notrack: LOST, moved: true, oifLost: true, redirected: LOST });

const isIcmp = (p) => p.proto === 1 || p.proto === 58;
const DST_HOOKS = ["prerouting", "output"]; // where the destination is translated; the source is in the two others
const DST_NAT = new Set(["dnat", "redirect"]);

/**
 * options: limits (see LIMITS); sets: "text" (every set holds what the text says), "gone" (but the elements with a
 * timeout have ended), "held" (they may have ended, and the sets that rules fill may hold anything) or "any" (those
 * may also be full); start: fields the packet begins with instead of its
 * own, undefined for unknown;
 * wild: the sender may have set any SPARE_FLAGS, sent the packet in pieces or in a frame to everyone on the network;
 * twist: { nexthdr, frame }, what he chose for the first IPv6 header and for the kind of frame;
 * conn: { dir: "orig" | "reply", orig, after }, the addresses and ports of the connection's first packet
 * before and after translation; readable: true for a verdict on the part of the file that is understood.
 */
class Run {
  constructor(model, packet, { limits = "free", sets = "text", trace = true, later = true, start = null, conn = null, wild = false, twist = null } = {}) {
    this.model = model;
    this.p = packet;
    this.limits = limits;
    this.sets = sets;
    this.later = later;
    this.start = start;
    this.conn = conn;
    this.wild = wild;
    this.twist = twist;
    this.filled = new Set(); // sets that a rule may have added to or removed from
    this.limited = new Set(); // rules whose limit was asked
    this.timed = new Set(); // sets with elements that end by themselves, if one was asked
    this.guess = false; // true while the first packet of the connection is imagined
    this.nat = natKinds(model, packet.fam);
    this.steps = 0;
    this.scanned = 0; // elements looked at one by one
    this.events = trace ? [] : null;
    this.assume = new Map();
    this.unsure = new Map(); // why the answer is not certain
    this.over = false;
  }
  event(e) {
    if (this.events && this.events.length < MAX_EVENTS) this.events.push(e);
  }
  doubt(reason, args = {}) {
    const key = `${reason} ${args.line ?? ""} ${args.name ?? ""}`;
    if (this.unsure.size < 12 && !this.unsure.has(key)) this.unsure.set(key, { reason, args });
  }

  // --- Fields -------------------------------------------------------------------------------------------------------------
  tracked() {
    // 1: conntrack has seen the packet, 0: not yet, undefined: same priority as conntrack itself.
    const { hook, priority } = this.at;
    if (this.second || (hook !== "prerouting" && hook !== "output")) return 1;
    return priority < CONNTRACK ? 0 : priority > CONNTRACK ? 1 : LOST;
  }
  /** Can the packet still be in pieces here? The first one has the ports, but perhaps not the flags. */
  split() {
    const { hook, priority } = this.at;
    const { fam } = this.p;
    if (this.model.conntrack.has(fam) && !(hook === "prerouting" && priority <= DEFRAG)) return false;
    return hook === "prerouting" || (hook === "input" && fam === 6);
  }
  read(field, st) {
    const { p } = this;
    switch (field) {
      case "nfproto":
        return p.fam === 4 ? 2 : 10;
      case "ethertype":
        return p.fam === 4 ? 0x0800 : 0x86dd;
      case "proto":
        return p.proto;
      case "nexthdr":
        return this.twist?.nexthdr ?? p.proto; // other headers may come before the one of the protocol
      case "flags":
        if (this.guess || (this.wild && this.split())) return LOST;
        return this.wild ? { v: p.flags & ~SPARE_FLAGS, u: SPARE_FLAGS } : p.flags ?? LOST;
      case "icmpType":
      case "icmpCode":
        return this.guess ? LOST : p[field] ?? LOST;
      case "sport":
      case "dport":
        return p.sport === undefined ? LOST : st[field];
      case "iif":
        return this.iif;
      case "oif":
        return st.oifLost && this.at.hook === "postrouting" ? LOST : this.oif;
      case "pkttype":
        // TCP throws away what was not sent to the server alone.
        if (this.guess || (this.wild && p.proto !== 6)) return LOST;
        return this.twist?.frame ?? pkttype(this.start?.daddr === undefined ? p : { ...p, daddr: this.start.daddr }, this.at.hook);
      case "ctState": {
        const seen = this.tracked();
        if (seen === 0 && st.ct === LOST && st.notrack !== LOST) return stateBit(st.notrack ? "untracked" : "invalid");
        if (seen === LOST || st.ct === LOST) return LOST;
        if (st.ct === "untracked") {
          if (seen || st.notrack) return stateBit("untracked");
          // Neighbour discovery is given this state by conntrack itself, so not before it. A state the reader
          // chose comes from a notrack rule that is not in the file: nobody knows where.
          return p.ct === "auto" && st.notrack === false ? stateBit("invalid") : LOST;
        }
        return stateBit(seen ? st.ct : "invalid");
      }
      case "ctMark":
      case "ctStatus": {
        const seen = this.tracked();
        if (seen === 0) return BREAK;
        if (st.ct === LOST) return LOST;
        if (seen === LOST) return st.ct === "invalid" || st.ct === "untracked" ? BREAK : LOST;
        if (st.ct === "invalid" || st.ct === "untracked") return BREAK;
        return field === "ctMark" ? st.ctMark : { v: st.statusV, u: st.statusU };
      }
      default:
        return st[field];
    }
  }

  // --- Matches -------------------------------------------------------------------------------------------------------------
  needs(deps) {
    for (const dep of deps ?? []) {
      const v = dep.field === "nfproto" ? (this.p.fam === 4 ? 2 : 10) : this.p.proto;
      if (v !== dep.value) return { r: "no", why: { dep: dep.field, want: dep.value, got: v } };
    }
    return null;
  }
  look(stmt, table, st) {
    const raw = stmt.fields.map((f) => this.read(f.field, st));
    if (raw.includes(BREAK)) return { found: null, broken: true, raw };
    if (raw.length === 1 && raw[0] !== null && typeof raw[0] === "object") {
      // Conntrack status or flags with some bits unknown: try every combination.
      const { v, u } = raw[0];
      const results = new Set();
      for (let bits = u; ; bits = (bits - 1) & u) {
        results.add(table.find([transform(v | bits, stmt.fields[0].ops)]));
        if (results.size > 1 || bits === 0) break;
      }
      return { found: results.size === 1 ? [...results][0] : LOST, raw: [u ? LOST : v] };
    }
    if (raw.some((v) => v !== null && typeof v === "object")) return { found: LOST, raw: raw.map((v) => (typeof v === "object" ? LOST : v)) };
    const values = raw.map((v, i) => (v === LOST ? LOST : transform(v, stmt.fields[i].ops)));
    if (!table.sorted) this.scanned += table.elements.length;
    return { found: table.find(values), raw };
  }
  table(stmt, st) {
    if (!stmt.set) return stmt.test;
    const { set } = stmt;
    if (set.timed) {
      this.timed.add(set);
      this.assume.set(`timed ${set.name}`, { kind: "timed", name: set.name, line: set.line, first: set.timed.first });
    }
    if (set.touched || set.dynamic || set.timeout || (set.elements ?? []).length === 0) this.assume.set(`set ${set.name}`, { kind: "set", name: set.name, line: set.line, empty: (set.elements ?? []).length === 0 });
    const written = this.sets === "text" || this.sets === "gone";
    if (st.touched.has(set) || (set.touched && !written)) return null;
    if (!set.timed || this.sets === "text") return set.lookup;
    return this.sets === "gone" ? set.timed.gone : set.timed.either;
  }
  /** Is a lookup uncertain only because elements may have timed out? */
  fading(set, table, stmt, st) {
    if (!set?.timed || table !== set.timed.either || this.look(stmt, set.lookup, st).found === LOST) return false;
    this.doubt("timed", { line: set.line, name: set.name });
    return true;
  }
  match(stmt, st) {
    const no = this.needs(stmt.deps);
    if (no) return no;
    const table = this.table(stmt, st);
    if (!table) return { r: "maybe", why: { set: stmt.set.name } };
    const { found, broken, raw } = this.look(stmt, table, st);
    if (broken) return { r: "no", why: { noTrack: true } };
    const r = found === LOST ? "maybe" : (found !== null) !== stmt.neg ? "yes" : "no";
    if (r === "maybe" && this.fading(stmt.set, table, stmt, st)) return { r, why: { reason: "timed", args: { name: stmt.set.name, line: stmt.set.line } } };
    return { r, why: { raw } };
  }
  /** Old nft joins neighbouring "!=" to "not all of these at once": then one that fails does not decide alone. */
  joined(stmt, st, outcome) {
    if (outcome.r !== "no" || outcome.why.dep || !stmt.joined.some((other) => (other.op === "match" ? this.match(other, st) : (this.needs(other.deps) ?? { r: "maybe" })).r !== "no")) return outcome;
    return { r: "maybe", why: { reason: "joined", args: {} } };
  }

  // --- Rules -----------------------------------------------------------------------------------------------------------------
  /** Runs the rules of a chain. Returns the state in which the packet leaves it without a verdict, or null. */
  chain(chain, start, depth, cond, acc) {
    let st = start;
    let back = null;
    let unsure = cond;
    for (const rule of chain.rules) {
      if (!st) break;
      this.steps += 1;
      if (this.steps > MAX_STEPS) {
        this.over = true;
        return st;
      }
      const res = this.rule(rule, st, depth, unsure, acc);
      if (res.ret) back = join(back, res.ret);
      if (res.next && (res.split || res.ret)) unsure = true;
      st = res.next;
    }
    return join(back, st);
  }
  rule(rule, start, depth, cond, acc) {
    let cur = start;
    let next = null;
    let ret = null;
    let sure = true;
    let split = false;
    const parts = [];
    const event = { t: "rule", rule, depth, cond, r: "yes", stmts: parts, verdict: null };
    this.event(event);
    const stop = () => {
      next = join(next, cur);
      cur = null;
    };
    const maybe = () => {
      next = join(next, cur);
      sure = false;
    };
    const certain = () => sure && !cond;
    const apply = (v, state, isSure) => {
      // Returns true if the rule goes on after this verdict.
      if (v.verdict === "continue") return true;
      event.verdict = event.verdict && event.verdict !== v.verdict ? "?" : v.verdict;
      if (v.verdict === "accept") {
        acc.accept = join(acc.accept, state);
        acc.by.push({ v: "accept", rule, sure: isSure });
      } else if (v.verdict === "drop") {
        acc.drop = true;
        acc.by.push({ v: "drop", rule, sure: isSure });
      } else if (v.verdict === "return") ret = join(ret, state);
      else {
        this.event({ t: "enter", chain: v.chain, verdict: v.verdict, depth: depth + 1, cond: !isSure });
        const before = acc.by.length;
        const out = this.chain(v.chain, state, depth + 1, !isSure, acc);
        this.event({ t: "leave", chain: v.chain, verdict: v.verdict, depth: depth + 1, back: Boolean(out), sure: isSure && acc.by.length === before });
        if (acc.by.length > before) split = true;
        if (v.verdict === "jump") next = join(next, out);
        else ret = join(ret, out);
      }
      return false;
    };
    for (const stmt of rule.stmts) {
      if (!cur) break;
      let outcome = { r: "yes", why: null };
      switch (stmt.op) {
        case "match":
          outcome = this.match(stmt, cur);
          if (stmt.joined) outcome = this.joined(stmt, cur, outcome);
          break;
        case "maybe":
          outcome = this.needs(stmt.deps) ?? { r: "maybe", why: { reason: stmt.reason ?? "uncomputed", args: stmt.args, harmless: stmt.harmless } };
          if (outcome.r !== "no") cur = this.changed(cur, stmt.changes);
          break;
        case "limit":
          outcome = this.limit(stmt);
          this.limited.add(rule);
          break;
        case "dynset":
          outcome = this.needs(stmt.deps) ?? this.dynset(stmt);
          if (stmt.inner.some((s) => s.op === "limit")) this.limited.add(rule);
          if (outcome.r !== "no") cur = this.changed(cur, [stmt.set]);
          break;
        case "notrack": {
          // Too late once the connection is known; before that, and for a packet without one, it counts.
          const seen = this.tracked();
          if (seen !== 0 && (cur.ct === LOST || seen === LOST)) cur = { ...cur, ct: LOST };
          else if (!seen || cur.ct === "invalid") cur = { ...cur, ct: "untracked", notrack: true };
          break;
        }
        case "setmark": {
          let value = stmt.value;
          if (stmt.source) {
            const raw = this.read(stmt.source, cur);
            if (raw === BREAK) outcome = { r: "no", why: { noTrack: true } };
            else if (raw === LOST && stmt.source === "ctMark" && (this.tracked() === LOST || !["new", "established", "related"].includes(cur.ct))) {
              // Without tracking there is no mark to read, and then the rule goes no further.
              outcome = { r: "maybe", why: { reason: "uncomputed" } };
              next = join(next, cur);
              value = LOST;
            } else value = raw === LOST ? LOST : transform(raw, stmt.ops);
          }
          if (outcome.r !== "no") {
            const seen = this.tracked();
            if (stmt.target === "mark") {
              if (this.at.type === "route" && value !== cur.mark) cur = { ...cur, oifLost: true };
              cur = { ...cur, mark: value };
            } else if (seen !== 0 && cur.ct !== "invalid" && cur.ct !== "untracked") cur = { ...cur, ctMark: seen === LOST || cur.ct === LOST ? LOST : value };
          }
          break;
        }
        case "verdict":
          parts.push({ r: sure ? "yes" : "maybe", why: null });
          if (!apply(stmt, cur, certain())) cur = null;
          continue;
        case "vmap": {
          const no = this.needs(stmt.deps);
          if (no) {
            outcome = no;
            break;
          }
          const table = stmt.fields ? this.table(stmt, cur) : null;
          let { found, broken, raw } = table ? this.look(stmt, table, cur) : { found: LOST };
          if (broken) {
            outcome = { r: "no", why: { noTrack: true } };
            break;
          }
          if (found === null && stmt.rest) found = stmt.rest;
          if (found === null) {
            outcome = { r: "no", why: { raw } };
            break;
          }
          if (found) {
            parts.push({ r: sure ? "yes" : "maybe", why: { raw } });
            if (!apply(found.data, cur, certain())) cur = null;
            continue;
          }
          // Any of the verdicts, or none.
          if (table) this.fading(stmt.set, table, stmt, cur);
          parts.push({ r: "maybe", why: raw ? { raw } : { reason: "uncomputed" } });
          this.doubt("rule", { line: rule.line, text: rule.text });
          const from = cur;
          maybe();
          cur = null;
          const choices = new Map();
          for (const v of [...(stmt.choices ?? []), ...(stmt.set?.elements ?? []).map((e) => e.data), ...(stmt.set?.extra ?? [])]) choices.set(`${v.verdict} ${v.chain?.name ?? ""}`, v);
          if (stmt.set && (!stmt.set.elements?.length || stmt.set.anything || stmt.set.beyond)) this.anything(rule, from, acc);
          for (const v of choices.values()) if (apply(v, from, false)) cur = from;
          split = true;
          continue;
        }
        case "reject": {
          const no = this.needs(stmt.deps);
          if (no) {
            outcome = no;
            break;
          }
          parts.push({ r: sure ? "yes" : "maybe", why: null });
          event.verdict = "reject";
          acc.reject = true;
          acc.by.push({ v: "reject", rule, sure: certain() });
          cur = null;
          continue;
        }
        case "nat": {
          if (stmt.net && stmt.net !== this.p.fam) break; // for the other IP version: nothing happens
          parts.push({ r: sure ? "yes" : "maybe", why: null });
          event.verdict = stmt.kind;
          acc.accept = join(acc.accept, this.translate(stmt, cur));
          acc.by.push({ v: "accept", rule, sure: certain(), nat: stmt.kind });
          cur = null;
          continue;
        }
        case "opaque": {
          const no = this.needs(stmt.deps);
          if (no) {
            outcome = no;
            break;
          }
          parts.push({ r: "maybe", why: { reason: stmt.reason, args: stmt.args } });
          this.doubt("opaque", { line: rule.line, text: rule.text });
          event.verdict = "?";
          cur = this.changed(cur, stmt.changes);
          this.anything(rule, cur, acc);
          next = join(next, blur(cur));
          ret = join(ret, blur(cur));
          sure = false;
          split = true;
          cur = null;
          continue;
        }
        default:
      }
      parts.push(outcome);
      if (outcome.r === "no") {
        event.r = "no"; // one part that fails is enough, whatever the others do
        event.stop = parts.length - 1;
        stop();
      } else if (outcome.r === "maybe") {
        maybe();
        if (!outcome.why?.harmless || stmt !== rule.stmts.at(-1)) this.last = { line: rule.line, text: rule.text };
      }
    }
    if (!sure && event.r === "yes") event.r = "maybe";
    if (cur) next = join(next, cur);
    if (!sure && (event.verdict || split)) {
      split = true;
      this.doubt("rule", { line: rule.line, text: rule.text });
    }
    return { next, ret, split };
  }
  /** The packet has perhaps added itself to these sets, or taken something out of them. */
  changed(st, sets = []) {
    for (const set of sets) this.filled.add(set);
    return sets.every((set) => st.touched.has(set)) ? st : { ...st, touched: new Set([...st.touched, ...sets]) };
  }
  anything(rule, st, acc) {
    acc.accept = join(acc.accept, blur(st));
    acc.drop = true;
    acc.reject = true;
    for (const v of ["accept", "drop"]) acc.by.push({ v, rule, sure: false, opaque: true });
  }
  limit(stmt) {
    this.assume.set("limit", { kind: "limit", limits: this.limits });
    if (this.limits === "either") return { r: "maybe", why: { limit: true } };
    // A packet that is larger than the whole limit is always over it, and the size of the packet is not known here.
    if (this.limits === "free" && stmt.holds < MAX_PACKET) return { r: "maybe", why: { reason: "smallLimit", args: { bytes: stmt.holds } } };
    return { r: (this.limits === "full") === stmt.over ? "yes" : "no", why: { limit: true } };
  }
  dynset(stmt) {
    // A full set takes no more elements, and then the rule goes no further.
    let r = this.sets === "any" && stmt.verb !== "delete" ? "maybe" : "yes";
    let why = { limit: true };
    for (const inner of stmt.inner) {
      const one = inner.op === "limit" ? this.limit(inner) : { r: inner.op === "maybe" ? "maybe" : "yes", why };
      if (one.r === "no") return one;
      if (one.r === "maybe") ({ r, why } = one);
    }
    return { r, why };
  }
  translate(stmt, st) {
    const out = { ...st };
    const one = (part) => (part && part.lo === part.hi ? part.lo : LOST);
    if (stmt.kind === "dnat" || stmt.kind === "redirect") {
      const daddr = stmt.kind === "redirect" ? LOST : stmt.addr ? one(stmt.addr) : st.daddr;
      if (daddr !== st.daddr || daddr === LOST) {
        out.daddr = daddr;
        if (stmt.kind === "redirect") out.redirected = true;
        else out.moved = true;
      }
      if (stmt.port) out.dport = one(stmt.port);
      out.dstDone = true;
      out.statusU = st.statusU | 0x20 | 0x10;
      if (daddr !== st.daddr && daddr !== LOST) {
        out.statusV |= 0x20;
        out.statusU &= ~0x20;
      }
      out.statusV &= ~out.statusU;
    } else {
      out.saddr = stmt.kind === "snat" && stmt.addr ? one(stmt.addr) : stmt.kind === "snat" ? st.saddr : LOST;
      out.sport = LOST; // kept if it is free, otherwise changed
      out.srcDone = true;
      out.statusU = st.statusU | 0x30;
      out.statusV &= ~out.statusU;
    }
    return out;
  }

  // --- A connection that is known already ---------------------------------------------------------------------------------------
  /**
   * The nat chains see only the first packet, but what they decided goes on: later packets get the same new
   * destination where dnat works and the same new source where snat does, and answers get the old ones back.
   */
  follow(hook, st) {
    if (this.second) return st; // changed already on the way out
    const { ct } = st;
    if (ct === "invalid" || ct === "untracked" || ct === "new" || (ct === "related" && !isIcmp(this.p))) return st;
    const dst = DST_HOOKS.includes(hook);
    const [addr, port] = dst ? ["daddr", "dport"] : ["saddr", "sport"];
    let out = ct === LOST ? st : null;
    if (this.conn) {
      const { dir, orig, after } = this.conn;
      const to = dir === "orig" ? [after[addr], after[port]] : dst ? [orig.saddr, orig.sport] : [orig.daddr, orig.dport];
      // Whether the new destination is the server itself is not known, so neither is the way.
      const elsewhere = hook === "prerouting" && this.p.path === "fwd" && to[0] !== st.daddr;
      return join(out, { ...st, [addr]: to[0], [port]: to[1], redirected: elsewhere ? LOST : st.redirected });
    }
    // An error message is translated like the connection it is about, and that is not in the packet's own header.
    if (ct === "related" || ct === LOST) out = join(out, this.nat.any ? this.lose(st, addr, port) : st);
    else out = join(this.asFirst(hook, st), this.asAnswer(dst, st, addr, port));
    return out;
  }
  lose(st, addr, port) {
    this.soft = { reason: "natBefore", args: { line: this.nat.line } };
    return { ...st, [addr]: LOST, [port]: LOST };
  }
  /** Runs the nat chains of a hook for a packet of which only some fields are known. Returns the state after them. */
  imagine(hook, st, { iif, oif }) {
    const sub = new Run(this.model, this.p, { limits: "either", sets: "any", trace: false, later: this.later });
    Object.assign(sub, { guess: true, second: false, iif, oif, steps: this.steps });
    let cur = { ...st, ct: "new", mark: this.model.marks || st.mark ? LOST : 0, ctMark: LOST, statusV: 0, statusU: 0x3ff, dstDone: false, srcDone: false };
    const done = DST_HOOKS.includes(hook) ? "dstDone" : "srcDone";
    for (const base of this.order(hook)) {
      if (!base.nat || !cur || cur[done] === true) continue;
      sub.at = base.at;
      const acc = { accept: cur[done] === LOST ? cur : null, drop: false, reject: false, by: [] };
      const falls = sub.chain(base.chain, cur, 0, true, acc);
      cur = join(acc.accept, falls);
    }
    this.steps = sub.steps;
    this.over ||= sub.over;
    return cur;
  }
  /** The packet goes the same way as the first one did. */
  asFirst(hook, st) {
    if (!this.nat[DST_HOOKS.includes(hook) ? "dst" : "src"]) return st;
    const end = this.imagine(hook, st, this);
    const [addr, port] = DST_HOOKS.includes(hook) ? ["daddr", "dport"] : ["saddr", "sport"];
    if (!end) return this.lose(st, addr, port); // the first packet would not get through, so other rules let it in
    if (end[addr] === LOST || end[port] !== st[port]) this.soft = { reason: "natBefore", args: { line: this.nat.line } };
    return { ...st, [addr]: end[addr], [port]: end[port], moved: st.moved || end.moved, redirected: end.redirected };
  }
  /** The packet is an answer: what was translated in the first packet, the other way round, is put back. */
  asAnswer(dst, st, addr, port) {
    if (!this.nat[dst ? "src" : "dst"]) return st;
    // The first packet as those chains saw it. Its interfaces are not known: answers may take another way.
    const seen = { ...st, saddr: dst ? LOST : st.daddr, sport: dst ? LOST : st.dport, daddr: dst ? st.saddr : LOST, dport: dst ? st.sport : LOST };
    const touched = ["prerouting", "output", "input", "postrouting"].filter((hook) => DST_HOOKS.includes(hook) !== dst).some((hook) => {
      const end = this.imagine(hook, seen, { iif: LOST, oif: LOST });
      return !end || end[dst ? "srcDone" : "dstDone"] !== false;
    });
    return touched ? this.lose(st, addr, port) : st;
  }

  // --- Hooks --------------------------------------------------------------------------------------------------------------------
  run() {
    const { p } = this;
    const ct = stateOf(p);
    const fresh = ct === "new";
    const readsCt = this.model.rules.some((r) => r.stmts.some((s) => s.fields?.some((f) => f.field === "ctMark") || s.source === "ctMark"));
    let st = {
      saddr: p.saddr, daddr: p.daddr, sport: p.sport, dport: p.dport, mark: p.mark,
      ctMark: fresh || !readsCt ? 0 : LOST,
      // seen-reply and confirmed hold for a known connection; the other bits depend on its history.
      statusV: ct === "established" ? 0x0a : 0,
      statusU: fresh ? 0x180 : 0x3ff & ~(ct === "established" ? 0x0a : 0),
      dstDone: false, srcDone: false, ct, notrack: false, moved: false, oifLost: false, redirected: false, touched: new Set(),
      ...this.start,
    };
    // A helper for a protocol such as FTP can have chosen the translation of a related connection beforehand.
    if (st.ct === "related" && !isIcmp(p) && this.nat.any) st = { ...this.lose(this.lose(st, "daddr", "dport"), "saddr", "sport"), dstDone: LOST, srcDone: LOST };
    let blocked = { drop: false, reject: false };
    const hooks = HOOKS_OF[p.path];
    const chains = [];
    let first = null;
    this.second = false;
    for (const [i, hook] of hooks.entries()) {
      if (p.path === "lo" && i === 2) {
        // The same packet comes back in through lo; conntrack knows it already.
        this.second = true;
        st = { ...st, statusV: st.statusV | 8, statusU: st.statusU & ~8 };
      }
      this.iif = hook === "output" || (hook === "postrouting" && p.path !== "fwd") ? "" : p.iif;
      this.oif = hook === "prerouting" || hook === "input" ? "" : p.oif;
      const place = DST_HOOKS.includes(hook) ? -100 : 100;
      let followed = !this.nat.any || hook === "forward"; // nothing is translated there
      for (const base of this.order(hook)) {
        if (!followed && base.at.priority >= place) {
          const after = this.follow(hook, st);
          // At the very same priority nobody promises which comes first.
          followed = base.nat || base.at.priority > place;
          st = followed ? after : join(st, after);
        }
        this.at = base.at;
        const skip = base.chain.base.type === "nat" ? this.skipNat(hook, st) : false;
        if (skip === true) {
          this.event({ t: "skip", hook, chain: base.chain, reason: this.natReason });
          continue;
        }
        this.event({ t: "base", hook, chain: base.chain });
        const acc = { accept: null, drop: false, reject: false, by: [] };
        if (skip === LOST) {
          acc.accept = st;
          this.doubt("nat", { line: base.chain.line });
        }
        const falls = this.chain(base.chain, st, 0, skip === LOST || Boolean(first), acc);
        const policy = base.chain.policy ? base.chain.policy.value : "accept";
        if (falls) {
          const sure = acc.by.length === 0;
          this.event({ t: "policy", hook, chain: base.chain, value: policy, cond: !sure });
          if (policy !== "drop") {
            acc.accept = join(acc.accept, falls);
            acc.by.push({ v: "accept", policy: base.chain, sure });
          }
          if (policy !== "accept") {
            acc.drop = true;
            acc.by.push({ v: "drop", policy: base.chain, sure });
          }
          if (policy === null) this.doubt("policy", { line: base.chain.policy.line });
        } else this.event({ t: "done", hook, chain: base.chain });
        const verdicts = [...(acc.accept ? ["accept"] : []), ...(acc.drop ? ["drop"] : []), ...(acc.reject ? ["reject"] : [])];
        const names = new Set(acc.by.map((b) => (b.policy ? "policy" : b.rule.id)));
        chains.push({ hook, chain: base.chain, seen: st, verdicts, by: acc.by, decided: names.size === 1 ? acc.by[0] : null });
        blocked = { drop: blocked.drop || acc.drop, reject: blocked.reject || acc.reject };
        if (this.over) return this.finish({ accept: true, drop: true, reject: true }, chains, st, "steps");
        if (!acc.accept) return this.finish({ accept: false, ...blocked }, chains, st, null);
        if (acc.drop || acc.reject) first = true;
        st = acc.accept;
      }
      if (!followed) st = this.follow(hook, st);
      const lost = this.reroute(hook, st);
      if (lost) return this.finish({ accept: true, drop: true, reject: true }, chains, st, lost);
    }
    return this.finish({ accept: true, ...blocked }, chains, st, null);
  }
  /** Did address translation send the packet somewhere else than the path says? */
  reroute(hook, st) {
    const { path } = this.p;
    if (hook === "prerouting" && path !== "lo") {
      if (st.redirected !== false && path === "fwd") return "rerouteIn";
      if (path === "in" && st.moved) return "rerouteFwd";
    }
    if (hook === "output" && (st.moved || st.redirected !== false)) return path === "out" && st.redirected === false ? ((st.oifLost = true), null) : "rerouteOut";
    return null;
  }
  skipNat(hook, st) {
    if (st.ct === LOST) return LOST;
    // The kernel starts connection tracking only when some rule needs it, and without it nat chains stay idle.
    if (!this.model.conntrack.has(this.p.fam)) {
      this.doubt("noConntrack");
      return LOST;
    }
    if (st.ct !== "new" && !(st.ct === "related" && !isIcmp(this.p))) {
      this.natReason = "natKnown";
      return true;
    }
    if (this.second) {
      this.natReason = "natLoop";
      return true;
    }
    const done = hook === "prerouting" || hook === "output" ? st.dstDone : st.srcDone;
    if (done === LOST) return LOST;
    this.natReason = "natDone";
    return done;
  }
  order(hook) {
    return this.model.bases
      .filter((c) => c.base.hook === hook && (c.table.fam === "inet" || c.table.fam === (this.p.fam === 4 ? "ip" : "ip6")))
      .map((chain) => {
        // All nat chains run at a fixed place, whatever their own priority says.
        const nat = chain.base.type === "nat";
        const priority = nat ? (hook === "prerouting" || hook === "output" ? -100 : 100) : chain.base.priority;
        return { chain, at: { hook, type: chain.base.type, priority }, nat, own: chain.base.priority };
      })
      .sort((a, b) => a.at.priority - b.at.priority || (a.nat && b.nat ? a.own - b.own : 0) || (this.later ? b.chain.order - a.chain.order : a.chain.order - b.chain.order));
  }
  finish(can, chains, st, lost) {
    if (lost) this.doubt(lost);
    const possible = ["accept", "drop", "reject"].filter((v) => can[v]);
    if (this.soft && possible.length > 1) this.doubt(this.soft.reason, this.soft.args);
    return { possible, end: st, filled: this.filled, limited: [...this.limited], timed: [...this.timed], chains, events: this.events ?? [], assume: [...this.assume.values()], unsure: [...this.unsure.values()], cut: this.events ? this.events.length >= MAX_EVENTS : false, steps: this.steps, work: this.steps + this.scanned / 8, lost };
  }
}

/** Does the file translate destinations or sources for this IP version, and where is the first such rule? */
function natKinds(model, fam) {
  const out = { dst: false, src: false, any: false, line: null };
  for (const rule of model.nats ?? []) {
    if (!(rule.chain.table.fam === "inet" || rule.chain.table.fam === (fam === 4 ? "ip" : "ip6"))) continue;
    for (const s of rule.stmts) {
      if (s.op !== "opaque" && (s.op !== "nat" || (s.net && s.net !== fam))) continue;
      if (s.op === "opaque") out.dst = out.src = true;
      else out[DST_NAT.has(s.kind) ? "dst" : "src"] = true;
      out.any = true;
      out.line = Math.min(out.line ?? Infinity, rule.line);
    }
  }
  return out;
}

export function transform(value, ops) {
  let v = value;
  for (const { op, value: by } of ops) {
    if (typeof v === "bigint") v &= by;
    else v = (op === "&" ? v & by : op === "|" ? v | by : v ^ by) >>> 0;
  }
  return v;
}
function pkttype(p, hook) {
  if (hook === "output" || (hook === "postrouting" && p.path !== "fwd")) return 0; // not in a frame yet
  if (p.path === "lo") return isGroup(p) ? LOST : 0;
  if (p.fam === 4) {
    if (p.daddr === 0xffffffff) return 1;
    if (p.daddr >= 0xe0000000 && p.daddr < 0xf0000000) return 2;
    // The last address of a network is its broadcast, and the page does not know the mask.
    return (p.daddr & 3) === 3 ? LOST : 0;
  }
  return p.daddr >> 120n === 0xffn ? 2 : 0;
}
const isGroup = (p) => (p.fam === 4 ? p.daddr >= 0xe0000000 || (p.daddr & 3) === 3 : p.daddr >> 120n === 0xffn);

/**
 * The verdict for a packet. { verdict, possible, … } where verdict is "accept", "drop", "reject",
 * "blocked" (drop or reject, but never through), "unknown", or "error" when the file would not load.
 */
export function evaluate(model, packet, options = {}) {
  if (model.status === "error") return { verdict: "error", possible: [], chains: [], events: [], assume: [], unsure: [], steps: 0 };
  let res = new Run(model, packet, options).run();
  if (ties(model, packet)) {
    // Chains with the same priority: the kernel runs the one loaded last first, but nothing promises that.
    const other = new Run(model, packet, { ...options, trace: false, later: false }).run();
    res = { ...res, end: join(res.end, other.end), filled: new Set([...res.filled, ...other.filled]), limited: [...new Set([...res.limited, ...other.limited])], timed: [...new Set([...res.timed, ...other.timed])], steps: res.steps + other.steps, work: res.work + other.work };
    if (String(other.possible) !== String(res.possible)) {
      const possible = ["accept", "drop", "reject"].filter((v) => res.possible.includes(v) || other.possible.includes(v));
      res = { ...res, possible, unsure: [{ reason: "order", args: {} }, ...res.unsure] };
    }
  }
  const can = new Set(res.possible);
  let verdict = can.size === 1 ? res.possible[0] : can.has("accept") ? "unknown" : "blocked";
  if (model.taint.length && !options.readable) {
    // Something in the file may add or hide rules anywhere, so no chain has decided for certain either.
    verdict = "unknown";
    const events = res.events.map((e) => (e.t === "rule" || e.t === "policy" ? { ...e, cond: true } : e));
    res = { ...res, possible: ["accept", "drop", "reject"], events, chains: res.chains.map((c) => ({ ...c, decided: null })), unsure: [...model.taint.slice(0, 4).map((t) => ({ reason: "taint", args: t })), ...res.unsure] };
  }
  return { ...res, verdict };
}
function ties(model, packet) {
  const seen = new Set();
  for (const hook of HOOKS_OF[packet.path]) {
    for (const c of model.bases) {
      if (c.base.hook !== hook || (c.table.fam !== "inet" && c.table.fam !== (packet.fam === 4 ? "ip" : "ip6"))) continue;
      const nat = c.base.type === "nat";
      const key = nat ? `${hook} nat ${c.base.priority}` : `${hook} ${c.base.priority}`;
      const fixed = hook === "prerouting" || hook === "output" ? -100 : 100;
      if (seen.has(key)) return true;
      seen.add(key);
      if (nat) seen.add(`${hook} natgroup`);
      if (!nat && c.base.priority === fixed) seen.add(`${hook} fixed`);
      if (seen.has(`${hook} natgroup`) && seen.has(`${hook} fixed`)) return true;
    }
  }
  return false;
}

/** "pass", "block" or "unknown": enough for comparing and for probes. */
export const passes = (verdict) => (verdict === "accept" ? "pass" : verdict === "drop" || verdict === "reject" || verdict === "blocked" ? "block" : verdict === "error" ? "error" : "unknown");
