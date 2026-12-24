// Which packets can still reach a rule? Works with boxes: for every field a list of value ranges.
// A rule is called dead only when nothing at all is left, so everything here errs on the side of
// "something may still get here". Pure.
import { MAX6 } from "./addr.js?v=7b76a23bcf";
import { reachable, unreadCalls } from "./compile.js?v=7b76a23bcf";

const MAX_BOXES = 1200;
const MAX_WORK = 25_000_000; // ranges looked at, for one chain and IP version

const FULL = Object.freeze({ proto: 255, nexthdr: 255, sport: 65535, dport: 65535, flags: 255, icmpType: 255, icmpCode: 255, mark: 0xffffffff, ctMark: 0xffffffff, ctStatus: 1023, pkttype: 7, ethertype: 65535, nfproto: 255, ctState: 4, hdr: 1 });
const CT_INDEX = { 1: 0, 2: 1, 4: 2, 8: 3, 64: 4 }; // invalid, established, related, new, untracked

const full = (dim, fam) => (dim === "saddr" || dim === "daddr" ? [[fam === 6 ? 0n : 0, fam === 6 ? MAX6 : 0xffffffff]] : [[0, FULL[dim]]]);
const step = (v, by) => (typeof v === "bigint" ? v + BigInt(by) : v + by);

/** Sorted, merged ranges. */
function tidy(ranges) {
  const sorted = [...ranges].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const out = [];
  for (const [lo, hi] of sorted) {
    const last = out.at(-1);
    if (last && lo <= step(last[1], 1)) {
      if (hi > last[1]) last[1] = hi;
    } else out.push([lo, hi]);
  }
  return out;
}
export function intersect(a, b) {
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const lo = a[i][0] > b[j][0] ? a[i][0] : b[j][0];
    const hi = a[i][1] < b[j][1] ? a[i][1] : b[j][1];
    if (lo <= hi) out.push([lo, hi]);
    if (a[i][1] < b[j][1]) i += 1;
    else j += 1;
  }
  return out;
}
export function minus(a, b) {
  const out = [];
  let j = 0;
  for (const [lo, hi] of a) {
    let from = lo;
    while (j < b.length && b[j][1] < from) j += 1;
    let k = j;
    while (k < b.length && b[k][0] <= hi) {
      if (b[k][0] > from) out.push([from, step(b[k][0], -1)]);
      from = step(b[k][1], 1);
      k += 1;
    }
    if (from <= hi) out.push([from, hi]);
  }
  return out;
}

/** The packets of one IP version that pass one hook. Interface names become numbers ("atoms"). */
export class Space {
  constructor(fam, names, room = MAX_WORK) {
    this.fam = fam;
    // 0: no interface; 1: any name not in the file; then the names that are.
    this.names = ["", null, ...names];
    this.work = 0;
    this.room = Math.min(room, MAX_WORK);
    this.tired = false;
  }
  full(dim) {
    return dim === "iif" || dim === "oif" ? [[0, this.names.length - 1]] : full(dim, this.fam);
  }
  get(box, dim) {
    return box[dim] ?? this.full(dim);
  }
  meet(a, b) {
    this.work += 8;
    const out = { ...a };
    for (const dim in b) {
      if (a[dim] === b[dim]) continue; // the very same list
      if (a[dim]) this.work += a[dim].length + b[dim].length;
      const both = a[dim] ? intersect(a[dim], b[dim]) : b[dim];
      if (both.length === 0) return null;
      out[dim] = both;
    }
    return out;
  }
  meetAll(list, cond) {
    const out = [];
    for (const a of list) for (const b of cond) {
      const both = this.meet(a, b);
      if (both) out.push(both);
    }
    return out;
  }
  /** a without b, as boxes that do not overlap. */
  cut(a, b) {
    this.work += 8;
    const out = [];
    let rest = a;
    for (const dim in b) {
      const mine = this.get(rest, dim);
      if (mine === b[dim]) continue;
      this.work += 2 * (mine.length + b[dim].length);
      const left = minus(mine, b[dim]);
      const both = intersect(mine, b[dim]);
      if (both.length === 0) return [a];
      if (left.length) out.push({ ...rest, [dim]: left });
      rest = { ...rest, [dim]: both };
    }
    return out;
  }
  subtract(list, cond) {
    let left = list;
    for (const b of cond) {
      if (this.work > this.room || left.length > MAX_BOXES) {
        this.tired = true;
        return left; // too much left is safe, too little is not
      }
      const next = [];
      for (const a of left) next.push(...this.cut(a, b));
      left = next;
    }
    return left;
  }

  /** The atoms an interface pattern covers. sure: only those that match for certain. */
  atoms(part) {
    const hits = [];
    this.names.forEach((name, i) => {
      if (name === null) {
        if (part.wild) hits.push([i, i]); // some other name may begin like this
      } else if (part.wild ? name.startsWith(part.name) : name === part.name) hits.push([i, i]);
    });
    return tidy(hits);
  }
}

/**
 * What a match needs: { may: boxes that can match, sure: boxes that match for certain }.
 * may covers at least every matching packet, sure at most those.
 */
export function condition(stmt, space) {
  const base = {};
  const put = (dim, ranges) => {
    base[dim] = base[dim] ? intersect(base[dim], ranges) : ranges;
  };
  for (const dep of stmt.deps ?? []) {
    if (dep.field === "nfproto") {
      if (dep.value !== (space.fam === 4 ? 2 : 10)) return { may: [], sure: [] };
    } else put("proto", [[dep.value, dep.value]]);
  }
  const empty = Object.values(base).some((r) => r.length === 0);
  if (empty) return { may: [], sure: [] };
  if (stmt.op !== "match" && stmt.op !== "vmap") return { may: [base], sure: [] };
  if (!stmt.fields) return { may: [base], sure: [] };
  const set = stmt.set;
  if (set && (set.touched || set.dynamic || set.timeout || !set.elements?.length || set.vague)) return { may: [base], sure: [] };
  const lookup = set ? set.lookup : stmt.test;
  if (!lookup || lookup.vague) return { may: [base], sure: [] };
  for (const f of stmt.fields) {
    if (["sport", "dport", "flags", "icmpType", "icmpCode"].includes(f.field)) put("hdr", [[1, 1]]);
    // These cannot be read without a connection.
    if (f.field === "ctMark" || f.field === "ctStatus") put("ctState", [[1, 3]]);
  }
  const elements = [];
  let exact = true;
  for (const e of lookup.elements) {
    const box = {};
    let none = false;
    e.parts.forEach((part, i) => {
      const { ranges, sure } = rangesOf(stmt.fields[i], part, space);
      if (!sure) exact = false;
      box[stmt.fields[i].field] = box[stmt.fields[i].field] ? intersect(box[stmt.fields[i].field], ranges) : ranges;
      if (box[stmt.fields[i].field].length === 0) none = true;
    });
    if (!none) elements.push(box);
  }
  let boxes;
  if (stmt.fields.length === 1) {
    const dim = stmt.fields[0].field;
    const all = tidy(elements.flatMap((b) => b[dim]));
    if (stmt.neg && !exact) return { may: [base], sure: [] };
    const ranges = stmt.neg ? minus(space.full(dim), all) : all;
    boxes = ranges.length ? [{ [dim]: ranges }] : [];
  } else if (stmt.neg) {
    if (!exact || elements.length > 60) return { may: [base], sure: [] };
    boxes = space.subtract([{}], elements);
  } else boxes = elements;
  const met = space.meetAll([base], boxes);
  return { may: stmt.joined ? [base] : met, sure: exact && !space.tired ? met : [] };
}
/** The values of a field that an element part covers, before any bit operation. */
function rangesOf(field, part, space) {
  const dim = field.field;
  if (dim === "iif" || dim === "oif") {
    const ranges = space.atoms(part);
    return { ranges, sure: !(part.wild && ranges.some(([lo, hi]) => lo <= 1 && hi >= 1)) };
  }
  if (dim === "ctState") {
    const out = [];
    for (const bit in CT_INDEX) if (hit(Number(bit), field.ops, part)) out.push([CT_INDEX[bit], CT_INDEX[bit]]);
    return { ranges: tidy(out), sure: true };
  }
  if (field.ops.length === 0) {
    const all = space.full(dim);
    if (dim === "ctStatus") return { ranges: intersect(all, [[part.lo, part.hi]]), sure: false };
    return { ranges: intersect(all, [[part.lo, part.hi]]), sure: true };
  }
  if (dim === "flags" || dim === "ctStatus") {
    const out = [];
    for (let v = 0; v <= FULL[dim]; v += 1) if (hit(v, field.ops, part)) out.push([v, v]);
    // Conntrack has more status bits than the page follows.
    return { ranges: tidy(out), sure: dim === "flags" };
  }
  return { ranges: space.full(dim), sure: false };
}
function hit(value, ops, part) {
  let v = value;
  for (const { op, value: by } of ops) v = (op === "&" ? v & by : op === "|" ? v | by : v ^ by) >>> 0;
  return part.lo <= v && v <= part.hi;
}

/**
 * Walks a base chain with everything that can arrive there and fills results: rule id →
 * { seen, may, own, by: rules that took packets it would match, rest, whole }. Returns { tired, work }:
 * tired if it stopped before the end, and how much work it was. room: how much it may do.
 */
export function walk(base, fam, names, results, room) {
  const space = new Space(fam, names, room);
  const { hook, priority } = base.base;
  const start = {};
  const none = [[0, 0]];
  const some = [[1, space.names.length - 1]];
  if (hook === "prerouting" || hook === "input") Object.assign(start, { iif: some, oif: none });
  if (hook === "forward") Object.assign(start, { iif: some, oif: some });
  if (hook === "output") Object.assign(start, { iif: none, oif: some });
  if (hook === "postrouting") Object.assign(start, { oif: some });
  if (base.base.type === "nat") start.ctState = [[2, 3]]; // only the first packet of a connection
  start.nfproto = [[fam === 4 ? 2 : 10, fam === 4 ? 2 : 10]];
  start.ethertype = [[fam === 4 ? 0x0800 : 0x86dd, fam === 4 ? 0x0800 : 0x86dd]];
  let steps = 0;
  let context = [start]; // what holds for every packet on this hook

  const inside = new Set(); // chains that parts the page cannot read have led to
  /** What such a part names may be reached by any of these packets, changed or not. */
  const follow = (stmt, region, takers) => {
    for (const called of unreadCalls(stmt)) {
      if (inside.has(called)) {
        // It leads back to itself: nothing more is said about it.
        for (const c of reachable(called)) for (const rule of c.rules) results.set(rule.id, { by: new Map(), ...results.get(rule.id), seen: true, may: true, whole: true });
        continue;
      }
      inside.add(called);
      chain(called, region.map(forgetAll), takers);
      inside.delete(called);
    }
  };
  const chain = (c, region, takers) => {
    let left = region;
    const back = [];
    for (const rule of c.rules) {
      steps += 1;
      const info = results.get(rule.id) ?? { seen: false, may: false, own: false, by: new Map(), rest: false, whole: false };
      results.set(rule.id, info);
      if (left.length === 0) {
        info.seen = true;
        for (const t of takers.slice(-3)) info.by.set(t.rule.id, t.rule);
        continue;
      }
      info.seen = true;
      if (steps > 20000 || space.work > space.room) {
        info.may = true;
        continue;
      }
      // All matches of the rule together.
      let may = left;
      let sure = left;
      let own = context;
      let all = context; // what the rule would surely match if it stood alone
      let certain = true;
      let widen = false;
      let ended = null;
      let out = null;
      const verdicts = [];
      for (const stmt of rule.stmts) {
        if (widen && stmt.op !== "verdict") certain = false; // the rule looks at what it has just changed
        if (stmt.op === "match" || stmt.op === "maybe" || (stmt.op === "vmap" && !ended)) {
          const cond = condition(stmt, space);
          if (stmt.op === "vmap" && stmt.rest) Object.assign(cond, { may: [{}], sure: [] });
          own = space.meetAll(own, cond.may);
          may = space.meetAll(may, cond.may);
          sure = cond.sure.length ? space.meetAll(sure, cond.sure) : [];
          all = cond.sure.length ? space.meetAll(all, cond.sure) : [];
          if (cond.sure.length === 0) certain = false;
          if (stmt.op === "vmap") {
            ended = "vmap";
            verdicts.push(...vmapParts(stmt, space));
          }
        } else if (stmt.op === "limit" || stmt.op === "dynset") {
          certain = false;
          const cond = condition({ ...stmt, op: "maybe" }, space);
          own = space.meetAll(own, cond.may);
          may = space.meetAll(may, cond.may);
        } else if (stmt.op === "reject") {
          const cond = condition({ ...stmt, op: "maybe" }, space);
          own = space.meetAll(own, cond.may);
          may = space.meetAll(may, cond.may);
          sure = space.meetAll(sure, cond.may);
          all = space.meetAll(all, cond.may);
          ended = "final";
        } else if (stmt.op === "verdict") {
          if (stmt.verdict === "continue") continue;
          ended = stmt.verdict === "accept" || stmt.verdict === "drop" ? "final" : stmt.verdict;
          verdicts.push(stmt);
        } else if (stmt.op === "nat") ended = !stmt.net || stmt.net === fam ? "final" : null;
        else if (stmt.op === "opaque") {
          certain = false;
          widen = true;
          break;
        } else if (stmt.op === "setmark" || stmt.op === "notrack") {
          if (/^ct/.test(stmt.source ?? "")) {
            // Reading the connection's mark fails, and ends the rule, when there is no connection.
            if (widen) certain = false;
            [own, may, sure, all] = [own, may, sure, all].map((list) => space.meetAll(list, [{ ctState: [[1, 3]] }]));
          }
          widen = true;
          may = may.map(forget);
          own = own.map(forget);
        }
      }
      if (own.length === 0) info.own = true;
      else info.whole = true;
      if (may.length > MAX_BOXES) [may, sure, certain] = [[start], [], false];
      if (may.length === 0) {
        const alone = takers.find((t) => t.all && own.length && space.subtract(own, t.all).length === 0);
        if (alone) info.by.set(alone.rule.id, alone.rule);
        else for (const t of takers) if (info.by.size < 4 && space.meetAll(own, t.sure).length) info.by.set(t.rule.id, t.rule);
        continue;
      }
      if (may.some((b) => !b.hdr || b.hdr.some(([lo, hi]) => lo <= 1 && hi >= 1))) info.may = true;
      else info.rest = true; // only fragments without a transport header are left
      for (const stmt of rule.stmts) follow(stmt, may, takers);
      const gone = [];
      if (ended === "final" && certain) gone.push(...sure);
      else if (ended === "return") {
        back.push(...may);
        if (certain) gone.push(...sure);
      } else if (ended === "jump" || ended === "goto") {
        const [v] = verdicts;
        const res = chain(v.chain, may, takers);
        if (v.verdict === "goto") {
          back.push(...res);
          if (certain) gone.push(...sure);
        } else if (changes(v.chain)) {
          // The packet may come back changed: count it as a new one.
          if (certain) gone.push(...sure);
          out = res;
        } else if (certain) gone.push(...space.subtract(sure, res));
      } else if (ended === "vmap") {
        for (const v of verdicts) {
          const part = space.meetAll(may, v.may);
          if (part.length === 0) continue;
          const exact = certain && v.sure ? space.meetAll(sure, v.sure) : [];
          if (v.verdict === "accept" || v.verdict === "drop") gone.push(...exact);
          else if (v.verdict === "return") {
            back.push(...part);
            gone.push(...exact);
          } else if (v.chain) {
            const res = chain(v.chain, part, takers);
            if (v.verdict === "goto") {
              back.push(...res);
              gone.push(...exact);
            } else if (changes(v.chain)) {
              gone.push(...exact);
              out = [...(out ?? []), ...res];
            } else gone.push(...space.subtract(exact, res));
          }
        }
      }
      if (gone.length) {
        left = space.subtract(left, gone);
        takers.push({ rule, sure: gone, all: ended === "final" && certain && !widen ? all : null });
        if (takers.length > 200) takers.shift();
      }
      if (out) left = [...left, ...out];
      if (widen) left = left.map(rule.stmts.some((st) => st.op === "opaque") ? forgetAll : forget);
      if (left.length > MAX_BOXES) left = [start];
    }
    return [...left, ...back];
  };
  // Before connection tracking every packet looks "invalid", except one that comes back in through lo.
  const early = [[0, 0], [4, 4]];
  const lo = space.names.indexOf("lo");
  let first = [start];
  if (hook === "output" && priority < -200) first = [{ ...start, ctState: early }];
  if (hook === "prerouting" && priority < -200 && base.base.type !== "nat") first = [{ ...start, iif: [[lo, lo]] }, { ...start, iif: minus(some, [[lo, lo]]), ctState: early }];
  context = first;
  chain(base, first, []);
  return { tired: space.tired || space.work > space.room || steps > 20000, work: space.work };
}
/** Can a chain, or one it calls, change marks or the state? */
function changes(chain, seen = new Set()) {
  if (seen.has(chain)) return false;
  seen.add(chain);
  return chain.rules.some((rule) => rule.stmts.some((s) => {
    if (s.op === "setmark" || s.op === "notrack" || s.op === "opaque") return true;
    const next = s.op === "verdict" ? [s] : s.op === "vmap" ? [...(s.choices ?? []), ...(s.set?.elements ?? []).map((e) => e.data), ...(s.set?.extra ?? [])] : [];
    return next.some((v) => v?.chain && changes(v.chain, seen));
  }));
}
const without = (box, dims) => {
  const out = { ...box };
  for (const d of dims) delete out[d];
  return out;
};
const forget = (box) => without(box, ["mark", "ctMark", "ctStatus", "ctState"]);
const forgetAll = (box) => without(box, ["mark", "ctMark", "ctStatus", "ctState", "saddr", "daddr", "sport", "dport", "pkttype"]);
/** The parts of a verdict map: [{ verdict, chain, may, sure }]. */
function vmapParts(stmt, space) {
  const lookup = stmt.set ? stmt.set.lookup : stmt.test;
  const vague = !stmt.fields || !lookup || lookup.vague || (stmt.set && (stmt.set.dynamic || stmt.set.touched || stmt.set.timeout));
  if (vague) return [...(stmt.choices ?? []), ...(stmt.set?.elements ?? []).map((e) => e.data), ...(stmt.set?.extra ?? [])].map((v) => ({ ...v, may: [{}], sure: null }));
  const parts = lookup.elements.map((e) => {
    if (e.parts[0].any) return { ...e.data, may: [{}], sure: null }; // only for what is left over
    const cond = condition({ ...stmt, set: null, neg: false, test: { elements: [e], vague: false } }, space);
    return { ...e.data, may: cond.may, sure: cond.sure };
  });
  if (stmt.rest) parts.push({ ...stmt.rest.data, may: [{}], sure: null });
  return parts;
}
