// The journeys on the page: a marker that moves along the figure, and what happens at every stop.
import { STEP } from "./clock.js?v=6c142c7041";
import { $, h, s, setText } from "./dom.js?v=6c142c7041";
import { SHAPE_IDS } from "./figure.js?v=6c142c7041";
import { buildFigure, showFigure } from "./figureview.js?v=6c142c7041";
import { fill, fixed, timeRange } from "./format.js?v=6c142c7041";
import { FIBRES, FIBRE_IDS, HEIGHT, JOURNEY_IDS, JOURNEYS, arrival, distances, getJourney, journeyLength, pathTo, position, reflexStages, stopsOf, total, totalTime, viewOf, voluntaryKick, middle } from "./journey.js?v=6c142c7041";
import { LAYERS } from "./parts.js?v=6c142c7041";
import { makePlayer } from "./player.js?v=6c142c7041";
import { refs } from "./sections.js?v=6c142c7041";
import { VIEW_SOURCES } from "./sources.js?v=6c142c7041";

export function makeJourneys(ctx) {
  const { state } = ctx;
  let time = 0;
  let shown = -1; // the stop the card is about
  let fibre = "touch";
  let height = HEIGHT.def;
  let figure = null;
  let route = null;
  let done = null;
  let marker = null;
  const options = () => ({ height, fibre });

  const player = makePlayer({
    button: $("jo-play"), select: $("jo-speed"), stage: $("jo-stage"), isShown: () => state.view === "journey", onSpeed: ctx.saveSpeed,
    run(steps) {
      time = Math.min(journeyLength(state.journey), time + steps * STEP);
      draw();
      if (position(state.journey, time).done) { player.set(false); ctx.showPlaying(); }
    },
  });

  const d = (points) => `M${points.map(([x, y]) => `${x} ${y}`).join("L")}`;
  function buildPicture() {
    const journey = getJourney(state.journey);
    figure = buildFigure($("jo-figure"), SHAPE_IDS.filter((id) => journey.layers.includes(id)));
    showFigure(figure, { layers: LAYERS });
    figure.svg.setAttribute("viewBox", viewOf(journey.id).join(" "));
    route = s("path", { class: "route", d: d(journey.stops.flatMap((stop) => stop.path)) });
    done = s("path", { class: "route-done", d: "" });
    const dots = journey.stops.map((stop) => s("circle", { class: "route-stop", cx: stop.path.at(-1)[0], cy: stop.path.at(-1)[1], r: 4 }));
    marker = s("g", { class: `marker marker-${journey.id}` }, s("circle", { r: 15, class: "halo" }), s("circle", { r: 9, class: "core" }));
    figure.root.append(route, done, ...dots, marker);
  }

  function draw() {
    const { t } = ctx;
    const { stops } = getJourney(state.journey);
    const { index, point, moving } = position(state.journey, time);
    marker.setAttribute("transform", `translate(${point[0].toFixed(1)} ${point[1].toFixed(1)})`);
    $("view-journey").dataset.time = time.toFixed(3);
    $("view-journey").dataset.moving = String(moving);
    if (index === shown) return;
    shown = index;
    done.setAttribute("d", index ? d(stops.slice(0, index).flatMap((_, i) => pathTo(stops, i))) : "");
    const words = t.journeys[state.journey].stops[stops[index].id];
    const real = stopsOf(state.journey, options())[index].time;
    const n = { n: index + 1, total: stops.length };
    setText($("jo-n"), fill(t.stopOf, n));
    setText($("jo-name"), words[0]);
    setText($("jo-text"), words[1]);
    setText($("jo-time"), real ? timeRange(real, ctx.lang) : t.realUnknown);
    setText($("jo-label"), fill(t.journeyFigure, { ...n, stop: words[0] }));
    [...$("jo-stops").querySelectorAll("button")].forEach((b, i) => (i === index ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
    if (state.view === "journey") ctx.announce(`${fill(t.stopOf, n)}: ${words[0]}. ${words[1]}`);
    if (state.stop !== index) { state.stop = index; ctx.changed(); }
  }

  function drawCalc() {
    const { t, lang } = ctx;
    const computed = state.journey === "nerve" || state.journey === "reflex";
    const stops = stopsOf(state.journey, options());
    const names = t.journeys[state.journey].stops;
    $("jo-options").hidden = !computed;
    $("fibre-field").hidden = state.journey !== "nerve";
    $("jo-calc").hidden = !computed;
    setText($("jo-height-box").querySelector("label"), `${t.height}: ${fill(t.heightValue, { n: height })}`);
    if (state.journey === "nerve") {
      const longest = stops.reduce((a, b) => (middle(b.time) > middle(a.time) ? b : a));
      setText($("jo-calc"), fill(t.nerveCalc, { arm: fixed(distances(height).arm, lang, 2), slow: fixed(FIBRES[fibre][0], lang, fibre === "slow" ? 1 : 0), fast: fixed(FIBRES[fibre][1], lang), part: names[longest.id][0].toLowerCase() }));
    }
    if (state.journey === "reflex") setText($("jo-calc"), fill(t.reflexCalc, { reflex: timeRange(total(reflexStages(height)), lang), kick: timeRange(voluntaryKick(height), lang) }));
    $("jo-stops").replaceChildren(...stops.map((stop, i) => h("li", {}, h("button", { type: "button", class: "btn stop-btn", attrs: { "data-stop": String(i) } }, h("span", { text: `${i + 1}. ${names[stop.id][0]}` }), h("span", { class: "stop-range", text: stop.time ? timeRange(stop.time, lang) : "–" })))));
    // Invisible copies of all stops keep room for the longest one.
    for (const ghost of $("jo-stop").querySelectorAll(".ghost")) ghost.remove();
    $("jo-stop").append(...stops.map((stop, i) => h("div", { class: "ghost", attrs: { "aria-hidden": "true" } }, h("p", { text: fill(t.stopOf, { n: i + 1, total: stops.length }) }), h("p", { class: "ghost-name", text: names[stop.id][0] }), h("p", { text: names[stop.id][1] }), h("p", {}, `${t.realTime}: `, h("strong", { text: stop.time ? timeRange(stop.time, lang) : t.realUnknown })))));
    setText($("jo-total"), `${fill(t.journeyTotal, { time: timeRange(totalTime(stops), lang) })}.`);
    shown = -1;
    draw();
  }

  function goTo(index) {
    const last = getJourney(state.journey).stops.length - 1;
    time = arrival(Math.max(0, Math.min(last, index)));
    draw();
  }
  function step(direction) {
    player.set(false);
    ctx.showPlaying();
    const { index, moving } = position(state.journey, time);
    if (direction > 0) goTo(moving ? index : index + 1);
    else goTo(index - 1);
  }
  function reset() {
    time = 0;
    draw();
  }
  function play(on) {
    if (on && position(state.journey, time).done) time = 0;
    player.set(on);
    ctx.showPlaying();
  }
  function select(id) {
    state.journey = id;
    state.stop = 0;
    time = 0;
    shown = -1;
    refresh();
    ctx.changed();
  }

  function refresh() {
    const { t } = ctx;
    player.words(t, (v) => fixed(v, ctx.lang, v < 1 ? (v === 0.5 ? 1 : 2) : 0));
    $("journeys").replaceChildren(...JOURNEYS.map((j) => h("button", { type: "button", class: "btn", text: t.journeyNames[j.id], attrs: { "data-journey": j.id, "aria-pressed": String(j.id === state.journey) } })));
    $("fibre").replaceChildren(...FIBRE_IDS.map((id) => h("option", { value: id, text: t.fibres[id] })));
    $("fibre").value = fibre;
    setText($("jo-intro"), t.journeys[state.journey].intro);
    $("jo-refs").replaceChildren(refs(VIEW_SOURCES.journey, t));
    buildPicture();
    drawCalc();
  }

  Object.assign($("jo-height"), { min: HEIGHT.min, max: HEIGHT.max, step: HEIGHT.step });
  $("jo-height").value = String(height);
  $("jo-height").addEventListener("input", () => { height = Number($("jo-height").value); drawCalc(); });
  $("fibre").addEventListener("change", () => { if (FIBRE_IDS.includes($("fibre").value)) { fibre = $("fibre").value; drawCalc(); } });
  $("journeys").addEventListener("click", (event) => {
    const id = event.target.closest("[data-journey]")?.dataset.journey;
    if (!JOURNEY_IDS.includes(id)) return;
    select(id);
    $("journeys").querySelector(`[data-journey="${id}"]`).focus();
  });
  $("jo-stops").addEventListener("click", (event) => {
    const b = event.target.closest("[data-stop]");
    if (!b) return;
    player.set(false);
    ctx.showPlaying();
    goTo(Number(b.dataset.stop));
  });
  $("jo-play").addEventListener("click", () => play(!player.playing));
  $("jo-step").addEventListener("click", () => step(1));
  $("jo-previous").addEventListener("click", () => step(-1));
  $("jo-reset").addEventListener("click", reset);

  return {
    player, play, step, reset, refresh,
    /** Goes to the stop a link asks for; refresh() then draws it. */
    place() { time = state.stop ? arrival(state.stop) : 0; shown = -1; },
  };
}
