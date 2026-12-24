// The heart lab on the page: a beating heart in cross-section, a monitor with ECG and pressure,
// the sliders, and counting your own pulse by tapping.
import { STEP } from "./clock.js?v=6c142c7041";
import { $, h, s, setText } from "./dom.js?v=6c142c7041";
import { count, fill, fixed } from "./format.js?v=6c142c7041";
import { PHASES, RATE, STROKE, TAPS, addTap, atrium, cardiacOutput, clampTo, ecg, phase, pressure, pumpingShare, rescale, tapRate, turnoverTime, valves, volume } from "./heart.js?v=6c142c7041";
import { makePlayer } from "./player.js?v=6c142c7041";
import { refs } from "./sections.js?v=6c142c7041";
import { VIEW_SOURCES } from "./sources.js?v=6c142c7041";

export const WINDOW = 3; // seconds on the monitor
const EVERY = 1; // steps of the clock per point on the curves
const POINTS = Math.round(WINDOW / (STEP * EVERY));
export const PRESETS = Object.freeze({ rest: [70, 70], stairs: [110, 90], hard: [180, 110], trained: [50, 110] });
export const STEP_SECONDS = 0.05;

// Chambers around their own middle, so that they can be scaled: [id, x, y, path].
const CHAMBERS = [
  ["ra", 96, 112, "M-30 -26C-14 -38 16 -36 26 -22C34 -8 32 14 22 28C8 38 -18 36 -30 22C-38 8 -38 -12 -30 -26Z"],
  ["la", 206, 100, "M-28 -24C-12 -34 18 -34 30 -22C38 -8 36 12 26 24C10 34 -16 32 -28 22C-36 8 -36 -12 -28 -24Z"],
  ["rv", 128, 188, "M-34 -34C-14 -42 10 -40 24 -30C28 -6 34 22 40 44C20 40 -8 28 -24 8C-34 -6 -38 -20 -34 -34Z"],
  ["lv", 204, 184, "M-26 -38C-8 -46 22 -44 36 -32C44 -8 34 26 6 52C-8 44 -20 20 -26 -6Z"],
];

export function makeHeart(ctx) {
  const { state } = ctx;
  let t = 0; // seconds since the QRS of this beat
  let elapsed = 0;
  let odd = 0;
  let taps = [];
  const trace = { ecg: [], ventricle: [], aorta: [] };
  const parts = {};

  const player = makePlayer({
    button: $("he-play"), select: $("he-speed"), stage: $("he-stage"), isShown: () => state.view === "heart", onSpeed: (v) => { ctx.saveSpeed(v); draw(); },
    run(steps) { move(steps); draw(); },
  });

  function sample(at) {
    const p = pressure(at, state.bpm);
    trace.ecg.push(ecg(at, state.bpm));
    trace.ventricle.push(p.ventricle);
    trace.aorta.push(p.aorta);
    for (const list of Object.values(trace)) if (list.length > POINTS) list.shift();
  }
  function move(steps) {
    for (let i = 0; i < steps; i += 1) {
      t = (t + STEP) % (60 / state.bpm);
      elapsed += STEP;
      odd = (odd + 1) % EVERY;
      if (!odd) sample(t);
    }
  }
  /** The window filled as if the heart had been beating like this all along. */
  function start() {
    t = 0;
    elapsed = 0;
    odd = 0;
    for (const list of Object.values(trace)) list.length = 0;
    for (let i = POINTS - 1; i >= 0; i -= 1) sample(-i * STEP * EVERY);
  }

  function build() {
    const svg = $("he-figure");
    const vessel = (d, cls) => s("path", { d, class: `vessel ${cls}` });
    const label = (id, x, y, anchor = "middle") => s("text", { x, y, class: "he-text", "text-anchor": anchor, "data-label": id });
    /** A valve between two points; the flaps of an open one point the way the blood goes. */
    const flap = (id, x1, y1, x2, y2, way) => {
      parts[id] = s("g", { class: "valve" }, s("path", { class: "shut", d: `M${x1} ${y1}L${x2} ${y2}` }), s("path", { class: "flaps", d: `M${x1} ${y1}l2 ${way * 13}M${x2} ${y2}l-2 ${way * 13}` }));
      return parts[id];
    };
    svg.replaceChildren(
      vessel("M78 14V96", "vein"), vessel("M88 128V200", "vein thin"),
      vessel("M176 176C170 110 160 84 172 58C184 28 232 30 238 62V84", "artery wide"),
      vessel("M146 158C150 110 144 84 146 66C148 46 170 44 190 46H262", "vein"),
      vessel("M232 92H292M232 112H292", "artery thin"),
      s("path", { class: "muscle", d: "M84 146C74 170 96 212 140 236C170 250 200 256 214 250C240 236 256 196 250 152C222 134 190 146 176 150C150 136 110 132 84 146Z" }),
    );
    for (const [id, x, y, d] of CHAMBERS) {
      parts[id] = s("path", { d, class: `chamber ${id === "ra" || id === "rv" ? "blue" : "red"}` });
      svg.append(s("g", { transform: `translate(${x} ${y})` }, parts[id]));
    }
    svg.append(flap("inR", 96, 146, 120, 148, 1), flap("inL", 190, 134, 218, 136, 1), flap("outR", 136, 144, 157, 146, -1), flap("outL", 163, 140, 185, 138, -1));
    svg.append(label("ra", 95, 108), label("la", 208, 97), label("rv", 128, 180), label("lv", 208, 180), label("aorta", 200, 24), label("lung", 304, 33, "end"));
  }

  /** The chambers have their two words on two lines. */
  function drawLabel(el, text) {
    const rows = ["aorta", "lung"].includes(el.dataset.label) ? [text] : text.split(" ");
    el.replaceChildren(...rows.map((row, i) => s("tspan", { x: el.getAttribute("x"), dy: i ? 13 : 0, text: row })));
  }
  const scale = (el, k) => el.setAttribute("transform", `scale(${k.toFixed(3)})`);
  const line = (list, y) => `M${list.map((v, i) => `${((i + POINTS - list.length) * (300 / (POINTS - 1))).toFixed(1)} ${y(v).toFixed(1)}`).join("L")}`;
  function draw() {
    const v = volume(t, state.bpm, state.stroke);
    const full = state.stroke / 0.6;
    const size = 0.72 + 0.28 * (v / full); // volume and area are only roughly in step in the drawing
    const body = 0.86 + 0.14 * Math.min(1.2, full / 180);
    scale(parts.lv, size * body);
    scale(parts.rv, size * body);
    const a = 0.78 + 0.22 * atrium(t, state.bpm);
    scale(parts.la, a);
    scale(parts.ra, a);
    const open = valves(t, state.bpm);
    for (const [id, isOpen] of [["inR", open.inlet], ["inL", open.inlet], ["outR", open.outlet], ["outL", open.outlet]]) parts[id].classList.toggle("open", isOpen);
    parts.ecg.setAttribute("d", line(trace.ecg, (mv) => 46 - mv * 34));
    parts.pv.setAttribute("d", line(trace.ventricle, (p) => 128 - p));
    parts.pa.setAttribute("d", line(trace.aorta, (p) => 128 - p));
    const now = phase(t, state.bpm);
    // Several phases a second cannot be read, so they are marked only when the heart is slow or paused.
    const readable = !player.playing || player.speed <= 0.25;
    for (const item of $("phase-list").children) item.classList.toggle("now", readable && item.dataset.phase === now);
    setText($("phase-note"), readable ? `${ctx.t.phases[now]}. ${ctx.t.phaseNotes[now]}` : ctx.t.phaseHint);
    const view = $("view-heart");
    view.dataset.time = elapsed.toFixed(3);
    view.dataset.phase = now;
  }

  function drawValues() {
    const { t: w, lang } = ctx;
    const output = cardiacOutput(state.bpm, state.stroke);
    setText($("he-controls").querySelector('label[for="rate"]'), `${w.rate}: ${fill(w.rateValue, { n: state.bpm })}`);
    setText($("he-controls").querySelector('label[for="stroke"]'), `${w.stroke}: ${fill(w.strokeValue, { n: state.stroke })}`);
    $("rate").value = String(state.bpm);
    $("stroke").value = String(state.stroke);
    setText($("he-formula"), fill(w.outputFormula, { rate: state.bpm, stroke: state.stroke, output: fixed(output, lang, 1) }));
    const share = fixed(pumpingShare(state.bpm) * 100, lang);
    const period = fixed(60 / state.bpm, lang, 2);
    const rows = [["output", fill(w.outputValue, { n: fixed(output, lang, 1) })], ["outputDay", fill(w.outputDayValue, { n: count(output * 1440, lang) })], ["period", `${period}\u00a0s`], ["pumping", `${share}\u00a0%`], ["turnover", `${fixed(turnoverTime(5, output), lang)}\u00a0s`]];
    $("he-readouts").replaceChildren(...rows.map(([id, text]) => h("div", {}, h("dt", { text: w[id] }), h("dd", { id: `he-${id}`, text }))));
    setText($("monitor-label"), fill(w.chartsLabel, { n: WINDOW, period, share }));
    setText($("he-label"), fill(w.heartFigure, { phase: w.phases[phase(t, state.bpm)], rate: state.bpm }));
    for (const b of $("he-presets").children) { const [bpm, stroke] = PRESETS[b.dataset.preset]; b.setAttribute("aria-pressed", String(bpm === state.bpm && stroke === state.stroke)); }
  }
  function setRate(bpm, stroke = state.stroke) {
    const next = clampTo(RATE, bpm);
    if (next === null) return;
    t = rescale(t, state.bpm, next);
    state.bpm = next;
    state.stroke = clampTo(STROKE, stroke) ?? state.stroke;
    drawValues();
    draw();
    ctx.changed();
  }

  function drawTaps() {
    const { t: w } = ctx;
    const rate = tapRate(taps);
    setText($("tap-out"), rate !== null ? fill(w.tapResult, { n: rate, beats: taps.length }) : taps.length ? fill(w.tapCount, { n: taps.length, min: TAPS.min }) : w.tapNone);
    $("tap-use").disabled = rate === null;
  }
  $("tap").addEventListener("click", (event) => { taps = addTap(taps, event.timeStamp || performance.now()); drawTaps(); });
  $("tap-reset").addEventListener("click", () => { taps = []; drawTaps(); });
  $("tap-use").addEventListener("click", () => { const rate = tapRate(taps); if (rate !== null) setRate(rate); });

  function play(on) { player.set(on); draw(); ctx.showPlaying(); }
  function step() { play(false); move(Math.round(STEP_SECONDS / STEP)); draw(); drawValues(); ctx.announce(`${ctx.t.phases[phase(t, state.bpm)]}.`); }
  function reset() { start(); draw(); drawValues(); }
  $("he-play").addEventListener("click", () => play(!player.playing));
  $("he-step").addEventListener("click", step);
  $("he-reset").addEventListener("click", reset);
  $("rate").addEventListener("input", () => setRate(Number($("rate").value)));
  $("stroke").addEventListener("input", () => setRate(state.bpm, Number($("stroke").value)));
  $("he-presets").addEventListener("click", (event) => { const id = event.target.closest("[data-preset]")?.dataset.preset; if (id) setRate(...PRESETS[id]); });

  Object.assign($("rate"), { min: RATE.min, max: RATE.max, step: RATE.step });
  Object.assign($("stroke"), { min: STROKE.min, max: STROKE.max, step: STROKE.step });
  parts.ecg = s("path", { class: "trace" });
  $("ecg").append(parts.ecg);
  parts.pv = s("path", { class: "trace trace-1" });
  parts.pa = s("path", { class: "trace trace-2" });
  $("pressure").append(s("path", { class: "grid", d: "M0 8H300M0 48H300" }), parts.pa, parts.pv);
  build();
  start();

  return {
    player, play, step, reset,
    /** The curves start afresh with the pulse a link asks for. */
    fromState: reset,
    refresh() {
      const { t: w, lang } = ctx;
      player.words(w, (v) => fixed(v, lang, v < 1 ? (v === 0.5 ? 1 : 2) : 0));
      for (const el of $("he-figure").querySelectorAll("[data-label]")) drawLabel(el, w.chamberLabels[el.dataset.label]);
      $("he-presets").replaceChildren(...Object.keys(PRESETS).map((id) => h("button", { type: "button", class: "btn", text: w.presets[id], attrs: { "data-preset": id } })));
      $("phase-list").replaceChildren(...PHASES.map((id) => h("li", { text: w.phaseShort[id], attrs: { "data-phase": id } })));
      const ghosts = [w.phaseHint, ...PHASES.map((id) => `${w.phases[id]}. ${w.phaseNotes[id]}`)];
      $("phase-notes").replaceChildren($("phase-note"), ...ghosts.map((text) => h("p", { class: "ghost", text, attrs: { "aria-hidden": "true" } })));
      $("he-refs").replaceChildren(refs(VIEW_SOURCES.heart, w));
      drawTaps();
      drawValues();
      draw();
    },
  };
}
