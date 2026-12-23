// The two world maps on the page: continents through time, and the plates of today.
import { seenBoth } from "./challenges.js?v=7074266cf0";
import { $, h } from "./dom.js?v=7074266cf0";
import { drawPaleo, drawToday, eventAt } from "./draw-map.js?v=7074266cf0";
import { drawLatitude } from "./draw-small.js?v=7074266cf0";
import { fill, fixed, latitude } from "./format.js?v=7074266cf0";
import { clamp, compass, makeView, plateVelocity, unproject, wrapLon } from "./geo.js?v=7074266cf0";
import { FUTURES, FUTURE_IDS, OLDEST, STEPS, SWEDEN_LATITUDES, clampTime, swedenAt } from "./paleo.js?v=7074266cf0";
import { EVENT_WORDS, PLATE_WORDS } from "./places-text.js?v=7074266cf0";
import { POLES } from "./plates-data.js?v=7074266cf0";
import { refs } from "./sections.js?v=7074266cf0";
import { addPart, dragging, surface, wake } from "./surface.js?v=7074266cf0";
import { EVENTS, EVENT_IDS, PLATE_AT, PLATE_IDS, plateAt, plateNumbers } from "./world-facts.js?v=7074266cf0";

const YEARS_PER_SECOND = 22; // million years per second when the continents play
const MIDDLE = Object.freeze({ novo: 180, aurica: -150 });

/** A map that can be turned: shared by both maps. */
function turning(canvas, view, redraw, onTap) {
  dragging(canvas, {
    onMove: (dx, dy) => {
      const k = view.kind === "globe" ? 110 / Math.min(canvas.clientWidth, canvas.clientHeight) : 360 / canvas.clientWidth;
      view.lon = wrapLon(view.lon - dx * k);
      if (view.kind === "globe") view.lat = clamp(view.lat + dy * k, -90, 90);
      redraw();
    },
    onTap,
  });
  canvas.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const [dx, dy] = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[event.key] ?? [0, 0];
    if (!dx && !(dy && view.kind === "globe")) return;
    event.preventDefault();
    view.lon = wrapLon(view.lon + dx);
    view.lat = clamp(view.lat + dy, -90, 90);
    redraw();
  });
}
function kindButtons(box, view, redraw) {
  box.addEventListener("click", (event) => {
    const kind = event.target.closest("[data-kind]")?.dataset.kind;
    if (!kind) return;
    view.kind = kind;
    for (const b of box.children) b.setAttribute("aria-pressed", String(b.dataset.kind === kind));
    redraw();
  });
}

export function makeTime(app) {
  const canvas = $("paleo");
  const { state } = app;
  const view = { kind: "map", lon: 0, lat: 15 };
  const seen = [];
  let playing = false;
  let exact = 0;
  let names = true;
  let saidAt = null;

  const when = () => {
    const t = app.t().when;
    return state.time === 0 ? t.now : fill(state.time < 0 ? t.past : t.future, { n: fixed(Math.abs(state.time), app.lang()) });
  };
  function draw() {
    const { ctx, width, height } = surface(canvas);
    const t = app.t();
    drawPaleo(ctx, makeView({ ...view, width, height }), { time: playing ? exact : state.time, future: state.future, names, words: { blocks: t.blocks, seas: t.seas, sweden: t.sweden } });
  }
  function drawChart() {
    const { ctx, width, height } = surface($("latitude"));
    drawLatitude(ctx, width, height, { rows: SWEDEN_LATITUDES, time: state.time, words: app.t() });
  }
  function texts() {
    const t = app.t();
    $("when").textContent = when();
    $("time").value = String(state.time);
    $("time").setAttribute("aria-valuetext", when());
    const era = t.eras.find(([limit]) => state.time <= limit);
    $("era").textContent = era ? era[1] : t.futureText[state.future];
    $("hypothesis").hidden = state.time <= 0;
    const [, lat] = swedenAt(state.time, state.future);
    $("paleo-sweden").textContent = fill(t.paleoSummary, { when: when(), lat: latitude(lat, app.lang()) });
    canvas.setAttribute("aria-label", fill(t.paleoLabel, { when: when() }));
    for (const b of $("time-steps").children) b.setAttribute("aria-pressed", String(Number(b.dataset.time) === state.time));
    $("time-play").classList.toggle("is-playing", playing);
    $("time-play-label").textContent = playing ? t.pause : t.play;
  }
  function setTime(value) {
    const time = clampTime(value, state.future);
    if (time <= 0 && state.time > 0 && Object.values(MIDDLE).includes(view.lon)) view.lon = 0;
    state.time = time;
    if (seen[seen.length - 1] !== time) {
      seen.push(time);
      if (seen.length > 1500) seen.splice(1, 500);
      if (seenBoth(seen)) app.solve("times");
    }
    texts();
    draw();
    drawChart();
    app.changed();
  }
  function setPlaying(on) {
    if (on && state.time >= FUTURES[state.future]) setTime(OLDEST);
    playing = on;
    exact = state.time;
    texts();
    if (!on) {
      draw();
      app.say($("paleo-sweden").textContent);
    }
    wake();
  }
  addPart({
    canvas,
    active: () => playing,
    frame: (ms) => {
      exact = Math.min(FUTURES[state.future], exact + (Math.min(100, ms) / 1000) * YEARS_PER_SECOND);
      const whole = Math.floor(exact);
      if (whole !== state.time) setTime(whole);
      else draw();
      if (exact >= FUTURES[state.future]) setPlaying(false);
    },
    draw,
  });
  addPart({ canvas: $("latitude"), draw: drawChart });
  turning(canvas, view, draw, () => {});
  kindButtons($("paleo-kind"), view, draw);
  $("time").min = String(OLDEST);
  $("time").addEventListener("input", () => {
    playing = false;
    setTime(Number($("time").value));
  });
  $("time").addEventListener("change", () => {
    if (saidAt !== state.time) app.say($("paleo-sweden").textContent);
    saidAt = state.time;
  });
  $("time-play").addEventListener("click", () => setPlaying(!playing));
  $("time-steps").replaceChildren(...STEPS.map((time) => h("button", { type: "button", class: "btn", attrs: { "data-time": String(time), "aria-pressed": "false" } })));
  $("time-steps").addEventListener("click", (event) => {
    const b = event.target.closest("[data-time]");
    if (!b) return;
    playing = false;
    setTime(Number(b.dataset.time));
  });
  $("names").addEventListener("change", () => {
    names = $("names").checked;
    draw();
  });
  $("future").replaceChildren(...FUTURE_IDS.map((id) => h("option", { value: id })));
  function limit() {
    $("time").max = String(FUTURES[state.future]);
  }
  $("future").addEventListener("change", () => {
    playing = false;
    state.future = $("future").value;
    limit();
    view.lon = MIDDLE[state.future] ?? 0;
    setTime(FUTURES[state.future]);
    app.say($("paleo-sweden").textContent);
  });

  return {
    translate() {
      const t = app.t();
      for (const o of $("future").options) o.textContent = t.futures[o.value];
      $("future").value = state.future;
      limit();
      for (const b of $("time-steps").children) {
        const n = Number(b.dataset.time);
        b.textContent = n === 0 ? t.when.now : `−${-n}`;
        b.setAttribute("aria-label", n === 0 ? t.when.now : fill(t.when.past, { n: -n }));
      }
      $("latitude-rows").replaceChildren(...SWEDEN_LATITUDES.map(([time, lat]) => h("tr", {}, h("td", { text: fixed(-time, app.lang()) }), h("td", { text: latitude(lat, app.lang()) }))));
      texts();
      draw();
      drawChart();
    },
    /** Takes over a state that came from a link. */
    refresh() {
      playing = false;
      view.lon = state.time > 0 ? (MIDDLE[state.future] ?? 0) : 0;
      limit();
      $("future").value = state.future;
      setTime(state.time);
    },
  };
}

export function makeToday(app) {
  const canvas = $("now");
  const { state } = app;
  const view = { kind: "map", lon: 0, lat: 20 };
  const show = { arrows: true, volcanoes: true, events: true };
  let tapped = null; // where on the plate the visitor clicked

  function draw() {
    const { ctx, width, height } = surface(canvas);
    const lang = app.lang();
    const plates = Object.fromEntries(PLATE_IDS.map((id) => [id, PLATE_WORDS[id][lang][2]]));
    drawToday(ctx, makeView({ ...view, width, height }), { plate: state.plate, event: state.event, show, words: { plates } });
  }
  const date = (text) => {
    const lang = app.lang() === "sv" ? "sv-SE" : "en-GB";
    const [y, m, d] = text.split("-").map(Number);
    if (!m) return fill(app.t().yearAD, { y });
    return new Intl.DateTimeFormat(lang, { year: "numeric", month: "long", ...(d ? { day: "numeric" } : {}), timeZone: "UTC" }).format(Date.UTC(y, m - 1, d || 1));
  };
  function texts() {
    const t = app.t();
    const lang = app.lang();
    const box = $("now-info");
    $("plate").value = state.plate ?? "";
    $("event").value = state.event ?? "";
    const event = EVENTS.find((e) => e.id === state.event);
    if (event) {
      const [name, text] = EVENT_WORDS[event.id][lang];
      const facts = [t.kinds[event.kind], event.date ? date(event.date) : null, event.m ? fill(t.magnitude, { m: fixed(event.m, lang, 1) }) : null].filter(Boolean).join(" · ");
      box.replaceChildren(h("h3", { text: name }), h("p", { class: "facts", text: facts }), h("p", { text }), ...(event.type ? [h("p", { text: `${t.types[event.type]}.` })] : []), h("p", {}, refs(event.src, t)));
    } else if (state.plate) {
      const [name, text] = PLATE_WORDS[state.plate][lang];
      const n = plateNumbers(state.plate);
      const v = plateVelocity(POLES[state.plate], tapped ?? PLATE_AT[state.plate]);
      box.replaceChildren(h("h3", { text: name }), h("p", { text }), h("p", { text: fill(t.plateFacts, { area: fixed(n.area, lang, n.area < 10 ? 1 : 0), share: fixed(n.share, lang, n.share < 1 ? 1 : 0), speed: fixed(n.speed, lang, 1) }) }),
        h("p", { text: fill(t.plateHere, { speed: fixed(v.speed, lang, 1), dir: t.dirs[compass(v.bearing)] }) }), h("p", {}, refs(["morvel", "pb2002"], t)));
    } else box.replaceChildren(h("p", { text: t.nowEmpty }));
  }
  /** Turns the globe towards what is chosen. */
  function face() {
    const target = state.event ? EVENTS.find((e) => e.id === state.event).at : state.plate ? PLATE_AT[state.plate] : null;
    if (target && view.kind === "globe") [view.lon, view.lat] = [target[0], clamp(target[1], -60, 60)];
    draw();
  }
  function choose({ plate = null, event = null, at = null, turn = false }) {
    Object.assign(state, { plate, event });
    tapped = at;
    texts();
    if (turn) face();
    else draw();
    app.changed();
  }
  turning(canvas, view, draw, (x, y) => {
    const v = makeView({ ...view, width: canvas.clientWidth, height: canvas.clientHeight });
    const event = show.events ? eventAt(v, x, y, 16) : null;
    const at = unproject(v, x, y);
    if (event) choose({ event });
    else if (at) choose({ plate: plateAt(at), at });
  });
  addPart({ canvas, draw });
  kindButtons($("now-kind"), view, face);
  for (const key of Object.keys(show)) {
    $(`show-${key}`).addEventListener("change", () => {
      show[key] = $(`show-${key}`).checked;
      draw();
    });
  }
  const options = (select, ids, name, first) => {
    const sorted = ids.map((id) => [id, name(id)]).sort((a, b) => a[1].localeCompare(b[1], app.lang()));
    select.replaceChildren(h("option", { value: "", text: first }), ...sorted.map(([value, text]) => h("option", { value, text })));
  };
  $("plate").addEventListener("change", () => choose({ plate: $("plate").value || null, turn: true }));
  $("event").addEventListener("change", () => choose({ event: $("event").value || null, turn: true }));
  return {
    translate() {
      const t = app.t();
      options($("plate"), PLATE_IDS, (id) => PLATE_WORDS[id][app.lang()][0], t.choose);
      options($("event"), EVENT_IDS, (id) => EVENT_WORDS[id][app.lang()][0], t.choose);
      $("now-legend").replaceChildren(...t.nowLegend.map((text) => h("li", { text })));
      texts();
      draw();
    },
    refresh() {
      tapped = null;
      texts();
      draw();
    },
  };
}
