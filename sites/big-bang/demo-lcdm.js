// The age calculator: a flat ΛCDM universe with a chosen Hubble constant and matter density.
// Everything typed is validated by cosmology.js before any number is computed; invalid input gives
// a message and dashes, never NaN.
import { LIMITS, PRESETS, ageAt, getPreset, makeModel, summarise, validateInputs } from "./cosmology.js?v=e6bed3822c";
import { formatInput } from "./demo-expansion.js?v=e6bed3822c";
import { button, canvas, dataTable, h, linear, measures, s, select, setOut, tableDetails, tidy } from "./dom.js?v=e6bed3822c";
import { DASH, formatNumber, formatSci, formatSig, withUnit } from "./format.js?v=e6bed3822c";

const FIELDS = ["h0", "omegaM", "z"];
const HASH_KEY = { h0: "h0", omegaM: "om", z: "z" };
const DECIMALS = { h0: 2, omegaM: 4, z: 3 };
const TABLE_REDSHIFTS = [0, 0.5, 1, 2, 3, 6, 10, 1100];
const MAX_CHART_SCALE = 1.5;
const CURVE_POINTS = 60;

export function buildLcdmDemo(ctx) {
  const { t, lang } = ctx;
  const host = h("div", { class: "chart", id: "lc-chart", dataset: { summary: "lc-summary" } });
  const summary = h("p", { class: "chart-summary", id: "lc-summary", attrs: { role: "status" } });
  const tableHost = h("div", { id: "lc-table" });
  let result = null; // { model, z, values } when the input is valid

  const labels = { h0: t.lcH0, omegaM: t.lcOmegaM, z: t.lcZ };
  const hints = {
    h0: t.lcRange(formatNumber(LIMITS.h0.min, lang), formatNumber(LIMITS.h0.max, lang)),
    omegaM: t.lcRange(formatNumber(LIMITS.omegaM.min, lang, 2), formatNumber(LIMITS.omegaM.max, lang)),
    z: t.lcRange(formatNumber(LIMITS.z.min, lang), formatNumber(LIMITS.z.max, lang)),
  };
  const inputs = {};
  const errors = {};
  const fields = FIELDS.map((field) => {
    const id = `lc-${field}`;
    inputs[field] = h("input", { type: "text", id, inputMode: "decimal", autocomplete: "off", spellcheck: false, maxLength: 12, value: formatInput(ctx.state[HASH_KEY[field]], lang), attrs: { "aria-describedby": `${id}-hint ${id}-error` } });
    errors[field] = h("p", { class: "error", id: `${id}-error`, hidden: true });
    inputs[field].addEventListener("input", () => {
      preset.control.value = matchingPreset();
      update();
    });
    return h("div", { class: "field" }, [h("label", { htmlFor: id, text: labels[field] }), inputs[field], h("p", { class: "hint", id: `${id}-hint`, text: tidy(hints[field]) }), errors[field]]);
  });

  const radiation = h("input", { type: "checkbox", id: "lc-radiation", checked: ctx.state.rad === 1 });
  radiation.addEventListener("change", () => {
    preset.control.value = matchingPreset();
    update();
  });

  function matchingPreset() {
    const now = validateInputs(read());
    if (!now.ok) return "custom";
    const found = PRESETS.find((p) => p.h0 === now.values.h0 && p.omegaM === now.values.omegaM && p.radiation === radiation.checked);
    return found ? found.id : "custom";
  }

  const read = () => ({ h0: inputs.h0.value, omegaM: inputs.omegaM.value, z: inputs.z.value, radiation: radiation.checked });

  const preset = select({
    id: "lc-preset",
    label: t.lcPreset,
    options: [...PRESETS.map((p) => [p.id, t.lcPresets[p.id]]), ["custom", t.lcCustom]],
    value: "custom",
    onChange: (id) => {
      const chosen = getPreset(id);
      if (!chosen) return;
      inputs.h0.value = formatInput(chosen.h0, lang);
      inputs.omegaM.value = formatInput(chosen.omegaM, lang);
      radiation.checked = chosen.radiation;
      update();
      ctx.say(t.lcLoaded(t.lcPresets[id]));
    },
  });

  const outputs = measures([
    ["age", t.lcAge, ""],
    ["omegaL", t.lcOmegaL, ""],
    ["omegaR", t.lcOmegaR, ""],
    ["hubbleTime", t.lcHubbleTime, ""],
    ["horizon", t.lcHorizon, ""],
  ]);
  const atZ = measures([
    ["ageAtZ", t.lcAgeAtZ, ""],
    ["lookback", t.lcLookback, ""],
    ["scale", t.lcScale, ""],
    ["temperature", t.lcTemperature, ""],
    ["distanceNow", t.lcDistanceNow, ""],
    ["distanceThen", t.lcDistanceThen, ""],
  ]);
  const presetNote = h("p", { class: "hint", id: "lc-preset-note" });

  const gyr = (v, decimals = 3) => t.lcGyr(formatNumber(v, lang, decimals));
  const gly = (v) => t.lcGly(v >= 0.1 ? formatSig(v, lang, 3) : formatSig(v, lang, 2));
  // Times shorter than a million years are given in years, so that the early universe is readable.
  const time = (v) => (v >= 0.001 ? gyr(v) : t.lcYears(formatSig(v * 1e9, lang, 3)));

  function errorText(field, code) {
    if (code === "empty") return t.errorEmpty;
    if (code === "sum") return t.lcErrorSum;
    return `${t.lcErrorNumber} ${hints[field]}`;
  }

  function compute() {
    const checked = validateInputs(read());
    for (const field of FIELDS) {
      const code = checked.errors[field];
      inputs[field].setAttribute("aria-invalid", String(Boolean(code)));
      errors[field].hidden = !code;
      errors[field].textContent = code ? errorText(field, code) : "";
    }
    if (!checked.ok) return null;
    try {
      const model = makeModel({ h0: checked.values.h0, omegaM: checked.values.omegaM, radiation: radiation.checked });
      return { model, z: checked.values.z, values: summarise(model, checked.values.z) };
    } catch {
      // Fail closed: anything the model refuses is reported like invalid input.
      errors.omegaM.hidden = false;
      errors.omegaM.textContent = t.lcErrorSum;
      inputs.omegaM.setAttribute("aria-invalid", "true");
      return null;
    }
  }

  function draw() {
    const { svg, width, height } = canvas(host, { height: (w) => Math.round(Math.min(340, Math.max(220, w * 0.5))), label: t.lcChartLabel, role: "img" });
    const left = 46;
    const right = width - 14;
    const top = 14;
    const bottom = height - 44;
    if (!result) {
      svg.append(s("text", { class: "mark-label", x: Math.round(width / 2), y: Math.round(height / 2), "text-anchor": "middle", text: t.lcNoChart }));
      delete svg.dataset.age;
      return;
    }
    const { model, values } = result;
    const curve = [[0, 0]];
    for (let i = 1; i <= CURVE_POINTS; i += 1) {
      const a = (MAX_CHART_SCALE * i) / CURVE_POINTS;
      curve.push([ageAt(model, a), a]);
    }
    const maxTime = Math.ceil(curve[curve.length - 1][0] / 5) * 5;
    const sx = linear(0, maxTime, left, right);
    const sy = linear(0, MAX_CHART_SCALE, bottom, top);
    const axes = s("g", { class: "axes", "aria-hidden": "true" });
    for (const v of [0, 0.5, 1, 1.5]) {
      axes.append(s("line", { class: "grid", x1: left, x2: right, y1: sy(v), y2: sy(v) }));
      axes.append(s("text", { class: "tick", x: left - 6, y: sy(v) + 4, "text-anchor": "end", text: formatNumber(v, lang, 1) }));
    }
    const stepT = maxTime > 30 ? 10 : 5;
    for (let v = 0; v <= maxTime; v += stepT) {
      axes.append(s("line", { class: "axis", x1: sx(v), x2: sx(v), y1: bottom, y2: bottom + 4 }));
      axes.append(s("text", { class: "tick", x: sx(v), y: bottom + 16, "text-anchor": "middle", text: String(v) }));
    }
    axes.append(s("line", { class: "axis", x1: left, x2: right, y1: bottom, y2: bottom }), s("line", { class: "axis", x1: left, x2: left, y1: top, y2: bottom }));
    axes.append(s("text", { class: "axis-title", x: Math.round((left + right) / 2), y: height - 8, "text-anchor": "middle", text: t.lcAxisTime }));
    axes.append(s("text", { class: "axis-title", transform: `translate(12 ${Math.round((top + bottom) / 2)}) rotate(-90)`, "text-anchor": "middle", text: t.lcAxisScale }));
    const marks = s("g", { "aria-hidden": "true" });
    marks.append(s("polyline", { class: "curve", points: curve.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ") }));
    // Today: a filled circle. The chosen redshift: an open square. Different shapes, both labelled.
    const todayX = sx(values.age);
    marks.append(s("line", { class: "marker-line", x1: todayX, x2: todayX, y1: sy(1), y2: bottom }), s("circle", { class: "marker-dot", cx: todayX, cy: sy(1), r: 6 }));
    marks.append(s("text", { class: "mark-label strong", x: todayX - 9, y: sy(1) - 8, "text-anchor": "end", text: t.lcToday }));
    if (result.z > 0) {
      const zx = sx(values.ageAtZ);
      const zy = sy(values.scale);
      marks.append(s("rect", { class: "marker-square", x: zx - 5, y: zy - 5, width: 10, height: 10 }));
      marks.append(s("text", { class: "mark-label strong", x: zx + 10, y: Math.min(bottom - 6, zy + 16), "text-anchor": "start", text: `z = ${formatNumber(result.z, lang, Number.isInteger(result.z) ? 0 : 2)}` }));
    }
    svg.append(axes, marks);
    svg.dataset.age = String(values.age);
  }

  function update() {
    result = compute();
    const all = [...outputs.querySelectorAll("[data-out]"), ...atZ.querySelectorAll("[data-out]")];
    const id = matchingPreset();
    presetNote.textContent = id === "custom" ? t.lcCustomNote : t.lcPresetNotes[id];
    if (!result) {
      for (const node of all) node.textContent = DASH;
      summary.textContent = t.lcNoResult;
      tableHost.replaceChildren();
      draw();
      return;
    }
    const { model, z, values } = result;
    ctx.set("age", { h0: Number(model.h0.toFixed(DECIMALS.h0)), om: Number(model.omegaM.toFixed(DECIMALS.omegaM)), z: Number(z.toFixed(DECIMALS.z)), rad: radiation.checked ? 1 : 0 });
    const zText = formatNumber(z, lang, Number.isInteger(z) ? 0 : 3);
    setOut(outputs, "age", gyr(values.age));
    setOut(outputs, "omegaL", formatNumber(model.omegaL, lang, 4));
    setOut(outputs, "omegaR", model.omegaR === 0 ? t.lcNeglected : formatSci(model.omegaR, lang, 3));
    setOut(outputs, "hubbleTime", gyr(values.hubbleTime));
    setOut(outputs, "horizon", gly(values.horizon));
    setOut(atZ, "ageAtZ", time(values.ageAtZ));
    setOut(atZ, "lookback", gyr(values.lookback));
    setOut(atZ, "scale", values.scale >= 0.001 ? formatNumber(values.scale, lang, 4) : `1/${formatNumber(1 + z, lang, 0)}`);
    setOut(atZ, "temperature", withUnit(formatSig(values.temperature, lang, 4), "K"));
    setOut(atZ, "distanceNow", gly(values.distanceNow));
    setOut(atZ, "distanceThen", gly(values.distanceThen));
    summary.textContent = t.lcSummary(formatNumber(model.h0, lang, 2), formatNumber(model.omegaM, lang, 4), gyr(values.age), zText, gyr(values.lookback), time(values.ageAtZ));
    const rows = [...new Set([...TABLE_REDSHIFTS, z])].sort((p, q) => p - q);
    tableHost.replaceChildren(
      dataTable(
        {
          caption: t.lcTableCaption,
          head: [t.lcColZ, t.lcColScale, t.lcColAge, t.lcColLookback, t.lcColTemperature],
          rows: rows.map((value) => {
            const row = summarise(model, value);
            return {
              dataset: { z: String(value), age: String(row.ageAtZ), lookback: String(row.lookback) },
              cells: [formatNumber(value, lang, Number.isInteger(value) ? 0 : 3), formatSig(row.scale, lang, 3), time(row.ageAtZ), gyr(row.lookback), withUnit(formatSig(row.temperature, lang, 4), "K")],
            };
          }),
        },
        t.lcTableCaption,
      ),
    );
    draw();
  }

  const reset = button(t.reset, () => {
    inputs.h0.value = formatInput(PRESETS[0].h0, lang);
    inputs.omegaM.value = formatInput(PRESETS[0].omegaM, lang);
    inputs.z.value = "1";
    radiation.checked = PRESETS[0].radiation;
    preset.control.value = matchingPreset();
    update();
    ctx.say(t.resetDone);
  });
  reset.id = "lc-reset";

  const node = h("div", { class: "demo", id: "demo-lcdm" }, [
    h("div", { class: "controls" }, [preset.node, ...fields]),
    h("div", { class: "check-row" }, [h("label", { class: "choice", htmlFor: "lc-radiation" }, [radiation, h("span", { text: t.lcRadiation })])]),
    h("div", { class: "button-row" }, [reset]),
    presetNote,
    h("h4", { text: t.lcResultsTitle }),
    outputs,
    h("h4", { id: "lc-at-z", text: t.lcAtZTitle }),
    atZ,
    summary,
    h("figure", { class: "figure" }, [host, h("figcaption", { text: t.lcCaption })]),
    tableDetails(t.showTable, tableHost),
    h("p", { class: "hint", text: tidy(t.lcMethod) }),
    ctx.sourceLine(["planck2018", "wmap9", "riess2022", "fixsen2009", "codata2018", "iau2015b2"]),
  ]);

  function fill() {
    for (const field of FIELDS) inputs[field].value = formatInput(ctx.state[HASH_KEY[field]], lang);
    radiation.checked = ctx.state.rad === 1;
    preset.control.value = matchingPreset();
  }
  preset.control.value = matchingPreset();

  return {
    node,
    draw: update,
    sync() {
      fill();
      update();
    },
  };
}
