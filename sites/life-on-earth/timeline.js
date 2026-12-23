// The timeline: a window onto 4.6 billion years with labels on lanes, an axis and the geological
// units as coloured bands. All positions come from time.js and logic.js; this file only draws.
import { CATEGORIES, CERTAINTIES, getEntry } from "./data/index.js?v=57f6e233dd";
import { CHART_VERSION, RANKS, UNITS, getUnit, unitsOf } from "./data/units.js?v=57f6e233dd";
import { $, h, icon, s } from "./dom.js?v=57f6e233dd";
import { ago, span, tick } from "./format.js?v=57f6e233dd";
import { fill } from "./i18n.js?v=57f6e233dd";
import { layout } from "./logic.js?v=57f6e233dd";
import { OLDEST, around, cleanWindow, isWhole, pan, place, ticks, zoom } from "./time.js?v=57f6e233dd";

export const CATEGORY_ICONS = Object.freeze({ earth: "volcano", climate: "iceberg", cells: "bacterium", plants: "conifer", animals: "fish", extinct: "meteor", humans: "human", sweden: "deer" });
const LANE = 48; // height of a lane with labels, in pixels

/** True when white text is easier to read than black on a colour (relative luminance as in WCAG). */
export function isDark(colour) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.179;
}

export function createTimeline(app) {
  const stage = $("stage");
  const buttons = new Map(); // entry id → its button, kept so that focus survives a redraw
  const measure = document.createElement("canvas").getContext("2d");
  let widths = new Map();
  let width = 0;

  const lanes = () => (window.matchMedia("(max-height: 500px)").matches ? 2 : 4);
  function labelWidth(entry) {
    if (!widths.has(entry.id)) {
      const text = measure.measureText(entry[app.lang].title).width;
      const longest = Math.max(...entry[app.lang].title.split(" ").map((word) => measure.measureText(word).width));
      const two = Math.max(text / 2 + longest / 3, longest + 4);
      const mark = entry.certainty === "established" ? 0 : 16;
      widths.set(entry.id, Math.ceil(Math.min(text <= 84 ? text + 4 : Math.max(two, 80), width < 600 ? 126 : 190)) + 42 + mark);
    }
    return widths.get(entry.id);
  }

  function setView(view, message = true) {
    app.state.view = view;
    draw();
    app.changed();
    if (message) app.say($("summary").textContent);
  }

  function drawBands() {
    const { view, scale } = app.state;
    const rows = RANKS.map((rank) => {
      const row = h("div", { class: "band-row" });
      for (const unit of unitsOf(rank)) {
        const a = Math.max(0, place(unit.from, view, scale));
        const b = Math.min(1, place(unit.to, view, scale));
        if (b - a <= 0) continue;
        const el = h("div", { class: "band", attrs: { "data-unit": unit.id }, title: unit[app.lang] });
        el.style.setProperty("--unit", unit.colour);
        el.style.setProperty("left", `${a * 100}%`);
        el.style.setProperty("width", `${(b - a) * 100}%`);
        const room = (b - a) * width;
        const need = measure.measureText(unit[app.lang]).width + 8;
        if (room >= need) el.textContent = unit[app.lang];
        else if (room >= 14) el.textContent = `${unit[app.lang][0]}${room >= 30 ? "…" : ""}`;
        if (isDark(unit.colour)) el.classList.add("dark");
        row.append(el);
      }
      return row;
    });
    $("bands").replaceChildren(...rows);
  }

  function drawMarkers(entries) {
    const { view, scale } = app.state;
    const t = app.t();
    const count = lanes();
    const { items, groups } = layout(entries, view, scale, { width, lanes: count, labelWidth });
    const nodes = [];
    const wires = [];
    const foot = (count + 1) * LANE;
    // In time order, so that Tab goes from the oldest to the youngest.
    const row = [...items.map((item) => ({ x: item.x, item })), ...groups.map((group) => ({ x: group.x, group }))].sort((a, b) => a.x - b.x);
    for (const { x, item, group } of row) {
      const lane = item ? item.lane : count;
      wires.push(s("line", { x1: x, x2: x, y1: lane * LANE + 44, y2: foot + 6 }), s("circle", { cx: x, cy: foot + 6, r: group ? 4 : 3 }));
      let button;
      if (item) {
        const { entry } = item;
        button = buttons.get(entry.id);
        if (!button) {
          button = h("button", { type: "button", attrs: { "data-entry": entry.id } });
          buttons.set(entry.id, button);
        }
        button.className = `marker cat-${entry.cat} ${entry.certainty}`;
        button.setAttribute("aria-label", `${entry[app.lang].title}, ${ago(entry.ma, app.lang)}. ${t.certs[entry.certainty]}.`);
        button.replaceChildren(icon(CATEGORY_ICONS[entry.cat]), h("span", { class: "marker-text", text: entry[app.lang].title }),
          ...(entry.certainty === "established" ? [] : [h("span", { class: `mark ${entry.certainty}` })]));
        button.style.setProperty("width", `${item.width}px`);
        button.style.setProperty("left", `${item.left}px`);
      } else {
        const ids = group.entries.map((e) => e.id);
        const middle = (group.entries[0].ma + group.entries[ids.length - 1].ma) / 2;
        button = h("button", { type: "button", class: "group", text: `+${ids.length}`, attrs: { "data-group": ids.join(" "), "aria-label": fill(t.groupLabel, { n: ids.length, time: ago(middle, app.lang) }) } });
        button.style.setProperty("left", `${group.left}px`);
      }
      button.style.setProperty("top", `${lane * LANE}px`);
      nodes.push(button);
    }
    const focused = document.activeElement;
    const box = $("markers");
    box.style.setProperty("height", `${foot}px`);
    $("wires").setAttribute("viewBox", `0 0 ${width} ${foot + 10}`);
    $("wires").style.setProperty("height", `${foot + 10}px`);
    $("wires").replaceChildren(...wires);
    // Only touch the list when it has changed: moving a focused button would drop its focus.
    if (nodes.length !== box.children.length || nodes.some((node, i) => node !== box.children[i])) box.replaceChildren(...nodes);
    if (focused && focused !== document.activeElement) (focused.isConnected ? focused : stage).focus({ preventScroll: true });
    box.classList.toggle("empty", nodes.length === 0);
    if (!nodes.length) box.append(h("p", { class: "none", text: entries.length ? t.noneHere : t.noMatch }));
    return entries.filter((e) => e.ma <= view.from && e.ma >= view.to).length;
  }

  function drawTable(entries) {
    const t = app.t();
    $("entry-rows").replaceChildren(...entries.map((entry) => h("tr", {},
      h("td", { text: ago(entry.ma, app.lang) }),
      h("td", {}, h("button", { type: "button", class: "linkish", text: entry[app.lang].title, attrs: { "data-entry": entry.id } })),
      h("td", { text: t.cats[entry.cat] }),
      h("td", {}, app.badge(entry.certainty)))));
    if (!entries.length) $("entry-rows").append(h("tr", {}, h("td", { text: t.noMatch, attrs: { colspan: "4" } })));
  }

  function draw() {
    const t = app.t();
    const { state, lang } = app;
    const entries = app.visible();
    $("tl").hidden = state.table;
    $("table-wrap").hidden = !state.table;
    if (state.table) drawTable(entries);
    else $("entry-rows").replaceChildren();
    width = Math.floor(stage.clientWidth);
    let shown = 0;
    if (!state.table && width > 0) {
      drawBands();
      shown = drawMarkers(entries);
      const marks = ticks(state.view, state.scale, (lang === "sv" ? 92 : 80) / width);
      $("axis").replaceChildren(...marks.map(({ ma, x }) => {
        const el = h("span", { class: x * width < 30 ? "tick first" : (1 - x) * width < 30 ? "tick last" : "tick", text: tick(ma, lang) });
        el.style.setProperty("left", `${x * 100}%`);
        return el;
      }));
    } else shown = entries.filter((e) => e.ma <= state.view.from && e.ma >= state.view.to).length;
    const time = span(state.view.from, state.view.to, lang);
    stage.setAttribute("aria-label", fill(t.stageLabel, { span: time }));
    $("summary").textContent = fill(t.summary, { span: time, shown, total: entries.length });
    $("scale-note").textContent = state.scale === "true" ? t.scaleNoteTrue : t.scaleNoteReadable;
    const bar = $("overview-window");
    bar.style.setProperty("left", `${(1 - state.view.from / OLDEST) * 100}%`);
    bar.style.setProperty("width", `${((state.view.from - state.view.to) / OLDEST) * 100}%`);
    for (const b of document.querySelectorAll("[data-scale]")) b.setAttribute("aria-pressed", String(b.dataset.scale === state.scale));
    for (const b of document.querySelectorAll("[data-table]")) b.setAttribute("aria-pressed", String((b.dataset.table === "1") === state.table));
    const unit = UNITS.find((u) => Math.abs(Math.min(u.from, OLDEST) - state.view.from) < u.from * 1e-3 && Math.abs(u.to - state.view.to) < Math.max(u.to * 1e-3, 1e-7));
    $("jump").value = isWhole(state.view) ? "whole" : unit?.id ?? "custom";
    $("zoom-out").disabled = isWhole(state.view);
    $("earlier").disabled = state.view.from >= OLDEST;
    $("later").disabled = state.view.to <= 0;
    // Controls that mirror the state (it may have come from a link).
    if ($("q").value !== state.q) $("q").value = state.q;
    $("cert").value = state.cert;
    for (const box of document.querySelectorAll("#cats input")) box.checked = state.cats.includes(box.value);
  }

  /** Everything that depends only on the language. */
  function setup() {
    const t = app.t();
    widths = new Map();
    measure.font = `600 13px ${getComputedStyle(document.body).fontFamily}`;
    $("jump").replaceChildren(h("option", { value: "whole", text: t.jumpWhole }), h("option", { value: "custom", text: t.jumpCustom, disabled: true, hidden: true }),
      ...RANKS.map((rank) => h("optgroup", { label: t.ranks[rank] }, ...unitsOf(rank).map((unit) => h("option", { value: unit.id, text: unit[app.lang] })))));
    $("cert").replaceChildren(h("option", { value: "all", text: t.certAll }), ...CERTAINTIES.map((c) => h("option", { value: c, text: t.certs[c] })));
    $("cats").replaceChildren(...CATEGORIES.map((cat) => h("label", { class: `check cat-${cat}` }, h("input", { type: "checkbox", value: cat }), icon(CATEGORY_ICONS[cat]), h("span", { text: t.cats[cat] }))));
    $("cert-legend").replaceChildren(...CERTAINTIES.map((c) => h("li", {}, app.badge(c), h("span", { text: ` ${t.certMeans[c]}` }))));
    $("chart-note").textContent = fill(t.chartNote, { version: CHART_VERSION });
    $("overview-label").textContent = t.overviewLabel;
    $("q").placeholder = t.searchHint;
    const { q, cats, cert } = app.state;
    if (q || cats.length || cert !== "all") $("filters").open = true;
  }

  const goTo = (id) => { const unit = getUnit(id); setView(cleanWindow(unit.from, unit.to)); };
  $("jump").addEventListener("change", (event) => { if (event.target.value === "whole") setView(cleanWindow(OLDEST, 0)); else goTo(event.target.value); });
  const zoomBy = (factor, anchor) => setView(zoom(app.state.view, factor, app.state.scale, anchor));
  const panBy = (share) => setView(pan(app.state.view, share, app.state.scale));
  $("zoom-in").addEventListener("click", () => zoomBy(2));
  $("zoom-out").addEventListener("click", () => zoomBy(0.5));
  $("earlier").addEventListener("click", () => panBy(-0.4));
  $("later").addEventListener("click", () => panBy(0.4));
  stage.addEventListener("keydown", (event) => {
    if (event.target !== stage || event.ctrlKey || event.metaKey || event.altKey) return;
    const act = { ArrowLeft: () => panBy(-0.2), ArrowRight: () => panBy(0.2), "+": () => zoomBy(2), "=": () => zoomBy(2), "-": () => zoomBy(0.5), 0: () => setView(cleanWindow(OLDEST, 0)) }[event.key];
    if (act) { event.preventDefault(); act(); }
  });

  // Dragging. A short move still counts as a press on what lies under the pointer.
  let drag = null;
  let dragged = false;
  let frame = 0;
  stage.addEventListener("pointerdown", (event) => {
    dragged = false;
    if (event.button === 0 && event.isPrimary) drag = { id: event.pointerId, x: event.clientX, view: app.state.view, moved: false, now: event.clientX };
  });
  stage.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    drag.now = event.clientX;
    if (!drag.moved && Math.abs(event.clientX - drag.x) < 8) return;
    if (!drag.moved) { drag.moved = true; stage.setPointerCapture(event.pointerId); stage.classList.add("dragging"); }
    if (!frame) frame = window.requestAnimationFrame(() => { frame = 0; if (drag?.moved) setView(pan(drag.view, (drag.x - drag.now) / width, app.state.scale), false); });
  });
  const drop = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if (drag.moved) {
      dragged = event.type === "pointerup";
      window.cancelAnimationFrame(frame);
      frame = 0;
      setView(pan(drag.view, (drag.x - drag.now) / width, app.state.scale));
    }
    drag = null;
    stage.classList.remove("dragging");
  };
  stage.addEventListener("pointerup", drop);
  stage.addEventListener("pointercancel", drop);
  stage.addEventListener("click", (event) => {
    const afterDrag = dragged && event.detail > 0; // a press with the keyboard has detail 0 and always counts
    dragged = false;
    if (afterDrag) { event.stopPropagation(); event.preventDefault(); return; }
    const band = event.target.closest("[data-unit]");
    if (band) { goTo(band.dataset.unit); return; }
    const group = event.target.closest("[data-group]");
    if (group) {
      const list = group.dataset.group.split(" ").map(getEntry);
      const [older, younger] = [Math.max(...list.map((e) => e.ma)), Math.min(...list.map((e) => e.ma))];
      const closer = zoom(app.state.view, 2.5, app.state.scale, place((older + younger) / 2, app.state.view, app.state.scale));
      const tight = around(older, younger, app.state.scale, 0.4);
      setView(tight.from - tight.to > (closer.from - closer.to) * 1.01 || older === younger ? closer : tight);
      stage.focus({ preventScroll: true });
    }
  }, true);
  stage.addEventListener("wheel", (event) => {
    if (!event.ctrlKey) return; // plain scrolling scrolls the page
    event.preventDefault();
    const box = stage.getBoundingClientRect();
    zoomBy(event.deltaY < 0 ? 1.25 : 0.8, (event.clientX - box.left) / box.width);
  }, { passive: false });

  // Filters
  const filtered = () => { draw(); app.changed(); app.say($("summary").textContent); };
  $("q").addEventListener("input", (event) => { app.state.q = event.target.value.replace(/[\u0000-\u001f\u007f]/g, ""); filtered(); });
  $("cert").addEventListener("change", (event) => { app.state.cert = event.target.value; filtered(); });
  $("cats").addEventListener("change", () => { app.state.cats = [...document.querySelectorAll("#cats input:checked")].map((el) => el.value); filtered(); });
  $("filter-reset").addEventListener("click", () => { Object.assign(app.state, { q: "", cats: [], cert: "all" }); filtered(); $("q").focus(); });
  for (const b of document.querySelectorAll("[data-scale]")) b.addEventListener("click", () => { app.state.scale = b.dataset.scale; filtered(); });
  for (const b of document.querySelectorAll("[data-table]")) b.addEventListener("click", () => { app.state.table = b.dataset.table === "1"; filtered(); });

  new ResizeObserver(() => { const now = Math.floor(stage.clientWidth); if (now > 0 && now !== width) { widths = new Map(); draw(); } }).observe(stage);
  return { setup, draw };
}
