// The timeline demo: a logarithmic clock from the first instants to today. A native slider picks
// the time; the readings come from thermal.js (pure) and the words from the content files.
import { button, canvas, dataTable, h, linear, measures, s, select, setOut, slider, tableDetails, tidy } from "./dom.js?v=e6bed3822c";
import { about, formatDuration, formatEnergy, formatLength, formatPower, formatScale, formatTemperature } from "./format.js?v=e6bed3822c";
import { EPOCHS, epochAt, getEpoch } from "./story.js?v=e6bed3822c";
import { ESTABLISHED_LOG_TIME, MIN_LOG_TIME, maxLogTime, stateAt } from "./thermal.js?v=e6bed3822c";

const STEP = 0.02;
const MAX_LOG_T = 32; // top of the temperature axis: 10³² K

/** The readings at a time as texts in the page's language. */
export function readings(logSeconds, lang, t) {
  const state = stateAt(logSeconds);
  const order = state.precision === "order";
  const isToday = state.scale === 1;
  const approx = (value) => (isToday ? value : about(value, lang));
  const time = formatDuration(state.seconds, lang, 2);
  if (!state.established) return { state, time, temperature: t.tlUnknown, energy: t.tlUnknown, scale: t.tlUnknown, radius: t.tlUnknown };
  return {
    state,
    time,
    temperature: approx(formatTemperature(state.temperature, lang, { order, digits: isToday ? 3 : 2 })),
    energy: approx(formatEnergy(state.energy, lang, { order })),
    scale: isToday ? formatScale(1, lang) : approx(formatScale(state.scale, lang, { order })),
    radius: approx(formatLength(state.radius, lang, { order })),
  };
}

export function buildTimelineDemo(ctx) {
  const { t, c, lang } = ctx;
  const maxLog = maxLogTime();
  const sliderMax = Math.ceil(maxLog / STEP) * STEP;
  const clamp = (value) => Math.min(maxLog, Math.max(MIN_LOG_TIME, value));
  const model = ctx.model("timeline", () => ({ logT: clamp(getEpoch(ctx.state.e).at) }));
  const epochName = (id) => c.epochs[id].name;

  const host = h("div", { class: "chart", id: "tl-chart", dataset: { summary: "tl-summary" } });
  const summary = h("p", { class: "chart-summary", id: "tl-summary" });
  const card = h("div", { class: "epoch-card", id: "tl-epoch", attrs: { role: "group", "aria-labelledby": "tl-epoch-name" } });
  const outputs = measures([
    ["time", t.tlTime, ""],
    ["temperature", t.tlTemperature, ""],
    ["energy", t.tlEnergy, ""],
    ["scale", t.tlScale, ""],
    ["radius", t.tlRadius, ""],
  ]);

  const valueText = (logT) => `${formatDuration(stateAt(logT).seconds, lang, 2)}: ${epochName(epochAt(logT).id)}`;
  const time = slider({
    id: "tl-time",
    label: t.tlSlider,
    min: MIN_LOG_TIME,
    max: Number(sliderMax.toFixed(2)),
    step: STEP,
    value: model.logT,
    format: (v) => formatDuration(stateAt(clamp(v)).seconds, lang, 2),
    onInput: (v) => {
      model.logT = clamp(v);
      ctx.set("timeline", { e: epochAt(model.logT).id });
      update();
    },
  });

  const jump = select({
    id: "tl-jump",
    label: t.tlJump,
    options: EPOCHS.map((e, i) => [e.id, `${i + 1}. ${epochName(e.id)}`]),
    value: epochAt(model.logT).id,
    onChange: (id) => goTo(id),
  });
  const earlier = button(t.tlEarlier, () => step(-1));
  earlier.id = "tl-earlier";
  const later = button(t.tlLater, () => step(1));
  later.id = "tl-later";

  function goTo(id, announce = true) {
    model.logT = clamp(getEpoch(id).at);
    ctx.set("timeline", { e: id });
    update();
    if (announce) ctx.say(`${epochName(id)}. ${c.epochs[id].when}.`);
  }

  function step(direction) {
    const index = EPOCHS.indexOf(epochAt(model.logT));
    // "Earlier" from the middle of an epoch first goes to that epoch's own stop.
    const here = clamp(EPOCHS[index].at);
    let target = index + direction;
    if (direction < 0 && model.logT > here + 1e-9) target = index;
    if (direction > 0 && model.logT < here - 1e-9) target = index;
    target = Math.min(EPOCHS.length - 1, Math.max(0, target));
    goTo(EPOCHS[target].id);
  }

  // The temperature curve is the same for every reading: computed once.
  let curve = null;
  const curvePoints = () => {
    if (!curve) {
      curve = [];
      for (let x = ESTABLISHED_LOG_TIME; x < maxLog; x += 0.25) curve.push([x, Math.log10(stateAt(x).temperature)]);
      curve.push([maxLog, Math.log10(stateAt(maxLog).temperature)]);
    }
    return curve;
  };

  function draw() {
    const { svg, width, height, id } = canvas(host, { height: (w) => Math.round(Math.min(300, Math.max(210, w * 0.42))), label: t.tlChartLabel, role: "img" });
    const left = 50;
    const right = width - 12;
    const top = 12;
    const bottom = height - 42;
    const sx = linear(MIN_LOG_TIME, maxLog, left, right);
    const sy = linear(0, MAX_LOG_T, bottom, top);
    const hatch = `tl-hatch-${id}`;
    svg.append(
      s("defs", {}, [
        s("pattern", { id: hatch, width: 8, height: 8, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, [s("line", { class: "hatch-line", x1: 0, y1: 0, x2: 0, y2: 8 })]),
      ]),
    );
    const zones = s("g", { "aria-hidden": "true" });
    const openEnd = EPOCHS.find((e) => e.status !== "open").from;
    const testedEnd = EPOCHS.find((e) => e.status === "observed").from;
    zones.append(
      s("rect", { class: "zone zone-open", x: left, y: top, width: sx(openEnd) - left, height: bottom - top }),
      s("rect", { x: left, y: top, width: sx(openEnd) - left, height: bottom - top, fill: `url(#${hatch})` }),
      s("rect", { class: "zone zone-tested", x: sx(openEnd), y: top, width: sx(testedEnd) - sx(openEnd), height: bottom - top }),
      s("rect", { class: "zone zone-observed", x: sx(testedEnd), y: top, width: right - sx(testedEnd), height: bottom - top }),
    );
    const axes = s("g", { class: "axes", "aria-hidden": "true" });
    for (const v of [0, 10, 20, 30]) {
      axes.append(s("line", { class: "grid", x1: left, x2: right, y1: sy(v), y2: sy(v) }));
      axes.append(s("text", { class: "tick", x: left - 6, y: sy(v) + 4, "text-anchor": "end", text: v === 0 ? "1 K" : `${formatPower(v)} K` }));
    }
    // On a narrow chart every other label is left out (and not the one next to the corner).
    const everyOther = width < 420;
    for (const v of [-40, -30, -20, -10, 0, 10]) {
      axes.append(s("line", { class: "axis", x1: sx(v), x2: sx(v), y1: bottom, y2: bottom + 4 }));
      if (everyOther && v % 20 === 0) continue;
      axes.append(s("text", { class: "tick", x: sx(v), y: bottom + 16, "text-anchor": "middle", text: v === 0 ? "1 s" : `${formatPower(v)} s` }));
    }
    axes.append(s("line", { class: "axis", x1: left, x2: right, y1: bottom, y2: bottom }), s("line", { class: "axis", x1: left, x2: left, y1: top, y2: bottom }));
    axes.append(s("text", { class: "axis-title", x: Math.round((left + right) / 2), y: height - 8, "text-anchor": "middle", text: t.tlAxisTime }));
    for (const e of EPOCHS) axes.append(s("line", { class: "stop", x1: sx(clamp(e.at)), x2: sx(clamp(e.at)), y1: bottom - 6, y2: bottom }));
    // Dashed where the curve is an extrapolation beyond tested physics, solid after that.
    const points = (list) => list.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ");
    const line = s("g", { "aria-hidden": "true" }, [
      s("polyline", { class: "curve extrapolated", points: points(curvePoints().filter(([x]) => x <= openEnd)) }),
      s("polyline", { class: "curve", points: points(curvePoints().filter(([x]) => x >= openEnd)) }),
    ]);
    const marker = s("g", { class: "tl-marker", "aria-hidden": "true" });
    const state = stateAt(model.logT);
    marker.append(s("line", { class: "marker-line", x1: sx(state.logSeconds), x2: sx(state.logSeconds), y1: top, y2: bottom }));
    if (state.established) marker.append(s("circle", { class: "marker-dot", cx: sx(state.logSeconds), cy: sy(Math.log10(state.temperature)), r: 6 }));
    svg.append(zones, axes, line, marker);
    svg.dataset.time = state.logSeconds.toFixed(3);
  }

  function update() {
    const e = epochAt(model.logT);
    const text = c.epochs[e.id];
    const r = readings(model.logT, lang, t);
    time.set(Math.round(model.logT / STEP) * STEP, r.time);
    time.input.setAttribute("aria-valuetext", valueText(model.logT));
    jump.control.value = e.id;
    setOut(outputs, "time", r.time);
    setOut(outputs, "temperature", r.temperature);
    setOut(outputs, "energy", r.energy);
    setOut(outputs, "scale", r.scale);
    setOut(outputs, "radius", r.radius);
    card.dataset.epoch = e.id;
    card.dataset.status = e.status;
    card.replaceChildren(
      h("p", { class: "epoch-head" }, [
        h("strong", { id: "tl-epoch-name", text: `${EPOCHS.indexOf(e) + 1}. ${text.name}`, dataset: { out: "epoch" } }),
        h("span", { class: `badge badge-${e.status}`, text: c.status[e.status].label, dataset: { out: "status" } }),
      ]),
      h("p", { class: "epoch-when", text: tidy(`${t.tlWhen}: ${text.when}`) }),
      h("p", { text: tidy(text.what) }),
      h("p", {}, [h("strong", { text: `${t.tlExists}: ` }), tidy(text.exists)]),
      h("p", { class: "hint", text: c.status[e.status].text }),
      ctx.sourceLine(e.sources),
    );
    summary.textContent = r.state.established ? t.tlSummary(r.time, text.name, r.temperature, r.scale) : t.tlSummaryOpen(r.time, text.name);
    earlier.disabled = model.logT <= MIN_LOG_TIME + 1e-9;
    later.disabled = model.logT >= maxLog - 1e-9;
    draw();
  }

  const table = () =>
    dataTable(
      {
        caption: t.tlTableCaption,
        head: [t.tlEpoch, t.tlWhen, t.tlTemperature, t.tlEnergy, t.tlScale, t.tlStatus],
        rows: EPOCHS.map((e, i) => {
          const r = readings(clamp(e.at), lang, t);
          return { dataset: { epoch: e.id }, cells: [`${i + 1}. ${epochName(e.id)}`, tidy(c.epochs[e.id].when), r.temperature, r.energy, r.scale, c.status[e.status].label] };
        }),
      },
      t.tlTableCaption,
    );

  const reset = button(t.reset, () => {
    goTo("today", false);
    ctx.say(t.resetDone);
  });
  reset.id = "tl-reset";

  const legend = h("ul", { class: "legend" }, ["open", "tested", "observed"].map((status) => h("li", {}, [h("span", { class: `swatch swatch-${status}`, attrs: { "aria-hidden": "true" } }), h("span", { text: c.status[status].label })])));

  const node = h("div", { class: "demo", id: "demo-timeline" }, [
    h("div", { class: "controls" }, [time.node, jump.node]),
    h("div", { class: "button-row" }, [earlier, later, reset]),
    h("figure", { class: "figure" }, [host, legend, h("figcaption", { text: t.tlCaption })]),
    summary,
    outputs,
    card,
    tableDetails(t.showTable, table()),
  ]);

  return {
    node,
    draw: update,
    sync() {
      model.logT = clamp(getEpoch(ctx.state.e).at);
      update();
    },
  };
}
