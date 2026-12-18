// Demo for the probability module: the central limit theorem. Samples are drawn from a skewed
// (exponential) distribution with a seeded generator; the histogram shows the sample means.
import { button, dataTable, frame, h, measures, s, slider, tableDetails } from "./charts.js?v=ccb688fcc4";
import { normalPdf } from "./normal.js?v=ccb688fcc4";
import { MAX_SEED, MIN_SEED, sampleMeans } from "./rng.js?v=ccb688fcc4";
import { histogram, mean, standardDeviation } from "./stats.js?v=ccb688fcc4";
import { CLT_MAX_SIZE, PARAMS } from "./urlstate.js?v=ccb688fcc4";

export const CLT_SAMPLES = 400;
const X_MAX = 4;
const BINS = 32;

export function buildCltDemo(ctx) {
  const { t, fmt } = ctx;
  const host = h("div", { class: "chart", id: "clt-chart" });
  const out = h("div", { class: "demo-out" });
  const summary = h("p", { class: "chart-summary", id: "clt-summary" });
  const tables = h("div", {});
  const seedText = h("p", { class: "hint", id: "clt-seed" });

  const size = slider({
    id: "clt-size",
    label: t.cltSize,
    min: 1,
    max: CLT_MAX_SIZE,
    value: ctx.state.n,
    format: (v) => fmt(v, 0),
    onInput(value) {
      ctx.set({ n: value });
      draw();
    },
  });
  const again = button(t.cltNew, () => {
    ctx.set({ seed: ctx.state.seed >= MAX_SEED ? MIN_SEED : ctx.state.seed + 1 });
    draw();
    ctx.say(t.cltNewDone(ctx.state.seed));
  });
  const reset = button(t.reset, () => {
    ctx.set({ n: PARAMS.n.initial, seed: PARAMS.seed.initial });
    size.set(ctx.state.n);
    draw();
    ctx.say(t.resetDone);
  });

  function draw() {
    const n = ctx.state.n;
    const means = sampleMeans(ctx.state.seed, n, CLT_SAMPLES);
    const { edges, counts } = histogram(means, BINS, 0, X_MAX);
    const above = means.filter((m) => m > X_MAX).length;
    const m = mean(means);
    const sd = standardDeviation(means, true);
    const theory = 1 / Math.sqrt(n);
    const width = X_MAX / BINS;
    const curve = (x) => CLT_SAMPLES * width * normalPdf(x, 1, theory);
    const top = Math.max(...counts, n >= 2 ? curve(1) : 0);
    const f = frame(host, {
      height: 250,
      label: t.cltLabel(n),
      x: { min: 0, max: X_MAX, title: t.cltAxis, ticks: [0, 1, 2, 3, 4], format: (v) => fmt(v, 0) },
      y: { min: 0, max: Math.ceil(top / 10) * 10, title: t.cltCount, format: (v) => fmt(v, 0) },
    });
    const marks = s("g", { class: "marks", "aria-hidden": "true" });
    counts.forEach((c, i) => {
      marks.append(s("rect", { class: "bar series-a", x: f.sx(edges[i]) + 0.5, y: f.sy(c), width: Math.max(1, f.sx(edges[i + 1]) - f.sx(edges[i]) - 1), height: Math.max(0, f.bottom - f.sy(c)) }));
    });
    if (n >= 2) {
      const points = [];
      for (let i = 0; i <= 80; i += 1) {
        const x = (X_MAX * i) / 80;
        points.push(`${f.sx(x)},${f.sy(curve(x))}`);
      }
      marks.append(s("polyline", { class: "curve", points: points.join(" ") }), s("text", { class: "mark-label", x: f.right - 4, y: f.top + 12, "text-anchor": "end", text: t.cltCurve }));
    }
    f.svg.append(marks);
    out.replaceChildren(
      measures([
        ["clt-mean", t.cltMean, fmt(m, 3)],
        ["clt-sd", t.cltSd, fmt(sd, 3)],
        ["clt-theory", t.cltTheory(n), fmt(theory, 3)],
      ]),
    );
    seedText.textContent = t.cltSeed(ctx.state.seed, CLT_SAMPLES);
    summary.textContent = t.cltSummary({ n, samples: CLT_SAMPLES, mean: fmt(m, 3), sd: fmt(sd, 3), theory: fmt(theory, 3), above, max: X_MAX });
    const open = tables.querySelector("details")?.open ?? false;
    const details = tableDetails(t.showTable, dataTable({ caption: t.cltTable, head: [t.interval, t.cltCount], rows: counts.map((c, i) => [`${fmt(edges[i], 3)} – ${fmt(edges[i + 1], 3)}`, c]) }));
    details.open = open;
    tables.replaceChildren(details);
  }

  const node = h("div", { class: "demo", id: "demo-clt" }, [
    h("div", { class: "controls" }, [size.node, h("div", { class: "field" }, [again, reset]), seedText]),
    out,
    h("figure", { class: "figure" }, [host, h("figcaption", { text: t.cltCaption })]),
    summary,
    tables,
  ]);
  host.dataset.summary = "clt-summary";
  return { node, draw };
}
