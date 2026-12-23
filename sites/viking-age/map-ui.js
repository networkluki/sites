// The voyage map: draws the route, moves the ship and shows the times. The state is owned by app.js.
import { claimsAt } from "./claims.js?v=655997b2db";
import { advance, nextStop, previousStop, reached } from "./clock.js?v=655997b2db";
import { $, h, s } from "./dom.js?v=655997b2db";
import { daySpan, fill, fixed, monthSpan, roughDays, roughKm } from "./format.js?v=655997b2db";
import { LEGS, PLACE_AT } from "./geo-routes.js?v=655997b2db";
import { UI } from "./i18n.js?v=655997b2db";
import { LAKES, LAND } from "./outlines.js?v=655997b2db";
import { PLACES } from "./places.js?v=655997b2db";
import { WHOLE, project, viewFor } from "./projection.js?v=655997b2db";
import { CAMEL, CHECKS, HAUL, NIGHTS, PORTAGES, RIVER, SHIP_IDS, SPEED, WINDS, at, runCheck, stopShares, voyage } from "./voyage.js?v=655997b2db";
import { fillClaims, fillTable, refs, tags } from "./view.js?v=655997b2db";

const ROUTE_ORDER = ["dnieper", "volga", "atlantic", "irish", "channel", "ohthere", "wulfstan"];
const OPTIONS = [["ship", SHIP_IDS, "ships"], ["wind", WINDS, "winds"], ["night", NIGHTS, "nights"], ["portage", PORTAGES, "portages"]];
// The outlines were cut at 62° west, 56° east, 28° and 74° north. What lies outside is shown as "not drawn".
const EDGE = [...Array.from({ length: 60 }, (_, i) => [-62 + i * 2, 74]), ...Array.from({ length: 60 }, (_, i) => [56 - i * 2, 28])];
const pathOf = (line) => `M${line.map((p) => project(p).map((v) => v.toFixed(1)).join(" ")).join("L")}`;
const range = ([low, high], lang) => (low === high ? fixed(low, lang) : `${fixed(low, lang, Number.isInteger(low) ? 0 : 1)}–${fixed(high, lang, Number.isInteger(high) ? 0 : 1)}`);

export function makeMap({ state, changed, reduced }) {
  let share = 0;
  let playing = false;
  let last = null;
  let frame = 0;
  let shares = [0, 1];
  let shownStop = -1;
  let ratio = 1.6;
  const settings = () => state.voyage;
  const lang = () => state.lang;
  const t = () => UI[state.lang];
  const stopsOf = () => [LEGS[settings().route][0].from, ...LEGS[settings().route].map((l) => l.to)];
  const name = (id) => t().places[id][0];

  // --- Drawing -------------------------------------------------------------------------------------------
  const svg = s("svg", { class: "map-svg", preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true", focusable: "false" });
  const land = s("g", { class: "m-land" }, ...LAND.map((d) => s("path", { d })));
  const lakes = s("g", { class: "m-lake" }, ...LAKES.map((d) => s("path", { d })));
  const beyond = s("path", { class: "m-beyond", d: `M-3000 -3000H3000V3000H-3000ZM${EDGE.map((p) => project(p).map((v) => v.toFixed(1)).join(" ")).join("L")}Z` });
  const lines = s("g", { class: "m-lines" });
  const dots = s("g", { class: "m-dots" });
  const ship = s("g", { class: "m-ship" }, s("circle", { r: 13 }), s("path", { d: "M-9 2Q0 9 9 2L7 1H-7ZM-1 -10V1H1V-10ZM2 -9Q8 -5 2 -1Z" }));
  svg.append(land, lakes, beyond, lines, dots, ship);
  $("map-stage").replaceChildren(svg);

  function currentView() {
    if ($("whole").checked) return { ...WHOLE };
    const points = LEGS[settings().route].flatMap((leg) => leg.line.map(project));
    return viewFor(points, ratio);
  }
  function drawRoute() {
    const box = $("map-stage").getBoundingClientRect();
    if (box.width && box.height) ratio = box.width / box.height;
    const view = currentView();
    // The whole map keeps its shape; a route view is cut to the shape of the stage.
    svg.setAttribute("preserveAspectRatio", $("whole").checked ? "xMidYMid meet" : "xMidYMid slice");
    svg.setAttribute("viewBox", [view.x, view.y, view.w, view.h].map((v) => v.toFixed(1)).join(" "));
    // Sizes in the map are given for a stage of 100 units; this keeps signs and words readable at any zoom.
    const unit = ($("whole").checked ? Math.max(view.w / (box.width || 360), view.h / (box.height || 225)) : view.w / (box.width || 360)) || 1;
    svg.dataset.unit = unit.toFixed(3);
    const legs = LEGS[settings().route];
    lines.replaceChildren(
      ...legs.map((leg) => {
        const line = s("path", { d: pathOf(leg.line), class: `m-line m-${leg.kind}` });
        line.style.setProperty("stroke-width", `${(3 * unit).toFixed(2)}px`);
        if (leg.kind !== "sea") line.style.setProperty("stroke-dasharray", { up: [5, 3], down: [5, 3], portage: [1, 3], land: [1, 5] }[leg.kind].map((v) => (v * unit).toFixed(2)).join(" "));
        return line;
      }),
    );
    const stops = stopsOf();
    // A word may not lie on a stop, nor on another word.
    const placed = stops.map((id, i) => project(PLACE_AT[id] ?? legs[i - 1].line[legs[i - 1].line.length - 1]).map((v) => v / unit)).map(([x, y]) => [x - 7, y - 7, x + 7, y + 7]);
    dots.replaceChildren(
      ...stops.map((id, i) => {
        const [x, y] = project(PLACE_AT[id] ?? legs[i - 1].line[legs[i - 1].line.length - 1]);
        const minor = !PLACE_AT[id];
        const group = s("g", { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${unit.toFixed(4)})`, class: `m-stop${minor ? " minor" : ""}`, "data-stop": i }, s("circle", { r: minor ? 3.5 : 6 }));
        if (minor || $("whole").checked) return group;
        // The word goes to the side with room, and is left out where it would lie on another one.
        const words = name(id).replace(/ \(.*/, "");
        const wide = words.length * 7.4 + 6;
        const right = (view.x + view.w - x) / unit;
        const left = (x - view.x) / unit;
        const px = x / unit;
        const py = y / unit;
        const tries = [[15, 4, "start"], [-15, 4, "end"], [0, -17, "middle"], [0, 26, "middle"]];
        for (const [dx, dy, anchor] of tries) {
          const x0 = px + dx - (anchor === "end" ? wide : anchor === "middle" ? wide / 2 : 0);
          const box2 = [x0, py + dy - 12, x0 + wide, py + dy + 4];
          if (x0 < px - left + 2 || x0 + wide > px + right - 2) continue;
          if (box2[1] < view.y / unit + 2 || box2[3] > (view.y + view.h) / unit - 2) continue;
          if (placed.some((b) => box2[0] < b[2] && box2[2] > b[0] && box2[1] < b[3] && box2[3] > b[1])) continue;
          placed.push(box2);
          group.append(s("text", { x: dx, y: dy, "text-anchor": anchor }));
          group.lastChild.textContent = words;
          break;
        }
        return group;
      }),
    );
    ship.dataset.unit = unit.toFixed(4);
  }

  // --- What changes while it plays ----------------------------------------------------------------------
  function place() {
    const now = at(settings(), share);
    const [x, y] = project(now.point);
    ship.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${ship.dataset.unit ?? 1})`);
    const index = reached(shares, share);
    const on = Math.abs(shares[index] - share) < 1e-6;
    const stops = stopsOf();
    const where = on ? fill(t().atStop, { place: name(stops[index]) }) : fill(t().between, { from: name(stops[index]), to: name(stops[index + 1]) });
    const [a, b] = now.days.map(roughDays);
    const day = share === 0 ? t().soFarStart : fill(a === b ? t().soFarSame : t().soFar, { days: daySpan(now.days, lang()).replace(/\s(days?|dygn)/g, "").replace("\u00a0", " ") });
    $("map-now").replaceChildren(h("strong", { text: where }), h("br"), h("span", { text: day }));
    $("map").dataset.share = share.toFixed(5);
    $("map").dataset.stop = String(index);
    $("map").dataset.on = on ? "1" : "0";
    if (index !== shownStop) {
      shownStop = index;
      showStop(index);
    }
    return where;
  }
  function showStop(index) {
    const id = stopsOf()[index];
    const [title, text, goods] = t().places[id];
    $("stop-card").replaceChildren(
      h("h3", { text: title }),
      h("p", { text }),
      ...(goods ? [h("p", {}, h("strong", { text: `${t().goods}: ` }), goods)] : []),
      h("p", { class: "tags" }, ...tags(PLACES[id], lang())),
    );
    for (const button of $("stops").querySelectorAll("button")) {
      if (Number(button.dataset.stop) === index) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    }
    for (const dot of dots.children) dot.classList.toggle("here", Number(dot.dataset.stop) === index);
  }
  function buttons() {
    $("play").classList.toggle("is-playing", playing);
    $("play-label").textContent = playing ? t().pause : share >= 1 ? t().again : t().play;
    document.documentElement.dataset.playing = playing ? "true" : "false";
  }
  function summary() {
    const trip = voyage(settings());
    $("map-summary").textContent = fill(t().mapSummary, { route: t().routes[settings().route], where: $("map-now").firstChild.textContent, total: fill(t().total, { days: daySpan(trip.days, lang()) }), km: fill(t().totalKm, { km: roughKm(trip.km, lang()) }) });
  }
  function tick(time) {
    frame = 0;
    if (!playing) return;
    const before = reached(shares, share);
    share = advance(share, last === null ? 0 : time - last);
    last = time;
    place();
    if (reached(shares, share) !== before) changed("stop", { route: settings().route, index: reached(shares, share), last: shares.length - 1 });
    if (share >= 1) stop();
    else frame = requestAnimationFrame(tick);
  }
  function halt() {
    playing = false;
    last = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
  function stop() {
    halt();
    buttons();
    summary();
  }
  function go(to) {
    stop();
    share = to;
    place();
    buttons();
    summary();
    changed("stop", { route: settings().route, index: reached(shares, share), last: shares.length - 1 });
  }
  function toggle() {
    if (playing) return stop();
    if (share >= 1) share = 0;
    if (reduced()) return go(nextStop(shares, share)); // no movement: one stop at a time
    playing = true;
    last = null;
    buttons();
    frame = requestAnimationFrame(tick);
    return undefined;
  }

  // --- What changes with the settings or the language ----------------------------------------------------
  function times() {
    const trip = voyage(settings());
    shares = stopShares(settings());
    const months = monthSpan(trip.days, lang());
    $("map-total").replaceChildren(
      h("strong", { text: fill(months ? t().totalMonths : t().total, { days: daySpan(trip.days, lang()), months }) }),
      h("br"),
      h("span", { text: fill(t().totalKm, { km: roughKm(trip.km, lang()) }) }),
    );
    const far = ["dnieper", "volga", "atlantic"].includes(settings().route);
    $("map-warning").textContent = settings().wind === "against" ? t().headNote : far && trip.days[1] > 180 ? t().winterNote : "";
    fillTable(
      $("legs-table"), t().legsHead,
      trip.legs.map((leg) => [`${name(leg.from)} – ${name(leg.to)}`, t().kinds[leg.kind], roughKm(leg.km, lang()), daySpan(leg.days, lang())]),
    );
    for (const [key] of OPTIONS) $(`o-${key}`).value = settings()[key];
    $("route").value = settings().route;
    $("o-portage").disabled = !trip.legs.some((l) => l.kind === "portage");
  }
  function render() {
    halt();
    const stops = stopsOf();
    $("stops").replaceChildren(
      ...stops.map((id, i) => {
        const button = h("button", { type: "button", class: "btn", text: name(id), attrs: { "data-stop": i } });
        button.addEventListener("click", () => go(shares[i]));
        return h("li", {}, button);
      }),
    );
    times();
    drawRoute();
    shownStop = -1;
    place();
    buttons();
    summary();
    claims();
  }
  function claims() {
    fillClaims($("route-claims"), claimsAt(settings().route), state);
  }
  function build() {
    const text = t();
    $("route").replaceChildren(...ROUTE_ORDER.map((id) => h("option", { value: id, text: text.routes[id] })));
    $("map-options").replaceChildren(
      ...OPTIONS.map(([key, ids, words]) => {
        const select = h("select", { id: `o-${key}` }, ...ids.map((id) => h("option", { value: id, text: text[words][id] })));
        select.addEventListener("change", () => set(key, select.value));
        return h("label", { class: "option-field", attrs: { for: `o-${key}` } }, h("span", { text: text[key] }), select);
      }),
    );
    $("assumptions-list").replaceChildren(
      ...text.assumptions.map((line) =>
        h("li", { text: fill(line, { long: range(SPEED.long.fair.slice(0, 2), state.lang), cargo: range(SPEED.cargo.fair.slice(0, 2), state.lang), small: range(SPEED.small.fair.slice(0, 2), state.lang), up: range(RIVER.up, state.lang), down: range(RIVER.down, state.lang), drag: range(HAUL.drag, state.lang), change: range(HAUL.change, state.lang), camel: range(CAMEL, state.lang) }) }),
      ),
    );
    $("assumptions-sources").replaceChildren(...tags({ evidence: ["research"], sources: ["vsm", "edberg", "naturalearth"] }, state.lang));
    fillTable(
      $("checks-table"), text.checksHead,
      CHECKS.map((check) => {
        const result = runCheck(check);
        const set = check.settings;
        return [text.checks[check.id], `${text.ships[set.ship]}, ${text.winds[set.wind].toLowerCase()}, ${text.nights[set.night].toLowerCase()}`, text.checksSource[check.id],
          h("span", {}, `${daySpan(result.model, state.lang)}. `, h("strong", { text: result.fits ? text.fits : text.fitsNot }))];
      }),
    );
    $("checks-sources").replaceChildren(...refs(["orosius", "vsm"], state.lang));
    render();
  }
  function set(key, value) {
    const kept = key === "route" ? 0 : reached(shares, share);
    state.voyage = { ...state.voyage, [key]: value };
    if (key === "route") {
      share = 0;
      render();
    } else {
      stop();
      times();
      share = shares[kept]; // stay at the stop, though its share of the time has changed
      place();
      buttons();
      summary();
    }
    changed("voyage", { key });
  }

  $("route").addEventListener("change", () => set("route", $("route").value));
  $("whole").addEventListener("change", () => {
    drawRoute();
    place();
    showStop(shownStop);
  });
  $("play").addEventListener("click", toggle);
  $("next").addEventListener("click", () => go(nextStop(shares, share)));
  $("previous").addEventListener("click", () => go(previousStop(shares, share)));
  $("restart").addEventListener("click", () => go(0));
  $("map-stage").addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const act = { ArrowRight: () => go(nextStop(shares, share)), ArrowDown: () => go(nextStop(shares, share)), ArrowLeft: () => go(previousStop(shares, share)), ArrowUp: () => go(previousStop(shares, share)), Home: () => go(0), End: () => go(1), " ": toggle }[event.key];
    if (!act) return;
    event.preventDefault();
    act();
  });
  // A tap on the map goes to the nearest stop within a finger's width.
  $("map-stage").addEventListener("click", (event) => {
    let best = null;
    for (const dot of dots.children) {
      const box = dot.firstChild.getBoundingClientRect();
      const d = Math.hypot(box.left + box.width / 2 - event.clientX, box.top + box.height / 2 - event.clientY);
      if (d < 26 && (!best || d < best.d)) best = { d, i: Number(dot.dataset.stop) };
    }
    if (best) go(shares[best.i]);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && playing) stop();
  });
  new ResizeObserver(() => {
    const box = $("map-stage").getBoundingClientRect();
    if (box.width && Math.abs(box.width / box.height - ratio) + Math.abs((Number(svg.dataset.width) || 0) - box.width) > 0.02) {
      svg.dataset.width = String(box.width);
      drawRoute();
      place();
      showStop(shownStop);
    }
  }).observe($("map-stage"));
  return { build, render, claims, stop };
}
