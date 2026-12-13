// DOM and chart for the closed-loop control toy. Logic lives in controller.js.
import { $, el, managedCanvas } from "./dom.js";
import { num } from "./format.js";
import { MODES, MODE_IDS, simulate } from "./controller.js";

export function initControl(app) {
  const modeSel = $("ctl-mode");
  const kpIn = $("ctl-kp");
  const kiIn = $("ctl-ki");
  const noiseIn = $("ctl-noise");
  const state = { mode: "temperature", disturbances: {}, result: null };
  const chart = managedCanvas($("ctl-chart"), draw, { aspect: 0.62, minHeight: 240, maxHeight: 420 });

  function configureSliders() {
    const m = MODES[state.mode];
    for (const [input, spec] of [
      [kpIn, m.kp],
      [kiIn, m.ki],
    ]) {
      input.min = String(spec.min);
      input.max = String(spec.max);
      input.step = String(spec.step);
      input.value = String(spec.initial);
    }
    state.disturbances = Object.fromEntries(m.disturbances.map((d) => [d, true]));
  }

  function renderDisturbances() {
    const ui = app.ui();
    const box = $("ctl-dist");
    const legend = box.querySelector("legend");
    box.replaceChildren(
      legend,
      ...MODES[state.mode].disturbances.map((d) => {
        const input = el("input", { type: "checkbox", id: `ctl-d-${d}` });
        input.checked = state.disturbances[d];
        input.addEventListener("change", () => {
          state.disturbances[d] = input.checked;
          run();
        });
        return el("label", { className: "check" }, [input, el("span", { text: ui.disturbances[d] })]);
      }),
    );
  }

  function run() {
    state.result = simulate({ mode: state.mode, kp: Number(kpIn.value), ki: Number(kiIn.value), disturbances: state.disturbances, noise: noiseIn.checked });
    render();
  }

  function render() {
    const ui = app.ui();
    const lang = app.lang();
    const r = state.result;
    const digits = (spec) => Math.max(0, -Math.floor(Math.log10(spec.step)));
    $("ctl-kp-out").textContent = num(Number(kpIn.value), lang, digits(MODES[state.mode].kp));
    $("ctl-ki-out").textContent = num(Number(kiIn.value), lang, digits(MODES[state.mode].ki));
    const u = ` ${r.unit}`;
    $("ctl-stats").replaceChildren(
      el("div", {}, [el("dt", { text: `${ui.ctlRms} – ${ui.ctlOpen}` }), el("dd", { id: "ctl-rms-open", text: num(r.rmsOpen, lang, 1) + u })]),
      el("div", {}, [el("dt", { text: `${ui.ctlRms} – ${ui.ctlClosed}` }), el("dd", { id: "ctl-rms-closed", text: num(r.rmsClosed, lang, 1) + u })]),
      el("div", {}, [el("dt", { text: `${ui.ctlMax} – ${ui.ctlOpen}` }), el("dd", { text: num(r.maxOpen, lang, 1) + u })]),
      el("div", {}, [el("dt", { text: `${ui.ctlMax} – ${ui.ctlClosed}` }), el("dd", { text: num(r.maxClosed, lang, 1) + u })]),
    );
    $("ctl-legend").replaceChildren(
      ...[
        ["open", ui.ctlOpen],
        ["closed", ui.ctlClosed],
        ["set", ui.ctlSetpoint],
      ].map(([k, label]) => el("span", {}, [el("span", { className: `swatch sw-${k}`, "aria-hidden": "true" }), el("span", { text: label })])),
    );
    $("ctl-chart").setAttribute("aria-label", ui.ctlChartLabel(num(r.rmsOpen, lang, 1) + u, num(r.rmsClosed, lang, 1) + u));
    chart.request();
  }

  function draw(ctx, width, height, colors) {
    const r = state.result;
    if (!r) return;
    const ui = app.ui();
    const lang = app.lang();
    const pad = { l: 46, r: 14, t: 10, b: 38 };
    const top = { y: pad.t, h: (height - pad.t - pad.b) * 0.62 };
    const bottom = { y: top.y + top.h + 18, h: height - pad.b - (top.y + top.h + 18) };
    const w = width - pad.l - pad.r;
    const tMax = r.t[r.t.length - 1];
    const X = (t) => pad.l + (t / tMax) * w;
    const span = Math.max(3, r.maxOpen, r.maxClosed) * 1.1;
    const lo = r.setpoint - span;
    const hi = r.setpoint + span;
    const Y = (v) => top.y + (1 - (v - lo) / (hi - lo)) * top.h;
    const errMax = Math.max(1, r.maxOpen, r.maxClosed);
    const YE = (v) => bottom.y + (1 - Math.min(1, v / errMax)) * bottom.h;
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.l, top.y, w, top.h);
    ctx.strokeRect(pad.l, bottom.y, w, bottom.h);
    ctx.fillStyle = colors.muted;
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "right";
    for (const v of [lo, r.setpoint, hi]) ctx.fillText(num(v, lang, 0), pad.l - 4, Y(v) + 4);
    ctx.fillText("0", pad.l - 4, YE(0) + 4);
    ctx.fillText(num(errMax, lang, 0), pad.l - 4, YE(errMax) + 8);
    ctx.textAlign = "left";
    ctx.fillText(`|${ui.ctlError}| (${r.unit})`, pad.l + 4, bottom.y + 12);
    ctx.textAlign = "center";
    ctx.fillText(ui.ctlTime, pad.l + w / 2, height - 4);
    for (let t = 0; t <= tMax + 1e-9; t += tMax / 4) ctx.fillText(num(t, lang, 0), X(t), height - 20);
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = colors["c-set"];
    ctx.beginPath();
    ctx.moveTo(X(0), Y(r.setpoint));
    ctx.lineTo(X(tMax), Y(r.setpoint));
    ctx.stroke();
    ctx.setLineDash([]);
    const line = (series, color, Yf, f = (v) => v) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      series.forEach((v, i) => ctx.lineTo(X(r.t[i]), Yf(f(v))));
      ctx.stroke();
    };
    line(r.open, colors["c-open"], Y);
    line(r.closed, colors["c-closed"], Y);
    line(r.open, colors["c-open"], YE, (v) => Math.abs(v - r.setpoint));
    line(r.closed, colors["c-closed"], YE, (v) => Math.abs(v - r.setpoint));
  }

  modeSel.addEventListener("change", () => {
    state.mode = MODE_IDS.includes(modeSel.value) ? modeSel.value : "temperature";
    configureSliders();
    renderDisturbances();
    run();
  });
  kpIn.addEventListener("input", run);
  kiIn.addEventListener("input", run);
  noiseIn.addEventListener("change", run);
  $("ctl-reset").addEventListener("click", () => {
    configureSliders();
    renderDisturbances();
    noiseIn.checked = true;
    run();
  });

  configureSliders();
  return {
    setLang() {
      const ui = app.ui();
      modeSel.replaceChildren(...MODE_IDS.map((m) => el("option", { value: m, text: ui.modes[m] })));
      modeSel.value = state.mode;
      renderDisturbances();
      run();
    },
    state,
  };
}
