// The drawings that are not full demos: the hero illustration, the escape-velocity chart, the
// anatomy diagram, the rotating-hole cross-section, the mass scale of the kinds and the lensing
// sketch. All are the page's own SVG; none imitates a telescope image.
import { C, M_EARTH, M_SUN, R_EARTH, R_SUN } from "./constants.js?v=4fe26551bd";
import { escapeFraction, escapeSpeed, kerrErgosphere, kerrHorizon, kerrIsco, schwarzschildRadius } from "./physics.js?v=4fe26551bd";
import { KIND_EXAMPLES, OBJECTS } from "./presets.js?v=4fe26551bd";
import { badge, button, el, figureBox, label, pathData, rangeField, responsiveSvg, rich, scale, svg, table } from "./ui.js?v=4fe26551bd";

/** Rows of "number badge + two lines of text" inside an SVG, for diagrams with numbered parts. */
function legendRows(items, x, y, rowHeight = 34) {
  return items.flatMap((item, i) => {
    const top = y + i * rowHeight;
    return [badge(x + 10, top + 12, item.n), label(x + 28, top + 10, item.title, { className: "lbl strong" }), item.sub ? label(x + 28, top + 25, item.sub, { className: "lbl small" }) : null];
  });
}

// --- Hero ----------------------------------------------------------------------------------------

/** A fixed-size illustration of a black hole with a glowing disk. Decorative, but labelled. */
export function buildHero(ctx) {
  const stars = [];
  // A fixed sprinkle of stars (a small linear congruential generator, so every visit looks alike).
  let seed = 20_261_218;
  const random = () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed / 2_147_483_648;
  };
  for (let i = 0; i < 46; i += 1) stars.push(svg("circle", { cx: (random() * 320).toFixed(1), cy: (random() * 200).toFixed(1), r: (0.4 + random() * 0.9).toFixed(2), class: "hero-star" }));
  const art = svg("svg", { viewBox: "0 0 320 200", class: "hero-svg", role: "img", "aria-label": ctx.t.hero.label, focusable: "false" }, [
    svg("rect", { x: 0, y: 0, width: 320, height: 200, rx: 12, class: "hero-sky" }),
    ...stars,
    svg("ellipse", { cx: 160, cy: 104, rx: 118, ry: 24, class: "hero-disk" }),
    svg("path", { d: "M 108 96 A 52 52 0 0 1 212 96", class: "hero-arc" }),
    svg("path", { d: "M 116 112 A 46 40 0 0 0 204 112", class: "hero-arc thin" }),
    svg("circle", { cx: 160, cy: 100, r: 40, class: "hero-hole" }),
    svg("path", { d: "M 42 104 A 118 24 0 0 0 278 104", class: "hero-disk front" }),
  ]);
  return el("figure", { className: "hero-art", dataset: { figure: "hero" } }, [art, el("figcaption", { text: ctx.t.hero.caption }), ctx.refs("hero")]);
}

// --- Escape velocity -----------------------------------------------------------------------------

export function buildEscape(ctx) {
  const t = ctx.t.fig.escape;
  const drawing = responsiveSvg({
    aspect: (w) => Math.max(200, Math.min(300, w * 0.5)),
    draw(w, h) {
      const left = 50;
      const right = w - 14;
      const top = 30;
      const bottom = h - 40;
      const x = scale(0, 10, left, right);
      const y = scale(0, 1.1, bottom, top);
      const curve = [];
      for (let i = 0; i <= 90; i += 1) {
        const r = 1 + (9 * i) / 90;
        curve.push([x(r), y(escapeFraction(r))]);
      }
      return [
        svg("rect", { x: left, y: top, width: (x(1) - left).toFixed(1), height: bottom - top, class: "zone-in" }),
        svg("line", { x1: left, y1: bottom, x2: right, y2: bottom, class: "axis" }),
        svg("line", { x1: left, y1: top, x2: left, y2: bottom, class: "axis" }),
        ...[1, 2, 4, 6, 8, 10].flatMap((v) => [svg("line", { x1: x(v).toFixed(1), y1: bottom, x2: x(v).toFixed(1), y2: bottom + 5, class: "axis" }), label(x(v), bottom + 18, ctx.fmt.fixed(v, 0), { anchor: "middle", className: "lbl small" })]),
        ...[0, 0.5, 1].flatMap((v) => [svg("line", { x1: left - 5, y1: y(v).toFixed(1), x2: left, y2: y(v).toFixed(1), class: "axis" }), label(left - 8, y(v) + 4, ctx.fmt.pct(v), { anchor: "end", className: "lbl small" })]),
        svg("line", { x1: left, y1: y(1).toFixed(1), x2: right, y2: y(1).toFixed(1), class: "ref-line" }),
        label(right, y(1) - 6, t.lightSpeed, { anchor: "end", className: "lbl small" }),
        svg("path", { d: pathData(curve), class: "curve c1" }),
        svg("circle", { cx: x(1).toFixed(1), cy: y(1).toFixed(1), r: 5, class: "dot c1" }),
        label(left, 14, t.yAxis, { className: "lbl small" }),
        label((left + right) / 2, h - 6, t.xAxis, { anchor: "middle", className: "lbl small" }),
      ];
    },
  });
  const box = figureBox({ id: "escape", title: t.title, drawing, showText: ctx.t.table.show, hideText: ctx.t.table.hide, sources: ctx.refs("escape") });
  box.setLabel(t.label);
  box.setSummary(t.summary(ctx.fmt.pct(escapeFraction(4)), ctx.fmt.pct(escapeFraction(100))));
  const bodies = [
    ["sun", M_SUN, R_SUN],
    ["earth", M_EARTH, R_EARTH],
  ];
  box.setTable(() => table({
    caption: t.tableCaption,
    head: [t.colWhere, t.colRadius, t.colSpeed],
    rows: [
      ...[1, 1.5, 2, 3, 4, 10, 100].map((r) => ({ dataset: { r: String(r), fraction: String(escapeFraction(r)) }, cells: [{ th: true, text: r === 1 ? t.rowHorizon : t.rowAt(ctx.fmt.plain(r)) }, ctx.fmt.plain(r), t.speedOfC(ctx.fmt.pct(escapeFraction(r)))] })),
      ...bodies.map(([id, mass, radius]) => {
        const speed = escapeSpeed(mass, radius);
        return { dataset: { body: id, speed: String(speed) }, cells: [{ th: true, text: t.surface[id] }, ctx.fmt.qty(radius / schwarzschildRadius(mass)), `${ctx.fmt.sig(speed / 1000, 3)}\u00a0km/s (${t.speedOfC(ctx.fmt.pct(speed / C, 3))})`] };
      }),
    ],
  }));
  return box.node;
}

// --- Anatomy -------------------------------------------------------------------------------------

export const ANATOMY_PARTS = Object.freeze(["singularity", "horizon", "photon", "isco", "disk", "jets"]);
const ANATOMY_RADII = Object.freeze({ singularity: 0, horizon: 1, photon: 1.5, isco: 3 });

export function buildAnatomy(ctx) {
  const t = ctx.t.fig.anatomy;
  const items = ANATOMY_PARTS.map((id, i) => ({ n: i + 1, title: t.parts[id].name, sub: t.parts[id].where }));
  const wideLegend = 250;
  const drawing = responsiveSvg({
    className: "anatomy",
    aspect: (w) => (w >= 600 ? 300 : Math.round(Math.min(300, ((w - 8) / 14.4) * 8.6)) + 12 + items.length * 34),
    draw(w) {
      const wide = w >= 600;
      const areaWidth = wide ? w - wideLegend : w;
      const u = Math.min((areaWidth - 8) / 14.4, 34);
      const cx = areaWidth / 2;
      const cy = 4.3 * u + 4;
      const at = (angle, radius) => [cx + radius * Math.cos(angle), cy - radius * Math.sin(angle)];
      const leader = (from, to) => svg("line", { x1: from[0].toFixed(1), y1: from[1].toFixed(1), x2: to[0].toFixed(1), y2: to[1].toFixed(1), class: "leader" });
      const jet = (dir) => svg("polygon", { class: "jet", points: [[cx - 0.22 * u, cy - dir * 1.2 * u], [cx + 0.22 * u, cy - dir * 1.2 * u], [cx + 0.85 * u, cy - dir * 4.2 * u], [cx - 0.85 * u, cy - dir * 4.2 * u]].map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ") });
      const wedge = (dir) => svg("polygon", { class: "disk", points: [[cx + dir * 3 * u, cy - 0.07 * u], [cx + dir * 6.9 * u, cy - 0.5 * u], [cx + dir * 6.9 * u, cy + 0.5 * u], [cx + dir * 3 * u, cy + 0.07 * u]].map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ") });
      const b1 = at((225 * Math.PI) / 180, 2.25 * u);
      const b2 = at((315 * Math.PI) / 180, 2.25 * u);
      const b3 = at((135 * Math.PI) / 180, 2.25 * u);
      const b4 = at((58 * Math.PI) / 180, 3 * u + 14);
      const b5 = [cx + 5.2 * u, cy - 0.5 * u - 14];
      const b6 = [cx - 0.85 * u - 15, cy - 3.5 * u];
      return [
        jet(1),
        jet(-1),
        wedge(1),
        wedge(-1),
        svg("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: (3 * u).toFixed(1), class: "ring isco" }),
        svg("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: (1.5 * u).toFixed(1), class: "ring photon" }),
        svg("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: u.toFixed(1), class: "hole" }),
        svg("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: 2.5, class: "sing" }),
        leader(at((225 * Math.PI) / 180, 3), at((225 * Math.PI) / 180, 2.25 * u - 10)),
        leader(at((315 * Math.PI) / 180, u), at((315 * Math.PI) / 180, 2.25 * u - 10)),
        leader(at((135 * Math.PI) / 180, 1.5 * u), at((135 * Math.PI) / 180, 2.25 * u - 10)),
        badge(b1[0], b1[1], 1),
        badge(b2[0], b2[1], 2),
        badge(b3[0], b3[1], 3),
        badge(b4[0], b4[1], 4),
        badge(b5[0], b5[1], 5),
        badge(b6[0], b6[1], 6),
        ...legendRows(items, wide ? areaWidth + 6 : 4, wide ? 48 : Math.round(8.6 * u) + 16),
      ];
    },
  });
  const box = figureBox({ id: "anatomy", title: t.title, drawing, note: t.note, showText: ctx.t.table.show, hideText: ctx.t.table.hide, sources: ctx.refs("anatomy") });
  box.setLabel(t.label);
  box.setSummary(t.summary);
  box.setTable(() => table({
    caption: t.tableCaption,
    head: [t.colNumber, t.colPart, t.colWhere, t.colWhat],
    rows: ANATOMY_PARTS.map((id, i) => ({ dataset: { part: id, radius: Object.hasOwn(ANATOMY_RADII, id) ? String(ANATOMY_RADII[id]) : "" }, cells: [String(i + 1), { th: true, text: t.parts[id].name }, t.parts[id].where, t.parts[id].what] })),
  }));
  return box.node;
}

// --- Rotating hole -------------------------------------------------------------------------------

export const SPIN_RANGE = Object.freeze([0, 0.99]);

export function buildSpin(ctx) {
  const t = ctx.t.fig.spin;
  const state = ctx.state;
  if (typeof state.spin !== "number" || !(state.spin >= SPIN_RANGE[0] && state.spin <= SPIN_RANGE[1])) state.spin = 0.9;
  const values = () => ({ horizon: kerrHorizon(state.spin), ergo: kerrErgosphere(state.spin, Math.PI / 2), pro: kerrIsco(state.spin, true), retro: kerrIsco(state.spin, false) });
  // Only the half to the right of the rotation axis is drawn: the other half is its mirror image.
  const unit = (w) => Math.min((w - 34) / 4.75, 62);
  const drawing = responsiveSvg({
    max: 340,
    aspect: (w) => Math.round(unit(w) * 2.3) + 8,
    draw(w, h) {
      const u = unit(w);
      const cx = 12;
      const cy = h / 2;
      const v = values();
      const ergo = [];
      for (let i = 0; i <= 60; i += 1) {
        const theta = (Math.PI * i) / 60; // from the pole
        const r = kerrErgosphere(state.spin, theta) * u;
        ergo.push([cx + r * Math.sin(theta), cy - r * Math.cos(theta)]);
      }
      const half = (r) => `M ${cx} ${(cy - r).toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${cx} ${(cy + r).toFixed(1)}`;
      const tick = (r, cls, n, side) => [svg("line", { x1: (cx + r * u).toFixed(1), y1: cy - 9, x2: (cx + r * u).toFixed(1), y2: cy + 9, class: `tick ${cls}` }), badge(cx + r * u, cy + side * 22, n)];
      const diagonal = Math.SQRT1_2 * u;
      return [
        svg("line", { x1: cx, y1: 2, x2: cx, y2: h - 2, class: "spin-axis" }),
        svg("line", { x1: cx, y1: cy.toFixed(1), x2: w - 4, y2: cy.toFixed(1), class: "equator" }),
        svg("path", { d: `${pathData(ergo)} Z`, class: "ergo" }),
        svg("path", { d: half(u), class: "ring photon" }),
        svg("path", { d: `${half(v.horizon * u)} Z`, class: "hole" }),
        ...tick(v.pro, "pro", 3, -1),
        ...tick(v.retro, "retro", 4, 1),
        badge(cx + Math.max(13, v.horizon * u * 0.45), cy, 1),
        badge(cx + diagonal + 9, cy + diagonal + 9, 2),
        label(cx + 6, 12, t.axisLabel, { className: "lbl small" }),
      ];
    },
  });
  const out = (id) => el("dd", { dataset: { out: id } });
  const outputs = { horizon: out("spin-horizon"), ergo: out("spin-ergo"), pro: out("spin-pro"), retro: out("spin-retro") };
  const list = el("dl", { className: "outputs" }, [
    el("div", {}, [el("dt", { rich: `1 · ${t.horizon}` }), outputs.horizon]),
    el("div", {}, [el("dt", { rich: `2 · ${t.ergo}` }), outputs.ergo]),
    el("div", {}, [el("dt", { rich: `3 · ${t.pro}` }), outputs.pro]),
    el("div", {}, [el("dt", { rich: `4 · ${t.retro}` }), outputs.retro]),
  ]);
  const slider = rangeField({ id: "spin-slider", label: t.slider, min: SPIN_RANGE[0], max: SPIN_RANGE[1], step: 0.01, value: state.spin, show: (v) => ctx.fmt.fixed(v, 2), onInput: (v) => {
    state.spin = Math.max(SPIN_RANGE[0], Math.min(SPIN_RANGE[1], v));
    paint();
  } });
  const reset = button(ctx.t.reset, () => {
    state.spin = 0.9;
    slider.set(state.spin);
    paint();
    ctx.say(ctx.t.resetDone);
  }, { className: "btn small reset", id: "spin-reset" });
  const box = figureBox({ id: "spin", title: t.title, drawing, note: t.note, showText: ctx.t.table.show, hideText: ctx.t.table.hide, sources: ctx.refs("spin"), extra: [slider.node, el("div", { className: "button-row" }, [reset]), list] });
  const rs = (value) => `${ctx.fmt.fixed(value, 2)}\u00a0r_s`;
  function paint() {
    const v = values();
    for (const key of Object.keys(outputs)) {
      outputs[key].replaceChildren(...rich(rs(v[key])));
      outputs[key].dataset.value = String(v[key]);
    }
    drawing.redraw();
    box.setLabel(t.label(ctx.fmt.fixed(state.spin, 2)));
    box.setSummary(t.summary(ctx.fmt.fixed(state.spin, 2), rs(v.horizon), rs(v.pro), rs(v.retro)));
    box.refresh();
  }
  box.setTable(() => table({
    caption: t.tableCaption,
    head: [t.colSpin, t.horizon, t.pro, t.retro],
    rows: [0, 0.5, 0.9, 0.99, state.spin].filter((a, i, all) => all.indexOf(a) === i).sort((a, b) => a - b).map((a) => ({ dataset: { spin: String(a) }, cells: [{ th: true, text: ctx.fmt.fixed(a, 2) }, rs(kerrHorizon(a)), rs(kerrIsco(a, true)), rs(kerrIsco(a, false))] })),
  }));
  paint();
  return box.node;
}

// --- Kinds ---------------------------------------------------------------------------------------

/** Mass ranges of the kinds, as log10 of solar masses. Rounded, conventional limits. */
export const KIND_RANGES = Object.freeze({ stellar: [Math.log10(3), 2], intermediate: [2, 5], supermassive: [5, 11] });
const KIND_ORDER = Object.freeze(["stellar", "intermediate", "supermassive", "primordial"]);

export function buildKinds(ctx) {
  const t = ctx.t.fig.kinds;
  const examples = KIND_EXAMPLES.map((id) => ({ id, log: Math.log10(OBJECTS[id].massSolar) }));
  const kindOf = (log) => (log < 2 ? "stellar" : log < 5 ? "intermediate" : "supermassive");
  const drawing = responsiveSvg({
    aspect: () => 4 * 64 + 50,
    draw(w, h) {
      const left = 12;
      const right = w - 12;
      const x = scale(0, 11, left, right);
      const axisY = h - 42;
      const nodes = [];
      KIND_ORDER.forEach((kind, i) => {
        const top = 4 + i * 64;
        nodes.push(label(left, top + 12, t.kinds[kind].name, { className: "lbl strong" }), label(left, top + 27, t.kinds[kind].range, { className: "lbl small" }));
        if (kind === "primordial") {
          nodes.push(svg("rect", { x: left, y: top + 44, width: (right - left).toFixed(1), height: 10, class: "band hypothetical" }), svg("path", { d: `M ${left + 14} ${top + 42} L ${left + 2} ${top + 49} L ${left + 14} ${top + 56}`, class: "arrow" }));
        } else {
          const [a, b] = KIND_RANGES[kind];
          nodes.push(svg("rect", { x: x(a).toFixed(1), y: top + 44, width: (x(b) - x(a)).toFixed(1), height: 10, class: `band k-${kind}` }));
          for (const example of examples.filter((e) => kindOf(e.log) === kind)) nodes.push(svg("path", { d: `M ${x(example.log).toFixed(1)} ${top + 43} l 5 -8 l -10 0 Z`, class: "marker", "data-example": example.id }));
        }
      });
      nodes.push(svg("line", { x1: left, y1: axisY, x2: right, y2: axisY, class: "axis" }));
      for (const v of [0, 2, 4, 6, 8, 10]) nodes.push(svg("line", { x1: x(v).toFixed(1), y1: axisY, x2: x(v).toFixed(1), y2: axisY + 5, class: "axis" }), label(x(v), axisY + 18, v === 0 ? "1" : ctx.fmt.sci(10 ** v, 1), { anchor: v === 0 ? "start" : "middle", className: "lbl small" }));
      nodes.push(label(right, h - 5, t.axis, { anchor: "end", className: "lbl small" }));
      return nodes;
    },
  });
  const box = figureBox({ id: "kinds", title: t.title, drawing, showText: ctx.t.table.show, hideText: ctx.t.table.hide, sources: ctx.refs("kinds") });
  box.setLabel(t.label);
  box.setSummary(t.summary);
  box.setTable(() => table({
    caption: t.tableCaption,
    head: [t.colObject, t.colKind, t.colMass],
    rows: examples.map((e) => ({ dataset: { example: e.id, mass: String(OBJECTS[e.id].massSolar) }, cells: [{ th: true, text: ctx.t.objects[e.id] }, t.kinds[kindOf(e.log)].name, `${OBJECTS[e.id].estimate ? `${ctx.t.about} ` : ""}${ctx.fmt.solar(OBJECTS[e.id].massSolar)}`] })),
  }));
  return box.node;
}

// --- Lensing sketch ------------------------------------------------------------------------------

export function buildLensing(ctx) {
  const t = ctx.t.fig.lensing;
  const items = t.parts.map((part, i) => ({ n: i + 1, title: part.name, sub: part.sub }));
  const drawing = responsiveSvg({
    aspect: (w) => Math.round(Math.max(150, Math.min(210, w * 0.36))) + 10 + items.length * 34,
    draw(w) {
      const h = Math.round(Math.max(150, Math.min(210, w * 0.36)));
      const cy = h / 2;
      const eye = [24, cy];
      const hole = [(24 + w - 26) / 2, cy];
      const star = [w - 26, cy];
      const bend = h * 0.27; // the control point of each curved ray; the ray itself passes at half of this
      const ray = (dir) => svg("path", { d: `M ${star[0]} ${star[1]} Q ${hole[0]} ${cy - dir * bend} ${eye[0]} ${eye[1]}`, class: "ray" });
      // The direction a ray arrives from, extended straight back to the star's distance.
      // A curved ray arrives along the line from the eye towards its control point.
      const seen = (dir) => {
        const slope = (-dir * bend) / (hole[0] - eye[0]);
        const reach = (star[0] - eye[0]) * 0.8;
        const end = [eye[0] + reach, eye[1] + slope * reach];
        return { line: svg("line", { x1: eye[0], y1: eye[1], x2: end[0].toFixed(1), y2: end[1].toFixed(1), class: "ray seen" }), end };
      };
      const up = seen(1);
      const down = seen(-1);
      const starShape = (p, cls) => svg("path", { d: `M ${p[0]} ${p[1] - 8} L ${p[0] + 2.4} ${p[1] - 2.4} L ${p[0] + 8} ${p[1]} L ${p[0] + 2.4} ${p[1] + 2.4} L ${p[0]} ${p[1] + 8} L ${p[0] - 2.4} ${p[1] + 2.4} L ${p[0] - 8} ${p[1]} L ${p[0] - 2.4} ${p[1] - 2.4} Z`, class: cls });
      return [
        up.line,
        down.line,
        ray(1),
        ray(-1),
        svg("circle", { cx: hole[0].toFixed(1), cy: hole[1], r: Math.max(9, h * 0.09).toFixed(1), class: "hole" }),
        svg("path", { d: `M ${eye[0] - 12} ${eye[1] - 9} L ${eye[0] + 4} ${eye[1]} L ${eye[0] - 12} ${eye[1] + 9} Z`, class: "observer" }),
        starShape(star, "star"),
        starShape(up.end, "star ghost"),
        starShape(down.end, "star ghost"),
        badge(eye[0] - 4, eye[1] + 24, 1),
        badge(hole[0] - Math.max(9, h * 0.09) - 15, hole[1], 2),
        badge(star[0] - 2, star[1] + 22, 3),
        badge(up.end[0] + 20, up.end[1], 4),
        badge(down.end[0] + 20, down.end[1], 4),
        ...legendRows(items, 4, h + 8),
      ];
    },
  });
  const box = figureBox({ id: "lensing", title: t.title, drawing, note: t.note, showText: ctx.t.table.show, hideText: ctx.t.table.hide, sources: ctx.refs("lensing") });
  box.setLabel(t.label);
  box.setSummary(t.summary);
  box.setTable(() => table({ caption: t.tableCaption, head: [t.colNumber, t.colPart, t.colWhat], rows: t.parts.map((part, i) => [String(i + 1), { th: true, text: part.name }, part.sub]) }));
  return box.node;
}
