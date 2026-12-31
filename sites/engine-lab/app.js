// Three engines on a test bench: turn them, change them and see what they give.
import { $, h } from "./dom.js?v=f718e4d7ec";
import { makeStage } from "./gl.js?v=f718e4d7ec";
import { curve, GOALS, KINDS, measure, STROKES, strokeAt } from "./model.js?v=f718e4d7ec";
import { makePainter } from "./paint.js?v=f718e4d7ec";
import { drawCurves, drawEngine, drawNames, drawPull, pistons, rotor, SHAPES } from "./scene.js?v=f718e4d7ec";
import { calm, clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=f718e4d7ec";
import { SOURCES } from "./sources.js?v=f718e4d7ec";
import { EN } from "./text-en.js?v=f718e4d7ec";
import { SV } from "./text-sv.js?v=f718e4d7ec";

const SLOW = 60; // the picture runs this many times slower than the engine
const HOME = Object.freeze({ yaw: 0.55, pitch: 0.22, zoom: 1 });
const G = { kind: "petrol", rpm: 2000, gas: 0.6, ratio: { petrol: KINDS.petrol.start, diesel: KINDS.diesel.start }, single: true, names: true, deg: 380, done: new Set(), m: null, look: { ...HOME } };
const CURVES = Object.fromEntries(Object.keys(KINDS).map((k) => [k, curve(k)]));
const shell = makeShell({ slug: "engine-lab", SV, EN, SOURCES, build });
const { S } = shell;
let view = null;
let tags = null;
let pullChart = null;
let curveChart = null;
let hud = null;
const num = (x, d = 0) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const percent = (x) => Math.max(0, x).toLocaleString(S.t.locale, { style: "percent" });
for (const id of (shell.load("goals") ?? "").split(",")) if (GOALS.some((g) => g.id === id)) G.done.add(id);

const settings = () => ({ rpm: G.rpm, gas: G.gas, ratio: G.ratio[G.kind] });
function tune() {
  const k = KINDS[G.kind];
  G.rpm = Math.min(k.top, Math.max(k.idle, G.rpm));
  G.m = measure(G.kind, settings());
  for (const g of GOALS) if (!G.done.has(g.id) && g.test(G.kind, G.m, settings())) {
    G.done.add(g.id);
    shell.save("goals", [...G.done].join(","));
    shell.announce(fill(S.t.goalDone, { name: S.t.goals[g.id][0] }));
  }
}
function draw() {
  const { t } = S;
  if (tags?.w) {
    const scene = G.kind === "electric" ? rotor({ deg: G.deg, gas: G.gas }) : pistons(G.kind, G.m, { deg: G.deg, ratio: G.ratio[G.kind], single: G.single });
    const spots = drawEngine(view, scene, { w: tags.w, h: tags.h, ...G.look });
    if (G.names && view) drawNames(tags, spots, t.parts);
    else tags.g.clearRect(0, 0, tags.w, tags.h);
  }
  if (pullChart?.w) drawPull(pullChart, G.kind, G.m, G.deg, t.pull, num);
  if (curveChart?.w) drawCurves(curveChart, CURVES, G.kind, [G.rpm, G.m.mean], t.kinds, num);
}
const clock = makeClock({
  step: (dt) => {
    G.deg = (G.deg + (G.rpm * 6 * dt) / SLOW) % 720;
  }, draw, slow, done: () => false,
});

// ---- In words -------------------------------------------------------------------------------------

function told() {
  const w = S.t.say;
  const { m, kind } = G;
  if (kind === "electric") return !G.gas ? [w.off, ""] : !G.rpm ? [w.still, "good"] : m.limit < 300 ? [w.field, ""] : [w.electric, ""];
  if (!m.fires) return [fill(w.cold, { n: num(m.squeezed - 273) }), "bad"];
  if (m.knocks) return [w.knock, "bad"];
  if (m.mean < 0) return [w.weak, "warn"];
  if (kind === "petrol" && G.gas < 0.25) return [w.throttle, ""];
  return [w[strokeAt(G.deg)], ""];
}
function slow() {
  const { t } = S;
  const { m, kind } = G;
  const electric = kind === "electric";
  hud.update({
    torque: [`${num(m.mean)} Nm`, t.hud.torqueNote],
    power: [`${num(m.power)} kW`, fill(t.hud.powerNote, { n: num(m.power * 1.3596) })],
    use: [percent(m.efficiency), t.hud.useNote, m.efficiency > 0.33 ? "good" : m.efficiency < 0.2 ? "warn" : ""],
    peak: electric ? [`${num(m.lost, 1)} kW`, t.hud.lostNote] : [`${num(m.most)} bar`, t.hud.peakNote, m.knocks ? "bad" : ""],
  });
  const [text, tone] = told();
  put($("say"), text);
  $("say").className = `say ${tone}`;
  put($("play"), t.ui[clock.playing ? "pause" : "play"]);
  for (const el of $("kinds").children) el.setAttribute("aria-pressed", String(el.dataset.k === `kind-${kind}`));
  put($("kind-text"), t.about[kind]);
  $("strokes").hidden = electric;
  for (const [i, el] of [...$("strokes").children].entries()) {
    if (STROKES[i] === strokeAt(G.deg)) el.setAttribute("aria-current", "step");
    else el.removeAttribute("aria-current");
  }
  for (const id of ["ratio", "single"]) $("panel").querySelector(`[data-k=${id}]`).closest(".only, label").hidden = electric;
  // Where the energy goes.
  const moves = Math.max(0, m.efficiency);
  const warm = electric ? 1 - moves : Math.min(1 - moves, m.walls + (m.fuel ? m.rub / m.fuel : 0));
  for (const [id, v] of [["moves", moves], ["warm", warm], ["smoke", Math.max(0, 1 - moves - warm)]]) {
    $(`bar-${id}`).style.flexGrow = String(Math.round(v * 1000) / 1000);
    $(`bar-${id}`).hidden = v < 0.005;
    put($(`share-${id}`), percent(v));
  }
  $("row-smoke").hidden = electric;
  $("canvas").setAttribute("aria-label", `${t.scene[kind]} ${text}`);
  for (const g of GOALS) {
    $(`goal-${g.id}`).className = G.done.has(g.id) ? "done" : "";
    put($(`mark-${g.id}`), G.done.has(g.id) ? "✓" : "○");
    $(`mark-${g.id}`).setAttribute("aria-label", G.done.has(g.id) ? t.reached : t.notReached);
  }
  ui.sync();
}
const refresh = () => {
  tune();
  draw();
  slow();
};
const ui = makeUi(refresh);
const look = (change) => {
  Object.assign(G.look, change);
  G.look.pitch = Math.min(1.35, Math.max(-0.5, G.look.pitch));
  G.look.zoom = Math.min(2.4, Math.max(0.6, G.look.zoom));
  draw();
};

// ---- Building the page ----------------------------------------------------------------------------

function build(t) {
  ui.clear();
  hud = makeHud(t.hud.title, ["torque", "power", "use", "peak"].map((k) => [k, t.hud[k]]));
  const bar = clockBar(t, clock, {
    play: () => {
      clock.set(!clock.playing);
      refresh();
    },
    restart: () => {
      G.deg = 0;
      refresh();
    }, speeds: [0.1, 0.25, 0.5, 1, 2],
  });
  const turn = (id, change) => h("button", { type: "button", "data-k": `look-${id}`, "aria-label": t.look[id][1], onclick: () => look(change()) }, t.look[id][0]);
  $("app").replaceChildren(
    h("section", { class: "days" }, h("h2", {}, t.kindsTitle), h("div", { class: "seg", id: "kinds" }, Object.keys(KINDS).map((k) => h("button", { type: "button", "data-k": `kind-${k}`, onclick: () => {
      G.kind = k;
      shell.save("kind", k);
      Object.assign(G.look, HOME);
      refresh();
    } }, t.kinds[k]))), h("p", { id: "kind-text" })),
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("div", { class: "view", id: "view" }, h("canvas", { id: "canvas", role: "img", "aria-label": "" }), h("canvas", { id: "tags", "aria-hidden": "true" }), h("p", { id: "nogl", hidden: true }, t.nogl)),
        h("div", { class: "seg look", role: "group", "aria-label": t.lookTitle }, turn("left", () => ({ yaw: G.look.yaw - 0.35 })), turn("right", () => ({ yaw: G.look.yaw + 0.35 })), turn("up", () => ({ pitch: G.look.pitch + 0.2 })), turn("down", () => ({ pitch: G.look.pitch - 0.2 })), turn("near", () => ({ zoom: G.look.zoom * 1.2 })), turn("away", () => ({ zoom: G.look.zoom / 1.2 })), turn("home", () => ({ ...HOME }))),
        bar, h("ol", { id: "strokes" }, STROKES.map((k) => h("li", {}, t.strokes[k]))), h("p", { class: "say", id: "say" }), hud.el,
        h("div", { class: "chart" }, h("h3", {}, t.pull.title), h("p", { class: "help" }, t.pull.help), h("canvas", { id: "pull", role: "img", "aria-label": t.pull.alt })),
        h("div", { class: "chart" }, h("h3", {}, t.curves.title), h("p", { class: "help" }, t.curves.help), h("canvas", { id: "curves", role: "img", "aria-label": t.curves.alt }))),
      h("div", { class: "column" },
        h("section", { class: "card side", id: "panel" }, h("h2", {}, t.panelTitle),
          ui.slider("rpm", t.rpm, { min: 0, max: 12000, step: 100, value: () => G.rpm, text: (v) => `${num(v)} ${t.perMinute}`, set: (v) => {
            G.rpm = v;
          } }),
          ui.slider("gas", t.gas, { min: 0, max: 1, step: 0.05, value: () => G.gas, text: percent, set: (v) => {
            G.gas = v;
          } }),
          h("div", { class: "only" }, ui.slider("ratio", t.ratio, { min: 8, max: 22, step: 0.5, value: () => G.ratio[G.kind] ?? 8, text: (v) => `${num(v, 1)}:1`, set: (v) => {
            if (G.kind !== "electric") G.ratio[G.kind] = Math.min(KINDS[G.kind].ratio[1], Math.max(KINDS[G.kind].ratio[0], v));
          } })),
          ui.slider("deg", t.deg, { min: 0, max: 715, step: 5, value: () => Math.floor(G.deg / 5) * 5, text: (v) => `${num(v)}°`, set: (v) => {
            clock.set(false);
            G.deg = v;
          } }),
          ui.check("single", t.single, () => G.single, (v) => {
            G.single = v;
          }),
          ui.check("names", t.names, () => G.names, (v) => {
            G.names = v;
          }), h("p", { class: "help" }, fill(t.bench, { n: SLOW }))),
        h("section", { class: "card side" }, h("h2", {}, t.energyTitle), h("div", { class: "energy", "aria-hidden": "true" }, ["moves", "warm", "smoke"].map((k) => h("div", { id: `bar-${k}`, class: k }))),
          h("ul", { class: "shares" }, ["moves", "warm", "smoke"].map((k) => h("li", { id: `row-${k}` }, h("i", { class: k }), h("span", {}, t.energy[k]), h("b", { id: `share-${k}` }))))),
        h("section", { class: "card side" }, h("h2", {}, t.goalsTitle), h("ul", { id: "goals" }, GOALS.map((g) => h("li", { id: `goal-${g.id}` }, h("span", { id: `mark-${g.id}`, class: "mark", role: "img" }), h("div", {}, h("strong", {}, t.goals[g.id][0]), h("p", {}, t.goals[g.id][1])))))))),
    h("p", { class: "card short" }, t.short),
  );
  view = makeStage($("canvas"), SHAPES);
  $("nogl").hidden = Boolean(view);
  tags = makePainter($("tags"));
  pullChart = makePainter($("pull"));
  curveChart = makePainter($("curves"));
  drag($("view"));
  watch.disconnect();
  for (const id of ["view", "pull", "curves"]) watch.observe($(id));
  resize();
  refresh();
}
const resize = () => [view, tags, pullChart, curveChart].map((p) => p?.resize()).some(Boolean);
const watch = new ResizeObserver(() => {
  if (resize()) draw();
});
/** Drag sideways to go around the engine. A finger moving up or down still scrolls the page. */
function drag(el) {
  let from = null;
  el.addEventListener("pointerdown", (e) => {
    from = [e.clientX, e.clientY];
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => {
    if (!from) return;
    look({ yaw: G.look.yaw - (e.clientX - from[0]) * 0.008, pitch: G.look.pitch + (e.pointerType === "mouse" ? (e.clientY - from[1]) * 0.006 : 0) });
    from = [e.clientX, e.clientY];
  });
  for (const name of ["pointerup", "pointercancel"]) el.addEventListener(name, () => {
    from = null;
  });
}
const asked = [new URLSearchParams(location.search).get("engine"), shell.load("kind")].find((k) => k && Object.hasOwn(KINDS, k));
if (asked) G.kind = asked;
tune();
shell.start();
if (!calm.matches) {
  clock.set(true);
  slow();
}
document.fonts.ready.then(draw);
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ kind: G.kind, rpm: G.rpm, gas: G.gas, ratio: { ...G.ratio }, deg: G.deg, stroke: strokeAt(G.deg), torque: G.m.mean, power: G.m.power, efficiency: G.m.efficiency, goals: [...G.done], look: { ...G.look }, gl: Boolean(view) }),
};
