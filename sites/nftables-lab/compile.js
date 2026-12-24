// Turns the commands of a file into the tables, chains, sets and rules that nft would have after loading
// it, and refuses what nft refuses: wrong types, conflicting protocols, unknown names, wrong hooks.
// What the page cannot judge becomes a note, and the rules that depend on it an unknown result. Pure.
import { MAX4, MAX6, parse4, parse6, prefixRange } from "./addr.js?v=7b76a23bcf";
import { CHAIN_TYPES, L4_OF_WORD, MAX_DEPTH, PROTO_WORD, SELECTORS, SPOTS, TYPES } from "./names.js?v=7b76a23bcf";
import { MAX_ERRORS, parse } from "./parser.js?v=7b76a23bcf";

class Bad extends Error {}
class Unclear extends Error {}
const bad = (code, args, tok) => {
  throw Object.assign(new Bad(code), { code, args, tok });
};
const unclear = (reason, args, tok) => {
  throw Object.assign(new Unclear(reason), { reason, args, tok });
};
const maxOf = (type) => (TYPES[type].bits === 128 ? MAX6 : 2 ** TYPES[type].bits - 1);
export const l4Name = (n) => PROTO_WORD[n] ?? String(n);
const netName = (n) => (n === 4 ? "ip" : "ip6");
/** What a variable stands for. "lost": it is defined in a file that the page cannot read. */
const deep = (node) => {
  let at = node;
  while (at?.k === "var") at = at.node;
  if (at?.k === "lost") unclear("elsewhere", { name: `$${at.name}`.slice(0, 60) }, at.tok);
  return at;
};
const closest = (word, words) => {
  const lower = String(word).toLowerCase();
  return words.find((w) => w === lower) ?? words.find((w) => w.startsWith(lower) || lower.startsWith(w)) ?? words.find((w) => w.length > 3 && (w.includes(lower.slice(0, 4)) || lower.includes(w.slice(0, 4)))) ?? "";
};

// --- Constants -------------------------------------------------------------------------------------------------
/** One constant of a type as a number (IPv6 as BigInt). Throws Bad (nft refuses) or Unclear (the page cannot tell). */
function constant(input, type, tok = input.tok) {
  const node = deep(input);
  const info = TYPES[type];
  const show = () => String(node.v ?? "").slice(0, 60);
  if (node.k === "negative" || node.k === "any") bad("value", { got: node.k === "any" ? "*" : "-", type, hint: "" }, tok);
  if (node.k === "op") {
    if (info.bits === 128 || info.text) unclear("expression", {}, tok);
    const a = constant(node.a, type, tok);
    const b = constant(node.b, type, tok);
    if (node.op === "<<" || node.op === ">>") unclear("expression", {}, tok);
    return (node.op === "&" ? a & b : node.op === "|" ? a | b : a ^ b) >>> 0;
  }
  if (node.k === "num" || (node.k === "quoted" && /^\d+$/.test(node.v))) {
    // 022 is octal for nft, which hardly anybody means; 0x16 is fine.
    if (/^0\d/.test(node.v)) unclear("leadingZero", { got: show() }, tok);
    if (info.fam) unclear("addressNumber", { got: show() }, tok);
    const n = Number(node.v);
    if (n > maxOf(type)) bad("tooBig", { got: show(), max: String(maxOf(type)) }, tok);
    return n;
  }
  if (node.k === "ip4") {
    if (info.fam === 6) bad("addressFamily", { got: show(), want: "IPv6" }, tok);
    if (!info.fam) bad("value", { got: show(), type, hint: "" }, tok);
    if (/(^|\.)0\d/.test(node.v)) unclear("leadingZero", { got: show() }, tok);
    return parse4(node.v) ?? bad("address", { got: show() }, tok);
  }
  if (node.k === "ip6") {
    if (info.fam === 4) bad("addressFamily", { got: show(), want: "IPv4" }, tok);
    if (!info.fam) bad("value", { got: show(), type, hint: "" }, tok);
    if (/(^|[.:])0\d*\./.test(node.v) && /(^|[.:])0\d/.test(node.v.slice(node.v.lastIndexOf(":")))) unclear("leadingZero", { got: show() }, tok);
    return parse6(node.v) ?? bad("address", { got: show() }, tok);
  }
  if (node.k === "sym" || node.k === "quoted") {
    if (info.fam) {
      if (node.k === "quoted" && info.fam === 4 && parse4(node.v) !== null) return parse4(node.v);
      if (node.k === "quoted" && info.fam === 6 && parse6(node.v) !== null) return parse6(node.v);
      return unclear("hostname", { got: show() }, tok);
    }
    if (node.k === "quoted" && /^0x[0-9a-f]+$/i.test(node.v)) return Number(node.v);
    if (info.names && node.v in info.names) return info.names[node.v];
    if (info.fold && node.v.toLowerCase() in info.names) unclear("protocol", { got: show() }, tok);
    if (info.open) unclear(info.open, { got: show() }, tok); // looked up in /etc/services or /etc/protocols on the server
    return bad("value", { got: show(), type, hint: closest(node.v, Object.keys(info.names ?? {})), list: Object.keys(info.names ?? {}).slice(0, 14).join(", ") }, tok);
  }
  return bad("value", { got: show(), type, hint: "" }, tok);
}

// Words that nft reads as a protocol or as a yes or no, never as the name of an interface.
const NOT_NAMES = new Set("ah comp dccp esp exists gre icmp icmpv6 igmp missing redirect sctp tcp udp udplite".split(" "));
function interfaceName(input, type, tok = input.tok, inSet = false) {
  const node = deep(input);
  if (node.k === "sym" && NOT_NAMES.has(node.v)) {
    // In a set nft 1.0.9 takes "tcp" and stores the number 6, which no interface is called.
    if (inSet) unclear("nameWord", { word: node.v }, tok);
    bad("textWord", { word: node.v }, tok);
  }
  if (!["sym", "quoted", "wild", "num"].includes(node.k)) {
    if (node.k === "op" || node.k === "range" || node.k === "prefix") unclear("expression", {}, tok);
    bad("value", { got: String(node.v ?? "").slice(0, 40), type, hint: "" }, tok);
  }
  let name = node.v;
  let wild = node.k === "wild";
  if (node.k === "quoted" && name.endsWith("*")) {
    if (name.endsWith("\\*")) unclear("expression", {}, tok);
    wild = true;
    name = name.slice(0, -1);
  }
  if (TYPES[type].index) {
    if (wild) bad("ifWild", {}, tok);
    if (/^\d+$/.test(name)) unclear("ifNumber", { got: name.slice(0, 40) }, tok);
  }
  if (name === "") bad(wild ? "ifStar" : "ifEmpty", {}, tok);
  if (name.length > (wild ? 14 : 15)) bad("ifLong", { got: name.slice(0, 40) }, tok);
  return { name, wild };
}

/** One element part of a type: { lo, hi } or { name, wild }. */
function part(input, type, inSet = false) {
  const node = deep(input);
  const { tok } = input;
  if (node.k === "set" || node.k === "list" || node.k === "concat") bad("unexpectedList", {}, tok);
  if (node.k === "any" && TYPES[type].text) return { name: "", wild: true, any: true };
  if (TYPES[type].text) return interfaceName(node, type, tok, inSet);
  if (node.k === "any") return { lo: TYPES[type].bits === 128 ? 0n : 0, hi: maxOf(type), any: true };
  if (node.k === "prefix") {
    const { fam, bits } = TYPES[type];
    if (!fam) unclear("expression", {}, tok);
    const from = deep(node.from);
    if (from.k === "num") unclear("addressNumber", { got: from.v }, tok);
    const value = constant(node.from, type);
    if (node.len > bits) bad("prefix", { got: node.len, max: bits }, node.lenTok);
    const [lo, hi] = prefixRange(fam, value, node.len);
    return { lo, hi };
  }
  if (node.k === "range") {
    if (TYPES[type].mask) unclear("expression", {}, tok);
    const lo = constant(node.from, type);
    const hi = constant(node.to, type);
    if (lo > hi) bad("rangeOrder", {}, tok);
    return { lo, hi, range: lo !== hi };
  }
  try {
    const v = constant(node, type, tok);
    return { lo: v, hi: v };
  } catch (error) {
    // The same slip of nft 1.0.9 as in interfaceName(): any type of set takes "tcp" for 6.
    if (inSet && error instanceof Bad && node.k === "sym" && NOT_NAMES.has(node.v)) unclear("nameWord", { word: node.v }, tok);
    throw error;
  }
}
const isRange = (p) => p.wild === true || (p.lo !== undefined && p.lo !== p.hi);
const samePart = (a, b) => (a.name !== undefined ? a.name === b.name && a.wild === b.wild : a.lo === b.lo && a.hi === b.hi);
const touches = (a, b) => {
  if (a.name === undefined) return a.lo <= b.hi && b.lo <= a.hi;
  if (a.wild && b.wild) return a.name.startsWith(b.name) || b.name.startsWith(a.name);
  if (a.wild) return b.name.startsWith(a.name);
  return b.wild ? a.name.startsWith(b.name) : a.name === b.name;
};

// --- Sets --------------------------------------------------------------------------------------------------------------
/** The elements of "{ … }" (nested sets and variables unfolded). */
function* items(node, tok = node.tok) {
  const set = deep(node);
  if (set.k !== "set") {
    yield { key: node, data: null, tok };
    return;
  }
  for (const item of set.items) {
    const key = deep(item.key);
    if (key.k === "set") yield* items(key, item.tok);
    else yield item;
  }
}
/** Reads elements into { elements: [{ parts, data, tok }], vague: is there one the page cannot read }. */
function readElements(node, types, { map, data, rule, notes, named = false }) {
  const elements = [];
  const extra = []; // verdicts of elements whose key the page cannot read
  let vague = false;
  let anything = false; // is there a verdict that the page cannot read?
  for (const item of items(node)) {
    if (map && !item.data) bad("mapNoData", {}, item.tok);
    if (!map && item.data) bad("dataInSet", {}, item.tok);
    if (!named && (item.timeout || item.expires)) bad("timeoutHere", {}, item.tok);
    try {
      const key = deep(item.key);
      const nodes = key.k === "concat" ? key.parts : [item.key];
      if (key.k === "any" && types.length > 1) {
        elements.push({ parts: types.map((type) => part(key, type)), data: map ? rule(item.data, data) : null, tok: item.tok });
        continue;
      }
      if (nodes.length !== types.length) bad("concatSize", { got: nodes.length, want: types.length }, item.tok);
      const element = { parts: nodes.map((n, i) => part(n, types[i], true)), data: null, tok: item.tok, timeout: item.timeout, expires: item.expires, counter: item.counter };
      if (map) element.data = rule(item.data, data);
      elements.push(element);
    } catch (error) {
      if (!(error instanceof Unclear)) throw error;
      notes(error);
      vague = true;
      if (!map || item.data?.op !== "verdict") continue;
      try {
        extra.push(rule(item.data, data)); // the chain name must still exist
      } catch (again) {
        if (!(again instanceof Unclear)) throw again;
        anything = true;
      }
    }
  }
  return { elements, vague, extra, anything };
}

/** A lookup table over elements. find(values) → the element, null, or undefined ("cannot tell"). */
export class Lookup {
  constructor(elements, vague = false) {
    this.elements = elements;
    this.vague = vague;
    // "*" is used only when nothing else fits.
    this.rest = elements.find((e) => e.parts.every((p) => p.any)) ?? null;
    this.named = this.rest ? elements.filter((e) => !e.parts.every((p) => p.any)) : elements;
    const plain = this.named.length > 0 && this.named.every((e) => e.parts.length === 1 && e.parts[0].lo !== undefined);
    if (!plain) return;
    // Sorted by start, with the highest end so far, so that overlapping ranges are found too.
    this.sorted = this.named.map((e) => ({ lo: e.parts[0].lo, hi: e.parts[0].hi, e })).sort((a, b) => (a.lo < b.lo ? -1 : a.lo > b.lo ? 1 : 0));
    let top = null;
    for (const item of this.sorted) {
      top = top === null || item.hi > top ? item.hi : top;
      item.top = top;
    }
  }
  find(values) {
    const found = this.look(values);
    return found === null ? this.rest : found;
  }
  look(values) {
    if (values.includes(undefined)) {
      // Without some of the values: no, if the others already fit no element.
      const may = this.vague || (values.length === 1 ? this.named.length > 0 : this.named.some((e) => e.parts.every((p, i) => values[i] === undefined || partHas(p, values[i]))));
      return may ? undefined : null;
    }
    if (this.sorted) {
      const [v] = values;
      let lo = 0;
      let hi = this.sorted.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (this.sorted[mid].lo <= v) lo = mid + 1;
        else hi = mid;
      }
      for (let k = lo - 1; k >= 0 && this.sorted[k].top >= v; k -= 1) if (this.sorted[k].hi >= v) return this.sorted[k].e;
      return this.vague ? undefined : null;
    }
    const found = this.named.find((e) => e.parts.every((p, i) => partHas(p, values[i])));
    return found ?? (this.vague ? undefined : null);
  }
}
/** A set where some elements may have timed out and others not: all has them, left does not. */
class Fading {
  constructor(all, left) {
    this.all = all;
    this.left = left;
    this.elements = all.elements;
    this.sorted = all.sorted;
  }
  find(values) {
    const now = this.all.find(values);
    const then = this.left.find(values);
    if (now === then) return now;
    return now && then && !now.data ? then : undefined;
  }
}
export function partHas(p, value) {
  if (p.name === undefined) return p.lo <= value && value <= p.hi;
  return p.wild ? value.startsWith(p.name) : value === p.name;
}

/** Overlapping elements: the first pair that is not identical, or null. Only for sorted, single-part elements. */
function overlap(elements) {
  const sorted = elements.map((e) => ({ e, p: e.parts[0] }));
  if (sorted.length && sorted[0].p.name !== undefined) {
    const wild = sorted.filter((x) => x.p.wild);
    for (const w of wild) for (const x of sorted) if (x !== w && !samePart(w.p, x.p) && touches(w.p, x.p)) return [w.e, x.e];
    return null;
  }
  sorted.sort((a, b) => (a.p.lo < b.p.lo ? -1 : a.p.lo > b.p.lo ? 1 : a.p.hi < b.p.hi ? -1 : 1));
  let widest = null;
  for (const x of sorted) {
    if (widest && x.p.lo <= widest.p.hi && !samePart(x.p, widest.p)) return [widest.e, x.e];
    if (!widest || x.p.hi > widest.p.hi) widest = x;
  }
  return null;
}
/** Concatenated ranges that share some values. The kernel refuses some of these sets, depending on the order. */
function overlapsConcat(elements) {
  if (!elements.some((e) => e.parts.some(isRange))) return false;
  if (elements.length > 400) return true; // not worth the time: say "cannot tell"
  return elements.some((e, i) => elements.slice(0, i).some((f) => elementKey(e) !== elementKey(f) && e.parts.every((p, k) => touches(p, f.parts[k]))));
}
const partKey = (p) => (p.name !== undefined ? `${p.name}${p.wild ? "*" : ""}` : `${p.lo}-${p.hi}`);
const elementKey = (e) => e.parts.map(partKey).join(".");

/** Where the field of a "!=" with one plain value stands in the packet, or nothing. */
function spotOf(stmt) {
  if (stmt.op !== "match" || stmt.rel !== "!=" || stmt.set !== undefined || stmt.maskList || stmt.parts.length !== 1 || stmt.parts[0].ops.length) return null;
  if (["set", "range", "prefix", "concat"].includes(stmt.value?.k)) return null;
  return SPOTS[stmt.parts[0].key ?? stmt.parts[0].known] ?? null;
}
// --- The file ----------------------------------------------------------------------------------------------------------------
class Compiler {
  constructor(source) {
    const parsed = parse(source);
    this.commands = parsed.commands;
    this.errors = [...parsed.errors];
    this.notes = parsed.unsure.map((u) => ({ kind: "version", ...u }));
    this.taint = []; // reasons why no verdict at all can be trusted
    this.tables = new Map();
    this.needs = []; // tables that must already be on the server
    this.defines = parsed.defines;
    this.interfaces = new Map(); // names that must exist when the file is loaded (iif, oif)
    this.flushes = [];
    this.ruleId = 0;
    this.stopped = parsed.stopped;
    this.now = 0; // the number of the command that is being read
    this.includes = []; // the numbers of the commands that read another file
  }
  report({ code, args, tok }) {
    if (this.errors.length < MAX_ERRORS) this.errors.push({ code, args, line: tok?.line ?? 1, col: tok?.col ?? 1, end: tok && tok.e !== undefined ? tok.col + Math.max(1, Math.min(200, tok.e - tok.s)) : null });
  }
  note(kind, reason, args, at) {
    if (this.notes.length < 400) this.notes.push({ kind, reason, args, line: at?.line ?? 1, col: at?.col ?? 1 });
  }
  guard(action, tok, spare = null) {
    try {
      return action();
    } catch (error) {
      if (!(error instanceof Bad)) throw error;
      if (spare) {
        spare();
        return null;
      }
      error.tok ??= tok;
      this.report(error);
      return null;
    }
  }

  table(fam, name, at, make = true) {
    const key = `${fam} ${name}`;
    let table = this.tables.get(key);
    if (!table && make) {
      // fresh: whatever the server has in a table of this name is gone when this one is made.
      const fresh = at.create === true || this.flushes.some((f) => !f.fam || f.fam === fam) || Boolean(this.cleared?.has(key));
      table = { fam, name, line: at.line, col: at.col, dormant: false, chains: new Map(), sets: new Map(), objects: new Map(), fresh, includes: [] };
      this.tables.set(key, table);
    }
    return table ?? null;
  }
  /** Can a name that the file does not have come from a file read before command number at, or from the server? */
  elsewhere(table, at) {
    if (this.includes.some((n) => n < at) || table.includes.some((n) => n <= at)) return "elsewhere";
    return table.fresh ? null : "onServer";
  }
  /**
   * A chain, a set or an object by name, as command number at sees it: nft goes through the file from the top,
   * so what a later block adds is not there yet. An unknown name is only a mistake if it cannot come from elsewhere.
   */
  find(table, kind, name, at, code, args, tok) {
    const found = table[kind].get(name);
    if (found && found.at <= at) return found;
    const from = this.elsewhere(table, at);
    if (from) unclear(from, { name: String(args.name).slice(0, 60), hint: args.hint ?? "" }, tok);
    return bad(code, args, tok);
  }
  chain(table, chain) {
    let known = table.chains.get(chain.name);
    if (!known) {
      known = { name: chain.name, table, line: chain.line, col: chain.col, base: null, policy: null, lost: null, rules: [], used: false, order: 0, at: this.now };
      table.chains.set(chain.name, known);
    } else if (chain.base && !known.base) {
      if (this.elsewhere(table, this.now)) unclear("onServerChain", { name: chain.name.slice(0, 60) }, chain);
      bad("chainNowBase", { name: chain.name }, chain);
    }
    if (chain.base) {
      if (chain.base.odd) unclear("hookTwice", {}, chain.base);
      this.checkBase(table, chain.base);
      if (known.base && (known.base.hook !== chain.base.hook || known.base.type !== chain.base.type || known.base.priority !== chain.base.priority)) bad("chainOtherBase", { name: chain.name, line: known.base.line }, chain.base);
      if (!known.base) {
        known.base = chain.base;
        if (table.turned) this.note("load", "dormantTurn", {}, chain.base);
        this.order = (this.order ?? 0) + 1;
        known.order = this.order;
      }
    }
    if (chain.policy) {
      if (!known.base && !chain.lost) {
        if (this.elsewhere(table, this.now)) unclear("onServerChain", { name: chain.name.slice(0, 60) }, chain.policy);
        bad("policyNoHook", {}, chain.policy);
      }
      known.policy = chain.policy;
      if (chain.policy.value === null) this.note("rule", chain.policy.reason, chain.policy.args, chain.policy);
    }
    if (chain.lost) {
      known.lost = chain.lost;
      this.note("chain", chain.lost.reason, chain.lost.args, chain.lost);
      this.taint.push({ reason: "chain", line: chain.lost.line });
    }
    return known;
  }
  checkBase(table, base) {
    const at = { ...base.prioTok };
    if (!["ip", "ip6", "inet"].includes(table.fam)) return;
    if (!CHAIN_TYPES[base.type].includes(base.hook)) {
      if (base.hook === "ingress" || base.hook === "egress") unclear("hook", { word: base.hook }, base);
      bad("typeHook", { type: base.type, hook: base.hook, list: CHAIN_TYPES[base.type].join(", ") }, base);
    }
    const { prioName, hook, type, priority } = base;
    if (prioName === "out") bad("prioHook", { name: prioName, hook }, at);
    if (prioName === "dstnat" && (hook !== "prerouting" && hook !== "output")) bad("prioHook", { name: prioName, hook }, at);
    if (prioName === "srcnat" && (hook !== "postrouting" && hook !== "input")) bad("prioHook", { name: prioName, hook }, at);
    // nft 1.0.2 knows "dstnat" only in prerouting and "srcnat" only in postrouting.
    if ((prioName === "dstnat" && hook === "output") || (prioName === "srcnat" && hook === "input")) this.note("version", "prioVersion", { name: prioName, hook }, at);
    if (type === "nat" && priority <= -200) bad("natPriority", {}, at);
  }

  run() {
    for (const [i, command] of this.commands.entries()) {
      if (this.errors.length >= MAX_ERRORS) break;
      this.now = i;
      try {
        this.guard(() => this.command(command), command);
      } catch (error) {
        if (!(error instanceof Unclear)) throw error;
        this.note("file", error.reason, error.args, error.tok ?? command);
        this.taint.push({ reason: "command", line: command.line });
      }
    }
    // Everything has a name now: sets first, then the rules that use them.
    for (const table of this.tables.values()) {
      for (const set of table.sets.values()) this.guard(() => this.finishSet(table, set), set, set.loose && (() => {
        this.note("set", "looseVariable", {}, set);
        set.lookup = new Lookup([], true);
      }));
    }
    for (const table of this.tables.values()) for (const chain of table.chains.values()) this.finishChain(table, chain);
    if (this.errors.length === 0) this.checkGraph();
    if (this.stopped && !this.taint.some((t) => t.reason === this.stopped.reason)) {
      this.note("file", this.stopped.reason, this.stopped.args, this.stopped);
      this.taint.push({ reason: this.stopped.reason, line: this.stopped.line });
    }
    return this.result();
  }

  command(c) {
    switch (c.cmd) {
      case "none":
        return;
      case "unknown":
        this.note("file", c.reason, c.args, c);
        this.taint.push({ reason: c.reason, line: c.line });
        if (c.reason === "include") this.includes.push(this.now);
        return;
      case "flushRuleset":
        this.flushes.push({ line: c.line, fam: c.fam });
        for (const [key, table] of this.tables) if (!c.fam || table.fam === c.fam) this.tables.delete(key);
        return;
      case "flushTable": {
        const table = this.table(c.fam, c.name, c, false);
        if (!table) this.needs.push({ fam: c.fam, name: c.name, line: c.line, word: "flush table" });
        else {
          for (const chain of table.chains.values()) chain.rules = [];
          table.emptied = true;
        }
        return;
      }
      case "deleteTable": {
        const table = this.table(c.fam, c.name, c, false);
        if (!table && c.must) this.needs.push({ fam: c.fam, name: c.name, line: c.line, word: "delete table" });
        if (!c.must) this.note("version", "destroy", {}, c);
        this.tables.delete(`${c.fam} ${c.name}`);
        this.cleared = (this.cleared ?? new Set()).add(`${c.fam} ${c.name}`);
        return;
      }
      case "table": {
        if (c.create && this.table(c.fam, c.name, c, false)) bad("exists", { what: "table", name: c.name }, c);
        const before = this.table(c.fam, c.name, c, false)?.dormant;
        const table = this.table(c.fam, c.name, c);
        // Every block says anew whether the table sleeps.
        table.dormant = c.items.some((item) => item.kind === "dormant");
        if (before !== undefined && before !== table.dormant) {
          if (table.turned) this.note("load", "dormantTurn", {}, c);
          table.turned = true;
        }
        for (const item of c.items) this.guard(() => this.item(table, item), item);
        return;
      }
      case "chain": {
        const table = this.needTable(c);
        if (c.create && table.chains.has(c.name)) bad("exists", { what: "chain", name: c.name }, c);
        this.addChain(table, c.chain);
        return;
      }
      case "set":
        this.addSet(this.needTable(c), c.set);
        return;
      case "element": {
        const table = this.needTable(c);
        const set = this.find(table, "sets", c.name, this.now, "noSet", { name: c.name.slice(0, 60) }, c);
        set.nodes.push(c.node);
        this.addNames(set, c.names);
        c.node.at = this.now;
        return;
      }
      case "rule": {
        const table = this.needTable(c);
        const chain = this.find(table, "chains", c.chain, this.now, "noChain", { name: c.chain.slice(0, 60), hint: closest(c.chain, [...table.chains.keys()]) }, c);
        c.rule.at = this.now;
        if (c.first) chain.rules.unshift(c.rule);
        else chain.rules.push(c.rule);
        return;
      }
      default:
    }
  }
  needTable(c) {
    return this.table(c.fam, c.table, c, false) ?? unclear("otherTable", { name: `${c.fam} ${c.table}` }, c);
  }
  item(table, item) {
    if (item.cmd === "unknown") {
      this.note("file", item.reason, item.args, item);
      this.taint.push({ reason: item.reason, line: item.line });
      if (item.reason === "include") table.includes.push(this.now);
    } else if (item.kind === "chain") {
      try {
        this.addChain(table, item.chain);
      } catch (error) {
        if (!(error instanceof Unclear)) throw error;
        this.note("chain", error.reason, error.args, error.tok ?? item);
        this.taint.push({ reason: "chain", line: item.line });
      }
    } else if (item.kind === "set") this.addSet(table, item.set);
    else if (item.kind === "object") {
      if (!table.objects.has(`${item.type} ${item.name}`)) table.objects.set(`${item.type} ${item.name}`, { ...item, at: this.now });
      if (item.type !== "counter") this.note("load", "objectBody", { word: `${item.type} ${item.name}`.slice(0, 60) }, item);
    }
  }
  /** A counter or a helper with a name has to be in the table. */
  needObject(stmt, { table, at }) {
    if (stmt.object !== undefined) this.find(table, "objects", `${stmt.objectType ?? "counter"} ${stmt.object}`, at, "noObject", { name: stmt.object.slice(0, 60) }, stmt.objectTok);
  }
  addChain(table, chain) {
    const known = this.chain(table, chain);
    for (const rule of chain.rules) {
      rule.at = this.now;
      if (rule.stmts[0]?.reason === "include") this.included(table, rule.line);
      known.rules.push(rule);
    }
  }
  /** A file in the middle of a block can hold anything: nft lets it close the block and begin others. */
  included(table, line) {
    table.includes.push(this.now);
    this.taint.push({ reason: "include", line });
  }
  addSet(table, set) {
    if (set.beyond?.args.word === "include") this.included(table, set.beyond.line);
    const known = table.sets.get(set.name);
    if (set.node) set.node.at = this.now;
    if (!known) {
      table.sets.set(set.name, { ...set, table, nodes: set.node ? [set.node] : [], used: false, touched: false, lookup: null, at: this.now });
      return;
    }
    if (known.map !== set.map || String(known.types) !== String(set.types) || String(known.data) !== String(set.data)) bad("setAgain", { name: set.name, line: known.line }, set);
    this.addNames(known, set.names);
    if (["interval", "dynamic", "constant", "timeout", "every"].some((flag) => known[flag] !== set[flag])) unclear("setAgain", { name: set.name }, set);
    if (set.node) known.nodes.push(set.node);
  }

  addNames(set, names) {
    for (const kind of Object.keys(names)) for (const name of names[kind]) set.names[kind].add(name);
  }

  finishSet(table, set) {
    const what = set.map ? "map" : "set";
    set.calls = [...set.names.chains].map((name) => table.chains.get(name)).filter((chain) => chain && !chain.base);
    for (const chain of set.calls) chain.used = true;
    if (set.beyond) this.note("set", set.beyond.reason, set.beyond.args, set.beyond);
    if (!set.types) {
      if (set.beyond) {
        set.lookup = new Lookup([], true);
        return;
      }
      bad("setNoType", { what, name: set.name }, set);
    }
    if (set.map && !set.data && !set.beyond) bad("mapNoType", { name: set.name }, set);
    if (set.autoMerge && !set.interval) bad("mergeInterval", { name: set.name }, set);
    if (!set.beyond && set.constant && set.timeout) bad("constantTimeout", { name: set.name }, set);
    if (!set.beyond && set.gc && !set.timeout) bad("gcTimeout", { name: set.name }, set);
    if (set.map && set.gc) this.note("version", "gcMap", {}, set);
    set.vague = Boolean(set.beyond);
    set.extra = [];
    const known = set.types.every((t) => t !== null) && (!set.map || (set.data ?? [null]).every((t) => t !== null));
    if (!known) {
      this.note("set", "setType", { name: set.name }, set);
      set.lookup = new Lookup([], true);
      set.vague = true;
      return;
    }
    if (set.map && set.data.length > 1) set.vague = true;
    const elements = [];
    for (const node of set.nodes) {
      const { at } = node;
      let read;
      try {
        if (deep(node).k !== "set") bad("notASet", { name: set.name }, node.tok);
        read = readElements(node, set.types, {
          map: set.map,
          named: true,
          data: set.data,
          rule: (data, types) => this.data(table, data, types, at),
          notes: (u) => this.note("set", u.reason, u.args, u.tok ?? set),
        });
      } catch (error) {
        if (!(error instanceof Unclear)) throw error;
        this.note("set", error.reason, error.args, error.tok ?? set);
        set.vague = true;
        set.anything = true;
        continue;
      }
      if (read.vague) set.vague = true;
      if (read.anything) set.anything = true;
      set.extra.push(...read.extra);
      this.wantInterfaces(set.types, read.elements);
      elements.push(...read.elements);
    }
    this.checkElements(set, elements);
    set.elements = elements;
    set.lookup = new Lookup(elements, set.vague);
    set.timed = this.timed(set, elements);
  }
  /**
   * The elements that end by themselves: null, or { first: seconds until the first of them does, gone: the table when
   * they all have, either: when some may have, sure: do they }. Of two that are the same nobody knows which one wins.
   */
  timed(set, elements) {
    const lasts = (e) => e.expires || e.timeout || set.every;
    const ending = elements.filter(lasts);
    if (!ending.length) return null;
    const keys = new Set(ending.map(elementKey));
    const left = elements.filter((e) => !set.autoMerge && !keys.has(elementKey(e)));
    const gone = new Lookup(left, set.vague);
    const either = new Fading(set.lookup, gone);
    const sure = left.length + ending.length === elements.length;
    return { first: ending.reduce((n, e) => Math.min(n, lasts(e)), Infinity), sure, gone: sure ? gone : either, either };
  }
  checkElements(set, elements) {
    const byKey = new Map();
    for (const e of elements) {
      if (!set.interval && e.parts.some((p) => isRange(p) && !p.any)) bad("needsInterval", { name: set.name }, e.tok);
      if (e.timeout && !set.timeout) bad("needsTimeout", { name: set.name }, e.tok);
      if (e.expires > (e.timeout || set.every)) bad("expires", {}, e.tok);
      if (e.counter && !set.counter) this.note("load", "elementCounter", {}, e.tok);
      const key = elementKey(e);
      const before = byKey.get(key);
      if (before && set.map && dataKey(before.data) !== dataKey(e.data)) bad("mapTwice", { line: before.tok.line }, e.tok);
      byKey.set(key, e);
    }
    if (set.interval && elements.length > 1) {
      if (set.types.length === 1) {
        const pair = overlap(elements.filter((e) => !e.parts[0].any));
        if (pair && (!set.autoMerge || set.map)) bad("overlap", { name: set.name, line: pair[0].tok.line }, pair[1].tok);
      } else if (overlapsConcat(elements)) {
        this.note("load", "overlapConcat", { name: set.name }, set);
        if (set.map) set.vague = true;
      }
    }
    if (set.size !== null && byKey.size > set.size) {
      if (set.interval) this.note("load", "setSize", { name: set.name }, set);
      else bad("setSize", { name: set.name, n: byKey.size, size: set.size }, set);
    }
  }
  /** The value side of a map: a verdict or a constant. */
  data(table, data, types, at) {
    if (types[0] === "verdict") {
      if (data.op !== "verdict") bad("mapVerdict", {}, data.tok);
      return this.verdict(table, data, at);
    }
    if (data.op === "verdict") bad("mapNotVerdict", {}, data.tok);
    if (types.length > 1) return { values: null };
    return { values: [part(data, types[0], true)] };
  }
  verdict(table, v, at) {
    if (v.chain === undefined) return { op: "verdict", verdict: v.verdict };
    const chain = this.find(table, "chains", v.chain, at, "noChain", { name: v.chain.slice(0, 60), hint: closest(v.chain, [...table.chains.keys()]) }, v.chainTok ?? v.tok);
    if (chain.base) bad("jumpToBase", { name: v.chain, line: chain.line }, v.chainTok ?? v.tok);
    chain.used = true;
    return { op: "verdict", verdict: v.verdict, chain };
  }

  finishChain(table, chain) {
    const rules = [];
    for (const rule of chain.rules) {
      this.ruleId += 1;
      const done = { id: this.ruleId, line: rule.line, col: rule.col, endLine: rule.endLine, text: rule.text, comment: rule.comment, chain, stmts: [] };
      this.guard(() => this.rule(table, rule, done), { line: rule.line, col: rule.col }, rule.loose && (() => {
        // The value that is wrong may have been changed by the included file.
        const calls = [...rule.names.chains].map((name) => table.chains.get(name)).filter((c) => c && !c.base);
        done.stmts = [{ op: "opaque", reason: "looseVariable", args: {}, word: "", line: rule.line, calls, changes: [...table.sets.values()].filter((set) => rule.names.changed.has(set.name)) }];
        this.note("rule", "looseVariable", {}, rule);
      }));
      rules.push(done);
      if (this.errors.length >= MAX_ERRORS) break;
    }
    chain.rules = rules;
  }

  // --- Rules --------------------------------------------------------------------------------------------------------------------
  rule(table, rule, done) {
    const ctx = { net: table.fam === "ip" ? [4] : table.fam === "ip6" ? [6] : [], l4: [], table, fixed: table.fam === "ip" || table.fam === "ip6", at: rule.at };
    const other = !["ip", "ip6", "inet"].includes(table.fam);
    // What the rule names is used, also where the page does not know for what.
    const named = (list, all) => [...list].map((name) => all.get(name)).filter(Boolean);
    const sets = named(rule.names.sets, table.sets);
    const calls = [...new Set([...named(rule.names.chains, table.chains).filter((chain) => !chain.base), ...sets.flatMap((set) => set.calls)])];
    const changes = named(rule.names.changed, table.sets);
    for (const one of [...calls, ...sets]) one.used = true;
    for (const set of changes) set.touched = true;
    let lost = false;
    const spots = [];
    for (const stmt of rule.stmts) {
      const at = { line: stmt.line, col: stmt.col };
      if (other || lost) continue; // not computed; the parser has read it
      let compiled;
      try {
        compiled = this.statement(stmt, ctx);
      } catch (error) {
        if (!(error instanceof Unclear)) throw error;
        // A value the page cannot read: this match may hold or not. Anything else may do anything.
        const matching = ["match", "vmap", "limit", "dynset"].includes(stmt.op);
        compiled = { op: matching && stmt.op !== "vmap" ? "maybe" : "opaque", reason: error.reason, args: error.args, deps: ctx.pending ?? [] };
        this.note("rule", error.reason, error.args, error.tok ?? at);
      }
      ctx.pending = null;
      if (stmt.op === "opaque") {
        this.note("rule", stmt.reason, stmt.args, at);
        lost = true;
      }
      if (compiled.op === "opaque") Object.assign(compiled, { calls, changes });
      if (compiled.op === "maybe" && stmt.op === "dynset") compiled.changes = changes;
      done.stmts.push({ ...compiled, word: stmt.word ?? compiled.word ?? "", s: stmt.s, e: stmt.e, line: stmt.line });
      const spot = spotOf(stmt);
      if (spot) spots.push({ stmt: done.stmts.at(-1), head: spot[0], from: spot[1], to: spot[1] + spot[2] });
    }
    // nft 1.0.2 and 1.0.9 load "tcp sport != 22 tcp dport != 80" as "not both at once", 1.1.1 as "neither".
    spots.sort((a, b) => (a.head === b.head ? a.from - b.from : a.head < b.head ? -1 : 1));
    for (let i = 0; i < spots.length; ) {
      let end = i + 1;
      while (end < spots.length && spots[end].head === spots[i].head && [spots[end - 1].from, spots[end - 1].to].includes(spots[end].from)) end += 1;
      const group = spots.slice(i, end);
      if (group.at(-1).from !== group[0].from) {
        for (const one of group) one.stmt.joined = group.filter((x) => x !== one).map((x) => x.stmt);
        this.note("version", "joined", {}, rule);
      }
      i = end;
    }
  }

  statement(stmt, ctx) {
    switch (stmt.op) {
      case "opaque":
        return { op: "opaque", reason: stmt.reason, args: stmt.args };
      case "noop":
        this.needObject(stmt, ctx);
        if (stmt.l4) {
          // nft lets this stand after "udp dport 53" too, where it never does anything.
          if (ctx.l4.some((n) => n !== stmt.l4)) unclear("statement", { word: stmt.word }, stmt);
          return { op: "maybe", harmless: true, deps: [{ field: "proto", value: stmt.l4 }], rtmtu: true };
        }
        return { op: "noop" };
      case "maybe":
        this.needObject(stmt, ctx);
        return { op: "maybe", deps: [], harmless: true };
      case "limit":
        // holds: the largest packet that a limit in bytes ever has room for.
        return { op: "limit", over: stmt.over, rate: stmt.rate, unit: stmt.unit, scale: stmt.scale, burst: stmt.burst, holds: stmt.scale ? stmt.rate * stmt.scale + stmt.burst : Infinity };
      case "notrack":
        return { op: "notrack" };
      case "verdict":
        return this.verdict(ctx.table, stmt, ctx.at);
      case "reject":
        return this.reject(stmt, ctx);
      case "nat":
        return this.nat(stmt, ctx);
      case "setmark": {
        if (!stmt.source) return { op: "setmark", target: stmt.target, value: constant(stmt.value, "mark") };
        return { op: "setmark", target: stmt.target, source: SELECTORS[stmt.source.key].field, ops: this.ops(stmt.source, "mark") };
      }
      case "vmap":
        return this.vmap(stmt, ctx);
      case "dynset":
        return this.dynset(stmt, ctx);
      default:
        return this.match(stmt, ctx);
    }
  }

  // The protocol context of nft: which IP version and which transport protocol the rule has fixed so far.
  needNet(ctx, net, tok, soft = false) {
    if (ctx.net.length) {
      if (soft) return [];
      const other = ctx.net.find((n) => n !== net);
      if (other) bad(ctx.fixed ? "netTable" : "netConflict", { a: netName(other), b: netName(net), fam: ctx.table.fam }, tok);
      return [];
    }
    ctx.net = [net];
    return [{ field: "nfproto", value: net === 4 ? 2 : 10 }];
  }
  needL4(ctx, l4, tok) {
    const other = ctx.l4.find((n) => n !== l4);
    if (other !== undefined) bad("l4Conflict", { a: l4Name(other), b: l4Name(l4) }, tok);
    if (ctx.l4.length) return [];
    ctx.l4 = [l4];
    return [{ field: "proto", value: l4 }];
  }
  /** What must hold before the selector can be read. */
  deps(sel, ctx) {
    const info = sel.key ? SELECTORS[sel.key] : null;
    const first = sel.key ? sel.key.split(" ")[0] : sel.first;
    const deps = [];
    if (first === "ip" || first === "ip6") {
      deps.push(...this.needNet(ctx, first === "ip" ? 4 : 6, sel.tok));
      deps.push({ field: "nfproto", value: first === "ip" ? 2 : 10 });
    }
    const l4 = info?.l4 ?? L4_OF_WORD[first];
    if (l4) {
      if ((l4 === 1 || l4 === 58) && ctx.l4.length === 0) {
        if (ctx.fixed && ctx.net[0] !== (l4 === 1 ? 4 : 6)) deps.push({ field: "proto", value: l4 });
        else deps.push(...this.needNet(ctx, l4 === 1 ? 4 : 6, sel.tok, true));
      }
      this.needL4(ctx, l4, sel.tok);
      deps.push({ field: "proto", value: l4 });
    }
    if (sel.key === "meta nfproto" && ctx.fixed) bad("nfprotoTable", { fam: ctx.table.fam }, sel.tok);
    ctx.pending = deps;
    return deps;
  }
  ops(sel, type) {
    return sel.ops.map(({ op, node, tok }) => {
      if (TYPES[type].text || op === "<<" || op === ">>") unclear("expression", {}, tok);
      if (TYPES[type].bits === 128) {
        if (op !== "&") unclear("expression", {}, tok);
        return { op, value: constant(node, type, tok) };
      }
      return { op, value: constant(node, type, tok) };
    });
  }
  /** What an equality teaches the context: "meta l4proto tcp" makes tcp fixed for the rest of the rule. */
  learn(ctx, sel, elements) {
    const info = SELECTORS[sel.key];
    if (sel.ops.length) return;
    const values = elements.filter((e) => e.parts[0].lo === e.parts[0].hi).map((e) => e.parts[0].lo);
    if (info.l4key) for (const v of values) if (v in PROTO_WORD) ctx.l4.push(v);
    if (sel.key === "meta nfproto") for (const v of values) ctx.net.push(v === 2 ? 4 : 6);
  }

  match(stmt, ctx) {
    const known = stmt.parts.every((p) => p.key);
    const deps = [];
    for (const p of stmt.parts) deps.push(...this.deps(p, ctx));
    ctx.pending = deps;
    const word = stmt.word;
    if (!known) {
      this.note("rule", "selector", { word: stmt.parts.find((p) => !p.key).known }, stmt.tok);
      if (stmt.set !== undefined) this.useSet(ctx, stmt, stmt.parts.map(() => null));
      return { op: "maybe", deps, word };
    }
    const types = stmt.parts.map((p) => SELECTORS[p.key].type);
    const fields = stmt.parts.map((p, i) => ({ key: p.key, field: SELECTORS[p.key].field, type: types[i], ops: this.ops(p, types[i]) }));
    const base = { op: "match", deps, fields, word };
    if (stmt.set !== undefined) {
      if (!["", "==", "!="].includes(stmt.rel)) bad("relSet", { rel: stmt.rel }, stmt.relTok);
      const set = this.useSet(ctx, stmt, types);
      return { ...base, set, neg: stmt.rel === "!=" };
    }
    const value = deep(stmt.value);
    if (stmt.maskList) return this.maskMatch(stmt, base, types[0]);
    if (value.k === "set") {
      if (!["", "==", "!="].includes(stmt.rel)) bad("relSet", { rel: stmt.rel }, stmt.relTok);
      if (value.items.length === 0) bad("emptySet", {}, stmt.value.tok);
      const read = readElements(stmt.value, types, { map: false, notes: (u) => this.note("rule", u.reason, u.args, u.tok) });
      if (types.length > 1 && overlapsConcat(read.elements)) this.note("load", "overlapConcat", { name: "{ … }" }, stmt.value.tok);
      if (stmt.rel !== "!=" && stmt.parts.length === 1) this.learn(ctx, stmt.parts[0], read.elements);
      this.wantInterfaces(types, read.elements);
      return { ...base, test: new Lookup(read.elements, read.vague), neg: stmt.rel === "!=", many: true };
    }
    if (stmt.parts.length > 1 || value.k === "concat") {
      if (stmt.parts.length > 1 && value.k === "concat") bad("concatNoSet", {}, stmt.value.tok);
      bad("concatSize", { got: value.k === "concat" ? value.parts.length : 1, want: stmt.parts.length }, stmt.value.tok);
    }
    const [type] = types;
    const [sel] = stmt.parts;
    const info = TYPES[type];
    if (value.k === "list") {
      if (!info.mask) bad("listNoSet", {}, value.items[1].tok);
      const bits = value.items.reduce((sum, item) => sum | constant(item, type), 0);
      return this.bitMatch(stmt, base, bits);
    }
    if (info.mask && value.k !== "range" && value.k !== "prefix") return this.bitMatch(stmt, base, constant(stmt.value, type));
    if (stmt.rel === "!") {
      if (!info.mask) bad("relNot", {}, stmt.relTok);
      unclear("expression", {}, stmt.tok);
    }
    const p = part(stmt.value, type);
    if (p.any) bad("value", { got: "*", type, hint: "" }, stmt.value.tok);
    if (["<", ">", "<=", ">="].includes(stmt.rel)) {
      if (info.text) unclear("expression", {}, stmt.tok);
      if (isRange(p) || value.k === "range") bad("relRange", {}, stmt.relTok);
      const one = info.bits === 128 ? 1n : 1;
      const zero = info.bits === 128 ? 0n : 0;
      const range = { "<": [zero, p.lo - one], "<=": [zero, p.lo], ">": [p.lo + one, maxOf(type)], ">=": [p.lo, maxOf(type)] }[stmt.rel];
      return { ...base, test: new Lookup(range[0] > range[1] ? [] : [{ parts: [{ lo: range[0], hi: range[1] }] }]), neg: false };
    }
    const elements = [{ parts: [p] }];
    if (stmt.rel !== "!=") this.learn(ctx, sel, elements);
    this.wantInterfaces(types, [{ parts: [p], tok: stmt.value.tok }]);
    return { ...base, test: new Lookup(elements), neg: stmt.rel === "!=" };
  }
  bitMatch(stmt, base, bits) {
    const [field] = base.fields;
    const single = (v) => new Lookup([{ parts: [{ lo: v, hi: v }] }]);
    if (["<", ">", "<=", ">="].includes(stmt.rel)) {
      const max = maxOf(field.type);
      const [lo, hi] = { "<": [0, bits - 1], "<=": [0, bits], ">": [bits + 1, max], ">=": [bits, max] }[stmt.rel];
      return { ...base, test: new Lookup(lo > hi ? [] : [{ parts: [{ lo, hi }] }]), neg: false };
    }
    // Without an operator "a,b" means "any of these"; with == or != (or after a bit operation) the whole value is compared.
    if (stmt.rel === "" && field.ops.length === 0) return { ...base, fields: [{ ...field, ops: [{ op: "&", value: bits }] }], test: single(0), neg: true, bits, any: true };
    if (stmt.rel === "!") {
      if (field.ops.length) unclear("expression", {}, stmt.tok);
      return { ...base, fields: [{ ...field, ops: [{ op: "&", value: bits }] }], test: single(0), neg: false, bits, any: true };
    }
    return { ...base, test: single(bits), neg: stmt.rel === "!=", bits, exact: true };
  }
  maskMatch(stmt, base, type) {
    if (!TYPES[type].mask) bad("maskType", {}, stmt.maskList.tok);
    if (!["", "==", "!="].includes(stmt.rel) || base.fields[0].ops.length) unclear("expression", {}, stmt.tok);
    const sum = (node) => {
      const list = deep(node);
      if (list.k === "set") unclear("expression", {}, stmt.tok);
      return list.k === "list" ? list.items.reduce((all, item) => all | constant(item, type), 0) : constant(node, type);
    };
    const mask = sum(stmt.maskList);
    const bits = sum(stmt.value);
    return { ...base, fields: [{ ...base.fields[0], ops: [{ op: "&", value: mask }] }], test: new Lookup([{ parts: [{ lo: bits, hi: bits }] }]), neg: stmt.rel === "!=", mask, bits };
  }
  wantInterfaces(types, elements) {
    if (types.some((t) => t === "iface_index")) for (const e of elements) e.parts.forEach((p, i) => types[i] === "iface_index" && p.name && this.interfaces.set(p.name, e.tok?.line ?? 0));
  }

  useSet(ctx, stmt, types) {
    const set = this.find(ctx.table, "sets", stmt.set, ctx.at, "noSet", { name: stmt.set.slice(0, 60), hint: closest(stmt.set, [...ctx.table.sets.keys()]) }, stmt.setTok);
    set.used = true;
    this.sameTypes(types, set, stmt.setTok);
    return set;
  }
  sameTypes(types, set, tok) {
    if (!set.types) return;
    if (types.length !== set.types.length) bad("setTypes", { name: set.name, want: set.types.map((t) => t ?? "?").join(" . "), got: types.map((t) => t ?? "?").join(" . ") }, tok);
    if (types.some((t, i) => t !== null && set.types[i] !== null && t !== set.types[i])) bad("setTypes", { name: set.name, want: set.types.map((t) => t ?? "?").join(" . "), got: types.map((t) => t ?? "?").join(" . ") }, tok);
  }

  vmap(stmt, ctx) {
    const deps = [];
    for (const p of stmt.parts) deps.push(...this.deps(p, ctx));
    ctx.pending = deps;
    const known = stmt.parts.every((p) => p.key);
    const types = stmt.parts.map((p) => (p.key ? SELECTORS[p.key].type : null));
    if (!known) this.note("rule", "selector", { word: stmt.parts.find((p) => !p.key).known }, stmt.tok);
    const fields = known ? stmt.parts.map((p, i) => ({ key: p.key, field: SELECTORS[p.key].field, type: types[i], ops: this.ops(p, types[i]) })) : null;
    if (stmt.map.ref !== undefined) {
      const set = this.useSet(ctx, { set: stmt.map.ref, setTok: stmt.map.tok }, types);
      if (!set.map || (set.data && set.data[0] !== "verdict")) bad("notVerdictMap", { name: set.name }, stmt.map.tok);
      return { op: "vmap", deps, fields, set, word: stmt.word };
    }
    if (!known) {
      const chains = [...items(stmt.map)].filter((i) => i.data?.op === "verdict").map((i) => this.verdict(ctx.table, i.data, ctx.at));
      return { op: "vmap", deps, fields, test: new Lookup([], true), choices: chains, word: stmt.word };
    }
    const choices = [];
    const read = readElements(stmt.map, types, {
      map: true,
      data: ["verdict"],
      rule: (data) => {
        if (data.op !== "verdict") bad("mapVerdict", {}, data.tok);
        const v = this.verdict(ctx.table, data, ctx.at);
        choices.push(v);
        return v;
      },
      notes: (u) => this.note("rule", u.reason, u.args, u.tok),
    });
    if (read.anything) unclear("vmapUnknown", {}, stmt.tok);
    this.wantInterfaces(types, read.elements);
    if (types.length === 1) {
      const pair = overlap(read.elements.filter((e) => !e.parts[0].any));
      if (pair) bad("overlap", { name: "vmap", line: pair[0].tok.line }, pair[1].tok);
    }
    const byKey = new Map();
    for (const e of read.elements) {
      const before = byKey.get(elementKey(e));
      if (before && dataKey(before.data) !== dataKey(e.data)) bad("mapTwice", { line: before.tok.line }, e.tok);
      byKey.set(elementKey(e), e);
    }
    let vague = read.vague;
    if (types.length > 1 && overlapsConcat(read.elements)) {
      this.note("load", "overlapConcat", { name: "vmap" }, stmt.tok);
      vague = true;
    }
    this.wantInterfaces(types, read.elements);
    // "*" comes last: it is used only when nothing else fits.
    read.elements.sort((a, b) => Number(Boolean(a.parts[0].any)) - Number(Boolean(b.parts[0].any)));
    const plain = read.elements.filter((e) => !e.parts[0].any);
    return { op: "vmap", deps, fields, test: new Lookup(plain, vague), rest: read.elements.find((e) => e.parts[0].any) ?? null, choices, word: stmt.word };
  }

  dynset(stmt, ctx) {
    const deps = [];
    for (const p of stmt.parts) if (!p.constant) deps.push(...this.deps(p, ctx));
    ctx.pending = deps;
    const set = this.find(ctx.table, "sets", stmt.set, ctx.at, "noSet", { name: stmt.set.slice(0, 60), hint: closest(stmt.set, [...ctx.table.sets.keys()]) }, stmt.nameTok);
    set.used = true;
    set.touched = true;
    if (set.map) unclear("statement", { word: stmt.word }, stmt);
    this.sameTypes(stmt.parts.map((p) => (p.key ? SELECTORS[p.key].type : null)), set, stmt.nameTok);
    stmt.parts.forEach((p, i) => {
      if (!p.constant) return;
      try {
        if (!set.types?.[i] || !["num", "ip4", "ip6", "sym", "quoted"].includes(deep(p.constant).k)) throw new Unclear("expression");
        part(p.constant, set.types[i]);
      } catch (error) {
        if (!(error instanceof Bad || error instanceof Unclear)) throw error;
        unclear("expression", {}, p.tok);
      }
    });
    if (!set.dynamic && !set.timeout) this.note("load", "notDynamic", { name: set.name }, stmt.nameTok);
    if (set.interval) this.note("load", "dynamicInterval", { name: set.name }, stmt.nameTok);
    const inner = stmt.inner.map((s) => (s.op === "limit" ? this.statement(s, ctx) : { op: s.op === "maybe" ? "maybe" : "noop", deps: [] }));
    return { op: "dynset", deps, set, verb: stmt.verb, inner };
  }

  reject(stmt, ctx) {
    const deps = [];
    const at = stmt.codeTok ?? stmt.tok;
    if (stmt.with === "tcp") {
      const other = ctx.l4.find((n) => n !== 6);
      if (other !== undefined) bad("resetNoTcp", { got: l4Name(other) }, stmt.tok);
      deps.push({ field: "proto", value: 6 });
    } else if (stmt.with === "icmp" || stmt.with === "icmpv6") {
      const net = stmt.with === "icmp" ? 4 : 6;
      const other = ctx.net.find((n) => n !== net);
      if (other) bad(ctx.fixed ? "netTable" : "netConflict", { a: netName(other), b: stmt.with, fam: ctx.table.fam }, at);
      deps.push({ field: "nfproto", value: net === 4 ? 2 : 10 });
    } else if (stmt.with === "icmpx" && ctx.fixed) bad("icmpxTable", { fam: ctx.table.fam }, at);
    return { op: "reject", deps, with: stmt.with, code: stmt.code };
  }

  nat(stmt, ctx) {
    const { fam } = ctx.table;
    const nat = { op: "nat", kind: stmt.kind, deps: [], net: null, addr: null, port: null };
    const fixed = fam === "ip" ? 4 : fam === "ip6" ? 6 : null;
    if (stmt.fam) {
      if (fixed && fixed !== stmt.fam) bad("netTable", { a: netName(fixed), b: netName(stmt.fam), fam }, stmt.tok);
      const other = ctx.net.find((n) => n !== stmt.fam);
      if (other && stmt.addr) bad("netConflict", { a: netName(other), b: netName(stmt.fam), fam }, stmt.tok);
      nat.net = stmt.fam;
    } else nat.net = fixed;
    if (stmt.addr) {
      const node = deep(stmt.addr);
      const literal = deep(node.from ?? node);
      if (!["ip4", "ip6"].includes(literal.k)) unclear("natMap", {}, stmt.tok);
      if (!nat.net) {
        if (ctx.net.length === 1) [nat.net] = ctx.net;
        else bad("natFamily", { word: stmt.kind, fam: literal.k === "ip4" ? "ip" : "ip6" }, stmt.tok);
      }
      nat.addr = part(stmt.addr, nat.net === 4 ? "ipv4_addr" : "ipv6_addr");
    }
    if (stmt.port) {
      if (!ctx.l4.length) bad("natPort", { word: stmt.kind }, stmt.tok);
      nat.port = part(stmt.port, "inet_service");
    }
    return nat;
  }

  // --- The graph of chains ------------------------------------------------------------------------------------------------------------
  /** Loops, too deep nesting and statements in the wrong hook: the kernel refuses them, `nft -c` often does not. */
  checkGraph() {
    for (const table of this.tables.values()) {
      if (!["ip", "ip6", "inet"].includes(table.fam)) continue;
      const depth = new Map(); // chain → the longest way down from it
      const down = (chain, path) => {
        if (path.has(chain)) return Infinity;
        if (depth.has(chain)) return depth.get(chain);
        path.add(chain);
        let most = 0;
        for (const { chain: next } of targets(chain)) {
          most = Math.max(most, 1 + down(next, path));
          if (most === Infinity) break; // one loop is enough; looking for them all could take for ever
        }
        path.delete(chain);
        if (most !== Infinity) depth.set(chain, most);
        return most;
      };
      for (const base of table.chains.values()) {
        if (!base.base) continue;
        const n = down(base, new Set());
        if (n === Infinity) {
          const line = loopLine(base);
          this.report({ code: "loop", args: { name: base.name }, tok: line });
          return;
        }
        if (n >= MAX_DEPTH) {
          this.report({ code: "deep", args: { n, max: MAX_DEPTH - 1 }, tok: base });
          return;
        }
        for (const chain of reachable(base)) for (const rule of chain.rules) for (const stmt of rule.stmts) this.guard(() => this.checkHook(base.base, stmt, rule), rule);
      }
    }
  }
  checkHook({ type, hook }, stmt, rule) {
    const at = { line: stmt.line, col: rule.line === stmt.line ? rule.col : 1 };
    if (stmt.op === "nat") {
      const hooks = { masquerade: ["postrouting"], snat: ["postrouting", "input"], dnat: ["prerouting", "output"], redirect: ["prerouting", "output"] }[stmt.kind];
      if (type !== "nat") bad("natChain", { word: stmt.kind, type }, at);
      if (!hooks.includes(hook)) bad("natHook", { word: stmt.kind, hook, list: hooks.join(", ") }, at);
    }
    if (stmt.op === "reject" && hook === "postrouting") bad("rejectHook", {}, at);
    if (stmt.rtmtu && /rt\s+mtu/.test(rule.text) && !["forward", "output", "postrouting"].includes(hook)) bad("rtHook", { hook }, at);
  }

  result() {
    const tables = [...this.tables.values()];
    const chains = tables.flatMap((t) => [...t.chains.values()]);
    const other = tables.filter((t) => !["ip", "ip6", "inet"].includes(t.fam));
    for (const table of other) {
      this.note("table", "otherFamily", { fam: table.fam }, table);
      // Rules in bridge and netdev tables see packets before the tables on this page do, and without ARP there is no IPv4.
      if (!table.dormant && [...table.chains.values()].some((c) => c.base || c.lost)) this.taint.push({ reason: "otherFamily", line: table.line });
    }
    const status = this.errors.length ? "error" : this.notes.some((n) => n.kind !== "version") || this.taint.length ? "partial" : "ok";
    const conntrack = new Set();
    for (const chain of chains) {
      if (chain.table.dormant) continue;
      const own = { ip: [4], ip6: [6], inet: [4, 6] }[chain.table.fam] ?? [];
      // snat and dnat start it for the address family of the statement only, everything else for that of the table.
      for (const rule of chain.rules) for (const stmt of rule.stmts) if (usesConntrack(stmt)) for (const fam of own) if (stmt.op !== "nat" || !["snat", "dnat"].includes(stmt.kind) || !stmt.net || stmt.net === fam) conntrack.add(fam);
    }
    const bases = chains.filter((c) => c.base && !c.table.dormant && ["ip", "ip6", "inet"].includes(c.table.fam));
    // Rules that a nat chain can reach and that translate addresses, or that may do so.
    const natChains = new Set(bases.filter((c) => c.base.type === "nat").flatMap((c) => [...reachable(c)]));
    const nats = [...natChains].flatMap((c) => c.rules).filter((r) => r.stmts.some((s) => s.op === "nat" || s.op === "opaque"));
    const marks = chains.some((c) => c.rules.some((r) => r.stmts.some((s) => s.op === "setmark" || s.op === "opaque")));
    return {
      status,
      errors: this.errors,
      notes: this.notes,
      taint: this.taint,
      tables,
      chains,
      bases,
      nats,
      marks,
      rules: chains.flatMap((c) => c.rules),
      sets: tables.flatMap((t) => [...t.sets.values()]),
      defines: this.defines,
      needs: this.needs,
      interfaces: this.interfaces,
      conntrack,
      flush: this.flushes.find((f) => !f.fam) ?? null, // clears everything
      flushes: this.flushes, // or only one family
      cleared: this.cleared ?? new Set(),
      empty: tables.length === 0,
    };
  }
}
const usesConntrack = (stmt) => stmt.op === "nat" || stmt.target === "ctMark" || /^ct/.test(stmt.source ?? "") || Boolean(stmt.fields?.some((f) => /^ct/.test(f.field)));
const dataKey = (data) => (data?.op === "verdict" ? `${data.verdict} ${data.chain?.name ?? ""}` : (data?.values ?? []).map(partKey).join("."));

/** The jumps and gotos of a chain, without those that the page cannot read: [{ chain, verdict, rule }]. */
export function targets(chain) {
  const out = [];
  for (const rule of chain.rules) {
    for (const stmt of rule.stmts) {
      const list = stmt.op === "verdict" ? [stmt] : stmt.op === "vmap" ? [...(stmt.choices ?? []), ...(stmt.set?.elements ?? []).map((e) => e.data), ...(stmt.set?.extra ?? [])] : [];
      for (const v of list) if (v?.chain) out.push({ chain: v.chain, verdict: v.verdict, rule });
    }
  }
  return out;
}
/** The chains that something in the chain names in a part that the page cannot read. */
export const unreadCalls = (stmt) => (stmt.op === "opaque" ? stmt.calls : stmt.op === "vmap" ? stmt.set?.calls : null) ?? [];
/** The chain, and every chain that a packet in it may get to. */
export function reachable(base) {
  const seen = new Set([base]);
  for (const chain of seen) {
    for (const t of targets(chain)) seen.add(t.chain);
    for (const rule of chain.rules) for (const stmt of rule.stmts) for (const called of unreadCalls(stmt)) seen.add(called);
  }
  return seen;
}
function loopLine(base) {
  const path = [];
  const done = new Set();
  const visit = (chain) => {
    if (done.has(chain)) return null;
    path.push(chain);
    for (const t of targets(chain)) {
      if (path.includes(t.chain)) return t.rule;
      const found = visit(t.chain);
      if (found) return found;
    }
    path.pop();
    done.add(chain);
    return null;
  };
  return visit(base);
}

/** Reads a file completely. Never throws. */
export function compile(source) {
  return new Compiler(source).run();
}
