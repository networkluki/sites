// A forest to fill with life, and four experiments where one kind is taken away.
import { $, h, svg } from "./dom.js?v=df09eb2d81";
import { ANIMALS, CUT, END, KEYS, KINDS, makeForest, outcome, STARTS, summer, TESTS, YEAR } from "./model.js?v=df09eb2d81";
import { makePainter } from "./paint.js?v=df09eb2d81";
import { animal, COLOURS, drawForest, drawLines, frame } from "./scene.js?v=df09eb2d81";
import { calm, clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=df09eb2d81";
import { SOURCES } from "./sources.js?v=df09eb2d81";
import { EN } from "./text-en.js?v=df09eb2d81";
import { SV } from "./text-sv.js?v=df09eb2d81";

const WEEKS = 10; // weeks per second
const TOOLS = [...ANIMALS, "trees", "fire"];
const G = { test: null, start: "whole", tool: "hare", winter: false, seed: 1, f: null, part: 0, guess: {}, cut: null, news: [] };
const shell = makeShell({ slug: "ecosystem", SV, EN, SOURCES, build });
const { S } = shell;
let map = null;
let lines = null;
let hud = null;
const num = (x, d = 0) => x.toLocaleString(S.t.locale, { maximumFractionDigits: d });
const percent = (x) => (x / 100).toLocaleString(S.t.locale, { style: "percent" });
const amount = (key, n) => (key === "grass" || key === "trees" ? percent(n) : num(n));
const season = (week) => S.t.seasons[Math.floor((((week + 5) % YEAR) / YEAR) * 4)];
const finished = () => Boolean(G.test) && G.f.week >= END;

function begin() {
  G.f = makeForest({ start: STARTS[G.test ? "whole" : G.start], seed: G.seed, winter: G.winter });
  Object.assign(G, { part: 0, cut: null, news: [], guess: {} });
  clock.set(false);
}
function week() {
  const { f, test } = G;
  if (test && f.week === CUT) {
    f.remove(test.gone);
    G.cut = f.week;
    shell.announce(fill(S.t.say.cut, { kind: S.t.the[test.gone] }));
  }
  f.step();
  for (const kind of f.events.splice(0)) {
    G.news.push([f.week, kind]);
    shell.announce(fill(S.t.say.lost, { kind: S.t.the[kind] }));
  }
}
function step(dt) {
  G.part += dt * WEEKS;
  while (G.part >= 1 && !finished()) {
    week();
    G.part -= 1;
  }
  if (finished()) {
    G.part = 0;
    shell.announce(S.t.say.done);
  }
}
function draw() {
  if (map?.w) drawForest(map, G.f, { part: calm.matches ? 1 : Math.min(1, G.part), season: `${fill(S.t.year, { n: Math.floor(G.f.week / YEAR) + 1 })}, ${season(G.f.week)}` });
  if (lines?.w) drawLines(lines, G.f, { names: S.t.kinds, text: amount, cut: G.cut, gone: G.test ? fill(S.t.gone, { kind: S.t.the[G.test.gone] }) : "", from: Math.max(0, G.f.log.at(-1)[0] - 60 * YEAR) });
}
const clock = makeClock({ step, draw, slow, done: finished });

// ---- In words -------------------------------------------------------------------------------------

/** The most important thing going on right now. */
function told() {
  const w = S.t.say;
  const n = G.f.now();
  const animals = ANIMALS.reduce((s, k) => s + n[k], 0);
  if (finished()) return [w.done, "good"];
  if (G.test && G.cut === null) return [fill(w.before, { kind: S.t.the[G.test.gone], n: Math.max(1, Math.ceil((CUT - G.f.week) / YEAR)) }), ""];
  if (!animals) return [w.empty, "warn"];
  if (!n.hare && !n.deer) return [w.nofood, "bad"];
  if (n.deer > 210 && n.trees < 30) return [w.browse, "warn"];
  if (n.hare + n.deer > 350 && n.grass < 12) return [w.bare, "warn"];
  if (!n.wolf && n.deer > 60) return [w.nowolf, ""];
  if (n.fox && n.hare < 60) return [w.foxes, "warn"];
  if (n.trees > 85) return [w.dense, ""];
  if (ANIMALS.every((k) => n[k] > 0)) return [w.balance, "good"];
  return [w.go, ""];
}
/** Compared with a year ago. */
function trend(key) {
  const { log } = G.f;
  const [old, now] = [log[Math.max(0, log.length - 14)][1][key], log.at(-1)[1][key]];
  if (Math.abs(now - old) <= Math.max(2, old * 0.12)) return 1;
  return now > old ? 0 : 2;
}
function slow() {
  const { t } = S;
  const { f } = G;
  const n = f.now();
  hud.update({
    time: [fill(t.year, { n: Math.floor(f.week / YEAR) + 1 }), season(f.week)],
    animals: [num(ANIMALS.reduce((s, k) => s + n[k], 0)), t.hud.animalsNote],
    trees: [percent(n.trees), t.hud.treesNote, n.trees < 25 ? "warn" : ""],
    grass: [percent(n.grass), t.hud.grassNote],
  });
  const [text, kind] = told();
  put($("say"), text);
  $("say").className = `say ${kind}`;
  put($("play"), t.ui[clock.playing ? "pause" : "play"]);
  $("canvas").setAttribute("aria-label", `${t.scene.title}. ${KEYS.map((k) => `${t.kinds[k]}: ${amount(k, n[k])}`).join(", ")}`);
  for (const k of KEYS) {
    put($(`n-${k}`), amount(k, n[k]));
    put($(`t-${k}`), t.trends[trend(k)]);
    $(`web-${k}`).setAttribute("class", n[k] > 0.5 ? "node" : "node none");
  }
  for (const k of ANIMALS) {
    $(`plus-${k}`).disabled = Boolean(G.test) || n[k] >= KINDS[k].most;
    $(`minus-${k}`).disabled = Boolean(G.test) || !n[k];
  }
  $("news").replaceChildren(...G.news.slice(-5).map(([week_, kind_]) => h("li", {}, `${fill(t.year, { n: Math.floor(week_ / YEAR) + 1 })}: ${fill(t.say.lost, { kind: t.the[kind_] })}`)));
  for (const el of $("tests").children) el.setAttribute("aria-pressed", String((G.test?.id ?? "free") === el.dataset.k.slice(5)));
  answers();
  ui.sync();
}
function answers() {
  const { t } = S;
  if (!G.test) return;
  const locked = G.cut !== null;
  const n = G.test.ask.length;
  let right = 0;
  for (const key of G.test.ask) {
    for (const el of $(`ask-${key}`).querySelectorAll("button")) {
      el.setAttribute("aria-pressed", String(G.guess[key] === el.dataset.v));
      el.disabled = locked;
    }
    const line = $(`fact-${key}`);
    line.hidden = !finished();
    if (!finished()) continue;
    const o = outcome(G.f.log, key);
    const hit = G.guess[key] === o.what;
    right += hit ? 1 : 0;
    put(line, fill(t.fact, { a: amount(key, o.before), b: amount(key, o.after), what: t.changes[o.what] }) + (G.guess[key] ? ` ${hit ? t.quiz.right : t.quiz.wrong}` : ""));
    line.className = !G.guess[key] ? "" : hit ? "good" : "bad";
  }
  $("result").hidden = !finished();
  if (finished()) {
    put($("got-text"), `${Object.keys(G.guess).length ? `${fill(t.quiz.score, { n: right, all: n })}. ` : ""}${t.tests[G.test.id][2]}`);
  }
}
const refresh = () => {
  draw();
  slow();
};
const ui = makeUi(refresh);

// ---- Building the page ----------------------------------------------------------------------------

function icon(kind) {
  const c = h("canvas", { class: "icon", width: 60, height: 44, "aria-hidden": "true" });
  const p = makePainter(c);
  requestAnimationFrame(() => {
    p.resize();
    if (p.w) animal(p, kind, p.w / 2, p.h * 0.58, p.w * 0.27);
  });
  return c;
}
/** Who eats whom, from the bottom up. */
function web(t) {
  const at = { grass: [70, 150], trees: [210, 150], hare: [70, 88], deer: [210, 88], fox: [70, 26], wolf: [210, 26] };
  const eats = [["grass", "hare"], ["trees", "hare"], ["grass", "deer"], ["trees", "deer"], ["hare", "fox"], ["hare", "wolf"], ["deer", "wolf"]];
  return svg("svg", { viewBox: "0 0 280 176", role: "img", "aria-label": t.webAlt, class: "web" },
    svg("defs", {}, svg("marker", { id: "tip", viewBox: "0 0 8 8", refX: 7, refY: 4, markerWidth: 7, markerHeight: 7, orient: "auto" }, svg("path", { d: "M0 0L8 4L0 8Z" }))),
    eats.map(([a, b]) => svg("line", { x1: at[a][0] + (at[b][0] - at[a][0]) * 0.18, y1: at[a][1] - 17, x2: at[b][0] - (at[b][0] - at[a][0]) * 0.18, y2: at[b][1] + 18, "marker-end": "url(#tip)" })),
    KEYS.map((k) => svg("g", { id: `web-${k}`, class: "node" }, svg("rect", { x: at[k][0] - 56, y: at[k][1] - 15, width: 112, height: 30, rx: 8, fill: COLOURS[k] }), svg("text", { x: at[k][0], y: at[k][1] + 5 }, t.kinds[k]))));
}
function side() {
  const { t } = S;
  const guess = G.test && [
    h("h2", {}, t.guessTitle), h("p", { class: "help" }, fill(t.guessHelp, { kind: t.the[G.test.gone] })),
    ...G.test.ask.map((key) => h("div", { class: "ask", id: `ask-${key}`, role: "group", "aria-label": t.kinds[key] }, h("strong", {}, t.kinds[key]),
      h("div", { class: "seg" }, ["more", "same", "fewer"].map((v) => h("button", { type: "button", "data-k": `guess-${key}-${v}`, "data-v": v, onclick: () => {
        G.guess[key] = v;
        refresh();
      } }, t.guesses[v]))), h("p", { id: `fact-${key}`, hidden: true }))),
  ];
  $("panel").replaceChildren(...(guess || [
    h("h2", {}, t.freeTitle),
    ui.select("start", t.start, t.starts, () => G.start, (v) => {
      G.start = v;
      begin();
    }),
    ui.select("tool", t.tool, Object.fromEntries(TOOLS.map((k) => [k, t.tools[k]])), () => G.tool, (v) => {
      G.tool = v;
    }), h("p", { class: "help" }, t.toolHelp),
    ui.check("winter", t.winter, () => G.winter, (v) => {
      G.winter = v;
      G.f.winter = v;
    }),
    ui.button("dry", t.dry, () => {
      G.f.dry = 40;
      shell.announce(t.dryDone);
    }),
  ]));
}
function choose(id) {
  G.test = TESTS.find((x) => x.id === id) ?? null;
  begin();
  shell.save("test", id);
  put($("test-text"), S.t.tests[id][1]);
  side();
  refresh();
}
function build(t) {
  ui.clear();
  hud = makeHud(t.hud.title, ["time", "animals", "trees", "grass"].map((k) => [k, t.hud[k]]));
  const bar = clockBar(t, clock, {
    play: () => {
      if (finished()) begin();
      clock.set(!clock.playing);
      refresh();
    },
    restart: () => {
      G.seed += 1;
      begin();
      refresh();
    }, speeds: [0.5, 1, 2, 4, 8],
  });
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.testsTitle), h("div", { class: "seg", id: "tests" }, ["free", ...TESTS.map((x) => x.id)].map((id) => h("button", { type: "button", "data-k": `test-${id}`, onclick: () => choose(id) }, t.tests[id][0]))), h("p", { id: "test-text" }, t.tests[G.test?.id ?? "free"][1])),
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("canvas", { id: "canvas", role: "img", "aria-label": t.scene.title }), bar, h("p", { class: "say", id: "say" }),
        h("div", { class: "card", id: "result", hidden: true }, h("h2", {}, t.resultTitle), h("p", { id: "got-text" })),
        hud.el,
        h("div", { class: "chart" }, h("h3", {}, t.scene.lines), h("canvas", { id: "lines", role: "img", "aria-label": t.scene.linesAlt }))),
      h("div", { class: "column" },
        h("section", { class: "card side", id: "panel" }),
        h("section", { class: "card side" }, h("h2", {}, t.lifeTitle),
          h("table", { id: "life" }, h("thead", {}, h("tr", {}, t.columns.map((c) => h("th", { scope: "col" }, c)))),
            h("tbody", {}, KEYS.map((k) => h("tr", {}, h("th", { scope: "row" }, ANIMALS.includes(k) ? icon(k) : null, ` ${t.kinds[k]}`), h("td", { id: `n-${k}` }), h("td", { id: `t-${k}` }),
              h("td", { class: "acts" }, ANIMALS.includes(k) ? [
                h("button", { type: "button", id: `plus-${k}`, "data-k": `plus-${k}`, "aria-label": fill(t.addLabel, { n: 5, kind: t.kinds[k] }), onclick: () => {
                  G.f.add(k, 5);
                  refresh();
                } }, "+5"),
                h("button", { type: "button", id: `minus-${k}`, "data-k": `minus-${k}`, "aria-label": fill(t.removeLabel, { kind: t.the[k] }), onclick: () => {
                  G.f.remove(k);
                  G.news.push([G.f.week, k]);
                  G.cut = null;
                  refresh();
                } }, "×"),
              ] : null))))), h("ul", { id: "news" })),
        h("section", { class: "card side" }, h("h2", {}, t.webTitle), web(t)))),
    h("p", { class: "card short" }, t.short),
  );
  map = makePainter($("canvas"));
  lines = makePainter($("lines"));
  $("canvas").addEventListener("click", (e) => {
    if (G.test) return;
    const box = e.currentTarget.getBoundingClientRect();
    const at = frame(map).back(e.clientX - box.left - e.currentTarget.clientLeft, e.clientY - box.top - e.currentTarget.clientTop);
    if (G.tool === "trees" || G.tool === "fire") G.f.plant(G.tool, at, G.tool === "fire" ? 6 : 3.5);
    else G.f.add(G.tool, 5, at);
    refresh();
  });
  watch.disconnect();
  watch.observe($("canvas"));
  watch.observe($("lines"));
  map.resize();
  lines.resize();
  side();
  refresh();
}
const watch = new ResizeObserver(() => {
  if ([map, lines].map((p) => p?.resize()).some(Boolean)) draw();
});
const wanted = [new URLSearchParams(location.search).get("test"), shell.load("test")].map((id) => TESTS.find((x) => x.id === id)).find(Boolean);
G.test = wanted ?? null;
begin();
shell.start();
document.fonts.ready.then(draw);
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ test: G.test?.id ?? "free", week: G.f.week, now: G.f.now(), cut: G.cut, done: finished(), guess: { ...G.guess }, summer: summer(G.f.week), winter: G.f.winter, log: G.f.log.length }),
};
