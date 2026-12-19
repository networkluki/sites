// The expansion demo: a field of galaxies on a grid that stretches. Any galaxy can be chosen as
// home, with the pointer, the keyboard or the list, and from every one of them the others recede
// at speeds proportional to their distances. The numbers come from galaxies.js and cosmology.js.
import { createLoop, prefersReducedMotion, stopWhenOffscreen } from "./anim.js?v=e6bed3822c";
import { LIGHT_SPEED, MPC_IN_MLY } from "./constants.js?v=e6bed3822c";
import { LIMITS, REFERENCE, hubbleAt, parseDecimal, scaleFactor, stretchedWavelength, temperatureAt } from "./cosmology.js?v=e6bed3822c";
import { bandOf } from "./blackbody.js?v=e6bed3822c";
import { button, canvas, dataTable, h, measures, s, select, setOut, slider, tableDetails, tidy } from "./dom.js?v=e6bed3822c";
import { DASH, formatNumber, formatSig, formatWavelength, withUnit } from "./format.js?v=e6bed3822c";
import { FIELD, GALAXIES, MAX_SCALE, MIN_SCALE, SCALE_STEP, recession } from "./galaxies.js?v=e6bed3822c";
import { LINES, getLine } from "./story.js?v=e6bed3822c";

const PLAY_SECONDS = 8; // the whole range of the slider
const GRID_STEP = 100; // Mpc between grid lines at scale factor 1

export function buildExpansionDemo(ctx) {
  const { t, lang } = ctx;
  const galaxyName = (g) => t.exGalaxy(g.id);
  // anchor: where the home galaxy sits in the picture, in megaparsecs from the centre of the field.
  const model = ctx.model("expansion", () => ({ anchor: { x: GALAXIES[ctx.state.home].x, y: GALAXIES[ctx.state.home].y } }));
  const scaleOf = () => ctx.state.a / 100;
  const hubble = () => hubbleAt(REFERENCE, scaleOf());

  const host = h("div", { class: "chart interactive", id: "ex-chart", dataset: { summary: "ex-summary" } });
  const summary = h("p", { class: "chart-summary", id: "ex-summary" });
  const outputs = measures([
    ["home", t.exHome, ""],
    ["scale", t.exScale, ""],
    ["hubble", t.exHubble, ""],
    ["ratio", t.exRatio, ""],
    ["limit", t.exLimit, ""],
  ]);
  const tableHost = h("div", { id: "ex-table" });

  const scaleText = (a) => (a === 1 ? t.exScaleNow(formatNumber(a, lang, 2)) : formatNumber(a, lang, 2));
  const scale = slider({
    id: "ex-scale",
    label: t.exScaleSlider,
    min: MIN_SCALE,
    max: MAX_SCALE,
    step: SCALE_STEP,
    value: scaleOf(),
    format: scaleText,
    onInput: (v) => {
      loop.stop();
      setScale(v);
    },
  });
  const home = select({
    id: "ex-home",
    label: t.exHomeSelect,
    options: GALAXIES.map((g, i) => [String(i), galaxyName(g)]),
    value: String(ctx.state.home),
    onChange: (value) => choose(Number(value)),
  });

  function setScale(a) {
    const stepped = Math.round(Math.min(MAX_SCALE, Math.max(MIN_SCALE, a)) * 100);
    ctx.set("expansion", { a: Math.round(stepped / 5) * 5 });
    update();
  }

  // Where a galaxy is in the picture (Mpc from the centre of the field) at the current scale.
  function place(index) {
    const origin = GALAXIES[ctx.state.home];
    const g = GALAXIES[index];
    const a = scaleOf();
    return { x: model.anchor.x + a * (g.x - origin.x), y: model.anchor.y + a * (g.y - origin.y) };
  }
  const inView = (p) => Math.abs(p.x) <= FIELD.halfWidth + 20 && Math.abs(p.y) <= FIELD.halfHeight + 20;

  function choose(index) {
    if (index === ctx.state.home) return;
    loop.stop();
    // The chosen galaxy stays where it is on the screen, so that nothing jumps under the pointer.
    // If it is outside the picture (chosen from the list), it is brought to its own place instead.
    const here = place(index);
    model.anchor = inView(here) ? here : { x: GALAXIES[index].x, y: GALAXIES[index].y };
    ctx.set("expansion", { home: index });
    update();
    ctx.say(t.exChosen(GALAXIES[index].id));
  }

  const play = button(t.exPlay, () => {
    if (loop.running) {
      loop.stop();
      return;
    }
    if (scaleOf() >= MAX_SCALE) setScale(MIN_SCALE);
    progress = scaleOf();
    if (loop.start()) {
      play.textContent = t.exPause;
      play.setAttribute("aria-pressed", "true");
    }
  });
  play.id = "ex-play";
  play.setAttribute("aria-pressed", "false");
  const motionNote = h("p", { class: "hint", id: "ex-motion", text: t.exReduced });
  let progress = scaleOf();
  const loop = createLoop(
    (dt) => {
      progress = Math.min(MAX_SCALE, progress + ((MAX_SCALE - MIN_SCALE) * dt) / (PLAY_SECONDS * 1000));
      const stepped = Math.round(progress / SCALE_STEP) * SCALE_STEP;
      if (Math.round(stepped * 100) !== ctx.state.a) setScale(stepped);
      return progress < MAX_SCALE;
    },
    () => {
      play.textContent = t.exPlay;
      play.setAttribute("aria-pressed", "false");
    },
  );
  stopWhenOffscreen(loop, host);

  const reset = button(t.reset, () => {
    loop.stop();
    model.anchor = { x: GALAXIES[0].x, y: GALAXIES[0].y };
    ctx.set("expansion", { home: 0, a: 100 });
    update();
    ctx.say(t.resetDone);
  });
  reset.id = "ex-reset";

  function applyMotion() {
    const reduced = prefersReducedMotion();
    play.hidden = reduced;
    motionNote.hidden = !reduced;
    host.dataset.motion = reduced ? "reduced" : "ok";
  }

  function draw() {
    // Not taller than the window, so that the whole field can be seen at once on a phone held sideways.
    const room = Math.max(230, window.innerHeight - 100);
    const { svg, width, height } = canvas(host, { height: (w) => Math.round(Math.min(440, room, Math.max(230, w * 0.66))), label: t.exChartLabel, role: "group" });
    const px = Math.min(width / (2 * FIELD.halfWidth + 70), height / (2 * FIELD.halfHeight + 110));
    const cx = width / 2;
    const cy = height / 2;
    const toX = (mpc) => Math.round((cx + mpc * px) * 10) / 10;
    const toY = (mpc) => Math.round((cy + mpc * px) * 10) / 10;
    const a = scaleOf();
    const origin = place(ctx.state.home);

    // The grid is fixed to space: its lines are 100 Mpc apart today and move apart with the galaxies.
    const grid = s("g", { class: "space-grid", "aria-hidden": "true" });
    const stepPx = GRID_STEP * a * px;
    const homeGrid = { x: GALAXIES[ctx.state.home].x, y: GALAXIES[ctx.state.home].y };
    const firstX = toX(origin.x) - ((((homeGrid.x % GRID_STEP) + GRID_STEP) % GRID_STEP) * a * px);
    const firstY = toY(origin.y) - ((((homeGrid.y % GRID_STEP) + GRID_STEP) % GRID_STEP) * a * px);
    for (let x = firstX - Math.ceil(firstX / stepPx) * stepPx; x <= width; x += stepPx) grid.append(s("line", { x1: x.toFixed(1), x2: x.toFixed(1), y1: 0, y2: height }));
    for (let y = firstY - Math.ceil(firstY / stepPx) * stepPx; y <= height; y += stepPx) grid.append(s("line", { x1: 0, x2: width, y1: y.toFixed(1), y2: y.toFixed(1) }));

    const rows = recession(GALAXIES, ctx.state.home, a, hubble());
    const fastest = Math.max(...rows.map((r) => r.speed));
    const arrowScale = Math.min(width, height) * 0.16;
    const arrows = s("g", { class: "arrows", "aria-hidden": "true" });
    let keep = svg.querySelector("g[data-keep]");
    if (!keep) {
      keep = s("g", { "data-keep": "", class: "galaxies" });
      for (const [index, g] of GALAXIES.entries()) {
        const mark = s("g", { class: "galaxy", role: "button", tabindex: 0, "data-galaxy": g.id }, [
          s("circle", { class: "hit", r: 14 }),
          s("circle", { class: "ring", r: 11 }),
          s("ellipse", { class: "disc", rx: 7, ry: 4.2, transform: `rotate(${(index * 47) % 180})` }),
          s("circle", { class: "core", r: 2 }),
          s("text", { class: "galaxy-label", y: -13, "text-anchor": "middle", text: g.id }),
        ]);
        mark.addEventListener("click", () => choose(index));
        mark.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          choose(index);
        });
        keep.append(mark);
      }
    }
    let inside = 0;
    for (const [index, g] of GALAXIES.entries()) {
      const mark = keep.children[index];
      const p = place(index);
      const isHome = index === ctx.state.home;
      const x = toX(p.x);
      const y = toY(p.y);
      const visible = x >= 14 && x <= width - 14 && y >= 24 && y <= height - 14;
      mark.setAttribute("transform", `translate(${x} ${y})`);
      mark.classList.toggle("home", isHome);
      mark.setAttribute("aria-pressed", String(isHome));
      if (visible) mark.removeAttribute("display");
      else mark.setAttribute("display", "none");
      const row = rows.find((r) => r.index === index);
      mark.setAttribute("aria-label", isHome ? t.exHomeLabel(g.id) : t.exGalaxyLabel(g.id, formatSig(row.distance, lang, 3), formatSig(row.speed, lang, 3)));
      mark.dataset.x = String(x);
      mark.dataset.y = String(y);
      if (isHome || !visible) continue;
      inside += 1;
      const length = 10 + (row.speed / fastest) * arrowScale;
      const x2 = x + row.ux * length;
      const y2 = y + row.uy * length;
      const angle = Math.atan2(row.uy, row.ux);
      const head = [0.5, -0.5].map((side) => `${(x2 - 7 * Math.cos(angle + side)).toFixed(1)},${(y2 - 7 * Math.sin(angle + side)).toFixed(1)}`);
      arrows.append(s("line", { x1: (x + row.ux * 9).toFixed(1), y1: (y + row.uy * 9).toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1) }), s("polygon", { points: `${x2.toFixed(1)},${y2.toFixed(1)} ${head.join(" ")}` }));
    }
    svg.prepend(grid, arrows);
    // Appended only once: moving a focused element would drop the focus.
    if (!keep.parentNode) svg.append(keep);
    return { inside, rows };
  }

  function update() {
    const a = scaleOf();
    const origin = GALAXIES[ctx.state.home];
    scale.set(a, scaleText(a));
    home.control.value = String(ctx.state.home);
    const { inside, rows } = draw();
    const sorted = [...rows].sort((p, q) => p.distance - q.distance);
    const near = sorted[0];
    const far = sorted[sorted.length - 1];
    const h0 = hubble();
    const perMpc = (v) => withUnit(formatSig(v, lang, 3), t.unitKmsMpc);
    setOut(outputs, "home", galaxyName(origin));
    setOut(outputs, "scale", scaleText(a));
    setOut(outputs, "hubble", perMpc(h0));
    setOut(outputs, "ratio", perMpc(near.speed / near.distance));
    setOut(outputs, "limit", t.exLimitValue(formatSig((LIGHT_SPEED / 1000 / h0) * MPC_IN_MLY / 1000, lang, 3)));
    summary.textContent = t.exSummary(origin.id, rows.length, near.id, formatSig(near.distance, lang, 3), formatSig(near.speed, lang, 3), far.id, formatSig(far.distance, lang, 3), formatSig(far.speed, lang, 3), inside);
    tableHost.replaceChildren(
      dataTable(
        {
          caption: t.exTableCaption(origin.id),
          head: [t.exColGalaxy, t.exColDistance, t.exColLy, t.exColSpeed, t.exColRatio],
          rows: sorted.map((r) => ({
            dataset: { galaxy: r.id, distance: String(r.distance), speed: String(r.speed) },
            cells: [galaxyName(GALAXIES[r.index]), formatSig(r.distance, lang, 3), formatSig(r.distance * MPC_IN_MLY, lang, 3), formatSig(r.speed, lang, 3), formatSig(r.speed / r.distance, lang, 3)],
          })),
        },
        t.exTableCaption(origin.id),
      ),
    );
  }

  applyMotion();
  const node = h("div", { class: "demo", id: "demo-expansion" }, [
    h("div", { class: "controls" }, [home.node, scale.node]),
    h("div", { class: "button-row" }, [play, reset]),
    motionNote,
    h("figure", { class: "figure" }, [host, h("figcaption", { text: t.exCaption })]),
    summary,
    outputs,
    tableDetails(t.showTable, tableHost),
    ctx.sourceLine(["planck2018", "hubble1929", "davis2004"]),
  ]);

  return {
    node,
    draw: update,
    sync() {
      loop.stop();
      model.anchor = { x: GALAXIES[ctx.state.home].x, y: GALAXIES[ctx.state.home].y };
      update();
    },
    motionChanged: applyMotion,
    stop: () => loop.stop(),
  };
}

/** The redshift calculator: 1 + z, the scale factor then, a stretched spectral line and the temperature then. */
export function buildRedshiftDemo(ctx) {
  const { t, lang } = ctx;
  const error = h("p", { class: "error", id: "rs-error", hidden: true, attrs: { role: "alert" } });
  const input = h("input", { type: "text", id: "rs-z", inputMode: "decimal", autocomplete: "off", spellcheck: false, maxLength: 12, value: formatInput(ctx.state.zr, lang), attrs: { "aria-describedby": "rs-hint rs-error" } });
  const line = select({
    id: "rs-line",
    label: t.rsLine,
    options: LINES.map((l) => [l.id, t.rsLines[l.id]]),
    value: ctx.state.line,
    onChange: (id) => {
      ctx.set("expansion", { line: id });
      update();
    },
  });
  const outputs = measures([
    ["stretch", t.rsStretch, ""],
    ["scale", t.rsScale, ""],
    ["emitted", t.rsEmitted, ""],
    ["observed", t.rsObserved, ""],
    ["temperature", t.rsTemperature, ""],
  ]);
  const summary = h("p", { class: "chart-summary", id: "rs-summary", attrs: { role: "status" } });

  function update() {
    const parsed = parseDecimal(input.value);
    const inRange = parsed.ok && parsed.value >= LIMITS.z.min && parsed.value <= LIMITS.z.max;
    const rest = getLine(ctx.state.line).nm * 1e-9;
    input.setAttribute("aria-invalid", String(!inRange));
    error.hidden = inRange;
    setOut(outputs, "emitted", `${formatWavelength(rest, lang, 4)} (${t.bands[bandOf(rest)]})`);
    if (!inRange) {
      error.textContent = parsed.ok || parsed.code === "format" ? t.rsError(formatNumber(LIMITS.z.max, lang)) : t.errorEmpty;
      for (const key of ["stretch", "scale", "observed", "temperature"]) setOut(outputs, key, DASH);
      summary.textContent = t.rsNoResult;
      return;
    }
    const z = parsed.value;
    ctx.set("expansion", { zr: Number(z.toFixed(3)) });
    const observed = stretchedWavelength(rest, z);
    const digits = (v) => (v >= 100 ? 0 : 3);
    setOut(outputs, "stretch", formatNumber(1 + z, lang, digits(1 + z)));
    setOut(outputs, "scale", scaleFactor(z) >= 0.001 ? formatNumber(scaleFactor(z), lang, 4) : `1/${formatNumber(1 + z, lang, digits(1 + z))}`);
    setOut(outputs, "observed", `${formatWavelength(observed, lang, 4)} (${t.bands[bandOf(observed)]})`);
    setOut(outputs, "temperature", withUnit(formatSig(temperatureAt(z), lang, 4), "K"));
    summary.textContent = t.rsSummary(formatNumber(z, lang, Number.isInteger(z) ? 0 : 3), formatNumber(1 + z, lang, digits(1 + z)), formatWavelength(rest, lang, 4), formatWavelength(observed, lang, 4), t.bands[bandOf(observed)]);
  }
  input.addEventListener("input", update);
  const reset = button(t.reset, () => {
    input.value = "1";
    line.control.value = LINES[0].id;
    ctx.set("expansion", { line: LINES[0].id });
    update();
    ctx.say(t.resetDone);
  });
  reset.id = "rs-reset";

  const node = h("div", { class: "demo", id: "demo-redshift" }, [
    h("div", { class: "controls" }, [
      h("div", { class: "field" }, [h("label", { htmlFor: "rs-z", text: t.rsZ }), input, h("p", { class: "hint", id: "rs-hint", text: tidy(t.rsHint(formatNumber(LIMITS.z.max, lang))) })]),
      line.node,
    ]),
    h("div", { class: "button-row" }, [reset]),
    error,
    outputs,
    summary,
    ctx.sourceLine(["nistHydrogen", "fixsen2009"]),
  ]);
  return {
    node,
    draw: update,
    sync() {
      input.value = formatInput(ctx.state.zr, lang);
      line.control.value = ctx.state.line;
      update();
    },
  };
}

/** A number as the visitor would type it: a decimal comma in Swedish, no grouping. */
export function formatInput(value, lang) {
  const text = String(value);
  return lang === "sv" ? text.replace(".", ",") : text;
}
