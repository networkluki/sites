// What the canvas shows: words as chips, the tree, or the machine at work.
export const INK = Object.freeze({ stage: "#1a1423", box: "#2c2239", line: "#6d5a86", text: "#ffffff", dim: "#a797ba", edge: "#100b17", now: "#f4be62", number: "#7ddc9f", name: "#8fc7ff", word: "#d3a4ff", string: "#f0b48a", sign: "#ff9ec4" });
const KIND = { number: "number", name: "name", word: "word", text: "string", sign: "sign" };
const wide = (text) => String(text).length * 8.3 + 18;
const short = (text, n = 16) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);

/** A label is pushed in from the edge, so a box that is cut off has none. */
const whole = (p, x, y, w) => x - w / 2 > -4 && x + w / 2 < p.w + 4 && y > 8 && y < p.h - 8;
function chip(p, text, x, y, w, { color, on, now }) {
  p.rect(x - w / 2, y - 13, w, 26, { fill: now ? INK.now : INK.box, stroke: now ? INK.now : on ? color : INK.line, width: on ? 2 : 1, r: 7, alpha: on || now ? 1 : 0.55 });
  if (whole(p, x, y, w)) p.label(text, x, y, { color: now ? "#2a1a00" : on ? color : INK.dim, size: 13, bold: on || now });
}
const inside = (list, x, y) => list.findLast((b) => Math.abs(b.x - x) <= b.w / 2 + 3 && Math.abs(b.y - y) <= 16)?.item ?? null;

/** The words in lines like the text, but with room between them. Gives a function that finds the word at a place. */
export function drawWords(p, { source, tokens, count, now }) {
  p.clear(INK.stage);
  const boxes = [];
  let [x, y, line] = [0, 0, -1];
  let numbers = [];
  for (const [i, t] of tokens.entries()) {
    const before = source.slice(0, t.span[0]);
    const at = before.split("\n").length - 1;
    const label = short(t.text, 22);
    const w = wide(label);
    if (at !== line || x + w > p.w - 8) {
      y += 36;
      x = at === line ? 60 : 34 + Math.min(60, (t.span[0] - before.lastIndexOf("\n") - 1) * 8);
      if (at !== line) numbers.push([at + 1, y]);
      line = at;
    }
    boxes.push({ x: x + w / 2, y, w, label, item: i, kind: t.kind });
    x += w + 6;
  }
  const high = y + 30;
  const spot = boxes[now ?? 0]?.y ?? 0;
  const move = high <= p.h ? (p.h - high) / 2 : Math.max(p.h - high, Math.min(0, p.h / 2 - spot));
  numbers = numbers.filter(([, ly]) => ly + move > -20 && ly + move < p.h + 20);
  for (const [n, ly] of numbers) p.label(String(n), 16, ly + move, { color: INK.dim, size: 12 });
  for (const b of boxes) {
    b.y += move;
    if (b.y > -20 && b.y < p.h + 20) chip(p, b.label, b.x, b.y, b.w, { color: INK[KIND[b.kind]], on: b.item < count, now: b.item === now });
  }
  return (px, py) => inside(boxes, px, py);
}

const COLOUR = { num: "number", name: "name", binary: "sign", unary: "sign", say: "string", call: "name" };
/** What a part of the tree is called in its box. */
export function nodeName(n, program) {
  switch (n.kind) {
    case "num": return String(n.value);
    case "name": return n.name;
    case "binary":
    case "unary": return n.op;
    case "call": return `${n.name}( )`;
    case "let": return `let ${n.name} =`;
    case "set": return `${n.name} =`;
    case "say": return `print "${n.text}"`;
    case "block": return "{ }";
    case "do": return ";";
    case "fn": return `fn ${n.name}`;
    case "program": return program;
    default: return n.kind;
  }
}
/** Places for all parts: every part above the middle of its children. */
export function layout(tree, program) {
  const boxes = [];
  const place = (n, left, depth) => {
    const label = short(nodeName(n, program), 18);
    const w = wide(label);
    let x = left;
    const kids = n.kids.map((k) => {
      const b = place(k, x, depth + 1);
      x = b.right + 10;
      return b;
    });
    const right = Math.max(x - (kids.length ? 10 : 0), left + w);
    const centre = kids.length ? (kids[0].x + kids.at(-1).x) / 2 : left + w / 2;
    const b = { x: Math.max(centre, left + w / 2), y: depth * 58, w, label, item: n, kids, right: Math.max(right, centre + w / 2) };
    boxes.push(b);
    return b;
  };
  const top = place(tree, 0, 0);
  return { boxes, w: top.right, h: Math.max(...boxes.map((b) => b.y)) };
}
/** lit: the parts that are finished. now: the part to look at. all: show everything, however small it gets. */
export function drawTree(p, { plan, lit, now, all }) {
  p.clear(INK.stage);
  const fit = Math.min(1, (p.w - 24) / plan.w, (p.h - 44) / Math.max(1, plan.h));
  const k = all ? fit : Math.max(fit, 0.8);
  const spot = plan.boxes.find((b) => b.item === now) ?? plan.boxes.at(-1);
  const along = (size, long, at) => (long * k <= size - 24 ? (size - long * k) / 2 : Math.max(size - 12 - long * k, Math.min(12, size / 2 - at * k)));
  const dx = along(p.w, plan.w, spot.x);
  const dy = Math.min(24, Math.max(p.h - 22 - plan.h * k, p.h / 2 - spot.y * k));
  const at = (b) => [b.x * k + dx, b.y * k + dy];
  for (const b of plan.boxes) for (const c of b.kids) {
    const [[ax, ay], [bx, by]] = [at(b), at(c)];
    const on = lit.has(b.item);
    p.path([[ax, ay + 13 * k], [ax, (ay + by) / 2], [bx, (ay + by) / 2], [bx, by - 13 * k]], { stroke: on ? INK.word : INK.line, width: on ? 1.8 : 1, alpha: on ? 0.9 : 0.5 });
  }
  const shown = [];
  for (const b of plan.boxes) {
    const [x, y] = at(b);
    shown.push({ x, y, w: b.w * k, item: b.item });
    if (x < -80 || x > p.w + 80 || y < -30 || y > p.h + 30) continue;
    const color = INK[COLOUR[b.item.kind] ?? "word"];
    if (k >= 0.55) {
      const on = lit.has(b.item);
      const here = b.item === now;
      p.rect(x - (b.w * k) / 2, y - 13 * k, b.w * k, 26 * k, { fill: here ? INK.now : INK.box, stroke: here ? INK.now : on ? color : INK.line, width: on ? 2 : 1, r: 7 * k, alpha: on || here ? 1 : 0.55 });
      if (whole(p, x, y, b.w * k)) p.label(b.label, x, y, { color: here ? "#2a1a00" : on ? color : INK.dim, size: Math.max(8, 13 * k), bold: on || here });
    } else p.rect(x - (b.w * k) / 2, y - 8 * k, Math.max(3, b.w * k), Math.max(3, 16 * k), { fill: b.item === now ? INK.now : lit.has(b.item) ? color : INK.line });
  }
  return (x, y) => inside(shown, x, y);
}

/** The stack of values, the variables of every call, and what has been printed. words: the names on the canvas. */
export function drawMachine(p, { machine, next, names, words }) {
  p.clear(INK.stage);
  const small = p.w < 520;
  const [left, mid] = [small ? 74 : 110, small ? 148 : 220];
  p.label(words.next, 14, 20, { color: INK.dim, size: 12, align: "left" });
  p.label(next || "—", 14, 44, { color: INK.now, size: small ? 16 : 20, align: "left", bold: true });
  const floor = p.h - 18;
  const boxW = left + 30;
  p.path([[14, 92], [14, floor], [14 + boxW, floor], [14 + boxW, 92]], { stroke: INK.line, width: 2 });
  p.label(words.stack, 14, 78, { color: INK.dim, size: 12, align: "left" });
  const room = Math.max(1, Math.floor((floor - 100) / 32));
  const values = machine.stack.slice(-room);
  values.forEach((v, i) => {
    const y = floor - 18 - i * 32;
    const top = i === values.length - 1;
    p.rect(20, y - 13, boxW - 12, 26, { fill: top ? "#4b2f6d" : INK.box, stroke: top ? INK.word : INK.line, width: top ? 2 : 1, r: 6 });
    p.label(String(v), 14 + boxW / 2, y, { color: INK.text, size: 14, bold: top });
  });
  if (!values.length) p.label(words.empty, 14 + boxW / 2, floor - 20, { color: INK.dim, size: 12 });
  const x = mid + 6;
  const w = p.w - x - 14;
  p.label(words.frames, x, 78, { color: INK.dim, size: 12, align: "left" });
  const list = machine.frames.map((f, i) => ({ f, i })).reverse();
  // The newest call lies on top, like the topmost paper of a pile.
  let top = 92;
  for (const { f, i } of list) {
    const vars = f.slots.map((v, n) => `${names(f.start)?.vars[n] ?? "?"} = ${v}`);
    const per = Math.max(1, Math.floor((w - 16) / 104));
    const high = 28 + Math.max(1, Math.ceil(vars.length / per)) * 20;
    if (top + high > floor) {
      p.label(`+ ${i + 1}`, x + 8, floor - 4, { color: INK.dim, size: 12, align: "left" });
      break;
    }
    p.rect(x, top, w, high - 6, { fill: INK.box, stroke: i === machine.frames.length - 1 ? INK.now : INK.line, width: i === machine.frames.length - 1 ? 2 : 1, r: 7 });
    p.label(names(f.start)?.name || words.main, x + 10, top + 13, { color: INK.word, size: 12, align: "left", bold: true });
    if (!vars.length) p.label(words.noVars, x + 10, top + 32, { color: INK.dim, size: 12, align: "left" });
    vars.forEach((v, n) => p.label(short(v, 14), x + 10 + (n % per) * 104, top + 32 + Math.floor(n / per) * 20, { color: INK.name, size: 13, align: "left" }));
    top += high;
  }
  return () => null;
}
