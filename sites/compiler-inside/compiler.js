// A small but complete compiler: text to words, words to a tree, the tree to bytes. Every part remembers which piece
// of the text it came from as [from, to]. Errors are thrown as Trouble with the name of a text and a place.

export class Trouble extends Error {
  constructor(id, span, words = {}) {
    super(id);
    Object.assign(this, { id, span, words });
  }
}
export const LONGEST = 3000; // characters
const DEEPEST = 60; // brackets inside brackets
const KEYWORDS = new Set(["let", "print", "if", "else", "while", "fn", "return"]);
const SIGNS = ["==", "!=", "<=", ">=", "&&", "||", "+", "-", "*", "/", "%", "<", ">", "=", "!", "(", ")", "{", "}", ",", ";"];

// ---- 1. Words -------------------------------------------------------------------------------------

/** kind: number, name, word (a word of the language), text or sign. */
export function scan(source) {
  if (source.length > LONGEST) throw new Trouble("long", [LONGEST, LONGEST], { n: LONGEST });
  const out = [];
  let i = 0;
  while (i < source.length) {
    const rest = source.slice(i);
    const skip = rest.match(/^(?:\s+|\/\/[^\n]*)/u);
    if (skip) {
      i += skip[0].length;
      continue;
    }
    const m = rest.match(/^(?<number>\d+)|^(?<name>[\p{L}_][\p{L}\p{N}_]*)|^(?<text>"[^"\n]*")/u);
    if (m) {
      const text = m[0];
      if (m.groups.number && (Number(text) > 2147483647 || /^[\p{L}_]/u.test(source.slice(i + text.length, i + text.length + 1)))) throw new Trouble(Number(text) > 2147483647 ? "big" : "mixed", [i, i + text.length]);
      const kind = m.groups.number ? "number" : m.groups.text ? "text" : KEYWORDS.has(text) ? "word" : "name";
      out.push({ kind, text, span: [i, i + text.length] });
      i += text.length;
      continue;
    }
    const sign = SIGNS.find((s) => rest.startsWith(s));
    if (!sign) throw new Trouble(rest[0] === '"' ? "openText" : "letter", [i, i + 1], { c: [...rest][0] });
    out.push({ kind: "sign", text: sign, span: [i, i + sign.length] });
    i += sign.length;
  }
  return out;
}

// ---- 2. The tree ----------------------------------------------------------------------------------

/** How hard each sign holds on to what is beside it. */
export const STRENGTH = Object.freeze({ "||": 1, "&&": 2, "==": 3, "!=": 3, "<": 4, "<=": 4, ">": 4, ">=": 4, "+": 5, "-": 5, "*": 6, "/": 6, "%": 6 });
export function parse(tokens, end = 0) {
  let at = 0;
  let deep = 0;
  const peek = (text) => tokens[at]?.text === text && tokens[at].kind !== "text";
  const place = () => tokens[at]?.span ?? [end, end];
  const last = () => tokens[at - 1].span[1];
  const need = (text) => {
    // A missing ; belongs to the end of what came before, not to the next line.
    if (!peek(text)) throw new Trouble("need", text === ";" && at ? [last(), last()] : place(), { c: text, got: tokens[at]?.text ?? "" });
    at += 1;
  };
  const name = () => {
    if (tokens[at]?.kind !== "name") throw new Trouble("name", place(), { got: tokens[at]?.text ?? "" });
    at += 1;
    return tokens[at - 1].text;
  };
  const inner = (work) => {
    deep += 1;
    if (deep > DEEPEST) throw new Trouble("deep", place());
    const out = work();
    deep -= 1;
    return out;
  };
  const single = () => {
    const t = tokens[at];
    const from = place()[0];
    if (!t) throw new Trouble("value", place());
    if (peek("-") || peek("!")) {
      at += 1;
      const value = inner(single);
      return { kind: "unary", op: t.text, kids: [value], span: [from, value.span[1]] };
    }
    if (peek("(")) {
      at += 1;
      const e = inner(() => sum(1));
      need(")");
      return { ...e, span: [from, last()] };
    }
    if (t.kind === "number") {
      at += 1;
      return { kind: "num", value: Number(t.text), kids: [], span: t.span };
    }
    if (t.kind !== "name") throw new Trouble(t.kind === "text" ? "textHere" : "value", t.span, { got: t.text });
    at += 1;
    if (!peek("(")) return { kind: "name", name: t.text, kids: [], span: t.span };
    at += 1;
    const kids = [];
    while (!peek(")")) {
      kids.push(inner(() => sum(1)));
      if (!peek(")")) need(",");
    }
    need(")");
    return { kind: "call", name: t.text, kids, span: [from, last()], at: t.span };
  };
  /** Everything held together by signs at least this strong. */
  const sum = (least) => {
    let left = single();
    while (tokens[at]?.kind === "sign" && STRENGTH[tokens[at].text] >= least) {
      const op = tokens[at].text;
      at += 1;
      const right = inner(() => sum(STRENGTH[op] + 1));
      left = { kind: "binary", op, kids: [left, right], span: [left.span[0], right.span[1]] };
    }
    return left;
  };
  const block = () => inner(() => {
    const from = place()[0];
    need("{");
    const kids = [];
    while (!peek("}")) {
      if (at >= tokens.length) throw new Trouble("need", place(), { c: "}", got: "" });
      kids.push(statement(false));
    }
    at += 1;
    return { kind: "block", kids, span: [from, last()] };
  });
  const statement = (top) => {
    const from = place()[0];
    const done = (node) => ({ ...node, span: [from, last()] });
    if (peek("fn")) {
      if (!top) throw new Trouble("fnInside", place());
      at += 1;
      const at_ = place();
      const id = name();
      need("(");
      const params = [];
      while (!peek(")")) {
        const spot = place();
        const p = name();
        if (params.includes(p)) throw new Trouble("twice", spot, { name: p });
        params.push(p);
        if (!peek(")")) need(",");
      }
      need(")");
      return done({ kind: "fn", name: id, params, kids: [block()], at: at_ });
    }
    if (peek("let")) {
      at += 1;
      const spot = place();
      const id = name();
      need("=");
      const e = sum(1);
      need(";");
      return done({ kind: "let", name: id, kids: [e], at: spot });
    }
    if (peek("print")) {
      at += 1;
      if (tokens[at]?.kind === "text") {
        const { text } = tokens[at];
        at += 1;
        need(";");
        return done({ kind: "say", text: text.slice(1, -1), kids: [] });
      }
      const e = sum(1);
      need(";");
      return done({ kind: "print", kids: [e] });
    }
    if (peek("if")) {
      at += 1;
      need("(");
      const kids = [sum(1)];
      need(")");
      kids.push(block());
      if (peek("else")) {
        at += 1;
        kids.push(peek("if") ? inner(() => {
          const s = statement(false);
          return { kind: "block", kids: [s], span: s.span };
        }) : block());
      }
      return done({ kind: "if", kids });
    }
    if (peek("while")) {
      at += 1;
      need("(");
      const test = sum(1);
      need(")");
      return done({ kind: "while", kids: [test, block()] });
    }
    if (peek("return")) {
      at += 1;
      const e = sum(1);
      need(";");
      return done({ kind: "return", kids: [e] });
    }
    if (tokens[at]?.kind === "name" && tokens[at + 1]?.text === "=") {
      const spot = place();
      const id = name();
      at += 1;
      const e = sum(1);
      need(";");
      return done({ kind: "set", name: id, kids: [e], at: spot });
    }
    if (tokens[at]?.kind === "name" && tokens[at + 1]?.text === "(") {
      const e = sum(1);
      need(";");
      return done({ kind: "do", kids: [e] });
    }
    throw new Trouble("start", place(), { got: tokens[at]?.text ?? "" });
  };
  const kids = [];
  while (at < tokens.length) kids.push(statement(true));
  return { kind: "program", kids, span: [0, end] };
}
export const count = (node) => 1 + node.kids.reduce((s, k) => s + count(k), 0);

// ---- 3. Making the tree smaller -------------------------------------------------------------------

/** One calculation with whole numbers of 32 bits. Null when there is no answer. */
export function reckon(op, a, b) {
  switch (op) {
    case "+": return (a + b) | 0;
    case "-": return (a - b) | 0;
    case "*": return Math.imul(a, b);
    case "/": return b === 0 ? null : (a / b) | 0;
    case "%": return b === 0 ? null : (a % b) | 0;
    case "==": return a === b ? 1 : 0;
    case "!=": return a !== b ? 1 : 0;
    case "<": return a < b ? 1 : 0;
    case "<=": return a <= b ? 1 : 0;
    case ">": return a > b ? 1 : 0;
    default: return a >= b ? 1 : 0;
  }
}
const calls = (node) => node.kind === "call" || ["/", "%"].includes(node.op) || node.kids.some(calls);
/** Does what can be done in advance: sums of known numbers, and branches that can never be taken. */
export function shrink(node) {
  const kids = node.kids.map(shrink).filter(Boolean);
  const n = { ...node, kids };
  const num = (value) => ({ kind: "num", value, kids: [], span: node.span, was: true });
  if (n.kind === "unary" && kids[0].kind === "num") return num(n.op === "-" ? -kids[0].value | 0 : kids[0].value ? 0 : 1);
  if (n.kind === "binary") {
    const [a, b] = kids;
    const [x, y] = [a, b].map((k) => (k.kind === "num" ? k.value : null));
    if (n.op === "&&" && x !== null) return x ? { kind: "binary", op: "!=", kids: [b, num(0)], span: node.span } : num(0);
    if (n.op === "||" && x !== null) return x ? num(1) : { kind: "binary", op: "!=", kids: [b, num(0)], span: node.span };
    if (STRENGTH[n.op] > 2 && x !== null && y !== null && reckon(n.op, x, y) !== null) return num(reckon(n.op, x, y));
    if ((n.op === "+" && y === 0) || (n.op === "-" && y === 0) || (n.op === "*" && y === 1) || (n.op === "/" && y === 1)) return { ...a, span: node.span };
    if ((n.op === "+" && x === 0) || (n.op === "*" && x === 1)) return { ...b, span: node.span };
    if (n.op === "*" && ((x === 0 && !calls(b)) || (y === 0 && !calls(a)))) return num(0);
  }
  if (n.kind === "if" && kids[0].kind === "num") return kids[0].value ? kids[1] : kids[2] ?? null;
  if (n.kind === "while" && kids[0].kind === "num" && !kids[0].value) return null;
  if (["block", "program"].includes(n.kind)) {
    const stop = kids.findIndex((k) => k.kind === "return");
    if (stop >= 0) n.kids = kids.slice(0, stop + 1);
  }
  return n;
}

// ---- 4. Instructions ------------------------------------------------------------------------------

/** Every instruction: its number and how many bytes follow it. */
export const OPS = Object.freeze(Object.fromEntries([["HALT", 0], ["PUSH", 4], ["LOAD", 1], ["STORE", 1], ["POP", 0], ["ADD", 0], ["SUB", 0], ["MUL", 0], ["DIV", 0], ["MOD", 0], ["EQ", 0], ["NE", 0], ["LT", 0], ["LE", 0], ["GT", 0], ["GE", 0], ["NOT", 0], ["NEG", 0], ["JMP", 2], ["JZ", 2], ["PRINT", 0], ["SAY", 1], ["CALL", 2], ["ENTER", 2], ["RET", 0]].map(([name, size], i) => [name, { code: i, size }])));
export const NAMES = Object.freeze(Object.keys(OPS));
const SIGN_OP = Object.freeze({ "+": "ADD", "-": "SUB", "*": "MUL", "/": "DIV", "%": "MOD", "==": "EQ", "!=": "NE", "<": "LT", "<=": "LE", ">": "GT", ">=": "GE" });
export const OP_SIGN = Object.freeze(Object.fromEntries(Object.entries(SIGN_OP).map(([a, b]) => [b, a])));
const near = (word, list) => list.find((w) => w !== word && (w.toLowerCase() === word.toLowerCase() || (Math.abs(w.length - word.length) <= 1 && word.length > 2 && [...word].filter((c) => w.includes(c)).length >= word.length - 1)));

/** Walks the tree and writes instructions as { op, arg, span, note, node, address, bytes }. */
export function generate(tree) {
  const out = [];
  const texts = [];
  const fns = new Map();
  let node = tree; // the part of the tree that is being translated
  const emit = (op, span, arg = null, note = "") => {
    out.push({ op, arg, span, note, node });
    return out.at(-1);
  };
  const label = () => ({ to: null });
  const put = (l) => {
    l.to = out.length;
  };
  for (const n of tree.kids) if (n.kind === "fn") {
    if (fns.has(n.name)) throw new Trouble("twice", n.at, { name: n.name });
    fns.set(n.name, { params: n.params.length, start: label() });
  }
  let scopes = [];
  let slots = 0;
  let vars = [];
  let inFn = false;
  const find = (name) => scopes.findLast((s) => s.has(name))?.get(name);
  const known = (name, span) => {
    const slot = find(name);
    if (slot === undefined) {
      const guess = near(name, scopes.flatMap((s) => [...s.keys()]));
      throw new Trouble(guess ? "unknownNear" : inFn ? "unknownFn" : "unknown", span, { name, guess });
    }
    return slot;
  };
  const make = (name, span) => {
    if (scopes.at(-1).has(name)) throw new Trouble("twice", span, { name });
    if (slots > 255) throw new Trouble("many", span);
    scopes.at(-1).set(name, slots);
    vars.push(name);
    slots += 1;
    return slots - 1;
  };
  const body = (kids) => {
    scopes.push(new Map());
    kids.forEach(walk);
    scopes.pop();
  };
  const walk = (n) => {
    const before = node;
    node = n;
    visit(n);
    node = before;
  };
  const visit = (n) => {
    const [a, b, c] = n.kids;
    switch (n.kind) {
      case "num": emit("PUSH", n.span, n.value); break;
      case "name": emit("LOAD", n.span, known(n.name, n.span), n.name); break;
      case "unary": walk(a); emit(n.op === "-" ? "NEG" : "NOT", n.span); break;
      case "binary": {
        walk(a);
        if (n.op !== "&&" && n.op !== "||") {
          walk(b);
          emit(SIGN_OP[n.op], n.span);
          break;
        }
        // The right side is skipped when the left side has already settled the answer.
        const [other, end] = [label(), label()];
        if (n.op === "||") emit("NOT", n.span);
        emit("JZ", n.span, other);
        walk(b);
        emit("NOT", n.span);
        emit("NOT", n.span);
        emit("JMP", n.span, end);
        put(other);
        emit("PUSH", n.span, n.op === "||" ? 1 : 0);
        put(end);
        break;
      }
      case "call": {
        const f = fns.get(n.name);
        if (!f) throw new Trouble("noFn", n.at, { name: n.name });
        if (f.params !== n.kids.length) throw new Trouble("args", n.span, { name: n.name, n: f.params, m: n.kids.length });
        n.kids.forEach(walk);
        emit("CALL", n.span, f.start, n.name);
        break;
      }
      case "let": walk(a); emit("STORE", n.span, make(n.name, n.at), n.name); break;
      case "set": {
        const slot = known(n.name, n.at);
        walk(a);
        emit("STORE", n.span, slot, n.name);
        break;
      }
      case "print": walk(a); emit("PRINT", n.span); break;
      case "say":
        if (texts.length > 255) throw new Trouble("many", n.span);
        texts.push(n.text);
        emit("SAY", n.span, texts.length - 1, `"${n.text}"`);
        break;
      case "do": walk(a); emit("POP", n.span); break;
      case "return":
        if (!inFn) throw new Trouble("return", n.span);
        walk(a);
        emit("RET", n.span);
        break;
      case "block": body(n.kids); break;
      case "if": {
        const [other, end] = [label(), label()];
        walk(a);
        emit("JZ", a.span, other);
        walk(b);
        if (c) emit("JMP", n.span, end);
        put(other);
        if (c) walk(c);
        put(end);
        break;
      }
      case "while": {
        const [again, end] = [label(), label()];
        put(again);
        walk(a);
        emit("JZ", a.span, end);
        walk(b);
        emit("JMP", n.span, again);
        put(end);
        break;
      }
      default: throw new Error(n.kind);
    }
  };
  const names = [];
  const part = (name, params, kids, span, start) => {
    scopes = [new Map()];
    slots = 0;
    vars = [];
    if (start) put(start);
    const enter = emit("ENTER", span, [params.length, 0], name);
    params.forEach((p) => make(p, span));
    kids.forEach(walk);
    enter.arg[1] = slots;
    names.push([enter, { name, vars }]);
  };
  part("", [], tree.kids.filter((n) => n.kind !== "fn"), tree.span);
  emit("HALT", [tree.span[1], tree.span[1]]);
  inFn = true;
  for (const n of tree.kids) if (n.kind === "fn") {
    node = n;
    part(n.name, n.params, n.kids[0].kids, n.span, fns.get(n.name).start);
    // A function that reaches its end without return gives 0.
    if (n.kids[0].kids.at(-1)?.kind !== "return") {
      emit("PUSH", [n.span[1] - 1, n.span[1]], 0);
      emit("RET", [n.span[1] - 1, n.span[1]]);
    }
  }
  // Places for all instructions, and then the bytes.
  let address = 0;
  for (const i of out) {
    i.address = address;
    address += 1 + OPS[i.op].size;
  }
  if (address > 65535) throw new Trouble("many", tree.span);
  for (const i of out) {
    if (["JMP", "JZ", "CALL"].includes(i.op)) i.arg = out[i.arg.to].address;
    const { code, size } = OPS[i.op];
    i.bytes = [code, ...(i.op === "ENTER" ? i.arg : size === 4 ? [24, 16, 8, 0].map((s) => (i.arg >> s) & 255) : size === 2 ? [i.arg >> 8, i.arg & 255] : size === 1 ? [i.arg] : [])];
  }
  return { list: out, texts, fns: new Map(names.map(([enter, f]) => [enter.address, f])), bytes: Uint8Array.from(out.flatMap((i) => i.bytes)) };
}
/** All the steps. Gives { tokens, tree, small, code } or, when something is wrong, what was reached and trouble. */
export function compile(source, { optimise = false } = {}) {
  const r = { source, tokens: [], tree: null, small: null, code: null, trouble: null };
  try {
    r.tokens = scan(source);
    r.tree = parse(r.tokens, source.length);
    r.plain = generate(r.tree); // the whole program is checked, also the parts that are optimised away
    r.small = optimise ? shrink(r.tree) : r.tree;
    r.code = optimise ? generate(r.small) : r.plain;
  } catch (e) {
    if (!(e instanceof Trouble)) throw e;
    r.trouble = e;
  }
  return r;
}
/** The parts of a tree in the order the parser finishes them: the smallest first. */
export const finished = (node) => [...node.kids.flatMap(finished), node];
/** The smallest part of a tree that covers a place in the text. */
export function covering(node, [from, to]) {
  if (!node || node.span[0] > from || node.span[1] < to) return null;
  for (const k of node.kids) {
    const inside = covering(k, [from, to]);
    if (inside) return inside;
  }
  return node;
}
