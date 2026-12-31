// The compiler against known answers, and against JavaScript's own arithmetic for random calculations.
import { expect, test } from "@playwright/test";
import { compile, count, covering, finished, LONGEST, OPS, scan, shrink } from "../compiler.js";
import { EXAMPLES } from "../examples.js";
import { GOALS } from "../goals.js";
import { DEEP, finish, LINES } from "../machine.js";
import { layout } from "../scene.js";
import { dice } from "../paint.js";
import { EN } from "../text-en.js";
import { SV } from "../text-sv.js";

const run = (source, optimise = false) => {
  const r = compile(source, { optimise });
  if (r.trouble) return { trouble: r.trouble.id, span: r.trouble.span, words: r.trouble.words };
  const m = finish(r.code);
  return { out: m.out.join(" "), over: m.over, left: m.stack.length, r, m };
};
const both = (source) => {
  const [a, b] = [run(source), run(source, true)];
  expect(b.out).toBe(a.out);
  expect(b.over).toBe(a.over);
  expect(b.r.code.bytes.length).toBeLessThanOrEqual(a.r.code.bytes.length);
  return a;
};

test("the examples give the right answers, also when they are shortened", () => {
  expect(both(EXAMPLES.sum).out).toBe("14");
  expect(both(EXAMPLES.loop).out).toBe("5 4 3 2 1 Go!");
  expect(both(EXAMPLES.fizz).out).toBe(Array.from({ length: 15 }, (_, i) => ((i + 1) % 15 === 0 ? "FizzBuzz" : (i + 1) % 3 === 0 ? "Fizz" : (i + 1) % 5 === 0 ? "Buzz" : i + 1)).join(" "));
  expect(both(EXAMPLES.fact).out).toBe("3628800");
  expect(both(EXAMPLES.primes).out).toBe("2 3 5 7 11 13 17 19 23 29 31 37 41 43 47");
  expect(both(EXAMPLES.waste).out).toBe("604800");
  expect(run(EXAMPLES.wrong)).toMatchObject({ trouble: "unknownNear", words: { name: "prise", guess: "price" } });
});
test("the words cover the whole text except spaces and comments", () => {
  for (const s of Object.values(EXAMPLES)) {
    for (const t of scan(s)) expect(s.slice(...t.span)).toBe(t.text);
    expect(scan(s).map((t) => t.text).join("")).toBe(s.replace(/"[^"]*"/g, (m) => m.replaceAll(" ", "\0")).replace(/\s/g, "").replaceAll("\0", " "));
  }
  expect(scan("a<=b // c < d\n!=").map((t) => t.text)).toEqual(["a", "<=", "b", "!="]);
  expect(run("let år = 3; let väg_2 = år * 2; print väg_2;").out).toBe("6");
});
test("signs hold on as hard as they should", () => {
  for (const [s, want] of [["2+3*4", 14], ["(2+3)*4", 20], ["10-3-2", 5], ["100/5/2", 10], ["-7/2", -3], ["-7%3", -1], ["1<2==1", 1], ["1||0&&0", 1], ["!0+1", 2], ["- -3", 3], ["2147483647+1", -2147483648], ["65536*65536", 0], ["5&&7", 1], ["0||9", 1]]) expect(both(`print ${s};`).out, s).toBe(String(want));
});
test("a thousand random calculations match JavaScript", () => {
  const roll = dice(7);
  const make = (d) => {
    if (d === 0 || roll() < 0.2) return String(Math.floor(roll() * 20));
    const op = ["+", "-", "*", "<", "<=", ">", ">=", "==", "!=", "&&", "||"][Math.floor(roll() * 11)];
    return `(${make(d - 1)} ${op} ${make(d - 1)})`;
  };
  const wrong = [];
  for (let i = 0; i < 1000; i += 1) {
    const s = make(4);
    // The text is made above and only holds digits, brackets and signs.
    const js = s.replaceAll("==", "===").replaceAll("!=", "!==");
    const want = String(work(js));
    for (const optimise of [false, true]) if (run(`let x = ${s}; print x;`, optimise).out !== want) wrong.push(s);
  }
  expect(wrong).toEqual([]);
});
/** A second way to calculate, with brackets taken away from the inside. */
function work(s) {
  let text = s;
  for (;;) {
    const m = text.match(/\((-?\d+) (\S+) (-?\d+)\)/);
    if (!m) return Number(text);
    const [a, b] = [Number(m[1]), Number(m[3])];
    const v = { "+": a + b, "-": a - b, "*": a * b, "<": a < b, "<=": a <= b, ">": a > b, ">=": a >= b, "===": a === b, "!==": a !== b, "&&": a && b ? 1 : 0, "||": a || b ? 1 : 0 }[m[2]];
    text = text.replace(m[0], String(Number(v)));
  }
}
test("the right side of && and || is only worked out when it is needed", () => {
  expect(both("print 0 && 1 / 0; print 1 || 1 / 0;").out).toBe("0 1");
  expect(run("print 1 && 1 / 0;").over).toBe("zero");
});
test("names live in their own block and function", () => {
  expect(both("let a = 1; if (1) { let a = 2; print a; } print a;").out).toBe("2 1");
  expect(run("let a = 1; fn f() { return a; } print f();")).toMatchObject({ trouble: "unknownFn" });
  expect(run("if (1) { let b = 2; } print b;")).toMatchObject({ trouble: "unknown" });
  expect(both("fn f(a, b) { a = a * 10; return a + b; } let a = 1; print f(2, a); print a;").out).toBe("21 1");
  expect(both("fn f() { } print f(); f();").left).toBe(0);
  expect(both("fn even(n) { if (n == 0) { return 1; } return odd(n - 1); } fn odd(n) { if (n == 0) { return 0; } return even(n - 1); } print even(20);").out).toBe("1");
});
test("every mistake has a clear message at the right place", () => {
  const list = { "print 1": ["need", 7], "print (1;": ["need", 8], "let 1 = 2;": ["name", 4], "let a = ;": ["value", 8], "a = 1;": ["unknown", 0], "@": ["letter", 0], '"x': ["openText", 0], "print 12ab;": ["mixed", 6], "print 9999999999;": ["big", 6], "let a = \"b\";": ["textHere", 8], "let a=1;let a=2;": ["twice", 12], "fn f(a,a){}": ["twice", 7], "fn f(){} fn f(){}": ["twice", 12], "if (1) { fn g(){} }": ["fnInside", 9], ") ;": ["start", 0], "g(1);": ["noFn", 0], "fn f(a){} f();": ["args", 10], "return 1;": ["return", 0], "while (1) {": ["need", 11] };
  for (const [s, [id, at]] of Object.entries(list)) {
    const r = run(s);
    expect([r.trouble, r.span?.[0]], s).toEqual([id, at]);
    for (const t of [SV, EN]) expect(t.troubles[id], id).toBeTruthy();
  }
  expect(run(`print ${"(".repeat(90)}1${")".repeat(90)};`).trouble).toBe("deep");
  expect(run(" ".repeat(LONGEST + 1)).trouble).toBe("long");
  // Also code that is shortened away is checked.
  expect(run("if (0) { print x; }", true).trouble).toBe("unknown");
});
test("any text at all gives a program or a message, never a crash", () => {
  const roll = dice(3);
  const bits = ["let", "print", "if", "else", "while", "fn", "return", "a", "b", "f", "1", "0", "+", "*", "/", "=", "==", "(", ")", "{", "}", ",", ";", ";", '"t"', "&&", "!", "§", "\n"];
  for (let i = 0; i < 4000; i += 1) {
    const s = Array.from({ length: 1 + Math.floor(roll() * 14) }, () => bits[Math.floor(roll() * bits.length)]).join(" ");
    const r = compile(s, { optimise: roll() < 0.5 });
    if (r.code) finish(r.code, 2000);
    else if (!SV.troubles[r.trouble.id]) throw new Error(r.trouble.id);
  }
  expect(run("constructor = 1;").trouble).toBe("unknown");
  expect(both("let __proto__ = 4; print __proto__;").out).toBe("4");
});
test("the machine stops when something goes wrong, and says why", () => {
  expect(run("print 1; print 1 / 0;")).toMatchObject({ over: "zero", out: "1" });
  const deep = run("fn f() { return f(); } print f();");
  expect(deep.over).toBe("deep");
  expect(deep.m.frames).toHaveLength(DEEP);
  expect(run("while (1) { print 1; }").m.out).toHaveLength(LINES);
  expect(finish(compile("while (1) { }").code, 500)).toMatchObject({ steps: 500, over: null });
});
test("shortening removes what is known, and keeps what may have effects", () => {
  const size = (s, optimise) => compile(s, { optimise }).code.list.length;
  expect(size("print 60 * 60 * 24;", true)).toBe(4);
  expect(size("if (0) { print 1; } while (0) { print 2; }", true)).toBe(2);
  expect(both("fn f() { print 7; return 1; } print 0 * f();").out).toBe("7 0");
  expect(both("print 1 / 0;").over).toBe("zero");
  expect(both("let a = 0; print 0 * (5 / a);").over).toBe("zero");
  expect(shrink(compile("print 1 + 2;").tree).kids[0].kids[0]).toMatchObject({ kind: "num", value: 3, was: true });
});
test("bytes, addresses and places in the text agree", () => {
  for (const s of Object.values(EXAMPLES).slice(0, 6)) {
    const { code, tree } = compile(s);
    let at = 0;
    for (const i of code.list) {
      expect(i.address).toBe(at);
      expect(i.bytes).toHaveLength(1 + OPS[i.op].size);
      expect(i.span[0]).toBeGreaterThanOrEqual(0);
      expect(i.span[1]).toBeLessThanOrEqual(s.length);
      at += i.bytes.length;
    }
    expect(code.bytes).toHaveLength(at);
    expect(finished(tree)).toHaveLength(count(tree));
  }
  expect(covering(compile(EXAMPLES.sum).tree, [12, 17])).toMatchObject({ kind: "binary", op: "*" });
});
test("the parts of the tree never lie on top of each other", () => {
  for (const s of Object.values(EXAMPLES)) {
    const { boxes, w } = layout(compile(s).tree, "program");
    for (const a of boxes) {
      expect(a.x - a.w / 2).toBeGreaterThan(-0.01);
      expect(a.x + a.w / 2).toBeLessThan(w + 0.01);
      for (const b of boxes) if (a !== b && a.y === b.y) expect(Math.abs(a.x - b.x)).toBeGreaterThan((a.w + b.w) / 2);
    }
  }
});
test("the texts cover every instruction, part, example and goal", () => {
  const kinds = new Set(Object.values(EXAMPLES).flatMap((s) => finished(compile(s).tree ?? { kids: [], kind: "program" }).map((n) => n.kind)));
  for (const t of [SV, EN]) {
    expect(Object.keys(t.ops)).toEqual(Object.keys(OPS));
    expect(Object.keys(t.examples)).toEqual(Object.keys(EXAMPLES));
    expect(Object.keys(t.goals)).toEqual(GOALS.map((g) => g.id));
    for (const k of [...kinds, "do", "unary"]) expect(t.nodes[k], k).toBeTruthy();
  }
});
