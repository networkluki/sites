// Demos for the first modules: one neuron, activation functions, softmax and cross-entropy, and
// the backpropagation stepper. Each builder takes a context (texts, number formatting, a state
// object that survives re-rendering) and returns a DOM node.
import { ACTIVATION_IDS, activate, derivative } from "./activations.js?v=3b202b7b35";
import { LOGIT_RANGE, LOSS_LOGITS } from "./demodata.js?v=3b202b7b35";
import { EXAMPLE_INPUTS, EXAMPLE_NODES, exampleSteps } from "./graph.js?v=3b202b7b35";
import { crossEntropy, softmax } from "./loss.js?v=3b202b7b35";
import { barCell, button, chartFigure, el, fill, marker, pathData, rangeField, scale, selectField, svg, table } from "./ui.js?v=3b202b7b35";

const actOptions = (t) => ACTIVATION_IDS.map((id) => [id, t.actNames[id]]);

// --- One neuron ----------------------------------------------------------------------------------

const NEURON_DEFAULTS = Object.freeze({ w1: 1, w2: -1, b: 0, act: "sigmoid", x1: 1, x2: 0.5 });
const GRID = 21; // cells per side of the output surface
const SPAN = 2; // the surface covers [-2, 2] x [-2, 2]

export function buildNeuron(ctx) {
  const { t, state } = ctx;
  const d = t.neuron;
  for (const [key, value] of Object.entries(NEURON_DEFAULTS)) if (state[key] === undefined) state[key] = value;

  const size = 260;
  const pad = 30;
  const sx = scale(-SPAN, SPAN, pad, size - 6);
  const sy = scale(-SPAN, SPAN, size - pad, 6);
  const cell = (size - 6 - pad) / GRID;
  const cells = [];
  const plot = svg("g");
  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      const rect = svg("rect", { x: (pad + col * cell).toFixed(2), y: (6 + row * cell).toFixed(2), width: (cell + 0.3).toFixed(2), height: (cell + 0.3).toFixed(2) });
      cells.push({ rect, x1: -SPAN + ((col + 0.5) * 2 * SPAN) / GRID, x2: SPAN - ((row + 0.5) * 2 * SPAN) / GRID });
      plot.append(rect);
    }
  }
  const boundary = svg("line", { className: "boundary" });
  const point = svg("circle", { className: "probe", r: 5 });
  const axis = (text, x, y, anchor = "middle") => svg("text", { x, y, "text-anchor": anchor, className: "tick", text });
  const drawing = svg("svg", { viewBox: `0 0 ${size} ${size}`, className: "plot square" }, [
    plot,
    svg("rect", { x: pad, y: 6, width: size - 6 - pad, height: size - pad - 6, className: "frame" }),
    boundary,
    point,
    axis("−2", sx(-2), size - 14), axis("0", sx(0), size - 14), axis("2", sx(2) - 4, size - 14),
    axis("−2", pad - 5, sy(-2), "end"), axis("0", pad - 5, sy(0) + 4, "end"), axis("2", pad - 5, sy(2) + 9, "end"),
    axis("x₁", size / 2 + 40, size - 2), axis("x₂", 8, size / 2 - 40),
  ]);
  const figure = chartFigure({ title: d.chartTitle, drawing, showText: t.showTable, hideText: t.hideTable });
  const readout = el("p", { className: "readout", id: "neuron-readout" });
  const legend = el("p", { className: "legend" }, [el("span", { className: "swatch pos" }), el("span", { text: d.legendPos }), el("span", { className: "swatch neg" }), el("span", { text: d.legendNeg }), el("span", { className: "swatch line" }), el("span", { text: d.legendLine })]);

  const out = (x1, x2) => activate(state.act, state.w1 * x1 + state.w2 * x2 + state.b);

  function render() {
    // Sigmoid is centred on 0.5, the others on 0; the unbounded ones are scaled to the largest value shown.
    const centre = state.act === "sigmoid" ? 0.5 : 0;
    const values = cells.map((c) => out(c.x1, c.x2) - centre);
    const bounded = state.act === "sigmoid" ? 0.5 : state.act === "tanh" ? 1 : Math.max(1e-9, ...values.map(Math.abs));
    cells.forEach((c, i) => {
      c.rect.setAttribute("class", values[i] >= 0 ? "heat pos" : "heat neg");
      c.rect.setAttribute("fill-opacity", Math.min(1, Math.abs(values[i]) / bounded).toFixed(3));
    });
    // The line z = 0, clipped to the square.
    const { w1, w2, b } = state;
    const ends = [];
    if (Math.abs(w2) > 1e-9) for (const x of [-SPAN, SPAN]) ends.push([x, -(w1 * x + b) / w2]);
    if (Math.abs(w1) > 1e-9) for (const y of [-SPAN, SPAN]) ends.push([-(w2 * y + b) / w1, y]);
    const inside = ends.filter(([x, y]) => Math.abs(x) <= SPAN + 1e-9 && Math.abs(y) <= SPAN + 1e-9);
    if (inside.length >= 2) {
      const [p, q] = [inside[0], inside.find((e) => e[0] !== inside[0][0] || e[1] !== inside[0][1]) ?? inside[1]];
      boundary.setAttribute("x1", sx(p[0]).toFixed(1));
      boundary.setAttribute("y1", sy(p[1]).toFixed(1));
      boundary.setAttribute("x2", sx(q[0]).toFixed(1));
      boundary.setAttribute("y2", sy(q[1]).toFixed(1));
      boundary.removeAttribute("visibility");
    } else {
      boundary.setAttribute("visibility", "hidden");
    }
    point.setAttribute("cx", sx(state.x1).toFixed(1));
    point.setAttribute("cy", sy(state.x2).toFixed(1));
    const z = w1 * state.x1 + w2 * state.x2 + b;
    const a = activate(state.act, z);
    const n = (v, digits = 2) => ctx.num(v, digits);
    const paren = (v) => (v < 0 ? `(${n(v, 1)})` : n(v, 1));
    fill(readout, [
      el("span", { className: "formula-line", text: `z = ${paren(w1)}·${paren(state.x1)} + ${paren(w2)}·${paren(state.x2)} + ${paren(b)} = ${n(z, 3)}`, dataset: { z: z.toFixed(6) } }),
      el("span", { className: "formula-line", text: `a = ${t.actNames[state.act]}(${n(z, 3)}) = ${n(a, 3)}`, dataset: { a: a.toFixed(6) } }),
    ]);
    const all = cells.map((c) => out(c.x1, c.x2));
    figure.setLabel(d.chartLabel(t.actNames[state.act]));
    figure.setSummary(d.summary(n(Math.min(...all), 2), n(Math.max(...all), 2), n(state.x1, 1), n(state.x2, 1), n(a, 3), inside.length >= 2));
    const ticks = [2, 1, 0, -1, -2];
    figure.setTable(() => table({
      caption: d.tableCaption,
      head: ["x₂ \\ x₁", ...[...ticks].reverse().map((v) => n(v, 0))],
      rows: ticks.map((x2) => [{ th: true, text: n(x2, 0) }, ...[...ticks].reverse().map((x1) => n(out(x1, x2), 3))]),
    }));
  }

  const fields = {};
  const slider = (key, label, min, max) => {
    fields[key] = rangeField({ id: `neuron-${key}`, label, min, max, step: 0.1, value: state[key], show: (v) => ctx.num(v, 1), onInput: (v) => {
      state[key] = v;
      render();
    } });
    return fields[key].node;
  };
  const act = selectField({ id: "neuron-act", label: t.activationLabel, options: actOptions(t), value: state.act, onChange: (v) => {
    if (ACTIVATION_IDS.includes(v)) state.act = v;
    render();
  } });
  const reset = button(t.reset, () => {
    Object.assign(state, NEURON_DEFAULTS);
    for (const [key, field] of Object.entries(fields)) field.set(state[key]);
    act.select.value = state.act;
    render();
    ctx.say(t.resetDone);
  });
  render();
  return el("div", { className: "demo-body two" }, [
    el("div", { className: "controls" }, [
      el("fieldset", {}, [el("legend", { text: d.params }), slider("w1", d.w1, -3, 3), slider("w2", d.w2, -3, 3), slider("b", d.b, -3, 3), act.node]),
      el("fieldset", {}, [el("legend", { text: d.input }), slider("x1", d.x1, -2, 2), slider("x2", d.x2, -2, 2)]),
      reset,
    ]),
    el("div", { className: "outputs" }, [readout, figure.node, legend]),
  ]);
}

// --- Activation functions and their derivatives ---------------------------------------------------

export function buildActivations(ctx) {
  const { t, state } = ctx;
  const d = t.activations;
  if (ACTIVATION_IDS.includes(ctx.hash.act)) state.act = ctx.hash.act;
  if (!ACTIVATION_IDS.includes(state.act)) state.act = "relu";
  if (typeof state.x !== "number") state.x = 1;

  const w = 320;
  const h = 230;
  const box = { l: 34, r: 8, t: 8, b: 26 };
  const sx = scale(-5, 5, box.l, w - box.r);
  const fPath = svg("path", { className: "line f" });
  const dfPath = svg("path", { className: "line df" });
  const fDot = svg("circle", { className: "dot f", r: 4.5 });
  const dfDot = marker("square", 0, 0, 4, { className: "dot df" });
  const guide = svg("line", { className: "guide" });
  const axes = svg("g");
  const drawing = svg("svg", { viewBox: `0 0 ${w} ${h}`, className: "plot" }, [axes, guide, fPath, dfPath, fDot, dfDot]);
  const figure = chartFigure({ title: d.chartTitle, drawing, showText: t.showTable, hideText: t.hideTable });
  const readout = el("p", { className: "readout", id: "act-readout" });
  const legend = el("p", { className: "legend" }, [el("span", { className: "swatch line-f" }), el("span", { text: d.legendF }), el("span", { className: "swatch line-df" }), el("span", { text: d.legendDf })]);

  function render() {
    const wide = !["sigmoid", "tanh"].includes(state.act);
    const [y0, y1] = wide ? [-1.5, 5.5] : [-1.25, 1.25];
    const sy = scale(y0, y1, h - box.b, box.t);
    const ticksY = wide ? [-1, 0, 1, 2, 3, 4, 5] : [-1, -0.5, 0, 0.5, 1];
    fill(axes, [
      svg("rect", { x: box.l, y: box.t, width: w - box.l - box.r, height: h - box.t - box.b, className: "frame" }),
      svg("line", { x1: sx(-5), x2: sx(5), y1: sy(0), y2: sy(0), className: "axis" }),
      svg("line", { x1: sx(0), x2: sx(0), y1: sy(y0), y2: sy(y1), className: "axis" }),
      ...[-4, -2, 0, 2, 4].map((v) => svg("text", { x: sx(v), y: h - 8, "text-anchor": "middle", className: "tick", text: ctx.num(v, 0) })),
      ...ticksY.map((v) => svg("text", { x: box.l - 5, y: sy(v) + 4, "text-anchor": "end", className: "tick", text: ctx.num(v, Number.isInteger(v) ? 0 : 1) })),
    ]);
    const xs = Array.from({ length: 401 }, (_, i) => -5 + i / 40);
    const clampY = (v) => Math.max(y0, Math.min(y1, v));
    fPath.setAttribute("d", pathData(xs.map((x) => [sx(x), sy(clampY(activate(state.act, x)))])));
    dfPath.setAttribute("d", pathData(xs.map((x) => [sx(x), sy(clampY(derivative(state.act, x)))])));
    const f = activate(state.act, state.x);
    const df = derivative(state.act, state.x);
    fDot.setAttribute("cx", sx(state.x).toFixed(1));
    fDot.setAttribute("cy", sy(clampY(f)).toFixed(1));
    dfDot.setAttribute("x", (sx(state.x) - 4).toFixed(1));
    dfDot.setAttribute("y", (sy(clampY(df)) - 4).toFixed(1));
    for (const [k, v] of [["x1", sx(state.x)], ["x2", sx(state.x)], ["y1", sy(y0)], ["y2", sy(y1)]]) guide.setAttribute(k, v.toFixed(1));
    const name = t.actNames[state.act];
    fill(readout, [
      el("span", { className: "formula-line", text: `f(${ctx.num(state.x, 1)}) = ${ctx.num(f, 4)}`, dataset: { f: f.toFixed(8) } }),
      el("span", { className: "formula-line", text: `f′(${ctx.num(state.x, 1)}) = ${ctx.num(df, 4)}`, dataset: { df: df.toFixed(8) } }),
    ]);
    figure.setLabel(d.chartLabel(name));
    figure.setSummary(d.summary[state.act]);
    figure.setTable(() => table({
      caption: d.tableCaption(name),
      head: ["x", "f(x)", "f′(x)"],
      rows: Array.from({ length: 11 }, (_, i) => i - 5).map((x) => [{ th: true, text: ctx.num(x, 0) }, ctx.num(activate(state.act, x), 4), ctx.num(derivative(state.act, x), 4)]),
    }));
  }

  const act = selectField({ id: "act-fn", label: d.choose, options: actOptions(t), value: state.act, onChange: (v) => {
    if (!ACTIVATION_IDS.includes(v)) return;
    state.act = v;
    ctx.setHash({ act: v });
    render();
  } });
  const x = rangeField({ id: "act-x", label: d.x, min: -5, max: 5, step: 0.1, value: state.x, show: (v) => ctx.num(v, 1), onInput: (v) => {
    state.x = v;
    render();
  } });
  const reset = button(t.reset, () => {
    state.act = "relu";
    state.x = 1;
    act.select.value = state.act;
    x.set(state.x);
    ctx.setHash({ act: null });
    render();
    ctx.say(t.resetDone);
  });
  render();
  return el("div", { className: "demo-body two" }, [
    el("div", { className: "controls" }, [act.node, x.node, reset]),
    el("div", { className: "outputs" }, [readout, figure.node, legend]),
  ]);
}

// --- Softmax, temperature and cross-entropy -----------------------------------------------------

export function buildLoss(ctx) {
  const { t, state } = ctx;
  const d = t.loss;
  const defaults = () => ({ logits: [...LOSS_LOGITS], temp: 1, target: 0 });
  if (!Array.isArray(state.logits)) Object.assign(state, defaults());
  const holder = el("div", { className: "table-wrap", id: "loss-table" });
  const readout = el("p", { className: "readout", id: "loss-readout" });

  function render() {
    let probs;
    let loss;
    try {
      probs = softmax(state.logits, state.temp);
      loss = crossEntropy(state.logits, state.target, state.temp);
    } catch (error) {
      fill(holder, []);
      fill(readout, [el("span", { className: "error", text: ctx.errorText(error) })]);
      return;
    }
    fill(holder, [table({
      caption: d.tableCaption,
      head: [d.colClass, d.colLogit, d.colProb],
      rows: probs.map((p, i) => ({
        dataset: { cls: String(i), p: p.toFixed(8) },
        cells: [{ th: true, text: i === state.target ? `${d.classes[i]} (${d.trueMark})` : d.classes[i] }, ctx.num(state.logits[i], 1), { node: barCell(p, ctx.num(p, 3), `c${i + 1}`) }],
      })),
    })]);
    fill(readout, [
      el("span", { className: "formula-line", text: d.ce(ctx.num(probs[state.target], 3), ctx.num(loss, 3)), dataset: { ce: loss.toFixed(8) } }),
      el("span", { className: "formula-line", text: d.sum(ctx.num(probs.reduce((a, b) => a + b, 0), 3)) }),
    ]);
  }

  const sliders = state.logits.map((_, i) => rangeField({ id: `loss-z${i}`, label: d.logitOf(d.classes[i]), min: LOGIT_RANGE[0], max: LOGIT_RANGE[1], step: 0.1, value: state.logits[i], show: (v) => ctx.num(v, 1), onInput: (v) => {
    state.logits[i] = v;
    render();
  } }));
  const temp = rangeField({ id: "loss-temp", label: d.temperature, min: 0.1, max: 5, step: 0.1, value: state.temp, show: (v) => ctx.num(v, 1), onInput: (v) => {
    state.temp = v;
    render();
  } });
  const radios = d.classes.map((name, i) => {
    const input = el("input", { type: "radio", name: "loss-target", id: `loss-target-${i}`, value: i, checked: i === state.target });
    input.addEventListener("change", () => {
      state.target = i;
      render();
    });
    return el("label", { className: "choice", for: `loss-target-${i}` }, [input, el("span", { text: name })]);
  });
  const reset = button(t.reset, () => {
    Object.assign(state, defaults());
    sliders.forEach((s, i) => s.set(state.logits[i]));
    temp.set(state.temp);
    radios.forEach((r, i) => {
      r.firstChild.checked = i === state.target;
    });
    render();
    ctx.say(t.resetDone);
  });
  render();
  return el("div", { className: "demo-body two" }, [
    el("div", { className: "controls" }, [
      el("fieldset", {}, [el("legend", { text: d.logits }), ...sliders.map((s) => s.node)]),
      temp.node,
      el("fieldset", { className: "choices" }, [el("legend", { text: d.trueClass }), ...radios]),
      reset,
    ]),
    el("div", { className: "outputs" }, [holder, readout]),
  ]);
}

// --- Backpropagation stepper ----------------------------------------------------------------------

const NODE_LABEL = Object.freeze({ x1: "x₁", w1: "w₁", x2: "x₂", w2: "w₂", b: "b", y: "y", u1: "u₁", u2: "u₂", s: "s", z: "z", p: "p", e: "e", L: "L" });
// Where each node is drawn: [column, row] on a loose grid.
const NODE_POS = Object.freeze({ w1: [0, 0], x1: [0, 1], w2: [0, 2.6], x2: [0, 3.6], u1: [1, 0.5], u2: [1, 3.1], s: [2, 1.8], b: [2, 3.6], z: [3, 1.8], p: [4, 1.8], y: [4, 3.6], e: [5, 1.8], L: [6, 1.8] });

export function buildBackprop(ctx) {
  const { t, state } = ctx;
  const d = t.backprop;
  const { values, grads, steps } = exampleSteps();
  const total = steps.length;
  if (!Number.isInteger(state.step) || state.step < 0 || state.step > total) state.step = 0;
  const n4 = (v) => ctx.num(v, 4);
  const paren = (v) => (v < 0 ? `(${n4(v)})` : n4(v));
  const byId = Object.fromEntries(EXAMPLE_NODES.map((node) => [node.id, node]));
  const consumers = (id) => EXAMPLE_NODES.filter((node) => node.args.includes(id));
  const SYMBOL = { mul: "·", add: "+", sub: "−" };

  function forwardText(node) {
    const [a, b] = node.args;
    const label = NODE_LABEL[node.id];
    if (node.op === "sigmoid") return `${label} = σ(${NODE_LABEL[a]}) = σ(${n4(values[a])}) = ${n4(values[node.id])}`;
    if (node.op === "square") return `${label} = ${NODE_LABEL[a]}² = ${paren(values[a])}² = ${n4(values[node.id])}`;
    return `${label} = ${NODE_LABEL[a]} ${SYMBOL[node.op]} ${NODE_LABEL[b]} = ${n4(values[a])} ${SYMBOL[node.op]} ${paren(values[b])} = ${n4(values[node.id])}`;
  }

  // The local derivative d(consumer)/d(id), as a symbol and as a number.
  function local(consumer, id) {
    const [a, b] = consumer.args;
    if (consumer.op === "mul") {
      const other = a === id ? b : a;
      return [NODE_LABEL[other], values[other]];
    }
    if (consumer.op === "add") return ["1", 1];
    if (consumer.op === "sub") return a === id ? ["1", 1] : ["(−1)", -1];
    if (consumer.op === "sigmoid") return [`${NODE_LABEL[consumer.id]}·(1 − ${NODE_LABEL[consumer.id]})`, values[consumer.id] * (1 - values[consumer.id])];
    return [`2·${NODE_LABEL[id]}`, 2 * values[id]];
  }

  function backwardText(id) {
    const label = `∂L/∂${NODE_LABEL[id]}`;
    const used = consumers(id);
    if (used.length === 0) return `${label} = 1`;
    const symbolic = used.map((c) => `∂L/∂${NODE_LABEL[c.id]} · ${local(c, id)[0]}`).join(" + ");
    const numeric = used.map((c) => `${paren(grads[c.id])} · ${paren(local(c, id)[1])}`).join(" + ");
    return `${label} = ${symbolic} = ${numeric} = ${n4(grads[id])}`;
  }

  // Drawing: boxes on a grid, arrows from inputs to the node that uses them.
  const colW = 102;
  const rowH = 50;
  const boxW = 88;
  const boxH = 44;
  const width = 6 * colW + boxW + 16;
  const height = 3.6 * rowH + boxH + 16;
  const centre = (id) => [8 + NODE_POS[id][0] * colW + boxW / 2, 8 + NODE_POS[id][1] * rowH + boxH / 2];
  const edges = svg("g");
  for (const node of EXAMPLE_NODES) {
    for (const arg of node.args) {
      const [x1, y1] = centre(arg);
      const [x2, y2] = centre(node.id);
      edges.append(svg("line", { x1: x1 + boxW / 2, y1, x2: x2 - boxW / 2 - 2, y2, className: "edge", "marker-end": "url(#bp-arrow)" }));
    }
  }
  const boxes = {};
  const nodeLayer = svg("g");
  for (const node of EXAMPLE_NODES) {
    const [cx, cy] = centre(node.id);
    const rect = svg("rect", { x: cx - boxW / 2, y: cy - boxH / 2, width: boxW, height: boxH, rx: 6 });
    const name = svg("text", { x: cx, y: cy - 7, "text-anchor": "middle", className: "node-name" });
    const grad = svg("text", { x: cx, y: cy + 14, "text-anchor": "middle", className: "node-grad" });
    const group = svg("g", { className: "node" }, [rect, name, grad]);
    boxes[node.id] = { group, name, grad };
    nodeLayer.append(group);
  }
  const drawing = svg("svg", { viewBox: `0 0 ${width} ${height}`, className: "graph", width, height }, [
    svg("defs", {}, [svg("marker", { id: "bp-arrow", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto" }, [svg("path", { d: "M0 0L10 5L0 10z", className: "arrow" })])]),
    edges,
    nodeLayer,
  ]);
  drawing.setAttribute("role", "img");
  drawing.setAttribute("aria-label", d.graphLabel);
  const scroller = el("div", { className: "graph-scroll", tabindex: "0", role: "group", "aria-label": d.graphScroll }, [drawing]);
  const explain = el("p", { className: "readout step-text", id: "bp-explain", role: "status", "aria-live": "polite" });
  const counter = el("p", { className: "step-count", id: "bp-count" });
  const holder = el("div", { className: "table-wrap", id: "bp-table" });

  const prev = button(d.prev, () => go(state.step - 1));
  const next = button(d.next, () => go(state.step + 1), { className: "btn primary" });
  const all = button(d.all, () => go(total));
  const reset = button(t.reset, () => go(0));

  function go(step) {
    state.step = Math.max(0, Math.min(total, step));
    render();
  }

  function render() {
    const shownValues = new Set(EXAMPLE_NODES.filter((node) => node.op === undefined).map((node) => node.id));
    const shownGrads = new Set();
    steps.slice(0, state.step).forEach((s) => (s.phase === "forward" ? shownValues : shownGrads).add(s.id));
    const current = state.step > 0 ? steps[state.step - 1] : null;
    for (const node of EXAMPLE_NODES) {
      const box = boxes[node.id];
      const hasValue = shownValues.has(node.id);
      box.name.textContent = hasValue ? `${NODE_LABEL[node.id]} = ${n4(values[node.id])}` : NODE_LABEL[node.id];
      box.grad.textContent = shownGrads.has(node.id) ? `∂ ${n4(grads[node.id])}` : "";
      box.group.setAttribute("class", `node${node.op === undefined ? " leaf" : ""}${current && current.id === node.id ? " current" : ""}${shownGrads.has(node.id) ? " has-grad" : ""}`);
    }
    const forwardCount = steps.filter((s) => s.phase === "forward").length;
    if (!current) explain.textContent = d.start;
    else if (current.phase === "forward") explain.textContent = `${d.forward(state.step, forwardCount)} ${forwardText(byId[current.id])}`;
    else explain.textContent = `${d.backward(state.step - forwardCount, total - forwardCount)} ${backwardText(current.id)}`;
    if (state.step === total) explain.textContent += ` ${d.finished}`;
    counter.textContent = d.count(state.step, total);
    prev.disabled = state.step === 0;
    next.disabled = state.step === total;
    all.disabled = state.step === total;
    fill(holder, [table({
      caption: d.tableCaption,
      head: [d.colNode, d.colMeaning, d.colValue, d.colGrad],
      rows: EXAMPLE_NODES.map((node) => ({
        dataset: { node: node.id },
        cells: [
          { th: true, text: NODE_LABEL[node.id] },
          d.meaning[node.id],
          { text: shownValues.has(node.id) ? n4(values[node.id]) : t.notYet, className: "value", dataset: shownValues.has(node.id) ? { value: values[node.id].toFixed(10) } : {} },
          { text: shownGrads.has(node.id) ? n4(grads[node.id]) : t.notYet, className: "grad", dataset: shownGrads.has(node.id) ? { grad: grads[node.id].toFixed(10) } : {} },
        ],
      })),
    })]);
  }

  render();
  const given = Object.entries(EXAMPLE_INPUTS).map(([id, v]) => `${NODE_LABEL[id]} = ${ctx.num(v, 2)}`).join(", ");
  return el("div", { className: "demo-body" }, [
    el("p", { className: "given", text: d.given(given) }),
    scroller,
    el("div", { className: "button-row" }, [prev, next, all, reset]),
    counter,
    explain,
    holder,
  ]);
}
