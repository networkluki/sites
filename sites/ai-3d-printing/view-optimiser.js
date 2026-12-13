// DOM and chart for the slicer-settings optimiser toy. Logic lives in optimiser.js.
import { $, el, loop, managedCanvas, reducedMotion } from "./dom.js";
import { duration, num } from "./format.js";
import { CONSTRAINTS, METHODS, PARAMS, PARAM_KEYS, evaluate, feasible, normalize, normalizeConstraints, search } from "./optimiser.js";

const REVEAL_PER_SECOND = 30;

export function initOptimiser(app) {
  const inputs = Object.fromEntries(PARAM_KEYS.map((k) => [k, $(`opt-${k}`)]));
  const qualityIn = $("opt-quality");
  const strengthIn = $("opt-strength");
  const methodSel = $("opt-method");
  const state = { result: null, shown: 0, seed: 1, reveal: 0, stale: false };
  const chart = managedCanvas($("opt-chart"), draw, { aspect: 0.7, minHeight: 220, maxHeight: 380 });

  for (const [key, input] of Object.entries(inputs)) {
    const p = PARAMS[key];
    Object.assign(input, { min: String(p.min), max: String(p.max), step: String(p.step) });
    input.value = String(p.initial);
  }
  for (const [input, c] of [
    [qualityIn, CONSTRAINTS.quality],
    [strengthIn, CONSTRAINTS.strength],
  ]) {
    Object.assign(input, { min: String(c.min), max: String(c.max), step: String(c.step) });
    input.value = String(c.initial);
  }

  const runner = loop((dt) => {
    if (!state.result) return false;
    state.reveal += dt * REVEAL_PER_SECOND;
    state.shown = Math.min(state.result.trace.length, Math.floor(state.reveal));
    render();
    return state.shown < state.result.trace.length;
  });

  const params = () => normalize(Object.fromEntries(PARAM_KEYS.map((k) => [k, inputs[k].value])));
  const constraints = () => normalizeConstraints({ quality: qualityIn.value, strength: strengthIn.value });

  function paramsText(p) {
    const lang = app.lang();
    return app.ui().optParams(num(p.layerHeight, lang, 2), num(p.speed, lang), num(p.temperature, lang), num(p.infill, lang));
  }

  function render() {
    const ui = app.ui();
    const lang = app.lang();
    const p = params();
    const c = constraints();
    $("opt-layerHeight-out").textContent = num(p.layerHeight, lang, 2);
    $("opt-speed-out").textContent = num(p.speed, lang);
    $("opt-temperature-out").textContent = num(p.temperature, lang);
    $("opt-infill-out").textContent = num(p.infill, lang);
    $("opt-quality-out").textContent = num(c.quality, lang);
    $("opt-strength-out").textContent = num(c.strength, lang);
    const mine = evaluate(p);
    const ok = feasible(mine, c);
    $("opt-yours").textContent = `${ui.optResult(duration(mine.time, lang), num(mine.quality, lang), num(mine.strength, lang))}. ${ok ? ui.optYoursOk : ui.optYoursFail}`;
    const r = state.result;
    const status = $("opt-status");
    if (!r) status.textContent = state.stale ? ui.optStale : "";
    else if (state.shown < r.trace.length) status.textContent = ui.optSearching(num(state.shown, lang), num(r.trace.length, lang));
    else if (!r.best) status.textContent = ui.optNone;
    else if (r.best.time < mine.time) status.textContent = ui.optBest(duration(r.best.time, lang), duration(mine.time - r.best.time, lang), paramsText(r.best.params));
    else status.textContent = ui.optBestSlower(duration(r.best.time, lang), paramsText(r.best.params));
    $("opt-apply").disabled = !(r && r.best && state.shown >= r.trace.length);
    $("opt-legend").replaceChildren(
      ...[
        ["ok", ui.optLegendOk],
        ["fail", ui.optLegendFail],
        ["you", ui.optLegendYou],
        ["best", ui.optLegendBest],
      ].map(([k, label]) => el("span", {}, [el("span", { className: `swatch dot sw-${k}`, "aria-hidden": "true" }), el("span", { text: label })])),
    );
    $("opt-chart").setAttribute("aria-label", ui.optChartLabel(num(state.shown, lang)));
    chart.request();
  }

  function draw(ctx, width, height, colors) {
    const ui = app.ui();
    const lang = app.lang();
    const pad = { l: 40, r: 12, t: 12, b: 34 };
    const w = width - pad.l - pad.r;
    const h = height - pad.t - pad.b;
    const mine = evaluate(params());
    const pts = state.result ? state.result.trace.slice(0, state.shown) : [];
    const tMax = Math.max(mine.time, ...pts.map((p) => p.time)) / 60;
    const tick = [5, 10, 15, 20, 30, 45, 60, 90, 120].find((s) => s * 4 >= tMax) ?? Math.ceil(tMax / 4);
    const xMax = tick * 4;
    const X = (t) => pad.l + (t / 60 / xMax) * w;
    const c = constraints();
    const lowest = Math.min(mine.quality, c.quality, ...pts.map((p) => p.quality));
    const yMin = Math.max(0, Math.min(50, Math.floor((lowest - 5) / 10) * 10));
    const Y = (q) => pad.t + (1 - (Math.max(yMin, q) - yMin) / (100 - yMin)) * h;
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.l, pad.t, w, h);
    ctx.fillStyle = colors.muted;
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "right";
    for (const q of [yMin, (yMin + 100) / 2, 100]) ctx.fillText(num(q, lang), pad.l - 4, Y(q) + 4);
    ctx.textAlign = "center";
    for (let t = 0; t <= xMax; t += tick) ctx.fillText(num(t, lang), pad.l + (t / xMax) * w, height - 18);
    ctx.fillText(ui.optAxisTime, pad.l + w / 2, height - 4);
    ctx.save();
    ctx.translate(11, pad.t + h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(ui.optAxisQuality, 0, 0);
    ctx.restore();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = colors.warn;
    ctx.beginPath();
    ctx.moveTo(pad.l, Y(c.quality));
    ctx.lineTo(pad.l + w, Y(c.quality));
    ctx.stroke();
    ctx.setLineDash([]);
    for (const p of pts) {
      ctx.fillStyle = p.feasible ? colors.accent : colors["c-travel"];
      ctx.beginPath();
      ctx.arc(X(p.time), Y(p.quality), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    const best = state.result?.best;
    if (best && state.shown >= state.result.trace.length) {
      ctx.strokeStyle = colors.ok;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(X(best.time), Y(best.quality), 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = colors["accent-2"];
    const mx = X(mine.time);
    const my = Y(mine.quality);
    ctx.beginPath();
    ctx.moveTo(mx, my - 7);
    ctx.lineTo(mx + 7, my);
    ctx.lineTo(mx, my + 7);
    ctx.lineTo(mx - 7, my);
    ctx.closePath();
    ctx.fill();
  }

  function startSearch() {
    runner.stop();
    state.stale = false;
    state.result = search({ method: METHODS.includes(methodSel.value) ? methodSel.value : "random", start: params(), constraints: constraints(), seed: state.seed });
    state.seed += 1;
    if (reducedMotion()) {
      state.shown = state.result.trace.length;
      render();
    } else {
      state.reveal = 0;
      state.shown = 0;
      render();
      runner.start();
    }
  }

  for (const input of Object.values(inputs)) input.addEventListener("input", render);
  // A search result was chosen against the old requirements: drop it rather than offer it.
  for (const input of [qualityIn, strengthIn]) {
    input.addEventListener("input", () => {
      if (state.result) {
        runner.stop();
        state.result = null;
        state.stale = true;
      }
      render();
    });
  }
  $("opt-search").addEventListener("click", startSearch);
  $("opt-apply").addEventListener("click", () => {
    const best = state.result?.best;
    if (!best) return;
    for (const k of PARAM_KEYS) inputs[k].value = String(best.params[k]);
    render();
  });

  return {
    setLang() {
      const ui = app.ui();
      const value = methodSel.value || "hill";
      methodSel.replaceChildren(...METHODS.map((m) => el("option", { value: m, text: ui.methods[m] })));
      methodSel.value = value;
      render();
    },
    state,
  };
}
