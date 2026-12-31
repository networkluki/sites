// The first seconds after a large power plant stops, drawn as curves that can be compared.
import { h, svg } from "./dom.js?v=f7d35752ae";

/** Frequency after losing mw, with energy GWs in the machines and mwPerHz of quick reserves. [[t, f], …] */
export function dropCurve({ mw = 1450, use = 30000, energy = 200, reserve = 1450, delay = 1, reach = 5 }, seconds = 30) {
  const out = [[0, 50]];
  let f = 50;
  let given = 0;
  const dt = 0.02;
  for (let t = dt; t <= seconds + 1e-9; t += dt) {
    // The Nordic reserve for disturbances starts at 49.9 Hz and is fully used at 49.5 Hz.
    const want = t > delay ? reserve * Math.max(0, Math.min(1, (49.9 - f) / 0.4)) : 0;
    given += ((want - given) * dt * Math.LN2) / reach; // half of it within "reach" seconds
    f += ((50 * (given - mw - use * 0.015 * (f - 50))) / (2 * energy * 1000)) * dt;
    out.push([t, f]);
  }
  return out;
}
export const lowest = (curve) => curve.reduce((m, [, f]) => Math.min(m, f), 50);

export function makeDrop(t, state, ui) {
  const w = t.drop;
  const num = (x, d = 0) => x.toLocaleString(t.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
  const picture = svg("svg", { viewBox: "0 0 640 300", class: "chart", role: "img" });
  const verdict = h("p", { class: "say" });
  const draw = () => {
    const curve = dropCurve(state);
    const min = lowest(curve);
    const [lo, hi] = [48.4, 50.1];
    const x = (s) => 52 + (s / 30) * 574;
    const y = (f) => 14 + ((hi - Math.max(lo, f)) / (hi - lo)) * 246;
    const text = (at, words, attrs = {}) => svg("text", { x: at[0], y: at[1], ...attrs }, words);
    picture.replaceChildren(
      ...[48.5, 49, 49.5, 50].flatMap((v) => [svg("line", { x1: 52, x2: 626, y1: y(v), y2: y(v), class: "grid" }), text([46, y(v) + 5], num(v, 1), { "text-anchor": "end" })]),
      ...[0, 10, 20, 30].map((s) => text([x(s), 284], `${s} s`, { "text-anchor": s ? "middle" : "start" })),
      svg("line", { x1: 52, x2: 626, y1: y(48.8), y2: y(48.8), class: "limit" }),
      text([622, y(48.8) - 6], w.limit, { "text-anchor": "end", class: "limit-text" }),
      svg("path", { d: `M${curve.filter((_, i) => i % 5 === 0).map(([s, f]) => `${x(s).toFixed(1)} ${y(f).toFixed(1)}`).join("L")}`, class: "curve" }),
    );
    const kind = min < 48.8 ? "shed" : min < 49 ? "near" : "fine";
    verdict.textContent = w.verdict[kind].replace("{f}", num(min, 2));
    verdict.className = `say ${{ shed: "bad", near: "warn", fine: "good" }[kind]}`;
    picture.setAttribute("aria-label", verdict.textContent);
  };
  ui.also(draw);
  return h("div", { class: "card" },
    h("p", {}, w.intro),
    h("div", { class: "cards two" },
      h("div", { class: "stack" },
        ui.slider("mw", w.mw, { min: 200, max: 3000, step: 50, value: () => state.mw, text: (v) => `${num(v)} MW`, set: (v) => { state.mw = v; } }),
        ui.slider("energy", w.energy, { min: 60, max: 280, step: 10, value: () => state.energy, text: (v) => `${num(v)} GWs`, set: (v) => { state.energy = v; } }),
        ui.slider("quick", w.quick, { min: 0, max: 3000, step: 50, value: () => state.reserve, text: (v) => `${num(v)} MW`, set: (v) => { state.reserve = v; } }),
        ui.slider("reach", w.reach, { min: 1, max: 15, step: 1, value: () => state.reach, text: (v) => `${num(v)} s`, set: (v) => { state.reach = v; } })),
      h("div", { class: "stack" }, picture, verdict)),
    h("p", { class: "help" }, w.note));
}
