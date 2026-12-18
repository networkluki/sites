// Demos for the later modules: convolution with editable kernels, the output-size calculator,
// scaled dot-product attention with editable vectors, and temperature/top-k sampling.
import { attention } from "./attention.js?v=3b202b7b35";
import { IMAGE, KERNELS, KERNEL_IDS, conv2d, outputSize, pool2d } from "./conv.js?v=3b202b7b35";
import { ATTENTION_TOKENS, ATTENTION_VECTORS, NEXT_LOGITS, NEXT_PROMPT, NEXT_TOKENS, VECTOR_RANGE } from "./demodata.js?v=3b202b7b35";
import { parseNumber } from "./format.js?v=3b202b7b35";
import { makeRng } from "./rng.js?v=3b202b7b35";
import { MAX_DRAWS, adjust, drawCounts } from "./sampling.js?v=3b202b7b35";
import { barCell, button, chartFigure, el, fill, rangeField, selectField, svg, table, textField } from "./ui.js?v=3b202b7b35";
import { TEMP_RANGE } from "./urlstate.js?v=3b202b7b35";

// --- Convolution ---------------------------------------------------------------------------------

export const KERNEL_RANGE = Object.freeze([-20, 20]);
const POOLS = Object.freeze(["none", "max", "avg"]);
const kernelText = (id) => KERNELS[id].map((row) => row.map((v) => String(Math.round(v * 1000) / 1000)));

function gridSvg(className) {
  return svg("svg", { viewBox: "0 0 240 240", className: `plot square ${className}` });
}

export function buildConv(ctx) {
  const { t, state } = ctx;
  const d = t.conv;
  const defaults = () => ({ preset: "edgeV", kernel: kernelText("edgeV"), stride: 1, padding: 0, pool: "none" });
  if (!Array.isArray(state.kernel)) Object.assign(state, defaults());

  // The input picture never changes: draw it once, as grey squares.
  const inputDrawing = gridSvg("image");
  const n = IMAGE.length;
  IMAGE.forEach((row, r) => row.forEach((v, c) => {
    const grey = Math.round(v * 255);
    inputDrawing.append(svg("rect", { x: (c * 240) / n, y: (r * 240) / n, width: 240 / n + 0.3, height: 240 / n + 0.3, fill: `rgb(${grey},${grey},${grey})` }));
  }));
  const inputFigure = chartFigure({ title: d.inputTitle, drawing: inputDrawing, showText: t.showTable, hideText: t.hideTable });
  inputFigure.setLabel(d.inputLabel);
  inputFigure.setSummary(d.inputSummary);
  inputFigure.setTable(() => table({ caption: d.inputCaption, rows: IMAGE.map((row) => row.map((v) => ctx.num(v, 2))), className: "data grid" }));

  const outDrawing = gridSvg("feature");
  outDrawing.id = "conv-output";
  const outFigure = chartFigure({ title: d.outputTitle, drawing: outDrawing, showText: t.showTable, hideText: t.hideTable });
  const sizeLine = el("p", { className: "readout", id: "conv-size" });
  const error = el("p", { className: "error", id: "conv-error", role: "alert" });

  function render() {
    // A ready-made kernel is used exactly (1/9 for the blur); the boxes show it rounded.
    const typed = state.kernel.map((row) => row.map((text) => parseNumber(text, KERNEL_RANGE[0], KERNEL_RANGE[1])));
    const kernel = KERNEL_IDS.includes(state.preset) && !typed.flat().includes(null) ? KERNELS[state.preset].map((row) => [...row]) : typed;
    let out = null;
    let message = "";
    if (kernel.flat().includes(null)) message = t.errors.kernel(KERNEL_RANGE[0], KERNEL_RANGE[1]);
    else {
      try {
        out = conv2d(IMAGE, kernel, { stride: state.stride, padding: state.padding });
        if (state.pool !== "none") out = pool2d(out, { size: 2, mode: state.pool });
      } catch (problem) {
        out = null;
        message = ctx.errorText(problem);
      }
    }
    error.textContent = message;
    if (!out) {
      // Fail closed: no stale feature map next to an invalid kernel.
      fill(outDrawing, []);
      outDrawing.dataset.values = "";
      outFigure.setLabel(d.outputEmpty);
      outFigure.setSummary(d.outputEmpty);
      outFigure.setTable(() => el("p", { text: d.outputEmpty }));
      sizeLine.textContent = "";
      return;
    }
    const rows = out.length;
    const cols = out[0].length;
    const max = Math.max(1e-9, ...out.flat().map(Math.abs));
    const cell = 240 / Math.max(rows, cols);
    fill(outDrawing, out.flatMap((row, r) => row.map((v, c) => svg("rect", { x: (c * cell).toFixed(2), y: (r * cell).toFixed(2), width: (cell + 0.3).toFixed(2), height: (cell + 0.3).toFixed(2), className: v >= 0 ? "heat pos" : "heat neg", "fill-opacity": (Math.abs(v) / max).toFixed(3) }))));
    outDrawing.append(svg("rect", { x: 0.5, y: 0.5, width: cols * cell - 1, height: rows * cell - 1, className: "frame" }));
    outDrawing.dataset.values = JSON.stringify(out.map((row) => row.map((v) => Number(v.toFixed(8)))));
    const conv = outputSize(n, 3, state.stride, state.padding);
    sizeLine.textContent = d.size(n, state.stride, state.padding, conv) + (state.pool === "none" ? "" : ` ${d.pooled(t.poolNames[state.pool], rows)}`);
    sizeLine.dataset.size = `${rows}x${cols}`;
    const flat = out.flat();
    outFigure.setLabel(d.outputLabel(rows, cols));
    outFigure.setSummary(d.outputSummary(rows, cols, ctx.num(Math.min(...flat), 2), ctx.num(Math.max(...flat), 2)));
    outFigure.setTable(() => table({ caption: d.outputCaption, rows: out.map((row) => row.map((v) => ctx.num(v, 2))), className: "data grid" }));
  }

  const inputs = [];
  const kernelGrid = el("div", { className: "kernel", role: "group", "aria-label": d.kernel }, state.kernel.flatMap((row, r) => row.map((text, c) => {
    const field = textField({ id: `conv-k${r}${c}`, label: d.kernelCell(r + 1, c + 1), value: text, hiddenLabel: true, width: 4, onInput: (value) => {
      state.kernel[r][c] = value;
      state.preset = "custom";
      preset.select.value = "custom";
      render();
    } });
    inputs.push(field.input);
    return field.node;
  })));
  const preset = selectField({ id: "conv-preset", label: d.preset, options: [...KERNEL_IDS.map((id) => [id, d.kernelNames[id]]), ["custom", d.custom]], value: state.preset, onChange: (v) => {
    if (!KERNEL_IDS.includes(v)) return;
    state.preset = v;
    state.kernel = kernelText(v);
    inputs.forEach((input, i) => {
      input.value = state.kernel[Math.floor(i / 3)][i % 3];
    });
    render();
  } });
  const choice = (id, label, key, values, names) => selectField({ id: `conv-${id}`, label, options: values.map((v) => [v, names ? names[v] : String(v)]), value: state[key], onChange: (v) => {
    const value = names ? v : Number(v);
    if (!values.includes(value)) return;
    state[key] = value;
    render();
  } });
  const stride = choice("stride", d.stride, "stride", [1, 2]);
  const padding = choice("padding", d.padding, "padding", [0, 1]);
  const pool = choice("pool", d.pool, "pool", POOLS, t.poolNames);
  const reset = button(t.reset, () => {
    Object.assign(state, defaults());
    preset.select.value = state.preset;
    stride.select.value = "1";
    padding.select.value = "0";
    pool.select.value = "none";
    inputs.forEach((input, i) => {
      input.value = state.kernel[Math.floor(i / 3)][i % 3];
    });
    render();
    ctx.say(t.resetDone);
  });
  render();
  return el("div", { className: "demo-body two" }, [
    el("div", { className: "controls" }, [preset.node, el("p", { className: "field-label", text: d.kernel }), kernelGrid, error, stride.node, padding.node, pool.node, reset]),
    el("div", { className: "outputs" }, [sizeLine, el("div", { className: "pair" }, [inputFigure.node, outFigure.node]), el("p", { className: "legend" }, [el("span", { className: "swatch pos" }), el("span", { text: d.legendPos }), el("span", { className: "swatch neg" }), el("span", { text: d.legendNeg })])]),
  ]);
}

// --- Output-size calculator -----------------------------------------------------------------------

export function buildOutSize(ctx) {
  const { t, state } = ctx;
  const d = t.outsize;
  const defaults = { n: "32", k: "3", s: "1", p: "1" };
  for (const [key, value] of Object.entries(defaults)) if (typeof state[key] !== "string") state[key] = value;
  const limits = { n: [1, 4096], k: [1, 64], s: [1, 64], p: [0, 64] };
  const result = el("p", { className: "readout", id: "outsize-result", role: "status", "aria-live": "polite" });

  function render() {
    const values = {};
    for (const key of Object.keys(limits)) {
      const text = state[key].trim();
      const value = /^[0-9]{1,5}$/.test(text) ? Number(text) : NaN;
      if (!Number.isInteger(value) || value < limits[key][0] || value > limits[key][1]) {
        fill(result, [el("span", { className: "error", text: d.invalid(d.names[key], limits[key][0], limits[key][1]) })]);
        delete result.dataset.out;
        return;
      }
      values[key] = value;
    }
    try {
      const out = outputSize(values.n, values.k, values.s, values.p);
      result.textContent = `⌊(${values.n} + 2·${values.p} − ${values.k}) / ${values.s}⌋ + 1 = ${out}`;
      result.dataset.out = String(out);
    } catch (problem) {
      fill(result, [el("span", { className: "error", text: ctx.errorText(problem) })]);
      delete result.dataset.out;
    }
  }

  const fields = Object.keys(limits).map((key) => textField({ id: `outsize-${key}`, label: d.labels[key], value: state[key], numeric: "numeric", onInput: (text) => {
    state[key] = text;
    render();
  } }).node);
  render();
  return el("div", { className: "demo-body" }, [el("div", { className: "inline-fields" }, fields), result]);
}

// --- Attention -------------------------------------------------------------------------------------

export function buildAttention(ctx) {
  const { t, state } = ctx;
  const d = t.attention;
  const defaults = () => ATTENTION_VECTORS.map((row) => row.map((v) => String(v)));
  if (!Array.isArray(state.vectors)) state.vectors = defaults();
  const heat = el("div", { className: "table-wrap", id: "attention-weights" });
  const outputs = el("div", { className: "table-wrap", id: "attention-output" });
  const error = el("p", { className: "error", id: "attention-error", role: "alert" });

  function render() {
    const X = state.vectors.map((row) => row.map((text) => parseNumber(text, VECTOR_RANGE[0], VECTOR_RANGE[1])));
    let result = null;
    if (X.flat().includes(null)) error.textContent = t.errors.vector(VECTOR_RANGE[0], VECTOR_RANGE[1]);
    else {
      try {
        result = attention(X, X, X);
        error.textContent = "";
      } catch (problem) {
        error.textContent = ctx.errorText(problem);
      }
    }
    if (!result) {
      fill(heat, []);
      fill(outputs, []);
      return;
    }
    const weightTable = table({
      caption: d.weightsCaption,
      head: [d.queryKey, ...ATTENTION_TOKENS, d.rowSum],
      className: "data heatmap",
      rows: result.weights.map((row, i) => ({
        dataset: { row: String(i) },
        cells: [{ th: true, text: ATTENTION_TOKENS[i] }, ...row.map((w) => ({ text: ctx.num(w, 3), className: "weight", dataset: { w: w.toFixed(8) } })), { text: ctx.num(row.reduce((a, b) => a + b, 0), 3), className: "sum" }],
      })),
    });
    // The tint is set through the CSSOM (no style attributes); the number carries the value.
    for (const cell of weightTable.querySelectorAll("td.weight")) cell.style.setProperty("--w", cell.dataset.w);
    fill(heat, [weightTable]);
    fill(outputs, [table({
      caption: d.outputCaption,
      head: [d.token, ...[1, 2, 3].map((k) => d.component(k))],
      rows: result.output.map((row, i) => [{ th: true, text: ATTENTION_TOKENS[i] }, ...row.map((v) => ctx.num(v, 3))]),
    })]);
  }

  const inputs = [];
  const inputTable = el("table", { className: "data inputs" }, [
    el("caption", {}, [el("span", { text: d.inputCaption })]),
    el("thead", {}, [el("tr", {}, [el("th", { scope: "col", text: d.token }), ...[1, 2, 3].map((k) => el("th", { scope: "col", text: d.component(k) }))])]),
    el("tbody", {}, state.vectors.map((row, i) => el("tr", {}, [
      el("th", { scope: "row", text: ATTENTION_TOKENS[i] }),
      ...row.map((text, j) => {
        const field = textField({ id: `attention-${i}-${j}`, label: d.cell(ATTENTION_TOKENS[i], j + 1), value: text, hiddenLabel: true, width: 5, onInput: (value) => {
          state.vectors[i][j] = value;
          render();
        } });
        inputs.push(field.input);
        return el("td", {}, [field.node]);
      }),
    ]))),
  ]);
  const reset = button(t.reset, () => {
    state.vectors = defaults();
    inputs.forEach((input, k) => {
      input.value = state.vectors[Math.floor(k / 3)][k % 3];
    });
    render();
    ctx.say(t.resetDone);
  });
  render();
  return el("div", { className: "demo-body two" }, [
    el("div", { className: "controls" }, [el("div", { className: "table-wrap" }, [inputTable]), error, reset]),
    el("div", { className: "outputs" }, [heat, el("p", { className: "legend", text: d.legend }), outputs]),
  ]);
}

// --- Temperature and top-k sampling ---------------------------------------------------------------

const SAMPLING_SEED = 2026;

export function buildSampling(ctx) {
  const { t, state } = ctx;
  const d = t.sampling;
  const fresh = () => ({ counts: new Array(NEXT_LOGITS.length).fill(0), draws: 0, last: null, rng: makeRng(SAMPLING_SEED) });
  if (typeof state.temp !== "number") Object.assign(state, { temp: 1, k: NEXT_LOGITS.length }, fresh());
  if (ctx.hash.temp !== null && ctx.hash.temp !== undefined && ctx.hash.temp !== state.temp) Object.assign(state, fresh(), { temp: ctx.hash.temp });
  if (ctx.hash.k !== null && ctx.hash.k !== undefined && ctx.hash.k !== state.k) Object.assign(state, fresh(), { k: ctx.hash.k });
  const holder = el("div", { className: "table-wrap", id: "sampling-table" });
  const status = el("p", { className: "status-line", id: "sampling-status", role: "status", "aria-live": "polite" });
  const prompt = el("p", { className: "readout inline", id: "sampling-prompt" });

  function render() {
    let probs;
    try {
      probs = adjust([...NEXT_LOGITS], { temperature: state.temp, topK: state.k });
    } catch (problem) {
      fill(holder, [el("p", { className: "error", text: ctx.errorText(problem) })]);
      return null;
    }
    fill(holder, [table({
      caption: d.tableCaption,
      head: [d.colToken, d.colScore, d.colProb, d.colDrawn],
      rows: probs.map((p, i) => ({
        dataset: { token: NEXT_TOKENS[i], p: p.toFixed(8), count: String(state.counts[i]) },
        cells: [{ th: true, text: NEXT_TOKENS[i] }, ctx.num(NEXT_LOGITS[i], 1), { node: barCell(p, p === 0 ? d.removed : ctx.num(p, 3)) }, String(state.counts[i])],
      })),
    })]);
    fill(prompt, [el("span", { text: `“${NEXT_PROMPT} ` }), el("strong", { text: state.last === null ? "…" : NEXT_TOKENS[state.last], dataset: { last: state.last === null ? "" : NEXT_TOKENS[state.last] } }), el("span", { text: "”" })]);
    one.disabled = state.draws >= MAX_DRAWS;
    many.disabled = state.draws + 100 > MAX_DRAWS;
    return probs;
  }

  function draw(count) {
    const probs = render();
    if (!probs || state.draws + count > MAX_DRAWS) return;
    const counts = drawCounts(probs, count, state.rng);
    counts.forEach((c, i) => {
      state.counts[i] += c;
      if (c > 0 && count === 1) state.last = i;
    });
    if (count > 1) state.last = counts.indexOf(Math.max(...counts));
    state.draws += count;
    render();
    status.textContent = count === 1 ? d.drewOne(NEXT_TOKENS[state.last], state.draws) : d.drewMany(count, state.draws, NEXT_TOKENS[state.last]);
  }

  function changed() {
    Object.assign(state, fresh());
    ctx.setHash({ temp: state.temp, k: state.k });
    render();
    status.textContent = d.countsCleared;
  }

  const one = button(d.drawOne, () => draw(1), { className: "btn primary" });
  const many = button(d.drawMany, () => draw(100));
  const temp = rangeField({ id: "sampling-temp", label: d.temperature, min: TEMP_RANGE[0], max: TEMP_RANGE[1], step: 0.1, value: state.temp, show: (v) => ctx.num(v, 1), onInput: (v) => {
    state.temp = Math.round(v * 10) / 10;
    changed();
  } });
  const topK = rangeField({ id: "sampling-k", label: d.topK, min: 1, max: NEXT_LOGITS.length, step: 1, value: state.k, show: String, onInput: (v) => {
    state.k = v;
    changed();
  } });
  const reset = button(t.reset, () => {
    Object.assign(state, { temp: 1, k: NEXT_LOGITS.length }, fresh());
    temp.set(state.temp);
    topK.set(state.k);
    ctx.setHash({ temp: null, k: null });
    render();
    status.textContent = t.resetDone;
  });
  render();
  return el("div", { className: "demo-body two" }, [
    el("div", { className: "controls" }, [temp.node, topK.node, el("div", { className: "button-row" }, [one, many, reset]), status]),
    el("div", { className: "outputs" }, [prompt, holder, el("p", { className: "legend", text: d.note })]),
  ]);
}
