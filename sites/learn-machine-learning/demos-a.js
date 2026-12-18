// Demos for modules 1–5: a learned threshold, feature scaling, gradient descent, logistic
// regression and k-nearest neighbours. Each demo(ctx) builds its controls and charts into
// ctx.root and returns a cleanup function. All numbers come from the pure maths modules.
import { chartFigure, createPlot, drawPoints, drawRegions, linePath, mark, s } from "./chart.js?v=e2ef7af342";
import { bestThreshold, boundarySegment, knnPredict, logisticProba, logisticScore, logisticTrain, makeScaler, MAX_K, thresholdAccuracy } from "./classify.js?v=e2ef7af342";
import { DATA, LOGISTIC_OPTIMUM } from "./datasets.js?v=e2ef7af342";
import { describeDescent, fitLine, gdRun, lineLoss, maxStableRate } from "./regression.js?v=e2ef7af342";
import { button, fill, h, select, slider } from "./ui.js?v=e2ef7af342";

/** Runs fn; an InputError becomes a message in `box` instead of a broken page. */
export function guarded(ctx, box, fn) {
  try {
    box.hidden = true;
    fn();
  } catch (error) {
    if (error?.name !== "InputError") throw error;
    box.textContent = ctx.ui.errors[error.code] ?? ctx.ui.errors.generic;
    box.hidden = false;
  }
}

export const errorBox = () => h("p", { class: "demo-error", attrs: { role: "alert", hidden: true } });
const extent = (values, pad = 0.08) => {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const d = (hi - lo || 1) * pad;
  return [lo - d, hi + d];
};
export const legend = (items) =>
  h("ul", { class: "legend" }, items.map(([cls, shape, text]) => {
    const icon = s("svg", { viewBox: "0 0 16 16", width: 16, height: 16, "aria-hidden": "true", focusable: "false" });
    if (shape === "line" || shape === "dash") icon.append(s("line", { x1: 1, x2: 15, y1: 8, y2: 8, class: cls }));
    else icon.append(mark(shape, 8, 8, 4.5, cls));
    return h("li", {}, icon, h("span", { text }));
  }));

// --- 1. A rule written by hand against a threshold learned from the data ---------------------
export function introDemo(ctx) {
  const { t, ui, fmt } = ctx;
  const { x, y } = DATA.threshold;
  let threshold = 17;
  const status = h("p", { class: "demo-status", attrs: { role: "status" } });
  const errors = errorBox();
  const fig = chartFigure({
    title: t.chart,
    ui,
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.4, x: [10, 32], y: [-0.6, 1.6], xLabel: t.axis, label: t.chart, yTicks: [0, 1], format: (v) => (Number.isInteger(v) ? String(v) : fmt(v, 1)) });
      drawPoints(plot, x.map((v, i) => [v, y[i]]), y, { r: 5 });
      plot.layer.append(s("line", { x1: plot.sx(threshold), x2: plot.sx(threshold), y1: plot.box.top, y2: plot.box.top + plot.box.height, class: "rule-line" }));
      return plot;
    },
    table: () => ({ head: [t.axis, t.busy], rows: x.map((v, i) => [fmt(v, 1), y[i] ? ui.yes : ui.no]) }),
  });
  const update = () =>
    guarded(ctx, errors, () => {
      const acc = thresholdAccuracy(x, y, threshold);
      const text = fill(t.status, { t: fmt(threshold, 2), right: Math.round(acc * x.length), n: x.length, pct: fmt(acc * 100, 1) });
      status.textContent = text;
      fig.summary.textContent = text;
      fig.redraw();
    });
  const range = slider({ label: t.slider, min: 12, max: 30, step: 0.25, value: threshold, format: (v) => `${fmt(v, 2)} °C`, name: "threshold", onInput: (v) => { threshold = v; update(); } });
  const learn = button(t.learn, () => {
    guarded(ctx, errors, () => {
      threshold = bestThreshold(x, y).threshold;
      range.set(threshold);
    });
    update();
  });
  const reset = button(ui.reset, () => { threshold = 17; range.set(17); update(); }, "btn ghost");
  ctx.root.append(h("div", { class: "controls" }, range.root, h("div", { class: "buttons" }, learn, reset)), errors, status, fig.root, legend([["pt c0", "circle", t.quiet], ["pt c1", "square", t.busyDay], ["rule-line", "line", t.rule]]));
  update();
  return () => fig.destroy();
}

// --- 2. Scaling changes which neighbours are nearest ------------------------------------------
export function dataDemo(ctx) {
  const { t, ui, fmt } = ctx;
  const { X, y, query } = DATA.scaling;
  let method = "none";
  let result = null;
  let scaled = X;
  let q = query;
  const status = h("p", { class: "demo-status", attrs: { role: "status" } });
  const errors = errorBox();
  const digits = () => (method === "none" ? 0 : 2);
  const fig = chartFigure({
    title: t.chart,
    ui,
    draw: (width) => {
      const all = [...scaled, q];
      const plot = createPlot({ width, aspect: 0.8, x: extent(all.map((p) => p[0]), 0.15), y: extent(all.map((p) => p[1]), 0.15), equal: true, xLabel: `${t.age}${method === "none" ? "" : ` (${t.scaledUnit})`}`, yLabel: `${t.income}${method === "none" ? "" : ` (${t.scaledUnit})`}`, label: t.chart, format: (v) => fmt(v, Math.abs(v) >= 100 || Number.isInteger(v) ? 0 : 1) });
      if (result) {
        for (const nb of result.neighbours) {
          plot.layer.append(s("line", { x1: plot.sx(q[0]), y1: plot.sy(q[1]), x2: plot.sx(scaled[nb.index][0]), y2: plot.sy(scaled[nb.index][1]), class: "link-line" }));
          plot.layer.append(s("circle", { cx: plot.sx(scaled[nb.index][0]), cy: plot.sy(scaled[nb.index][1]), r: 9, class: "ring" }));
        }
      }
      drawPoints(plot, scaled, y, { r: 4.5 });
      plot.layer.append(mark("cross", plot.sx(q[0]), plot.sy(q[1]), 6, "query"));
      return plot;
    },
    table: () => ({
      head: [t.age, t.income, `${t.age} (${t.scaledUnit})`, `${t.income} (${t.scaledUnit})`, t.bought, t.distance, t.nearest],
      rows: X.map((row, i) => {
        const nb = result?.neighbours.find((n) => n.index === i);
        const d = Math.hypot(scaled[i][0] - q[0], scaled[i][1] - q[1]);
        return [row[0], row[1], fmt(scaled[i][0], digits()), fmt(scaled[i][1], digits()), y[i] ? ui.yes : ui.no, fmt(d, digits()), nb ? ui.yes : ""];
      }),
    }),
  });
  const update = () =>
    guarded(ctx, errors, () => {
      const scale = makeScaler(X, method);
      scaled = X.map(scale);
      q = scale(query);
      result = knnPredict(scaled, y, q, 3);
      const text = fill(t.status, { method: t.methods[method], no: result.votes[0], yes: result.votes[1], label: result.label ? t.buys : t.buysNot });
      status.textContent = text;
      fig.summary.textContent = `${text} ${t.methodNotes[method]}`;
      status.dataset.label = String(result.label);
      fig.redraw();
    });
  const pick = select({ label: t.select, options: ["none", "standard", "minmax"].map((m) => [m, t.methods[m]]), value: method, name: "scaling", onChange: (v) => { method = v; update(); } });
  const reset = button(ui.reset, () => { method = "none"; pick.input.value = "none"; update(); }, "btn ghost");
  ctx.root.append(h("div", { class: "controls" }, pick.root, h("div", { class: "buttons" }, reset)), errors, status, fig.root, legend([["pt c0", "circle", t.buysNot], ["pt c1", "square", t.buys], ["query", "cross", t.queryLegend], ["ring", "circle", t.nearest]]));
  update();
  return () => fig.destroy();
}

// --- 3. Gradient descent on a line ------------------------------------------------------------
export const GD_STEP_CAP = 500;
export const GD_RATE = Object.freeze({ min: 0.01, max: 1, step: 0.01, initial: 0.1 });

export function gdDemo(ctx) {
  const { t, ui, fmt } = ctx;
  const { x, y } = DATA.line;
  const best = fitLine(x, y);
  const bestLoss = lineLoss(x, y, best.slope, best.intercept);
  const startLoss = lineLoss(x, y, 0, 0);
  const limit = maxStableRate(x);
  let rate = ctx.settings.lr ?? GD_RATE.initial;
  let state = { w: 0, b: 0 };
  let history = [{ w: 0, b: 0, loss: startLoss }];
  let overflow = false;
  const status = h("p", { class: "demo-status", attrs: { role: "status" } });
  const errors = errorBox();
  const xs = extent(x);
  const dataFig = chartFigure({
    title: t.chartData,
    ui,
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.7, x: xs, y: extent(y, 0.15), xLabel: "x", yLabel: "y", label: t.chartData });
      plot.layer.append(s("path", { d: linePath(plot, xs.map((v) => [v, best.slope * v + best.intercept])), class: "line-ref" }));
      plot.layer.append(s("path", { d: linePath(plot, xs.map((v) => [v, state.w * v + state.b])), class: "line-model" }));
      drawPoints(plot, x.map((v, i) => [v, y[i]]), null);
      return plot;
    },
    table: () => ({ head: ["x", "y"], rows: x.map((v, i) => [fmt(v, 2), fmt(y[i], 2)]) }),
  });
  const lossFig = chartFigure({
    title: t.chartLoss,
    ui,
    draw: (width) => {
      const top = startLoss * 1.5;
      const plot = createPlot({ width, aspect: 0.55, x: [0, Math.max(20, history.length - 1)], y: [0, top], xLabel: t.steps, yLabel: t.loss, label: t.chartLoss });
      plot.layer.append(s("line", { x1: plot.box.left, x2: plot.box.left + plot.box.width, y1: plot.sy(bestLoss), y2: plot.sy(bestLoss), class: "line-ref" }));
      plot.layer.append(s("path", { d: linePath(plot, history.map((p, i) => [i, Math.min(p.loss, top * 1.2)])), class: "line-model" }));
      const last = history[history.length - 1];
      plot.layer.append(s("circle", { cx: plot.sx(history.length - 1), cy: plot.sy(Math.min(last.loss, top)), r: 4, class: "pt c0" }));
      return plot;
    },
    table: () => ({ head: [t.steps, "w", "b", t.loss], rows: history.slice(-200).map((p, i) => [Math.max(0, history.length - 200) + i, fmt(p.w, 4), fmt(p.b, 4), fmt(p.loss, 4)]) }),
  });
  const render = () => {
    const losses = history.slice(1).map((p) => p.loss);
    const kind = describeDescent(losses, startLoss, bestLoss, overflow);
    const last = history[history.length - 1];
    const head = fill(t.status, { n: history.length - 1, w: fmt(last.w, 3), b: fmt(last.b, 3), loss: fmt(last.loss, 4), best: fmt(bestLoss, 4) });
    const tail = history.length - 1 >= GD_STEP_CAP ? ` ${t.cap}` : "";
    status.textContent = `${head} ${fill(t.kinds[kind], { limit: fmt(limit, 2) })}${tail}`;
    status.dataset.kind = kind;
    dataFig.summary.textContent = fill(t.summaryData, { w: fmt(last.w, 3), b: fmt(last.b, 3), bw: fmt(best.slope, 3), bb: fmt(best.intercept, 3) });
    lossFig.summary.textContent = status.textContent;
    dataFig.redraw();
    lossFig.redraw();
  };
  const advance = (steps) =>
    guarded(ctx, errors, () => {
      const room = GD_STEP_CAP - (history.length - 1);
      if (room <= 0 || overflow) return render();
      const run = gdRun(x, y, state, rate, Math.min(steps, room));
      run.states.forEach((st, i) => history.push({ ...st, loss: run.losses[i] }));
      if (run.states.length) state = run.states[run.states.length - 1];
      // Stop before the numbers stop being meaningful.
      overflow = run.overflow || history[history.length - 1].loss > 1e12;
      return render();
    });
  const reset = () => {
    state = { w: 0, b: 0 };
    history = [{ w: 0, b: 0, loss: startLoss }];
    overflow = false;
    render();
  };
  const range = slider({ label: t.rate, ...GD_RATE, value: rate, format: (v) => fmt(v, 2), name: "lr", onInput: (v) => { rate = v; ctx.setSetting("lr", v); } });
  ctx.root.append(
    h("div", { class: "controls" }, range.root, h("div", { class: "buttons" }, button(t.step, () => advance(1)), button(t.step10, () => advance(10)), button(ui.reset, () => { rate = GD_RATE.initial; range.set(rate); ctx.setSetting("lr", null); reset(); }, "btn ghost"))),
    errors,
    status,
    h("div", { class: "chart-pair" }, dataFig.root, lossFig.root),
    legend([["line-model", "line", t.legendModel], ["line-ref", "dash", t.legendBest]]),
  );
  render();
  return () => { dataFig.destroy(); lossFig.destroy(); };
}

// --- 4. Logistic regression, step by step -----------------------------------------------------
export const LOGISTIC_STEP_CAP = 5000;

export function logisticDemo(ctx) {
  const { t, ui, fmt } = ctx;
  const { X, y } = DATA.blobs;
  let rate = 0.5;
  let model = { w: [0, 0], b: 0 };
  let steps = 0;
  const status = h("p", { class: "demo-status", attrs: { role: "status" } });
  const errors = errorBox();
  const xs = extent(X.map((p) => p[0]));
  const ys = extent(X.map((p) => p[1]));
  const fig = chartFigure({
    title: t.chart,
    ui,
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.75, x: xs, y: ys, xLabel: "x₁", yLabel: "x₂", label: t.chart });
      if (steps > 0) drawRegions(plot, (a, b) => (model.w[0] * a + model.w[1] * b + model.b >= 0 ? 1 : 0));
      const seg = boundarySegment(model, plot.x, plot.y);
      if (seg) plot.layer.append(s("line", { x1: plot.sx(seg[0][0]), y1: plot.sy(seg[0][1]), x2: plot.sx(seg[1][0]), y2: plot.sy(seg[1][1]), class: "line-model boundary" }));
      drawPoints(plot, X, y);
      return plot;
    },
    table: () => {
      const p = logisticProba(X, model);
      return { head: ["x₁", "x₂", ui.klass, t.probability], rows: X.map((row, i) => [fmt(row[0], 2), fmt(row[1], 2), y[i] ? ui.classB : ui.classA, fmt(p[i], 3)]) };
    },
  });
  const render = () =>
    guarded(ctx, errors, () => {
      const score = logisticScore(X, y, model);
      const text = fill(t.status, { n: steps, w1: fmt(model.w[0], 3), w2: fmt(model.w[1], 3), b: fmt(model.b, 3), loss: fmt(score.loss, 4), acc: fmt(score.accuracy * 100, 1), best: fmt(LOGISTIC_OPTIMUM.loss, 4) });
      status.textContent = steps >= LOGISTIC_STEP_CAP ? `${text} ${t.cap}` : text;
      status.dataset.loss = String(score.loss);
      fig.summary.textContent = steps === 0 ? t.summaryStart : text;
      fig.redraw();
    });
  const advance = (n) => {
    guarded(ctx, errors, () => {
      const count = Math.min(n, LOGISTIC_STEP_CAP - steps);
      if (count <= 0) return;
      model = logisticTrain(X, y, model, rate, count);
      steps += count;
    });
    render();
  };
  const range = slider({ label: t.rate, min: 0.05, max: 2, step: 0.05, value: rate, format: (v) => fmt(v, 2), name: "rate", onInput: (v) => { rate = v; } });
  const reset = button(ui.reset, () => { model = { w: [0, 0], b: 0 }; steps = 0; rate = 0.5; range.set(0.5); render(); }, "btn ghost");
  ctx.root.append(
    h("div", { class: "controls" }, range.root, h("div", { class: "buttons" }, button(t.step, () => advance(1)), button(t.step10, () => advance(10)), button(t.step100, () => advance(100)), reset)),
    errors,
    status,
    fig.root,
    legend([["pt c0", "circle", ui.classA], ["pt c1", "square", ui.classB], ["line-model", "line", t.legendBoundary]]),
  );
  render();
  return () => fig.destroy();
}

// --- 5. k-nearest neighbours with a movable query point ---------------------------------------
export const KNN_START = Object.freeze([0.5, 0.25]);

export function knnDemo(ctx) {
  const { t, ui, fmt } = ctx;
  const { X, y } = DATA.moons;
  const xs = [-1.7, 2.7];
  const ys = [-1.3, 1.8];
  let k = ctx.settings.k ?? 5;
  let query = [...KNN_START];
  let result = null;
  const status = h("p", { class: "demo-status", attrs: { role: "status" } });
  const errors = errorBox();
  const hint = h("p", { class: "hint", text: t.hint, attrs: { id: "knn-hint" } });
  const fig = chartFigure({
    title: t.chart,
    ui,
    interactive: { label: t.plotLabel },
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.72, x: xs, y: ys, equal: true, xLabel: "x₁", yLabel: "x₂", label: t.chart });
      drawRegions(plot, (a, b) => knnPredict(X, y, [a, b], k).label, 30, 22);
      if (result) {
        for (const nb of result.neighbours) {
          plot.layer.append(s("line", { x1: plot.sx(query[0]), y1: plot.sy(query[1]), x2: plot.sx(X[nb.index][0]), y2: plot.sy(X[nb.index][1]), class: "link-line" }));
        }
      }
      drawPoints(plot, X, y);
      plot.layer.append(mark("cross", plot.sx(query[0]), plot.sy(query[1]), 7, "query"));
      return plot;
    },
    table: () => ({
      head: ["x₁", "x₂", ui.klass, t.distance, t.neighbour],
      rows: X.map((row, i) => [fmt(row[0], 2), fmt(row[1], 2), y[i] ? ui.classB : ui.classA, fmt(Math.hypot(row[0] - query[0], row[1] - query[1]), 3), result?.neighbours.some((n) => n.index === i) ? ui.yes : ""]),
    }),
  });
  fig.host.setAttribute("aria-describedby", "knn-hint");
  const update = () =>
    guarded(ctx, errors, () => {
      result = knnPredict(X, y, query, k);
      const text = fill(t.status, { x: fmt(query[0], 2), y: fmt(query[1], 2), k, a: result.votes[0], b: result.votes[1], label: result.label ? ui.classB : ui.classA });
      status.textContent = result.tie ? `${text} ${t.tie}` : text;
      status.dataset.label = String(result.label);
      status.dataset.votes = result.votes.join(",");
      fig.summary.textContent = `${status.textContent} ${k <= 2 ? t.small : k >= 15 ? t.large : ""}`.trim();
      fig.redraw();
    });
  const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  const moveTo = (px, py) => {
    const plot = fig.plot;
    if (!plot) return;
    const box = plot.svg.getBoundingClientRect();
    const scale = plot.width / (box.width || plot.width);
    query = [clamp(Math.round(plot.ix((px - box.left) * scale) * 100) / 100, xs), clamp(Math.round(plot.iy((py - box.top) * scale) * 100) / 100, ys)];
    update();
  };
  let dragging = false;
  fig.host.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    dragging = true;
    moveTo(event.clientX, event.clientY);
  });
  fig.host.addEventListener("pointermove", (event) => { if (dragging) moveTo(event.clientX, event.clientY); });
  const stop = () => { dragging = false; };
  fig.host.addEventListener("pointerup", stop);
  fig.host.addEventListener("pointercancel", stop);
  fig.host.addEventListener("pointerleave", stop);
  fig.host.addEventListener("keydown", (event) => {
    const d = event.shiftKey ? 0.5 : 0.1;
    const moves = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    query = [clamp(Math.round((query[0] + move[0]) * 100) / 100, xs), clamp(Math.round((query[1] + move[1]) * 100) / 100, ys)];
    update();
  });
  const range = slider({ label: t.k, min: 1, max: MAX_K, step: 1, value: k, format: String, name: "k", onInput: (v) => { k = v; ctx.setSetting("k", v); update(); } });
  const reset = button(ui.reset, () => { k = 5; range.set(5); ctx.setSetting("k", null); query = [...KNN_START]; update(); }, "btn ghost");
  ctx.root.append(h("div", { class: "controls" }, range.root, h("div", { class: "buttons" }, reset)), hint, errors, status, fig.root, legend([["pt c0", "circle", ui.classA], ["pt c1", "square", ui.classB], ["query", "cross", t.queryLegend]]));
  update();
  return () => fig.destroy();
}
