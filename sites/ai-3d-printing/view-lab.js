// DOM and chart for the self-driving lab toy. Logic lives in lab.js.
import { $, el, managedCanvas } from "./dom.js";
import { num, percent } from "./format.js";
import { GRID, MAX_EXPERIMENTS, STAGES, STRATEGIES, advance, bestFound, bestPossible, createLab, posterior, race, trueValue } from "./lab.js";
import { shade } from "./view-printer.js";

export function initLab(app) {
  const state = { seed: 1, strategy: "ai", lab: null, raceResult: null };
  state.lab = createLab({ strategy: state.strategy, seed: state.seed });
  const chart = managedCanvas($("lab-chart"), draw, { aspect: 0.42, minHeight: 200, maxHeight: 340 });

  function reset() {
    state.lab = createLab({ strategy: state.strategy, seed: state.seed });
    render();
  }

  function draw(ctx, width, height, colors) {
    const ui = app.ui();
    const lab = state.lab;
    const pad = { l: 50, r: 12, t: 10, b: 32 };
    const w = width - pad.l - pad.r;
    const h = height - pad.t - pad.b;
    const yMax = 0.9;
    const X = (x) => pad.l + x * w;
    const Y = (y) => pad.t + (1 - Math.max(0, Math.min(yMax, y)) / yMax) * h;
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.l, pad.t, w, h);
    ctx.fillStyle = colors.muted;
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(ui.labAxisX, pad.l + w / 2, height - 4);
    for (const x of [0, 0.5, 1]) ctx.fillText(num(x, app.lang(), 1), X(x), height - 17);
    ctx.textAlign = "right";
    for (const y of [0, 0.3, 0.6, 0.9]) ctx.fillText(num(y, app.lang(), 1), pad.l - 4, Y(y) + 4);
    ctx.textAlign = "center";
    ctx.save();
    ctx.translate(11, pad.t + h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(ui.labAxisY, 0, 0);
    ctx.restore();
    const xs = lab.experiments.map((e) => e.x);
    const ys = lab.experiments.map((e) => e.y);
    if (lab.strategy === "ai" && xs.length) {
      const { mean, sd } = posterior(xs, ys, GRID);
      ctx.fillStyle = shade(colors.accent, 1, 0.16);
      ctx.beginPath();
      GRID.forEach((g, i) => ctx.lineTo(X(g), Y(mean[i] + 2 * sd[i])));
      for (let i = GRID.length - 1; i >= 0; i -= 1) ctx.lineTo(X(GRID[i]), Y(mean[i] - 2 * sd[i]));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      GRID.forEach((g, i) => ctx.lineTo(X(g), Y(mean[i])));
      ctx.stroke();
    }
    if ($("lab-reveal").checked) {
      ctx.strokeStyle = colors.ok;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 200; i += 1) ctx.lineTo(X(i / 200), Y(trueValue(lab.material, i / 200)));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (lab.pending) {
      ctx.strokeStyle = colors["accent-2"];
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(X(lab.pending.x), pad.t);
      ctx.lineTo(X(lab.pending.x), pad.t + h);
      ctx.stroke();
      ctx.setLineDash([]);
      if (lab.pending.y !== undefined) {
        ctx.fillStyle = colors["accent-2"];
        ctx.beginPath();
        ctx.arc(X(lab.pending.x), Y(lab.pending.y), 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = colors.fg;
    for (const e of lab.experiments) {
      ctx.beginPath();
      ctx.arc(X(e.x), Y(e.y), 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function render() {
    const ui = app.ui();
    const lang = app.lang();
    const lab = state.lab;
    $("lab-loop").replaceChildren(
      ...STAGES.map((s, i) =>
        el("li", { "aria-current": i === lab.stage ? "step" : null, dataset: { stage: s } }, [el("span", { text: s === "propose" && lab.strategy === "random" ? ui.stages.proposeRandom : ui.stages[s] })]),
      ),
    );
    const best = bestFound(lab);
    const possible = bestPossible(lab.material);
    $("lab-readings").replaceChildren(
      el("div", {}, [el("dt", { text: ui.labExperiments }), el("dd", { id: "lab-count", text: `${num(lab.experiments.length, lang)} / ${num(MAX_EXPERIMENTS, lang)}` })]),
      el("div", {}, [el("dt", { text: ui.labBest }), el("dd", { text: best ? num(best.measured, lang, 2) : "–" })]),
      el("div", {}, [el("dt", { text: ui.labShare }), el("dd", { id: "lab-share", text: best ? percent((best.actual / possible) * 100, lang) : "–" })]),
    );
    let status = "";
    if (lab.pending && lab.pending.y !== undefined) status = ui.labMeasured(num(lab.pending.x, lang, 2), num(lab.pending.y, lang, 2));
    else if (lab.pending) status = ui.labPending(num(lab.pending.x, lang, 2));
    else if (lab.experiments.length >= MAX_EXPERIMENTS) status = ui.labFull;
    $("lab-status").textContent = status;
    $("lab-step").disabled = lab.experiments.length >= MAX_EXPERIMENTS && lab.stage === 0;
    $("lab-run").disabled = $("lab-step").disabled;
    $("lab-chart").setAttribute("aria-label", ui.labChartLabel(num(lab.experiments.length, lang)));
    if (state.raceResult) {
      const r = state.raceResult;
      $("lab-race-result").textContent = ui.labRaceResult(num(10, lang), percent(r.ai * 100, lang), percent(r.random * 100, lang));
    }
    chart.request();
  }

  $("lab-step").addEventListener("click", () => {
    advance(state.lab);
    render();
  });
  $("lab-run").addEventListener("click", () => {
    const target = Math.min(MAX_EXPERIMENTS, state.lab.experiments.length + 5);
    let guard = 0;
    while (state.lab.experiments.length < target && guard < 100) {
      advance(state.lab);
      guard += 1;
    }
    render();
  });
  $("lab-reset").addEventListener("click", reset);
  $("lab-new").addEventListener("click", () => {
    state.seed = (state.seed % 997) + 1;
    reset();
  });
  $("lab-reveal").addEventListener("change", () => chart.request());
  $("lab-race").addEventListener("click", () => {
    state.raceResult = race(10, 40);
    render();
  });

  return {
    setLang() {
      const ui = app.ui();
      const box = $("lab-strategy");
      const legend = box.querySelector("legend");
      box.replaceChildren(
        legend,
        ...STRATEGIES.map((s) => {
          const input = el("input", { type: "radio", name: "lab-strategy", value: s });
          input.checked = s === state.strategy;
          input.addEventListener("change", () => {
            if (!input.checked) return;
            state.strategy = s;
            reset();
          });
          return el("label", { className: "chip" }, [input, el("span", { text: ui.strategies[s] })]);
        }),
      );
      render();
    },
    state,
  };
}
