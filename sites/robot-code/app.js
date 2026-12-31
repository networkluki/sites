// The editor, the course and the robot.
import { $, h } from "./dom.js?v=f435897973";
import { LEVELS } from "./levels.js?v=f435897973";
import { ASKS, block, insert, makeMaze, makeRobot, read, rows, size, toCode, write } from "./model.js?v=f435897973";
import { makePainter } from "./paint.js?v=f435897973";
import { drawCourse } from "./scene.js?v=f435897973";
import { calm, clockBar, fill, makeClock, makeShell, makeUi, put } from "./shell.js?v=f435897973";
import { SOURCES } from "./sources.js?v=f435897973";
import { EN } from "./text-en.js?v=f435897973";
import { SV } from "./text-sv.js?v=f435897973";

const PACE = 3; // things the robot does per second
const UNDO = 50;
const G = { level: LEVELS[0], map: 0, maze: null, program: null, robot: null, pose: null, from: null, wait: 0, passed: new Set(), at: "main", undo: [], code: "blocks", best: {}, peeked: false };
const shell = makeShell({ slug: "robot-code", SV, EN, SOURCES, build });
const { S } = shell;
let painter = null;
const parts = () => ["a", "b"].filter((x) => G.level.blocks.includes(x));
const maps = () => (G.maze ? [G.maze] : G.level.maps);
const key = (id) => `program.${id}`;
for (const l of LEVELS) {
  const n = Number(shell.load(`stars.${l.id}`));
  if ([1, 2, 3].includes(n)) G.best[l.id] = n;
}

// ---- Level, program and robot ---------------------------------------------------------------------

/** Only blocks that belong to the level are let in from storage or from a link. */
function allowed(p) {
  if (!p) return null;
  const fits = (list) => list.every((x) => G.level.blocks.includes(x.op === "call" ? x.name : x.other ? "ifelse" : x.op) && fits(x.body ?? []) && fits(x.other ?? []));
  return fits([...p.main, ...p.a, ...p.b]) ? p : null;
}
function place(map = 0) {
  clock.set(false);
  G.map = map;
  G.robot = makeRobot(maps()[map], G.program);
  G.pose = { x: G.robot.x, y: G.robot.y, a: (G.robot.dir * Math.PI) / 2 };
  G.from = { ...G.pose };
  G.wait = 0;
}
function enter(level, text = null) {
  G.level = level;
  G.maze = null;
  G.program = allowed(read(text)) ?? allowed(read(shell.load(key(level.id)) ?? "")) ?? read("");
  G.at = G.program.main.length ? `n${G.program.main.at(-1).id}` : "main";
  G.undo = [];
  G.passed = new Set();
  place();
}
/** Every change of the program goes through here, so that it can be undone. */
function edit(change) {
  const before = write(G.program);
  if (change() === false) return void shell.announce(S.t.say.full);
  G.peeked = false;
  G.undo.push(before);
  if (G.undo.length > UNDO) G.undo.shift();
  keep();
}
function keep() {
  shell.save(key(G.level.id), write(G.program));
  G.passed = new Set();
  place(G.map);
  editor();
  refresh();
}
const row = () => rows(G.program, parts()).find((r) => r.key === G.at) ?? { kind: "part", part: "main", key: "main", depth: 0 };
function add(kind) {
  edit(() => {
    const x = block(kind);
    if (!insert(G.program, row(), x)) return false;
    G.at = `n${x.id}`;
    return true;
  });
  shell.announce(fill(S.t.say.added, { name: S.t.blocks[kind] }));
}
function remove() {
  const r = row();
  if (!r.x) return;
  const all = rows(G.program, parts());
  edit(() => {
    r.list.splice(r.index, 1);
    const start = all.findIndex((q) => q.key === `n${r.x.id}`);
    G.at = all[start - 1].key;
  });
  focusRow();
}
/** Up and down among its neighbours, and out of or into a block at the edges. */
function shift(way) {
  const r = row();
  if (!r.x) return;
  const all = rows(G.program, parts());
  const mine = new Set(rows({ main: [r.x], a: [], b: [] }, []).map((q) => q.key));
  const [first, last] = [all.findIndex((q) => q.key === `n${r.x.id}`), all.findLastIndex((q) => mine.has(q.key) && q.key !== "main")];
  const goal = way < 0 ? all[first - 2] : all[last + 1];
  if (!goal) return;
  G.at = `n${r.x.id}`;
  edit(() => {
    r.list.splice(r.index, 1);
    const fresh = rows(G.program, parts()).find((q) => q.key === goal.key);
    if (insert(G.program, fresh, r.x)) return true;
    r.list.splice(r.index, 0, r.x);
    return false;
  });
  focusRow();
}
function stars() {
  const n = size(G.program);
  return n <= size(read(G.level.solution)) ? 3 : n <= G.level.ok ? 2 : 1;
}
/** When one map is solved the robot goes on with the next one that is not. */
function next() {
  const playing = clock.playing;
  place(maps().findIndex((_, i) => !G.passed.has(i)));
  clock.set(playing);
}
function step(dt) {
  G.wait -= dt * PACE;
  if (G.wait <= 0 && G.robot.state === "won" && !done()) next();
  else if (G.wait <= 0 && !G.robot.over()) {
    G.wait = Math.max(0, G.wait + 1);
    G.from = { x: G.robot.x, y: G.robot.y, a: (G.robot.dir * Math.PI) / 2 };
    G.robot.step();
    if (G.robot.over()) ended();
  }
  const k = calm.matches ? 1 : Math.min(1, (1 - G.wait) * 1.25);
  const to = (G.robot.dir * Math.PI) / 2;
  const turn = Math.atan2(Math.sin(to - G.from.a), Math.cos(to - G.from.a));
  G.pose = { x: G.from.x + (G.robot.x - G.from.x) * k, y: G.from.y + (G.robot.y - G.from.y) * k, a: G.from.a + turn * k };
}
const done = () => maps().every((_, i) => G.passed.has(i));
function ended() {
  G.wait = 1; // time to see the last move
  if (G.robot.state === "won") {
    G.passed.add(G.map);
    if (done() && !G.maze && !G.peeked) {
      G.best[G.level.id] = Math.max(G.best[G.level.id] ?? 0, stars());
      shell.save(`stars.${G.level.id}`, G.best[G.level.id]);
      medals();
    }
  }
  shell.announce(told()[0]);
}
function draw() {
  if (painter?.w) drawCourse(painter, G.robot, G.pose, { label: G.robot.over() && done() ? S.t.scene.won : "" });
}
const clock = makeClock({ step, draw, slow, done: () => G.robot.over() && G.wait <= 0 && (G.robot.state !== "won" || done()) });

// ---- In words -------------------------------------------------------------------------------------

function told() {
  const w = S.t.say;
  const r = G.robot;
  if (r.state === "won") return [done() ? fill(maps().length > 1 ? w.wonAll : w.won, { n: maps().length }) : w.wonOne, "good"];
  if (r.state === "end") return [r.gems.size ? fill(w.gems, { n: r.gems.size }) : w.short, "warn"];
  if (r.over()) return [w[r.state], "bad"];
  if (r.state === "ready") return [size(G.program) ? w.ready : w.empty, ""];
  return [fill(w.moves, { n: r.moves }), ""];
}
function slow() {
  const { t } = S;
  const r = G.robot;
  const [text, kind] = told();
  put($("say"), text);
  $("say").className = `say ${kind}`;
  put($("play"), t.ui[clock.playing ? "pause" : "play"]);
  $("canvas").setAttribute("aria-label", `${t.scene.title}. ${fill(t.scene.alt, { x: r.x + 1, y: r.y + 1, dir: t.dirs[r.dir], n: r.gems.size })}`);
  const at = r.state === "ready" ? null : r.at;
  for (const el of $("code").querySelectorAll("[data-id]")) el.classList.toggle("now", Number(el.dataset.id) === at);
  for (const [i, el] of [...$("maps").children].entries()) {
    el.setAttribute("aria-pressed", String(i === G.map));
    put(el, fill(t.map, { n: i + 1 }) + (G.passed.has(i) ? " ✓" : ""));
  }
  put($("size"), fill(t.size, { n: size(G.program), best: size(read(G.level.solution)) }));
  const won = r.over() && done() && !G.maze;
  $("result").hidden = !won;
  if (won) {
    const n = G.peeked ? 0 : stars();
    put($("got"), "★".repeat(n) + "☆".repeat(3 - n));
    $("got").setAttribute("aria-label", fill(t.stars, { n }));
    put($("got-text"), G.peeked ? t.result.peeked : n === 3 ? t.result.best : fill(t.result.less, { n: size(read(G.level.solution)) }));
  }
  ui.sync();
}
const refresh = () => {
  draw();
  slow();
};
const ui = makeUi(refresh);

// ---- The editor -----------------------------------------------------------------------------------

function words(r) {
  const { t } = S;
  if (r.kind === "part") return t.parts[r.part];
  if (r.kind === "else") return t.words.other;
  if (r.kind === "end") return t.words.end;
  const { x } = r;
  if (x.op === "repeat") return fill(t.words.repeat, { n: x.n });
  if (x.op === "while" || x.op === "if") return fill(t.words[x.op], { ask: t.asks[x.ask] });
  return t.blocks[x.op === "call" ? x.name : x.op];
}
const focusRow = () => $("code").querySelector("[aria-current=true]")?.focus();
function pickRow(k) {
  G.at = k;
  editor();
  refresh();
  focusRow();
}
function editor() {
  const { t } = S;
  const names = parts();
  if (G.code !== "blocks") {
    $("code").replaceChildren(h("pre", { tabindex: "0", "aria-label": t.views[G.code] }, h("code", {}, toCode(G.program, names, G.code).map(([line, id]) => h("span", { class: "line", "data-id": id === null ? null : String(id) }, `${line}\n`)))));
  } else {
    const list = rows(G.program, names);
    if (!list.some((r) => r.key === G.at)) G.at = "main";
    $("code").replaceChildren(h("ol", { class: "rows", "aria-label": t.programTitle }, list.map((r) => h("li", { class: `d${Math.min(7, r.depth)}` },
      h("button", { type: "button", class: `row-${r.kind} op-${r.x?.op ?? "part"}`, "data-row": r.key, "data-id": r.kind === "block" ? String(r.x.id) : null, "aria-current": r.key === G.at ? "true" : null, onclick: () => pickRow(r.key) }, words(r))))));
  }
  tools();
}
/** What can be done with the chosen row. */
function tools() {
  const { t } = S;
  const r = row();
  const x = r.kind === "block" ? r.x : null;
  const small = (k, label, run, off = false) => h("button", { type: "button", "data-k": k, disabled: off, onclick: run }, label);
  const change = (run) => {
    edit(run);
    focusRow();
  };
  put($("where"), fill(r.kind === "part" || r.kind === "else" || x?.body ? t.inside : t.after, { name: words(r) }));
  $("tools").replaceChildren(...[
    x?.op === "repeat" ? h("div", { class: "seg" }, small("fewer", "−1", () => change(() => { x.n -= 1; }), x.n <= 1), small("more", "+1", () => change(() => { x.n += 1; }), x.n >= 9)) : null,
    x?.ask ? h("label", { class: "ask" }, h("span", {}, t.askLabel), h("select", { "data-k": "ask", onchange: (e) => {
      const v = e.target.value;
      if (ASKS.includes(v)) change(() => { x.ask = v; });
    } }, ASKS.filter((a) => a !== "goal" || x.op === "while").map((a) => h("option", { value: a, selected: a === x.ask }, t.asks[a])))) : null,
    h("div", { class: "seg" }, small("up", t.up, () => shift(-1), !x), small("down", t.down, () => shift(1), !x), small("remove", t.remove, remove, !x),
      small("undo", t.undo, () => {
        G.program = read(G.undo.pop());
        G.at = "main";
        keep();
      }, !G.undo.length), small("empty", t.empty, () => {
        edit(() => { G.program = read(""); });
        $("code").querySelector("button, pre")?.focus();
      }, !size(G.program))),
  ].filter(Boolean));
}
function palette() {
  const { t } = S;
  $("palette").replaceChildren(...G.level.blocks.map((b) => h("button", { type: "button", "data-k": `add-${b}`, class: `op-${b}`, onclick: () => add(b) }, t.blocks[b])));
}

// ---- The page -------------------------------------------------------------------------------------

function go(level) {
  enter(level);
  shell.save("level", level.id);
  course();
  $("play").focus();
}
/** Everything that belongs to the chosen level. */
function course() {
  const { t } = S;
  const n = LEVELS.indexOf(G.level);
  const [name, task, hint] = t.levels[G.level.id];
  put($("task-title"), fill(t.levelName, { n: n + 1, name }));
  put($("task"), task);
  put($("hint"), hint);
  $("help").open = false;
  $("maps").replaceChildren(...(maps().length > 1 ? maps().map((_, i) => h("button", { type: "button", "data-k": `map-${i}`, onclick: () => {
    place(i);
    refresh();
  } }, "")) : []));
  $("maps").hidden = maps().length < 2;
  $("maze-box").hidden = !G.level.maze;
  $("next").hidden = n === LEVELS.length - 1;
  put($("next"), t.next);
  medals();
  palette();
  editor();
  shape();
  refresh();
}
function medals() {
  const { t } = S;
  for (const [i, el] of [...$("levels").children].entries()) {
    const l = LEVELS[i];
    el.setAttribute("aria-pressed", String(l === G.level));
    const got = G.best[l.id] ?? 0;
    put(el.lastChild, "★".repeat(got) + "☆".repeat(3 - got));
    el.setAttribute("aria-label", `${fill(t.levelName, { n: i + 1, name: t.levels[l.id][0] })}, ${fill(t.stars, { n: got })}`);
  }
}
/** The picture gets the shape of the course, so that small screens lose nothing. */
function shape() {
  $("canvas").style.aspectRatio = `${G.robot.wide} / ${Math.max(G.robot.high, G.robot.wide * 0.42)}`;
  painter?.resize();
}
function build(t) {
  ui.clear();
  const bar = clockBar(t, clock, {
    play: () => {
      if (!clock.playing && G.robot.over()) {
        if (done()) {
          G.passed = new Set();
          place(0);
        } else if (G.robot.state !== "won") place(G.map);
      }
      clock.set(!clock.playing);
      refresh();
    },
    restart: () => {
      G.passed = new Set();
      place(G.map);
      refresh();
    }, speeds: [0.5, 1, 2, 5],
  });
  bar.append(ui.button("step", t.step, () => {
    clock.set(false);
    if (G.robot.over() && (G.robot.state !== "won" || done())) {
      G.passed = new Set();
      place(G.map);
    }
    G.wait = 0;
    step(0);
    G.wait = 0;
    step(-1e-9);
  }));
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.levelsTitle), h("div", { class: "seg", id: "levels" }, LEVELS.map((l, i) => h("button", { type: "button", "data-k": `level-${l.id}`, onclick: () => go(l) }, h("span", {}, String(i + 1)), h("span", { class: "stars" }))))),
    h("section", { class: "card" }, h("h2", { id: "task-title" }), h("p", { id: "task" }),
      h("details", { id: "help" }, h("summary", {}, t.help), h("p", { id: "hint" }), ui.button("solution", t.show, () => {
        edit(() => { G.program = read(G.level.solution); });
        G.peeked = true;
      }))),
    h("div", { class: "sim" },
      h("section", { class: "stage" }, h("canvas", { id: "canvas", role: "img", "aria-label": t.scene.title }), bar,
        h("p", { class: "say", id: "say" }), h("div", { class: "seg", id: "maps" }),
        h("div", { id: "maze-box", class: "seg" }, ui.button("new-maze", t.newMaze, () => {
          G.maze = makeMaze(Math.floor(Math.random() * 1e9), 7);
          G.passed = new Set();
          place();
          $("maps").hidden = true;
          shape();
        }), ui.button("old-maze", t.oldMaze, () => {
          G.maze = null;
          G.passed = new Set();
          place();
          $("maps").hidden = false;
          shape();
        }, { off: () => !G.maze })),
        h("div", { class: "card", id: "result", hidden: true }, h("p", { class: "big", id: "got" }), h("p", { id: "got-text" }), h("button", { type: "button", id: "next", class: "primary", onclick: () => go(LEVELS[LEVELS.indexOf(G.level) + 1]) }))),
      h("section", { class: "card side" }, h("h2", {}, t.programTitle),
        h("div", { class: "seg", id: "palette", role: "group", "aria-label": t.paletteTitle }),
        h("p", { class: "help", id: "where" }), h("div", { id: "tools" }),
        ui.choice("view", t.view, t.views, () => G.code, (v) => {
          G.code = v;
          editor();
        }),
        h("div", { id: "code" }), h("p", { class: "help", id: "size" }))),
    h("p", { class: "card short" }, t.short),
  );
  painter = makePainter($("canvas"));
  watch.disconnect();
  watch.observe($("canvas"));
  course();
}
const watch = new ResizeObserver(() => {
  if (painter?.resize()) draw();
});
const query = new URLSearchParams(location.search);
const wanted = [query.get("level"), shell.load("level")].map((id) => LEVELS.find((l) => l.id === id)).find(Boolean);
enter(wanted ?? LEVELS[0], query.get("p"));
shell.start();
document.fonts.ready.then(draw);
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ level: G.level.id, program: write(G.program), state: G.robot.state, x: G.robot.x, y: G.robot.y, dir: G.robot.dir, gems: G.robot.gems.size, moves: G.robot.moves, map: G.map, passed: [...G.passed], at: G.at, best: { ...G.best }, wide: G.robot.wide }),
};
