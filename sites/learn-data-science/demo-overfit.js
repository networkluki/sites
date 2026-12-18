// Demo for the machine learning module: polynomials of rising degree fitted to noisy training
// points, with the error on the training points and on held-back test points.
import { button, dataTable, frame, h, legendItem, marker, measures, s, slider, tableDetails } from "./charts.js?v=ccb688fcc4";
import { OVERFIT_DEFAULT_SEED, OVERFIT_MAX_DEGREE, makeOverfitData, overfitTruth } from "./datasets.js?v=ccb688fcc4";
import { meanSquaredError, polyFit } from "./regression.js?v=ccb688fcc4";
import { MAX_SEED, MIN_SEED } from "./rng.js?v=ccb688fcc4";
import { DataError } from "./stats.js?v=ccb688fcc4";

const Y_MIN = -2;
const Y_MAX = 2;

/** Training and test error for every degree 0 … OVERFIT_MAX_DEGREE: [{ degree, train, test, predict }]. */
export function overfitErrors(data) {
  const split = (points) => [points.map((p) => p[0]), points.map((p) => p[1])];
  const [tx, ty] = split(data.train);
  const [vx, vy] = split(data.test);
  const rows = [];
  for (let degree = 0; degree <= OVERFIT_MAX_DEGREE; degree += 1) {
    const fit = polyFit(tx, ty, degree);
    rows.push({ degree, train: meanSquaredError(fit.predict, tx, ty), test: meanSquaredError(fit.predict, vx, vy), predict: fit.predict });
  }
  return rows;
}

export function buildOverfitDemo(ctx) {
  const { t, fmt } = ctx;
  const host = h("div", { class: "chart", id: "overfit-chart" });
  const out = h("div", { class: "demo-out" });
  const summary = h("p", { class: "chart-summary", id: "overfit-summary" });
  const table = h("div", { id: "overfit-table" });
  const message = h("p", { class: "error", attrs: { role: "status" }, hidden: true });
  const tables = h("div", {});
  const seedText = h("p", { class: "hint" });

  const degree = slider({
    id: "overfit-degree",
    label: t.ofDegree,
    min: 0,
    max: OVERFIT_MAX_DEGREE,
    value: ctx.state.deg,
    format: (v) => fmt(v, 0),
    onInput(value) {
      ctx.set({ deg: value });
      draw();
    },
  });
  const again = button(t.ofNew, () => {
    ctx.set({ os: ctx.state.os >= MAX_SEED ? MIN_SEED : ctx.state.os + 1 });
    draw();
    ctx.say(t.ofNewDone(ctx.state.os));
  });
  const reset = button(t.reset, () => {
    ctx.set({ deg: 1, os: OVERFIT_DEFAULT_SEED });
    degree.set(1);
    draw();
    ctx.say(t.resetDone);
  });

  function draw() {
    let data;
    let rows;
    try {
      data = makeOverfitData(ctx.state.os);
      rows = overfitErrors(data);
    } catch (e) {
      message.hidden = false;
      message.textContent = t.ofBadData;
      if (!(e instanceof DataError)) throw e;
      return;
    }
    message.hidden = true;
    const current = rows[ctx.state.deg];
    const best = rows.reduce((a, b) => (b.test < a.test ? b : a));
    const f = frame(host, {
      height: Math.round(Math.min(380, Math.max(250, (host.clientWidth || 320) * 0.6))),
      label: t.ofLabel(ctx.state.deg),
      x: { min: 0, max: 1, title: "x", ticks: [0, 0.25, 0.5, 0.75, 1], format: (v) => fmt(v, 2) },
      y: { min: Y_MIN, max: Y_MAX, title: "y", ticks: [-2, -1, 0, 1, 2], format: (v) => fmt(v, 0) },
    });
    const clip = `overfit-clip-${f.id}`;
    const path = (fn) => {
      const points = [];
      for (let i = 0; i <= 200; i += 1) {
        const x = i / 200;
        points.push(`${f.sx(x)},${f.sy(Math.max(Y_MIN - 3, Math.min(Y_MAX + 3, fn(x))))}`);
      }
      return points.join(" ");
    };
    const marks = s("g", { class: "marks", "aria-hidden": "true" }, [
      s("clipPath", { id: clip }, [s("rect", { x: f.left, y: f.top, width: f.right - f.left, height: f.bottom - f.top })]),
      s("polyline", { class: "truth-line", "clip-path": `url(#${clip})`, points: path(overfitTruth) }),
      s("polyline", { class: "fit-line", "clip-path": `url(#${clip})`, points: path(current.predict) }),
    ]);
    for (const p of data.test) marks.append(marker("square", f.sx(p[0]), f.sy(p[1]), 4.5, { class: "series-b" }));
    for (const p of data.train) marks.append(marker("circle", f.sx(p[0]), f.sy(p[1]), 5, { class: "series-a" }));
    f.svg.append(marks);
    out.replaceChildren(
      measures([
        ["of-train", t.ofTrain, fmt(current.train, 3)],
        ["of-test", t.ofTest, fmt(current.test, 3)],
        ["of-best", t.ofBest, fmt(best.degree, 0)],
      ]),
    );
    seedText.textContent = t.ofSeed(ctx.state.os, data.train.length, data.test.length);
    summary.textContent = t.ofSummary({ degree: current.degree, train: fmt(current.train, 3), test: fmt(current.test, 3), best: best.degree, verdict: current.degree < best.degree ? "under" : current.degree > best.degree ? "over" : "best" });
    const wrapper = dataTable({ caption: t.ofTable, head: [t.ofDegreeHead, t.ofTrain, t.ofTest, t.ofNote], rows: rows.map((r) => [r.degree, fmt(r.train, 3), fmt(r.test, 3), [r.degree === current.degree ? t.ofChosen : "", r.degree === best.degree ? t.ofLowest : ""].filter(Boolean).join(", ")]) });
    wrapper.querySelectorAll("tbody tr").forEach((tr, i) => {
      tr.dataset.degree = String(i);
      if (i === current.degree) tr.classList.add("current");
    });
    table.replaceChildren(wrapper);
    const open = tables.querySelector("details")?.open ?? false;
    const pointRows = (list, kind) => list.map((p) => [kind, fmt(p[0], 4), fmt(p[1], 4)]);
    const details = tableDetails(t.showTable, dataTable({ caption: t.ofPointsTable, head: [t.ofKind, "x", "y"], rows: [...pointRows(data.train, t.ofLegendTrain), ...pointRows(data.test, t.ofLegendTest)] }));
    details.open = open;
    tables.replaceChildren(details);
  }

  const node = h("div", { class: "demo", id: "demo-overfit" }, [
    h("div", { class: "controls" }, [degree.node, h("div", { class: "field" }, [again, reset]), seedText]),
    out,
    message,
    h("figure", { class: "figure" }, [
      host,
      h("ul", { class: "legend" }, [legendItem("circle", "series-a", t.ofLegendTrain), legendItem("square", "series-b", t.ofLegendTest), h("li", {}, [h("span", { class: "legend-line fit", attrs: { "aria-hidden": "true" } }), h("span", { text: t.ofLegendFit })]), h("li", {}, [h("span", { class: "legend-line truth", attrs: { "aria-hidden": "true" } }), h("span", { text: t.ofLegendTruth })])]),
      h("figcaption", { text: t.ofCaption }),
    ]),
    summary,
    table,
    tables,
  ]);
  host.dataset.summary = "overfit-summary";
  return { node, draw };
}
