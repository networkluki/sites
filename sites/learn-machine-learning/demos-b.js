// Demos for modules 6–10: decision tree, ROC and k-fold, ridge, the tiny neural network, and
// k-means with PCA. Same contract as demos-a.js.
import { chartFigure, createPlot, drawPoints, drawRegions, linePath, mark, s, SHAPES } from "./chart.js?v=e2ef7af342";
import { assignClusters, elbow, inertia, initCentroids, MAX_KMEANS_ITERATIONS, pca2, rotatePoints, updateCentroids } from "./cluster.js?v=e2ef7af342";
import { DATA, DEFAULTS } from "./datasets.js?v=e2ef7af342";
import { errorBox, guarded, legend } from "./demos-a.js?v=e2ef7af342";
import { auc, classMetrics, confusion, kFold, regressionMetrics, rocCurve } from "./metrics.js?v=e2ef7af342";
import { forward, initNetwork, MAX_EPOCHS_PER_CALL, networkAccuracy, networkLoss, trainEpochs, workedExample, WORKED_INPUT } from "./nn.js?v=e2ef7af342";
import { polyPredict, polyRidge } from "./regression.js?v=e2ef7af342";
import { accuracyByDepth, growTree, leafCount, MAX_DEPTH, treePredict, treeRegions } from "./tree.js?v=e2ef7af342";
import { button, fill, h, select, slider, uid } from "./ui.js?v=e2ef7af342";

const statusLine = () => h("p", { class: "demo-status", attrs: { role: "status" } });

// --- 6. A decision tree, one level at a time --------------------------------------------------
export function treesDemo(ctx) {
  const { t, ui, fmt } = ctx;
  const train = DATA.treeTrain;
  const test = DATA.treeTest;
  const tree = growTree(train.X, train.y, MAX_DEPTH);
  const accTrain = accuracyByDepth(tree, train.X, train.y, MAX_DEPTH);
  const accTest = accuracyByDepth(tree, test.X, test.y, MAX_DEPTH);
  let depth = ctx.settings.depth ?? 0;
  let showTest = false;
  const status = statusLine();
  const errors = errorBox();
  const fig = chartFigure({
    title: t.chart,
    ui,
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.8, x: [0, 10], y: [0, 10], xLabel: "x₁", yLabel: "x₂", label: t.chart });
      for (const box of treeRegions(tree, depth, [0, 10], [0, 10])) {
        plot.back.append(s("rect", { x: plot.sx(box.x0), y: plot.sy(box.y1), width: Math.max(0, plot.sx(box.x1) - plot.sx(box.x0)), height: Math.max(0, plot.sy(box.y0) - plot.sy(box.y1)), class: `region outlined r${box.label}` }));
      }
      if (showTest) drawPoints(plot, test.X, test.y, { hollow: true });
      else drawPoints(plot, train.X, train.y);
      return plot;
    },
    table: () => {
      const set = showTest ? test : train;
      return { head: ["x₁", "x₂", ui.klass, t.predicted], rows: set.X.map((p, i) => [fmt(p[0], 2), fmt(p[1], 2), set.y[i] ? ui.classB : ui.classA, treePredict(tree, p, depth) ? ui.classB : ui.classA]) };
    },
  });
  const accFig = chartFigure({
    title: t.chartAcc,
    ui,
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.6, x: [-0.3, MAX_DEPTH + 0.3], y: [0.4, 1.02], xLabel: t.depth, yLabel: t.accuracy, label: t.chartAcc, xTicks: accTrain.map((_, d) => d), format: (v) => (Number.isInteger(v) ? String(v) : fmt(v, 1)) });
      plot.layer.append(s("line", { x1: plot.sx(depth), x2: plot.sx(depth), y1: plot.box.top, y2: plot.box.top + plot.box.height, class: "rule-line" }));
      plot.layer.append(s("path", { d: linePath(plot, accTrain.map((v, d) => [d, v])), class: "line-model" }));
      plot.layer.append(s("path", { d: linePath(plot, accTest.map((v, d) => [d, v])), class: "line-ref" }));
      accTrain.forEach((v, d) => plot.layer.append(mark("circle", plot.sx(d), plot.sy(v), 4, "pt c0")));
      accTest.forEach((v, d) => plot.layer.append(mark("square", plot.sx(d), plot.sy(v), 4, "pt c1")));
      return plot;
    },
    table: () => ({ head: [t.depth, t.leaves, t.trainAcc, t.testAcc], rows: accTrain.map((v, d) => [d, leafCount(tree, d), `${fmt(v * 100, 1)} %`, `${fmt(accTest[d] * 100, 1)} %`]) }),
  });
  const update = () =>
    guarded(ctx, errors, () => {
      const text = fill(t.status, { depth, leaves: leafCount(tree, depth), train: fmt(accTrain[depth] * 100, 1), test: fmt(accTest[depth] * 100, 1) });
      status.textContent = text;
      status.dataset.train = accTrain[depth].toFixed(4);
      status.dataset.test = accTest[depth].toFixed(4);
      fig.summary.textContent = `${text} ${showTest ? t.showingTest : t.showingTrain}`;
      const bestDepth = accTest.indexOf(Math.max(...accTest));
      accFig.summary.textContent = fill(t.summaryAcc, { best: bestDepth, test: fmt(accTest[bestDepth] * 100, 1), deep: fmt(accTest[MAX_DEPTH] * 100, 1), deepTrain: fmt(accTrain[MAX_DEPTH] * 100, 1), max: MAX_DEPTH });
      fig.redraw();
      accFig.redraw();
    });
  const range = slider({ label: t.depth, min: 0, max: MAX_DEPTH, step: 1, value: depth, format: String, name: "depth", onInput: (v) => { depth = v; ctx.setSetting("depth", v); update(); } });
  const grow = button(t.grow, () => { if (depth < MAX_DEPTH) { depth += 1; range.set(depth); ctx.setSetting("depth", depth); update(); } });
  const id = uid("check");
  const check = h("input", { attrs: { type: "checkbox", id, "data-control": "show-test" } });
  check.addEventListener("change", () => { showTest = check.checked; update(); });
  const reset = button(ui.reset, () => { depth = 0; range.set(0); ctx.setSetting("depth", null); showTest = false; check.checked = false; update(); }, "btn ghost");
  ctx.root.append(
    h("div", { class: "controls" }, range.root, h("label", { class: "check", attrs: { for: id } }, check, h("span", { text: t.showTest })), h("div", { class: "buttons" }, grow, reset)),
    errors,
    status,
    h("div", { class: "chart-pair" }, fig.root, accFig.root),
    legend([["pt c0", "circle", `${ui.classA} / ${t.trainAcc}`], ["pt c1", "square", `${ui.classB} / ${t.testAcc}`], ["pt c0 hollow", "circle", t.hollow]]),
  );
  update();
  return () => { fig.destroy(); accFig.destroy(); };
}

// --- 7. Threshold, confusion matrix, ROC; and k-fold ------------------------------------------
export function evalDemo(ctx) {
  const { t, ui, fmt } = ctx;
  const { scores, labels } = DATA.scored;
  const roc = rocCurve(scores, labels);
  const area = auc(roc);
  let threshold = ctx.settings.t ?? 0.5;
  let folds = 5;
  const status = statusLine();
  const errors = errorBox();
  let current = null;
  const stripFig = chartFigure({
    title: t.chartScores,
    ui,
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.36, x: [0, 1], y: [-0.6, 1.6], xLabel: t.score, label: t.chartScores, yTicks: [0, 1], format: (v) => (Number.isInteger(v) ? String(v) : fmt(v, 1)) });
      // Points with the same score and class are stacked so that none hides another.
      const seen = new Map();
      const pts = scores.map((v, i) => {
        const key = `${v}/${labels[i]}`;
        const n = seen.get(key) ?? 0;
        seen.set(key, n + 1);
        return [v, labels[i] + n * 0.22];
      });
      drawPoints(plot, pts, labels, { r: 4.5 });
      plot.layer.append(s("line", { x1: plot.sx(threshold), x2: plot.sx(threshold), y1: plot.box.top, y2: plot.box.top + plot.box.height, class: "rule-line" }));
      return plot;
    },
    table: () => ({ head: [t.score, t.actual, t.predictedAt], rows: scores.map((v, i) => [fmt(v, 2), labels[i] ? t.positive : t.negative, v >= threshold ? t.positive : t.negative]) }),
  });
  const rocFig = chartFigure({
    title: t.chartRoc,
    ui,
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.9, x: [0, 1], y: [0, 1], equal: false, xLabel: t.fpr, yLabel: t.tpr, label: t.chartRoc, format: (v) => fmt(v, 1), maxHeight: 380 });
      plot.layer.append(s("line", { x1: plot.sx(0), y1: plot.sy(0), x2: plot.sx(1), y2: plot.sy(1), class: "line-ref" }));
      plot.layer.append(s("path", { d: linePath(plot, roc.map((p) => [p.fpr, p.tpr])), class: "line-model" }));
      if (current) plot.top.append(mark("diamond", plot.sx(current.fpr), plot.sy(current.recall), 6, "query filled"));
      return plot;
    },
    table: () => ({ head: [t.threshold, t.fpr, t.tpr], rows: roc.map((p) => [Number.isFinite(p.threshold) ? fmt(p.threshold, 2) : "∞", fmt(p.fpr, 3), fmt(p.tpr, 3)]) }),
  });
  const cell = (name) => h("td", { attrs: { "data-cell": name } });
  const cells = { tp: cell("tp"), fp: cell("fp"), fn: cell("fn"), tn: cell("tn") };
  const matrix = h("table", { class: "matrix" },
    h("caption", { text: t.matrix }),
    h("thead", {}, h("tr", {}, h("td", {}), h("th", { text: t.predPositive, attrs: { scope: "col" } }), h("th", { text: t.predNegative, attrs: { scope: "col" } }))),
    h("tbody", {},
      h("tr", {}, h("th", { text: t.actPositive, attrs: { scope: "row" } }), cells.tp, cells.fn),
      h("tr", {}, h("th", { text: t.actNegative, attrs: { scope: "row" } }), cells.fp, cells.tn)));
  const metricList = h("dl", { class: "metrics" });
  const show = (v) => (v === null ? t.undefined : fmt(v, 3));
  const update = () =>
    guarded(ctx, errors, () => {
      const m = confusion(scores, labels, threshold);
      const k = classMetrics(m);
      current = { fpr: k.fpr, recall: k.recall };
      cells.tp.textContent = `${t.tp} ${m.tp}`;
      cells.fp.textContent = `${t.fp} ${m.fp}`;
      cells.fn.textContent = `${t.fn} ${m.fn}`;
      cells.tn.textContent = `${t.tn} ${m.tn}`;
      const rows = [[t.accuracy, k.accuracy, "accuracy"], [t.precision, k.precision, "precision"], [t.recall, k.recall, "recall"], ["F1", k.f1, "f1"], [t.fprShort, k.fpr, "fpr"], ["AUC", area, "auc"]];
      metricList.replaceChildren(...rows.flatMap(([name, value, key]) => [h("dt", { text: name }), h("dd", { text: show(value), attrs: { "data-metric": key } })]));
      const text = fill(t.status, { t: fmt(threshold, 2), tp: m.tp, fp: m.fp, tn: m.tn, fn: m.fn, precision: show(k.precision), recall: show(k.recall), f1: show(k.f1) });
      status.textContent = text;
      stripFig.summary.textContent = text;
      rocFig.summary.textContent = fill(t.summaryRoc, { fpr: show(k.fpr), tpr: show(k.recall), auc: fmt(area, 3) });
      stripFig.redraw();
      rocFig.redraw();
    });
  const range = slider({ label: t.threshold, min: 0, max: 1, step: 0.01, value: threshold, format: (v) => fmt(v, 2), name: "threshold", onInput: (v) => { threshold = v; ctx.setSetting("t", v); update(); } });
  const reset = button(ui.reset, () => { threshold = 0.5; range.set(0.5); ctx.setSetting("t", null); update(); }, "btn ghost");

  // k-fold: n = 20 items, each row one round; the marked cells are that round's validation fold.
  const N = 20;
  const foldHost = h("div", { class: "folds", attrs: { role: "list" } });
  const foldStatus = h("p", { class: "chart-summary" });
  const drawFolds = () =>
    guarded(ctx, errors, () => {
      const split = kFold(N, folds);
      foldHost.replaceChildren(...split.map((fold, i) => {
        const text = fill(t.foldRow, { i: i + 1, from: fold.test[0] + 1, to: fold.test[fold.test.length - 1] + 1, train: fold.train.length });
        const row = h("div", { class: "fold-row", attrs: { role: "listitem", "aria-label": text } }, h("span", { class: "fold-name", text: fill(t.foldName, { i: i + 1 }), attrs: { "aria-hidden": "true" } }));
        const cellsRow = h("span", { class: "fold-cells", attrs: { "aria-hidden": "true" } });
        for (let j = 0; j < N; j += 1) cellsRow.append(h("span", { class: fold.test.includes(j) ? "fold-cell is-test" : "fold-cell", text: fold.test.includes(j) ? "V" : "" }));
        row.append(cellsRow);
        return row;
      }));
      foldStatus.textContent = fill(t.foldSummary, { k: folds, n: N, sizes: split.map((f) => f.test.length).join(", ") });
    });
  const foldRange = slider({ label: t.folds, min: 2, max: 10, step: 1, value: folds, format: String, name: "folds", onInput: (v) => { folds = v; drawFolds(); } });

  ctx.root.append(
    h("div", { class: "controls" }, range.root, h("div", { class: "buttons" }, reset)),
    errors,
    status,
    stripFig.root,
    legend([["pt c0", "circle", t.negative], ["pt c1", "square", t.positive], ["rule-line", "line", t.threshold]]),
    h("div", { class: "chart-pair" }, h("div", { class: "matrix-box" }, matrix, metricList), rocFig.root),
    h("h4", { text: t.foldTitle }),
    h("p", { text: t.foldIntro }),
    h("div", { class: "controls" }, foldRange.root),
    foldHost,
    foldStatus,
  );
  update();
  drawFolds();
  return () => { stripFig.destroy(); rocFig.destroy(); };
}

// --- 8. Ridge: the strength slider shrinks the coefficients ------------------------------------
export function regularisationDemo(ctx) {
  const { t, ui, fmt } = ctx;
  const train = DATA.waveTrain;
  const test = DATA.waveTest;
  const lambdas = DEFAULTS.ridgeLambdas;
  const degree = DEFAULTS.ridgeDegree;
  let index = ctx.settings.lambda ?? 0;
  let model = null;
  const status = statusLine();
  const errors = errorBox();
  const lambdaText = (i) => (lambdas[i] === 0 ? t.none : String(lambdas[i]));
  const fig = chartFigure({
    title: t.chart,
    ui,
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.7, x: [-1.05, 1.05], y: [-2, 2], xLabel: "x", yLabel: "y", label: t.chart });
      if (model) {
        const curve = [];
        for (let i = 0; i <= 200; i += 1) curve.push([-1.05 + (2.1 * i) / 200, 0]);
        plot.layer.append(s("path", { d: linePath(plot, curve.map(([x]) => [x, polyPredict(model, x)])), class: "line-model" }));
      }
      drawPoints(plot, test.x.map((v, i) => [v, test.y[i]]), test.x.map(() => 1), { hollow: true });
      drawPoints(plot, train.x.map((v, i) => [v, train.y[i]]), null, { r: 4.8 });
      return plot;
    },
    table: () => ({ head: [t.set, "x", "y", t.fitted], rows: [...train.x.map((v, i) => [t.training, v, train.y[i]]), ...test.x.map((v, i) => [t.testing, v, test.y[i]])].map(([set, x, y]) => [set, fmt(x, 2), fmt(y, 2), model ? fmt(polyPredict(model, x), 3) : ""]) }),
  });
  const squash = (v) => Math.sign(v) * Math.log10(1 + Math.abs(v));
  const coefFig = chartFigure({
    title: t.chartCoef,
    ui,
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.6, x: [0.4, degree + 0.6], y: [-2.6, 2.6], xLabel: t.power, yLabel: t.coefAxis, label: t.chartCoef, xTicks: Array.from({ length: degree }, (_, i) => i + 1), yTicks: [-2, -1, 0, 1, 2], format: (v) => String(v) });
      plot.layer.append(s("line", { x1: plot.box.left, x2: plot.box.left + plot.box.width, y1: plot.sy(0), y2: plot.sy(0), class: "plot-frame" }));
      (model?.coef ?? []).forEach((w, i) => {
        const y0 = plot.sy(0);
        const y1 = plot.sy(squash(w));
        plot.layer.append(s("rect", { x: plot.sx(i + 1 - 0.3), width: Math.max(1, plot.sx(i + 1.3) - plot.sx(i + 0.7)), y: Math.min(y0, y1), height: Math.max(1, Math.abs(y1 - y0)), class: w < 0 ? "bar neg" : "bar" }));
      });
      return plot;
    },
    table: () => ({ head: [t.power, t.coefficient], rows: (model?.coef ?? []).map((w, i) => [`x^${i + 1}`, fmt(w, 4)]) }),
  });
  const update = () =>
    guarded(ctx, errors, () => {
      model = polyRidge(train.x, train.y, degree, lambdas[index]);
      const tr = regressionMetrics(train.y, train.x.map((v) => polyPredict(model, v))).mse;
      const te = regressionMetrics(test.y, test.x.map((v) => polyPredict(model, v))).mse;
      const largest = Math.max(...model.coef.map(Math.abs));
      const text = fill(t.status, { lambda: lambdaText(index), train: fmt(tr, 3), test: fmt(te, 3), largest: fmt(largest, 2) });
      status.textContent = text;
      status.dataset.test = String(te);
      status.dataset.largest = String(largest);
      fig.summary.textContent = text;
      coefFig.summary.textContent = fill(t.summaryCoef, { largest: fmt(largest, 2), lambda: lambdaText(index) });
      fig.redraw();
      coefFig.redraw();
    });
  const range = slider({ label: t.strength, min: 0, max: lambdas.length - 1, step: 1, value: index, format: (v) => `λ = ${lambdaText(v)}`, name: "lambda", onInput: (v) => { index = v; ctx.setSetting("lambda", v); update(); } });
  const reset = button(ui.reset, () => { index = 0; range.set(0); ctx.setSetting("lambda", null); update(); }, "btn ghost");
  ctx.root.append(
    h("div", { class: "controls" }, range.root, h("div", { class: "buttons" }, reset)),
    errors,
    status,
    h("div", { class: "chart-pair" }, fig.root, coefFig.root),
    legend([["pt c0", "circle", t.training], ["pt c1 hollow", "square", t.testing], ["line-model", "line", t.legendCurve]]),
  );
  update();
  return () => { fig.destroy(); coefFig.destroy(); };
}

// --- 9. A 2–4–1 network trained in the browser -------------------------------------------------
export const NN_EPOCH_CAP = 5000;
export const NN_TARGET_LOSS = 0.02;
export const NN_EPOCHS_PER_FRAME = 10;
export const MAX_DEMO_SEED = 9999;

/** Reads a typed seed: digits only, 0…MAX_DEMO_SEED. Returns the number or null. */
export function parseSeed(text) {
  if (typeof text !== "string" || !/^\d{1,4}$/.test(text.trim())) return null;
  const value = Number(text.trim());
  return value <= MAX_DEMO_SEED ? value : null;
}

export function nnDemo(ctx) {
  const { t, ui, fmt } = ctx;
  let name = "xor";
  let seed = DEFAULTS.networkSeed;
  let rate = 0.5;
  let net = initNetwork(seed);
  let losses = [];
  let running = false;
  let frame = 0;
  let animate = !ctx.reducedMotion();
  const data = () => DATA[name];
  const status = statusLine();
  const errors = errorBox();
  const fig = chartFigure({
    title: t.chart,
    ui,
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.8, x: [-1.8, 1.8], y: [-1.8, 1.8], equal: true, xLabel: "x₁", yLabel: "x₂", label: t.chart });
      drawRegions(plot, (a, b) => (forward(net, [a, b]).p >= 0.5 ? 1 : 0), 24, 24);
      drawPoints(plot, data().X, data().y);
      return plot;
    },
    table: () => ({ head: ["x₁", "x₂", ui.klass, t.output], rows: data().X.map((p, i) => [fmt(p[0], 2), fmt(p[1], 2), data().y[i] ? ui.classB : ui.classA, fmt(forward(net, p).p, 3)]) }),
  });
  const lossFig = chartFigure({
    title: t.chartLoss,
    ui,
    draw: (width) => {
      const start = losses.length ? Math.max(...losses.slice(0, 5)) : 1;
      const plot = createPlot({ width, aspect: 0.6, x: [0, Math.max(100, losses.length)], y: [0, Math.max(0.8, start * 1.05)], xLabel: t.epochs, yLabel: t.loss, label: t.chartLoss });
      const stride = Math.max(1, Math.floor(losses.length / 300));
      const pts = [];
      for (let i = 0; i < losses.length; i += stride) pts.push([i + 1, losses[i]]);
      if (losses.length) pts.push([losses.length, losses[losses.length - 1]]);
      if (pts.length) plot.layer.append(s("path", { d: linePath(plot, pts), class: "line-model" }));
      return plot;
    },
    table: () => {
      const stride = Math.max(1, Math.ceil(losses.length / 50));
      if (!losses.length) return { head: [t.epochs, t.loss], rows: [[0, fmt(networkLoss(net, data().X, data().y), 4)]] };
      return { head: [t.epochs, t.loss], rows: losses.map((v, i) => [i + 1, fmt(v, 4)]).filter((_, i) => (i + 1) % stride === 0 || i === losses.length - 1) };
    },
  });
  let runButton = null;
  const render = (note = "") =>
    guarded(ctx, errors, () => {
      const loss = losses.length ? losses[losses.length - 1] : networkLoss(net, data().X, data().y);
      const acc = networkAccuracy(net, data().X, data().y);
      const text = fill(t.status, { n: losses.length, loss: fmt(loss, 4), acc: fmt(acc * 100, 1), seed });
      status.textContent = note ? `${text} ${note}` : text;
      status.dataset.loss = String(loss);
      status.dataset.epochs = String(losses.length);
      status.dataset.state = running ? "running" : "paused";
      fig.summary.textContent = text;
      lossFig.summary.textContent = losses.length ? fill(t.summaryLoss, { first: fmt(losses[0], 4), last: fmt(loss, 4), n: losses.length }) : t.summaryStart;
      if (runButton) runButton.textContent = running ? t.pause : t.run;
      fig.redraw();
      lossFig.redraw();
    });
  const train = (epochs) => {
    const count = Math.min(epochs, NN_EPOCH_CAP - losses.length, MAX_EPOCHS_PER_CALL);
    if (count <= 0) return false;
    const out = trainEpochs(net, data().X, data().y, rate, count);
    net = out.net;
    losses.push(...out.losses);
    return true;
  };
  const stop = (note = "") => {
    running = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    render(note);
  };
  // Training is cut into small pieces, one per animation frame, so the page stays responsive.
  // With animation off the pieces still run frame by frame, but the charts are drawn once.
  const tick = () => {
    frame = 0;
    if (!running) return;
    let more = false;
    guarded(ctx, errors, () => { more = train(animate ? NN_EPOCHS_PER_FRAME : 50); });
    const loss = losses[losses.length - 1];
    if (!more) return stop(t.cap);
    if (loss <= NN_TARGET_LOSS) return stop(fill(t.reached, { target: fmt(NN_TARGET_LOSS, 2) }));
    if (animate) render();
    frame = requestAnimationFrame(tick);
    return undefined;
  };
  const start = () => {
    if (running) return;
    if (losses.length >= NN_EPOCH_CAP) return render(t.cap);
    running = true;
    render(animate ? "" : t.working);
    frame = requestAnimationFrame(tick);
    return undefined;
  };
  const restart = () => {
    running = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    guarded(ctx, errors, () => { net = initNetwork(seed); });
    losses = [];
    render();
  };
  const onHidden = () => { if (document.hidden && running) stop(t.hidden); };
  document.addEventListener("visibilitychange", onHidden);

  runButton = button(t.run, () => (running ? stop() : start()), "btn primary");
  runButton.dataset.control = "run";
  const stepButton = button(t.step, () => { if (!running) { guarded(ctx, errors, () => train(1)); render(); } });
  const step100 = button(t.step100, () => { if (!running) { guarded(ctx, errors, () => train(100)); render(); } });
  const pick = select({ label: t.dataset, options: [["xor", t.xor], ["circles", t.circles]], value: name, name: "dataset", onChange: (v) => { name = v === "circles" ? "circles" : "xor"; restart(); } });
  const range = slider({ label: t.rate, min: 0.05, max: 2, step: 0.05, value: rate, format: (v) => fmt(v, 2), name: "rate", onInput: (v) => { rate = v; } });
  const seedId = uid("seed");
  const seedInput = h("input", { attrs: { type: "text", inputmode: "numeric", id: seedId, value: seed, maxlength: 6, autocomplete: "off", "data-control": "seed", "aria-describedby": `${seedId}-msg` } });
  const seedMessage = h("p", { class: "field-error", attrs: { id: `${seedId}-msg`, role: "alert", hidden: true } });
  const applySeed = () => {
    const value = parseSeed(seedInput.value);
    if (value === null) {
      seedMessage.textContent = fill(ui.errors.seed, { max: MAX_DEMO_SEED });
      seedMessage.hidden = false;
      seedInput.setAttribute("aria-invalid", "true");
      return;
    }
    seedMessage.hidden = true;
    seedInput.removeAttribute("aria-invalid");
    seed = value;
    restart();
  };
  seedInput.addEventListener("change", applySeed);
  seedInput.addEventListener("keydown", (event) => { if (event.key === "Enter") applySeed(); });
  const animId = uid("check");
  const animCheck = h("input", { attrs: { type: "checkbox", id: animId, checked: animate, "data-control": "animate" } });
  animCheck.checked = animate;
  animCheck.addEventListener("change", () => { animate = animCheck.checked; });
  const reset = button(ui.reset, () => { seed = DEFAULTS.networkSeed; seedInput.value = String(seed); seedMessage.hidden = true; seedInput.removeAttribute("aria-invalid"); rate = 0.5; range.set(0.5); restart(); }, "btn ghost");

  // The worked example: every number is computed by nn.js, not typed in.
  const w = workedExample();
  const rows = [
    ["z₁ = w₁·x + b₁", w.z1], ["h = tanh(z₁)", w.h], ["z₂ = w₂·h + b₂", w.z2], ["p = σ(z₂)", w.p], [t.workedLoss, w.loss],
    ["∂L/∂z₂ = p − y", w.dz2], ["∂L/∂w₂ = ∂L/∂z₂ · h", w.dw2], ["∂L/∂b₂ = ∂L/∂z₂", w.db2], ["∂L/∂h = ∂L/∂z₂ · w₂", w.dh],
    ["∂L/∂z₁ = ∂L/∂h · (1 − h²)", w.dz1], ["∂L/∂w₁ = ∂L/∂z₁ · x", w.dw1], ["∂L/∂b₁ = ∂L/∂z₁", w.db1],
    [`w₁ ← w₁ − η·∂L/∂w₁`, w.next.w1], [`b₁ ← b₁ − η·∂L/∂b₁`, w.next.b1], [`w₂ ← w₂ − η·∂L/∂w₂`, w.next.w2], [`b₂ ← b₂ − η·∂L/∂b₂`, w.next.b2], [t.workedAfter, w.nextLoss],
  ];
  const worked = h("div", { class: "worked" },
    h("h4", { text: t.workedTitle }),
    h("p", { text: fill(t.workedIntro, { x: fmt(WORKED_INPUT.x, 1), y: WORKED_INPUT.y, w1: fmt(WORKED_INPUT.w1, 1), b1: fmt(WORKED_INPUT.b1, 1), w2: fmt(WORKED_INPUT.w2, 1), b2: fmt(WORKED_INPUT.b2, 1), rate: fmt(WORKED_INPUT.rate, 1) }) }),
    h("div", { class: "table-scroll tall", attrs: { tabindex: "0", role: "region", "aria-label": t.workedTitle } },
      h("table", { class: "worked-table" }, h("thead", {}, h("tr", {}, h("th", { text: t.workedStep, attrs: { scope: "col" } }), h("th", { text: t.workedValue, attrs: { scope: "col" } }))), h("tbody", {}, rows.map(([name2, value]) => h("tr", {}, h("th", { text: name2, attrs: { scope: "row" } }), h("td", { text: fmt(value, 4) })))))),
    h("p", { text: t.workedOutro }));

  ctx.root.append(
    h("div", { class: "controls" }, pick.root, range.root, h("div", { class: "field" }, h("label", { text: t.seed, attrs: { for: seedId } }), seedInput, seedMessage), h("label", { class: "check", attrs: { for: animId } }, animCheck, h("span", { text: t.animate })), h("div", { class: "buttons" }, runButton, stepButton, step100, reset)),
    errors,
    status,
    h("div", { class: "chart-pair" }, fig.root, lossFig.root),
    legend([["pt c0", "circle", ui.classA], ["pt c1", "square", ui.classB]]),
    worked,
  );
  render();
  return () => {
    running = false;
    if (frame) cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", onHidden);
    fig.destroy();
    lossFig.destroy();
  };
}

// --- 10. k-means step by step, the elbow, and a principal axis ---------------------------------
export function unsupervisedDemo(ctx) {
  const { t, ui, fmt } = ctx;
  const X = DATA.clusters.X;
  let k = 3;
  let seed = DEFAULTS.kmeansSeed;
  let centroids = [];
  let labels = null;
  let phase = "assign"; // what the next step does
  let iterations = 0;
  let done = false;
  let changed = 0;
  const status = statusLine();
  const errors = errorBox();
  const fig = chartFigure({
    title: t.chart,
    ui,
    draw: (width) => {
      const plot = createPlot({ width, aspect: 0.8, x: [-0.5, 10.5], y: [-0.5, 10.5], equal: true, xLabel: "x₁", yLabel: "x₂", label: t.chart });
      if (labels) drawPoints(plot, X, labels);
      else X.forEach((p) => plot.layer.append(mark("circle", plot.sx(p[0]), plot.sy(p[1]), 4, "pt unassigned")));
      centroids.forEach((c, i) => {
        plot.layer.append(s("circle", { cx: plot.sx(c[0]), cy: plot.sy(c[1]), r: 11, class: "ring" }));
        plot.layer.append(mark(SHAPES[i % SHAPES.length], plot.sx(c[0]), plot.sy(c[1]), 6.5, `pt centroid c${i}`));
      });
      return plot;
    },
    table: () => ({ head: ["x₁", "x₂", t.cluster], rows: X.map((p, i) => [fmt(p[0], 2), fmt(p[1], 2), labels ? labels[i] + 1 : "–"]) }),
  });
  const elbowFig = chartFigure({
    title: t.chartElbow,
    ui,
    draw: (width) => {
      const points = elbow(X, 8, seed);
      const plot = createPlot({ width, aspect: 0.6, x: [0.5, 8.5], y: [0, points[0].inertia * 1.08], xLabel: "k", yLabel: t.inertia, label: t.chartElbow, xTicks: points.map((p) => p.k) });
      plot.layer.append(s("line", { x1: plot.sx(k), x2: plot.sx(k), y1: plot.box.top, y2: plot.box.top + plot.box.height, class: "rule-line" }));
      plot.layer.append(s("path", { d: linePath(plot, points.map((p) => [p.k, p.inertia])), class: "line-model" }));
      points.forEach((p) => plot.layer.append(mark("circle", plot.sx(p.k), plot.sy(p.inertia), 4, "pt c0")));
      return plot;
    },
    table: () => ({ head: ["k", t.inertia], rows: elbow(X, 8, seed).map((p) => [p.k, fmt(p.inertia, 1)]) }),
  });
  let stepButton = null;
  const render = () => {
    const value = labels ? inertia(X, labels, centroids) : null;
    let text;
    if (!labels) text = fill(t.statusStart, { k, seed });
    else if (done) text = fill(t.statusDone, { n: iterations, inertia: fmt(value, 1) });
    else if (phase === "update") text = fill(t.statusAssigned, { n: iterations, changed, inertia: fmt(value, 1) });
    else text = fill(t.statusMoved, { n: iterations, inertia: fmt(value, 1) });
    status.textContent = text;
    status.dataset.inertia = value === null ? "" : value.toFixed(4);
    status.dataset.done = String(done);
    fig.summary.textContent = text;
    if (stepButton) {
      stepButton.textContent = phase === "assign" ? t.stepAssign : t.stepMove;
      stepButton.disabled = done;
    }
    fig.redraw();
  };
  const restart = () =>
    guarded(ctx, errors, () => {
      centroids = initCentroids(X, k, seed);
      labels = null;
      phase = "assign";
      iterations = 0;
      done = false;
      changed = 0;
      elbowFig.summary.textContent = t.summaryElbow;
      elbowFig.redraw();
      render();
    });
  const step = () => {
    if (done) return;
    guarded(ctx, errors, () => {
      if (phase === "assign") {
        const next = assignClusters(X, centroids);
        changed = labels ? next.filter((v, i) => v !== labels[i]).length : next.length;
        if (labels && changed === 0) done = true;
        labels = next;
        iterations += 1;
        phase = "update";
        if (iterations > MAX_KMEANS_ITERATIONS) done = true;
      } else {
        centroids = updateCentroids(X, labels, centroids);
        phase = "assign";
      }
    });
  };
  stepButton = button(t.stepAssign, () => { step(); render(); }, "btn primary");
  stepButton.dataset.control = "kmeans-step";
  const runAll = button(t.runAll, () => { let guard = 0; while (!done && guard < 4 * MAX_KMEANS_ITERATIONS) { step(); guard += 1; } render(); });
  const pick = select({ label: t.k, options: [2, 3, 4, 5, 6].map((v) => [v, String(v)]), value: k, name: "clusters", onChange: (v) => { const n = Number(v); k = [2, 3, 4, 5, 6].includes(n) ? n : 3; restart(); } });
  const fresh = button(t.newStart, () => { seed = seed >= MAX_DEMO_SEED ? 1 : seed + 1; restart(); });
  const reset = button(ui.reset, () => { k = 3; pick.input.value = "3"; seed = DEFAULTS.kmeansSeed; restart(); }, "btn ghost");

  // PCA: the cloud is rotated by the slider; the principal axis follows.
  let angle = 30;
  const pcaStatus = statusLine();
  const pcaFig = chartFigure({
    title: t.chartPca,
    ui,
    draw: (width) => {
      const pts = rotatePoints(DATA.cloud.X, angle);
      const plot = createPlot({ width, aspect: 0.8, x: [-5.2, 5.2], y: [-4.4, 4.4], equal: true, xLabel: "x₁", yLabel: "x₂", label: t.chartPca });
      const p = pca2(pts);
      const len1 = 2 * Math.sqrt(p.values[0]);
      const len2 = 2 * Math.sqrt(p.values[1]);
      const line = (ax, len, cls) => plot.layer.append(s("line", { x1: plot.sx(p.mean[0] - ax[0] * len), y1: plot.sy(p.mean[1] - ax[1] * len), x2: plot.sx(p.mean[0] + ax[0] * len), y2: plot.sy(p.mean[1] + ax[1] * len), class: cls }));
      drawPoints(plot, pts, null);
      line(p.axis, len1, "line-model axis-1");
      line([-p.axis[1], p.axis[0]], len2, "line-ref axis-2");
      return plot;
    },
    table: () => ({ head: ["x₁", "x₂"], rows: rotatePoints(DATA.cloud.X, angle).map((p) => [fmt(p[0], 2), fmt(p[1], 2)]) }),
  });
  const updatePca = () =>
    guarded(ctx, errors, () => {
      const p = pca2(rotatePoints(DATA.cloud.X, angle));
      const text = fill(t.statusPca, { angle: fmt(p.angle, 1), ratio: fmt(p.ratio * 100, 1), v1: fmt(p.values[0], 2), v2: fmt(p.values[1], 2) });
      pcaStatus.textContent = text;
      pcaStatus.dataset.angle = p.angle.toFixed(4);
      pcaStatus.dataset.ratio = p.ratio.toFixed(6);
      pcaFig.summary.textContent = text;
      pcaFig.redraw();
    });
  const angleRange = slider({ label: t.rotate, min: -80, max: 80, step: 5, value: angle, format: (v) => `${v}°`, name: "angle", onInput: (v) => { angle = v; updatePca(); } });

  ctx.root.append(
    h("div", { class: "controls" }, pick.root, h("div", { class: "buttons" }, stepButton, runAll, fresh, reset)),
    errors,
    status,
    h("div", { class: "chart-pair" }, fig.root, elbowFig.root),
    h("h4", { text: t.pcaTitle }),
    h("p", { text: t.pcaIntro }),
    h("div", { class: "controls" }, angleRange.root),
    pcaStatus,
    pcaFig.root,
    legend([["line-model", "line", t.legendAxis1], ["line-ref", "dash", t.legendAxis2]]),
  );
  restart();
  updatePca();
  return () => { fig.destroy(); elbowFig.destroy(); pcaFig.destroy(); };
}
