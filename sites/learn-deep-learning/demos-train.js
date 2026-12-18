// Demos that run over time: the optimiser race on a 2D loss surface, and the small network
// trained in the browser (also used, with other controls, in the regularisation module).
import { ACTIVATION_IDS } from "./activations.js?v=3b202b7b35";
import { createLoop } from "./anim.js?v=3b202b7b35";
import { DATASET_IDS } from "./datasets.js?v=3b202b7b35";
import { INIT_IDS, MAX_HIDDEN_LAYERS, MAX_WIDTH, predict } from "./mlp.js?v=3b202b7b35";
import { OPTIMISER_IDS, SCHEDULE_IDS, SURFACES, SURFACE_IDS, race } from "./optim.js?v=3b202b7b35";
import { MAX_SEED, MIN_SEED, parseSeed } from "./rng.js?v=3b202b7b35";
import { DEFAULT_CONFIG, MAX_STEPS, TRAIN_OPTIMISERS, checkConfig, createTrainer } from "./train.js?v=3b202b7b35";
import { barCell, button, chartFigure, el, fill, marker, pathData, rangeField, scale, selectField, svg, table, textField } from "./ui.js?v=3b202b7b35";

// --- Optimiser race --------------------------------------------------------------------------------

export const RACE_LRS = Object.freeze([0.001, 0.002, 0.005, 0.01, 0.02, 0.03, 0.05, 0.07, 0.09, 0.11, 0.15, 0.2, 0.3, 0.5, 1]);
export const RACE_NOISE = Object.freeze({ none: 0, some: 2, much: 6 });
export const RACE_STEPS = 200;
const RACE_DEFAULTS = Object.freeze({ surface: "valley", lr: 6, noise: "none", schedule: "constant", seed: 1, steps: 0 });
const SHAPES = Object.freeze({ sgd: "circle", momentum: "square", rmsprop: "triangle", adam: "diamond" });

export function buildRace(ctx) {
  const { t, state } = ctx;
  const d = t.race;
  for (const [key, value] of Object.entries(RACE_DEFAULTS)) if (state[key] === undefined) state[key] = value;

  const w = 320;
  const h = 250;
  const box = { l: 30, r: 6, t: 6, b: 24 };
  const pw = w - box.l - box.r;
  const ph = h - box.t - box.b;
  const cols = 32;
  const rows = 24;
  const heat = svg("g");
  const heatCells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rect = svg("rect", { x: ((c * pw) / cols).toFixed(2), y: ((r * ph) / rows).toFixed(2), width: (pw / cols + 0.3).toFixed(2), height: (ph / rows + 0.3).toFixed(2), className: "heat height" });
      heatCells.push(rect);
      heat.append(rect);
    }
  }
  const pathLayer = svg("g");
  const inner = svg("svg", { x: box.l, y: box.t, width: pw, height: ph, viewBox: `0 0 ${pw} ${ph}` }, [heat, pathLayer]);
  const ticks = svg("g");
  const drawing = svg("svg", { viewBox: `0 0 ${w} ${h}`, className: "plot" }, [inner, svg("rect", { x: box.l, y: box.t, width: pw, height: ph, className: "frame" }), ticks]);
  const figure = chartFigure({ title: d.chartTitle, drawing, showText: t.showTable, hideText: t.hideTable });
  const holder = el("div", { className: "table-wrap", id: "race-table" });
  const status = el("p", { className: "status-line", id: "race-status", role: "status", "aria-live": "polite" });
  const error = el("p", { className: "error", id: "race-error", role: "alert" });
  const root = el("div", { className: "demo-body two", dataset: { steps: "0" } });

  let seedValid = true;
  const settings = () => ({ surface: state.surface, lr: RACE_LRS[state.lr], steps: state.steps, noise: RACE_NOISE[state.noise], seed: state.seed, schedule: state.schedule });

  function drawSurface() {
    const s = SURFACES[state.surface];
    const values = heatCells.map((_, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const x = s.domain.x[0] + ((c + 0.5) / cols) * (s.domain.x[1] - s.domain.x[0]);
      const y = s.domain.y[1] - ((r + 0.5) / rows) * (s.domain.y[1] - s.domain.y[0]);
      return Math.log1p(s.f(x, y));
    });
    const max = Math.max(...values);
    heatCells.forEach((rect, i) => rect.setAttribute("fill-opacity", (0.03 + 0.37 * (values[i] / max)).toFixed(3)));
    const sxOuter = scale(s.domain.x[0], s.domain.x[1], box.l, box.l + pw);
    const syOuter = scale(s.domain.y[0], s.domain.y[1], box.t + ph, box.t);
    fill(ticks, [
      ...[s.domain.x[0], (s.domain.x[0] + s.domain.x[1]) / 2, s.domain.x[1]].map((v, i) => svg("text", { x: sxOuter(v), y: h - 7, "text-anchor": ["start", "middle", "end"][i], className: "tick", text: ctx.num(v, 1) })),
      ...[s.domain.y[0], s.domain.y[1]].map((v, i) => svg("text", { x: box.l - 4, y: syOuter(v) + (i === 0 ? 0 : 9), "text-anchor": "end", className: "tick", text: ctx.num(v, 1) })),
    ]);
  }

  function render() {
    const s = SURFACES[state.surface];
    const sx = scale(s.domain.x[0], s.domain.x[1], 0, pw);
    const sy = scale(s.domain.y[0], s.domain.y[1], ph, 0);
    let result;
    try {
      result = race(settings());
    } catch (problem) {
      error.textContent = ctx.errorText(problem);
      return;
    }
    if (seedValid) error.textContent = "";
    const layers = [marker("diamond", sx(s.minimum[0]), sy(s.minimum[1]), 5, { className: "minimum" }), svg("circle", { cx: sx(s.start[0]), cy: sy(s.start[1]), r: 3, className: "start" })];
    for (const id of OPTIMISER_IDS) {
      const path = result.paths[id];
      layers.push(svg("path", { d: pathData(path.map(([x, y]) => [sx(x), sy(y)])), className: `line opt-${id}` }));
      const [x, y] = path[path.length - 1];
      layers.push(marker(SHAPES[id], sx(x), sy(y), 4.5, { className: `dot opt-${id}` }));
    }
    fill(pathLayer, layers);
    const rowsOut = OPTIMISER_IDS.map((id) => {
      const loss = result.losses[id].at(-1);
      const gone = result.diverged[id];
      const sample = svg("svg", { viewBox: "0 0 14 14", width: 14, height: 14, className: "key", "aria-hidden": "true" }, [marker(SHAPES[id], 7, 7, 4.5, { className: `dot opt-${id}` })]);
      return {
        dataset: { opt: id, loss: loss.toFixed(8), diverged: gone === null ? "no" : String(gone) },
        cells: [{ th: true, node: el("span", { className: "key-label" }, [sample, el("span", { text: t.optNames[id] })]) }, ctx.sci(loss), gone === null ? d.ok : d.divergedAt(gone)],
      };
    });
    fill(holder, [table({ caption: d.tableCaption(state.steps), head: [d.colOptimiser, d.colLoss, d.colStatus], rows: rowsOut })]);
    const finite = OPTIMISER_IDS.filter((id) => result.diverged[id] === null);
    const best = finite.sort((a, b) => result.losses[a].at(-1) - result.losses[b].at(-1))[0];
    figure.setLabel(d.chartLabel(t.surfaceNames[state.surface]));
    figure.setSummary(state.steps === 0 ? d.summaryStart : best ? d.summary(state.steps, t.optNames[best], ctx.sci(result.losses[best].at(-1))) : d.summaryAllDiverged(state.steps));
    figure.setTable(() => table({
      caption: d.pathCaption,
      head: [d.colStep, ...OPTIMISER_IDS.map((id) => t.optNames[id])],
      rows: [0, 10, 20, 50, 100, 150, 200].filter((k) => k <= state.steps).map((k) => [{ th: true, text: String(k) }, ...OPTIMISER_IDS.map((id) => (result.losses[id][k] === undefined ? d.gone : ctx.sci(result.losses[id][k])))]),
    }));
    root.dataset.steps = String(state.steps);
    stepBtn.disabled = state.steps >= RACE_STEPS;
    tenBtn.disabled = state.steps >= RACE_STEPS;
    runBtn.disabled = state.steps >= RACE_STEPS && !loop.running;
  }

  const loop = createLoop(
    () => {
      state.steps = Math.min(RACE_STEPS, state.steps + 2);
      render();
      return state.steps < RACE_STEPS;
    },
    (reason) => {
      runBtn.textContent = d.run;
      runBtn.setAttribute("aria-pressed", "false");
      root.dataset.running = "false";
      status.textContent = reason === "hidden" ? t.pausedHidden : reason === "done" ? d.done(state.steps) : d.paused(state.steps);
      render();
    },
  );
  ctx.onLeave(() => loop.stop());

  function advance(n) {
    loop.stop();
    state.steps = Math.min(RACE_STEPS, state.steps + n);
    render();
    status.textContent = d.atStep(state.steps);
  }
  function restart() {
    loop.stop();
    state.steps = 0;
    render();
  }

  const stepBtn = button(d.step, () => advance(1));
  const tenBtn = button(d.ten, () => advance(10));
  const runBtn = button(d.run, () => {
    if (loop.running) {
      loop.stop();
      return;
    }
    if (ctx.reducedMotion()) {
      // No animation: jump straight to the end.
      advance(RACE_STEPS);
      status.textContent = d.done(state.steps);
      return;
    }
    runBtn.textContent = d.pause;
    runBtn.setAttribute("aria-pressed", "true");
    root.dataset.running = "true";
    status.textContent = d.running;
    loop.start();
  }, { className: "btn primary", "aria-pressed": "false" });

  const surface = selectField({ id: "race-surface", label: d.surface, options: SURFACE_IDS.map((id) => [id, t.surfaceNames[id]]), value: state.surface, onChange: (v) => {
    if (!SURFACE_IDS.includes(v)) return;
    state.surface = v;
    drawSurface();
    restart();
  } });
  const lr = rangeField({ id: "race-lr", label: t.learningRate, min: 0, max: RACE_LRS.length - 1, step: 1, value: state.lr, show: (i) => ctx.num(RACE_LRS[i], 3), onInput: (i) => {
    state.lr = i;
    restart();
  } });
  const noise = selectField({ id: "race-noise", label: d.noise, options: Object.keys(RACE_NOISE).map((id) => [id, d.noiseNames[id]]), value: state.noise, onChange: (v) => {
    if (!Object.hasOwn(RACE_NOISE, v)) return;
    state.noise = v;
    restart();
  } });
  const schedule = selectField({ id: "race-schedule", label: d.schedule, options: SCHEDULE_IDS.map((id) => [id, d.scheduleNames[id]]), value: state.schedule, onChange: (v) => {
    if (!SCHEDULE_IDS.includes(v)) return;
    state.schedule = v;
    restart();
  } });
  const seed = textField({ id: "race-seed", label: t.seedLabel(MIN_SEED, MAX_SEED), value: String(state.seed), numeric: "numeric", onInput: (text) => {
    const value = parseSeed(text.trim());
    seedValid = value !== null;
    if (value === null) {
      error.textContent = t.errors.seed(MIN_SEED, MAX_SEED);
      return;
    }
    error.textContent = "";
    state.seed = value;
    restart();
  } });
  const reset = button(t.reset, () => {
    loop.stop();
    Object.assign(state, RACE_DEFAULTS);
    surface.select.value = state.surface;
    lr.set(state.lr);
    noise.select.value = state.noise;
    schedule.select.value = state.schedule;
    seed.input.value = String(state.seed);
    seedValid = true;
    drawSurface();
    render();
    status.textContent = t.resetDone;
  });
  drawSurface();
  render();
  fill(root, [
    el("div", { className: "controls" }, [surface.node, lr.node, noise.node, schedule.node, seed.node, error, el("div", { className: "button-row" }, [stepBtn, tenBtn, runBtn, reset]), ctx.reducedMotion() ? el("p", { className: "hint", text: d.reduced }) : null, status]),
    el("div", { className: "outputs" }, [figure.node, el("p", { className: "legend", text: d.legend }), holder]),
  ]);
  return root;
}

// --- Training a small network -----------------------------------------------------------------------

export const TRAIN_LRS = Object.freeze([0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1, 3, 10]);
export const REG_PRESET = Object.freeze({ dataset: "circles", points: 90, flip: 0.12, noise: 0.12, layers: 2, width: 16, activation: "relu", seed: 7, lr: 0.03 });
const REG_DROPOUT = Object.freeze([0, 0.3, 0.5]);
const REG_DECAY = Object.freeze([0, 0.003, 0.01]);
const REGION = 28; // cells per side of the decision-region picture
const FRAME_BUDGET_MS = 8;
const STEPS_PER_FRAME = 10;
const STEPS_PER_CLICK = 100;

function trainDefaults(variant) {
  if (variant === "reg") return { dropout: 0, weightDecay: 0 };
  return { dataset: DEFAULT_CONFIG.dataset, layers: DEFAULT_CONFIG.layers, width: DEFAULT_CONFIG.width, activation: DEFAULT_CONFIG.activation, init: "auto", optimiser: "adam", lr: TRAIN_LRS.indexOf(DEFAULT_CONFIG.lr), seed: DEFAULT_CONFIG.seed };
}

/** variant "train": the full set of controls. variant "reg": the noisy preset with dropout and weight decay. */
export function buildTrainer(ctx, variant = "train") {
  const { t, state } = ctx;
  const d = t.train;
  const prefix = variant === "reg" ? "reg" : "train";
  if (!state.ready) {
    Object.assign(state, trainDefaults(variant), { ready: true });
  }
  if (variant === "train") {
    if (DATASET_IDS.includes(ctx.hash.ds)) state.dataset = ctx.hash.ds;
    if (ctx.hash.seed !== null && ctx.hash.seed !== undefined) state.seed = ctx.hash.seed;
  }
  const configOf = () => (variant === "reg" ? { ...REG_PRESET, dropout: state.dropout, weightDecay: state.weightDecay } : { dataset: state.dataset, layers: state.layers, width: state.width, activation: state.activation, init: state.init, optimiser: state.optimiser, lr: TRAIN_LRS[state.lr], seed: state.seed });

  const root = el("div", { className: "demo-body two", dataset: { status: "ready" } });
  const error = el("p", { className: "error", id: `${prefix}-error`, role: "alert" });
  const status = el("p", { className: "status-line", id: `${prefix}-status`, role: "status", "aria-live": "polite" });
  const facts = el("dl", { className: "facts", id: `${prefix}-facts` });
  const gradHolder = el("div", { className: "table-wrap", id: `${prefix}-grads` });

  // Decision regions.
  const size = 250;
  const sx = scale(-1.3, 1.3, 0, size);
  const sy = scale(-1.3, 1.3, size, 0);
  const regionCells = [];
  const regionLayer = svg("g");
  const gridPoints = [];
  for (let r = 0; r < REGION; r++) {
    for (let c = 0; c < REGION; c++) {
      const rect = svg("rect", { x: ((c * size) / REGION).toFixed(2), y: ((r * size) / REGION).toFixed(2), width: (size / REGION + 0.3).toFixed(2), height: (size / REGION + 0.3).toFixed(2) });
      regionCells.push(rect);
      regionLayer.append(rect);
      gridPoints.push([-1.3 + ((c + 0.5) * 2.6) / REGION, 1.3 - ((r + 0.5) * 2.6) / REGION]);
    }
  }
  const pointLayer = svg("g");
  const regionDrawing = svg("svg", { viewBox: `0 0 ${size} ${size}`, className: "plot square" }, [regionLayer, pointLayer, svg("rect", { x: 0.5, y: 0.5, width: size - 1, height: size - 1, className: "frame" })]);
  const regionFigure = chartFigure({ title: d.regionTitle, drawing: regionDrawing, showText: t.showTable, hideText: t.hideTable });

  // Loss curves.
  const w = 320;
  const h = 200;
  const box = { l: 38, r: 8, t: 8, b: 24 };
  const trainPath = svg("path", { className: "line f" });
  const valPath = svg("path", { className: "line df" });
  const bestLine = svg("line", { className: "guide" });
  const lossAxes = svg("g");
  const lossDrawing = svg("svg", { viewBox: `0 0 ${w} ${h}`, className: "plot" }, [lossAxes, bestLine, trainPath, valPath]);
  const lossFigure = chartFigure({ title: d.lossTitle, drawing: lossDrawing, showText: t.showTable, hideText: t.hideTable });

  let trainer = null;

  function build() {
    loop.stop();
    try {
      trainer = createTrainer(configOf());
      error.textContent = "";
    } catch (problem) {
      trainer = null;
      error.textContent = ctx.errorText(problem);
    }
    state.trainer = trainer;
    drawPoints();
    render();
  }

  function drawPoints() {
    if (!trainer) {
      fill(pointLayer, []);
      return;
    }
    const nodes = [];
    for (const [part, cls] of [[trainer.data.train, "train"], [trainer.data.val, "val"]]) {
      part.X.forEach(([x, y], i) => nodes.push(marker(part.y[i] === 1 ? "circle" : "triangle", sx(x), sy(y), 3.2, { className: `pt c${part.y[i]} ${cls}` })));
    }
    fill(pointLayer, nodes);
  }

  function render() {
    root.dataset.status = !trainer ? "error" : loop.running ? "running" : trainer.status;
    const disabled = !trainer || trainer.status === "diverged" || trainer.status === "finished";
    stepBtn.disabled = disabled;
    manyBtn.disabled = disabled;
    if (runBtn) runBtn.disabled = disabled && !loop.running;
    if (!trainer) {
      fill(facts, []);
      fill(gradHolder, []);
      regionCells.forEach((rect) => rect.setAttribute("fill-opacity", "0"));
      trainPath.setAttribute("d", "");
      valPath.setAttribute("d", "");
      regionFigure.setSummary("");
      lossFigure.setSummary("");
      return;
    }
    const probs = predict(trainer.model, gridPoints);
    regionCells.forEach((rect, i) => {
      rect.setAttribute("class", probs[i] >= 0.5 ? "heat pos" : "heat neg");
      rect.setAttribute("fill-opacity", (0.1 + 0.35 * Math.abs(probs[i] - 0.5) * 2).toFixed(3));
    });
    const train = trainer.history.train;
    const val = trainer.history.val;
    const last = train.length - 1;
    const fact = (label, value, data) => [el("dt", { text: label }), el("dd", { text: value, dataset: data })];
    fill(facts, [
      ...fact(d.factStep, `${trainer.steps} / ${MAX_STEPS}`, { steps: String(trainer.steps) }),
      ...fact(d.factTrain, ctx.num(train[last], 4), { train: train[last].toFixed(8) }),
      ...fact(d.factVal, ctx.num(val[last], 4), { val: val[last].toFixed(8) }),
      ...fact(d.factAcc, ctx.pct(trainer.accuracy.val), { acc: trainer.accuracy.val.toFixed(4) }),
      ...fact(d.factBest, d.bestAt(ctx.num(trainer.best.val, 4), trainer.best.step), { best: String(trainer.best.step) }),
    ]);
    // Loss curves on a linear scale; at most 200 points are drawn.
    const xMax = Math.max(50, last);
    const yMax = Math.max(0.1, ...train, ...val) * 1.05;
    const px = scale(0, xMax, box.l, w - box.r);
    const py = scale(0, yMax, h - box.b, box.t);
    const every = Math.max(1, Math.ceil(train.length / 200));
    const pts = (series) => series.map((v, i) => [i, v]).filter(([i]) => i % every === 0 || i === last).map(([i, v]) => [px(i), py(v)]);
    trainPath.setAttribute("d", pathData(pts(train)));
    valPath.setAttribute("d", pathData(pts(val)));
    for (const [k, v] of [["x1", px(trainer.best.step)], ["x2", px(trainer.best.step)], ["y1", py(0)], ["y2", py(yMax)]]) bestLine.setAttribute(k, v.toFixed(1));
    fill(lossAxes, [
      svg("rect", { x: box.l, y: box.t, width: w - box.l - box.r, height: h - box.t - box.b, className: "frame" }),
      ...[0, xMax / 2, xMax].map((v, i) => svg("text", { x: px(v), y: h - 7, "text-anchor": ["start", "middle", "end"][i], className: "tick", text: String(Math.round(v)) })),
      ...[0, yMax / 2, yMax].map((v) => svg("text", { x: box.l - 4, y: py(v) + 4, "text-anchor": "end", className: "tick", text: ctx.num(v, 2) })),
    ]);
    regionFigure.setLabel(d.regionLabel(t.datasetNames[trainer.config.dataset]));
    regionFigure.setSummary(d.regionSummary(ctx.pct(trainer.accuracy.train), ctx.pct(trainer.accuracy.val)));
    regionFigure.setTable(() => {
      const ticks = [1, 0.5, 0, -0.5, -1];
      const xs = [...ticks].reverse();
      return table({ caption: d.regionCaption, head: ["y \\ x", ...xs.map((v) => ctx.num(v, 1))], rows: ticks.map((y) => [{ th: true, text: ctx.num(y, 1) }, ...predict(trainer.model, xs.map((x) => [x, y])).map((p) => ctx.num(p, 2))]) });
    });
    lossFigure.setLabel(d.lossLabel);
    lossFigure.setSummary(d.lossSummary(trainer.steps, ctx.num(train[last], 4), ctx.num(val[last], 4), ctx.num(trainer.best.val, 4), trainer.best.step));
    lossFigure.setTable(() => {
      const stride = Math.max(1, Math.ceil(last / 10));
      const idx = [...new Set([...Array.from({ length: Math.floor(last / stride) + 1 }, (_, i) => i * stride), last])];
      return table({ caption: d.lossCaption, head: [d.factStep, d.factTrain, d.factVal], rows: idx.map((i) => [{ th: true, text: String(i) }, ctx.num(train[i], 4), ctx.num(val[i], 4)]) });
    });
    // Mean absolute gradient per layer, with a bar on a logarithmic scale from 1e-10 to 100.
    const layers = trainer.layerGrad.length;
    fill(gradHolder, [table({
      caption: d.gradCaption,
      head: [d.colLayer, d.colGrad],
      rows: trainer.layerGrad.map((g, l) => ({
        dataset: { layer: String(l), grad: g.toExponential(6) },
        cells: [{ th: true, text: l === layers - 1 ? d.outputLayer : d.hiddenLayer(l + 1) }, { node: barCell(g > 0 ? (Math.log10(g) + 10) / 12 : 0, ctx.sci(g)) }],
      })),
    })]);
  }

  function report() {
    if (!trainer) return;
    if (trainer.status === "diverged") status.textContent = d.diverged(trainer.divergedAt);
    else if (trainer.status === "finished") status.textContent = d.finished(MAX_STEPS);
    else status.textContent = d.atStep(trainer.steps, ctx.num(trainer.history.train.at(-1), 4), ctx.num(trainer.history.val.at(-1), 4));
  }

  const loop = createLoop(
    () => {
      const started = performance.now();
      let done = 0;
      while (done < STEPS_PER_FRAME && performance.now() - started < FRAME_BUDGET_MS) {
        if (trainer.advance(1) === 0) break;
        done += 1;
      }
      render();
      return trainer.status === "training" || trainer.status === "ready";
    },
    (reason) => {
      if (runBtn) {
        runBtn.textContent = d.run;
        runBtn.setAttribute("aria-pressed", "false");
      }
      render();
      if (reason === "hidden") status.textContent = t.pausedHidden;
      else report();
      if (reason === "hidden") root.dataset.status = "paused";
    },
  );
  ctx.onLeave(() => loop.stop());

  function advance(n) {
    loop.stop();
    if (!trainer) return;
    trainer.advance(n);
    render();
    report();
  }

  const stepBtn = button(d.step, () => advance(1));
  const manyBtn = button(d.many(STEPS_PER_CLICK), () => advance(STEPS_PER_CLICK));
  // Under reduced motion there is no continuous run: training advances only on a click.
  const runBtn = ctx.reducedMotion() ? null : button(d.run, () => {
    if (loop.running) {
      loop.stop();
      return;
    }
    if (!trainer) return;
    runBtn.textContent = d.pause;
    runBtn.setAttribute("aria-pressed", "true");
    status.textContent = d.running;
    loop.start();
    render();
  }, { className: "btn primary", "aria-pressed": "false" });
  const restartBtn = button(d.restart, () => {
    build();
    status.textContent = d.restarted;
  });

  const controls = [];
  const changed = (hashPart) => {
    if (hashPart) ctx.setHash(hashPart);
    build();
    status.textContent = d.restarted;
  };
  if (variant === "train") {
    const pick = (id, label, key, ids, names) => selectField({ id: `${prefix}-${id}`, label, options: ids.map((v) => [v, names[v]]), value: state[key], onChange: (v) => {
      if (!ids.includes(v)) return;
      state[key] = v;
      changed(key === "dataset" ? { ds: v } : null);
    } }).node;
    const range = (id, label, key, min, max, show) => rangeField({ id: `${prefix}-${id}`, label, min, max, step: 1, value: state[key], show, onInput: (v) => {
      state[key] = v;
      changed(null);
    } }).node;
    const seed = textField({ id: `${prefix}-seed`, label: t.seedLabel(MIN_SEED, MAX_SEED), value: String(state.seed), numeric: "numeric", onInput: (text) => {
      const value = parseSeed(text.trim());
      if (value === null) {
        // Fail closed: no network is shown for an invalid seed.
        loop.stop();
        trainer = null;
        state.trainer = null;
        drawPoints();
        render();
        error.textContent = t.errors.seed(MIN_SEED, MAX_SEED);
        return;
      }
      state.seed = value;
      changed({ seed: value });
    } });
    controls.push(
      el("fieldset", {}, [el("legend", { text: d.dataLegend }), pick("dataset", d.dataset, "dataset", DATASET_IDS, t.datasetNames), seed.node]),
      el("fieldset", {}, [
        el("legend", { text: d.netLegend }),
        range("layers", d.layers, "layers", 1, MAX_HIDDEN_LAYERS, String),
        range("width", d.width, "width", 1, MAX_WIDTH, String),
        pick("act", t.activationLabel, "activation", ACTIVATION_IDS, t.actNames),
        pick("init", d.init, "init", INIT_IDS, d.initNames),
      ]),
      el("fieldset", {}, [el("legend", { text: d.optLegend }), pick("opt", d.optimiser, "optimiser", TRAIN_OPTIMISERS, t.optNames), range("lr", t.learningRate, "lr", 0, TRAIN_LRS.length - 1, (i) => ctx.num(TRAIN_LRS[i], 3))]),
    );
  } else {
    const pick = (id, label, key, values) => selectField({ id: `${prefix}-${id}`, label, options: values.map((v) => [v, v === 0 ? d.off : ctx.num(v, v < 0.01 ? 3 : 2)]), value: state[key], onChange: (v) => {
      const value = Number(v);
      if (!values.includes(value)) return;
      state[key] = value;
      changed(null);
    } }).node;
    controls.push(el("fieldset", {}, [el("legend", { text: d.regLegend }), pick("dropout", d.dropout, "dropout", REG_DROPOUT), pick("decay", d.weightDecay, "weightDecay", REG_DECAY)]), el("p", { className: "hint", text: d.regPreset }));
  }

  // Keep a network that was already trained when the page is redrawn (language switch).
  if (state.trainer && sameConfig(state.trainer, configOf())) {
    trainer = state.trainer;
    drawPoints();
    render();
    report();
  } else {
    build();
  }
  fill(root, [
    el("div", { className: "controls" }, [...controls, error, el("div", { className: "button-row" }, [stepBtn, manyBtn, runBtn, restartBtn]), ctx.reducedMotion() ? el("p", { className: "hint", text: d.reduced }) : null, status, facts]),
    el("div", { className: "outputs" }, [regionFigure.node, el("p", { className: "legend", text: d.legend }), lossFigure.node, el("p", { className: "legend", text: d.lossLegend }), gradHolder]),
  ]);
  return root;
}

/** True when a kept trainer was built from exactly this configuration. */
function sameConfig(trainer, raw) {
  try {
    return JSON.stringify(trainer.config) === JSON.stringify(checkConfig(raw));
  } catch {
    return false;
  }
}
