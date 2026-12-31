// The game: choose a case, call the body's defenders, and see how much of the tissue is saved.
import { $, h } from "./dom.js?v=1cfc0ba0ed";
import { CASES, DAY, makeBody, TOOLS } from "./model.js?v=1cfc0ba0ed";
import { makePainter } from "./paint.js?v=1cfc0ba0ed";
import { drawKind, drawTissue, frame, INK } from "./scene.js?v=1cfc0ba0ed";
import { clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=1cfc0ba0ed";
import { SOURCES } from "./sources.js?v=1cfc0ba0ed";
import { EN } from "./text-en.js?v=1cfc0ba0ed";
import { SV } from "./text-sv.js?v=1cfc0ba0ed";

const PACE = 0.7; // seconds in the model per second on the screen
const KINDS = ["virus", "bacterium", "strong", "macrophage", "neutrophil", "messenger", "killer", "plasma", "antibody"];
const G = { id: "cut", vaccine: false, body: null, round: 0, cursor: null, best: {}, reached: false };
const shell = makeShell({ slug: "immune-defense", SV, EN, SOURCES, build });
const { S } = shell;
let painter = null;
let hud = null;
const num = (x, d = 0) => x.toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const percent = (x) => x.toLocaleString(S.t.locale, { style: "percent" });
const day = () => Math.floor(G.body.time / DAY) + 1;
/** The flu is counted once with and once without the vaccine. */
const key = () => (G.body.vaccine ? `${G.id}-vaccine` : G.id);
const KEYS = Object.keys(CASES).flatMap((id) => (CASES[id].choice ? [id, `${id}-vaccine`] : [id]));
try {
  const saved = JSON.parse(shell.load("best") ?? "{}");
  for (const k of KEYS) if ([1, 2, 3].includes(saved?.[k])) G.best[k] = saved[k];
} catch {
  // Nothing usable was saved.
}

function begin(id = G.id) {
  G.id = id;
  G.round += 1;
  G.body = makeBody(id, { seed: 100 + G.round, vaccine: G.vaccine });
  G.cursor = null;
  clock.set(false);
}
function step(dt) {
  G.body.step(dt * PACE);
  for (const e of G.body.events.splice(0)) {
    if (e === "won") {
      G.best[key()] = Math.max(G.best[key()] ?? 0, G.body.stars());
      shell.save("best", JSON.stringify(G.best));
    }
    shell.announce(S.t.events[e]);
  }
}
function draw() {
  if (painter?.w) drawTissue(painter, G.body, { cursor: G.cursor, words: S.t.scene });
}
const clock = makeClock({ step, draw, slow, done: () => Boolean(G.body.over) });

// ---- In words -------------------------------------------------------------------------------------

function told() {
  const w = S.t.say;
  const b = G.body;
  const sick = b.cells.filter((c) => c.state === "infected").length;
  if (b.over === "won") return [`${fill(w.won, { p: percent(b.share()) })} ${w.lesson[G.id]}`, "good"];
  if (b.over === "lost") return [`${w.lost} ${b.count.treated === 0 && b.doses < 3 && !b.bacteria.length ? w.wasted : w.hint[G.id]}`, "bad"];
  if (b.time < 0.1) return [w.start, ""];
  if (b.time < b.dose) return [b.bacteria.length ? (b.bacteria.some((x) => x.strong) ? w.doseStrong : w.dose) : w.doseVirus, b.bacteria.length ? "" : "warn"];
  if (!b.learn && !b.ready && !b.immune.some((m) => m.kind === "messenger") && b.virus.length) return [w.send, "warn"];
  if (b.learn && !b.ready) return [fill(b.memory ? w.remember : w.learning, { d: num((b.learn - b.time) / DAY, 1) }), ""];
  if (b.ready && sick) return [w.ready, "good"];
  if (b.bacteria.length > 60) return [w.many, "warn"];
  return [w.go, ""];
}
function slow() {
  const { t } = S;
  const b = G.body;
  const sick = b.cells.filter((c) => c.state === "infected").length;
  hud.update({
    share: [percent(b.share()), t.hud.shareNote, b.share() < 0.65 ? "bad" : b.share() < 0.85 ? "warn" : "good"],
    enemies: [num(b.virus.length + b.bacteria.length), fill(t.hud.enemiesNote, { v: num(b.virus.length), b: num(b.bacteria.length) })],
    sick: [num(sick), t.hud.sickNote, sick > 12 ? "warn" : ""],
    day: [num(day()), t.hud.dayNote],
  });
  const [text, kind] = told();
  put($("say"), text);
  $("say").className = `say ${kind}`;
  $("canvas").setAttribute("aria-label", `${t.scene.title}. ${fill(t.scene.alt, { p: percent(b.share()), v: b.virus.length, b: b.bacteria.length, s: sick })}`);
  $("energy").value = b.energy;
  put($("energy-text"), num(Math.floor(b.energy)));
  put($("play"), t.ui[clock.playing ? "pause" : "play"]);
  put($("case-text"), t.cases[G.id][1]);
  for (const el of $("cases").children) {
    const id = el.dataset.k.slice(5);
    el.setAttribute("aria-pressed", String(id === G.id));
    const n = Math.max(G.best[id] ?? 0, G.best[`${id}-vaccine`] ?? 0);
    put(el.querySelector(".stars"), "★".repeat(n) + "☆".repeat(3 - n));
    el.querySelector(".stars").setAttribute("aria-label", fill(t.stars, { n }));
  }
  $("vaccine-box").hidden = !CASES[G.id].choice;
  const done = $("result");
  done.hidden = !b.over;
  if (b.over && done.dataset.round !== `${G.round}${t.code}`) {
    done.dataset.round = `${G.round}${t.code}`;
    const at = Object.keys(CASES).indexOf(G.id);
    const next = Object.keys(CASES)[at + 1];
    done.replaceChildren(
      h("p", { class: "big", "aria-label": fill(t.stars, { n: b.stars() }) }, "★".repeat(b.stars()) + "☆".repeat(3 - b.stars())),
      h("p", {}, fill(t.result, { day: num(day()), eaten: num(b.count.eaten), killed: num(b.count.killed), caught: num(b.count.caught), treated: num(b.count.treated) })),
      h("div", { class: "seg" }, h("button", { type: "button", "data-k": "again", onclick: () => { begin(); refresh(); $("play").focus(); } }, t.again), next && b.over === "won" ? h("button", { type: "button", class: "primary", "data-k": "next", onclick: () => pick(next) }, fill(t.next, { name: t.cases[next][0] })) : null),
    );
  }
  ui.sync();
}
const refresh = () => {
  draw();
  slow();
};
const ui = makeUi(refresh);
function pick(id) {
  begin(id);
  shell.save("case", id);
  refresh();
  $("play").focus();
}

// ---- Pointing at a place --------------------------------------------------------------------------

function aim(at) {
  const [x, y] = [Math.max(3, Math.min(157, at[0])), Math.max(3, Math.min(87, at[1]))];
  const { flag } = G.body;
  G.body.flag = flag && Math.hypot(flag[0] - x, flag[1] - y) < 5 ? null : [x, y];
  refresh();
}
function wire(canvas) {
  canvas.addEventListener("click", (e) => {
    const box = canvas.getBoundingClientRect();
    G.cursor = null;
    aim(frame(painter).back(e.clientX - box.left - canvas.clientLeft, e.clientY - box.top - canvas.clientTop));
  });
  canvas.addEventListener("keydown", (e) => {
    const move = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
    if (move) {
      const [x, y] = G.cursor ?? G.body.flag ?? [80, 45];
      G.cursor = [Math.max(4, Math.min(156, x + move[0])), Math.max(4, Math.min(86, y + move[1]))];
    } else if (e.key === "Enter" || e.key === " ") aim(G.cursor ?? [80, 45]);
    else return;
    e.preventDefault();
    draw();
  });
  canvas.addEventListener("blur", () => {
    G.cursor = null;
    draw();
  });
}

// ---- Building the page ----------------------------------------------------------------------------

function sample(kind) {
  const canvas = h("canvas", { class: "sample", "aria-hidden": "true" });
  requestAnimationFrame(() => {
    const p = makePainter(canvas);
    p.resize();
    if (!p.w) return;
    p.clear(INK.stage);
    drawKind(p, kind, p.w / 2, p.h / 2, kind === "macrophage" || kind === "messenger" ? 3 : 4.2);
  });
  return canvas;
}
function build(t) {
  ui.clear();
  hud = makeHud(t.hud.title, ["share", "enemies", "sick", "day"].map((k) => [k, t.hud[k]]));
  const bar = clockBar(t, clock, {
    play: () => {
      if (G.body.over) begin();
      clock.set(!clock.playing);
      refresh();
    },
    restart: () => {
      begin();
      refresh();
    }, speeds: [0.5, 1, 2],
  });
  const tool = (id) => {
    const cost = TOOLS[id].cost;
    return h("div", { class: "tool" }, ui.button(id, [h("strong", {}, t.tools[id][0]), h("span", {}, fill(t.cost, { n: cost }))], () => G.body.use(id), { off: () => !G.body.can(id) }), h("p", { class: "help" }, t.tools[id][1]));
  };
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.casesTitle), h("div", { class: "seg", id: "cases" }, Object.keys(CASES).map((id) => h("button", { type: "button", "data-k": `case-${id}`, onclick: () => pick(id) }, h("span", {}, t.cases[id][0]), h("span", { class: "stars", role: "img" })))),
      h("p", { id: "case-text" }),
      h("div", { id: "vaccine-box" }, ui.check("vaccine", t.vaccine, () => G.vaccine, (v) => {
        G.vaccine = v;
        begin();
      }))),
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("canvas", { id: "canvas", role: "img", tabindex: "0", "aria-label": t.scene.title }), bar,
        h("p", { class: "say", id: "say" }),
        h("div", { class: "card", id: "result", hidden: true }),
        hud.el, h("p", { class: "help flag-help" }, t.flagHelp),
        h("section", { class: "card who" }, h("h2", {}, t.keyTitle), h("ul", { class: "key" }, KINDS.map((kind) => h("li", {}, sample(kind), h("div", {}, h("strong", {}, t.kinds[kind][0]), h("p", { class: "help" }, t.kinds[kind][1]))))))),
      h("section", { class: "card side" }, h("h2", {}, t.toolsTitle),
        h("div", { class: "field" }, h("div", { class: "row" }, h("label", { for: "energy" }, t.energy), h("output", { id: "energy-text" })), h("progress", { id: "energy", max: "100" })),
        h("div", { class: "tools" }, ["neutrophil", "messenger", "warn"].map(tool)),
        h("div", { class: "see" }, h("h3", {}, t.learned), h("p", { class: "help" }, t.learnedHelp), h("div", { class: "tools" }, ["killer", "plasma"].map(tool))),
        h("div", { class: "see" }, ui.check("fever", t.fever, () => G.body.fever, (v) => { G.body.fever = v && !G.body.over; }), h("p", { class: "help" }, t.feverHelp),
          h("div", { class: "tool" }, ui.button("dose", [h("strong", {}, t.dose), h("span", { id: "doses" })], () => G.body.treat(), { off: () => Boolean(G.body.over) || !G.body.doses || G.body.time < G.body.dose }), h("p", { class: "help" }, t.doseHelp))))),
    h("p", { class: "card short" }, t.short),
  );
  ui.also(() => put($("doses"), fill(t.dosesLeft, { n: G.body.doses })));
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
const wanted = [new URLSearchParams(location.search).get("case"), shell.load("case")].find((v) => Object.hasOwn(CASES, v ?? ""));
begin(wanted ?? "cut");
shell.start();
document.fonts.ready.then(draw);
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => {
    const b = G.body;
    return { id: G.id, vaccine: b.vaccine, time: b.time, energy: b.energy, share: b.share(), virus: b.virus.length, bacteria: b.bacteria.length, sick: b.cells.filter((c) => c.state === "infected").length, immune: b.immune.map((m) => m.kind), ready: b.ready, over: b.over, stars: b.stars(), flag: b.flag, doses: b.doses, fever: b.fever, best: { ...G.best } };
  },
};
