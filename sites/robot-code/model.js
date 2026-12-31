// The robot's language: programs as short text, a machine that runs them, and the same program as Python or JavaScript.
import { dice } from "./paint.js?v=f435897973";

/** What the robot can ask about. goal means "not there yet" and is only used in loops. */
export const ASKS = Object.freeze(["clear", "left", "right", "gem", "goal"]);
export const DOES = Object.freeze({ f: "forward", l: "left", r: "right", p: "pick" });
const LETTER = Object.fromEntries(Object.entries(DOES).map(([k, v]) => [v, k]));
const DEEP = 6; // blocks inside blocks
const LONG = 80; // blocks in a program
export const LIMIT = 3000; // steps before the machine gives up
const NEST = 200; // calls inside calls

let last = 0;
export const node = (op, more = {}) => ({ id: (last += 1), op, ...more });
export const block = (kind) => {
  if (kind === "repeat") return node("repeat", { n: 2, body: [] });
  if (kind === "while") return node("while", { ask: "goal", body: [] });
  if (kind === "if") return node("if", { ask: "clear", body: [] });
  if (kind === "ifelse") return node("if", { ask: "clear", body: [], other: [] });
  if (kind === "a" || kind === "b") return node("call", { name: kind });
  return node(kind);
};
/**
 * Programs as text: f l r p, 3[…] repeat, w:clear[…] while, i:gem[…] if, i:gem[…|…] if and else, a b calls.
 * The parts main;a;b are divided by semicolons. Anything else gives null, so that saved text can be trusted.
 */
export function read(text) {
  if (typeof text !== "string" || text.length > 2000) return null;
  const s = text.replace(/\s+/g, "");
  let i = 0;
  let count = 0;
  const list = (depth) => {
    const out = [];
    while (i < s.length && !"]|;".includes(s[i])) {
      count += 1;
      if (count > LONG || depth > DEEP) throw new Error("too large");
      const rest = s.slice(i);
      const head = /^(?:([flrpab])|([1-9])\[|([wi]):([a-z]+)\[)/.exec(rest);
      if (!head) throw new Error("not a block");
      i += head[0].length;
      if (head[1]) {
        out.push(DOES[head[1]] ? node(DOES[head[1]]) : node("call", { name: head[1] }));
        continue;
      }
      if (head[4] && (!ASKS.includes(head[4]) || (head[3] === "i" && head[4] === "goal"))) throw new Error("unknown question");
      const it = head[2] ? node("repeat", { n: Number(head[2]) }) : node(head[3] === "w" ? "while" : "if", { ask: head[4] });
      it.body = list(depth + 1);
      if (s[i] === "|" && it.op === "if") {
        i += 1;
        it.other = list(depth + 1);
      }
      if (s[i] !== "]") throw new Error("not closed");
      i += 1;
      out.push(it);
    }
    return out;
  };
  try {
    const program = { main: list(0), a: [], b: [] };
    for (const name of ["a", "b"]) if (s[i] === ";") {
      i += 1;
      program[name] = list(0);
    }
    return i === s.length ? program : null;
  } catch {
    return null;
  }
}
const say = (list) => list.map((x) => {
  if (x.op === "call") return x.name;
  if (x.op === "repeat") return `${x.n}[${say(x.body)}]`;
  if (x.op === "while") return `w:${x.ask}[${say(x.body)}]`;
  if (x.op === "if") return `i:${x.ask}[${say(x.body)}${x.other ? `|${say(x.other)}` : ""}]`;
  return LETTER[x.op];
}).join("");
export const write = (p) => [p.main, p.a, p.b].map(say).join(";").replace(/;+$/, "");
export const size = (p) => {
  const count = (list) => list.reduce((s, x) => s + 1 + count(x.body ?? []) + count(x.other ?? []), 0);
  return count(p.main) + count(p.a) + count(p.b);
};
/** Every row of the editor in order: blocks, else lines and ends, with how deep they are. */
export function rows(program, names) {
  const out = [];
  const walk = (list, depth, part) => list.forEach((x, index) => {
    out.push({ kind: "block", key: `n${x.id}`, x, list, index, depth, part });
    if (!x.body) return;
    walk(x.body, depth + 1, part);
    if (x.other) {
      out.push({ kind: "else", key: `e${x.id}`, x, list, index, depth, part });
      walk(x.other, depth + 1, part);
    }
    out.push({ kind: "end", key: `z${x.id}`, x, list, index, depth, part });
  });
  for (const part of ["main", ...names]) {
    out.push({ kind: "part", key: part, part, depth: 0 });
    walk(program[part], 1, part);
  }
  return out;
}
/** Puts a block after a row, or inside it when the row opens something. False when there is no room. */
export function insert(program, row, x) {
  const inside = row.kind === "part" || row.kind === "else" || Boolean(row.kind === "block" && row.x.body);
  if (size(program) >= LONG || (inside ? row.depth : row.depth - 1) > DEEP) return false;
  if (row.kind === "part") program[row.part].unshift(x);
  else if (row.kind === "block" && row.x.body) row.x.body.unshift(x);
  else if (row.kind === "else") row.x.other.unshift(x);
  else row.list.splice(row.index + 1, 0, x);
  return true;
}

// ---- The world and the machine --------------------------------------------------------------------

const TURN = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // right, down, left, up
/** Maps are lines of text: # wall, . floor, * gem, G goal, > v < ^ the robot, and S the robot on the goal. */
export function readMap(lines) {
  const w = { wide: Math.max(...lines.map((l) => l.length)), high: lines.length, wall: new Set(), gems: new Set(), goal: null, x: 0, y: 0, dir: 0 };
  lines.forEach((line, y) => [...line.padEnd(w.wide, "#")].forEach((c, x) => {
    const key = `${x},${y}`;
    if (c === "#") w.wall.add(key);
    else if (c === "*") w.gems.add(key);
    else if (c === "G") w.goal = key;
    else if (c === "S") Object.assign(w, { x, y, goal: key });
    else if (">v<^".includes(c)) Object.assign(w, { x, y, dir: ">v<^".indexOf(c) });
  }));
  return w;
}
export function makeMaze(seed, n = 5) {
  const random = dice(seed);
  const side = 2 * n + 1;
  const map = Array.from({ length: side }, () => Array(side).fill("#"));
  const way = [[1, 1]];
  map[1][1] = ">";
  while (way.length) {
    const [x, y] = way.at(-1);
    const open = TURN.filter(([a, b]) => map[y + 2 * b]?.[x + 2 * a] === "#");
    if (!open.length) {
      way.pop();
      continue;
    }
    const [a, b] = open[Math.floor(random() * open.length)];
    map[y + b][x + a] = ".";
    map[y + 2 * b][x + 2 * a] = ".";
    way.push([x + 2 * a, y + 2 * b]);
  }
  map[side - 2][side - 2] = "G";
  return map.map((l) => l.join(""));
}
/** step() does one thing that can be seen. at is the block that is running. */
export function makeRobot(lines, program) {
  const w = { ...readMap(lines), at: null, steps: 0, moves: 0, taken: [], state: "ready", trail: [], depth: 0 };
  w.total = w.gems.size;
  w.trail.push([w.x, w.y]);
  const open = (turn) => {
    const [a, b] = TURN[(w.dir + turn + 4) % 4];
    const [x, y] = [w.x + a, w.y + b];
    return x >= 0 && y >= 0 && x < w.wide && y < w.high && !w.wall.has(`${x},${y}`);
  };
  const here = () => `${w.x},${w.y}`;
  const there = () => w.gems.size === 0 && (w.goal === null || here() === w.goal);
  const ask = { clear: () => open(0), left: () => open(-1), right: () => open(1), gem: () => w.gems.has(here()), goal: () => !there() };
  const stop = (state) => {
    w.state = state;
    throw w;
  };
  const tired = () => {
    w.steps += 1;
    if (w.steps > LIMIT) stop("limit");
  };
  function* go(list) {
    for (const x of list) {
      w.at = x.id;
      tired();
      if (x.op === "repeat") for (let k = 0; k < x.n; k += 1) yield* go(x.body);
      else if (x.op === "while") while (ask[x.ask]()) {
        tired();
        yield* go(x.body);
        w.at = x.id;
      } else if (x.op === "if") yield* go(ask[x.ask]() ? x.body : x.other ?? []);
      else if (x.op === "call") {
        w.depth += 1;
        if (w.depth > NEST) stop("deep");
        yield* go(program[x.name]);
        w.depth -= 1;
      } else {
        w.moves += 1;
        if (x.op === "left") w.dir = (w.dir + 3) % 4;
        else if (x.op === "right") w.dir = (w.dir + 1) % 4;
        else if (x.op === "pick") {
          if (!w.gems.delete(here())) stop("nothing");
          w.taken.push(here());
        } else {
          if (!open(0)) stop("crash");
          w.x += TURN[w.dir][0];
          w.y += TURN[w.dir][1];
          w.trail.push([w.x, w.y]);
        }
        if (there()) stop("won");
        yield;
      }
    }
  }
  const run = go(program.main);
  w.over = () => !["ready", "run"].includes(w.state);
  w.step = () => {
    if (w.over()) return false;
    w.state = "run";
    try {
      if (run.next().done) w.state = "end";
    } catch (e) {
      if (e !== w) throw e;
    }
    return true;
  };
  w.finish = () => {
    while (w.step());
    return w.state;
  };
  return w;
}

// ---- The same program as text ---------------------------------------------------------------------

export function toCode(program, names, kind) {
  const py = kind === "python";
  const asks = py ? { clear: "path_ahead()", left: "path_left()", right: "path_right()", gem: "on_gem()", goal: "not finished()" } : { clear: "pathAhead()", left: "pathLeft()", right: "pathRight()", gem: "onGem()", goal: "!finished()" };
  const does = py ? { forward: "forward()", left: "turn_left()", right: "turn_right()", pick: "pick_up()" } : { forward: "forward();", left: "turnLeft();", right: "turnRight();", pick: "pickUp();" };
  const out = [];
  const tab = (d) => (py ? "    " : "  ").repeat(d);
  const body = (list, d) => {
    if (!list.length && py) out.push([`${tab(d)}pass`, null]);
    for (const x of list) {
      const line = (text) => out.push([tab(d) + text, x.id]);
      if (x.op === "call") line(py ? `${x.name}()` : `${x.name}();`);
      else if (!x.body) line(does[x.op]);
      else {
        line(x.op === "repeat" ? (py ? `for i in range(${x.n}):` : `for (let i = 0; i < ${x.n}; i++) {`) : py ? `${x.op} ${asks[x.ask]}:` : `${x.op} (${asks[x.ask]}) {`);
        body(x.body, d + 1);
        if (x.other) {
          out.push([tab(d) + (py ? "else:" : "} else {"), null]);
          body(x.other, d + 1);
        }
        if (!py) out.push([`${tab(d)}}`, null]);
      }
    }
  };
  for (const name of names) {
    out.push([py ? `def ${name}():` : `function ${name}() {`, null]);
    body(program[name], 1);
    if (!py) out.push(["}", null]);
    out.push(["", null]);
  }
  if (program.main.length) body(program.main, 0);
  return out;
}
