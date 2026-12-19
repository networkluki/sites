// The interactive demos: size, time and light, tidal stretch, the orbit around an unseen mass
// and Hawking radiation. Each builder gets a context from app.js and returns a DOM node. All
// numbers come from physics.js; all text goes in through textContent.
import { createLoop } from "./anim.js?v=4fe26551bd";
import { AGE_UNIVERSE_YEARS, AU, G_STANDARD, JULIAN_YEAR, M_SUN, R_EARTH, R_SUN, T_CMB, WATER_DENSITY } from "./constants.js?v=4fe26551bd";
import { MISSING, parseNumber } from "./format.js?v=4fe26551bd";
import {
  ECCENTRICITY_RANGE,
  evaporationTime,
  hawkingPower,
  hawkingTemperature,
  iscoRadius,
  keplerMassSolar,
  massForLifetime,
  massForTemperature,
  meanDensity,
  observedWavelength,
  orbitPosition,
  photonSphereRadius,
  redshiftFactor,
  schwarzschildRadius,
  solarMassesToKg,
  tidalAtHorizon,
  tidalDistance,
  timeDilation,
} from "./physics.js?v=4fe26551bd";
import {
  AXIS_RANGE_AU,
  BODY_HEIGHT,
  DISTANCE_RANGE,
  DISTANCE_SLIDER,
  GREEN_LIGHT,
  HAWKING_LOG_RANGE,
  HAWKING_PRESETS,
  LADDER,
  OBJECTS,
  ORBITS_AU,
  ORBIT_PRESETS,
  ORBIT_PRESET_IDS,
  PERIOD_RANGE_YEARS,
  SIZE_PRESETS,
  SIZE_RANGE_SOLAR,
  TIDAL_PRESETS,
} from "./presets.js?v=4fe26551bd";
import { button, el, figureBox, label, pathData, presetRow, rangeField, responsiveSvg, rich, scale, svg, table, textField } from "./ui.js?v=4fe26551bd";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** A <dl> of named outputs. Returns { node, set(id, text, value) } and keeps data-value for tests. */
function outputList(rows) {
  const cells = {};
  const node = el("dl", { className: "outputs", "aria-live": "off" }, rows.map(([id, name]) => {
    cells[id] = el("dd", { dataset: { out: id } });
    return el("div", {}, [el("dt", { rich: name }), cells[id]]);
  }));
  return {
    node,
    set(id, text, value = null) {
      cells[id].replaceChildren(...rich(text));
      if (value === null || !Number.isFinite(value)) delete cells[id].dataset.value;
      else cells[id].dataset.value = String(value);
    },
    blank() {
      for (const id of Object.keys(cells)) this.set(id, MISSING);
    },
  };
}

/** The reset button every demo ends its controls with. */
function resetRow(ctx, id, onReset) {
  return el("div", { className: "button-row" }, [button(ctx.t.reset, () => {
    onReset();
    ctx.say(ctx.t.resetDone);
  }, { className: "btn small reset", id: `${id}-reset` })]);
}

/** An error line under a field. Returns { node, show(text) }; an empty text hides it. */
function errorLine(id) {
  const node = el("p", { className: "error", id, role: "alert", hidden: true });
  return {
    node,
    show(text) {
      node.replaceChildren(...rich(text ?? ""));
      node.hidden = !text;
    },
  };
}

// --- Size ----------------------------------------------------------------------------------------

const LOG_SIZE = Object.freeze([Math.log10(SIZE_RANGE_SOLAR[0]), Math.log10(SIZE_RANGE_SOLAR[1])]);

/** Which comparison fits a horizon radius (m). Returned as [key, ...numbers] for the text module. */
export function sizeComparison(radius) {
  const diameter = 2 * radius;
  if (diameter < 1e-3) return ["tiny"];
  if (diameter < 0.05) return ["marble"];
  if (diameter < 1000) return ["room"];
  if (diameter < 100e3) return ["city"];
  if (radius < R_SUN) return ["earth", radius / R_EARTH];
  if (radius < ORBITS_AU.mercury * AU) return ["sun", radius / R_SUN, radius / AU];
  if (radius < ORBITS_AU.neptune * AU) return ["orbit", radius / AU];
  return ["neptune", radius / (ORBITS_AU.neptune * AU)];
}

export function buildSize(ctx) {
  const t = ctx.t.fig.size;
  const state = ctx.state;
  const hash = ctx.hash.m;
  if (typeof hash === "string") Object.assign(state, { preset: hash, massSolar: OBJECTS[hash].massSolar });
  else if (typeof hash === "number") Object.assign(state, { preset: null, massSolar: 10 ** hash });
  if (!(state.massSolar >= SIZE_RANGE_SOLAR[0] && state.massSolar <= SIZE_RANGE_SOLAR[1])) Object.assign(state, { preset: "sun", massSolar: 1 });
  state.invalid = false;

  const outputs = outputList([["rs", t.outRadius], ["diameter", t.outDiameter], ["photon", t.outPhoton], ["isco", t.outIsco], ["density", t.outDensity], ["temperature", t.outTemperature]]);
  const compare = el("p", { className: "compare", dataset: { out: "compare" } });
  const error = errorLine("size-error");
  const presets = presetRow({ label: t.presets, items: SIZE_PRESETS.map((id) => [id, ctx.t.objectsShort[id]]), onPick: (id) => {
    Object.assign(state, { preset: id, massSolar: OBJECTS[id].massSolar, invalid: false });
    field.input.value = ctx.fmt.plain(state.massSolar);
    paint(true);
  } });
  const slider = rangeField({ id: "size-slider", label: t.slider, min: LOG_SIZE[0], max: LOG_SIZE[1], step: 0.01, value: Math.log10(state.massSolar), show: (v) => ctx.fmt.solar(10 ** v), onInput: (v) => {
    Object.assign(state, { preset: null, massSolar: 10 ** clamp(v, LOG_SIZE[0], LOG_SIZE[1]), invalid: false });
    field.input.value = ctx.fmt.plain(state.massSolar);
    paint(false);
  } });
  const field = textField({ id: "size-mass", label: t.field, value: ctx.fmt.plain(state.massSolar), describedBy: "size-hint size-error", onInput: (text) => {
    const value = parseNumber(text, SIZE_RANGE_SOLAR[0], SIZE_RANGE_SOLAR[1]);
    if (value === null) {
      state.invalid = true;
    } else {
      Object.assign(state, { preset: null, massSolar: value, invalid: false });
    }
    paint(true);
  } });

  const drawing = responsiveSvg({
    max: 540,
    aspect: () => 400,
    draw(w, h) {
      const top = 16;
      const bottom = h - 14;
      const y = scale(-3.5, 16.5, bottom, top);
      const axisX = Math.round(w * (w < 400 ? 0.5 : 0.42));
      const nodes = [svg("line", { x1: axisX, y1: top, x2: axisX, y2: bottom, class: "axis" })];
      for (const item of LADDER) {
        const py = y(Math.log10(item.metres));
        nodes.push(svg("line", { x1: axisX, y1: py.toFixed(1), x2: axisX + 7, y2: py.toFixed(1), class: "axis" }), label(axisX + 12, py + 4, t.ladder[item.id], { className: "lbl small" }));
      }
      if (!state.invalid) {
        const rs = schwarzschildRadius(solarMassesToKg(state.massSolar));
        const py = y(clamp(Math.log10(rs), -3.5, 16.5));
        nodes.push(
          svg("path", { d: `M ${axisX - 2} ${py.toFixed(1)} l -11 -7 l 0 14 Z`, class: "marker hole-marker" }),
          svg("line", { x1: 6, y1: py.toFixed(1), x2: axisX - 12, y2: py.toFixed(1), class: "ref-line" }),
          label(6, py - 20 < top ? py + 16 : py - 20, t.markerTitle, { className: "lbl strong" }),
          label(6, py - 20 < top ? py + 30 : py - 6, ctx.fmt.len(rs), { className: w < 400 ? "lbl small" : "lbl" }),
        );
      }
      return nodes;
    },
  });
  const box = figureBox({ id: "size", title: t.figTitle, drawing, note: t.note, showText: ctx.t.table.show, hideText: ctx.t.table.hide, sources: ctx.refs("size") });
  box.setTable(() => el("div", {}, [
    table({
      caption: t.tableCaption,
      head: [t.colObject, t.colMass, t.outRadius, t.outDensity],
      rows: SIZE_PRESETS.map((id) => {
        const kg = solarMassesToKg(OBJECTS[id].massSolar);
        return { dataset: { row: id, rs: String(schwarzschildRadius(kg)) }, cells: [{ th: true, text: ctx.t.objects[id] }, `${OBJECTS[id].estimate ? `${ctx.t.about} ` : ""}${ctx.fmt.solar(OBJECTS[id].massSolar)}`, ctx.fmt.len(schwarzschildRadius(kg)), ctx.fmt.density(meanDensity(kg))] };
      }),
    }),
    table({ caption: t.ladderCaption, head: [t.colReference, t.colLength], rows: LADDER.map((item) => ({ dataset: { ladder: item.id }, cells: [{ th: true, text: t.ladder[item.id] }, ctx.fmt.trim(ctx.fmt.len(item.metres, 4))] })) }),
  ]));

  function paint(moveSlider) {
    presets.mark(state.invalid ? null : state.preset);
    field.input.setAttribute("aria-invalid", String(state.invalid));
    if (state.invalid) {
      error.show(t.errorMass(ctx.fmt.sci(SIZE_RANGE_SOLAR[0], 1), ctx.fmt.sci(SIZE_RANGE_SOLAR[1], 1)));
      outputs.blank();
      compare.textContent = "";
      box.setSummary(t.summaryInvalid);
      box.setLabel(t.labelInvalid);
      drawing.redraw();
      return;
    }
    error.show("");
    if (moveSlider) slider.set(Math.log10(state.massSolar), ctx.fmt.solar(state.massSolar));
    const kg = solarMassesToKg(state.massSolar);
    const rs = schwarzschildRadius(kg);
    const density = meanDensity(kg);
    const temperature = hawkingTemperature(kg);
    outputs.set("rs", ctx.fmt.len(rs), rs);
    outputs.set("diameter", ctx.fmt.len(2 * rs), 2 * rs);
    outputs.set("photon", ctx.fmt.len(photonSphereRadius(kg)), photonSphereRadius(kg));
    outputs.set("isco", ctx.fmt.len(iscoRadius(kg)), iscoRadius(kg));
    const ratio = density / WATER_DENSITY;
    outputs.set("density", `${ctx.fmt.density(density)} (${ratio >= 1 ? t.denser(ctx.fmt.qty(ratio, 2)) : t.thinner(ctx.fmt.qty(1 / ratio, 2))})`, density);
    outputs.set("temperature", `${ctx.fmt.qty(temperature)}\u00a0K`, temperature);
    const [key, ...numbers] = sizeComparison(rs);
    compare.textContent = t.compare[key](...numbers.map((n) => ctx.fmt.qty(n, 2)));
    compare.dataset.kind = key;
    const name = state.preset ? ctx.t.objects[state.preset] : ctx.fmt.solar(state.massSolar);
    box.setSummary(t.summary(name, ctx.fmt.len(rs)));
    box.setLabel(t.label(name, ctx.fmt.len(rs)));
    drawing.redraw();
    ctx.setHash("size", { m: state.preset ?? Math.log10(state.massSolar) });
  }

  const reset = resetRow(ctx, "size", () => {
    Object.assign(state, { preset: "sun", massSolar: 1, invalid: false });
    field.input.value = ctx.fmt.plain(state.massSolar);
    paint(true);
  });
  const controls = el("div", { className: "controls" }, [presets.node, slider.node, field.node, el("p", { className: "hint", id: "size-hint", text: t.fieldHint }), error.node, reset]);
  paint(true);
  return demoFrame(el("div", { className: "demo", id: "demo-size", dataset: { demo: "size" } }), t.title, [controls, outputs.node, compare, box.node]);
}

// --- Time and light ------------------------------------------------------------------------------

/** A coarse name for a wavelength in metres: the visible colours, and the bands on either side. */
export function lightBand(wavelength) {
  const nm = wavelength * 1e9;
  if (!(nm > 0)) return "none";
  if (nm < 380) return "ultraviolet";
  if (nm < 450) return "violet";
  if (nm < 495) return "blue";
  if (nm < 570) return "green";
  if (nm < 590) return "yellow";
  if (nm < 620) return "orange";
  if (nm < 750) return "red";
  if (nm < 1e6) return "infrared";
  if (nm < 1e9) return "microwave";
  return "radio";
}

export function buildTime(ctx) {
  const t = ctx.t.fig.time;
  const state = ctx.state;
  if (typeof ctx.hash.r === "number") state.x = ctx.hash.r;
  if (!(state.x >= DISTANCE_RANGE[0] && state.x <= DISTANCE_RANGE[1])) state.x = 2;
  state.invalid = false;

  const outputs = outputList([["factor", t.outFactor], ["hour", t.outHour], ["redshift", t.outRedshift], ["light", t.outLight]]);
  const explain = el("p", { className: "explain", dataset: { out: "explain" }, hidden: true });
  const error = errorLine("time-error");
  const sliderValue = () => clamp(state.x, DISTANCE_SLIDER[0], DISTANCE_SLIDER[1]);
  const slider = rangeField({ id: "time-slider", label: t.slider, min: DISTANCE_SLIDER[0], max: DISTANCE_SLIDER[1], step: 0.05, value: sliderValue(), show: (v) => `${ctx.fmt.plain(v)}\u00a0r_s`, onInput: (v) => {
    Object.assign(state, { x: clamp(v, DISTANCE_SLIDER[0], DISTANCE_SLIDER[1]), invalid: false });
    field.input.value = ctx.fmt.plain(state.x);
    paint(false);
  } });
  const field = textField({ id: "time-distance", label: t.field, value: ctx.fmt.plain(state.x), describedBy: "time-hint time-error", onInput: (text) => {
    const value = parseNumber(text, DISTANCE_RANGE[0], DISTANCE_RANGE[1]);
    if (value === null) state.invalid = true;
    else Object.assign(state, { x: value, invalid: false });
    paint(true);
  } });
  const presets = presetRow({ label: t.presets, items: [1.01, 1.5, 2, 3, 10].map((x) => [String(x), `${ctx.fmt.plain(x)}\u00a0r_s`]), onPick: (id) => {
    Object.assign(state, { x: Number(id), invalid: false });
    field.input.value = ctx.fmt.plain(state.x);
    paint(true);
  } });

  const drawing = responsiveSvg({
    aspect: (w) => Math.max(200, Math.min(290, w * 0.48)),
    draw(w, h) {
      const left = 44;
      const right = w - 14;
      const top = 30;
      const bottom = h - 40;
      const x = scale(0, 10, left, right);
      const y = scale(0, 1.05, bottom, top);
      const curve = [];
      for (let i = 0; i <= 120; i += 1) {
        const r = 1 + 9 * (i / 120) ** 2; // more points close to the horizon, where the curve is steep
        curve.push([x(r), y(i === 0 ? 0 : timeDilation(r))]);
      }
      const nodes = [
        svg("rect", { x: left, y: top, width: (x(1) - left).toFixed(1), height: bottom - top, class: "zone-in" }),
        svg("line", { x1: left, y1: bottom, x2: right, y2: bottom, class: "axis" }),
        svg("line", { x1: left, y1: top, x2: left, y2: bottom, class: "axis" }),
        ...[1, 2, 4, 6, 8, 10].flatMap((v) => [svg("line", { x1: x(v).toFixed(1), y1: bottom, x2: x(v).toFixed(1), y2: bottom + 5, class: "axis" }), label(x(v), bottom + 18, ctx.fmt.fixed(v, 0), { anchor: "middle", className: "lbl small" })]),
        ...[0, 0.5, 1].flatMap((v) => [svg("line", { x1: left - 5, y1: y(v).toFixed(1), x2: left, y2: y(v).toFixed(1), class: "axis" }), label(left - 8, y(v) + 4, ctx.fmt.fixed(v, 1), { anchor: "end", className: "lbl small" })]),
        svg("line", { x1: left, y1: y(1).toFixed(1), x2: right, y2: y(1).toFixed(1), class: "ref-line" }),
        label(right, y(1) - 6, t.farAway, { anchor: "end", className: "lbl small" }),
        svg("path", { d: pathData(curve), class: "curve c1" }),
        label(left, 14, t.yAxis, { className: "lbl small" }),
        label((left + right) / 2, h - 6, t.xAxis, { anchor: "middle", className: "lbl small" }),
      ];
      if (!state.invalid && state.x <= 10) {
        const outside = state.x > 1;
        const px = x(state.x);
        const py = y(outside ? timeDilation(state.x) : 0);
        nodes.push(svg("line", { x1: px.toFixed(1), y1: top, x2: px.toFixed(1), y2: bottom, class: "ref-line" }), outside ? svg("circle", { cx: px.toFixed(1), cy: py.toFixed(1), r: 6, class: "dot c2" }) : svg("path", { d: `M ${px - 6} ${bottom - 6} L ${px + 6} ${bottom + 6} M ${px - 6} ${bottom + 6} L ${px + 6} ${bottom - 6}`, class: "cross" }));
      }
      return nodes;
    },
  });
  const box = figureBox({ id: "time", title: t.figTitle, drawing, showText: ctx.t.table.show, hideText: ctx.t.table.hide, sources: ctx.refs("time") });
  box.setTable(() => table({
    caption: t.tableCaption,
    head: [t.colDistance, t.outFactor, t.outRedshift],
    rows: [1.01, 1.1, 1.5, 2, 3, 5, 10, 100].map((r) => ({ dataset: { r: String(r), factor: String(timeDilation(r)) }, cells: [{ th: true, text: `${ctx.fmt.plain(r)}\u00a0r_s` }, ctx.fmt.fixed(timeDilation(r), 3), ctx.fmt.fixed(redshiftFactor(r), 3)] })),
  }));

  function paint(moveSlider) {
    field.input.setAttribute("aria-invalid", String(state.invalid));
    presets.mark(state.invalid ? null : String(state.x));
    if (state.invalid) {
      error.show(t.errorDistance(ctx.fmt.sig(DISTANCE_RANGE[0], 1), ctx.fmt.qty(DISTANCE_RANGE[1], 1)));
      outputs.blank();
      outputs.node.hidden = false;
      explain.hidden = true;
      box.setSummary(t.summaryInvalid);
      box.setLabel(t.labelInvalid);
      drawing.redraw();
      return;
    }
    error.show("");
    const position = `${ctx.fmt.plain(state.x)}\u00a0r_s`;
    if (moveSlider) slider.set(sliderValue(), position);
    let factor = null;
    try {
      factor = timeDilation(state.x);
    } catch (problem) {
      // At or inside the horizon there is no hovering clock: explain instead of showing a number.
      const where = problem && problem.code === "atHorizon" ? "horizon" : "inside";
      outputs.node.hidden = true;
      explain.hidden = false;
      explain.dataset.state = where;
      explain.replaceChildren(...rich(t.explain[where]));
      box.setSummary(t.summaryInside(position));
      box.setLabel(t.labelInside(position));
    }
    if (factor !== null) {
      outputs.node.hidden = false;
      explain.hidden = true;
      delete explain.dataset.state;
      const z = redshiftFactor(state.x);
      const arriving = observedWavelength(GREEN_LIGHT, state.x);
      outputs.set("factor", ctx.fmt.fixed(factor, factor < 0.1 ? 4 : 3), factor);
      outputs.set("hour", t.hour(ctx.fmt.dur(3600 * factor)), 3600 * factor);
      outputs.set("redshift", ctx.fmt.fixed(z, z > 100 ? 0 : 3), z);
      outputs.set("light", t.light(ctx.fmt.wavelength(arriving), t.bands[lightBand(arriving)]), arriving);
      box.setSummary(t.summary(position, ctx.fmt.fixed(factor, 3), ctx.fmt.fixed(z, 3)));
      box.setLabel(t.label(position, ctx.fmt.fixed(factor, 3)));
    }
    drawing.redraw();
    ctx.setHash("time", { r: state.x });
  }

  const reset = resetRow(ctx, "time", () => {
    Object.assign(state, { x: 2, invalid: false });
    field.input.value = ctx.fmt.plain(state.x);
    paint(true);
  });
  const controls = el("div", { className: "controls" }, [presets.node, slider.node, field.node, el("p", { className: "hint", id: "time-hint", text: t.fieldHint }), error.node, reset]);
  paint(true);
  return demoFrame(el("div", { className: "demo", id: "demo-time", dataset: { demo: "time" } }), t.title, [controls, outputs.node, explain, box.node]);
}

// --- Tidal stretch -------------------------------------------------------------------------------

/** "lethal" above ten times Earth's gravity across the body, "gentle" below a hundredth of it. */
export function tidalVerdict(stretchInG) {
  if (stretchInG >= 10) return "lethal";
  if (stretchInG <= 0.01) return "gentle";
  return "between";
}

export function buildTidal(ctx) {
  const t = ctx.t.fig.tidal;
  const state = ctx.state;
  if (typeof ctx.hash.t === "string") state.preset = ctx.hash.t;
  if (!TIDAL_PRESETS.includes(state.preset)) state.preset = "sun";
  const numbers = (id) => {
    const kg = solarMassesToKg(OBJECTS[id].massSolar);
    const rs = schwarzschildRadius(kg);
    const stretch = tidalAtHorizon(kg, BODY_HEIGHT);
    const oneG = tidalDistance(kg, BODY_HEIGHT, G_STANDARD);
    return { kg, rs, stretch, inG: stretch / G_STANDARD, oneG, oneGInRs: oneG / rs };
  };
  const outputs = outputList([["mass", t.outMass], ["stretch", t.outStretch], ["oneG", t.outOneG]]);
  const verdict = el("p", { className: "compare", dataset: { out: "verdict" } });
  const presets = presetRow({ label: t.presets, items: TIDAL_PRESETS.map((id) => [id, ctx.t.objectsShort[id]]), onPick: (id) => {
    state.preset = id;
    paint();
  } });
  const LOG = [-13, 10];
  const drawing = responsiveSvg({
    aspect: () => TIDAL_PRESETS.length * 40 + 58,
    draw(w, h) {
      const left = 10;
      const right = w - 12;
      const x = scale(LOG[0], LOG[1], left, right);
      const axisY = h - 42;
      const nodes = [];
      TIDAL_PRESETS.forEach((id, i) => {
        const top = 2 + i * 40;
        const n = numbers(id);
        const end = x(clamp(Math.log10(n.inG), LOG[0], LOG[1]));
        const selected = id === state.preset;
        nodes.push(
          label(left, top + 13, `${selected ? "▶ " : ""}${ctx.t.objectsShort[id]}: ${ctx.fmt.qty(n.inG, 2)}\u00a0g`, { className: selected ? "lbl strong" : "lbl" }),
          svg("rect", { x: left, y: top + 19, width: Math.max(2, end - left).toFixed(1), height: 11, class: `bar ${n.inG >= 1 ? "c2" : "c1"}${selected ? " selected" : ""}`, "data-bar": id }),
        );
      });
      // The 1 g mark is drawn across each bar only, so that it never runs through a label.
      TIDAL_PRESETS.forEach((id, i) => nodes.push(svg("line", { x1: x(0).toFixed(1), y1: 2 + i * 40 + 16, x2: x(0).toFixed(1), y2: 2 + i * 40 + 33, class: "one-g" })));
      nodes.push(svg("line", { x1: left, y1: axisY, x2: right, y2: axisY, class: "axis" }));
      for (const v of [-12, -8, -4, 0, 4, 8]) nodes.push(svg("line", { x1: x(v).toFixed(1), y1: axisY, x2: x(v).toFixed(1), y2: axisY + 5, class: "axis" }), label(x(v), axisY + 18, v === 0 ? `1\u00a0g` : ctx.fmt.sci(10 ** v, 1), { anchor: "middle", className: "lbl small" }));
      nodes.push(label(right, h - 5, t.axis, { anchor: "end", className: "lbl small" }));
      return nodes;
    },
  });
  const box = figureBox({ id: "tidal", title: t.figTitle, drawing, note: t.note, showText: ctx.t.table.show, hideText: ctx.t.table.hide, sources: ctx.refs("tidal") });
  box.setTable(() => table({
    caption: t.tableCaption,
    head: [t.colObject, t.outMass, t.colRadius, t.colStretch, t.colInG, t.outOneG],
    rows: TIDAL_PRESETS.map((id) => {
      const n = numbers(id);
      return { dataset: { row: id, stretch: String(n.stretch) }, cells: [{ th: true, text: ctx.t.objects[id] }, ctx.fmt.solar(OBJECTS[id].massSolar), ctx.fmt.len(n.rs), `${ctx.fmt.qty(n.stretch)}\u00a0m/s²`, `${ctx.fmt.qty(n.inG)}\u00a0g`, n.oneGInRs > 1 ? `${ctx.fmt.len(n.oneG)} (${ctx.fmt.qty(n.oneGInRs, 2)}\u00a0r_s)` : t.insideOnly] };
    }),
  }));
  function paint() {
    presets.mark(state.preset);
    const n = numbers(state.preset);
    outputs.set("mass", ctx.fmt.solar(OBJECTS[state.preset].massSolar), OBJECTS[state.preset].massSolar);
    outputs.set("stretch", `${ctx.fmt.qty(n.stretch)}\u00a0m/s² = ${ctx.fmt.qty(n.inG)}\u00a0g`, n.inG);
    outputs.set("oneG", n.oneGInRs > 1 ? t.oneGAt(ctx.fmt.len(n.oneG), ctx.fmt.qty(n.oneGInRs, 2)) : t.insideOnly, n.oneGInRs);
    const kind = tidalVerdict(n.inG);
    verdict.textContent = t.verdict[kind];
    verdict.dataset.kind = kind;
    box.setSummary(t.summary(ctx.t.objects[state.preset], ctx.fmt.qty(n.inG)));
    box.setLabel(t.label(ctx.t.objects[state.preset], ctx.fmt.qty(n.inG)));
    drawing.redraw();
    ctx.setHash("falling", { t: state.preset });
  }
  paint();
  const reset = resetRow(ctx, "tidal", () => {
    state.preset = "sun";
    paint();
  });
  return demoFrame(el("div", { className: "demo", id: "demo-tidal", dataset: { demo: "tidal" } }), t.title, [el("div", { className: "controls" }, [presets.node, reset]), outputs.node, verdict, box.node]);
}

// --- Orbit around an unseen mass -----------------------------------------------------------------

const ORBIT_SECONDS = 8; // one animated lap

export function buildOrbit(ctx) {
  const t = ctx.t.fig.orbit;
  const state = ctx.state;
  const h = ctx.hash;
  const usePreset = (id) => Object.assign(state, { preset: id, period: ORBIT_PRESETS[id].period, axis: ORBIT_PRESETS[id].axis, eccentricity: ORBIT_PRESETS[id].eccentricity });
  if (typeof h.o === "string") usePreset(h.o);
  else if ([h.p, h.a, h.e].some((value) => typeof value === "number")) {
    if (typeof state.period !== "number") usePreset("s2");
    state.preset = null;
    if (typeof h.p === "number") state.period = h.p;
    if (typeof h.a === "number") state.axis = h.a;
    if (typeof h.e === "number") state.eccentricity = h.e;
  }
  if (typeof state.period !== "number" || typeof state.axis !== "number" || typeof state.eccentricity !== "number") usePreset("s2");
  if (typeof state.phase !== "number") state.phase = 0.3;
  state.invalidPeriod = false;
  state.invalidAxis = false;

  const outputs = outputList([["mass", t.outMass], ["kg", t.outKg], ["near", t.outNear], ["far", t.outFar]]);
  const errorPeriod = errorLine("orbit-period-error");
  const errorAxis = errorLine("orbit-axis-error");
  const status = el("p", { className: "hint", dataset: { out: "motion" } });
  const demo = el("div", { className: "demo", id: "demo-orbit", dataset: { demo: "orbit", running: "false" } });

  const presets = presetRow({ label: t.presets, items: ORBIT_PRESET_IDS.map((id) => [id, t.presetNames[id]]), onPick: (id) => {
    usePreset(id);
    Object.assign(state, { invalidPeriod: false, invalidAxis: false });
    periodField.input.value = ctx.fmt.plain(state.period);
    axisField.input.value = ctx.fmt.plain(state.axis);
    eccentricity.set(state.eccentricity);
    paint();
  } });
  const periodField = textField({ id: "orbit-period", label: t.period, value: ctx.fmt.plain(state.period), describedBy: "orbit-period-error", onInput: (text) => {
    const value = parseNumber(text, PERIOD_RANGE_YEARS[0], PERIOD_RANGE_YEARS[1]);
    state.invalidPeriod = value === null;
    if (value !== null) Object.assign(state, { period: value, preset: null });
    paint();
  } });
  const axisField = textField({ id: "orbit-axis", label: t.axis, value: ctx.fmt.plain(state.axis), describedBy: "orbit-axis-error", onInput: (text) => {
    const value = parseNumber(text, AXIS_RANGE_AU[0], AXIS_RANGE_AU[1]);
    state.invalidAxis = value === null;
    if (value !== null) Object.assign(state, { axis: value, preset: null });
    paint();
  } });
  const eccentricity = rangeField({ id: "orbit-eccentricity", label: t.eccentricity, min: ECCENTRICITY_RANGE[0], max: ECCENTRICITY_RANGE[1], step: 0.01, value: state.eccentricity, show: (v) => ctx.fmt.fixed(v, 2), onInput: (v) => {
    Object.assign(state, { eccentricity: clamp(v, ECCENTRICITY_RANGE[0], ECCENTRICITY_RANGE[1]), preset: null });
    paint();
  } });
  const phase = rangeField({ id: "orbit-phase", label: t.phase, min: 0, max: 1, step: 0.005, value: state.phase, show: (v) => ctx.fmt.pct(v), onInput: (v) => {
    loop.stop();
    state.phase = clamp(v, 0, 1);
    drawing.redraw();
  } });

  const drawing = responsiveSvg({
    aspect: (w) => Math.round(Math.min((w - 40) / 2, 130) * 2 * Math.sqrt(1 - state.eccentricity ** 2)) + 40,
    draw(w, hgt) {
      const e = state.eccentricity;
      const s = Math.min((w - 40) / 2, 130); // pixels per semi-major axis
      const b = Math.sqrt(1 - e * e);
      const cx = w / 2; // centre of the ellipse
      const cy = hgt / 2;
      const focus = [cx + e * s, cy];
      const p = orbitPosition(state.phase, e);
      const star = [focus[0] + p.x * s, focus[1] - p.y * s];
      return [
        svg("ellipse", { cx: cx.toFixed(1), cy: cy.toFixed(1), rx: s.toFixed(1), ry: Math.max(1, b * s).toFixed(1), class: "orbit-path" }),
        svg("line", { x1: (cx - s).toFixed(1), y1: cy.toFixed(1), x2: cx.toFixed(1), y2: cy.toFixed(1), class: "ref-line" }),
        label(cx - s / 2, cy - 6, "a", { anchor: "middle", className: "lbl strong" }),
        svg("circle", { cx: focus[0].toFixed(1), cy: focus[1].toFixed(1), r: 9, class: "ring photon" }),
        svg("circle", { cx: focus[0].toFixed(1), cy: focus[1].toFixed(1), r: 4, class: "hole" }),
        svg("circle", { cx: star[0].toFixed(1), cy: star[1].toFixed(1), r: 6, class: "dot c2", "data-star": "", "data-x": p.x.toFixed(4), "data-y": p.y.toFixed(4) }),
      ];
    },
  });

  let last = null;
  const loop = createLoop((now) => {
    if (last !== null) state.phase = (state.phase + Math.min(0.1, (now - last) / 1000 / ORBIT_SECONDS)) % 1;
    last = now;
    phase.set(Math.round(state.phase * 200) / 200);
    drawing.redraw();
    return true;
  }, (reason) => {
    last = null;
    demo.dataset.running = "false";
    play.textContent = t.play;
    play.setAttribute("aria-pressed", "false");
    if (reason === "hidden") status.textContent = t.pausedHidden;
  });
  const play = button(t.play, () => {
    if (loop.running) {
      loop.stop();
      return;
    }
    if (ctx.reducedMotion()) return;
    status.textContent = "";
    loop.start();
    if (loop.running) {
      demo.dataset.running = "true";
      play.textContent = t.pause;
      play.setAttribute("aria-pressed", "true");
    }
  }, { id: "orbit-play", "aria-pressed": "false" });
  const applyMotionPreference = () => {
    const reduced = ctx.reducedMotion();
    if (reduced) loop.stop();
    play.hidden = reduced;
    status.textContent = reduced ? t.reduced : "";
  };
  ctx.onMotionChange(applyMotionPreference);
  // The lap stops when the drawing leaves the screen; it does not restart by itself.
  if (typeof IntersectionObserver === "function") {
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((entry) => !entry.isIntersecting)) loop.stop();
    });
    watcher.observe(drawing.holder);
    ctx.onCleanup(() => watcher.disconnect());
  }
  ctx.onCleanup(() => loop.stop());

  const box = figureBox({ id: "orbit", title: t.figTitle, drawing, note: t.drawingNote, showText: ctx.t.table.show, hideText: ctx.t.table.hide, sources: ctx.refs("orbit"), extra: [el("div", { className: "button-row" }, [play]), phase.node, status] });
  box.setTable(() => table({
    caption: t.tableCaption,
    head: [t.colOrbit, t.period, t.axis, t.outMass],
    rows: ORBIT_PRESET_IDS.map((id) => {
      const preset = ORBIT_PRESETS[id];
      const mass = keplerMassSolar(preset.period, preset.axis);
      return { dataset: { row: id, mass: String(mass) }, cells: [{ th: true, text: t.presetNames[id] }, ctx.fmt.trim(ctx.fmt.sig(preset.period, 4)), ctx.fmt.trim(ctx.fmt.sig(preset.axis, 4)), ctx.fmt.solar(mass)] };
    }),
  }));

  function paint() {
    presets.mark(state.invalidPeriod || state.invalidAxis ? null : state.preset);
    periodField.input.setAttribute("aria-invalid", String(state.invalidPeriod));
    axisField.input.setAttribute("aria-invalid", String(state.invalidAxis));
    errorPeriod.show(state.invalidPeriod ? t.errorPeriod(ctx.fmt.sig(PERIOD_RANGE_YEARS[0], 1), ctx.fmt.qty(PERIOD_RANGE_YEARS[1], 1)) : "");
    errorAxis.show(state.invalidAxis ? t.errorAxis(ctx.fmt.sig(AXIS_RANGE_AU[0], 1), ctx.fmt.qty(AXIS_RANGE_AU[1], 1)) : "");
    if (state.invalidPeriod || state.invalidAxis) {
      outputs.blank();
      box.setSummary(t.summaryInvalid);
      box.setLabel(t.labelInvalid);
      return;
    }
    const mass = keplerMassSolar(state.period, state.axis);
    outputs.set("mass", ctx.fmt.solar(mass), mass);
    outputs.set("kg", `${ctx.fmt.sci(mass * M_SUN, 3)}\u00a0kg`, mass * M_SUN);
    outputs.set("near", `${ctx.fmt.qty(state.axis * (1 - state.eccentricity))}\u00a0AU`, state.axis * (1 - state.eccentricity));
    outputs.set("far", `${ctx.fmt.qty(state.axis * (1 + state.eccentricity))}\u00a0AU`, state.axis * (1 + state.eccentricity));
    box.setSummary(t.summary(ctx.fmt.trim(ctx.fmt.sig(state.period, 4)), ctx.fmt.trim(ctx.fmt.sig(state.axis, 4)), ctx.fmt.solar(mass)));
    box.setLabel(t.label(ctx.fmt.fixed(state.eccentricity, 2), ctx.fmt.solar(mass)));
    drawing.redraw();
    ctx.setHash("evidence", state.preset ? { o: state.preset, p: null, a: null, e: null } : { o: null, p: state.period, a: state.axis, e: state.eccentricity });
  }

  const reset = resetRow(ctx, "orbit", () => {
    loop.stop();
    usePreset("s2");
    Object.assign(state, { invalidPeriod: false, invalidAxis: false, phase: 0.3 });
    periodField.input.value = ctx.fmt.plain(state.period);
    axisField.input.value = ctx.fmt.plain(state.axis);
    eccentricity.set(state.eccentricity);
    phase.set(state.phase);
    status.textContent = ctx.reducedMotion() ? t.reduced : "";
    paint();
  });
  const controls = el("div", { className: "controls" }, [presets.node, el("div", { className: "field-pair" }, [periodField.node, axisField.node]), errorPeriod.node, errorAxis.node, eccentricity.node, el("p", { className: "hint", text: t.eccentricityHint }), reset]);
  paint();
  applyMotionPreference();
  return demoFrame(demo, t.title, [controls, outputs.node, box.node]);
}

/** The frame of a demo: its heading, then the controls, the numbers and the drawing. */
function demoFrame(node, title, children) {
  node.replaceChildren(el("h3", { className: "demo-title", text: title }), ...children);
  return node;
}

// --- Hawking radiation -----------------------------------------------------------------------------

export function buildHawking(ctx) {
  const t = ctx.t.fig.hawking;
  const state = ctx.state;
  if (typeof ctx.hash.h === "number") Object.assign(state, { log: ctx.hash.h, preset: null });
  if (!(state.log >= HAWKING_LOG_RANGE[0] && state.log <= HAWKING_LOG_RANGE[1])) Object.assign(state, { log: Math.log10(M_SUN), preset: "sun" });
  const ageSeconds = AGE_UNIVERSE_YEARS * JULIAN_YEAR;
  const special = { ageMass: massForLifetime(ageSeconds), cmbMass: massForTemperature(T_CMB) };
  const presetMass = (id) => (Object.hasOwn(special, id) ? special[id] : solarMassesToKg(OBJECTS[id].massSolar));
  const presetIds = ["ageMass", "cmbMass", ...HAWKING_PRESETS];
  const outputs = outputList([["mass", t.outMass], ["temperature", t.outTemperature], ["balance", t.outBalance], ["lifetime", t.outLifetime], ["power", t.outPower]]);
  const presets = presetRow({ label: t.presets, items: presetIds.map((id) => [id, Object.hasOwn(special, id) ? t.special[id] : ctx.t.objectsShort[id]]), onPick: (id) => {
    Object.assign(state, { preset: id, log: Math.log10(presetMass(id)) });
    paint(true);
  } });
  const slider = rangeField({ id: "hawking-slider", label: t.slider, min: HAWKING_LOG_RANGE[0], max: HAWKING_LOG_RANGE[1], step: 0.1, value: state.log, show: (v) => `${ctx.fmt.sci(10 ** v, 2)}\u00a0kg`, onInput: (v) => {
    Object.assign(state, { preset: null, log: clamp(v, HAWKING_LOG_RANGE[0], HAWKING_LOG_RANGE[1]) });
    paint(false);
  } });
  const lifetimeYears = (kg) => evaporationTime(kg) / JULIAN_YEAR;
  const drawing = responsiveSvg({
    aspect: (w) => Math.max(210, Math.min(300, w * 0.5)),
    draw(w, h) {
      const left = 46;
      const right = w - 14;
      const top = 30;
      const bottom = h - 40;
      const x = scale(HAWKING_LOG_RANGE[0], HAWKING_LOG_RANGE[1], left, right);
      const y = scale(0, 100, bottom, top);
      const line = HAWKING_LOG_RANGE.map((log) => [x(log), y(Math.log10(lifetimeYears(10 ** log)))]);
      const ageY = y(Math.log10(AGE_UNIVERSE_YEARS));
      const kg = 10 ** state.log;
      return [
        svg("line", { x1: left, y1: bottom, x2: right, y2: bottom, class: "axis" }),
        svg("line", { x1: left, y1: top, x2: left, y2: bottom, class: "axis" }),
        ...[10, 20, 30, 40].flatMap((v) => [svg("line", { x1: x(v).toFixed(1), y1: bottom, x2: x(v).toFixed(1), y2: bottom + 5, class: "axis" }), label(x(v), bottom + 18, ctx.fmt.sci(10 ** v, 1), { anchor: "middle", className: "lbl small" })]),
        ...[0, 20, 40, 60, 80, 100].flatMap((v) => [svg("line", { x1: left - 5, y1: y(v).toFixed(1), x2: left, y2: y(v).toFixed(1), class: "axis" }), label(left - 8, y(v) + 4, v === 0 ? "1" : ctx.fmt.sci(10 ** v, 1), { anchor: "end", className: "lbl small" })]),
        svg("line", { x1: left, y1: ageY.toFixed(1), x2: right, y2: ageY.toFixed(1), class: "ref-line" }),
        label(right, ageY - 6, t.ageLine, { anchor: "end", className: "lbl small" }),
        svg("path", { d: pathData(line), class: "curve c1" }),
        svg("line", { x1: x(state.log).toFixed(1), y1: top, x2: x(state.log).toFixed(1), y2: bottom, class: "ref-line" }),
        svg("circle", { cx: x(state.log).toFixed(1), cy: y(Math.log10(lifetimeYears(kg))).toFixed(1), r: 6, class: "dot c2" }),
        label(left, 14, t.yAxis, { className: "lbl small" }),
        label((left + right) / 2, h - 6, t.xAxis, { anchor: "middle", className: "lbl small" }),
      ];
    },
  });
  const box = figureBox({ id: "hawking", title: t.figTitle, drawing, note: t.note, showText: ctx.t.table.show, hideText: ctx.t.table.hide, sources: ctx.refs("hawking") });
  box.setTable(() => table({
    caption: t.tableCaption,
    head: [t.colObject, t.outMass, t.outTemperature, t.outLifetime],
    rows: presetIds.map((id) => {
      const kg = presetMass(id);
      return { dataset: { row: id, temperature: String(hawkingTemperature(kg)), lifetime: String(lifetimeYears(kg)) }, cells: [{ th: true, text: Object.hasOwn(special, id) ? t.special[id] : ctx.t.objects[id] }, `${ctx.fmt.sci(kg, 3)}\u00a0kg`, `${ctx.fmt.qty(hawkingTemperature(kg))}\u00a0K`, `${ctx.fmt.qty(lifetimeYears(kg))}\u00a0${t.years}`] };
    }),
  }));
  function paint(moveSlider) {
    presets.mark(state.preset);
    const kg = state.preset ? presetMass(state.preset) : 10 ** state.log;
    if (moveSlider) slider.set(state.log, `${ctx.fmt.sci(kg, 2)}\u00a0kg`);
    const temperature = hawkingTemperature(kg);
    const years = lifetimeYears(kg);
    const power = hawkingPower(kg);
    outputs.set("mass", `${ctx.fmt.sci(kg, 3)}\u00a0kg (${ctx.fmt.solar(kg / M_SUN)})`, kg);
    outputs.set("temperature", `${ctx.fmt.qty(temperature)}\u00a0K`, temperature);
    const balance = Math.abs(temperature / T_CMB - 1) < 1e-9 ? "even" : temperature < T_CMB ? "colder" : "warmer";
    outputs.set("balance", t.balance[balance]);
    outputs.node.querySelector('[data-out="balance"]').dataset.kind = balance;
    outputs.set("lifetime", `${ctx.fmt.qty(years)}\u00a0${t.years} (${t.ages(ctx.fmt.qty(years / AGE_UNIVERSE_YEARS, 2))})`, years);
    outputs.set("power", `${ctx.fmt.qty(power)}\u00a0W`, power);
    box.setSummary(t.summary(ctx.fmt.sci(kg, 2), ctx.fmt.qty(temperature), ctx.fmt.qty(years)));
    box.setLabel(t.label(ctx.fmt.sci(kg, 2), ctx.fmt.qty(years)));
    drawing.redraw();
    ctx.setHash("hawking", { h: Math.round(state.log * 10) / 10 });
  }
  paint(true);
  const reset = resetRow(ctx, "hawking", () => {
    Object.assign(state, { log: Math.log10(M_SUN), preset: "sun" });
    paint(true);
  });
  return demoFrame(el("div", { className: "demo", id: "demo-hawking", dataset: { demo: "hawking" } }), t.title, [el("div", { className: "controls" }, [presets.node, slider.node, reset]), outputs.node, box.node]);
}
