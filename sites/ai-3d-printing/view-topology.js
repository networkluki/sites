// DOM and canvas for the topology-optimisation toy. Logic lives in topology.js.
import { $, el, localPoint, loop, managedCanvas, reducedMotion } from "./dom.js";
import { num, percent } from "./format.js";
import { PRESETS, TOOLS, VOLUME, applyTool, compliance, createProblem, createState, nodeIndex, nodeXY, preset, printable, step, stiffnessShare, validate, volumeShare } from "./topology.js";
import { shade } from "./view-printer.js";

const MAX_RESULTS = 8;

export function initTopology(app) {
  const canvasEl = $("topo-canvas");
  const volumeIn = $("topo-volume");
  const presetSel = $("topo-preset");
  const state = {
    tool: "support",
    presetId: "cantilever",
    problem: createProblem({ ...preset("cantilever"), volfrac: VOLUME.initial }),
    opt: null,
    running: false,
    cursor: { ix: 16, iy: 8 },
    showCursor: false,
    results: [],
    solidC: Number.NaN,
    stiffness: Number.NaN,
    message: null, // { key, iter }
    finalX: null, // printable (solid/empty) version once a run has finished
  };
  state.opt = createState(state.problem);
  const { nelx, nely } = state.problem.grid;

  const view = managedCanvas(canvasEl, draw, { aspect: 0.52, minHeight: 170, maxHeight: 420 });
  const chart = managedCanvas($("topo-chart"), drawChart, { aspect: 0.55, minHeight: 160, maxHeight: 260 });

  const runner = loop(() => {
    if (!state.running || !view.visible) return false; // paused while off-screen
    advance();
    return state.running;
  });
  view.onVisible = (visible) => {
    if (visible && state.running) runner.start();
  };

  function geometry(width, height) {
    const m = 20;
    const cs = Math.min((width - 2 * m) / nelx, (height - 2 * m) / nely);
    return { cs, ox: (width - cs * nelx) / 2, oy: (height - cs * nely) / 2 };
  }

  function draw(ctx, width, height, colors) {
    const { cs, ox, oy } = geometry(width, height);
    const x = state.finalX ?? state.opt.x;
    for (let ex = 0; ex < nelx; ex += 1) {
      for (let ey = 0; ey < nely; ey += 1) {
        const v = x[ex * nely + ey];
        ctx.fillStyle = mix(colors.surface, colors.fg, v);
        ctx.fillRect(ox + ex * cs, oy + ey * cs, Math.ceil(cs), Math.ceil(cs));
      }
    }
    ctx.strokeStyle = shade(colors.fg, 1, 0.25);
    ctx.lineWidth = 1;
    ctx.strokeRect(ox, oy, cs * nelx, cs * nely);
    const at = (node) => {
      const [ix, iy] = nodeXY(node, nely);
      return [ox + ix * cs, oy + iy * cs];
    };
    ctx.fillStyle = colors.ok;
    for (const s of state.problem.supports) {
      const [px, py] = at(s);
      const r = Math.max(4, cs * 0.45);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - r, py + r * 1.4);
      ctx.lineTo(px + r, py + r * 1.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = colors.bad;
    ctx.fillStyle = colors.bad;
    ctx.lineWidth = 2.5;
    for (const l of state.problem.loads) {
      const [px, py] = at(l);
      const len = Math.max(14, cs * 2.2);
      ctx.beginPath();
      ctx.moveTo(px, py - len);
      ctx.lineTo(px, py - 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - 5, py - 8);
      ctx.lineTo(px + 5, py - 8);
      ctx.closePath();
      ctx.fill();
    }
    if (state.showCursor) {
      const px = ox + state.cursor.ix * cs;
      const py = oy + state.cursor.iy * cs;
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(6, cs * 0.6), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawChart(ctx, width, height, colors) {
    const ui = app.ui();
    const pad = { l: 52, r: 12, t: 12, b: 30 };
    const w = width - pad.l - pad.r;
    const h = height - pad.t - pad.b;
    const X = (v) => pad.l + v * w;
    const Y = (v) => pad.t + (1 - v) * h;
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.l, pad.t, w, h);
    ctx.fillStyle = colors.muted;
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(ui.chartMass, pad.l + w / 2, height - 8);
    ctx.save();
    ctx.translate(12, pad.t + h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(ui.chartStiffness, 0, 0);
    ctx.restore();
    ctx.textAlign = "right";
    for (const v of [0, 0.5, 1]) ctx.fillText(percent(v * 100, app.lang()), pad.l - 4, Y(v) + 4);
    ctx.strokeStyle = colors.muted;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(X(0), Y(0));
    ctx.lineTo(X(1), Y(1));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = "left";
    ctx.fillText(ui.chartEven, X(0.52), Y(0.4));
    ctx.fillStyle = colors.accent;
    for (const r of state.results) {
      ctx.beginPath();
      ctx.arc(X(r.mass), Y(Math.min(1, r.stiffness)), 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function solidCompliance() {
    if (Number.isNaN(state.solidC) && !validate(state.problem).length) {
      state.solidC = compliance(state.problem, new Float64Array(nelx * nely).fill(1));
    }
    return state.solidC;
  }

  function reset({ keepMessage = false } = {}) {
    stop();
    state.opt = createState(state.problem);
    state.finalX = null;
    state.solidC = Number.NaN;
    state.stiffness = Number.NaN;
    if (!keepMessage) state.message = null;
    const errors = validate(state.problem);
    if (errors.length) state.message = { key: errors[0] };
    render();
  }

  function advance() {
    if (state.opt.done) {
      stop();
      return;
    }
    state.opt = step(state.problem, state.opt);
    if (state.opt.error) {
      state.message = { key: state.opt.error };
      stop();
    } else {
      const solid = solidCompliance();
      state.stiffness = solid / state.opt.compliance;
      if (state.opt.done) finish();
      else state.message = { key: "running" };
    }
    render();
  }

  function finish() {
    stop();
    state.finalX = printable(state.opt.x, state.problem.volfrac);
    state.stiffness = stiffnessShare(state.problem, state.finalX);
    state.message = { key: "done", iter: state.opt.iter };
    const entry = { mass: volumeShare(state.finalX.map((v) => (v === 1 ? 1 : 0))), stiffness: state.stiffness };
    state.results = [...state.results, entry].slice(-MAX_RESULTS);
  }

  function start() {
    const errors = validate(state.problem);
    if (errors.length) {
      state.message = { key: errors[0] };
      render();
      return;
    }
    if (state.opt.done) state.opt = createState(state.problem);
    state.finalX = null;
    if (reducedMotion()) {
      // No animation: compute the whole run at once.
      while (!state.opt.done && !state.opt.error) state.opt = step(state.problem, state.opt);
      if (state.opt.error) state.message = { key: state.opt.error };
      else finish();
      render();
      return;
    }
    state.running = true;
    $("topo-run").textContent = app.ui().camPause;
    runner.start();
  }

  function stop() {
    state.running = false;
    runner.stop();
    $("topo-run").textContent = app.ui().run;
  }

  function render() {
    const ui = app.ui();
    const lang = app.lang();
    const mass = percent(volumeShare(state.finalX ? state.finalX.map((v) => (v === 1 ? 1 : 0)) : state.opt.x) * 100, lang);
    $("topo-printable").hidden = !state.finalX;
    const stiff = Number.isFinite(state.stiffness) ? percent(state.stiffness * 100, lang) : "–";
    $("topo-iter").textContent = num(state.opt.iter, lang);
    $("topo-mass").textContent = mass;
    $("topo-stiff").textContent = stiff;
    $("topo-even").textContent = ui.topoEven(percent(state.problem.volfrac * 100, lang));
    $("topo-volume-out").textContent = percent(Number(volumeIn.value) * 100, lang);
    const m = state.message;
    const status = $("topo-status");
    status.textContent = !m ? "" : m.key === "done" ? ui.topoDone(num(m.iter, lang)) : m.key === "running" ? ui.topoRunning : ui.topoErrors[m.key] ?? "";
    status.classList.toggle("error", Boolean(m && ui.topoErrors[m.key]));
    canvasEl.setAttribute("aria-label", ui.topoCanvasLabel(num(state.opt.iter, lang), mass, stiff));
    $("topo-results").replaceChildren(...state.results.map((r) => el("li", { text: ui.topoResultRow(percent(r.mass * 100, lang), percent(r.stiffness * 100, lang)) })));
    $("topo-results").hidden = !state.results.length;
    $("topo-noresults").hidden = state.results.length > 0;
    $("topo-noresults").textContent = ui.topoNoResults;
    $("topo-chart").setAttribute("aria-label", ui.topoChartLabel);
    view.request();
    chart.request();
  }

  function applyAt(ix, iy) {
    state.problem = applyTool(state.problem, state.tool, nodeIndex(ix, iy, nely));
    reset();
  }

  canvasEl.addEventListener("click", (e) => {
    const p = localPoint(e, canvasEl);
    const { cs, ox, oy } = geometry(p.width, p.height);
    const ix = Math.round((p.x - ox) / cs);
    const iy = Math.round((p.y - oy) / cs);
    if (ix < 0 || iy < 0 || ix > nelx || iy > nely) return;
    state.cursor = { ix, iy };
    applyAt(ix, iy);
  });
  canvasEl.addEventListener("keydown", (e) => {
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      state.cursor = { ix: Math.min(nelx, Math.max(0, state.cursor.ix + dx)), iy: Math.min(nely, Math.max(0, state.cursor.iy + dy)) };
      state.showCursor = true;
      view.flush();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      state.showCursor = true;
      applyAt(state.cursor.ix, state.cursor.iy);
    }
  });
  canvasEl.addEventListener("focus", () => {
    state.showCursor = true;
    view.request();
  });
  canvasEl.addEventListener("blur", () => {
    state.showCursor = false;
    view.request();
  });

  $("topo-run").addEventListener("click", () => (state.running ? stop() : start()));
  $("topo-step").addEventListener("click", () => {
    stop();
    const errors = validate(state.problem);
    if (errors.length) {
      state.message = { key: errors[0] };
      render();
      return;
    }
    if (state.opt.done) state.opt = createState(state.problem);
    state.finalX = null;
    advance();
  });
  $("topo-reset").addEventListener("click", () => reset());
  $("topo-clear").addEventListener("click", () => {
    state.problem = createProblem({ supports: [], loads: [], volfrac: state.problem.volfrac });
    reset();
  });
  presetSel.addEventListener("change", () => {
    state.presetId = PRESETS.includes(presetSel.value) ? presetSel.value : "cantilever";
    state.problem = createProblem({ ...preset(state.presetId), volfrac: state.problem.volfrac });
    reset();
  });
  volumeIn.addEventListener("input", () => {
    state.problem = createProblem({ supports: state.problem.supports, loads: state.problem.loads, volfrac: Number(volumeIn.value) });
    reset();
  });

  function renderControls() {
    const ui = app.ui();
    const legend = $("topo-tools").querySelector("legend");
    $("topo-tools").replaceChildren(
      legend,
      ...TOOLS.map((t) => {
        const input = el("input", { type: "radio", name: "topo-tool", value: t });
        input.checked = t === state.tool;
        input.addEventListener("change", () => {
          if (input.checked) state.tool = t;
        });
        return el("label", { className: "chip" }, [input, el("span", { text: ui.tools[t] })]);
      }),
    );
    presetSel.replaceChildren(...PRESETS.map((p) => el("option", { value: p, text: ui.presets[p] })));
    presetSel.value = state.presetId;
    $("topo-run").textContent = state.running ? ui.camPause : ui.run;
  }

  return {
    setLang() {
      renderControls();
      render();
    },
    state,
  };
}

function mix(aHex, bHex, t) {
  const parse = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    const n = m ? parseInt(m[1], 16) : 0x888888;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const a = parse(aHex);
  const b = parse(bHex);
  const v = Math.min(1, Math.max(0, t));
  return `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * v)).join(", ")})`;
}
