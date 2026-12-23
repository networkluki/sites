// The map section: canvas, choices and the words for the chosen place. The numbers come from hazards.js.
import { $, h } from "./dom.js?v=6739e8b288";
import { ashGrid, drawMap, toLand } from "./draw-map.js?v=6739e8b288";
import { fill, thick } from "./format.js?v=6739e8b288";
import { LAHAR_IDS, WIND_IDS, WIND_TO, ashStep, atPlace, atPlaces, survey } from "./hazards.js?v=6739e8b288";
import { LAND, PLACES } from "./terrain.js?v=6739e8b288";

export const LAYERS = Object.freeze(["ash", "hot", "mud", "lava"]);
const NO_ASH = 0.1; // mm: thinner than this counts as nothing

/** ctx: { eruption(), map(), lang(), words(), changed() }: the page's state, read when it is needed. */
export function makeMap(page) {
  const canvas = $("map-view");
  const ctx = canvas.getContext("2d");
  const show = Object.fromEntries(LAYERS.map((id) => [id, true]));
  let at = { x: PLACES[0].x, y: PLACES[0].y, id: PLACES[0].id };
  let size = { width: 0, height: 0 };
  let found = null;
  let grid = null;
  let awake = false; // the landscape is worked out the first time the map comes near the screen
  let waiting = null;

  function measure() {
    const box = $("map-stage").getBoundingClientRect();
    const width = Math.max(1, Math.round(box.width));
    const height = Math.max(1, Math.round(box.height));
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    if (canvas.width === Math.round(width * ratio) && canvas.height === Math.round(height * ratio) && size.width === width) return false;
    size = { width, height };
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return true;
  }
  function draw() {
    if (!found) return;
    const t = page.words();
    drawMap(ctx, size.width, size.height, found, grid, { show, at, wind: WIND_TO[page.map().wind], words: { mm: (mm) => thick(mm, page.lang()), wind: `${t.windShort}: ${t.winds[page.map().wind]}` } });
  }
  const ashText = (mm, t) => (mm < NO_ASH ? t.placeNoAsh : fill(t.placeAsh, { mm: thick(mm, page.lang()) }));

  function writePlace() {
    if (!found) return;
    const t = page.words();
    const here = atPlace(found, at.x, at.y);
    const hits = ["hot", "lava", "mud"].filter((key) => here[key]).map((key) => t.hits[key]);
    const name = at.id ? PLACES.find((p) => p.id === at.id).name : t.ownPlace;
    $("map-here").textContent = fill(t.mapSummary, { place: name, ash: ashText(here.ash, t), hits: hits.length ? hits.join(". ") : t.hits.none });
    $("place").value = at.id ?? "own";
    const step = ashStep(here.ash);
    for (const card of $("ash-steps").children) {
      const on = Number(card.dataset.step) === step;
      card.classList.toggle("chosen", on);
      card.querySelector(".here").hidden = !on;
    }
  }
  function writePlaces() {
    if (!found) return;
    const t = page.words();
    $("places-table").replaceChildren(
      h("thead", {}, h("tr", {}, ...t.placesCols.map((text) => h("th", { text, attrs: { scope: "col" } })))),
      h("tbody", {}, ...atPlaces(found).map((p) => h("tr", { attrs: { "data-place": p.id } },
        h("th", { text: PLACES.find((q) => q.id === p.id).name, attrs: { scope: "row" } }),
        h("td", { text: p.ash < NO_ASH ? "0" : thick(p.ash, page.lang()) }),
        ...[p.hot, p.mud, p.lava].map((hit) => h("td", { text: hit ? t.yes : t.no }))))),
    );
  }
  function compute() {
    waiting = null;
    found = survey(page.eruption(), page.map());
    grid = ashGrid(found.ashAt);
    writePlace();
    writePlaces();
    draw();
    $("map-stage").dataset.ready = "true";
  }
  /** Works everything out again on the next frame, once however many changes come before it. */
  function refresh() {
    if (!awake || waiting !== null) return;
    $("map-stage").dataset.ready = "false";
    waiting = window.requestAnimationFrame(compute);
  }
  function wake() {
    if (awake) return;
    awake = true;
    refresh();
  }
  function choose(x, y, id = null) {
    at = { x: Math.min(LAND.x0 + LAND.width, Math.max(LAND.x0, x)), y: Math.min(LAND.y0 + LAND.height, Math.max(LAND.y0, y)), id };
    writePlace();
    draw();
  }

  function language() {
    const t = page.words();
    $("wind-to").replaceChildren(...WIND_IDS.map((id) => h("option", { value: id, text: t.winds[id] })));
    $("lahar").replaceChildren(...LAHAR_IDS.map((id) => h("option", { value: id, text: t.lahars[id] })));
    $("place").replaceChildren(h("option", { value: "own", text: t.ownPlace }), ...PLACES.map((p) => h("option", { value: p.id, text: p.name })));
    $("layers").replaceChildren(...LAYERS.map((id) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: show[id], attrs: { "data-layer": id } }), h("span", { text: t.layers[id] }))));
    settings();
    writePlace();
    writePlaces();
    draw();
  }
  function settings() {
    $("wind-to").value = page.map().wind;
    $("lahar").value = page.map().lahar;
  }

  $("wind-to").addEventListener("change", () => page.changed({ wind: $("wind-to").value }));
  $("lahar").addEventListener("change", () => page.changed({ lahar: $("lahar").value }));
  $("place").addEventListener("change", () => {
    const place = PLACES.find((p) => p.id === $("place").value);
    if (place) choose(place.x, place.y, place.id);
    else choose(at.x, at.y);
  });
  $("layers").addEventListener("change", (event) => {
    const id = event.target.dataset.layer;
    if (!LAYERS.includes(id)) return;
    show[id] = event.target.checked;
    draw();
  });
  canvas.addEventListener("click", (event) => {
    const box = canvas.getBoundingClientRect();
    const { x, y } = toLand(box.width, box.height, event.clientX - box.left, event.clientY - box.top);
    const near = PLACES.find((p) => Math.hypot(p.x - x, p.y - y) < Math.max(1.5, (LAND.width / box.width) * 22));
    if (near) choose(near.x, near.y, near.id);
    else choose(x, y);
  });
  canvas.addEventListener("keydown", (event) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!move || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    choose(at.x + move[0], at.y + move[1]);
  });
  if (typeof IntersectionObserver === "function") {
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      wake();
    }, { rootMargin: "700px" });
    observer.observe($("map"));
  } else wake();
  if (typeof ResizeObserver === "function") new ResizeObserver(() => measure() && draw()).observe($("map-stage"));
  measure();
  return { refresh, language, settings, redraw: draw };
}
