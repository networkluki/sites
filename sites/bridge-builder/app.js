// Drawing the bridge, driving over it and showing what every bar carries.
import { $, h } from "./dom.js?v=c14febd510";
import { startFall, stepFall } from "./fall.js?v=c14febd510";
import { makePainter } from "./paint.js?v=c14febd510";
import { analyse, CELL, cost, crossing, deck, EXAMPLES, examples, lengthOf, LEVELS, limits, MARGIN, MATERIALS, refuse, same, stars, TRUCK, weight, without } from "./model.js?v=c14febd510";
import { drawBridge, frame, hit } from "./scene.js?v=c14febd510";
import { calm, clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=c14febd510";
import { SOURCES } from "./sources.js?v=c14febd510";
import { EN } from "./text-en.js?v=c14febd510";
import { SV } from "./text-sv.js?v=c14febd510";

const SPEED = 8; // m/s
const KINDS = Object.keys(MATERIALS);
const G = {
  level: LEVELS[0], bars: [], kind: "wood", tons: LEVELS[0].tons, phase: "edit", x: null, live: [], broken: [], fall: null, result: null,
  from: null, to: null, cursor: null, undo: [], bend: 1, time: 0, best: {}, message: null, peak: 0,
};
const shell = makeShell({ slug: "bridge-builder", SV, EN, SOURCES, build });
const { S } = shell;
let painter = null;
let hud = null;

// ---- Saving ---------------------------------------------------------------------------------------

/** Only bars that may be built on this level are taken from what was saved. */
function clean(level, list) {
  const out = [];
  for (const row of Array.isArray(list) ? list.slice(0, 200) : []) {
    if (!Array.isArray(row) || row.length !== 5 || !row.slice(1).every(Number.isInteger)) continue;
    const [kind, ax, ay, bx, by] = row;
    if (KINDS.includes(kind) && !refuse(level, out, [ax, ay], [bx, by], kind)) out.push({ a: [ax, ay], b: [bx, by], kind });
  }
  return out;
}
const read = (name) => {
  try {
    return JSON.parse(shell.load(name) ?? "null");
  } catch {
    return null;
  }
};
const keep = () => shell.save(`bridge.${G.level.id}`, JSON.stringify(G.bars.map((m) => [m.kind, ...m.a, ...m.b])));
const start = (level) => clean(level, read(`bridge.${level.id}`));
G.best = Object.fromEntries(LEVELS.map((l) => [l.id, read("best")?.[l.id]]).filter(([, n]) => [0, 1, 2, 3].includes(n)));
G.level = LEVELS.find((l) => l.id === new URLSearchParams(location.search).get("level")) ?? LEVELS.find((l) => l.id === shell.load("level")) ?? LEVELS[0];
G.tons = G.level.tons;
G.bars = start(G.level);
if (!G.bars.length && G.level === LEVELS[0]) G.bars = EXAMPLES.pratt(G.level, "wood");

// ---- Numbers --------------------------------------------------------------------------------------

const num = (x, d = 0) => x.toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const tonnes = (kN) => num(Math.abs(kN) / 9.81, Math.abs(kN) < 98 ? 1 : 0);
const spot = ([x, y]) => `${x}:${y}`;

// ---- Changing the bridge --------------------------------------------------------------------------

function changed(remember = true) {
  if (remember) G.undo = [...G.undo.slice(-60), G.before];
  Object.assign(G, { phase: "edit", x: null, fall: null, broken: [], live: G.bars, peak: 0 });
  keep();
  solve();
}
const edit = (run) => {
  G.before = G.bars;
  G.message = null;
  run();
  if (G.bars !== G.before) changed();
  refresh();
};
/** Draws a bar. The same bar again takes it away; another material replaces it. */
function bar(a, b) {
  const old = G.bars.find((m) => same(m, a, b));
  const rest = old ? G.bars.filter((m) => m !== old) : G.bars;
  const why = refuse(G.level, rest, a, b, G.kind);
  if (why === "same") return;
  if (old && (old.kind === G.kind || G.kind === "remove")) {
    G.bars = rest;
    return;
  }
  if (G.kind === "remove") return;
  if (why) G.message = [fill(S.t.no[why], { n: MATERIALS[G.kind].longest }), "warn"];
  else G.bars = [...rest, { a, b, kind: G.kind }];
}
function pick(p) {
  if (G.phase !== "edit") stop();
  if (!G.from) G.from = p;
  else {
    const a = G.from;
    G.from = null;
    G.to = null;
    edit(() => bar(a, p));
  }
  refresh();
}
const nearest = (x, y) => {
  const [gx, gy] = frame(painter, G.level).at(x, y);
  const p = [Math.max(0, Math.min(G.level.span, Math.round(gx))), Math.max(G.level.rows[0], Math.min(G.level.rows[1], Math.round(gy)))].map((v) => v || 0); // never -0
  return Math.hypot(gx - p[0], gy - p[1]) < 0.7 ? p : null;
};
function wire(canvas) {
  const at = (e) => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left - canvas.clientLeft, e.clientY - box.top - canvas.clientTop];
  };
  let down = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    G.cursor = null;
    const xy = at(e);
    if (G.kind === "remove") {
      if (G.phase !== "edit") stop();
      const i = hit(G.bars, frame(painter, G.level).at(...xy), 0.35);
      if (i >= 0) edit(() => { G.bars = G.bars.filter((_, k) => k !== i); });
      return;
    }
    down = nearest(...xy);
    if (down) pick(down);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!G.from) return;
    G.to = at(e);
    draw();
  });
  canvas.addEventListener("pointerup", (e) => {
    const p = nearest(...at(e));
    if (down && G.from && p && spot(p) !== spot(G.from)) pick(p);
    down = null;
  });
  canvas.addEventListener("pointercancel", () => { down = null; });
  canvas.addEventListener("keydown", (e) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (move) {
      const [x, y] = G.cursor ?? [0, 0];
      G.cursor = G.cursor ? [Math.max(0, Math.min(G.level.span, x + move[0])), Math.max(G.level.rows[0], Math.min(G.level.rows[1], y + move[1]))] : [0, 0];
      shell.announce(fill(S.t.at, { x: G.cursor[0], y: G.cursor[1] }));
    } else if ((e.key === "Enter" || e.key === " ") && G.cursor) {
      pick(G.cursor);
      shell.announce(G.from ? fill(S.t.started, { x: G.from[0], y: G.from[1] }) : $("say").textContent);
    } else if (e.key === "Escape" && G.from) {
      G.from = null;
    } else return;
    e.preventDefault();
    draw();
  });
  canvas.addEventListener("blur", () => {
    G.cursor = null;
    draw();
  });
}

// ---- Driving --------------------------------------------------------------------------------------

function solve() {
  G.result = analyse(G.level, G.live, G.x, G.tons);
  G.peak = Math.max(G.peak, G.result.bars[G.result.worst]?.use ?? 0);
}
function stop() {
  clock.set(false);
  Object.assign(G, { phase: "edit", x: null, live: G.bars, broken: [], fall: null, peak: 0, message: null });
  solve();
}
function drop() {
  G.phase = "fall";
  const first = G.broken[0];
  G.fall = startFall(G.level, G.live, G.x, first ? ((first.a[0] + first.b[0]) / 2) * CELL : (G.level.span * CELL) / 2);
  score(0);
}
/** Bars that carry too much break, and what is left has to carry the load. */
function settle() {
  for (let i = 0; i < 40; i += 1) {
    solve();
    if (!G.result.stable) return drop();
    const worst = G.result.bars[G.result.worst];
    if (!worst || worst.use <= 1) return null;
    G.broken.push(worst);
    G.live = without(G.level, G.live, worst);
    if (worst.kind === "deck") return drop();
  }
  return null;
}
function step(dt) {
  G.time += dt;
  if (G.phase === "fall") {
    stepFall(G.fall, dt);
    return;
  }
  if (G.phase !== "drive") return;
  G.x += SPEED * dt;
  settle();
  if (G.phase === "drive" && G.x >= G.level.span * CELL + TRUCK.length + MARGIN) {
    G.phase = "held";
    score(G.broken.length || G.tons < G.level.tons ? 1 : stars(G.level, G.bars, true));
  }
}
function score(n) {
  G.score = n;
  if (n <= (G.best[G.level.id] ?? -1)) return;
  G.best[G.level.id] = n;
  shell.save("best", JSON.stringify(G.best));
  levels();
}
function drive() {
  G.message = null;
  if (G.phase === "drive" || (G.phase === "fall" && G.fall.time < 4)) {
    clock.set(!clock.playing);
  } else {
    stop();
    Object.assign(G, { phase: "drive", x: -MARGIN, from: null, to: null });
    settle();
    clock.set(true);
  }
  refresh();
}
const clock = makeClock({ step, draw, slow, done: () => G.phase === "held" || G.phase === "edit" || (G.phase === "fall" && G.fall.time >= 4) });

// ---- Refreshing -----------------------------------------------------------------------------------

function draw() {
  if (painter?.w) drawBridge(painter, { ...G, grid: G.phase === "edit", marks: G.phase !== "fall", result: G.result, bend: G.phase === "fall" ? 0 : G.bend }, S.t.scene);
}
const name = (m) => `${S.t.kinds[m.kind].toLowerCase()} ${spot(m.a)}–${spot(m.b)}`;
function told() {
  const w = S.t.say;
  if (G.message) return G.message;
  if (G.phase === "held") return [G.broken.length ? w.heldBroken : G.tons < G.level.tons ? fill(w.heldLight, { n: G.level.tons }) : fill(w[`held${G.score}`], { good: num(G.level.good), best: num(G.level.best) }), "good"];
  if (G.phase === "fall") {
    const first = G.broken[0];
    if (!first) return [w.loose, "bad"];
    return [fill(first.force > 0 ? w.torn : limits(first).buckles ? w.buckled : w.crushed, { bar: name(first), n: tonnes(first.force) }), "bad"];
  }
  if (G.from) return [fill(w.next, { x: G.from[0], y: G.from[1] }), ""];
  if (!G.result.stable) return [w.unstable, "warn"];
  const worst = G.result.bars[G.result.worst];
  if (worst?.use > 1) return [fill(w.breaks, { bar: name(worst) }), "bad"];
  if (G.phase === "drive") return [w.drive, ""];
  return [G.x === null ? w.ready : fill(w.here, { bar: worst ? name(worst) : "", n: num((worst?.use ?? 0) * 100) }), ""];
}
function slow() {
  const { t } = S;
  const r = G.result;
  const worst = r.bars[r.worst];
  const spent = cost(G.bars);
  hud.update({
    cost: [`${num(spent)}`, fill(t.hud.limits, { good: num(G.level.good), best: num(G.level.best) }), spent <= G.level.best ? "good" : spent > G.level.good ? "warn" : ""],
    use: [r.stable ? `${num((worst?.use ?? 0) * 100)} %` : "–", worst ? `${name(worst)}, ${worst.force > 0 ? t.pulled : t.pushed} ${tonnes(worst.force)} t` : "", worst?.use > 1 ? "bad" : worst?.use > 0.8 ? "warn" : ""],
    sag: [r.stable ? `${num(r.sag * 1000)} mm` : "–", t.hud.sagNote],
    weight: [`${num(weight(G.bars), 1)} t`, fill(t.hud.bars, { n: G.bars.length })],
  });
  const [text, kind] = told();
  if ($("say").textContent !== text) {
    put($("say"), text);
    if (["held", "fall"].includes(G.phase)) shell.announce(text);
  }
  $("say").className = `say ${kind}`;
  $("canvas").setAttribute("aria-label", `${fill(t.scene.title, { level: t.levels[G.level.id][0], n: G.bars.length })} ${text}`);
  const top = r.bars.filter((m) => m.use > 0.005).sort((a, b) => b.use - a.use).slice(0, 6);
  const rows = top.map((m) => [name(m), `${num(lengthOf(m), 1)} m`, `${m.force > 0 ? t.pulled : t.pushed} ${tonnes(m.force)} t`, `${num(m.use * 100)} %`]);
  const code = JSON.stringify(rows) + t.code;
  if ($("rows").dataset.key !== code) {
    $("rows").dataset.key = code;
    $("rows").replaceChildren(...rows.map(([a, ...b]) => h("tr", {}, h("th", { scope: "row" }, a), b.map((x) => h("td", {}, x)))));
  }
  put($("play"), clock.playing ? t.ui.pause : G.phase === "drive" ? t.ui.play : t.ui.drive);
  ui.sync();
}
const refresh = () => {
  draw();
  slow();
};
const ui = makeUi(refresh);

// ---- Building the page ----------------------------------------------------------------------------

function setLevel(level) {
  clock.set(false);
  Object.assign(G, { level, tons: level.tons, bars: start(level), undo: [], from: null, to: null, cursor: null, message: null });
  shell.save("level", level.id);
  stop();
  levels();
  tools();
}
function levels() {
  const { t } = S;
  $("levels")?.replaceChildren(...LEVELS.map((level) => {
    const best = G.best[level.id];
    return h("button", { type: "button", "data-k": `level-${level.id}`, "aria-pressed": String(level === G.level), onclick: () => {
      setLevel(level);
      document.querySelector(`[data-k="level-${level.id}"]`).focus();
      refresh();
    } }, t.levels[level.id][0], best === undefined ? null : h("span", { class: "stars" }, h("span", { "aria-hidden": "true" }, "★".repeat(best) + "☆".repeat(3 - best)), h("span", { class: "sr" }, fill(t.starText, { n: best }))));
  }));
  if ($("level-text")) put($("level-text"), fill(t.levels[G.level.id][1], { m: G.level.span * CELL, tons: G.level.tons }));
}
/** The buttons with known bridges differ between levels. */
function tools() {
  const { t } = S;
  $("examples")?.replaceChildren(...examples(G.level).map((id) => h("button", { type: "button", "data-k": `example-${id}`, onclick: () => edit(() => {
    G.from = null;
    G.bars = EXAMPLES[id](G.level, id === "cables" ? "cable" : G.kind === "steel" ? "steel" : "wood");
    G.message = [t.examples[id][1], ""];
  }) }, t.examples[id][0])));
}
/** The slider reaches as far as the level's bridge. */
function room() {
  ui.also(() => { document.querySelector('[data-k="at"]').max = String(G.level.span * CELL + TRUCK.length); });
  return "";
}
function build(t) {
  ui.clear();
  hud = makeHud(t.hud.title, ["cost", "use", "sag", "weight"].map((key) => [key, t.hud[key]]));
  const about = h("p", { class: "help", id: "about" });
  ui.also(() => put(about, t.about[G.kind]));
  const buttons = clockBar(t, clock, { play: drive, restart: () => { stop(); refresh(); }, speeds: [0.25, 0.5, 1, 2] });
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.levelsTitle), h("div", { class: "seg", id: "levels" }), h("p", { id: "level-text" })),
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("canvas", { id: "canvas", role: "img", tabindex: "0", "aria-label": "", "aria-describedby": "keys" }),
        h("p", { class: "legend" }, h("span", { class: "pull" }, t.legend.pull), h("span", { class: "push" }, t.legend.push), h("span", {}, t.legend.percent)),
        buttons,
        h("p", { class: "say", id: "say" }),
        hud.el),
      h("section", { class: "card side" },
        h("h2", {}, t.toolsTitle),
        ui.choice("kind", t.material, t.kindNames, () => G.kind, (v) => {
          G.kind = v;
          G.from = null;
        }),
        about,
        h("p", { class: "help", id: "keys" }, t.keys),
        h("div", { class: "seg" },
          ui.button("undo", t.undo, () => {
            G.bars = G.undo.pop();
            G.from = null;
            G.message = null;
            changed(false);
          }, { off: () => !G.undo.length }),
          ui.button("clear", t.clear, () => edit(() => {
            G.from = null;
            G.bars = [];
          }), { off: () => !G.bars.length })),
        h("div", { class: "see" }, h("h3", {}, t.examplesTitle), h("p", { class: "help" }, t.examplesHelp), h("div", { class: "seg", id: "examples" })),
        h("div", { class: "see" }, h("h3", {}, t.tryTitle),
          room(),
          ui.slider("at", t.truckAt, { min: 0, max: 46, step: 0.5, value: () => G.x ?? 0, text: (v) => (G.x === null ? t.noTruck : `${num(v, 1)} m`), set: (v) => {
            const x = Number(v);
            stop();
            G.x = x > 0 ? x : null;
            solve();
          } }),
          ui.slider("tons", t.tons, { min: 5, max: 120, step: 5, value: () => G.tons, text: (v) => `${num(v)} ${t.ton}`, set: (v) => {
            const { x, phase } = G;
            stop();
            G.tons = Number(v);
            if (phase === "edit") G.x = x;
            solve();
          } }),
          ui.check("bend", t.bend, () => G.bend > 1, (v) => { G.bend = v ? 40 : 1; })),
        h("div", { class: "see" }, h("h3", {}, t.barsTitle), h("table", {}, h("thead", {}, h("tr", {}, t.barsHead.map((x) => h("th", { scope: "col" }, x)))), h("tbody", { id: "rows" }))))),
    h("p", { class: "card short" }, t.short),
  );
  levels();
  tools();
  painter = makePainter($("canvas"));
  wire($("canvas"));
  watch.disconnect();
  watch.observe($("canvas"));
  painter.resize();
  refresh();
}
const watch = new ResizeObserver(() => {
  if (painter?.resize()) draw();
});
G.live = G.bars;
solve();
shell.start();
document.fonts.ready.then(draw);
refresh();
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ level: G.level.id, bars: G.bars.map((m) => [m.kind, ...m.a, ...m.b]), phase: G.phase, x: G.x, broken: G.broken.length, score: G.score ?? null, peak: G.peak, crossing: crossing(G.level, G.bars, G.tons, 2).use, road: deck(G.level).length }),
  spot: (x, y) => {
    const f = frame(painter, G.level);
    return { x: f.x(x * CELL), y: f.y(y * CELL) };
  },
};
