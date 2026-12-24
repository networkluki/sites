// Reads an nftables file into a list of commands (an AST with positions). A strict recursive-descent
// parser for the subset in names.js. Three outcomes for every piece of text:
//   understood          a statement the page can compute,
//   "maybe" / "opaque"  nft may know it but the page does not: the result is unknown,
//   an error            nft refuses it (checked against nft 1.0.9 … 1.1.7, see tests/).
// Pure; never throws for any input.
import { tokenize } from "./lexer.js?v=7b76a23bcf";
import { BARE_META, FAMILIES, ICMP6_CODES, ICMP_CODES, ICMPX_CODES, KNOWN_SELECTORS, LOG_LEVELS, OTHER_STATEMENTS, OTHER_TYPES, PRIORITIES, SELECTORS, TIME_UNITS, TYPES } from "./names.js?v=7b76a23bcf";

export const MAX_ERRORS = 20;
export const MAX_RULES = 4000;
export const MAX_ELEMENTS = 40000;
export const MAX_UNFOLDED = 200000; // elements that the variables stand for, counted in every place they are used
const MAX_SECONDS = 213503 * 86400; // what the kernel can count in nanoseconds
const MAX_SET_SIZE = 1 << 24;
const MAX_NEST = 20; // brackets inside brackets, variables inside variables

class Problem extends Error {}
/** Thrown for text that nft may accept but the page cannot read: { reason, args, tok }. */
class Beyond extends Error {}

const VERDICTS = new Set(["accept", "drop", "continue", "return", "jump", "goto"]);
// Words that nft reserves, so that they cannot be names (tested with nft 1.0.2 to 1.1.7).
const RESERVED = new Set("accept add ah all and arp auto-merge bridge cgroup chain comment comp constant continue counter cpu create ct day dccp define delete describe destroy device devices dnat drop dst dup dynamic ecn element elements eq esp ether exists expires export exthdr fib flags flow flowtable flush frag fwd gc-interval ge geneve get goto gre gretap gt handle hbh hook hour ibriport ibrname icmp icmpv6 igmp iif iifgroup iifname iiftype import include index inet insert interval ip ip6 ipsec jhash jump le limit list log lt map mark masquerade meta meter mh missing monitor ne netdev nftrace not notrack numgen obriport obrname offload oif oifgroup oifname oiftype or osf pkttype policy position priority queue quota random redefine redirect reject rename replace reset return rt rt0 rt2 rtclassid rule ruleset sctp secmark set size skgid skuid snat socket srh symhash synproxy table tcp th time timeout tproxy type typeof udp udplite undefine update vlan vmap vni vxlan xor xt".split(" "));
// Reserved only in some versions: old ones (1.0.2) or the newest ("tunnel", 1.1.7).
const RESERVED_SOMEWHERE = new Set("ackseq addr chains checksum code counters cpi doff dport dscp frag-off fully-random gateway group hdrlength icmpx id json last-entry length ll max-delay memory more-fragments mrt mss mtu name nexthdr nh option options param-problem performance persistent port prefix protocol quotas reserved reserved2 rules sack-perm sack-permitted sequence sets sid spi sport tables tag timestamp to trace ttl urgptr version vm window with wscale xml tunnel".split(" "));
// Reserved words that may still stand as a value ("meta protocol ip", "ct status dnat", "icmp type redirect").
const VALUE_WORDS = new Set("ah arp comp dccp destroy dnat ecn esp ether exists gre icmp icmpv6 igmp ip ip6 missing redirect reset sctp snat tcp udp udplite vlan".split(" "));
const ENDS = new Set(["nl", ";", "end"]);
const OBJECTS = new Set(["counter", "quota", "limit", "ct", "flowtable", "secmark", "synproxy", "tunnel"]);

const WORDS = new Set(["word", "ip4", "ip6", "mac"]); // what nft's scanner calls a string
const TCP_OPTIONS = new Set("echo eol fastopen maxseg md5sig mptcp mss nop noop sack sack-perm sack-permitted sack0 sack1 sack2 sack3 timestamp window".split(" "));

/** How many values a node stands for when its variables are unfolded, as unfolding them is what takes time. */
function weigh(node) {
  if (!node) return 0;
  if (node.weight !== undefined) return node.weight;
  const sum = (list) => list.reduce((n, x) => n + weigh(x), 0);
  if (node.k === "var") node.weight = weigh(node.node);
  else if (node.k === "set") node.weight = 1 + sum(node.items.map((item) => item.key)) + sum(node.items.map((item) => (item.data?.k ? item.data : null)));
  else if (node.k === "list") node.weight = sum(node.items);
  else if (node.k === "concat") node.weight = sum(node.parts);
  else if (node.k === "op") node.weight = 1 + weigh(node.a) + weigh(node.b);
  else if (node.k === "range") node.weight = weigh(node.from) + weigh(node.to);
  else node.weight = node.k === "prefix" ? weigh(node.from) : 1;
  return node.weight;
}
const byteLength = (text) => new TextEncoder().encode(text).length;
const near = (word, words) => {
  let best = null;
  let least = 3;
  for (const candidate of words) {
    if (Math.abs(candidate.length - word.length) > 2) continue;
    const d = distance(word, candidate);
    if (d < least) [best, least] = [candidate, d];
  }
  return best;
};
/** Edit distance where two swapped letters count as one mistake. For short words only. */
function distance(a, b) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

class Parser {
  constructor(source) {
    // nft wants a line break after a comment or a definition; a text box seldom has one at the end.
    this.source = String(source).endsWith("\n") ? String(source) : `${source}\n`;
    const { tokens, tooLong } = tokenize(this.source);
    this.tokens = tokens;
    this.i = 0;
    this.errors = [];
    this.scopes = [new Map()];
    this.defines = [];
    this.rules = 0;
    this.elements = 0;
    this.unfolded = 0;
    this.nest = 0;
    this.tooLong = tooLong;
    this.stopped = null; // the page gave up here: { reason, args, line, col }
    this.included = false;
    this.loose = 0; // variables read so far whose value an included file may have changed
    this.unsure = []; // fine for some versions of nft only
  }

  // --- Tokens -------------------------------------------------------------------------------------------
  get tok() {
    return this.tokens[this.i];
  }
  peek(n = 1) {
    return this.tokens[Math.min(this.i + n, this.tokens.length - 1)];
  }
  next() {
    const tok = this.tokens[this.i];
    if (this.i < this.tokens.length - 1) this.i += 1;
    return tok;
  }
  is(t) {
    return this.tok.t === t;
  }
  word(...words) {
    return this.tok.t === "word" && words.includes(this.tok.v);
  }
  take(t) {
    return this.tok.t === t ? this.next() : null;
  }
  takeWord(...words) {
    return this.word(...words) ? this.next() : null;
  }
  atEnd() {
    return ENDS.has(this.tok.t);
  }
  fail(code, args = {}, tok = this.tok, to = tok) {
    // The end that is missing is on the page's side.
    if (this.tooLong && this.i >= this.tokens.length - 2) this.stop("tooLong", tok);
    const problem = new Problem(code);
    Object.assign(problem, { code, args, tok, to });
    throw problem;
  }
  beyond(reason, tok = this.tok, args = {}) {
    const beyond = new Beyond(reason);
    Object.assign(beyond, { reason, tok, args });
    throw beyond;
  }
  /** The page reads no further. That says nothing about nft. */
  stop(reason, tok, args = {}) {
    this.stopped ??= { reason, args, line: tok.line, col: tok.col };
    this.beyond(reason, tok, args);
  }
  report({ code, args, tok, to }) {
    if (this.errors.length < MAX_ERRORS) this.errors.push({ code, args, line: tok.line, col: tok.col, end: to.line === tok.line ? to.col + Math.max(1, to.e - to.s) : null });
  }
  show(tok = this.tok) {
    if (tok.t === "nl") return "⏎";
    if (tok.t === "end") return "∅";
    return this.source.slice(tok.s, Math.min(tok.e, tok.s + 40));
  }
  expect(t, code = "expected", args = { want: t }) {
    const tok = this.take(t);
    if (!tok) this.fail(code, { ...args, got: this.show() });
    return tok;
  }
  /** Skips to the end of the statement that began at token number from, over balanced brackets. */
  skip(from = this.i) {
    let depth = 0;
    for (let i = from; i < this.i; i += 1) depth = Math.max(0, depth + (this.tokens[i].t === "{") - (this.tokens[i].t === "}"));
    while (!this.is("end")) {
      if (this.is("{")) depth += 1;
      else if (this.is("}")) {
        if (depth === 0) break;
        depth -= 1;
      } else if (depth === 0 && this.atEnd()) break;
      this.next();
    }
    return this.names(from);
  }
  /**
   * What the tokens from number from up to here name, whether the page understands them or not: chains that they jump
   * to, sets, and those of the sets that they may change. The variables among them count as used.
   */
  names(from) {
    const found = { chains: new Set(), sets: new Set(), changed: new Set() };
    let old = false; // "set add … @name", as nft wrote it before
    for (let i = from; i < this.i; i += 1) {
      const { t, v } = this.tokens[i];
      const { t: kind, v: name } = this.tokens[i + 1];
      const before = i > from ? this.tokens[i - 1] : {};
      if (t === "word" && (v === "jump" || v === "goto") && WORDS.has(kind)) found.chains.add(name);
      else if (t === "word" && v === "set" && ["add", "update", "delete"].includes(name)) old = true;
      else if (t === "@" && WORDS.has(kind)) {
        found.sets.add(name);
        if (old || (before.t === "word" && ["add", "update", "delete"].includes(before.v))) found.changed.add(name);
      } else if (t === "$" && WORDS.has(kind)) {
        for (const scope of this.scopes) if (scope.has(name)) for (const chain of this.behind(scope.get(name), ["jump", "goto"].includes(before.v))) found.chains.add(chain);
      }
    }
    return found;
  }
  /** The chains that a variable names: as a word, or in the verdicts of a map. */
  behind(define, word) {
    define.used = true;
    if (word && define.node.k === "sym") return [define.node.v];
    if (define.chains) return define.chains;
    const chains = new Set();
    const seen = new Set([define.node]);
    for (const node of seen) {
      if (node.op === "verdict" && node.chain) chains.add(node.chain);
      for (const [key, value] of Object.entries(node)) if (value !== null && typeof value === "object" && !/tok$/i.test(key)) seen.add(value);
    }
    return (define.chains = chains);
  }
  /** Runs one statement; a mistake is noted and the rest of the statement skipped. */
  guard(action, lost) {
    const from = this.i;
    let rule = null; // what stands for the statement, if it was one in a chain
    try {
      return action();
    } catch (problem) {
      if (problem instanceof Problem) this.report(problem);
      else if (problem instanceof Beyond) rule = lost(problem);
      else if (problem instanceof RangeError) rule = lost({ reason: "tooDeep", args: {}, tok: this.tokens[from] });
      else throw problem;
      const names = this.skip(from);
      if (rule?.names) rule.names = names;
      return null;
    }
  }
  separator() {
    if (this.take("nl") || this.take(";")) return;
    if (this.is("end")) return;
    this.fail("separator", { got: this.show() });
  }
  name(what) {
    const tok = this.tok;
    if (!WORDS.has(tok.t)) this.fail("name", { what, got: this.show() });
    if (RESERVED.has(tok.v)) this.fail("reserved", { word: tok.v });
    if (what !== "define" && byteLength(tok.v) > 255) this.fail("longName", {});
    if (RESERVED_SOMEWHERE.has(tok.v)) this.unsure.push({ reason: "reservedSomewhere", args: { word: tok.v }, line: tok.line, col: tok.col });
    return this.next().v;
  }

  // --- The file -------------------------------------------------------------------------------------------
  file() {
    const commands = [];
    const add = (command) => {
      if (command) commands.push(command);
    };
    while (!this.is("end") && !this.stopped && this.errors.length < MAX_ERRORS) {
      if (this.take("nl") || this.take(";")) continue;
      const tok = this.tok;
      add(this.guard(() => {
        const command = this.common() ?? this.command();
        if (!this.stopped) this.separator();
        return command;
      }, (beyond) => commands.push({ cmd: "unknown", line: tok.line, col: tok.col, reason: beyond.reason, args: beyond.args })));
      if (this.is("}") && !this.stopped) {
        // The bracket closes nothing.
        this.report({ code: "stray", args: {}, tok: this.tok, to: this.tok });
        this.next();
      }
    }
    if (this.tooLong) this.stopped ??= { reason: "tooLong", args: {}, line: this.tok.line, col: this.tok.col };
    return { commands, errors: this.errors, defines: this.defines, unsure: this.unsure, stopped: this.stopped, included: this.included };
  }

  /** define, redefine, undefine and include: allowed at the top, in tables and in chains. */
  common() {
    const tok = this.tok;
    if (this.takeWord("include")) {
      const path = this.tok;
      if (!this.take("quoted")) this.fail("includePath", { got: this.show(path) });
      // What the other file defines is known from here on, in this block and those inside it.
      this.included = true;
      this.scopes.at(-1).open = this.defines.length;
      return { cmd: "unknown", line: tok.line, col: tok.col, reason: "include", args: { path: path.v.slice(0, 80) } };
    }
    if (this.takeWord("undefine")) {
      const { v } = this.expectName("define");
      this.scopes.at(-1).delete(v);
      return { cmd: "none" };
    }
    if (!this.word("define", "redefine")) return null;
    const again = this.next().v === "redefine";
    const name = this.expectName("define");
    const { loose } = this;
    this.expect("=");
    let node;
    if (this.is("{") && this.peek().t === "}") {
      node = { k: "set", items: [], tok };
      this.i += 2;
    } else if (this.is("-") && this.peek().t === "num") {
      node = { k: "negative", tok };
      this.i += 2;
    } else node = this.value({ data: false, list: true });
    const scope = this.scopes.at(-1);
    // An included file may have taken the name away with undefine.
    if (scope.has(name.v) && !again && !(scope.open > scope.get(name.v).n)) this.fail("redefined", { name: name.v }, name);
    if (node.k === "var") ({ node } = node);
    const define = { name: name.v, node, loose: this.loose > loose, line: tok.line, col: tok.col, used: false, n: this.defines.length };
    scope.set(name.v, define);
    this.defines.push(define);
    return { cmd: "none" };
  }
  expectName(what) {
    const tok = this.tok;
    this.name(what);
    return tok;
  }

  family() {
    if (this.tok.t === "word" && FAMILIES.includes(this.tok.v)) return this.next().v;
    return "ip";
  }

  command() {
    const tok = this.tok;
    const at = { line: tok.line, col: tok.col };
    const verb = this.takeWord("add", "create", "insert", "delete", "destroy", "flush", "replace", "rename", "reset", "list", "get", "monitor", "describe", "import", "export")?.v ?? "";
    if (["replace", "rename", "reset", "list", "get", "monitor", "describe", "import", "export"].includes(verb)) this.beyond("command", tok, { word: verb });
    if (verb === "flush") {
      if (this.takeWord("ruleset")) return { cmd: "flushRuleset", ...at, fam: this.tok.t === "word" && FAMILIES.includes(this.tok.v) ? this.next().v : null };
      if (this.takeWord("table")) return { cmd: "flushTable", ...at, fam: this.family(), name: this.name("table") };
      this.beyond("command", tok, { word: "flush" });
    }
    if (verb === "delete" || verb === "destroy") {
      if (!this.takeWord("table")) this.beyond("command", tok, { word: verb });
      if (this.word("handle")) this.beyond("command", tok, { word: "handle" });
      return { cmd: "deleteTable", ...at, fam: this.family(), name: this.name("table"), must: verb === "delete" };
    }
    if (this.takeWord("table")) {
      const fam = this.family();
      const nameTok = this.tok;
      const name = this.name("table");
      const command = { cmd: "table", ...at, nameLine: nameTok.line, fam, name, create: verb === "create", items: [] };
      if (this.take("{")) this.tableBody(command);
      return command;
    }
    if (this.takeWord("chain")) {
      const fam = this.family();
      const command = { cmd: "chain", ...at, fam, table: this.name("table"), create: verb === "create" };
      command.name = this.name("chain");
      command.chain = this.is("{") ? (this.next(), this.chainBody(command.name, at)) : this.emptyChain(command.name, at);
      return command;
    }
    if (this.takeWord("set", "map")) {
      const map = this.tokens[this.i - 1].v === "map";
      const fam = this.family();
      const table = this.name("table");
      const name = this.name("set");
      this.expect("{");
      return { cmd: "set", ...at, fam, table, set: this.setBody(name, map, at) };
    }
    if (this.takeWord("element")) {
      const fam = this.family();
      const table = this.name("table");
      const name = this.name("set");
      const begin = this.i;
      return { cmd: "element", ...at, fam, table, name, node: this.elementsNode(), names: this.names(begin) };
    }
    const isRule = this.takeWord("rule") || verb === "" || verb === "add" || verb === "insert";
    if (!isRule) this.fail("command", { got: this.show(), hint: "" });
    if (this.tok.t !== "word" || (RESERVED.has(this.tok.v) && !FAMILIES.includes(this.tok.v))) this.fail("command", { got: this.show(tok), hint: near(String(tok.v), ["table", "flush", "define", "include", "add", "delete", "destroy", "chain"]) ?? "" }, tok);
    if (["flowtable", "counter", "quota", "limit", "ct", "secmark", "synproxy"].includes(this.tok.v)) this.beyond("command", tok, { word: this.tok.v });
    const fam = this.family();
    const table = this.name("table");
    if (this.tok.t !== "word") this.fail("command", { got: this.show(tok), hint: near(String(tok.v), ["table", "flush", "define", "include", "add", "delete", "destroy", "chain"]) ?? "" }, tok);
    const chain = this.name("chain");
    if (this.word("handle", "position", "index")) this.beyond("command", tok, { word: this.tok.v });
    return { cmd: "rule", ...at, fam, table, chain, first: verb === "insert", rule: this.rule() };
  }

  tableBody(table) {
    this.scopes.push(new Map());
    let comments = 0;
    while (!this.is("}") && !this.stopped) {
      if (this.is("end")) this.fail("unclosed", { line: table.line });
      if (this.take("nl") || this.take(";")) continue;
      if (this.errors.length >= MAX_ERRORS) break;
      const tok = this.tok;
      const at = { line: tok.line, col: tok.col };
      const item = this.guard(() => {
        const made = this.common() ?? this.tableItem(at);
        if (this.stopped) return made;
        if (made?.kind === "comment" && (comments += 1) > 1) this.fail("twice", { word: "comment" }, tok);
        // After "}" of a chain or a set nft wants a line break or ";", also before the last "}".
        if (this.is("}")) this.fail("separatorBefore", {});
        this.separator();
        return made;
      }, (beyond) => table.items.push({ cmd: "unknown", ...at, reason: beyond.reason, args: beyond.args }));
      if (item && item.cmd !== "none") table.items.push(item);
      if (this.tok === tok && !this.stopped) this.next(); // always go on
    }
    this.scopes.pop();
    if (!this.stopped) this.expect("}");
  }

  tableItem(at) {
    const tok = this.tok;
    if (this.takeWord("chain")) {
      const name = this.name("chain");
      this.expect("{");
      return { kind: "chain", ...at, name, chain: this.chainBody(name, at) };
    }
    if (this.word("set", "map")) {
      const map = this.next().v === "map";
      const name = this.name("set");
      this.expect("{");
      return { kind: "set", ...at, set: this.setBody(name, map, at) };
    }
    if (this.takeWord("flags")) {
      if (this.takeWord("dormant")) return { kind: "dormant", ...at };
      if (this.word("owner", "persist")) this.beyond("tableFlag", tok, { word: this.tok.v });
      this.fail("tableFlag", { got: this.show() });
    }
    if (this.takeWord("comment")) {
      this.comment();
      return { kind: "comment", ...at };
    }
    if (tok.t === "word" && OBJECTS.has(tok.v)) {
      // A counter, quota, limit, … with a name. It does nothing until a rule uses it.
      this.next();
      const type = tok.v === "ct" ? `ct ${this.next().v}` : tok.v;
      const name = this.name(tok.v);
      if (!this.is("{")) this.fail("expected", { want: "{", got: this.show() });
      if (type === "counter") this.counterBody();
      else this.skip();
      return { kind: "object", ...at, type, name };
    }
    return this.fail("tableItem", { got: this.show(), hint: near(String(tok.v), ["chain", "set", "map", "flags", "comment", "define", "include"]) ?? "" });
  }

  /** A text, with or without quotes. words: more words that cannot stand without them here. */
  comment() {
    const { tok } = this;
    const text = this.string();
    if (byteLength(text) > 128) this.fail("longComment", {}, tok);
    return text;
  }
  string(words = []) {
    if (this.is("word")) {
      const { v, line, col } = this.tok;
      if (RESERVED.has(v) || v === "last" || words.includes(v)) this.fail("textWord", { word: v });
      if (RESERVED_SOMEWHERE.has(v)) this.unsure.push({ reason: "textSomewhere", args: { word: v }, line, col });
    }
    if (this.is("quoted") || this.is("wild") || WORDS.has(this.tok.t)) return this.next().v;
    return this.fail("text", { got: this.show() });
  }

  // --- Chains --------------------------------------------------------------------------------------------------
  emptyChain(name, at) {
    return { name, ...at, base: null, policy: null, lost: null, rules: [] };
  }
  chainBody(name, at) {
    const chain = this.emptyChain(name, at);
    let comment = false;
    this.scopes.push(new Map());
    while (!this.is("}") && !this.stopped) {
      if (this.is("end")) this.fail("unclosed", { line: at.line });
      if (this.take("nl") || this.take(";")) continue;
      if (this.errors.length >= MAX_ERRORS) break;
      const tok = this.tok;
      this.guard(() => {
        const common = this.common();
        if (common) {
          if (common.cmd === "unknown") chain.rules.push(this.foreignRule(common));
        } else if (this.word("type") && this.peek().t !== "end") {
          const base = this.hookLine();
          // A second line of the same kind replaces the first in nft; that is too odd to compute.
          chain.base = chain.base ? { ...base, odd: true } : base;
        } else if (this.takeWord("policy")) {
          if (chain.policy) this.fail("policyTwice", {}, tok);
          const policy = this.is("$") ? this.beyond("variablePolicy", tok) : this.takeWord("accept", "drop");
          if (!policy) this.fail("policy", { got: this.show() });
          chain.policy = { value: policy.v, line: tok.line, col: tok.col };
        } else if (this.word("flags") && this.peek().v === "offload") this.fail("offload", {});
        else if (this.word("devices", "device")) this.beyond("device", tok);
        else if (this.word("comment") && ENDS.has(this.peek(2).t)) {
          this.next();
          this.comment();
          if (comment) this.fail("twice", { word: "comment" }, tok);
          comment = true;
        } else {
          this.rules += 1;
          if (this.rules > MAX_RULES) this.stop("tooManyRules", tok, { n: MAX_RULES });
          chain.rules.push(this.rule());
        }
        if (this.is("}")) this.fail("separatorBefore", {});
        this.separator();
      }, (beyond) => {
        const lost = { line: tok.line, col: tok.col, reason: beyond.reason, args: beyond.args };
        // Without its hook line the page does not know when the chain runs.
        if (tok.v === "policy") chain.policy = { value: null, ...lost };
        else if (["type", "device", "devices", "flags"].includes(tok.v)) chain.lost = lost;
        else {
          const rule = this.foreignRule(lost);
          chain.rules.push(rule);
          return rule;
        }
        return null;
      });
      if (this.tok === tok && !this.stopped) this.next();
    }
    this.scopes.pop();
    if (!this.stopped) this.expect("}");
    return chain;
  }
  foreignRule({ line, col, reason, args }) {
    return { line, col, endLine: line, stmts: [{ op: "opaque", reason, args, line, col }], text: `(${reason})`, comment: null, names: { chains: new Set(), sets: new Set(), changed: new Set() } };
  }

  hookLine() {
    const tok = this.next(); // type
    const at = { line: tok.line, col: tok.col };
    const typeTok = this.tok;
    if (!this.take("word")) this.fail("expected", { want: "filter | nat | route", got: this.show() });
    if (!["filter", "nat", "route"].includes(typeTok.v)) this.fail("chainType", { got: typeTok.v, hint: near(typeTok.v, ["filter", "nat", "route"]) ?? "" }, typeTok);
    if (!this.takeWord("hook")) this.fail("expected", { want: "hook", got: this.show() });
    const hookTok = this.tok;
    if (!this.take("word")) this.fail("expected", { want: "input | output | …", got: this.show() });
    if (!["prerouting", "input", "forward", "output", "postrouting", "ingress", "egress"].includes(hookTok.v)) this.fail("hookName", { got: hookTok.v, hint: near(hookTok.v, ["prerouting", "input", "forward", "output", "postrouting"]) ?? "" }, hookTok);
    if (this.word("device", "devices")) {
      if (["ingress", "egress"].includes(hookTok.v)) this.beyond("hook", hookTok, { word: hookTok.v });
      this.fail("device", {});
    }
    if (!this.takeWord("priority")) this.fail("expected", { want: "priority", got: this.show() });
    const priority = this.priority();
    if (!ENDS.has(this.tok.t)) this.fail(this.word("policy") ? "policySeparator" : "separator", { got: this.show() });
    return { ...at, type: typeTok.v, hook: hookTok.v, ...priority };
  }
  /** "filter", "filter - 10", "-10", "0", "dstnat+5": { priority, prioName, prioTok }. */
  priority() {
    const tok = this.tok;
    const minus = this.take("-");
    if (this.is("$")) this.beyond("variablePriority", tok);
    if (this.is("num")) {
      const n = Number(this.next().v);
      if (n > 2147483647) this.beyond("number", tok);
      return { priority: minus ? -n : n, prioName: null, prioTok: tok };
    }
    if (minus || !this.is("word")) this.fail("priority", { got: this.show() });
    const { v } = this.next();
    if (!Object.hasOwn(PRIORITIES, v) && v !== "out") {
      this.fail("priorityName", { got: v.slice(0, 40), hint: /-\d+$/.test(v) ? v.replace(/-(\d+)$/, " - $1") : near(v, Object.keys(PRIORITIES)) ?? "" }, tok);
    }
    let priority = PRIORITIES[v] ?? 100; // "out" exists only in bridge tables
    const sign = this.take("+") ?? this.take("-");
    if (sign) {
      if (!this.is("num")) this.fail("expected", { want: "123", got: this.show() });
      const n = Number(this.next().v);
      if (n > 1000000) this.beyond("number", tok);
      priority += sign.t === "+" ? n : -n;
    }
    return { priority, prioName: v, prioTok: tok };
  }

  // --- Sets ------------------------------------------------------------------------------------------------------
  setBody(name, map, at) {
    const begin = this.i;
    // timeout: may its elements have one? every: the seconds that they last if they say nothing themselves.
    const set = { name, map, ...at, types: null, data: null, interval: false, dynamic: false, constant: false, timeout: false, every: 0, gc: false, autoMerge: false, size: null, node: null, beyond: null };
    let typed = false;
    const once = new Set();
    const { loose } = this;
    while (!this.is("}") && !this.stopped) {
      if (this.is("end")) this.fail("unclosed", { line: at.line });
      if (this.take("nl") || this.take(";")) continue;
      if (this.errors.length >= MAX_ERRORS) break;
      const tok = this.tok;
      this.guard(() => {
        const word = this.take("word")?.v;
        if (word && word !== "flags" && word !== "counter") {
          if (once.has(word)) this.beyond("twice", tok, { word });
          once.add(word);
        }
        if (word === "type" || word === "typeof") {
          if (typed) this.beyond("twice", tok, { word });
          typed = true;
          set.types = word === "type" ? this.typeList() : this.typeofList();
          if (map) {
            if (!this.take(":")) this.fail("mapType", { got: this.show() });
            const kind = this.takeWord("counter", "quota", "limit", "secmark", "synproxy", "interval");
            if (kind) {
              set.data = [null]; // each element names an object of this kind, or holds a range
              this.beyond("setStatement", kind, { word: kind.v });
            }
            set.data = this.takeWord("verdict") ? ["verdict"] : word === "type" ? this.typeList() : this.typeofList();
          }
        } else if (word === "flags") {
          do {
            const flag = this.takeWord("interval", "timeout", "dynamic", "constant")?.v;
            if (!flag) this.fail("setFlag", { got: this.show(), hint: near(String(this.tok.v), ["interval", "timeout", "dynamic", "constant"]) ?? "" });
            set[flag] = true;
          } while (this.take(","));
        } else if (word === "timeout" || word === "gc-interval") {
          const seconds = this.time();
          if (word === "gc-interval") set.gc = true;
          else if (seconds > 0) {
            set.timeout = true;
            set.every = seconds;
          }
        } else if (word === "size") {
          if (!this.is("num")) this.fail("expected", { want: "123", got: this.show() });
          set.size = Number(this.next().v);
          if (set.size > MAX_SET_SIZE) this.beyond("hugeSize", tok);
        } else if (word === "policy") {
          if (!this.takeWord("performance", "memory")) this.fail("expected", { want: "performance | memory", got: this.show() });
        } else if (word === "auto-merge") set.autoMerge = true;
        else if (word === "comment") this.comment();
        else if (word === "counter") {
          set.counter = true;
          this.counterNumbers();
          if (this.word("quota", "limit", "last", "ct", "counter")) this.beyond("setStatement", this.tok, { word: this.tok.v });
        }
        else if (word === "elements") {
          this.expect("=");
          set.node = this.elementsNode();
        } else if (word === "limit" || word === "quota" || word === "last" || word === "ct" || word === "include") this.beyond("setStatement", tok, { word });
        else this.fail("setItem", { got: this.show(tok), hint: near(String(tok.v), ["type", "typeof", "flags", "elements", "timeout", "size", "comment", "auto-merge"]) ?? "" }, tok);
        if (this.is("}") && word !== "elements") this.fail("separatorBefore", {});
        if (word !== "elements" && !this.is("}")) this.separator(); // nft wants none after "elements = { … }"
      }, (beyond) => (set.beyond ??= { reason: beyond.reason, args: beyond.args, line: tok.line }));
      if (this.tok === tok && !this.stopped) this.next();
    }
    if (!this.stopped) this.expect("}");
    set.loose = this.loose > loose;
    set.names = this.names(begin);
    return set;
  }
  typeList() {
    const types = [];
    do {
      const tok = this.tok;
      if (!this.take("word") ) this.fail("typeName", { got: this.show(tok), hint: "" }, tok);
      if (Object.hasOwn(TYPES, tok.v)) types.push(tok.v);
      else if (OTHER_TYPES.has(tok.v)) types.push(null);
      else this.fail("typeName", { got: tok.v.slice(0, 40), hint: near(tok.v, Object.keys(TYPES)) ?? "" }, tok);
    } while (this.take("."));
    return types;
  }
  typeofList() {
    const types = [];
    do {
      const part = this.selector();
      types.push(part.key ? SELECTORS[part.key].type : null);
      if (part.ops?.length) this.beyond("typeof", part.tok);
    } while (this.take("."));
    return types;
  }
  elementsNode() {
    if (this.is("$")) return this.variable();
    if (!this.is("{")) this.fail("expected", { want: "{", got: this.show() });
    return this.setNode();
  }
  time() {
    const tok = this.tok;
    if (this.word("never")) this.beyond("version", tok, { word: "timeout never" });
    if (tok.t !== "word" || !/^(\d+(d|h|m|s|ms))+$/.test(tok.v)) {
      if (tok.t === "word" && /^[\ddhms]*\d[\ddhms]*$/.test(tok.v)) this.beyond("number", tok); // nft reads more than it says, such as "s4"
      this.fail("time", { got: this.show() });
    }
    this.next();
    let seconds = 0;
    for (const [, n, unit] of tok.v.matchAll(/(\d+)(ms|d|h|m|s)/g)) {
      if (n.length > 8) this.beyond("number", tok);
      seconds += Number(n) * { d: 86400, h: 3600, m: 60, s: 1, ms: 0.001 }[unit];
    }
    if (seconds > MAX_SECONDS) this.beyond("number", tok);
    return seconds;
  }
  /** "{ a, b-c, d . e : verdict }": nft allows one line break before and after each element. */
  setNode() {
    const open = this.expect("{");
    const items = [];
    this.nest += 1;
    if (this.nest > MAX_NEST) this.beyond("tooDeep", open);
    for (;;) {
      this.take("nl");
      if (this.is("}")) break;
      if (items.length === 0 && this.is(",")) this.fail("element", { got: this.show() });
      if (this.take(",")) continue; // "a,, b" is fine for nft
      if (this.is("nl")) this.fail("blankInSet", {});
      items.push(this.element());
      this.elements += 1;
      if (this.elements > MAX_ELEMENTS) this.stop("tooManyElements", open, { n: MAX_ELEMENTS });
      this.take("nl");
      if (this.take(",")) continue;
      if (this.is("nl")) this.fail("blankInSet", {});
      if (!this.is("}")) this.fail(this.is("end") ? "unclosed" : "comma", { got: this.show(), line: open.line });
      break;
    }
    const close = this.tok;
    if (items.length === 0) this.fail("emptySet", {}, close);
    this.next();
    this.nest -= 1;
    return { k: "set", items, tok: open };
  }
  element() {
    const tok = this.tok;
    const item = { tok, key: this.is("{") ? this.setNode() : this.value({ data: false, list: false }), data: null, timeout: 0, expires: 0 };
    for (;;) {
      const word = this.takeWord("timeout", "expires")?.v;
      if (word) item[word] = this.time();
      else if (this.takeWord("comment")) this.comment();
      else if (this.takeWord("counter")) {
        item.counter = true;
        this.counterNumbers();
      } else if (this.word("limit", "quota", "last", "ct")) this.beyond("elementStatement", this.tok, { word: this.tok.v });
      else break;
    }
    if (this.take(":")) item.data = this.tok.t === "word" && VERDICTS.has(this.tok.v) ? this.verdict() : this.dataValue();
    return item;
  }
  dataValue() {
    if (this.tok.t === "word" && RESERVED.has(this.tok.v) && !VALUE_WORDS.has(this.tok.v)) this.fail("mapData", { got: this.show() });
    return this.value({ data: true, list: false });
  }

  // --- Values --------------------------------------------------------------------------------------------------------
  variable() {
    const tok = this.expect("$");
    const name = this.tok;
    if (!WORDS.has(name.t)) this.fail("variable", { name: this.show(), hint: "" });
    this.next();
    let open = false; // is there an include that may have defined the name, or defined it again?
    for (let k = this.scopes.length - 1; k >= 0; k -= 1) {
      const define = this.scopes[k].get(name.v);
      open ||= this.scopes[k].open > (define?.n ?? -1);
      if (define) {
        define.used = true;
        if (open || define.loose) this.loose += 1;
        this.unfolded += weigh(define.node);
        if (this.unfolded > MAX_UNFOLDED) this.stop("tooManyElements", tok, { n: MAX_UNFOLDED });
        return { k: "var", name: name.v, node: define.node, tok };
      }
    }
    // Something, but nobody knows what.
    if (open) return { k: "lost", name: name.v, tok };
    const known = this.scopes.flatMap((scope) => [...scope.keys()]);
    const cut = known.find((k) => name.v.startsWith(k) && /^[-/.]/.test(name.v.slice(k.length)));
    return this.fail(cut ? "variableCut" : "variable", { name: name.v.slice(0, 60), hint: cut ?? near(name.v, known) ?? "" }, tok, name);
  }
  /** One value: number, name, address, range, prefix, "a|b", concatenation "a . b", or (list) "a,b". */
  value({ list }) {
    const tok = this.tok;
    if (this.is("{")) return this.setNode();
    if (this.is("@")) this.fail(this.nest ? "setInSet" : "unexpected", { got: this.show() });
    const parts = [this.range()];
    while (this.is(".")) {
      if (parts[0].k === "any") this.fail("unexpected", { got: "." }); // "*" stands for the whole key
      this.next();
      if (this.is("*")) this.fail("unexpected", { got: "*" });
      parts.push(this.range());
    }
    if (parts.length > 1) return { k: "concat", parts, tok };
    if (!list || !this.is(",")) return parts[0];
    const items = [parts[0]];
    while (this.take(",")) items.push(this.range());
    return { k: "list", items, tok };
  }
  range() {
    const tok = this.tok;
    if (this.take("*")) return { k: "any", tok };
    const from = this.bits();
    if (this.is("-") ) {
      this.next();
      const to = this.bits();
      if (this.is("/") || from.k === "prefix") this.fail("unexpected", { got: this.show() });
      return { k: "range", from, to, tok };
    }
    if (this.is("/") && this.peek().t === "num") {
      this.next();
      const len = this.next();
      const node = { k: "prefix", from, len: Number(len.v), tok, lenTok: len };
      if (node.len > 0xffffffff) this.beyond("number", len); // nft counts from 0 again
      if (this.is("-")) this.fail("unexpected", { got: this.show() });
      return node;
    }
    return from;
  }
  bits(level = 0) {
    // "|" binds weakest, then "^", then "&", then shifts: the same order as in nft.
    const OPS = [["|", "or"], ["^", "xor"], ["&", "and"], ["<<", "lshift"], [">>", "rshift"]];
    if (level >= OPS.length) return this.primary();
    this.nest += 1;
    if (this.nest > 200) this.beyond("tooDeep");
    let left = this.bits(level + 1);
    const [sign, word] = OPS[level];
    while (this.is(sign) || this.word(word)) {
      const tok = this.next();
      this.fieldAfter(tok);
      left = { k: "op", op: sign, a: left, b: this.bits(level + 1), tok };
    }
    this.nest -= 1;
    return left;
  }
  /** "meta mark | ip dscp": only the newest nft takes a field on the right-hand side. */
  fieldAfter(tok) {
    if (this.tok.t === "word" && (BARE_META.has(this.tok.v) || (this.peek().t === "word" && this.secondWords(this.tok.v)?.includes(this.peek().v)))) this.beyond("version", this.tok, { word: `${tok.v} ${this.tok.v}` });
  }
  primary() {
    const tok = this.tok;
    if (tok.t === "$") return this.variable();
    if (tok.t === "(") {
      this.next();
      const inner = this.bits();
      if (!this.take(")")) this.fail("expected", { want: ")", got: this.show() });
      return inner;
    }
    if (tok.t === "num") return { k: "num", v: this.next().v, tok };
    if (["ip4", "ip6", "mac", "quoted", "wild"].includes(tok.t)) return { k: tok.t, v: this.next().v, tok };
    if (tok.t === "word") {
      if (RESERVED.has(tok.v) && !VALUE_WORDS.has(tok.v)) this.fail("missingValue", { got: tok.v });
      if (RESERVED_SOMEWHERE.has(tok.v)) this.unsure.push({ reason: "reservedSomewhere", args: { word: tok.v }, line: tok.line, col: tok.col });
      return { k: "sym", v: this.next().v, tok };
    }
    if (this.atEnd()) this.fail("missingValue", { got: this.show() });
    return this.fail("unexpected", { got: this.show() });
  }

  // --- Rules ----------------------------------------------------------------------------------------------------------------
  rule() {
    const first = this.tok;
    const begin = this.i;
    const rule = { line: first.line, col: first.col, endLine: first.line, stmts: [], comment: null, text: "" };
    const { loose } = this;
    let closed = null; // the statement after which nothing may come
    while (!this.atEnd() && !this.is("}")) {
      const { tok, i: start } = this;
      if (this.word("comment")) {
        this.next();
        rule.comment = this.comment();
        if (!this.atEnd() && !this.is("}")) this.fail(this.word("comment") ? "twice" : "afterComment", { got: this.show(), word: "comment" });
        break;
      }
      let stmt;
      try {
        stmt = this.statement();
      } catch (beyond) {
        if (!(beyond instanceof Beyond)) throw beyond;
        // From here on the rule may do anything at all.
        stmt = { op: "opaque", reason: beyond.reason, args: beyond.args };
        this.i = start;
        this.skip();
      }
      Object.assign(stmt, { line: tok.line, col: tok.col, s: tok.s, e: this.tokens[this.i - 1].e });
      if (closed) this.fail("afterVerdict", { word: closed, got: this.show(tok) }, tok);
      if (["verdict", "reject", "nat"].includes(stmt.op) && stmt.verdict !== "continue") closed = stmt.word;
      rule.stmts.push(stmt);
      if (stmt.op === "opaque") break;
    }
    const last = this.tokens[Math.max(0, this.i - 1)];
    rule.endLine = last.line;
    rule.text = this.source.slice(first.s, last.e).replace(/\s*\n\s*/g, " ").slice(0, 400);
    if (rule.stmts.length === 0 && rule.comment === null) this.fail("statement", { got: this.show(), hint: "" });
    rule.loose = this.loose > loose;
    rule.names = this.names(begin);
    return rule;
  }

  verdict() {
    const tok = this.next();
    if (tok.v !== "jump" && tok.v !== "goto") return { op: "verdict", verdict: tok.v, word: tok.v, tok };
    if (this.is("{")) this.beyond("anonymousChain", tok);
    let target = this.tok;
    if (this.is("$")) {
      const { k, node } = this.variable();
      if (k === "lost") this.beyond("elsewhere", tok, { name: target.v });
      if (node.k !== "sym") this.fail("name", { what: "chain", got: this.show(target) }, target);
      target = { ...target, v: node.v };
    } else this.name("chain");
    return { op: "verdict", verdict: tok.v, word: tok.v, chain: target.v, tok, chainTok: target };
  }

  statement() {
    const tok = this.tok;
    if (tok.t === "@") this.beyond("raw", tok, { word: "@" });
    if (tok.t === "(") this.beyond("expression", tok);
    if (this.constantPart()) this.beyond("expression", tok);
    if (tok.t !== "word") this.fail("statement", { got: this.show(), hint: "" });
    if (VERDICTS.has(tok.v)) return this.verdict();
    switch (tok.v) {
      case "counter":
        return this.counter();
      case "log":
        return this.log();
      case "limit":
        return this.limit();
      case "reject":
        return this.reject();
      case "notrack":
        this.next();
        return { op: "notrack" };
      case "masquerade":
      case "redirect":
      case "snat":
      case "dnat":
        return this.nat();
      case "last":
        this.next();
        if (this.word("used")) this.beyond("statement", tok, { word: "last" });
        return { op: "noop", word: "last" };
      case "quota":
        this.next();
        if (this.word("name")) this.beyond("statement", tok, { word: "quota" });
        this.takeWord("over", "until");
        if (!this.take("num")) this.fail("expected", { want: "123", got: this.show() });
        if (!this.takeWord("bytes", "kbytes", "mbytes")) this.fail("expected", { want: "bytes | kbytes | mbytes", got: this.show() });
        if (this.word("used")) this.beyond("statement", tok, { word: "quota" });
        return { op: "maybe", word: "quota" };
      case "add":
      case "update":
      case "delete":
      case "set":
        return this.dynset();
      case "reset":
        // Takes an option out of the TCP header, which no rule here looks at.
        if (this.peek().v !== "tcp" || this.peek(2).v !== "option") this.fail("statement", { got: this.show(), hint: "" });
        if (!(this.peek(3).t === "num" ? Number(this.peek(3).v) < 256 : TCP_OPTIONS.has(this.peek(3).v))) this.beyond("statement", tok, { word: "reset tcp option" });
        this.i += 4;
        return { op: "noop", word: "reset tcp option", l4: 6 };
      case "ip":
      case "ip6":
      case "tcp":
        if (this.peek().v === "option" || (tok.v === "ip6" && this.peek().v === "nexthdr" && this.peek(2).v === "set")) return this.tcpOption(tok);
        break;
      default:
    }
    return this.match();
  }
  tcpOption(tok) {
    // "tcp option maxseg size set …" changes a field that no rule here looks at.
    if (tok.v === "tcp" && this.peek(2).v === "maxseg" && this.peek(3).v === "size" && this.peek(4).v === "set") {
      this.i += 5;
      if (this.takeWord("rt")) {
        if (!this.takeWord("mtu")) this.beyond("statement", tok, { word: "rt" });
      } else {
        const size = this.take("num") ?? this.beyond("expression", tok);
        if (Number(size.v) > 65535) this.fail("tooBig", { got: this.show(size), max: "65535" }, size);
      }
      return { op: "noop", word: "tcp option maxseg", l4: 6 };
    }
    return this.beyond("statement", tok, { word: `${tok.v} option` });
  }
  /** A number that changes nothing, but nft must be able to read it. */
  count() {
    const tok = this.take("num") ?? this.fail("expected", { want: "123", got: this.show() });
    if (Number(tok.v) >= 2 ** 64) this.beyond("number", tok);
    return tok;
  }
  counterNumbers() {
    let any = false;
    while (this.word("packets", "bytes")) {
      this.next();
      this.count();
      any = true;
    }
    return any;
  }
  counterBody() {
    this.next();
    while (!this.take("}")) {
      if (this.take("nl") || this.take(";")) continue;
      if (this.takeWord("comment")) this.comment();
      else if (this.takeWord("packets")) {
        this.count();
        if (!this.takeWord("bytes")) this.fail("expected", { want: "bytes", got: this.show() });
        this.count();
      } else this.fail("expected", { want: "packets … bytes … | }", got: this.show() });
    }
  }
  counter() {
    this.next();
    if (this.word("name")) {
      this.next();
      const nameTok = this.tok;
      // "counter name tcp dport map { 22 : "c" }": a map says which counter.
      if (nameTok.t === "word" && RESERVED.has(nameTok.v)) this.beyond("statement", nameTok, { word: "counter name … map" });
      const name = this.string();
      return { op: "noop", word: "counter", object: name, objectTok: nameTok };
    }
    this.counterNumbers();
    return { op: "noop", word: "counter" };
  }
  log() {
    const tok = this.next();
    let level = null;
    let group = null;
    let prefix = null;
    let flags = false;
    for (;;) {
      if (this.takeWord("prefix")) {
        prefix = this.tok;
        const text = this.string(["group", "level", "prefix", "queue-threshold", "snaplen"]);
        if (text.includes("$")) this.beyond("variableText", tok);
        if (byteLength(text) > 127) this.fail("longPrefix", {}, prefix);
        if (byteLength(text) === 127) this.beyond("version", tok, { word: "log prefix" }); // too long for nft 1.0.9
        if (text === "") this.beyond("emptyPrefix", tok);
      } else if (this.takeWord("level")) {
        level = this.tok;
        const word = this.string();
        if (!LOG_LEVELS.has(word)) this.fail("logLevel", { got: word.slice(0, 40), hint: word === "warning" ? "warn" : word === "error" ? "err" : near(word, LOG_LEVELS) ?? "" }, level);
      } else if (this.word("group", "snaplen", "queue-threshold")) {
        const word = this.next().v;
        this.count();
        group = word;
      } else if (this.takeWord("flags")) {
        flags = true;
        if (this.takeWord("all", "skuid", "ether")) continue;
        const kind = this.takeWord("tcp", "ip");
        const words = kind?.v === "tcp" ? ["sequence", "options"] : ["options"];
        if (!kind || !this.takeWord(...words)) this.fail("expected", { want: "all | skuid | ether | tcp … | ip options", got: this.show() });
        if (this.is(",")) {
          this.next();
          if (!this.takeWord(...words)) this.fail("unexpected", { got: this.show() });
        }
        // After the tcp flags most versions of nft no longer know these two words.
        if (kind.v === "tcp" && this.word("prefix", "level")) this.beyond("version", tok, { word: `log flags tcp … ${this.tok.v}` });
      } else break;
    }
    // For nft, snaplen and queue-threshold belong to a group as well.
    if (level && group) this.fail("levelGroup", { a: "level", b: group }, tok);
    if (flags && group) this.fail("levelGroup", { a: "flags", b: group }, tok);
    if (level?.v === "audit" && (prefix || flags)) this.fail("audit", {}, tok);
    return { op: "noop", word: "log" };
  }
  limit() {
    const tok = this.next();
    if (this.word("name")) this.beyond("statement", tok, { word: "limit name" });
    if (!this.takeWord("rate")) this.fail("expected", { want: "rate", got: this.show() });
    const over = Boolean(this.takeWord("over"));
    if (this.word("until")) this.beyond("version", tok, { word: "until" });
    const rateTok = this.tok;
    if (!this.take("num")) this.fail("expected", { want: "123", got: this.show() });
    const rate = Number(rateTok.v);
    if (rate === 0) this.fail("zeroRate", {}, rateTok);
    if (!Number.isSafeInteger(rate) || rate > 0xffffffff) this.beyond("number", tok);
    let scale = 0; // 0: packets, otherwise bytes per unit
    let unitTok = this.tok;
    if (this.word("bytes", "kbytes", "mbytes")) {
      scale = { b: 1, k: 1024, m: 1048576 }[this.next().v[0]];
      this.expect("/");
      unitTok = this.tok;
      this.take("word");
    } else if (this.take("/")) {
      unitTok = this.tok;
      this.take("word");
    } else if (this.tok.t === "word" && /^[km]?bytes\//.test(this.tok.v)) {
      const [bytes, unit] = this.next().v.split("/");
      scale = { b: 1, k: 1024, m: 1048576 }[bytes[0]];
      unitTok = { ...unitTok, v: unit };
      if (this.is("/")) this.beyond("statement", tok, { word: "limit" }); // nft reads "1 bytes/second / day", but as what?
    } else this.fail("rate", { got: this.show() });
    if (unitTok.v === "" && this.tok.t === "word" && Object.hasOwn(TIME_UNITS, this.tok.v)) this.beyond("version", tok, { word: "bytes/ …" }); // the newest nft takes the space
    if (!Object.hasOwn(TIME_UNITS, unitTok.v)) this.fail("rateUnit", { got: String(unitTok.v).slice(0, 40), hint: { s: "second", sec: "second", m: "minute", min: "minute", h: "hour", d: "day" }[unitTok.v] ?? near(String(unitTok.v), Object.keys(TIME_UNITS)) ?? "" }, unitTok);
    const limit = { op: "limit", word: "limit", over, rate, unit: unitTok.v, scale, burst: scale ? 0 : 5 };
    if (this.takeWord("burst")) {
      const burstTok = this.tok;
      if (!this.take("num")) this.fail("expected", { want: "123", got: this.show() });
      const burst = Number(burstTok.v);
      if (scale) {
        const unit = this.takeWord("bytes", "kbytes", "mbytes");
        if (!unit && /^[km]?bytes/.test(this.tok.v)) this.beyond("statement", tok, { word: "limit" });
        if (!unit) this.fail("expected", { want: "bytes | kbytes | mbytes", got: this.show() });
        limit.burst = burst * { b: 1, k: 1024, m: 1048576 }[unit.v[0]];
      } else {
        if (!this.takeWord("packets")) this.fail("expected", { want: "packets", got: this.show() });
        if (burst === 0) this.fail("zeroBurst", {}, burstTok);
        limit.burst = burst;
      }
      if (limit.burst > 0xffffffff) this.beyond("number", tok);
    }
    // The kernel counts in nanoseconds with 64 bits. Where that is not enough, newer kernels refuse and older ones count wrong.
    const time = BigInt(TIME_UNITS[limit.unit]) * 1000000000n;
    const most = scale ? time * BigInt(rate * scale + limit.burst) : (time / BigInt(rate)) * BigInt(limit.burst);
    if (most >= 1n << 64n) this.beyond("hugeLimit", tok);
    return limit;
  }
  reject() {
    const tok = this.next();
    const reject = { op: "reject", word: "reject", with: null, tok };
    if (!this.takeWord("with")) return reject;
    const kind = this.takeWord("icmp", "icmpv6", "icmpx", "tcp");
    if (!kind) this.fail("expected", { want: "icmp | icmpv6 | icmpx | tcp reset", got: this.show() });
    if (kind.v === "tcp") {
      if (!this.takeWord("reset")) this.fail("expected", { want: "reset", got: this.show() });
      return { ...reject, with: "tcp" };
    }
    this.takeWord("type");
    const codeTok = this.tok;
    const names = { icmp: ICMP_CODES, icmpv6: ICMP6_CODES, icmpx: ICMPX_CODES }[kind.v];
    if (this.is("num") || this.is("$")) this.beyond("rejectNumber", tok);
    const code = this.string();
    if (!(code in names)) this.fail("rejectCode", { got: code.slice(0, 40), kind: kind.v, hint: near(code, Object.keys(names)) ?? "", list: Object.keys(names).join(", ") }, codeTok);
    return { ...reject, with: kind.v, code, codeTok };
  }

  nat() {
    const tok = this.next();
    const nat = { op: "nat", word: tok.v, kind: tok.v, fam: null, addr: null, port: null, tok, many: false };
    if (tok.v === "snat" || tok.v === "dnat") {
      const fam = this.takeWord("ip", "ip6");
      if (fam) nat.fam = fam.v === "ip" ? 4 : 6;
      if (this.word("prefix", "addr", "interval")) this.beyond("natForm", tok, { word: this.tok.v });
      if (!this.takeWord("to") && fam) this.beyond("natMap", tok); // otherwise nft takes the address without it too
      nat.addrTok = this.tok;
      if (!this.is(":")) {
        if (this.tok.t === "word") this.beyond("natMap", tok);
        nat.addr = this.range();
        if (this.word("map")) this.beyond("natMap", tok);
      }
      if (this.take(":")) nat.port = this.range();
    } else if (this.takeWord("to")) {
      nat.addrTok = this.tok;
      if (!this.take(":") && tok.v === "masquerade") this.fail("expected", { want: ":", got: this.show() });
      if (this.tok.t === "word") this.beyond("natMap", tok);
      nat.port = this.range();
    }
    while (this.takeWord("random", "fully-random", "persistent")) {
      if (nat.port) nat.many = true;
      if (!this.is(",")) break;
      this.next();
      if (!this.word("random", "fully-random", "persistent")) this.fail("unexpected", { got: this.show() });
    }
    if (this.word("random", "fully-random", "persistent")) this.beyond("natForm", tok, { word: this.tok.v });
    return nat;
  }

  /** add @seen { ip saddr limit rate over 5/minute } */
  dynset() {
    const tok = this.next();
    // The old way of writing it: set add ip saddr @seen
    const old = tok.v === "set";
    const verb = old ? this.takeWord("add", "update", "delete")?.v : tok.v;
    if (old && verb && !["add", "update", "delete"].includes(verb)) this.fail("statement", { got: "set", hint: "" }, tok);
    let nameTok = null;
    const target = () => {
      if (this.is("$")) this.beyond("statement", tok, { word: `${verb} $` });
      if (!this.take("@")) this.fail("statement", { got: this.show(tok), hint: "" }, tok);
      nameTok = this.tok;
      return this.name("set");
    };
    if (!verb) this.fail("statement", { got: this.show(tok), hint: "" }, tok);
    let name = old ? "" : target();
    if (!old) this.expect("{");
    const parts = [this.keyPart()];
    while (this.take(".")) parts.push(this.keyPart());
    for (;;) {
      if (this.takeWord("timeout", "expires")) this.time();
      else if (this.word("comment")) this.beyond("statement", tok, { word: `${verb} … comment` });
      else break;
    }
    const inner = [];
    if (old) name = target();
    else
    while (this.word("limit", "counter", "ct", "quota", "last")) {
      if (this.word("ct")) {
        this.next();
        if (!this.takeWord("count")) this.fail("expected", { want: "count", got: this.show() });
        this.takeWord("over");
        this.count();
        inner.push({ op: "maybe", word: "ct count" });
      } else inner.push(this.statement());
    }
    if (!old && this.is(":")) this.beyond("statement", tok, { word: `${tok.v} @` });
    if (!old && !this.take("}")) this.fail("expected", { want: "}", got: this.show() });
    return { op: "dynset", word: `${verb} @${name}`.slice(0, 60), verb, set: name, nameTok, parts, inner };
  }
  /** One part of the key of a dynamic set: something in the packet, or a value of its own. */
  keyPart() {
    const { tok } = this;
    const word = tok.t === "word";
    if (word && (BARE_META.has(tok.v) || this.secondWords(tok.v) || OTHER_STATEMENTS.has(tok.v))) return this.selector();
    if (word && this.peek().t === "word" && !["timeout", "expires", "comment", "limit", "counter", "ct", "quota", "last"].includes(this.peek().v)) return this.selector(); // a slip such as "sadr"
    return { constant: this.range(), tok };
  }

  // --- Matches --------------------------------------------------------------------------------------------------------------------
  /** What a rule looks at: { key } (computed), { known } (nft knows it, the page does not compute it), with bit operations. */
  selector() {
    const tok = this.tok;
    if (tok.t !== "word") {
      if (tok.t === "@") this.beyond("raw", tok, { word: "@" });
      if (tok.t === "(") this.beyond("expression", tok);
      this.fail("selector", { got: this.show(), hint: "" });
    }
    let first = tok.v;
    let second;
    let words = 2;
    if (BARE_META.has(first)) {
      second = first;
      first = "meta";
      words = 1;
    } else {
      if (OTHER_STATEMENTS.has(first) && !KNOWN_SELECTORS[first]) this.beyond("statement", tok, { word: first });
      const seconds = this.secondWords(first);
      if (!seconds) this.fail("statement", { got: first.slice(0, 40), hint: near(first, [...VERDICTS, ...BARE_META, "ip", "ip6", "tcp", "udp", "icmp", "icmpv6", "ct", "meta", "th", "counter", "log", "limit", "reject", "masquerade", "redirect", "snat", "dnat"]) ?? "" });
      const sub = this.peek();
      if (first === "ct" && ["original", "reply"].includes(sub.v)) this.beyond("statement", tok, { word: `ct ${sub.v}` });
      if ((first === "ip" || first === "tcp" || first === "sctp") && ["option", "chunk"].includes(sub.v)) this.beyond("statement", tok, { word: `${first} ${sub.v}` });
      if (sub.t !== "word" || !seconds.includes(sub.v)) {
        this.next();
        if (sub.t === "word" && first === "ct" && ["count", "timeout", "expectation", "event", "label", "secmark"].includes(sub.v)) this.beyond("statement", tok, { word: `ct ${sub.v}` });
        if (sub.t === "word" && first === "meta" && ["ipsec", "secpath", "broute"].includes(sub.v)) this.beyond("statement", tok, { word: `meta ${sub.v}` });
        this.fail("field", { word: first, got: this.show(), hint: sub.t === "word" ? near(sub.v, seconds) ?? "" : "", list: seconds.slice(0, 12).join(", ") });
      }
      second = sub.v;
    }
    this.i += words;
    const key = `${first} ${second}`;
    const part = Object.hasOwn(SELECTORS, key) ? { key, ops: [], tok } : { key: null, known: key, first, ops: [], tok };
    // Bit operations: "tcp flags & (fin|syn)". "&" binds tighter than "|", as in nft.
    while (["&", "|", "^", "<<", ">>"].includes(this.tok.t) || this.word("and", "or", "xor", "lshift", "rshift")) {
      const opTok = this.next();
      const op = { and: "&", or: "|", xor: "^", lshift: "<<", rshift: ">>" }[opTok.v] ?? opTok.t;
      this.fieldAfter(opTok);
      const LEVEL = { "|": 1, "^": 2, "&": 3, "<<": 4, ">>": 4 };
      const node = this.bits(LEVEL[op] === 4 ? 5 : LEVEL[op]);
      if (part.ops.some((o) => LEVEL[o.op] < LEVEL[op])) this.beyond("expression", opTok);
      if (part.ops.length >= 16) this.beyond("expression", opTok);
      part.ops.push({ op, node, tok: opTok });
    }
    return part;
  }
  /** "ip saddr . 22 @s": a constant among the fields of a key. */
  constantPart() {
    const { t, v } = this.tok;
    return (["num", "ip4", "ip6", "mac", "quoted"].includes(t) && this.peek().t === ".") || (t === "word" && !RESERVED.has(v) && (this.peek().t === "." || this.peek().t === "@") && !this.secondWords(v));
  }
  secondWords(first) {
    const own = Object.keys(SELECTORS).filter((k) => k.startsWith(`${first} `)).map((k) => k.slice(first.length + 1));
    const other = Object.hasOwn(KNOWN_SELECTORS, first) ? KNOWN_SELECTORS[first] : [];
    return own.length || other.length ? [...own, ...other] : null;
  }

  match() {
    const tok = this.tok;
    if (tok.v === "ct" && this.peek().v === "count") {
      this.i += 2;
      this.takeWord("over");
      if (this.word("name")) this.beyond("statement", tok, { word: "ct count name" });
      this.count();
      return { op: "maybe", word: "ct count" };
    }
    const parts = [this.selector()];
    while (this.take(".")) {
      if (["num", "ip4", "ip6", "mac", "quoted", "$"].includes(this.tok.t) || this.constantPart()) this.beyond("expression", this.tok);
      parts.push(this.selector());
    }
    const word = parts.map((p) => p.key ?? p.known).join(" . ");
    if (this.word("set")) return this.assign(parts, tok);
    if (this.takeWord("vmap")) {
      const map = this.mapNode();
      return { op: "vmap", word: `${word} vmap`, parts, map, tok };
    }
    if (this.word("map")) this.beyond("statement", tok, { word: "map" });
    const rel = { op: "match", word, parts, rel: "", tok };
    const relTok = this.tok;
    if (this.takeWord("not")) rel.rel = "!";
    else if (["==", "!=", "<", ">", "<=", ">=", "!"].includes(relTok.t)) rel.rel = this.next().t;
    else if (this.word("eq", "ne", "lt", "gt", "le", "ge")) rel.rel = { eq: "==", ne: "!=", lt: "<", gt: ">", le: "<=", ge: ">=" }[this.next().v];
    rel.relTok = relTok;
    if (this.is("@")) {
      this.next();
      const nameTok = this.tok;
      rel.set = this.name("set");
      rel.setTok = nameTok;
      return rel;
    }
    rel.value = this.is("{") ? this.setNode() : this.value({ list: true });
    // "tcp flags syn / fin,syn,rst,ack"
    if (this.is("/")) {
      const slash = this.next();
      const mask = [this.bits()];
      while (this.take(",")) mask.push(this.bits());
      if (mask.length < 2) this.fail("flagMask", {}, slash);
      rel.maskList = { k: "list", items: mask, tok: slash };
    }
    return rel;
  }
  mapNode() {
    if (this.take("@")) {
      const nameTok = this.tok;
      return { ref: this.name("map"), tok: nameTok };
    }
    if (this.is("$")) this.beyond("variableMap", this.tok);
    if (!this.is("{")) this.fail("expected", { want: "{", got: this.show() });
    return this.setNode();
  }
  assign(parts, tok) {
    this.next(); // set
    const [part] = parts;
    const key = part.key ?? part.known;
    if (parts.length > 1 || part.ops.length) this.fail("unexpected", { got: "set" }, tok);
    const word = `${key} set`;
    const first = this.tok;
    if (key === "ct helper") {
      if (first.t !== "quoted" && (first.t !== "word" || RESERVED.has(first.v))) this.beyond("assign", tok, { word: key });
      return { op: "maybe", word, object: this.next().v, objectType: "ct helper", objectTok: first };
    }
    if (key === "meta nftrace") {
      if (!this.take("num")) this.beyond("assign", tok, { word: key });
      if (Number(first.v) > 1) this.fail("expected", { want: "0 | 1", got: this.show(first) }, first);
      return { op: "maybe", word };
    }
    if (key === "meta priority") {
      // A number, "none", "root" or a class such as 1:20, in base 16.
      const [colon, last] = [this.peek(), this.peek(2)];
      const isClass = [first, last].every((part) => ["num", "word"].includes(part.t) && /^[0-9a-f]{1,4}$/.test(part.v)) && first.e === colon.s && colon.e === last.s;
      if (colon.t === ":" && isClass) this.i += 3;
      else if (!this.takeWord("none", "root") && !(this.take("num") && Number(first.v) <= 0xffffffff)) this.beyond("assign", tok, { word: key });
      if (["|", "&", "^", "<<", ">>", ":", "-", "/"].includes(this.tok.t)) this.beyond("assign", tok, { word: key });
      return { op: "maybe", word };
    }
    if (key !== "meta mark" && key !== "ct mark") this.beyond("assign", tok, { word: key });
    const target = key === "meta mark" ? "mark" : "ctMark";
    let source = null;
    if (this.tok.t === "word" && (this.word("mark", "meta", "ct"))) {
      source = this.selector();
      if (!["meta mark", "ct mark"].includes(source.key)) this.beyond("assign", tok, { word: key });
      if (this.word("map") || this.is(".")) this.beyond("assign", tok, { word: key });
      return { op: "setmark", word: `${key} set`, target, source, value: null, tok };
    }
    if (this.is("(") || (this.tok.t === "word")) this.beyond("assign", tok, { word: key });
    if (this.is("{")) this.fail("unexpected", { got: this.show() });
    const value = this.bits();
    if (this.word("map") || this.is("-") || this.is("/") || this.is(".")) this.beyond("assign", tok, { word: key });
    return { op: "setmark", word: `${key} set`, target, source, value, tok };
  }
}

/** Returns { commands, errors, defines, unsure, tooLong }. An error: { code, args, line, col, end }. */
export function parse(source) {
  return new Parser(source).file();
}
