// The signal box: switches and signals to press, and trains that come whether you are ready or not.
import { $, h } from "./dom.js?v=154a25c1bf";
import { LEVELS, makeRailway } from "./model.js?v=154a25c1bf";
import { makePainter } from "./paint.js?v=154a25c1bf";
import { COLOURS, drawPlan, frame, hit } from "./scene.js?v=154a25c1bf";
import { clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=154a25c1bf";
import { SOURCES } from "./sources.js?v=154a25c1bf";
import { EN } from "./text-en.js?v=154a25c1bf";
import { SV } from "./text-sv.js?v=154a25c1bf";

const G = { level: LEVELS[0], w: null, computer: false, helped: false, best: {}, names: {} };
const shell = makeShell({ slug: "rail-control", SV, EN, SOURCES, build });
const { S } = shell;
let painter = null;
let hud = null;
const num = (x, d = 0) => x.toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
for (const l of LEVELS) {
  const n = Number(shell.load(`stars.${l.id}`));
  if ([1, 2, 3].includes(n)) G.best[l.id] = n;
}
/** Switches and signals are numbered from left to right, places at the ends have letters. */
const controls = () => [...Object.keys(G.level.switches), ...Object.keys(G.level.signals)].sort((a, b) => G.level.nodes[a][0] - G.level.nodes[b][0] || G.level.nodes[a][1] - G.level.nodes[b][1]);
function begin(level = G.level) {
  G.level = level;
  G.w = makeRailway(level);
  G.w.computer = G.computer;
  G.helped = G.computer;
  const outs = [...new Set(level.trains.map((t) => t[2]))];
  G.names = Object.fromEntries([...controls().map((id, i) => [id, String(i + 1)]), ...outs.map((id) => [id, id])]);
  clock.set(false);
}
function step(dt) {
  G.w.step(dt);
  for (const e of G.w.events.splice(0)) shell.announce(fill(S.t.events[e], { n: G.w.done, all: G.w.total }));
  if (!G.w.over) return;
  if (G.w.over === "won" && !G.helped) {
    G.best[G.level.id] = Math.max(G.best[G.level.id] ?? 0, G.w.stars());
    shell.save(`stars.${G.level.id}`, G.best[G.level.id]);
  }
  shell.announce(told()[0]);
}
function draw() {
  if (painter?.w) drawPlan(painter, G.w, { names: G.names, words: S.t.scene.over });
}
const clock = makeClock({ step, draw, slow, done: () => Boolean(G.w.over) });

// ---- In words -------------------------------------------------------------------------------------

function told() {
  const w = S.t.say;
  const r = G.w;
  if (r.over === "won") return [fill(w.won, { n: r.total, s: num(r.mean(), 1) }), "good"];
  if (r.over === "wrong") return [fill(w.wrong, { to: r.wrong.to, at: G.names[r.wrong.at] ?? w.entrance }), "bad"];
  if (r.over) return [w[r.over], "bad"];
  if (!r.time) return [w.start, ""];
  if (r.computer) return [w.computer, ""];
  const held = r.trains.find((t) => t.v < 0.05);
  if (held && r.trains.length > 1 && r.trains.every((t) => t.v < 0.05)) return [w.stuck, "warn"];
  if (held) return [fill(w.held, { to: held.to }), ""];
  return [w.go, ""];
}
/** Which way a switch or signal is, for its button. */
function lies(id) {
  const { t } = S;
  const { w, level } = G;
  if (Object.hasOwn(w.green, id)) return w.green[id] ? t.go : t.stop;
  const [, ...arms] = level.switches[id];
  const slope = (n) => level.nodes[n][1] - level.nodes[id][1];
  const [now, other] = [slope(arms[w.set[id]]), slope(arms[1 - w.set[id]])];
  return t.ways[now === 0 ? 1 : now < 0 || now < other ? 0 : 2];
}
function press(id) {
  if (!id) return;
  if (!G.w.toggle(id)) shell.announce(G.w.computer ? S.t.say.computer : S.t.say.locked);
  refresh();
}
function slow() {
  const { t } = S;
  const w = G.w;
  hud.update({
    done: [`${w.done}/${w.total}`, t.hud.doneNote],
    late: [`${num(w.mean(), 1)} s`, fill(t.hud.lateNote, { n: num(G.level.par + 2) }), w.mean() <= G.level.par + 2 ? "good" : "warn"],
    here: [num(w.trains.length), fill(t.hud.hereNote, { n: w.waiting.length })],
    time: [`${Math.floor(w.time / 60)}:${String(Math.floor(w.time % 60)).padStart(2, "0")}`, t.hud.timeNote],
  });
  const [text, kind] = told();
  put($("say"), text);
  $("say").className = `say ${kind}`;
  put($("play"), t.ui[clock.playing ? "pause" : "play"]);
  $("canvas").setAttribute("aria-label", `${t.scene.title}. ${fill(t.scene.alt, { n: w.trains.length, list: w.trains.map((x) => x.to).join(", ") || "–" })}`);
  for (const el of $("levels").children) {
    const l = LEVELS.find((x) => x.id === el.dataset.k.slice(6));
    el.setAttribute("aria-pressed", String(l === G.level));
    const n = G.best[l.id] ?? 0;
    put(el.lastChild, "★".repeat(n) + "☆".repeat(3 - n));
    el.setAttribute("aria-label", `${t.levels[l.id][0]}, ${fill(t.stars, { n })}`);
  }
  for (const el of $("box").children) {
    const { id } = el.dataset;
    put(el.lastChild, lies(id));
    el.className = Object.hasOwn(w.green, id) ? (w.green[id] ? "go" : "stop") : "";
    el.disabled = w.computer || Boolean(w.over);
  }
  const list = [...w.trains.map((x) => [x, null]), ...w.waiting.map((x) => [x, x.time])].slice(0, 6);
  $("table").replaceChildren(...list.map(([x, time]) => h("li", {}, h("b", { class: `to to-${x.to}` }, x.to), ` ${time === null ? t.onLine : fill(t.comes, { s: num(Math.max(0, Math.ceil(time - w.time))) })}${x.fast > 1.2 ? `, ${t.fast}` : x.fast < 0.8 ? `, ${t.slowly}` : ""}`)));
  $("result").hidden = w.over !== "won";
  if (w.over === "won") {
    const n = G.helped ? 0 : w.stars();
    put($("got"), "★".repeat(n) + "☆".repeat(3 - n));
    $("got").setAttribute("aria-label", fill(t.stars, { n }));
    put($("got-text"), G.helped ? t.result.helped : n === 3 ? t.result.best : fill(t.result.less, { n: num(G.level.par + 2) }));
    $("next").hidden = G.level === LEVELS.at(-1);
  }
  ui.sync();
}
const refresh = () => {
  draw();
  slow();
};
const ui = makeUi(refresh);

// ---- Building the page ----------------------------------------------------------------------------

function panel() {
  const { t } = S;
  $("box").replaceChildren(...controls().map((id) => h("button", { type: "button", "data-k": `press-${G.names[id]}`, "data-id": id, onclick: () => press(id) }, h("strong", {}, fill(Object.hasOwn(G.w.set, id) ? t.switchName : t.signalName, { n: G.names[id] })), h("span", {}))));
  put($("level-text"), t.levels[G.level.id][1]);
}
function go(level) {
  begin(level);
  shell.save("level", level.id);
  panel();
  refresh();
  $("play").focus();
}
function build(t) {
  ui.clear();
  hud = makeHud(t.hud.title, ["done", "late", "here", "time"].map((k) => [k, t.hud[k]]));
  const again = () => {
    begin();
    panel();
  };
  const bar = clockBar(t, clock, {
    play: () => {
      if (G.w.over) again();
      clock.set(!clock.playing);
      refresh();
    },
    restart: () => {
      again();
      refresh();
    }, speeds: [0.5, 1, 1.5, 2],
  });
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.levelsTitle), h("div", { class: "seg", id: "levels" }, LEVELS.map((l) => h("button", { type: "button", "data-k": `level-${l.id}`, onclick: () => go(l) }, h("span", {}, t.levels[l.id][0]), h("span", { class: "stars" })))), h("p", { id: "level-text" })),
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("canvas", { id: "canvas", role: "img", "aria-label": t.scene.title }), bar, h("p", { class: "say", id: "say" }),
        h("div", { class: "card", id: "result", hidden: true }, h("p", { class: "big", id: "got", role: "img" }), h("p", { id: "got-text" }), h("button", { type: "button", id: "next", class: "primary", onclick: () => go(LEVELS[LEVELS.indexOf(G.level) + 1]) }, t.next)),
        hud.el),
      h("section", { class: "card side" }, h("h2", {}, t.boxTitle), h("p", { class: "help" }, t.boxHelp), h("div", { id: "box" }),
        ui.check("computer", t.computer, () => G.computer, (v) => {
          G.computer = v;
          G.w.computer = v;
          G.helped ||= v;
        }), h("p", { class: "help" }, t.computerHelp),
        h("h3", {}, t.tableTitle), h("ul", { id: "table" }))),
    h("p", { class: "card short" }, t.short),
  );
  painter = makePainter($("canvas"));
  $("canvas").addEventListener("click", (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    press(hit(G.level, frame(painter).back(e.clientX - box.left - e.currentTarget.clientLeft, e.clientY - box.top - e.currentTarget.clientTop)));
  });
  watch.disconnect();
  watch.observe($("canvas"));
  painter.resize();
  panel();
  refresh();
}
const watch = new ResizeObserver(() => {
  if (painter?.resize()) draw();
});
/** The number keys work the switches and signals, unless the visitor is writing or choosing something. */
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key) || e.target.closest?.("input, select, textarea")) return;
  press(controls()[Number(e.key) - 1]);
});
const wanted = [new URLSearchParams(location.search).get("level"), shell.load("level")].map((id) => LEVELS.find((l) => l.id === id)).find(Boolean);
begin(wanted ?? LEVELS[0]);
shell.start();
document.fonts.ready.then(draw);
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => {
    const w = G.w;
    return { level: G.level.id, time: w.time, set: { ...w.set }, green: { ...w.green }, trains: w.trains.map((t) => ({ to: t.to, v: t.v, near: t.path.at(-1) })), done: w.done, over: w.over, mean: w.mean(), best: { ...G.best }, colours: Object.keys(COLOURS).length };
  },
};
