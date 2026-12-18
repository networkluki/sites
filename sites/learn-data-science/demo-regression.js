// Demo for the regression module: a scatter plot whose points can be added, moved and removed with
// a mouse, a finger or the keyboard, with the least-squares line, r and R² following. The presets
// include Anscombe's quartet.
import { button, dataTable, frame, h, measures, s, select, tableDetails } from "./charts.js?v=ccb688fcc4";
import { MAX_REGRESSION_POINTS, REGRESSION_DOMAIN as D, REGRESSION_PRESETS, REGRESSION_PRESET_IDS } from "./datasets.js?v=ccb688fcc4";
import { linearFit } from "./regression.js?v=ccb688fcc4";
import { DataError } from "./stats.js?v=ccb688fcc4";

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const snap = (v, step = 0.1) => Math.round(v / step) * step;
const tidy = (v) => Number(v.toFixed(2));

/** Reads a typed coordinate: a number (decimal point or comma) inside [min, max], or null. */
export function parseCoordinate(text, min, max) {
  const token = String(text ?? "").trim().replace(",", ".").replace(/^\u2212/, "-");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(token)) return null;
  const value = Number(token);
  return Number.isFinite(value) && value >= min && value <= max ? tidy(value) : null;
}

export function buildRegressionDemo(ctx) {
  const { t, fmt } = ctx;
  const model = ctx.model("regression", () => ({ preset: null, points: [], residuals: true }));
  const load = (preset) => {
    model.preset = preset;
    model.points = REGRESSION_PRESETS[preset].map((p) => [...p]);
  };
  if (model.preset !== ctx.state.data) load(ctx.state.data);

  const host = h("div", { class: "chart interactive", id: "reg-chart" });
  const out = h("div", { class: "demo-out" });
  const message = h("p", { class: "error", id: "reg-error", attrs: { role: "status" }, hidden: true });
  const summary = h("p", { class: "chart-summary", id: "reg-summary" });
  const tables = h("div", {});
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const hitRadius = coarse ? 23 : 12.5;
  let f = null;
  let drag = null;
  let pending = null;

  const pointLabel = (p, i) => t.regPoint(i + 1, model.points.length, fmt(p[0], 2), fmt(p[1], 2));

  function drawPoints(svg) {
    let layer = svg.querySelector("g.points");
    if (!layer) {
      layer = s("g", { class: "points", "data-keep": "" });
      svg.append(layer);
    }
    if (layer.children.length !== model.points.length) {
      layer.replaceChildren(
        ...model.points.map((_, i) =>
          s("g", { class: "pt", tabindex: 0, role: "button", "data-index": i, "aria-roledescription": t.regPointRole, "aria-describedby": "reg-help" }, [
            s("circle", { class: "hit", r: hitRadius }),
            s("circle", { class: "ring", r: 9 }),
            s("circle", { class: "dot series-a", r: 5 }),
          ]),
        ),
      );
    }
    model.points.forEach((p, i) => {
      const g = layer.children[i];
      g.setAttribute("transform", `translate(${f.sx(p[0])} ${f.sy(p[1])})`);
      g.setAttribute("aria-label", pointLabel(p, i));
    });
    return layer;
  }

  function draw() {
    f = frame(host, {
      height: Math.round(Math.min(420, Math.max(260, (host.clientWidth || 320) * 0.62))),
      label: t.regLabel,
      x: { min: D.xMin, max: D.xMax, title: "x", format: (v) => fmt(v, 0) },
      y: { min: D.yMin, max: D.yMax, title: "y", format: (v) => fmt(v, 0) },
    });
    f.svg.setAttribute("role", "group");
    const layer = drawPoints(f.svg);
    const xs = model.points.map((p) => p[0]);
    const ys = model.points.map((p) => p[1]);
    let fit = null;
    let problem = "";
    try {
      fit = linearFit(xs, ys);
    } catch (e) {
      const code = e instanceof DataError ? e.code : "";
      problem = code === "zero-variance" ? t.regSameX : t.regNeedTwo;
    }
    message.hidden = !problem;
    message.textContent = problem;
    const under = s("g", { class: "marks", "aria-hidden": "true" });
    if (fit) {
      if (model.residuals) {
        model.points.forEach((p) => under.append(s("line", { class: "residual", x1: f.sx(p[0]), x2: f.sx(p[0]), y1: f.sy(p[1]), y2: f.sy(clamp(fit.predict(p[0]), D.yMin - 50, D.yMax + 50)) })));
      }
      // The line, cut to the plot area.
      const ends = [D.xMin, D.xMax].map((x) => [x, fit.predict(x)]);
      const clip = `reg-clip-${f.id}`;
      under.append(
        s("clipPath", { id: clip }, [s("rect", { x: f.left, y: f.top, width: f.right - f.left, height: f.bottom - f.top })]),
        s("line", { class: "fit-line", "clip-path": `url(#${clip})`, x1: f.sx(ends[0][0]), y1: f.sy(ends[0][1]), x2: f.sx(ends[1][0]), y2: f.sy(ends[1][1]) }),
      );
    }
    f.svg.insertBefore(under, layer);
    const dash = "–";
    out.replaceChildren(
      measures([
        ["reg-n", t.regN, fmt(model.points.length, 0)],
        ["reg-r", t.regR, fit && fit.r !== null ? fmt(fit.r, 3) : dash],
        ["reg-r2", "R²", fit && fit.r2 !== null ? fmt(fit.r2, 3) : dash],
        ["reg-line", t.regLine, fit ? t.regEquation(fmt(fit.intercept, 2), fmt(Math.abs(fit.slope), 3), fit.slope < 0) : dash],
      ]),
    );
    summary.textContent = !fit ? problem : fit.r === null ? t.regFlat(fmt(fit.intercept, 2)) : t.regSummary({ n: fit.n, r: fmt(fit.r, 3), rValue: fit.r, r2: fmt(fit.r2 * 100, 0), slope: fmt(fit.slope, 3) });
    const open = tables.querySelector("details")?.open ?? false;
    const details = tableDetails(
      t.showTable,
      dataTable({
        caption: t.regTable,
        head: ["#", "x", "y", t.regPredicted, t.regResidual],
        rows: model.points.map((p, i) => [i + 1, fmt(p[0], 2), fmt(p[1], 2), fit ? fmt(fit.predict(p[0]), 2) : dash, fit ? fmt(fit.residuals[i], 2) : dash]),
      }),
    );
    details.open = open;
    tables.replaceChildren(details);
  }

  function addPoint(x, y) {
    if (model.points.length >= MAX_REGRESSION_POINTS) {
      ctx.say(t.regFull(MAX_REGRESSION_POINTS));
      return false;
    }
    model.points.push([tidy(clamp(x, D.xMin, D.xMax)), tidy(clamp(y, D.yMin, D.yMax))]);
    draw();
    ctx.say(t.regAdded(fmt(model.points.at(-1)[0], 2), fmt(model.points.at(-1)[1], 2), model.points.length));
    return true;
  }

  function removePoint(index) {
    if (index < 0 || index >= model.points.length) return;
    model.points.splice(index, 1);
    draw();
    ctx.say(t.regRemoved(model.points.length));
    const next = host.querySelectorAll(".pt")[Math.min(index, model.points.length - 1)];
    if (next) next.focus({ preventScroll: true });
    else xInput.focus({ preventScroll: true });
  }

  const toData = (event) => {
    const box = f.svg.getBoundingClientRect();
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    return {
      inside: px >= f.left - 2 && px <= f.right + 2 && py >= f.top - 2 && py <= f.bottom + 2,
      x: D.xMin + ((px - f.left) / (f.right - f.left)) * (D.xMax - D.xMin),
      y: D.yMin + ((f.bottom - py) / (f.bottom - f.top)) * (D.yMax - D.yMin),
    };
  };

  host.addEventListener("pointerdown", (event) => {
    if (!f || (event.pointerType === "mouse" && event.button !== 0)) return;
    const point = event.target instanceof Element ? event.target.closest(".pt") : null;
    if (point) {
      drag = { index: Number(point.dataset.index), id: event.pointerId };
      try {
        f.svg.setPointerCapture(event.pointerId);
      } catch {
        // Capture is a convenience; dragging still works while the pointer stays over the chart.
      }
      point.focus({ preventScroll: true });
      event.preventDefault();
    } else if (event.target instanceof Element && event.target.closest("svg")) {
      pending = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  });
  // A finger that starts on a point drags the point; it must not scroll the page as well.
  host.addEventListener(
    "touchstart",
    (event) => {
      if (event.target instanceof Element && event.target.closest(".pt") && event.cancelable) event.preventDefault();
    },
    { passive: false },
  );
  host.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const at = toData(event);
    model.points[drag.index] = [tidy(clamp(snap(at.x), D.xMin, D.xMax)), tidy(clamp(snap(at.y), D.yMin, D.yMax))];
    draw();
  });
  const finish = (event) => {
    if (drag && drag.id === event.pointerId) {
      const p = model.points[drag.index];
      drag = null;
      if (event.type === "pointerup" && p) ctx.say(t.regMoved(fmt(p[0], 2), fmt(p[1], 2)));
    } else if (pending && pending.id === event.pointerId) {
      const still = Math.hypot(event.clientX - pending.x, event.clientY - pending.y) < 6;
      const at = toData(event);
      pending = null;
      if (event.type === "pointerup" && still && at.inside) addPoint(snap(at.x), snap(at.y));
    }
  };
  host.addEventListener("pointerup", finish);
  host.addEventListener("pointercancel", finish);

  host.addEventListener("keydown", (event) => {
    const point = event.target instanceof Element ? event.target.closest(".pt") : null;
    if (!point) return;
    const index = Number(point.dataset.index);
    const p = model.points[index];
    if (!p) return;
    const step = event.shiftKey ? 0.1 : 0.5;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[event.key]) {
      event.preventDefault();
      model.points[index] = [tidy(clamp(p[0] + moves[event.key][0], D.xMin, D.xMax)), tidy(clamp(p[1] + moves[event.key][1], D.yMin, D.yMax))];
      draw();
      ctx.say(t.regMoved(fmt(model.points[index][0], 2), fmt(model.points[index][1], 2)));
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      removePoint(index);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      ctx.say(pointLabel(p, index));
    }
  });

  const preset = select({
    id: "reg-preset",
    label: t.regPreset,
    options: REGRESSION_PRESET_IDS.map((id) => [id, t.regPresets[id]]),
    value: model.preset,
    onChange(id) {
      load(id);
      ctx.set({ data: id });
      draw();
      ctx.say(t.statsLoaded(t.regPresets[id]));
    },
  });
  const xInput = h("input", { type: "text", id: "reg-x", inputMode: "decimal", autocomplete: "off", maxLength: 12, attrs: { "aria-describedby": "reg-add-error" } });
  const yInput = h("input", { type: "text", id: "reg-y", inputMode: "decimal", autocomplete: "off", maxLength: 12, attrs: { "aria-describedby": "reg-add-error" } });
  const addError = h("p", { class: "error", id: "reg-add-error", attrs: { role: "status" }, hidden: true });
  const form = h("form", { class: "add-point", id: "reg-add", noValidate: true }, [
    h("div", { class: "field narrow" }, [h("label", { htmlFor: "reg-x", text: t.regX(D.xMin, D.xMax) }), xInput]),
    h("div", { class: "field narrow" }, [h("label", { htmlFor: "reg-y", text: t.regY(D.yMin, D.yMax) }), yInput]),
    h("button", { type: "submit", class: "btn", text: t.regAdd }),
  ]);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const x = parseCoordinate(xInput.value, D.xMin, D.xMax);
    const y = parseCoordinate(yInput.value, D.yMin, D.yMax);
    const bad = x === null ? xInput : y === null ? yInput : null;
    xInput.setAttribute("aria-invalid", String(x === null));
    yInput.setAttribute("aria-invalid", String(y === null));
    addError.hidden = !bad;
    if (bad) {
      addError.textContent = t.regBadCoordinate(bad.value.trim().slice(0, 20), bad === xInput ? "x" : "y", bad === xInput ? D.xMin : D.yMin, bad === xInput ? D.xMax : D.yMax);
      bad.focus();
      return;
    }
    if (addPoint(x, y)) {
      xInput.value = "";
      yInput.value = "";
    }
  });
  const residualBox = h("input", { type: "checkbox", id: "reg-residuals", checked: model.residuals });
  residualBox.addEventListener("change", () => {
    model.residuals = residualBox.checked;
    draw();
  });
  const removeLast = button(t.regRemoveLast, () => removePoint(model.points.length - 1));
  const reset = button(t.reset, () => {
    load(REGRESSION_PRESET_IDS[0]);
    ctx.set({ data: REGRESSION_PRESET_IDS[0] });
    preset.control.value = model.preset;
    model.residuals = true;
    residualBox.checked = true;
    addError.hidden = true;
    draw();
    ctx.say(t.resetDone);
  });

  const node = h("div", { class: "demo", id: "demo-regression" }, [
    h("div", { class: "controls" }, [preset.node, h("label", { class: "choice", htmlFor: "reg-residuals" }, [residualBox, h("span", { text: t.regShowResiduals })]), h("div", { class: "field" }, [removeLast, reset])]),
    form,
    addError,
    h("p", { class: "hint", id: "reg-help", text: t.regHelp }),
    out,
    message,
    h("figure", { class: "figure" }, [host, h("figcaption", { text: t.regCaption })]),
    summary,
    tables,
  ]);
  host.dataset.summary = "reg-summary";
  return { node, draw };
}
