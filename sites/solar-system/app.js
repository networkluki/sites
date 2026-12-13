// DOM wiring for "Solar system 3D". Pure logic lives in orbits.js, ephemeris.js,
// scale.js, calc.js, format.js, time.js, mission.js, events.js, seasons.js, comets.js,
// lagrange.js, prefs.js and i18n.js; three.js rendering in scene.js (loaded only when
// WebGL 2 works).
import { BODIES, BODY_BY_ID, INTERIORS, MOON_COUNT_DATE, surfaceGravity, EARTH_TABLE_GRAVITY } from "./bodies.js";
import { ageOnBody, parseBirthDate, parseWeight, travelTimes, lightSeconds, weightOn } from "./calc.js";
import { COMETS, COMET_BY_ID, cometPosition, elementSet, perihelionAround, periodYears } from "./comets.js";
import { FACTS, NAMES, SECTION_SOURCES, SOURCES, TEXT, TOUR } from "./content.js";
import { heliocentric } from "./ephemeris.js";
import { findEvents } from "./events.js";
import { auText, celsiusText, dateText, dateTimeText, daysText, degreesText, durationText, gravityText, hoursText, kelvinText, kmText, kmsText, massText, num } from "./format.js";
import { LANGS, UI, pickLang } from "./i18n.js";
import { MISSION_BODIES, createFlight, planMission, probePosition } from "./mission.js";
import { AU_KM, VALID_END_MS, eclipticLonLat, julianDate, msFromJulian, vec } from "./orbits.js";
import { parsePrefs, serializePrefs } from "./prefs.js";
import { dayLengthHours, isDay, season, solarDeclination, subsolarPoint, sunLongitude } from "./seasons.js";
import { DEFAULT_SPEED, SPEEDS, advanceTime, clampDate, isoDate, isoTime, parseDateTime, speedById } from "./time.js";

const NS = "sites.solar-system";
const KEY_LANG = `${NS}.lang`;
const KEY_PREFS = `${NS}.prefs`;
const KEY_PREFS_BACKUP = `${NS}.prefs.backup`;
const DOM_INTERVAL_MS = 250;
const SLOW_INTERVAL_MS = 2000;
const END_JD = julianDate(VALID_END_MS);

const $ = (id) => document.getElementById(id);
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const ALL_IDS = [...BODIES.map((b) => b.id), ...COMETS.map((c) => c.id)];
const AGE_IDS = ["mercury", "venus", "earth", "moon", "mars", "ceres", "jupiter", "saturn", "uranus", "neptune", "pluto"];
const SIZE_IDS = ["mercury", "venus", "earth", "mars", "ceres", "jupiter", "saturn", "uranus", "neptune", "pluto"];
const TABLE_IDS = ["sun", "mercury", "venus", "earth", "mars", "ceres", "jupiter", "saturn", "uranus", "neptune", "pluto", "halley", "haleBopp"];

const state = {
  lang: "en",
  ms: Date.now(),
  playing: false,
  speed: DEFAULT_SPEED,
  direction: 1,
  prefs: null,
  sky: false,
  selected: null,
  tour: -1,
  reduced: motionQuery.matches,
  view: null,
  flight: null,
  plan: null,
  events: [],
  lastDom: 0,
  lastSlow: 0,
  limit: null,
};

// --- helpers -------------------------------------------------------------------------------

function storageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage disabled or full: settings last for this visit only.
  }
}

const ui = () => UI[state.lang];
const tr = (pair) => pair[state.lang];
const nameOf = (id) => (NAMES[id] ? NAMES[id][state.lang] : id);
const jdNow = () => julianDate(state.ms);

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  node.append(...children);
  return node;
}

const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));

/** Only https links from our own source list are rendered. */
function sourceLink(id) {
  const source = SOURCE_BY_ID.get(id);
  if (!source || !/^https:\/\//.test(source.url)) return null;
  return el("a", { href: source.url, rel: "noreferrer", text: source.label });
}

function statRow(label, value, extra = {}) {
  return el("div", {}, [el("dt", { text: label }), el("dd", { text: value, ...extra })]);
}

function announce(text) {
  $("announce").textContent = text;
}

function savePrefs() {
  storageSet(KEY_PREFS, serializePrefs(state.prefs));
}

// --- static texts ----------------------------------------------------------------------------

function renderTexts() {
  document.documentElement.lang = state.lang;
  document.title = ui().docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const value = ui()[node.dataset.i18n];
    if (typeof value === "string") node.textContent = value;
  }
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", ui()[node.dataset.i18nLabel]);
  for (const node of document.querySelectorAll("[data-text]")) node.replaceChildren(...tr(TEXT[node.dataset.text]).map((p) => el("p", { text: p })));
  for (const button of document.querySelectorAll("[data-lang]")) button.setAttribute("aria-pressed", String(button.dataset.lang === state.lang));
  for (const node of document.querySelectorAll("[data-sources]")) {
    const links = (SECTION_SOURCES[node.dataset.sources] ?? []).map(sourceLink).filter(Boolean);
    node.replaceChildren(el("h3", { text: ui().sourcesHeading }), el("ul", {}, links.map((a) => el("li", {}, [a]))));
  }
  const groups = Object.entries(ui().sourceGroups).map(([group, title]) =>
    el("section", { className: "source-group" }, [
      el("h3", { text: title }),
      el("ul", {}, SOURCES.filter((s) => s.group === group).map((s) => el("li", {}, [sourceLink(s.id)].filter(Boolean)))),
    ]),
  );
  $("source-groups").replaceChildren(...groups);
}

function renderBodyList() {
  const groups = ["star", "planet", "dwarf", "moon", "comet"];
  const byGroup = (g) => (g === "comet" ? COMETS.map((c) => ({ id: c.id, color: c.color })) : BODIES.filter((b) => b.kind === g));
  $("body-list").replaceChildren(
    ...groups.map((g) =>
      el("div", { className: "body-group" }, [
        el("h3", { text: ui().groups[g] }),
        el(
          "ul",
          {},
          byGroup(g).map((b) => {
            const swatch = el("span", { className: "swatch", "aria-hidden": "true" });
            swatch.style.setProperty("--c", b.color);
            return el("li", {}, [el("button", { type: "button", dataset: { body: b.id }, "aria-pressed": String(b.id === state.selected) }, [swatch, nameOf(b.id)])]);
          }),
        ),
      ]),
    ),
  );
}

function fillSelect(select, ids, value) {
  select.replaceChildren(...ids.map((id) => el("option", { value: id, text: nameOf(id), selected: id === value })));
  select.value = value;
}

function renderSelects() {
  $("speed").replaceChildren(...SPEEDS.map((s) => el("option", { value: s.id, text: ui().speeds[s.id], selected: s.id === state.speed })));
  $("speed").value = state.speed;
  fillSelect($("travel-from"), ALL_IDS, $("travel-from").value || "earth");
  fillSelect($("travel-to"), ALL_IDS, $("travel-to").value || "mars");
  fillSelect($("mission-from"), MISSION_BODIES, $("mission-from").value || "earth");
  fillSelect($("mission-to"), MISSION_BODIES, $("mission-to").value || "mars");
}

function renderScaleText() {
  $("scale-text").replaceChildren(...tr(state.prefs.scale === "true" ? TEXT.scaleTrue : TEXT.scaleVisible).map((p) => el("p", { text: p })));
}

// --- info panel -------------------------------------------------------------------------------

function bodyStats(body) {
  const s = ui().stat;
  const rows = [];
  const parentName = body.parent ? nameOf(body.parent) : null;
  rows.push(statRow(s.diameter, body.shapeKm ? ui().shapeKm(body.shapeKm.map((d) => num(d, state.lang, 1)).join(" × ")) : kmText(body.diameterKm, state.lang)));
  rows.push(statRow(s.mass, massText(body.massKg, state.lang)));
  if (body.kind === "moon") rows.push(statRow(s.distanceParent(parentName), kmText(body.distanceKm, state.lang)));
  else if (body.distanceKm) rows.push(statRow(s.distanceSun, `${kmText(body.distanceKm, state.lang)} (${auText(body.distanceKm / AU_KM, state.lang, 2)})`));
  if (body.periodDays) rows.push(statRow(body.kind === "moon" ? s.periodParent(parentName) : s.period, daysText(body.periodDays, state.lang)));
  let rotation = hoursText(body.rotationHours, state.lang);
  if (body.synchronous) rotation = `${rotation} – ${ui().synchronous}`;
  else if (body.rotationHours < 0) rotation = `${rotation}, ${ui().retrograde}`;
  if (body.rotationNote === "sunRotation") rotation = `${rotation} (${ui().sunRotation})`;
  rows.push(statRow(s.rotation, rotation));
  if (body.dayHours) rows.push(statRow(s.dayLength, hoursText(body.dayHours, state.lang)));
  let tilt = Number.isFinite(body.tiltDeg) ? degreesText(body.tiltDeg, state.lang) : ui().notListed;
  if (body.tiltApprox) tilt = `${ui().approx} ${tilt}`;
  if (body.tiltNote === "tiltEcliptic") tilt = `${tilt} (${ui().tiltEcliptic})`;
  rows.push(statRow(s.tilt, tilt));
  let temp = ui().notListed;
  if (Number.isFinite(body.tempC)) temp = celsiusText(body.tempC, state.lang);
  else if (body.tempK) temp = ui().effectiveTemp(kelvinText(body.tempK, state.lang));
  else if (body.tempRangeK) {
    const [lo, hi] = body.tempRangeK;
    temp = ui().tempRange(`${num(lo, state.lang)}–${num(hi, state.lang)} K (${num(lo - 273.15, state.lang)} … ${celsiusText(hi - 273.15, state.lang)})`);
  }
  rows.push(statRow(s.temperature, temp));
  if (body.moons !== null && body.moons !== undefined) rows.push(statRow(s.moons, ui().moonsAsOf(num(body.moons, state.lang), dateText(Date.parse(`${MOON_COUNT_DATE}T00:00:00Z`), state.lang))));
  const g = surfaceGravity(body.id);
  rows.push(statRow(s.gravity, g.computed ? `${gravityText(g.value, state.lang)} (${ui().computedGravity})` : gravityText(g.value, state.lang)));
  return rows;
}

function cometStats(comet) {
  const set = elementSet(comet, jdNow());
  const { last, next } = perihelionAround(comet.id, state.ms);
  const rows = [statRow(ui().cometPeriod, `${num(periodYears(set), state.lang, 0)} ${state.lang === "sv" ? "år" : "years"}`)];
  if (last) rows.push(statRow(ui().lastPerihelion, dateText(Date.parse(`${last}T00:00:00Z`), state.lang)));
  if (next) rows.push(statRow(ui().nextPerihelion, dateText(Date.parse(`${next}T00:00:00Z`), state.lang)));
  return rows;
}

function positionOf(id, jd) {
  return COMET_BY_ID.has(id) ? cometPosition(id, jd) : heliocentric(id, jd);
}

function renderInfo() {
  const id = state.selected;
  $("info").dataset.body = id ?? "";
  $("info-empty").hidden = Boolean(id);
  $("info-body").hidden = !id;
  if (!id) return;
  const body = BODY_BY_ID.get(id);
  const comet = COMET_BY_ID.get(id);
  $("info-kind").textContent = body ? (body.kind === "moon" ? ui().moonOf(nameOf(body.parent)) : ui().kinds[body.kind]) : ui().kinds.comet;
  $("info-name").textContent = nameOf(id);
  $("info-fact").textContent = tr(FACTS[id]);
  $("info-stats").replaceChildren(...(body ? bodyStats(body) : cometStats(comet)));
  const note = $("info-note");
  note.hidden = !(body?.orbit || comet);
  note.textContent = body?.orbit ? ui().simplifiedMoon : comet ? `${ui().cometNote} ${ui().tailNote}` : "";
  renderInterior(id);
  const ids = [...new Set([...(FACTS[id]?.sources ?? []), ...(body?.sources ?? []), ...(INTERIORS[id]?.sources ?? []), ...(comet ? ["horizons"] : [])])];
  $("info-sources").replaceChildren(...ids.map(sourceLink).filter(Boolean).map((a) => el("li", {}, [a])));
  renderInfoNow();
}

const LAYER_COLOURS = { innerCore: "#ffd27a", outerCore: "#f08a3c", core: "#e8783c", mantle: "#b5452a", crust: "#6b8fb8", mantleCrust: "#a55a3a" };

function renderInterior(id) {
  const interior = INTERIORS[id];
  $("info-interior").hidden = !interior;
  if (!interior) return;
  const canvas = $("interior-canvas");
  canvas.setAttribute("aria-label", ui().interiorLabel(nameOf(id)));
  const ctx = canvas.getContext("2d");
  const outer = interior.layers[interior.layers.length - 1][1];
  const c = canvas.width / 2;
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = interior.layers.length - 1; i >= 0; i -= 1) {
      const [layer, radius] = interior.layers[i];
      ctx.fillStyle = LAYER_COLOURS[layer];
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, (radius / outer) * (c - 2), -Math.PI / 2, Math.PI, false);
      ctx.closePath();
      ctx.fill();
    }
  }
  let inner = 0;
  $("interior-list").replaceChildren(
    ...interior.layers.map(([layer, radius]) => {
      const swatch = el("span", { className: "swatch", "aria-hidden": "true" });
      swatch.style.setProperty("--c", LAYER_COLOURS[layer]);
      const item = el("li", { dataset: { layer } }, [swatch, el("span", { text: `${ui().layers[layer]}: ${ui().layerRange(num(inner, state.lang), num(radius, state.lang))}` })]);
      inner = radius;
      return item;
    }),
  );
}

function renderInfoNow() {
  const id = state.selected;
  if (!id) return;
  const jd = jdNow();
  const p = positionOf(id, jd);
  const earth = heliocentric("earth", jd);
  const rows = [];
  const rSun = vec.length(p);
  if (id !== "sun") {
    rows.push(statRow(ui().distanceSunNow, `${auText(rSun, state.lang)} (${kmText(rSun * AU_KM, state.lang)})`, { id: "info-sun-distance", "data-au": rSun.toFixed(5) }));
    rows.push(statRow(ui().sunlightTakes, durationText(lightSeconds(rSun * AU_KM), state.lang), { id: "info-light" }));
  }
  if (id !== "earth") {
    const rEarth = vec.length(vec.sub(p, earth));
    rows.push(statRow(ui().distanceEarthNow, rEarth < 0.01 ? kmText(rEarth * AU_KM, state.lang) : `${auText(rEarth, state.lang)} (${kmText(rEarth * AU_KM, state.lang)})`, { id: "info-earth-distance", "data-au": rEarth.toFixed(6) }));
  }
  $("info-now").replaceChildren(...rows);
}

function updateBodyButtons() {
  for (const button of document.querySelectorAll("#body-list button[data-body]")) button.setAttribute("aria-pressed", String(button.dataset.body === state.selected));
}

function selectBody(id, { fromTour = false } = {}) {
  if (id !== null && !ALL_IDS.includes(id)) return;
  state.selected = id;
  if (!fromTour && state.tour >= 0 && TOUR[state.tour] !== id) endTour();
  updateBodyButtons();
  renderInfo();
  if (id) {
    state.view?.select(id, { instant: state.reduced });
    announce(ui().selectedAnnounce(nameOf(id)));
  } else state.view?.overview({ instant: state.reduced });
  requestTick();
}

// --- time --------------------------------------------------------------------------------------

function setDate(ms, { refreshEvents = false } = {}) {
  state.ms = clampDate(ms);
  state.limit = null;
  syncDateInputs(true);
  updateClockDom(performance.now(), true);
  if (refreshEvents) renderEvents(true);
  requestTick();
}

function syncDateInputs(force = false) {
  const date = $("date-input");
  const time = $("time-input");
  // A field the user is editing is left alone, including its error message:
  // the periodic clock refresh used to hide the error for an invalid date.
  if (force || document.activeElement !== date) {
    date.value = isoDate(state.ms);
    date.removeAttribute("aria-invalid");
    $("date-error").hidden = true;
  }
  if (force || document.activeElement !== time) time.value = isoTime(state.ms);
}

function setPlaying(playing) {
  state.playing = Boolean(playing);
  const play = $("play");
  play.textContent = state.playing ? ui().pause : ui().play;
  play.setAttribute("aria-pressed", String(state.playing));
  $("time-status").textContent = state.limit ? (state.limit === "end" ? ui().limitEnd : ui().limitStart) : state.playing ? ui().playing : ui().paused;
  requestTick();
}

function onDateInput() {
  const ms = parseDateTime($("date-input").value, $("time-input").value || "00:00");
  if (ms === null) {
    $("date-input").setAttribute("aria-invalid", "true");
    $("date-error").textContent = ui().invalidDate;
    $("date-error").hidden = false;
    return;
  }
  setDate(ms, { refreshEvents: true });
  syncDateInputs(false);
}

function updateClockDom(now, force = false) {
  const text = dateTimeText(state.ms, state.lang);
  const output = $("sim-date");
  if (output.textContent !== text) output.textContent = text;
  output.dataset.ms = String(Math.round(state.ms));
  $("readout").textContent = text;
  if (!force && now - state.lastDom < DOM_INTERVAL_MS) return;
  state.lastDom = now;
  if (!state.playing || force) syncDateInputs(force);
  renderInfoNow();
  renderPositions();
  renderTravel();
  renderSeasons();
  renderProbeStatus();
  if (force || now - state.lastSlow > SLOW_INTERVAL_MS) {
    state.lastSlow = now;
    renderMission();
  }
}

// --- render loop ----------------------------------------------------------------------------------

let rafId = 0;
let lastTick = 0;

function requestTick() {
  if (!rafId && !document.hidden) rafId = requestAnimationFrame(tick);
}

function tick(now) {
  rafId = 0;
  const dt = lastTick ? (now - lastTick) / 1000 : 0;
  lastTick = now;
  const speed = speedById(state.speed) ?? speedById(DEFAULT_SPEED);
  if (state.playing) {
    const result = advanceTime(state.ms, dt, speed.seconds, state.direction);
    state.ms = result.ms;
    if (result.limit) {
      state.limit = result.limit;
      setPlaying(false);
    }
  }
  let animating = false;
  if (state.view) {
    state.view.setTime(jdNow(), state.playing ? speed.seconds * state.direction : 0);
    animating = state.view.frame(now);
  }
  updateClockDom(now);
  if (state.playing || animating) requestTick();
  else lastTick = 0;
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    lastTick = 0;
  } else requestTick();
});

// --- tools: travel ---------------------------------------------------------------------------------

function renderTravel() {
  const from = $("travel-from").value;
  const to = $("travel-to").value;
  const error = $("travel-error");
  if (!ALL_IDS.includes(from) || !ALL_IDS.includes(to) || from === to) {
    error.textContent = ui().sameBody;
    error.hidden = false;
    $("travel-results").replaceChildren();
    return;
  }
  error.hidden = true;
  const jd = jdNow();
  const km = vec.length(vec.sub(positionOf(from, jd), positionOf(to, jd))) * AU_KM;
  const rows = [statRow(ui().distanceNowLabel, km < 0.01 * AU_KM ? kmText(km, state.lang) : `${kmText(km, state.lang)} (${auText(km / AU_KM, state.lang)})`, { "data-km": km.toFixed(0) })];
  for (const t of travelTimes(km)) rows.push(statRow(ui().travel[t.id], durationText(t.seconds, state.lang), { "data-seconds": t.seconds.toFixed(1), "data-mode": t.id }));
  $("travel-results").replaceChildren(...rows);
}

// --- tools: age and weight ---------------------------------------------------------------------------

function renderAge() {
  const now = Date.now();
  $("birth").max = isoDate(now);
  const birthText = $("birth").value;
  const birth = birthText ? parseBirthDate(birthText, now) : null;
  const weight = parseWeight($("weight").value);
  const birthError = $("birth-error");
  const weightError = $("weight-error");
  birthError.hidden = !birth?.error;
  birthError.textContent = birth?.error ? ui().ageInvalidDate : "";
  weightError.hidden = !weight.error;
  weightError.textContent = weight.error ? ui().ageInvalidWeight : "";
  for (const [input, bad] of [
    [$("birth"), Boolean(birth?.error)],
    [$("weight"), Boolean(weight.error)],
  ]) {
    if (bad) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }
  const rows = AGE_IDS.map((id) => {
    const body = BODY_BY_ID.get(id);
    let age = "–";
    let next = "–";
    if (birth?.ms !== undefined && body.kind !== "moon") {
      const a = ageOnBody(birth.ms, now, body.periodDays);
      age = ui().ageYears(num(a.years, state.lang, 2, 2));
      next = daysText(a.daysToNext, state.lang);
    }
    const g = surfaceGravity(id).value;
    const w = weight.value ? `${num(weightOn(weight.value, g, EARTH_TABLE_GRAVITY), state.lang, 1, 1)} kg` : "–";
    return el("tr", { dataset: { body: id } }, [el("th", { scope: "row", text: nameOf(id) }), el("td", { text: age, className: "age" }), el("td", { text: next }), el("td", { text: w, className: "weight" })]);
  });
  $("age-table").tBodies[0].replaceChildren(...rows);
}

// --- tools: sizes -------------------------------------------------------------------------------------

function renderSizes() {
  const strip = $("size-strip");
  const width = Math.max(120, Math.min(strip.clientWidth || 300, 320));
  const maxD = BODY_BY_ID.get("jupiter").diameterKm;
  strip.replaceChildren(
    ...SIZE_IDS.map((id) => {
      const body = BODY_BY_ID.get(id);
      const disc = el("span", { className: "disc", "aria-hidden": "true" });
      disc.style.setProperty("--d", `${Math.max(2, (body.diameterKm / maxD) * width).toFixed(1)}px`);
      disc.style.setProperty("--c", body.color);
      return el("li", { dataset: { body: id } }, [disc, el("span", { text: ui().sizeCaption(nameOf(id), kmText(body.diameterKm, state.lang)) })]);
    }),
  );
}

// --- tour ------------------------------------------------------------------------------------------------

function renderTour() {
  const active = state.tour >= 0;
  $("tour-prev").hidden = !active;
  $("tour-end").hidden = !active;
  $("tour-prev").disabled = state.tour <= 0;
  const next = $("tour-next");
  next.textContent = active ? ui().tourNext : ui().tourStart;
  next.disabled = active && state.tour >= TOUR.length - 1;
  $("tour-step").textContent = active ? `${ui().tourStep(state.tour + 1, TOUR.length)}: ${nameOf(TOUR[state.tour])}` : "";
}

function goTour(index) {
  state.tour = Math.max(0, Math.min(TOUR.length - 1, index));
  renderTour();
  selectBody(TOUR[state.tour], { fromTour: true });
}

function endTour() {
  state.tour = -1;
  renderTour();
}

// --- mission planner ----------------------------------------------------------------------------------------

function renderMission() {
  const from = $("mission-from").value;
  const to = $("mission-to").value;
  const error = $("mission-error");
  if (!MISSION_BODIES.includes(from) || !MISSION_BODIES.includes(to) || from === to) {
    error.textContent = ui().sameMission;
    error.hidden = false;
    $("mission-results").replaceChildren();
    $("launch").disabled = true;
    state.plan = null;
    return;
  }
  error.hidden = true;
  const plan = planMission(from, to, jdNow());
  state.plan = plan;
  const years = plan.transferDays / 365.25;
  const rows = [
    statRow(ui().transferTime, years >= 2 ? `${daysText(plan.transferDays, state.lang)}` : `${num(plan.transferDays, state.lang)} ${state.lang === "sv" ? "dygn" : "days"}`, { "data-days": plan.transferDays.toFixed(2), id: "mission-transfer" }),
    statRow(ui().phaseRequired, degreesText(plan.phaseDeg, state.lang, 1), { "data-deg": plan.phaseDeg.toFixed(2), id: "mission-phase" }),
    statRow(ui().phaseNow, degreesText(plan.phaseNowDeg, state.lang, 1)),
    statRow(ui().synodic, `${num(plan.synodic, state.lang)} ${state.lang === "sv" ? "dygn" : "days"}`, { "data-days": plan.synodic.toFixed(2), id: "mission-synodic" }),
    statRow(ui().dvDepart, kmsText(plan.dvDepart, state.lang), { "data-kms": plan.dvDepart.toFixed(3), id: "mission-dv1" }),
    statRow(ui().dvArrive, kmsText(plan.dvArrive, state.lang), { "data-kms": plan.dvArrive.toFixed(3), id: "mission-dv2" }),
    statRow(ui().dvTotal, kmsText(plan.dvTotal, state.lang)),
    statRow(ui().nextWindow, plan.windowJd ? dateText(msFromJulian(plan.windowJd), state.lang) : ui().noWindow, { id: "mission-window", "data-ms": plan.windowJd ? String(Math.round(msFromJulian(plan.windowJd))) : "" }),
  ];
  $("mission-results").replaceChildren(...rows);
  $("launch").disabled = !plan.windowJd;
}

function launch() {
  renderMission();
  const plan = state.plan;
  if (!plan?.windowJd) return;
  state.flight = createFlight(plan, plan.windowJd);
  state.view?.setFlight(state.flight);
  $("remove-probe").hidden = false;
  setDate(msFromJulian(plan.windowJd));
  if (!state.reduced) {
    const fast = ["1w", "1mo", "1y"];
    if (!fast.includes(state.speed)) {
      state.speed = "1w";
      $("speed").value = "1w";
    }
    state.direction = 1;
    $("reverse").setAttribute("aria-pressed", "false");
    setPlaying(true);
  }
  selectBody(plan.origin);
  renderProbeStatus();
}

function removeProbe() {
  state.flight = null;
  state.view?.setFlight(null);
  $("remove-probe").hidden = true;
  renderProbeStatus();
}

function renderProbeStatus() {
  const status = $("probe-status");
  const f = state.flight;
  if (!f) {
    status.textContent = "";
    status.dataset.phase = "";
    return;
  }
  const jd = jdNow();
  const dest = nameOf(f.dest);
  let text;
  let phase;
  if (jd < f.launchJd) {
    text = ui().probeWaiting(dateText(msFromJulian(f.launchJd), state.lang));
    phase = "waiting";
  } else if (jd < f.arrivalJd) {
    text = ui().probeFlying(dest, dateText(msFromJulian(f.arrivalJd), state.lang));
    phase = "flying";
  } else {
    text = ui().probeArrived(dest);
    phase = "arrived";
  }
  if (status.textContent !== text) status.textContent = text;
  status.dataset.phase = phase;
  const pos = probePosition(f, jd);
  status.dataset.r = pos ? vec.length(pos).toFixed(4) : "";
}

// --- events ------------------------------------------------------------------------------------------------

function renderEvents(recompute = false) {
  if (recompute || !state.events.length) state.events = findEvents(jdNow(), 1100, END_JD);
  const list = $("event-list");
  if (!state.events.length) {
    list.replaceChildren(el("li", { text: ui().noEvents }));
    return;
  }
  list.replaceChildren(
    ...state.events.map((e) => {
      const ms = msFromJulian(e.jd);
      const label = e.type === "opposition" ? ui().eventOpposition(nameOf(e.body)) : ui().eventElongation(nameOf(e.body), e.side, degreesText(e.angle, state.lang, 1));
      const date = dateText(ms, state.lang);
      const button = el("button", { type: "button", text: ui().goTo, "aria-label": ui().goToLabel(label, date), dataset: { ms: String(Math.round(ms)), body: e.body } });
      return el("li", { dataset: { type: e.type, body: e.body, date: isoDate(ms) } }, [el("span", {}, [el("time", { datetime: isoDate(ms), text: date }), label]), button]);
    }),
  );
}

// --- Earth and the seasons ------------------------------------------------------------------------------------

function latText(lat) {
  const abs = degreesText(Math.abs(lat), state.lang, 1);
  return lat >= 0 ? ui().latNorth(abs) : ui().latSouth(abs);
}

function dayLengthText(lat, dec) {
  const h = dayLengthHours(lat, dec);
  if (h >= 24) return ui().polarDay;
  if (h <= 0) return ui().polarNight;
  return durationText(h * 3600, state.lang);
}

function renderSeasons() {
  const jd = jdNow();
  const dec = solarDeclination(jd);
  const lambda = sunLongitude(jd);
  const rows = [
    statRow(ui().subsolar, latText(dec), { id: "subsolar", "data-deg": dec.toFixed(3) }),
    statRow(ui().seasonNorth, ui().seasons[season(lambda, "north")], { id: "season-north" }),
    statRow(ui().seasonSouth, ui().seasons[season(lambda, "south")]),
    statRow(ui().dayLengthAt(latText(60)), dayLengthText(60, dec), { id: "daylength-60n" }),
    statRow(ui().dayLengthAt(ui().equator), dayLengthText(0, dec)),
    statRow(ui().dayLengthAt(latText(-60)), dayLengthText(-60, dec)),
  ];
  $("season-stats").replaceChildren(...rows);
  drawTilt(dec);
  drawMap(subsolarPoint(jd));
}

function drawTilt(dec) {
  const canvas = $("tilt-canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0b1222";
  ctx.fillRect(0, 0, w, h);
  // The Sun to the left, rays towards the Earth.
  ctx.fillStyle = "#ffcc55";
  ctx.beginPath();
  ctx.arc(-30, h / 2, 70, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,204,85,0.5)";
  ctx.lineWidth = 1.5;
  for (const dy of [-50, -25, 0, 25, 50]) {
    ctx.beginPath();
    ctx.moveTo(60, h / 2 + dy);
    ctx.lineTo(175, h / 2 + dy);
    ctx.stroke();
  }
  const cx = 230;
  const cy = h / 2;
  const r = 62;
  ctx.fillStyle = "#2c6ac2";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(2,4,12,0.72)";
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  // Axis tilted towards (+) or away from (−) the Sun by the declination.
  const a = (-dec * Math.PI) / 180;
  const ax = Math.sin(a);
  const ay = -Math.cos(a);
  ctx.strokeStyle = "#f3f6ff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - ax * (r + 18), cy - ay * (r + 18));
  ctx.lineTo(cx + ax * (r + 18), cy + ay * (r + 18));
  ctx.stroke();
  ctx.strokeStyle = "rgba(243,246,255,0.6)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - ay * r, cy + ax * r);
  ctx.lineTo(cx + ay * r, cy - ax * r);
  ctx.stroke();
  ctx.fillStyle = "#f3f6ff";
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillText("N", cx + ax * (r + 22) - 4, cy + ay * (r + 22) + 4);
  // The subsolar point always faces the Sun; the tilted axis shows its latitude.
  ctx.fillStyle = "#ffd27a";
  ctx.beginPath();
  ctx.arc(cx - r, cy, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawMap(sub) {
  const canvas = $("map-canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  const cell = 3;
  for (let y = 0; y < h; y += cell) {
    const lat = 90 - ((y + cell / 2) / h) * 180;
    for (let x = 0; x < w; x += cell) {
      const lon = ((x + cell / 2) / w) * 360 - 180;
      ctx.fillStyle = isDay(lat, lon, sub) ? "#2f6fbf" : "#0a1428";
      ctx.fillRect(x, y, cell, cell);
    }
  }
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1;
  for (let lon = -150; lon <= 150; lon += 30) {
    const x = ((lon + 180) / 360) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffd27a";
  ctx.beginPath();
  ctx.arc(((sub.lon + 180) / 360) * w, ((90 - sub.lat) / 180) * h, 8, 0, Math.PI * 2);
  ctx.fill();
  canvas.dataset.subsolar = `${sub.lat.toFixed(2)},${sub.lon.toFixed(2)}`;
}

// --- positions table ------------------------------------------------------------------------------------------

function renderPositions() {
  const jd = jdNow();
  const earth = heliocentric("earth", jd);
  const rows = TABLE_IDS.map((id) => {
    const p = positionOf(id, jd);
    const rSun = vec.length(p);
    const rEarth = vec.length(vec.sub(p, earth));
    const lon = id === "sun" ? null : eclipticLonLat(p).lon;
    return el("tr", { dataset: { body: id } }, [
      el("th", { scope: "row", text: nameOf(id) }),
      el("td", { text: id === "sun" ? "–" : auText(rSun, state.lang), dataset: { au: rSun.toFixed(5) } }),
      el("td", { text: id === "earth" ? "–" : auText(rEarth, state.lang), dataset: { au: rEarth.toFixed(5) } }),
      el("td", { text: lon === null ? "–" : degreesText(lon, state.lang, 1), dataset: { deg: lon === null ? "" : lon.toFixed(2) } }),
    ]);
  });
  $("positions-table").tBodies[0].replaceChildren(...rows);
}

// --- language and full re-render ----------------------------------------------------------------------------------

function namesForLabels() {
  const names = {};
  for (const id of ALL_IDS) names[id] = nameOf(id);
  names.probe = ui().probeLabel;
  for (const id of ["L1", "L2", "L3", "L4", "L5"]) names[id] = id;
  names.jwst = ui().jwst;
  for (let k = 0; k < 12; k += 1) names[`ecl-${k * 30}`] = `${k * 30}°`;
  return names;
}

function renderAll() {
  renderTexts();
  renderBodyList();
  renderSelects();
  renderScaleText();
  renderInfo();
  renderTravel();
  renderAge();
  renderSizes();
  renderTour();
  renderMission();
  renderEvents(false);
  renderSeasons();
  renderPositions();
  renderProbeStatus();
  setPlaying(state.playing);
  $("sky").setAttribute("aria-pressed", String(state.sky));
  state.view?.setLabels(namesForLabels());
  updateClockDom(performance.now(), true);
}

function setLang(lang) {
  if (!LANGS.includes(lang) || lang === state.lang) return;
  state.lang = lang;
  storageSet(KEY_LANG, lang);
  renderAll();
}

// --- view options ---------------------------------------------------------------------------------------------

function applyPrefsToControls() {
  const p = state.prefs;
  for (const radio of document.querySelectorAll('input[name="scale"]')) radio.checked = radio.value === p.scale;
  $("opt-labels").checked = p.labels;
  $("opt-orbits").checked = p.orbits;
  $("opt-highlight").checked = p.highlight;
  $("opt-lagrange").checked = p.lagrange;
  $("lagrange-panel").hidden = !p.lagrange;
  $("overlay").classList.toggle("highlight-on", p.highlight);
  $("viewer").dataset.scale = p.scale;
}

function setScale(mode) {
  if (mode !== "visible" && mode !== "true") return;
  state.prefs.scale = mode;
  if (mode === "true" && !state.prefs.highlight) {
    state.prefs.highlight = true;
    state.view?.setOptions({ highlight: true });
  }
  savePrefs();
  applyPrefsToControls();
  renderScaleText();
  state.view?.setScale(mode, { instant: state.reduced });
  announce(ui().scaleChanged(mode));
  requestTick();
}

function setOption(key, value) {
  state.prefs[key] = Boolean(value);
  savePrefs();
  applyPrefsToControls();
  state.view?.setOptions({ [key]: Boolean(value) });
  requestTick();
}

function setSky(on) {
  state.sky = Boolean(on);
  $("sky").setAttribute("aria-pressed", String(state.sky));
  $("sky-panel").hidden = !state.sky;
  $("viewer").dataset.sky = String(state.sky);
  state.view?.setSky(state.sky);
  if (state.sky && state.selected) state.view?.select(state.selected);
  requestTick();
}

function setReduced(reduced) {
  state.reduced = Boolean(reduced);
  state.view?.setReduced(state.reduced);
  if (state.reduced && state.playing) setPlaying(false);
}

// --- WebGL ---------------------------------------------------------------------------------------------------

function hasWebGL2() {
  try {
    if (typeof window.WebGL2RenderingContext === "undefined") return false;
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

const VIEW_CONTROLS = ["opt-labels", "opt-orbits", "opt-highlight", "opt-lagrange", "sky", "overview"];

function showFallback() {
  $("viewer").dataset.state = "unsupported";
  $("fallback").hidden = false;
  $("viewer-status").hidden = true;
  $("canvas").hidden = true;
  for (const id of VIEW_CONTROLS) $(id).disabled = true;
  for (const radio of document.querySelectorAll('input[name="scale"]')) radio.disabled = true;
}

async function bootView() {
  if (!hasWebGL2()) {
    showFallback();
    return;
  }
  const canvas = $("canvas");
  try {
    const [{ createScene }, { attachControls }] = await Promise.all([import("./scene.js"), import("./controls.js")]);
    const view = createScene(canvas, $("overlay"), { reduced: state.reduced, onSelect: (id) => selectBody(id), onInvalidate: requestTick });
    state.view = view;
    view.setLabels(namesForLabels());
    view.setOptions({ labels: state.prefs.labels, orbits: state.prefs.orbits, highlight: state.prefs.highlight, lagrange: state.prefs.lagrange });
    view.setScale(state.prefs.scale, { instant: true });
    view.setTime(jdNow(), 0);
    if (state.flight) view.setFlight(state.flight);
    if (state.selected) view.select(state.selected, { instant: true });
    attachControls(canvas, view, {
      onPick: (id) => id && selectBody(id),
      onKey: (key) => {
        if (key === "Home") {
          selectBody(null);
          return true;
        }
        if (key === "Escape") {
          if (state.sky) setSky(false);
          else selectBody(null);
          return true;
        }
        if (key === " ") {
          setPlaying(!state.playing);
          return true;
        }
        return false;
      },
    });
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      $("viewer-status").hidden = false;
      $("viewer-status").textContent = ui().contextLost;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      $("viewer-status").hidden = true;
      view.invalidate();
    });
    new ResizeObserver(() => {
      view.invalidate();
      requestTick();
    }).observe(canvas);
    view.frame(performance.now());
    $("viewer").dataset.state = "ready";
    $("viewer-status").hidden = true;
    requestTick();
  } catch {
    state.view?.dispose();
    state.view = null;
    showFallback();
  }
}

// --- init ---------------------------------------------------------------------------------------------------

function loadPrefs() {
  const raw = storageGet(KEY_PREFS);
  const { prefs, corrupt } = parsePrefs(raw);
  if (corrupt) {
    if (storageGet(KEY_PREFS_BACKUP) === null) storageSet(KEY_PREFS_BACKUP, String(raw).slice(0, 10_000));
    storageSet(KEY_PREFS, serializePrefs(prefs));
  }
  return prefs;
}

function init() {
  state.lang = pickLang(storageGet(KEY_LANG), navigator.languages?.length ? navigator.languages : [navigator.language]);
  state.prefs = loadPrefs();
  state.speed = state.prefs.speed;
  state.ms = clampDate(Date.now());
  state.playing = !state.reduced;
  applyPrefsToControls();
  renderAll();
  syncDateInputs(true);

  for (const button of document.querySelectorAll("[data-lang]")) button.addEventListener("click", () => setLang(button.dataset.lang));
  $("body-list").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-body]");
    if (button) selectBody(button.dataset.body === state.selected && !state.sky ? null : button.dataset.body);
  });
  $("info-close").addEventListener("click", () => selectBody(null));

  // Time.
  $("play").addEventListener("click", () => {
    state.limit = null;
    setPlaying(!state.playing);
  });
  $("reverse").addEventListener("click", () => {
    state.direction = -state.direction;
    $("reverse").setAttribute("aria-pressed", String(state.direction < 0));
    requestTick();
  });
  $("today").addEventListener("click", () => setDate(Date.now(), { refreshEvents: true }));
  $("speed").addEventListener("change", () => {
    if (!speedById($("speed").value)) return;
    state.speed = $("speed").value;
    state.prefs.speed = state.speed;
    savePrefs();
    requestTick();
  });
  $("date-input").addEventListener("change", onDateInput);
  $("time-input").addEventListener("change", onDateInput);

  // View.
  for (const radio of document.querySelectorAll('input[name="scale"]')) radio.addEventListener("change", () => radio.checked && setScale(radio.value));
  for (const [id, key] of [
    ["opt-labels", "labels"],
    ["opt-orbits", "orbits"],
    ["opt-highlight", "highlight"],
    ["opt-lagrange", "lagrange"],
  ])
    $(id).addEventListener("change", () => setOption(key, $(id).checked));
  $("overview").addEventListener("click", () => {
    if (state.sky) setSky(false);
    selectBody(null);
  });
  $("sky").addEventListener("click", () => setSky(!state.sky));
  $("sky-exit").addEventListener("click", () => setSky(false));

  // Tools.
  $("travel-from").addEventListener("change", renderTravel);
  $("travel-to").addEventListener("change", renderTravel);
  $("age-form").addEventListener("input", renderAge);
  $("age-form").addEventListener("submit", (event) => event.preventDefault());
  new ResizeObserver(() => renderSizes()).observe($("size-strip"));
  $("tour-next").addEventListener("click", () => goTour(state.tour + 1));
  $("tour-prev").addEventListener("click", () => goTour(state.tour - 1));
  $("tour-end").addEventListener("click", () => {
    endTour();
    selectBody(null);
  });

  // Mission planner and events.
  $("mission-from").addEventListener("change", renderMission);
  $("mission-to").addEventListener("change", renderMission);
  $("launch").addEventListener("click", launch);
  $("remove-probe").addEventListener("click", removeProbe);
  $("events-refresh").addEventListener("click", () => renderEvents(true));
  $("event-list").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-ms]");
    if (!button) return;
    const ms = Number(button.dataset.ms);
    if (!Number.isFinite(ms)) return;
    if (state.playing) setPlaying(false);
    setDate(ms);
    if (ALL_IDS.includes(button.dataset.body)) selectBody(button.dataset.body);
  });

  motionQuery.addEventListener("change", () => setReduced(motionQuery.matches));
  document.body.classList.add("ready");
  bootView();
  requestTick();
}

init();
