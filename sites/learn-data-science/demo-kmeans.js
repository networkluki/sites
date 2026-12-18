// Demo for the clustering module: k-means one step at a time on seeded points. There is no
// autoplay and no animation: every step is a button press.
import { SHAPES, button, dataTable, frame, h, marker, measures, s, slider, tableDetails } from "./charts.js?v=ccb688fcc4";
import { KMEANS_DOMAIN, makeClusterData } from "./datasets.js?v=ccb688fcc4";
import { MAX_ITERATIONS, MAX_K, assign, inertia, initCentroids, update } from "./kmeans.js?v=ccb688fcc4";
import { MAX_SEED, MIN_SEED, makeRng } from "./rng.js?v=ccb688fcc4";
import { PARAMS } from "./urlstate.js?v=ccb688fcc4";

export function buildKmeansDemo(ctx) {
  const { t, fmt } = ctx;
  const points = makeClusterData();
  const model = ctx.model("kmeans", () => ({ k: null, ks: null }));
  const restart = () => {
    Object.assign(model, { k: ctx.state.k, ks: ctx.state.ks, centroids: initCentroids(points, ctx.state.k, makeRng(ctx.state.ks)), labels: null, phase: "assign", iterations: 0, converged: false, capped: false });
  };
  if (model.k !== ctx.state.k || model.ks !== ctx.state.ks) restart();

  const host = h("div", { class: "chart", id: "km-chart" });
  const out = h("div", { class: "demo-out" });
  const status = h("p", { class: "status-line", id: "km-status", attrs: { role: "status" } });
  const summary = h("p", { class: "chart-summary", id: "km-summary" });
  const table = h("div", { id: "km-table" });
  const tables = h("div", {});

  const finished = () => model.converged || model.capped;

  /** One half-step: assign the points, or move the centroids. */
  function advance() {
    if (finished()) return;
    if (model.phase === "assign") {
      const next = assign(points, model.centroids);
      if (model.labels && next.every((label, i) => label === model.labels[i])) {
        model.converged = true;
      } else {
        model.labels = next;
        model.phase = "update";
      }
    } else {
      model.centroids = update(points, model.labels, model.centroids);
      model.phase = "assign";
      model.iterations += 1;
      if (model.iterations >= MAX_ITERATIONS) model.capped = true;
    }
  }

  const stepButton = button(
    "",
    () => {
      advance();
      draw();
    },
    "btn primary",
  );
  stepButton.id = "km-step";
  const finishButton = button(t.kmRun, () => {
    // Bounded: every pass is a half-step, and the iteration cap stops the loop.
    for (let i = 0; i < 2 * MAX_ITERATIONS + 2 && !finished(); i += 1) advance();
    draw();
  });
  finishButton.id = "km-run";
  const k = slider({
    id: "km-k",
    label: t.kmK,
    min: 1,
    max: MAX_K,
    value: ctx.state.k,
    format: (v) => fmt(v, 0),
    onInput(value) {
      ctx.set({ k: value });
      restart();
      draw();
    },
  });
  const again = button(t.kmNewStart, () => {
    ctx.set({ ks: ctx.state.ks >= MAX_SEED ? MIN_SEED : ctx.state.ks + 1 });
    restart();
    draw();
  });
  const reset = button(t.reset, () => {
    ctx.set({ k: PARAMS.k.initial, ks: PARAMS.ks.initial });
    k.set(ctx.state.k);
    restart();
    draw();
    ctx.say(t.resetDone);
  });

  function draw() {
    const size = Math.round(Math.min(440, Math.max(260, host.clientWidth || 320)));
    const f = frame(host, {
      height: size,
      label: t.kmLabel(model.k),
      x: { min: KMEANS_DOMAIN.min, max: KMEANS_DOMAIN.max, title: "x", ticks: [0, 2, 4, 6, 8, 10], format: (v) => fmt(v, 0) },
      y: { min: KMEANS_DOMAIN.min, max: KMEANS_DOMAIN.max, title: "y", ticks: [0, 2, 4, 6, 8, 10], format: (v) => fmt(v, 0) },
    });
    const marks = s("g", { class: "marks", "aria-hidden": "true" });
    points.forEach((p, i) => {
      const label = model.labels ? model.labels[i] : null;
      marks.append(label === null ? s("circle", { class: "unassigned", cx: f.sx(p[0]), cy: f.sy(p[1]), r: 3.5 }) : marker(SHAPES[label], f.sx(p[0]), f.sy(p[1]), 4.5, { class: `cluster-${label}` }));
    });
    model.centroids.forEach((c, i) => {
      const x = f.sx(c[0]);
      const y = f.sy(c[1]);
      marks.append(marker(SHAPES[i], x, y, 10, { class: `centroid cluster-${i}` }), s("text", { class: "centroid-label", x: x + 13, y: y - 9, text: String(i + 1) }));
    });
    f.svg.append(marks);

    const sizes = model.centroids.map((_, i) => (model.labels ? model.labels.filter((l) => l === i).length : 0));
    const total = model.labels ? inertia(points, model.labels, model.centroids) : null;
    stepButton.textContent = model.phase === "assign" ? t.kmAssign : t.kmUpdate;
    stepButton.disabled = finished();
    finishButton.disabled = finished();
    status.textContent = model.converged ? t.kmConverged(model.iterations) : model.capped ? t.kmCapped(MAX_ITERATIONS) : !model.labels ? t.kmStart(model.k) : model.phase === "update" ? t.kmAfterAssign : t.kmAfterUpdate(model.iterations);
    out.replaceChildren(
      measures([
        ["km-iterations", t.kmIterations, fmt(model.iterations, 0)],
        ["km-inertia", t.kmInertia, total === null ? "–" : fmt(total, 2)],
        ["km-state", t.kmState, model.converged ? t.kmStateDone : t.kmStateRunning],
      ]),
    );
    summary.textContent = t.kmSummary({ k: model.k, n: points.length, seed: model.ks, sizes: model.labels ? sizes : null, inertia: total === null ? null : fmt(total, 2), converged: model.converged, iterations: model.iterations });
    table.replaceChildren(
      dataTable({
        caption: t.kmTable,
        head: [t.kmCluster, t.kmShape, "x", "y", t.kmPoints],
        rows: model.centroids.map((c, i) => [i + 1, t.shapes[SHAPES[i]], fmt(c[0], 2), fmt(c[1], 2), model.labels ? sizes[i] : "–"]),
      }),
    );
    const open = tables.querySelector("details")?.open ?? false;
    const details = tableDetails(t.showTable, dataTable({ caption: t.kmPointsTable, head: ["#", "x", "y", t.kmCluster], rows: points.map((p, i) => [i + 1, fmt(p[0], 2), fmt(p[1], 2), model.labels ? model.labels[i] + 1 : "–"]) }));
    details.open = open;
    tables.replaceChildren(details);
  }

  const node = h("div", { class: "demo", id: "demo-kmeans" }, [
    h("div", { class: "controls" }, [k.node, h("div", { class: "field" }, [stepButton, finishButton]), h("div", { class: "field" }, [again, reset])]),
    status,
    out,
    h("figure", { class: "figure" }, [host, h("figcaption", { text: t.kmCaption })]),
    summary,
    table,
    tables,
  ]);
  host.dataset.summary = "km-summary";
  return { node, draw };
}
