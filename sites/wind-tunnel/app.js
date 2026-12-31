// The wind tunnel: what is in it, how the air moves around it and what force it gives.
import { chart, drawCurve, drawTime } from "./charts.js?v=3d62e41472";
import { $, h } from "./dom.js?v=3d62e41472";
import { coefficients, makeFlow, NX, NY, relaxation, reynolds, WIND } from "./flow.js?v=3d62e41472";
import { makePainter } from "./paint.js?v=3d62e41472";
import { drawTunnel, frame, SHOWN } from "./scene.js?v=3d62e41472";
import { height, loose, makeShape, RADIUS, SHAPES } from "./shapes.js?v=3d62e41472";
import { calm, clockBar, fill, makeClock, makeHud, makeShell, makeUi, put } from "./shell.js?v=3d62e41472";
import { makeSmoke } from "./smoke.js?v=3d62e41472";
import { SOURCES } from "./sources.js?v=3d62e41472";
import { EN } from "./text-en.js?v=3d62e41472";
import { SV } from "./text-sv.js?v=3d62e41472";

const RATE = 360; // steps per second at normal speed
const SETTLE = 1500; // steps before the forces count after a change
const ENOUGH = 4000; // steps before a wing's lift goes into the chart
const AIR = { syrup: 0.055, thick: 0.015, thin: 0.006 }; // viscosity in cells² per step
const VIEWS = ["speed", "pressure", "swirl"];
/** A real wing with the same symmetrical shape at a high Reynolds number, roughly. */
const REAL = [[-4, -0.43], [0, 0], [4, 0.43], [8, 0.86], [10, 1.07], [12, 1.27], [14, 1.45], [16, 1.57], [17.5, 1.25], [20, 1]];
const VEHICLES = { car: { cd: 0.28, area: 2.2 }, truck: { cd: 0.6, area: 10 } };

const flow = makeFlow();
const smoke = makeSmoke(flow, SHOWN);
const G = {
  shape: "wing", angle: 6, camber: 0, thick: 0.12, spin: 0, air: "thin", view: "speed", lines: true, arrows: true, own: new Uint8Array(NX * NY), erase: false,
  made: null, size: 1, since: 0, left: 0, turn: 0, history: [], points: new Map(), sweep: null, cursor: null, kmh: 110, lift: 0, drag: 0, loose: 0,
};
const shell = makeShell({ slug: "wind-tunnel", SV, EN, SOURCES, build });
const { S } = shell;
let painter = null;
let hud = null;
const num = (x, d = 0) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toLocaleString(S.t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });

// ---- What is in the tunnel ------------------------------------------------------------------------

const read = (key, list, other) => (list.includes(shell.load(key)) ? shell.load(key) : other);
G.view = read("view", VIEWS, G.view);
G.air = read("air", Object.keys(AIR), G.air);
G.shape = SHAPES.includes(new URLSearchParams(location.search).get("shape")) ? new URLSearchParams(location.search).get("shape") : read("shape", SHAPES, G.shape);
try {
  for (const k of JSON.parse(shell.load("own") ?? "[]")) if (Number.isInteger(k) && k >= NX && k < NX * (NY - 1) && k % NX > 20 && k % NX < 150) G.own[k] = 1;
} catch {
  // Nothing usable was saved.
}
/** Puts the chosen shape in the tunnel while the wind keeps blowing. */
function place() {
  G.made = makeShape(G);
  flow.shape(G.made.inside);
  G.size = G.made.size ?? Math.max(1, height(flow));
  flow.tau = relaxation(AIR[G.air]);
  flow.centre = G.made.centre;
  flow.spin = G.shape === "ball" ? (-G.spin * WIND) / RADIUS : 0;
  G.since = 0;
  G.history = [];
  G.lift = 0;
  G.drag = 0;
}
const change = (forget = true) => {
  if (forget) G.points.clear();
  G.sweep = null;
  place();
};
const empty = () => G.shape === "own" && !G.own.includes(1);
const mean = (i) => (G.history.length ? G.history.slice(-200).reduce((s, v) => s + v[i], 0) / Math.min(200, G.history.length) : 0);

// ---- Time -----------------------------------------------------------------------------------------

function one() {
  flow.step();
  if (flow.steps % 2 === 0) smoke.step();
  G.turn += flow.spin;
  G.since += 1;
  if (G.since < SETTLE || G.since % 20) return;
  const [d, l] = coefficients(flow.force, G.size);
  G.history.push([l, d]);
  if (G.history.length > 400) G.history.shift();
  if (G.shape === "wing") G.loose += (loose(flow) - G.loose) * 0.05;
  G.lift = mean(0);
  G.drag = mean(1);
  if (G.shape !== "wing" || G.since < ENOUGH) return;
  G.points.set(G.angle, G.lift);
  if (!G.sweep) return;
  G.angle = G.sweep.shift() ?? G.angle;
  if (!G.sweep.length) G.sweep = null;
  place();
}
function step(dt) {
  G.left += dt * RATE;
  const end = performance.now() + 14;
  while (G.left >= 1) {
    one();
    G.left -= 1;
    // A slow device shows slower air instead of a page that hangs.
    if (clock.playing && performance.now() > end) G.left = 0;
  }
}
function draw() {
  if (painter?.w) drawTunnel(painter, { ...G, flow, smoke, shape: G.made, name: G.shape }, S.t.scene);
}
const clock = makeClock({ step, draw, slow });

// ---- Refreshing -----------------------------------------------------------------------------------

function told() {
  const w = S.t.say;
  if (empty()) return w.empty;
  if (G.sweep) return fill(w.sweep, { n: G.sweep.length + 1, a: num(G.angle) });
  if (G.since < SETTLE) return w.settling;
  if (G.shape === "wing") {
    if (G.loose > 0.45) return w.stalled;
    if (G.loose > 0.12) return w.partly;
    if (Math.abs(G.lift) < 0.05) return w.noLift;
    return G.lift > 0 ? w.attached : w.pushed;
  }
  if (G.shape === "ball" && Math.abs(G.spin) > 0.05) return G.lift > 0 ? w.spinUp : w.spinDown;
  if (G.shape === "ball" || G.shape === "box") {
    const lifts = G.history.slice(-200).map((v) => v[0]);
    if (Math.max(...lifts) - Math.min(...lifts) > 0.3) return w.street;
    return G.air === "syrup" ? w.creep : w.wake;
  }
  return w[G.shape];
}
function slow() {
  const { t } = S;
  const ready = G.history.length > 0 && !empty();
  hud.update({
    lift: [ready ? num(G.lift, 2) : "–", t.hud.liftNote],
    drag: [ready ? num(G.drag, 2) : "–", t.hud.dragNote],
    ratio: [ready && G.drag > 0.01 ? num(G.lift / G.drag, 1) : "–", t.hud.ratioNote],
    re: [empty() ? "–" : num(reynolds(AIR[G.air], G.size)), t.hud.reNote],
  });
  const text = told();
  put($("say"), text);
  $("canvas").setAttribute("aria-label", `${t.scene.title}: ${t.shapes[G.shape]}. ${text}`);
  drawTime($("time"), G.history, ready ? fill(t.timeAlt, { l: num(G.lift, 2), d: num(G.drag, 2) }) : t.timeEmpty, num);
  const wing = G.shape === "wing";
  if (wing) drawCurve($("curve"), G.points, G.camber ? null : REAL, G.angle, `${t.curveAlt} ${[...G.points].sort((a, b) => a[0] - b[0]).map(([a, v]) => `${num(a)}°: ${num(v, 2)}`).join(", ")}`, num);
  for (const el of document.querySelectorAll("[data-only]")) el.hidden = !el.dataset.only.split(" ").includes(G.shape);
  $("canvas").classList.toggle("draw", G.shape === "own");
  put($("play"), t.ui[clock.playing ? "pause" : "play"]);
  ui.sync();
}
const refresh = () => {
  draw();
  slow();
};
const ui = makeUi(refresh);

// ---- Drawing an own shape -------------------------------------------------------------------------

function paint([x, y]) {
  let changed = false;
  for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) {
    const [a, b] = [x + i, y + j];
    if (Math.abs(i) + Math.abs(j) > 3 || a <= 20 || a >= 150 || b < 1 || b > NY - 2) continue;
    const k = b * NX + a;
    const value = G.erase ? 0 : 1;
    changed ||= G.own[k] !== value;
    G.own[k] = value;
  }
  return changed;
}
function brush(from, to) {
  const n = Math.max(1, Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
  let changed = false;
  for (let i = 0; i <= n; i += 1) changed = paint([Math.round(from[0] + ((to[0] - from[0]) * i) / n), Math.round(from[1] + ((to[1] - from[1]) * i) / n)]) || changed;
  if (!changed) return;
  change();
  const cells = [];
  G.own.forEach((v, k) => { if (v) cells.push(k); });
  shell.save("own", JSON.stringify(cells));
  refresh();
}
function wire(canvas) {
  let last = null;
  const at = (e) => {
    const box = canvas.getBoundingClientRect();
    return frame(painter).at(e.clientX - box.left - canvas.clientLeft, e.clientY - box.top - canvas.clientTop);
  };
  canvas.addEventListener("pointerdown", (e) => {
    if (G.shape !== "own" || e.button) return;
    canvas.setPointerCapture(e.pointerId);
    G.cursor = null;
    last = at(e);
    brush(last, last);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!last) return;
    const p = at(e);
    brush(last, p);
    last = p;
  });
  for (const name of ["pointerup", "pointercancel"]) canvas.addEventListener(name, () => { last = null; });
  canvas.addEventListener("keydown", (e) => {
    if (G.shape !== "own") return;
    const move = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, 3], ArrowDown: [0, -3] }[e.key];
    if (move) {
      const [x, y] = G.cursor ?? [72, NY / 2];
      G.cursor = [Math.max(23, Math.min(147, x + move[0])), Math.max(3, Math.min(NY - 4, y + move[1]))];
    } else if (e.key === "Enter" || e.key === " ") {
      G.cursor ??= [72, NY / 2];
      brush(G.cursor, G.cursor);
    } else return;
    e.preventDefault();
    draw();
  });
  canvas.addEventListener("blur", () => {
    G.cursor = null;
    draw();
  });
}

// ---- Building the page ----------------------------------------------------------------------------

function vehicles(t) {
  const force = (v) => 0.5 * 1.2 * v.cd * v.area * (G.kmh / 3.6) ** 2;
  return h("dl", { class: "real" }, Object.entries(VEHICLES).map(([id, v]) => {
    const out = h("dd", {});
    ui.also(() => put(out, fill(t.real.force, { n: num(force(v)), kw: num((force(v) * G.kmh) / 3600, 1) })));
    return h("div", { "data-k": `real-${id}` }, h("dt", {}, fill(t.real[id], { cd: num(v.cd, 2) })), out);
  }));
}
const only = (el, shapes) => {
  el.dataset.only = shapes;
  return el;
};
function build(t) {
  ui.clear();
  hud = makeHud(t.hud.title, ["lift", "drag", "ratio", "re"].map((key) => [key, t.hud[key]]));
  const about = h("p", { class: "help", id: "view-help" });
  ui.also(() => put(about, t.viewHelp[G.view]));
  const bar = clockBar(t, clock, {
    play: () => {
      clock.set(!clock.playing);
      refresh();
    },
    restart: () => {
      flow.reset();
      smoke.clear();
      change();
      refresh();
    }, speeds: [0.5, 1, 2],
  });
  $("app").replaceChildren(
    h("div", { class: "sim" },
      h("section", { class: "stage" },
        h("canvas", { id: "canvas", role: "img", tabindex: "0", "aria-label": t.scene.title }),
        bar,
        h("p", { class: "say", id: "say" }),
        hud.el,
        h("div", { class: "card low" }, h("h3", {}, t.timeTitle), h("p", { class: "legend" }, h("span", { class: "lift" }, t.scene.lift), h("span", { class: "drag" }, t.scene.drag)), chart("time")),
        only(h("div", { class: "card low" }, h("h3", {}, t.curveTitle), h("p", { class: "legend" }, h("span", { class: "lift" }, t.measured), h("span", { class: "real" }, t.realWing)), chart("curve"), h("p", { class: "help" }, t.curveHelp),
          ui.button("sweep", t.sweep, () => {
            G.sweep = Array.from({ length: 12 }, (_, i) => -2 + 2 * i);
            G.points.clear();
            G.angle = -4;
            place();
            clock.set(true);
          }, { off: () => Boolean(G.sweep) })), "wing")),
      h("section", { class: "card side" },
        h("h2", {}, t.toolsTitle),
        ui.choice("shape", t.shape, t.shapes, () => G.shape, (v) => {
          G.shape = v;
          shell.save("shape", v);
          change();
        }),
        only(h("div", { class: "group" },
          ui.slider("angle", t.angle, { min: -8, max: 24, step: 1, value: () => G.angle, text: (v) => `${num(v)}°`, set: (v) => {
            G.angle = v;
            change(false);
          } }),
          ui.slider("camber", t.camber, { min: 0, max: 8, step: 1, value: () => G.camber * 100, text: (v) => `${num(v)} %`, set: (v) => {
            G.camber = v / 100;
            change();
          } }),
          h("p", { class: "help" }, t.camberHelp),
          ui.slider("thick", t.thick, { min: 8, max: 24, step: 1, value: () => Math.round(G.thick * 100), text: (v) => `${num(v)} %`, set: (v) => {
            G.thick = v / 100;
            change();
          } })), "wing"),
        only(ui.slider("spin", t.spin, { min: -1.5, max: 1.5, step: 0.1, value: () => G.spin, text: (v) => (Math.abs(v) < 0.05 ? t.noSpin : fill(v > 0 ? t.backspin : t.topspin, { n: num(Math.abs(v), 1) })), set: (v) => {
          G.spin = Math.round(v * 10) / 10;
          change();
        } }), "ball"),
        only(h("div", { class: "group" }, h("p", { class: "help" }, t.drawHelp), ui.check("erase", t.erase, () => G.erase, (v) => { G.erase = v; }), ui.button("wipe", t.wipe, () => {
          G.own.fill(0);
          shell.save("own", "[]");
          change();
        }, { off: empty })), "own"),
        h("div", { class: "see" },
          ui.choice("air", t.air, t.airs, () => G.air, (v) => {
            G.air = v;
            shell.save("air", v);
            change();
          }), h("p", { class: "help" }, t.airHelp)),
        h("div", { class: "see" },
          ui.choice("view", t.view, t.views, () => G.view, (v) => {
            G.view = v;
            shell.save("view", v);
          }),
          about,
          ui.check("lines", t.lines, () => G.lines, (v) => { G.lines = v; }),
          ui.check("arrows", t.arrows, () => G.arrows, (v) => { G.arrows = v; })),
        h("div", { class: "see" }, h("h3", {}, t.real.title), h("p", { class: "help" }, t.real.help),
          ui.slider("kmh", t.real.speed, { min: 10, max: 200, step: 10, value: () => G.kmh, text: (v) => `${num(v)} km/h`, set: (v) => { G.kmh = v; } }), vehicles(t)))),
    h("p", { class: "card short" }, t.short),
  );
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
place();
shell.start();
document.fonts.ready.then(draw);
if (!calm.matches) clock.set(true);
refresh();
/** For the tests: moves time by n steps of 1/60 s, whatever the clock does. */
window.__site = {
  run: (n) => clock.run(n),
  state: () => ({ shape: G.shape, angle: G.angle, steps: flow.steps, since: G.since, lift: G.lift, drag: G.drag, points: [...G.points], own: G.own.reduce((s, v) => s + v, 0), sweep: G.sweep?.length ?? 0 }),
};
