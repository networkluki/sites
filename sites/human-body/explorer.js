// The body explorer: layers, the figure, the list with search, and the card about the chosen part.
import { $, h, setText } from "./dom.js?v=6dd9f9a108";
import { REGIONS, REGION_IDS, sides } from "./figure.js?v=6dd9f9a108";
import { buildFigure, pickPart, showFigure } from "./figureview.js?v=6dd9f9a108";
import { fill } from "./format.js?v=6dd9f9a108";
import { LAYERS, PARTS, getPart, partsOf, searchParts } from "./parts.js?v=6dd9f9a108";
import { refs } from "./sections.js?v=6dd9f9a108";

export function makeExplorer(ctx) {
  const { state } = ctx;
  const figure = buildFigure($("figure"));
  let query = "";

  const inLayers = () => state.layers.flatMap(partsOf);
  const listed = () => (query.trim() ? searchParts(query, ctx.lang) : inLayers());

  function drawFigure() {
    showFigure(figure, { layers: state.layers, selected: state.part, back: state.back, region: state.region });
    const t = ctx.t;
    const part = state.part ? getPart(state.part) : null;
    const names = state.layers.map((l) => t.layers[l]).join(", ");
    setText($("figure-label"), fill(t.figureLabel, { side: state.back ? t.sideBack : t.sideFront, layers: names }) + (part ? ` ${part[ctx.lang].name}.` : ""));
    setText($("figure-caption"), part ? part[ctx.lang].name : names);
    setText($("turn"), state.back ? t.turnFront : t.turnBack);
    $("region").value = state.region;
    for (const button of $("layers").children) button.setAttribute("aria-pressed", String(state.layers.includes(button.dataset.layer)));
  }

  function drawDetail() {
    const { t, lang } = ctx;
    const box = $("detail");
    if (!state.part) { box.replaceChildren(h("p", { text: t.nothingChosen })); return; }
    const part = getPart(state.part);
    const w = part[lang];
    const other = lang === "sv" ? "en" : "sv";
    const [before, after] = t.otherNames.split("{other}");
    box.replaceChildren(
      h("h4", { id: "detail-name", text: w.name }),
      h("p", { class: "note names" }, before, h("span", { lang: other, text: part[other].name }), ...after.split("{la}").flatMap((piece, i) => (i ? [h("i", { lang: "la", text: part.la }), piece] : [piece])), ` · ${t.layers[part.layer]}`),
      h("dl", { class: "facts" }, ...[["does", w.does], ["size", w.size], ["fact", w.fact]].flatMap(([key, text]) => [h("dt", { text: t[key] }), h("dd", { text })])),
      h("p", {}, refs(part.src, t)),
      h("div", { class: "tool-row" }, h("button", { type: "button", class: "btn", id: "part-previous", text: t.previousPart }), h("button", { type: "button", class: "btn", id: "part-next", text: t.nextPart })),
    );
  }

  function drawList() {
    const { t, lang } = ctx;
    const parts = listed();
    $("part-list").replaceChildren(...parts.map((p) => h("button", { type: "button", class: "btn part-btn", text: p[lang].name, attrs: { "data-choose": p.id, "aria-pressed": String(p.id === state.part) } })));
    setText($("part-count"), parts.length ? fill(query.trim() ? t.partCount : t.partCountLayers, { n: parts.length }) : t.partNone);
  }
  const markList = () => { for (const b of $("part-list").children) b.setAttribute("aria-pressed", String(b.dataset.choose === state.part)); };

  /** Is the middle of the chosen part inside the part of the figure that is shown? */
  function inRegion() {
    const [x, y, w, height] = REGIONS[state.region];
    return [...figure.groups.get(state.part).querySelectorAll(".area, .line")].some((el) => {
      const b = el.getBBox();
      const cx = b.x + b.width / 2;
      const px = el.hasAttribute("transform") !== state.back ? 400 - cx : cx;
      return px >= x && px <= x + w && b.y + b.height / 2 >= y && b.y + b.height / 2 <= y + height;
    });
  }

  function choose(id) {
    const part = getPart(id);
    const before = state.layers.join();
    state.part = id;
    if (!state.layers.includes(part.layer)) state.layers = $("combine").checked ? LAYERS.filter((l) => state.layers.includes(l) || l === part.layer) : [part.layer];
    const seen = sides(id);
    if (state.back && !seen.back) state.back = false;
    if (!state.back && !seen.front) state.back = true;
    drawFigure();
    if (!inRegion()) { state.region = "whole"; drawFigure(); }
    drawDetail();
    if (before !== state.layers.join() && !query.trim()) drawList();
    else markList();
    ctx.announce(fill(ctx.t.chosen, { name: part[ctx.lang].name, does: part[ctx.lang].does }));
    ctx.changed();
  }

  function setLayer(layer) {
    if ($("combine").checked) {
      const next = LAYERS.filter((l) => state.layers.includes(l) !== (l === layer));
      if (next.length) state.layers = next;
    } else state.layers = [layer];
    if (state.part && !state.layers.includes(getPart(state.part).layer)) state.part = null;
    drawFigure();
    drawDetail();
    drawList();
    ctx.changed();
  }
  function turn() {
    state.back = !state.back;
    if (state.part && !sides(state.part)[state.back ? "back" : "front"]) { state.part = null; drawDetail(); markList(); }
    drawFigure();
    ctx.changed();
  }

  $("layers").addEventListener("click", (event) => { const b = event.target.closest("[data-layer]"); if (b) setLayer(b.dataset.layer); });
  $("part-list").addEventListener("click", (event) => { const b = event.target.closest("[data-choose]"); if (b) choose(b.dataset.choose); });
  $("figure").addEventListener("click", (event) => { const id = pickPart($("figure"), event.clientX, event.clientY); if (id) choose(id); });
  $("part-q").addEventListener("input", () => { query = $("part-q").value; drawList(); });
  $("region").addEventListener("change", () => { if (REGION_IDS.includes($("region").value)) { state.region = $("region").value; drawFigure(); ctx.changed(); } });
  $("turn").addEventListener("click", turn);
  $("combine").addEventListener("change", () => {
    if ($("combine").checked || state.layers.length === 1) return;
    state.layers = [state.part ? getPart(state.part).layer : state.layers[0]];
    drawFigure();
    drawList();
    ctx.changed();
  });
  $("detail").addEventListener("click", (event) => {
    const id = event.target.closest("button")?.id;
    if (id !== "part-next" && id !== "part-previous") return;
    const parts = inLayers();
    const at = parts.findIndex((p) => p.id === state.part);
    choose(parts[(at + (id === "part-next" ? 1 : -1) + parts.length) % parts.length].id);
    $(id).focus();
  });

  return {
    turn,
    /** Everything again: after a change of language or a new link. */
    refresh() {
      const { t } = ctx;
      if (state.layers.length > 1) $("combine").checked = true;
      $("part-q").placeholder = t.searchPlaceholder;
      $("layers").replaceChildren(...LAYERS.map((l) => h("button", { type: "button", class: `btn layer-btn layer-${l}`, attrs: { "data-layer": l } }, h("span", { class: "dot" }), h("span", { text: t.layers[l] }))));
      $("region").replaceChildren(...REGION_IDS.map((id) => h("option", { value: id, text: t.regions[id] })));
      if (state.part) {
        const seen = sides(state.part);
        if (!seen[state.back ? "back" : "front"]) state.back = !state.back;
      }
      drawFigure();
      if (state.part && !inRegion()) { state.region = "whole"; drawFigure(); }
      drawDetail();
      drawList();
    },
    count: PARTS.length,
  };
}
