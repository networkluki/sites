// The black-body demo: Planck's curve for a chosen temperature on a logarithmic wavelength axis,
// with the peak given by Wien's law. The maths is in blackbody.js.
import { BANDS, MAX_TEMPERATURE, MIN_TEMPERATURE, bandOf, logSpace, photonDensity, radiantExitance, relativeRadiance, wienPeakFrequency, wienPeakWavelength } from "./blackbody.js?v=e6bed3822c";
import { T_CMB } from "./constants.js?v=e6bed3822c";
import { button, canvas, dataTable, h, linear, measures, s, setOut, slider, tableDetails } from "./dom.js?v=e6bed3822c";
import { formatFrequency, formatPercent, formatSci, formatSig, formatWavelength, roundSig, withUnit } from "./format.js?v=e6bed3822c";
import { TEMPERATURES } from "./story.js?v=e6bed3822c";

const LOG_MIN = -7; // 100 nm
const LOG_MAX = 2; // 100 m
const SLIDER_STEP = 5; // thousandths of a factor of ten
const POINTS = 181;
const TABLE_WAVELENGTHS = [1e-7, 3e-7, 5e-7, 1e-6, 3e-6, 1e-5, 1e-4, 1e-3, 2e-3, 1e-2, 1e-1, 1];

const toSlider = (kelvin) => Math.round((Math.log10(kelvin) * 1000) / SLIDER_STEP) * SLIDER_STEP;
const fromSlider = (value) => Math.min(MAX_TEMPERATURE, Math.max(MIN_TEMPERATURE, roundSig(10 ** (value / 1000), 3)));

export function buildBlackbodyDemo(ctx) {
  const { t, lang } = ctx;
  const kelvin = () => ctx.state.temp;
  const tempText = (k) => withUnit(formatSig(k, lang, k >= 1000 ? 4 : 3), "K");

  const host = h("div", { class: "chart", id: "bb-chart", dataset: { summary: "bb-summary" } });
  const summary = h("p", { class: "chart-summary", id: "bb-summary" });
  const outputs = measures([
    ["temperature", t.bbTemperature, ""],
    ["peak", t.bbPeak, ""],
    ["band", t.bbBand, ""],
    ["frequency", t.bbFrequency, ""],
    ["power", t.bbPower, ""],
    ["photons", t.bbPhotons, ""],
  ]);
  const tableHost = h("div", { id: "bb-table" });

  const temp = slider({
    id: "bb-temp",
    label: t.bbSlider,
    min: 0,
    max: 4000,
    step: SLIDER_STEP,
    value: toSlider(kelvin()),
    format: (v) => tempText(fromSlider(v)),
    onInput: (v) => setTemperature(fromSlider(v)),
  });

  function setTemperature(k) {
    ctx.set("evidence", { temp: k });
    update();
  }

  const presets = h("div", { class: "button-row", attrs: { role: "group", "aria-label": t.bbPresets } }, TEMPERATURES.map((preset) => {
    const node = button(t.bbPreset[preset.id], () => {
      setTemperature(preset.kelvin);
      ctx.say(t.bbChosen(t.bbPreset[preset.id]));
    });
    node.dataset.preset = preset.id;
    return node;
  }));

  const reset = button(t.reset, () => {
    setTemperature(TEMPERATURES[0].kelvin);
    ctx.say(t.resetDone);
  });
  reset.id = "bb-reset";

  function draw() {
    const { svg, width, height } = canvas(host, { height: (w) => Math.round(Math.min(340, Math.max(230, w * 0.5))), label: t.bbChartLabel, role: "img" });
    const left = 14;
    const right = width - 14;
    const top = 30;
    const bottom = height - 44;
    const sx = linear(LOG_MIN, LOG_MAX, left, right);
    const sy = linear(0, 1.05, bottom, top);
    const k = kelvin();

    const bands = s("g", { class: "bands", "aria-hidden": "true" });
    let from = LOG_MIN;
    for (const band of BANDS) {
      const to = Math.min(LOG_MAX, Math.log10(band.max));
      if (to <= LOG_MIN) continue;
      const x0 = sx(from);
      const x1 = sx(to);
      bands.append(s("rect", { class: `band band-${band.id}`, x: x0, y: top - 18, width: x1 - x0, height: bottom - top + 18 }));
      // The band's name, where there is room for it (measured below); the narrow band of visible
      // light is named in the legend.
      bands.append(s("text", { class: "band-label", x: Math.round((x0 + x1) / 2), y: top - 5, "text-anchor": "middle", text: t.bands[band.id], "data-room": Math.round(x1 - x0 - 6) }));
      from = to;
    }
    const axes = s("g", { class: "axes", "aria-hidden": "true" });
    const ticks = [[-7, "100 nm"], [-6, "1 µm"], [-5, "10 µm"], [-4, "100 µm"], [-3, "1 mm"], [-2, "1 cm"], [-1, "10 cm"], [0, "1 m"], [1, "10 m"], [2, "100 m"]];
    const sparse = width < 560;
    for (const [v, label] of ticks) {
      axes.append(s("line", { class: "axis", x1: sx(v), x2: sx(v), y1: bottom, y2: bottom + 4 }));
      const wanted = sparse ? [-6, -3, 0].includes(v) : v > -7 && v < 2;
      if (wanted) axes.append(s("text", { class: "tick", x: sx(v), y: bottom + 16, "text-anchor": "middle", text: label }));
    }
    axes.append(s("line", { class: "axis", x1: left, x2: right, y1: bottom, y2: bottom }));
    axes.append(s("text", { class: "axis-title", x: Math.round((left + right) / 2), y: height - 8, "text-anchor": "middle", text: t.bbAxis }));

    const wavelengths = logSpace(10 ** LOG_MIN, 10 ** LOG_MAX, POINTS);
    const path = (temperature) => wavelengths.map((w) => `${sx(Math.log10(w))},${sy(relativeRadiance(w, temperature))}`).join(" ");
    const curves = s("g", { "aria-hidden": "true" });
    if (Math.abs(k - T_CMB) > 0.01) curves.append(s("polyline", { class: "curve reference", points: path(T_CMB) }));
    curves.append(s("polyline", { class: "curve", points: path(k) }));
    const peak = wienPeakWavelength(k);
    const px = sx(Math.log10(peak));
    curves.append(s("line", { class: "marker-line", x1: px, x2: px, y1: sy(1), y2: bottom }), s("circle", { class: "marker-dot", cx: px, cy: sy(1), r: 5 }));
    const anchor = px > (left + right) / 2 ? "end" : "start";
    curves.append(s("text", { class: "mark-label strong", x: px + (anchor === "end" ? -9 : 9), y: sy(1) + 4, "text-anchor": anchor, text: formatWavelength(peak, lang) }));
    svg.append(bands, axes, curves);
    for (const label of bands.querySelectorAll("text")) if (label.getComputedTextLength() > Number(label.dataset.room)) label.remove();
    svg.dataset.peak = String(peak);
  }

  function update() {
    const k = kelvin();
    const peak = wienPeakWavelength(k);
    const band = t.bands[bandOf(peak)];
    temp.set(toSlider(k), tempText(k));
    setOut(outputs, "temperature", tempText(k));
    setOut(outputs, "peak", formatWavelength(peak, lang));
    setOut(outputs, "band", band);
    setOut(outputs, "frequency", formatFrequency(wienPeakFrequency(k), lang));
    setOut(outputs, "power", withUnit(formatSci(radiantExitance(k), lang, 3), "W/m²"));
    setOut(outputs, "photons", t.bbPerCm3(formatSci(photonDensity(k) / 1e6, lang, 3)));
    for (const node of presets.querySelectorAll("[data-preset]")) node.setAttribute("aria-pressed", String(TEMPERATURES.find((p) => p.id === node.dataset.preset).kelvin === k));
    summary.textContent = t.bbSummary(tempText(k), formatWavelength(peak, lang), band);
    tableHost.replaceChildren(
      dataTable(
        {
          caption: t.bbTableCaption(tempText(k)),
          head: [t.bbColWavelength, t.bbColBand, t.bbColRelative],
          rows: TABLE_WAVELENGTHS.map((w) => {
            const share = relativeRadiance(w, k) * 100;
            return [formatWavelength(w, lang, 1), t.bands[bandOf(w)], share < 0.05 ? t.bbTiny : formatPercent(share, lang, 1)];
          }),
        },
        t.bbTableCaption(tempText(k)),
      ),
    );
    draw();
  }

  const legend = h("ul", { class: "legend" }, [
    h("li", {}, [h("span", { class: "line-sample solid", attrs: { "aria-hidden": "true" } }), h("span", { text: t.bbLegendCurve })]),
    h("li", {}, [h("span", { class: "line-sample dashed", attrs: { "aria-hidden": "true" } }), h("span", { text: t.bbLegendReference })]),
    h("li", {}, [h("span", { class: "swatch swatch-visible", attrs: { "aria-hidden": "true" } }), h("span", { text: t.bbLegendVisible })]),
  ]);

  const node = h("div", { class: "demo", id: "demo-blackbody" }, [
    h("div", { class: "controls" }, [temp.node]),
    presets,
    h("div", { class: "button-row" }, [reset]),
    h("figure", { class: "figure" }, [host, legend, h("figcaption", { text: t.bbCaption })]),
    summary,
    outputs,
    h("p", { class: "hint", text: t.bbFrequencyNote }),
    tableDetails(t.showTable, tableHost),
    ctx.sourceLine(["codata2018", "fixsen2009", "nasaWmap", "iau2015b3", "pdgConstants"]),
  ]);

  return { node, draw: update, sync: update };
}
