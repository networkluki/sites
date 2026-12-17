// Asteroid impact: DOM wiring. The model lives in physics.js and effects.js; this file reads the
// controls, keeps the state, renders the results and talks to the map. All text comes from
// text-sv.js / text-en.js and is inserted with textContent (never as HTML).
import { renderCrater, renderEntry } from "./diagrams.js?v=97cab7d1bb";
import { CATEGORIES, LEVEL_DEFS, ZONES, capArea, effectsAt, largestZone, levelThreshold, quakeBand, ringLevels, severity, sortLevels, zoneRadii } from "./effects.js?v=97cab7d1bb";
import * as F from "./format.js?v=97cab7d1bb";
import { NORDIC_BOX, countWithin, distance, inBox, inRings, normLon } from "./geo.js?v=97cab7d1bb";
import { UI, pickLang } from "./i18n.js?v=97cab7d1bb";
import { REFERENCES, ladderRows } from "./ladder.js?v=97cab7d1bb";
import { parseCounties, parseNordic, parseWorld } from "./mapdata.js?v=97cab7d1bb";
import { createMap } from "./mapview.js?v=97cab7d1bb";
import { C, IMPACTORS, IMPACTOR_KINDS, LIMITS, computeImpact, strength } from "./physics.js?v=97cab7d1bb";
import { CITIES, SWEDISH_CRATERS, WATERS, WORLD, placeById } from "./places.js?v=97cab7d1bb";
import { CAT_DASH, drawnLevels, fitKm, levelColour, zoomStep } from "./rings.js?v=97cab7d1bb";
import { SCENARIOS, scenarioById } from "./scenarios.js?v=97cab7d1bb";
import { SOURCES } from "./sources.js?v=97cab7d1bb";
import { MAX_DISTANCE_KM, TARGET_CHOICES, formatHash, parseHash } from "./urlstate.js?v=97cab7d1bb";

const $ = (id) => document.getElementById(id);
const LANG_KEY = "sites.asteroid-impact.lang";
const FETCH_TIMEOUT_MS = 8000;
const DATA_FILES = { nordic: "./nordic.json?v=97cab7d1bb", world: "./world.json?v=97cab7d1bb", counties: "./sweden-counties.json?v=97cab7d1bb" };
// Zones bigger than this do not fit the Nordic map; the map then switches to the world view.
const NORDIC_MAX_ZONE = 900e3;
// Rings all smaller than this (m) are hard to see on the Nordic or world map; "Switch
// automatically" then opens the close-up.
const CLOSE_AUTO_MAX = 25e3;
const SVG_NS = "http://www.w3.org/2000/svg";

// --- Storage (every call may throw in a locked-down browser) --------------------------------------

function readStored(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Not saved; the choice still applies on this page.
  }
}

// --- DOM helpers ---------------------------------------------------------------------------------

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children) if (child !== null && child !== undefined && child !== false) node.append(child);
  return node;
}

const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};

// --- State ---------------------------------------------------------------------------------------

const state = {
  lang: pickLang(readStored(LANG_KEY), navigator.languages),
  type: "stony",
  diameter: 100,
  density: IMPACTORS.stony.density,
  speed: 17,
  angle: 45,
  lat: 59.35,
  lon: 18.1,
  placeId: "stockholm",
  targetChoice: "crystalline",
  waterDepth: 54,
  depthNote: "balticMean",
  scenario: null,
  distanceKm: 100,
  mapChoice: "auto",
  layers: { crater: true, fireball: true, burns: true, collapse: true, windows: true, shaking: true, ring: true, craters: true, cities: true },
  ringMode: "main", // "main": the six main zones; "all": every damage level
  cats: Object.fromEntries(CATEGORIES.map((c) => [c, true])),
  levelOff: new Set(), // levels switched off one by one in "All levels"
  levels: [], // every damage level for the current result (effects.js ringLevels)
  closeKm: null, // the close-up's zoom chosen by the visitor or the link; null: fit the rings
  clickMode: "move", // what a click on the map does: "move" the impact or "probe" the effects
  probe: null, // [lon, lat] of the marked point
  highlight: null, // the ring highlighted from the legend
  surface: null,
  result: null,
  zones: null,
  data: { nordic: null, world: null, counties: null, status: "loading" },
  notice: null,
  inputError: null,
  shareMessage: null,
  touched: false,
};

const T = () => UI[state.lang];
const unitWords = () => T().units;

// --- Derived values --------------------------------------------------------------------------------

function detectSurface(lon, lat) {
  const p = [lon, lat];
  const d = state.data;
  if (d.nordic && inBox(p, NORDIC_BOX)) return inRings(p, d.nordic.land) && !inRings(p, d.nordic.lakes) ? "land" : "water";
  if (d.world) return inRings(p, d.world.land) ? "land" : "water";
  return null;
}

/**
 * Land or water at the point. A preset place is known to be land (a city) or water (a sea or lake
 * with a depth); the map's simplified coastline would put coastal cities such as Stockholm in the
 * sea. Any other point is read from the map.
 */
function surfaceAt(lon, lat, placeId) {
  const p = placeId ? placeById(placeId) : null;
  if (p) return p.depth ? "water" : "land";
  return detectSurface(lon, lat);
}

function effectiveTarget() {
  if (state.targetChoice !== "auto") return state.targetChoice;
  return state.surface === "water" ? "water" : "crystalline";
}

function currentInput() {
  return {
    diameter: state.diameter,
    density: state.density,
    speed: state.speed,
    angle: state.angle,
    target: effectiveTarget(),
    waterDepth: state.waterDepth,
  };
}

function placeName(id) {
  if (!id) {
    // A real event's own place, while its scenario is chosen and the point has not moved.
    const s = state.scenario ? scenarioById(state.scenario) : null;
    return s && s.place.lat === state.lat && s.place.lon === state.lon ? T().scenarios[s.id].where : null;
  }
  const p = placeById(id);
  if (!p) return null;
  return p.name ?? T().placeNames[id] ?? id;
}

// --- Map -------------------------------------------------------------------------------------------

const map = createMap({
  canvas: $("map"),
  wrap: $("map-wrap"),
  onPick: ([lon, lat]) => {
    setPoint(lat, lon, null);
    state.targetChoice = "auto";
    clearScenario();
    commit({ keepView: true });
  },
  onNudgeTo: ([lon, lat]) => {
    setPoint(lat, lon, null);
    state.targetChoice = "auto";
    clearScenario();
    commit({ keepView: true });
  },
  onProbe: (pt) => setProbe(pt),
  onZoom: (dir) => zoomBy(dir),
  onNudge: (dLon, dLat) => {
    const lat = Math.max(-90, Math.min(90, Math.round((state.lat + dLat) * 100) / 100));
    const lon = Math.round(normLon(state.lon + dLon) * 100) / 100;
    setPoint(lat, lon, null);
    state.targetChoice = "auto";
    clearScenario();
    commit({ keepView: true });
  },
  onAnim: (animState, frame) => renderAnim(animState, frame),
});

function setPoint(lat, lon, placeId) {
  state.lat = Math.round(lat * 100) / 100;
  state.lon = Math.round(normLon(lon) * 100) / 100;
  state.placeId = placeId;
  state.surface = surfaceAt(state.lon, state.lat, placeId);
}

/** The levels drawn in "All levels". */
const shownLevels = () => drawnLevels(state.levels, state.cats, state.levelOff);

/** The largest ring on the map (m) in the current ring detail. */
function largestVisible() {
  if (!state.zones) return 0;
  if (state.ringMode === "all") return Math.max(0, ...shownLevels().map((l) => l.radius));
  return largestZone(visibleZones(state.zones));
}

function chooseView() {
  if (state.mapChoice !== "auto") return state.mapChoice;
  const largest = largestVisible();
  if (largest > 0 && largest < CLOSE_AUTO_MAX) return "close";
  const inside = inBox([state.lon, state.lat], NORDIC_BOX);
  if (!inside) return "world";
  return largest > NORDIC_MAX_ZONE ? "world" : "nordic";
}

/** Sets the map's view; the close-up is centred on the impact, at the chosen zoom or fitted. */
function applyView() {
  const view = chooseView();
  if (view !== "close") {
    map.setView(view);
    return;
  }
  const radiusKm = state.mapChoice === "close" && state.closeKm ? state.closeKm : fitKm(largestVisible());
  map.setView("close", { centre: [state.lon, state.lat], radiusKm });
}

/** Zooms the close-up in (1) or out (−1) round its current centre. */
function zoomBy(dir) {
  const current = map.view === "close" ? map.close : { centre: [state.lon, state.lat], radiusKm: fitKm(largestVisible()) };
  state.closeKm = zoomStep(current.radiusKm, dir);
  state.mapChoice = "close";
  state.touched = true;
  map.setView("close", { centre: current.centre, radiusKm: state.closeKm });
  writeUrl();
  render();
}

/** Opens the close-up centred on the impact, zoomed so that the rings on the map fit. */
function fitRings() {
  state.closeKm = fitKm(largestVisible());
  state.mapChoice = "close";
  state.touched = true;
  map.setView("close", { centre: [state.lon, state.lat], radiusKm: state.closeKm });
  writeUrl();
  render();
}

/** Marks a point and shows the effects there; the distance tool follows it. */
function setProbe(pt) {
  state.probe = [normLon(pt[0]), Math.max(-90, Math.min(90, pt[1]))];
  const km = distance([state.lon, state.lat], state.probe) / 1000;
  state.distanceKm = Math.min(MAX_DISTANCE_KM, Math.max(1, Math.round(km * 10) / 10));
  state.touched = true;
  commit({ keepView: true });
}

function visibleZones(z) {
  const out = {};
  for (const key of ZONES) out[key] = state.layers[key] ? z[key] : 0;
  return out;
}

// --- Recompute and render ------------------------------------------------------------------------

/**
 * Recomputes everything and renders it. Called after every change. `keepView` keeps the map view
 * (a click on the map never changes the map under the pointer).
 */
function commit({ keepView = false, writeHash = true } = {}) {
  try {
    state.result = computeImpact(currentInput());
    state.zones = zoneRadii(state.result);
    state.levels = ringLevels(state.result);
    state.inputError = null;
  } catch {
    // Out-of-range input never reaches the model through the controls; keep the last result.
    state.inputError = ["inputRange"];
  }
  if (!keepView) applyView();
  map.reset();
  if (writeHash && state.touched) writeUrl();
  render();
}

function render() {
  renderStatic();
  renderControls();
  renderScenarioNote();
  renderPlace();
  renderResults();
  renderZones();
  renderLegend();
  renderLevels();
  renderLevelTable();
  renderLadder();
  renderCities();
  renderDistance();
  renderProbe();
  renderDiagrams();
  renderMapPanel();
  renderNotice();
  renderShare();
  map.update({
    point: [state.lon, state.lat],
    zones: state.zones,
    layers: state.layers,
    ring: state.distanceKm * 1000,
    result: state.result,
    mode: state.ringMode,
    levels: state.ringMode === "all" ? shownLevels() : [],
    labels: mapLabels(),
    scales: catScales(),
    clickMode: state.clickMode,
    probe: state.probe,
    lengthText: (m) => F.length(m, state.lang),
  });
  map.setHighlight(state.highlight);
}

function renderStatic() {
  const t = T();
  document.documentElement.lang = state.lang;
  document.title = t.docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) setText(node, t[node.dataset.i18n] ?? "");
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel] ?? "");
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", String(b.dataset.lang === state.lang));
}

// Impactor controls ---------------------------------------------------------------------------------

const D_MIN = LIMITS.diameter.min;
const D_MAX = LIMITS.diameter.max;
const dToRange = (d) => Math.round((1000 * Math.log(d / D_MIN)) / Math.log(D_MAX / D_MIN));
const rangeToD = (p) => niceRound(D_MIN * (D_MAX / D_MIN) ** (p / 1000));
const R_MIN = 1;
const R_MAX = MAX_DISTANCE_KM;
const kmToRange = (km) => Math.round((1000 * Math.log(km / R_MIN)) / Math.log(R_MAX / R_MIN));
const rangeToKm = (p) => niceRound(R_MIN * (R_MAX / R_MIN) ** (p / 1000));

/** Rounds to 2 significant digits below 100 and 3 above, so slider values look tidy. */
function niceRound(x) {
  const digits = x < 100 ? 2 : 3;
  const p = 10 ** (Math.floor(Math.log10(x)) - digits + 1);
  return Math.round(x / p) * p;
}

function setInputValue(input, value) {
  if (document.activeElement === input) return; // never rewrite a field while it is being typed in
  const text = String(value);
  if (input.value !== text) input.value = text;
}

function renderControls() {
  const t = T();
  const grid = $("type-grid");
  if (!grid.childElementCount) {
    for (const kind of IMPACTOR_KINDS) {
      const input = el("input", { type: "radio", name: "type", value: kind, id: `type-${kind}` });
      grid.append(el("label", { className: "type", for: `type-${kind}` }, [input, el("span", { className: "type-name" }), el("span", { className: "type-hint" })]));
    }
  }
  for (const kind of IMPACTOR_KINDS) {
    const label = grid.querySelector(`label[for="type-${kind}"]`);
    setText(label.querySelector(".type-name"), t.types[kind].name);
    setText(label.querySelector(".type-hint"), t.types[kind].hint(F.fmt(IMPACTORS[kind].density, state.lang)));
    label.querySelector("input").checked = state.type === kind;
  }
  setInputValue($("d-range"), dToRange(state.diameter));
  setInputValue($("d-num"), state.diameter);
  setText($("d-out"), F.length(state.diameter, state.lang));
  setInputValue($("rho-range"), state.density);
  setInputValue($("rho-num"), state.density);
  setText($("rho-out"), `${F.fmt(state.density, state.lang)} kg/m³`);
  setText($("rho-help"), t.densityHelp(F.sig(strength(state.density) / 1e6, state.lang, 2)));
  setInputValue($("v-range"), state.speed);
  setInputValue($("v-num"), state.speed);
  setText($("v-out"), `${F.sig(state.speed, state.lang, 3)} km/s`);
  setInputValue($("a-range"), state.angle);
  setInputValue($("a-num"), state.angle);
  setText($("a-out"), `${F.sig(state.angle, state.lang, 3)}°`);
  const err = $("input-error");
  err.hidden = !state.inputError;
  setText(err, state.inputError ? t[state.inputError[0]] : "");
}

// Scenarios ---------------------------------------------------------------------------------------

function renderScenarioList() {
  const list = $("scenario-list");
  const t = T();
  if (!list.childElementCount) {
    for (const s of SCENARIOS) {
      const b = el("button", { type: "button", className: `chip${s.real ? "" : " hypo"}`, "data-scenario": s.id, "aria-pressed": "false" }, [el("span", { className: "chip-name" }), el("span", { className: "chip-tag" })]);
      b.addEventListener("click", () => applyScenario(s.id, true));
      list.append(b);
    }
  }
  for (const b of list.children) {
    const s = scenarioById(b.dataset.scenario);
    setText(b.querySelector(".chip-name"), t.scenarios[s.id].name);
    setText(b.querySelector(".chip-tag"), s.real ? t.scenarioReal : t.scenarioHypo);
    b.setAttribute("aria-pressed", String(state.scenario === s.id));
  }
}

function renderSources(ids) {
  const t = T();
  return el("div", { className: "sources" }, [
    el("p", { className: "sources-title", text: t.sourcesLabel }),
    el(
      "ul",
      {},
      ids.map((id) => {
        const s = SOURCES[id];
        return el("li", {}, [s.url ? el("a", { href: s.url, rel: "noopener noreferrer", text: s.text }) : el("span", { text: s.text })]);
      }),
    ),
  ]);
}

function renderScenarioNote() {
  renderScenarioList();
  const box = $("scenario-note");
  const s = state.scenario ? scenarioById(state.scenario) : null;
  box.hidden = !s;
  if (!s) {
    box.replaceChildren();
    return;
  }
  const t = T();
  const st = t.scenarios[s.id];
  const children = [el("h3", { className: "sub", text: st.name })];
  if (!s.real) children.push(el("p", { className: "badge-line" }, [el("strong", { className: "badge", text: t.willNotHit }), " ", st.status]));
  children.push(el("p", { text: st.text }));
  const assumed = s.assumed.map((k) => t.fieldNames[k]);
  children.push(el("p", { className: "help", text: t.estimatesNote(assumed) }));
  children.push(renderSources(s.sources));
  box.replaceChildren(...children);
}

function applyScenario(id, user) {
  const s = scenarioById(id);
  if (!s) return;
  state.scenario = id;
  state.type = s.input.type;
  state.diameter = s.input.diameter;
  state.density = s.input.density;
  state.speed = s.input.speed;
  state.angle = s.input.angle;
  state.targetChoice = s.input.target;
  if (s.input.waterDepth) {
    state.waterDepth = s.input.waterDepth;
    state.depthNote = "scenario";
  }
  const preset = [...CITIES, ...WATERS, ...WORLD].find((p) => p.lat === s.place.lat && p.lon === s.place.lon);
  setPoint(s.place.lat, s.place.lon, preset ? preset.id : null);
  if (user) {
    state.touched = true;
    state.mapChoice = "auto";
  }
  commit();
}

function clearScenario() {
  state.scenario = null;
}

// Place ---------------------------------------------------------------------------------------------

let placeLang = null;

function renderPlace() {
  const t = T();
  const sel = $("preset");
  const target = $("target");
  if (placeLang !== state.lang) {
    placeLang = state.lang;
    const group = (label, items) => el("optgroup", { label }, items.map((p) => el("option", { value: p.id, text: p.name ?? t.placeNames[p.id] })));
    sel.replaceChildren(el("option", { value: "", text: t.presetNone }), group(t.groupCities, CITIES), group(t.groupWaters, WATERS), group(t.groupWorld, WORLD));
    target.replaceChildren(...TARGET_CHOICES.map((k) => el("option", { value: k })));
  }
  if (sel.value !== (state.placeId ?? "")) sel.value = state.placeId ?? "";
  setInputValue($("lat"), state.lat);
  setInputValue($("lon"), state.lon);
  const surf = state.surface === "land" ? t.surfaceLand : state.surface === "water" ? t.surfaceWater : t.surfaceUnknown;
  setText($("surface"), `${F.latLon(state.lat, state.lon, state.lang, t.hemi)} · ${surf}`);
  for (const option of target.options) {
    const k = option.value;
    setText(option, k === "auto" ? t.targetAuto(t.targets[state.surface === "water" ? "water" : "crystalline"]) : t.targets[k]);
  }
  if (target.value !== state.targetChoice) target.value = state.targetChoice;
  const water = effectiveTarget() === "water";
  $("depth-field").hidden = !water;
  setInputValue($("depth"), state.waterDepth);
  setText($("depth-help"), t.depthHelp(state.depthNote));
}

// Energy, time and mass in words ------------------------------------------------------------------

/** Energy in TNT equivalent: tonnes, kilotons, megatons or millions of megatons. */
function tnt(mt) {
  const t = T();
  const L = state.lang;
  if (!(mt > 0)) return t.tntUnits.t("0");
  if (mt >= 1e6) {
    const [n, scale] = F.bigParts(mt);
    return t.tntUnits.mtBig(F.sig(n, L, 2), scale);
  }
  if (mt >= 1) return t.tntUnits.mt(F.sig(mt, L, 2));
  if (mt >= 1e-3) return t.tntUnits.kt(F.sig(mt * 1e3, L, 2));
  return t.tntUnits.t(F.sig(mt * 1e6, L, 2));
}

/** A number of years, with "million" and "billion" words for large ones. */
function years(y) {
  const t = T();
  const L = state.lang;
  if (y < 1 / 12) return t.everyDays(F.sig(y * 365.25, L, 2));
  const [n, scale] = F.bigParts(y);
  return t.everyYears(F.sig(n, L, 2), scale);
}

/** A mass in kg or tonnes, with "million" and "billion" words for large ones. */
function massWords(kg) {
  const t = T();
  const L = state.lang;
  if (kg < 1000) return t.massKg(F.sig(kg, L, 2));
  const [n, scale] = F.bigParts(kg / 1000);
  return t.massTonnes(F.sig(n, L, 2), scale);
}

// Results ---------------------------------------------------------------------------------------------

function card(title, lines, extra = null) {
  return el("section", { className: "card" }, [el("h3", { text: title }), ...lines.filter(Boolean).map((l) => (typeof l === "string" ? el("p", { text: l }) : l)), extra]);
}

function renderResults() {
  const t = T();
  const r = state.result;
  const L = state.lang;
  if (!r) {
    $("cards").replaceChildren();
    setText($("summary"), "");
    return;
  }
  const len = (m) => F.length(m, L);
  const u = unitWords();
  const where = placeName(state.placeId) ?? F.latLon(state.lat, state.lon, L, t.hemi);
  setText($("summary"), t.summary({ r, where, len, sig: (x, d) => F.sig(x, L, d), zones: state.zones, typeName: t.types[state.type].short, mt: tnt(r.energyMt) }));

  const cards = [];
  // Energy and frequency.
  cards.push(
    card(t.energyTitle, [
      t.energyText(F.sci(r.energy, L, 2), tnt(r.energyMt), F.sig(r.hiroshimas, L, 2)),
      t.recurrenceText(years(r.recurrenceYears)),
      t.massText(massWords(r.mass)),
    ]),
  );
  // Entry.
  const e = r.entry;
  const entryLines = [t.strengthText(F.sig(e.strength / 1e6, L, 2))];
  if (e.kind === "intact") entryLines.push(t.entryIntact(F.speed(e.groundSpeed, L)));
  else if (e.kind === "broken") entryLines.push(t.entryBroken(len(e.breakupAltitude), F.speed(e.groundSpeed, L), len(e.dispersion)));
  else entryLines.push(t.entryAirburst(len(e.breakupAltitude), len(e.burstAltitude), F.speed(e.burstSpeed, L)));
  if (!r.airburst) entryLines.push(t.groundShare(F.fmt(Math.round(r.groundShare * 100), L)));
  else entryLines.push(t.airburstEnergy(tnt(r.blastEnergy / C.JPerMt)));
  cards.push(card(t.entryTitle, entryLines));
  // Crater.
  const craterLines = [];
  if (r.airburst) {
    craterLines.push(t.noCraterAirburst);
    if (r.strewnField) craterLines.push(t.strewnField);
  } else {
    if (r.water) {
      craterLines.push(t.waterCavity(len(r.water.cavityDiameter), len(r.water.depth)));
      craterLines.push(r.water.seafloorCrater ? t.seafloorSpeed(F.speed(r.water.seafloorSpeed, L)) : t.noSeafloor);
    }
    if (r.crater) {
      const c = r.crater;
      craterLines.push(t.craterFinal(len(c.diameter), len(c.depth), t.craterKinds[c.kind]));
      craterLines.push(t.craterTransient(len(c.transient), len(c.transientDepth)));
      if (r.craterField) craterLines.push(t.craterField);
    }
  }
  cards.push(card(t.craterTitle, craterLines));
  // Fireball.
  const fireLines = [];
  if (r.fireball) fireLines.push(t.fireballText(len(r.fireball.radius), F.duration(r.fireball.peakTime, L, u), F.duration(r.fireball.duration, L, u)), t.burnsText(len(state.zones.burns)));
  else fireLines.push(r.airburst ? t.noFireballAirburst : t.noFireballSlow);
  cards.push(card(t.fireTitle, fireLines));
  // Earthquake.
  const quakeLines = [];
  if (r.magnitude !== null) {
    quakeLines.push(t.quakeText(F.fmt(r.magnitude, L, 1)));
    quakeLines.push(state.zones.shaking > 0 ? t.shakingText(len(state.zones.shaking)) : t.noStrongShaking);
  } else quakeLines.push(r.airburst ? t.noQuakeAirburst : t.noQuake);
  cards.push(card(t.quakeTitle, quakeLines));
  // Air blast.
  const blastLines = [t.blastText(tnt(r.blastEnergy / C.JPerMt), r.blastAltitude > 0 ? len(r.blastAltitude) : null)];
  blastLines.push(state.zones.windows > 0 ? t.windowsText(len(state.zones.windows)) : t.noWindows);
  if (state.zones.collapse > 0) blastLines.push(t.collapseText(len(state.zones.collapse)));
  cards.push(card(t.blastTitle, blastLines));
  // Ejecta.
  const ejectaLines = [];
  if (r.crater) {
    const one = levelRadius("ejecta-e1m");
    const cm = levelRadius("ejecta-e1cm");
    if (r.surfaceEnergy / C.JPerMt < 200) ejectaLines.push(t.ejectaBlocked);
    ejectaLines.push(t.ejectaText(one > 0 ? len(one) : null, cm > 0 ? len(cm) : null));
  } else ejectaLines.push(t.noEjecta);
  cards.push(card(t.ejectaTitle, ejectaLines));
  // Tsunami.
  if (r.water) cards.push(card(t.tsunamiTitle, [t.tsunamiText(len(r.water.cavityDiameter), len(r.water.depth))]));
  $("cards").replaceChildren(...cards);
}

/** Radius (m) of a damage level for the current result; 0 where it does not occur. */
const levelRadius = (id) => state.levels.find((l) => l.id === id)?.radius ?? 0;

function renderZones() {
  const t = T();
  const z = state.zones;
  const list = $("zone-list");
  if (!z) {
    list.replaceChildren();
    return;
  }
  const items = ZONES.map((key) => {
    const r = z[key];
    const name = key === "crater" && state.result && !state.result.crater && state.result.water ? t.zoneNames.cavity : t.zoneNames[key];
    const value = r > 0 ? t.radius(F.length(r, state.lang)) : t.zoneNone;
    return el("li", { "data-zone": key }, [el("span", { className: `swatch z-${key}`, "aria-hidden": "true" }), el("strong", { text: name }), ` ${value}. `, el("span", { className: "crit", text: t.zoneCriteria[key] })]);
  });
  list.replaceChildren(...items);
}

/** Pointing at or focusing `row` highlights ring `id` on the map (and dims the others). */
function highlightFrom(row, id) {
  const on = () => {
    state.highlight = id;
    map.setHighlight(id);
  };
  const off = () => {
    if (state.highlight !== id) return;
    state.highlight = null;
    map.setHighlight(null);
  };
  row.addEventListener("pointerenter", on);
  row.addEventListener("pointerleave", () => {
    if (!row.contains(document.activeElement)) off();
  });
  row.addEventListener("focusin", on);
  row.addEventListener("focusout", (ev) => {
    if (!row.contains(ev.relatedTarget)) off();
  });
}

function renderLegend() {
  const t = T();
  const list = $("legend");
  if (!list.childElementCount) {
    const keys = [...ZONES, "ring", "craters", "cities"];
    for (const key of keys) {
      const input = el("input", { type: "checkbox", id: `layer-${key}`, "data-layer": key });
      input.addEventListener("change", () => {
        state.layers[key] = input.checked;
        commit({ keepView: true, writeHash: false });
      });
      const row = el("li", { className: ZONES.includes(key) ? "zone-item" : null, "data-legend": key }, [el("label", { className: "check", for: `layer-${key}` }, [input, el("span", { className: `swatch ${ZONES.includes(key) ? `z-${key}` : `l-${key}`}`, "aria-hidden": "true" }), el("span", { className: "layer-name" })])]);
      if (ZONES.includes(key)) highlightFrom(row, key);
      list.append(row);
    }
  }
  for (const input of list.querySelectorAll("input[data-layer]")) {
    const key = input.dataset.layer;
    input.checked = state.layers[key];
    setText(input.parentElement.querySelector(".layer-name"), t.layerNames[key]);
  }
  for (const row of list.querySelectorAll(".zone-item")) row.hidden = state.ringMode !== "main";
  for (const b of document.querySelectorAll("button[data-rings]")) b.setAttribute("aria-pressed", String(b.dataset.rings === state.ringMode));
  setText($("rings-help"), state.ringMode === "all" ? t.ringAllHelp : t.ringMainHelp);
}

// Damage levels ----------------------------------------------------------------------------------------

/**
 * Each category's colour scale { weak, strong } from the page's CSS (light or dark scheme). Read
 * once per colour scheme: reading computed styles after every change would force the browser to
 * recalculate styles on each slider step.
 */
let scaleCache = null;
function catScales() {
  if (scaleCache) return scaleCache;
  const cs = getComputedStyle($("map"));
  const get = (name) => cs.getPropertyValue(name).trim();
  scaleCache = Object.fromEntries(CATEGORIES.map((c) => [c, { weak: get(`--cat-${c}-weak`), strong: get(`--cat-${c}-strong`) }]));
  return scaleCache;
}

/** "VII–VIII" for an earthquake level. */
function bandText(def) {
  const b = quakeBand(def);
  return b ? `${roman(b[0])}–${roman(b[1])}` : "";
}

/** What happens at a level, as a sentence. */
function levelName(def) {
  const t = T();
  // Described by the band's lower end, but never as intensity I ("not felt") for a band that is felt.
  if (def.cat === "quake") return t.quakeLevel(bandText(def), t.mercalliShort[Math.max(2, quakeBand(def)[0])]);
  if (def.cat === "ejecta") return t.ejectaLevel(F.length(def.value, state.lang));
  return t.levelNames[def.id];
}

/** A level's short label for the map. */
function levelShort(def) {
  const t = T();
  if (def.cat === "quake") return t.quakeShort(bandText(def));
  if (def.cat === "ejecta") return t.ejectaShort(F.length(def.value, state.lang));
  return t.levelShort[def.id];
}

/** Label text for every ring the map may draw. */
function mapLabels() {
  const t = T();
  if (state.ringMode === "main") {
    const cavity = state.result && !state.result.crater && state.result.water;
    return Object.fromEntries(ZONES.map((k) => [k, k === "crater" && cavity ? t.zoneNames.cavity : t.layerNames[k]]));
  }
  return Object.fromEntries(state.levels.map((l) => [l.id, levelShort(l)]));
}

/** A small line in a level's colour and its category's dash pattern (SVG, no markup strings). */
function swatch(cat, colour) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "lv-swatch");
  svg.setAttribute("viewBox", "0 0 30 14");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const line = document.createElementNS(SVG_NS, "line");
  const dash = CAT_DASH[cat].length ? CAT_DASH[cat].join(" ") : "none";
  for (const [k, v] of Object.entries({ x1: 1, y1: 7, x2: 29, y2: 7, stroke: colour, "stroke-width": 3, "stroke-dasharray": dash })) line.setAttribute(k, String(v));
  svg.append(line);
  return svg;
}

/** The "All levels" legend: a group per category with its own switch, a row per level. */
function renderLevels() {
  const t = T();
  const box = $("levels");
  box.hidden = state.ringMode !== "all";
  if (!box.childElementCount) {
    for (const cat of CATEGORIES) {
      const input = el("input", { type: "checkbox", id: `cat-${cat}`, "data-cat": cat });
      input.addEventListener("change", () => {
        state.cats[cat] = input.checked;
        state.touched = true;
        commit({ keepView: true });
      });
      const list = el("ul", { className: "legend" });
      for (const def of LEVEL_DEFS.filter((d) => d.cat === cat)) {
        const cb = el("input", { type: "checkbox", id: `lv-${def.id}`, "data-level": def.id });
        cb.addEventListener("change", () => {
          if (cb.checked) state.levelOff.delete(def.id);
          else state.levelOff.add(def.id);
          commit({ keepView: true, writeHash: false });
        });
        const label = el("label", { className: "check", for: `lv-${def.id}` }, [cb, el("span", { className: "lv-sw" }), el("span", { className: "lv-text" }, [el("span", { className: "lv-name" }), el("span", { className: "lv-radius" })])]);
        const row = el("li", { className: "level-row", "data-level": def.id }, [label]);
        highlightFrom(row, def.id);
        list.append(row);
      }
      box.append(el("fieldset", { "data-cat": cat }, [el("legend", {}, [el("label", { className: "check", for: `cat-${cat}` }, [input, el("span", { className: "cat-name" })])]), list]));
    }
  }
  if (box.hidden) return;
  const scales = catScales();
  for (const fs of box.querySelectorAll("fieldset")) {
    const cat = fs.dataset.cat;
    fs.classList.toggle("off", !state.cats[cat]);
    $(`cat-${cat}`).checked = state.cats[cat];
    setText(fs.querySelector(".cat-name"), t.catNames[cat]);
  }
  for (const level of state.levels) {
    const row = box.querySelector(`li[data-level="${level.id}"]`);
    if (!row) continue;
    const cb = row.querySelector("input");
    const ok = level.status === "ok";
    cb.checked = ok && !state.levelOff.has(level.id);
    cb.disabled = !ok || !state.cats[level.cat];
    row.dataset.status = level.status;
    setText(row.querySelector(".lv-name"), levelName(level));
    setText(row.querySelector(".lv-radius"), ok ? t.radius(F.length(level.radius, state.lang)) : t.levelNone(t.levelReasons[level.reason]));
    row.querySelector(".lv-sw").replaceChildren(swatch(level.cat, levelColour(level, scales[level.cat])));
  }
}

function thresholdText(level) {
  const t = T();
  const L = state.lang;
  switch (level.kind) {
    case "jm2":
      return state.result.fireball ? F.exposure(levelThreshold(state.result, level), L) : "–";
    case "pa":
      return F.pressure(level.value, L);
    case "wind":
      return t.thresholdWind(F.speed(level.value, L), F.pressure(level.pa, L));
    case "meff":
      return t.thresholdMeff(F.fmt(level.value, L, 0));
    case "m":
      return t.thresholdThick(F.length(level.value, L));
    default:
      return "–";
  }
}

function arrivalText(level) {
  if (level.arrival === null) return "–";
  const d = F.duration(level.arrival, state.lang, unitWords());
  return level.arrivalKind === "heat" ? T().arrivalHeat(d) : d;
}

/** The full table of damage levels, smallest ring first; levels that do not occur last. */
function renderLevelTable() {
  const t = T();
  const L = state.lang;
  $("level-head").replaceChildren(...t.levelsColumns.map((c) => el("th", { scope: "col", text: c })));
  const body = $("level-body");
  if (!state.result) {
    body.replaceChildren();
    return;
  }
  const scales = catScales();
  const point = [state.lon, state.lat];
  body.replaceChildren(
    ...sortLevels(state.levels).map((level) => {
      const ok = level.status === "ok";
      let what = levelName(level);
      if (!ok) what += ` – ${t.levelNone(t.levelReasons[level.reason])}`;
      else if (level.cut) what += ` (${t.levelCut[level.cut]})`;
      return el("tr", { "data-level": level.id, "data-status": level.status }, [
        el("td", {}, [el("span", { className: "lv-cat" }, [swatch(level.cat, levelColour(level, scales[level.cat])), t.catNames[level.cat]])]),
        el("th", { scope: "row", text: what }),
        el("td", { text: thresholdText(level) }),
        el("td", { text: ok ? F.length(level.radius, L) : "–" }),
        el("td", { text: ok ? F.area(capArea(level.radius), L) : "–" }),
        el("td", { text: arrivalText(level) }),
        el("td", { text: ok ? t.citiesInside(countWithin(point, level.radius, CITIES), CITIES.length) : "–" }),
      ]);
    }),
  );
  $("levels-sources").replaceChildren(renderSources(["collins2005", "impactEarthCode", "glasstone1977"]));
}

/** An energy range in TNT, in the unit of its upper end. */
function tntRange(low, high) {
  if (low === high) return tnt(low);
  const t = T();
  const L = state.lang;
  if (high < 1) return t.tntUnits.kt(`${F.sig(low * 1e3, L, 2)}–${F.sig(high * 1e3, L, 2)}`);
  return t.tntUnits.mt(`${F.sig(low, L, 2)}–${F.sig(high, L, 2)}`);
}

/** The energy ladder: this impact among reference events, with the values as text. */
function renderLadder() {
  const t = T();
  const list = $("ladder");
  if (!state.result) {
    list.replaceChildren();
    return;
  }
  list.replaceChildren(
    ...ladderRows(state.result.energyMt).map((row) => {
      const mine = row.id === "this";
      const bar = el("span", { className: "l-bar" });
      bar.style.setProperty("--from", String(row.from));
      bar.style.setProperty("--to", String(row.to));
      const note = mine ? "" : t.ladderNotes[row.id];
      return el("li", { className: mine ? "l-this" : null, "data-ladder": row.id }, [
        el("span", { className: "l-text" }, [el("span", { className: "l-name", text: mine ? t.ladderThis : t.ladderNames[row.id] }), `: ${tntRange(row.low, row.high)}`, note ? el("span", { className: "l-note", text: ` (${note})` }) : null]),
        el("span", { className: "l-track", "aria-hidden": "true" }, [bar]),
      ]);
    }),
  );
  $("ladder-axis").replaceChildren(...t.ladderAxis.map((x) => el("span", { text: x })));
  $("ladder-sources").replaceChildren(renderSources([...new Set(REFERENCES.flatMap((x) => x.sources))]));
}

/** The marked point: where it is, everything the model gives there and the rings it lies inside. */
function renderProbe() {
  const t = T();
  const L = state.lang;
  const box = $("probe");
  box.hidden = !(state.clickMode === "probe" || state.probe);
  if (box.hidden) return;
  const has = Boolean(state.probe && state.result);
  for (const node of [$("probe-effects"), $("probe-inside"), box.querySelector(".probe-sub")]) node.hidden = !has;
  $("probe-remove").hidden = !state.probe;
  if (!has) {
    setText($("probe-where"), t.probeHelp);
    return;
  }
  const d = distance([state.lon, state.lat], state.probe);
  const e = effectsAt(state.result, d);
  setText($("probe-where"), t.probeWhere(F.latLon(state.probe[1], state.probe[0], L, t.hemi), F.km(d, L)));
  $("probe-effects").replaceChildren(...effectRows(e).flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })]));
  const inside = state.levels.filter((l) => l.status === "ok" && l.radius > d);
  const items = CATEGORIES.flatMap((cat) => {
    const here = inside.filter((l) => l.cat === cat).sort((a, b) => a.rank - b.rank);
    return here.length ? [el("li", { "data-cat": cat }, [el("strong", { text: `${t.catNames[cat]}: ` }), here.map((l) => levelName(l)).join("; ")])] : [];
  });
  $("probe-inside").replaceChildren(...(items.length ? items : [el("li", { text: t.probeOutside })]));
}

// Effects at a distance --------------------------------------------------------------------------------

function heatText(e) {
  const t = T();
  const L = state.lang;
  if (!e.thermal) return state.result && state.result.airburst ? t.heatNotModelled : t.heatNone;
  if (e.thermal.insideFireball) return t.insideFireball;
  if (e.thermal.belowHorizon) return t.belowHorizon;
  const effects = e.thermal.effects.map((k) => t.thermalEffects[k]);
  const peak = t.heatPeak(F.duration(e.thermal.peakTime, L, unitWords()));
  return `${F.exposure(e.thermal.exposure, L)} (${peak})${effects.length ? ` – ${effects.join(", ")}` : ""}`;
}

function quakeText(e) {
  const t = T();
  if (!e.seismic) return t.quakeNone;
  const m = e.seismic.mercalli;
  const when = t.after(F.duration(e.seismic.arrival, state.lang, unitWords()));
  if (!m) return `${t.notFelt} (${when})`;
  return `${t.mercalliRange(roman(m[0]), roman(m[1]))} – ${t.mercalliShort[m[0]]} (${when})`;
}

function blastText(e) {
  const t = T();
  const L = state.lang;
  if (!e.blast) return t.blastNone;
  if (e.blast.overpressure < 1) return t.blastUnnoticed;
  const dmg = e.blast.damage.length ? ` – ${t.blastDamage[e.blast.damage[0]]}` : "";
  return `${F.pressure(e.blast.overpressure, L)}, ${t.wind(F.speed(e.blast.wind, L))} (${t.after(F.duration(e.blast.arrival, L, unitWords()))})${dmg}`;
}

function ejectaText(e) {
  const t = T();
  const L = state.lang;
  if (!e.ejecta) return t.ejectaNone;
  const s = e.ejecta.status;
  if (s === "deposit") return `${F.length(e.ejecta.thickness, L)} (${t.after(F.duration(e.ejecta.arrival, L, unitWords()))})`;
  return t.ejectaStatus[s];
}

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const roman = (n) => ROMAN[n] ?? "";

function renderCities() {
  const t = T();
  const head = $("city-head");
  head.replaceChildren(...t.cityColumns.map((c) => el("th", { scope: "col", text: c })));
  const body = $("city-body");
  if (!state.result) {
    body.replaceChildren();
    return;
  }
  const rows = CITIES.map((c) => ({ c, d: distance([state.lon, state.lat], [c.lon, c.lat]) })).sort((a, b) => a.d - b.d);
  body.replaceChildren(
    ...rows.map(({ c, d }) => {
      const e = effectsAt(state.result, d);
      const sev = severity(e);
      return el("tr", { "data-city": c.id, "data-severity": sev }, [
        el("th", { scope: "row", text: c.name }),
        el("td", { text: F.km(d, state.lang) }),
        el("td", {}, [el("span", { className: `sev sev-${sev}`, text: t.severity[sev] })]),
        el("td", { text: heatText(e) }),
        el("td", { text: quakeText(e) }),
        el("td", { text: blastText(e) }),
        el("td", { text: ejectaText(e) }),
      ]);
    }),
  );
}

function renderDistance() {
  const t = T();
  setInputValue($("r-range"), kmToRange(state.distanceKm));
  setInputValue($("r-num"), state.distanceKm);
  const list = $("dist-effects");
  if (!state.result) {
    list.replaceChildren();
    return;
  }
  const e = effectsAt(state.result, state.distanceKm * 1000);
  list.replaceChildren(...effectRows(e).flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v })]));
}

/** [label, text] for everything the model gives at one place (heat, earthquake, blast, ejecta). */
function effectRows(e) {
  const t = T();
  const rows = [
    [t.distLight, e.insideCrater ? t.insideCrater : e.insideCavity ? t.insideCavity : heatText(e)],
    [t.distQuake, quakeText(e)],
    [t.distBlast, blastText(e)],
    [t.distEjecta, ejectaText(e)],
  ];
  if (e.blast && e.blast.damage.length > 1) rows.push([t.distDamage, e.blast.damage.map((k) => t.blastDamage[k]).join("; ")]);
  if (e.seismic && e.seismic.mercalli) rows.push([t.distShaking, t.mercalliLong[e.seismic.mercalli[0]]]);
  return rows;
}

function renderDiagrams() {
  const t = T();
  const r = state.result;
  if (!r) return;
  const L = state.lang;
  const km = (m) => (m >= 1000 ? `${F.sig(m / 1000, L, 3)} km` : `${F.sig(m, L, 3)} m`);
  // Widths come from the ResizeObserver below; reading them here, right after the page was
  // changed, would force a layout of the whole page on every slider step.
  const width = (id) => {
    if (!diagramWidths.has(id)) diagramWidths.set(id, $(id).parentElement.clientWidth);
    return diagramWidths.get(id) || 600;
  };
  renderEntry($("entry-svg"), r, { altitude: t.diagAltitude, distance: (x) => t.diagDistance(x), breakup: t.diagBreakup, burst: t.diagBurst, ground: t.diagGround, km }, width("entry-svg"));
  setText($("entry-cap"), t.entryCaption);
  const crater = r.crater;
  $("crater-fig").hidden = !crater;
  if (crater) {
    renderCrater($("crater-svg"), crater, { km }, width("crater-svg"));
    setText($("crater-cap"), `${t.craterLegend} ${t.craterCaption(t.craterKinds[crater.kind])}`);
  }
}

// The diagrams are drawn at their real width so their text keeps its size; redraw on resize.
const diagramWidths = new Map();
if ("ResizeObserver" in window) {
  const observer = new ResizeObserver((entries) => {
    let changed = false;
    for (const entry of entries) {
      const id = entry.target.querySelector("svg").id;
      const w = Math.round(entry.contentRect.width);
      if (w && w !== diagramWidths.get(id)) {
        diagramWidths.set(id, w);
        changed = true;
      }
    }
    if (changed) renderDiagrams();
  });
  for (const id of ["entry-svg", "crater-svg"]) observer.observe($(id).parentElement);
}

// Map panel and animation -----------------------------------------------------------------------------

function renderMapPanel() {
  const t = T();
  const view = map.view;
  for (const b of document.querySelectorAll("button[data-view]")) b.setAttribute("aria-pressed", String(b.dataset.view === view));
  $("map-auto").checked = state.mapChoice === "auto";
  const where = placeName(state.placeId) ?? F.latLon(state.lat, state.lon, state.lang, t.hemi);
  $("map").setAttribute("aria-label", t.mapLabel(t.viewNames[view], where));
  let msg = "";
  if (state.data.status === "failed") msg = t.mapUnavailable;
  else if (!map.contains([state.lon, state.lat])) msg = view === "close" ? t.closeOutside : t.mapOutside;
  setText($("map-msg"), msg);
  const close = view === "close";
  $("zoom-bar").hidden = !close;
  $("close-note").hidden = !close;
  if (close) {
    setText($("zoom-state"), t.zoomState(F.length(map.close.radiusKm * 1000, state.lang)));
    setText($("close-note"), t.closeSnap);
  }
  for (const b of document.querySelectorAll("button[data-click]")) b.setAttribute("aria-pressed", String(b.dataset.click === state.clickMode));
  const radii = state.ringMode === "all" ? shownLevels().map((l) => l.radius) : state.zones ? ZONES.filter((k) => state.layers[k] && state.zones[k] > 0).map((k) => state.zones[k]) : [];
  const len = (m) => F.length(m, state.lang);
  setText($("ring-note"), radii.length ? t.ringsDrawn(radii.length, len(Math.min(...radii)), len(Math.max(...radii))) : t.ringsNone);
  const play = $("play");
  play.disabled = map.reducedMotion || !state.result;
  setText($("anim-note"), map.reducedMotion ? t.animReduced : t.animNote);
  renderAnim(map.animState, null);
}

function renderAnim(animState, frame) {
  const t = T();
  const label = animState === "playing" || animState === "waiting" ? t.pause : animState === "paused" ? t.resume : animState === "done" ? t.replay : t.play;
  setText($("play"), label);
  if (frame) setText($("clock-time"), F.duration(frame.time, state.lang, unitWords()));
  else if (animState === "idle") setText($("clock-time"), F.duration(0, state.lang, unitWords()));
}

// Notices and sharing ---------------------------------------------------------------------------------

function renderNotice() {
  const box = $("notice");
  box.hidden = !state.notice;
  let text = "";
  if (state.notice) {
    const value = T()[state.notice[0]];
    text = typeof value === "function" ? value(...state.notice.slice(1)) : value;
  }
  setText($("notice-text"), text);
}

function renderShare() {
  setText($("share-status"), state.shareMessage ? T()[state.shareMessage] : "");
}

function shareUrl() {
  const u = new URL(window.location.href);
  u.hash = hashValues();
  return u.toString();
}

function hashValues() {
  return formatHash({
    s: state.scenario,
    type: state.type,
    d: state.diameter,
    rho: state.density,
    v: state.speed,
    a: state.angle,
    lat: state.lat,
    lon: state.lon,
    p: state.placeId,
    t: state.targetChoice,
    w: effectiveTarget() === "water" ? state.waterDepth : null,
    r: state.distanceKm,
    map: state.mapChoice === "auto" ? null : state.mapChoice,
    z: state.mapChoice === "close" ? state.closeKm : null,
    rings: state.ringMode === "all" ? "all" : null,
    cats: state.ringMode === "all" && CATEGORIES.some((c) => !state.cats[c]) ? CATEGORIES.filter((c) => state.cats[c]) : null,
  });
}

// The address bar is updated a moment after the last change, not on every slider step: browsers
// throttle (and warn about) many history updates in a row.
let urlTimer = 0;
function writeUrl() {
  clearTimeout(urlTimer);
  urlTimer = setTimeout(writeUrlNow, 250);
}

function writeUrlNow() {
  urlTimer = 0;
  const hash = hashValues();
  if (window.location.hash !== hash) {
    try {
      history.replaceState(null, "", hash || window.location.pathname + window.location.search);
    } catch {
      // Some embedded browsers refuse; the copy-link button still works.
    }
  }
}

/** Applies a hash from the address bar. Invalid values are ignored and reported. */
function applyHash(hash) {
  const { values, invalid } = parseHash(hash);
  if (values.s) applyScenario(values.s, false);
  if (values.type) {
    state.type = values.type;
    if (values.rho === undefined) state.density = IMPACTORS[values.type].density;
  }
  if (values.d !== undefined) state.diameter = values.d;
  if (values.rho !== undefined) state.density = values.rho;
  if (values.v !== undefined) state.speed = values.v;
  if (values.a !== undefined) state.angle = values.a;
  if (values.p) {
    const p = placeById(values.p);
    setPoint(p.lat, p.lon, p.id);
  }
  if (values.lat !== undefined || values.lon !== undefined) {
    const lat = values.lat ?? state.lat;
    const lon = values.lon ?? state.lon;
    const p = values.p ? placeById(values.p) : null;
    setPoint(lat, lon, p && p.lat === lat && p.lon === lon ? p.id : null);
  }
  if (values.t) state.targetChoice = values.t;
  if (values.w !== undefined) {
    state.waterDepth = values.w;
    state.depthNote = "custom";
  }
  if (values.r !== undefined) state.distanceKm = values.r;
  // A link leaves out the view options that are at their defaults (see hashValues), so an option
  // missing from a link means its default, not whatever an earlier link in this tab set. An option
  // that is present but invalid keeps the current value, as every other key does.
  if (Object.keys(values).length) {
    const absent = (key) => values[key] === undefined && !invalid.includes(key);
    if (absent("map")) state.mapChoice = "auto";
    if (absent("z")) state.closeKm = null;
    if (absent("rings")) state.ringMode = "main";
    if (absent("cats")) for (const c of CATEGORIES) state.cats[c] = true;
  }
  if (values.map) state.mapChoice = values.map;
  if (values.z !== undefined) state.closeKm = values.z;
  if (values.rings) state.ringMode = values.rings;
  if (values.cats) for (const c of CATEGORIES) state.cats[c] = values.cats.includes(c);
  const changedScenario = ["type", "d", "rho", "v", "a", "lat", "lon", "p", "t", "w"].some((k) => values[k] !== undefined && !values.s);
  if (changedScenario) state.scenario = null;
  state.notice = invalid.length ? ["hashInvalid", invalid] : null;
  if (Object.keys(values).length) state.touched = true;
  commit({ writeHash: false });
}

// --- Events ---------------------------------------------------------------------------------------

function userChange(fn, opts = {}) {
  return (event) => {
    fn(event);
    state.touched = true;
    state.shareMessage = null;
    commit(opts);
  };
}

function numberFrom(input, min, max) {
  const v = input.valueAsNumber;
  if (!Number.isFinite(v) || v < min || v > max) return null;
  return v;
}

function wire() {
  for (const b of document.querySelectorAll("[data-lang]")) {
    b.addEventListener("click", () => {
      state.lang = b.dataset.lang;
      writeStored(LANG_KEY, state.lang);
      render();
      renderLearn();
      map.redraw();
    });
  }
  $("notice-close").addEventListener("click", () => {
    state.notice = null;
    renderNotice();
  });
  $("type-grid").addEventListener(
    "change",
    userChange((ev) => {
      const kind = ev.target.value;
      if (!IMPACTOR_KINDS.includes(kind)) return;
      state.type = kind;
      state.density = IMPACTORS[kind].density;
      clearScenario();
    }),
  );
  const field = (rangeId, numId, key, min, max, fromRange = (x) => x) => {
    $(rangeId).addEventListener(
      "input",
      userChange((ev) => {
        state[key] = fromRange(Number(ev.target.value));
        state.inputError = null;
        clearScenario();
      }),
    );
    $(numId).addEventListener("change", (ev) => {
      const v = numberFrom(ev.target, min, max);
      if (v === null) {
        state.inputError = ["inputRange"];
        ev.target.value = String(state[key]);
        renderControls();
        return;
      }
      state[key] = Math.round(v * 100) / 100;
      state.inputError = null;
      clearScenario();
      state.touched = true;
      commit();
    });
  };
  field("d-range", "d-num", "diameter", LIMITS.diameter.min, LIMITS.diameter.max, rangeToD);
  field("rho-range", "rho-num", "density", LIMITS.density.min, LIMITS.density.max);
  field("v-range", "v-num", "speed", LIMITS.speed.min, LIMITS.speed.max);
  field("a-range", "a-num", "angle", LIMITS.angle.min, LIMITS.angle.max);

  $("preset").addEventListener(
    "change",
    userChange((ev) => {
      const p = placeById(ev.target.value);
      if (!p) return;
      setPoint(p.lat, p.lon, p.id);
      if (p.depth) {
        state.targetChoice = "water";
        state.waterDepth = p.depth;
        state.depthNote = p.depthNote;
      } else {
        state.targetChoice = "crystalline";
      }
      clearScenario();
    }),
  );
  for (const id of ["lat", "lon"]) {
    $(id).addEventListener("change", (ev) => {
      const v = numberFrom(ev.target, id === "lat" ? -90 : -180, id === "lat" ? 90 : 180);
      if (v === null) {
        state.inputError = ["coordsInvalid"];
        ev.target.value = String(state[id]);
        renderControls();
        return;
      }
      state.inputError = null;
      setPoint(id === "lat" ? v : state.lat, id === "lon" ? v : state.lon, null);
      state.targetChoice = "auto";
      clearScenario();
      state.touched = true;
      commit();
    });
  }
  $("target").addEventListener(
    "change",
    userChange((ev) => {
      if (!TARGET_CHOICES.includes(ev.target.value)) return;
      state.targetChoice = ev.target.value;
      clearScenario();
    }),
  );
  $("depth").addEventListener("change", (ev) => {
    const v = numberFrom(ev.target, LIMITS.waterDepth.min, LIMITS.waterDepth.max);
    if (v === null) {
      state.inputError = ["depthInvalid"];
      ev.target.value = String(state.waterDepth);
      renderControls();
      return;
    }
    state.waterDepth = Math.round(v);
    state.depthNote = "custom";
    state.inputError = null;
    clearScenario();
    state.touched = true;
    commit();
  });
  $("r-range").addEventListener(
    "input",
    userChange((ev) => {
      state.distanceKm = rangeToKm(Number(ev.target.value));
    }, { keepView: true }),
  );
  $("r-num").addEventListener("change", (ev) => {
    const v = numberFrom(ev.target, 1, MAX_DISTANCE_KM);
    if (v === null) {
      ev.target.value = String(state.distanceKm);
      return;
    }
    state.distanceKm = Math.round(v * 10) / 10;
    state.touched = true;
    commit({ keepView: true });
  });
  for (const b of document.querySelectorAll("button[data-view]")) {
    b.addEventListener("click", () => {
      state.mapChoice = b.dataset.view;
      state.touched = true;
      applyView();
      writeUrl();
      render();
    });
  }
  $("map-auto").addEventListener("change", (ev) => {
    state.mapChoice = ev.target.checked ? "auto" : map.view;
    if (state.mapChoice === "close") state.closeKm = map.close.radiusKm;
    state.touched = true;
    commit();
  });
  $("zoom-in").addEventListener("click", () => zoomBy(1));
  $("zoom-out").addEventListener("click", () => zoomBy(-1));
  $("zoom-fit").addEventListener("click", () => fitRings());
  // Ring detail and categories keep the map view: the map above must not change size and move
  // these controls under the pointer. "Fit rings" or a map tab changes the view.
  for (const b of document.querySelectorAll("button[data-rings]")) {
    b.addEventListener("click", () => {
      state.ringMode = b.dataset.rings;
      state.highlight = null;
      state.touched = true;
      commit({ keepView: true });
    });
  }
  for (const b of document.querySelectorAll("button[data-click]")) {
    b.addEventListener("click", () => {
      state.clickMode = b.dataset.click;
      render();
    });
  }
  $("probe-remove").addEventListener("click", () => {
    state.probe = null;
    render();
    if ($("probe").hidden) $("map").focus();
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    scaleCache = null;
    render();
  });
  $("play").addEventListener("click", () => {
    const s = map.animState;
    if (s === "playing" || s === "waiting") map.pause();
    else map.play();
  });
  $("copy-link").addEventListener("click", async () => {
    const url = shareUrl();
    const box = $("share-box");
    const input = $("share-url");
    input.value = url;
    box.hidden = false;
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }
    state.shareMessage = copied ? "copied" : "copyManual";
    renderShare();
    if (!copied) input.select();
  });
  window.addEventListener("hashchange", () => applyHash(window.location.hash));
}

// --- Learn more and about the model --------------------------------------------------------------

function renderLearn() {
  const t = T();
  const parts = t.learn.map((section) =>
    el("article", { className: "panel learn-item", id: `learn-${section.id}` }, [
      el("h3", { text: section.title }),
      ...section.paragraphs.map((p) => el("p", { text: p })),
      section.list ? el("ul", { className: "facts" }, section.list.map((li) => el("li", { text: li }))) : null,
      section.id === "craters" ? craterTable() : null,
      renderSources(section.sources),
    ]),
  );
  $("learn").replaceChildren(...parts);
  $("about").replaceChildren(
    ...t.about.paragraphs.map((p) => el("p", { text: p })),
    el("ul", { className: "facts checks" }, modelChecks().map((line) => el("li", { text: line }))),
    el("ul", { className: "facts" }, t.about.limits.map((li) => el("li", { text: li }))),
    renderSources(t.about.sources),
  );
}

/** The model run on the real scenarios, against what was observed (shown under "About the model"). */
function modelChecks() {
  const t = T();
  const L = state.lang;
  return Object.entries(t.checks).map(([id, check]) => {
    const s = scenarioById(id);
    const r = computeImpact({ ...s.input });
    let model;
    if (r.airburst) model = t.checkAirburst(F.length(r.entry.burstAltitude, L), tnt(r.blastEnergy / C.JPerMt));
    else if (r.crater) model = `${check.label} ${F.length(r.crater.diameter, L)}`;
    else model = t.checkGround;
    return t.checkLine(t.scenarios[id].name, model, check.observed);
  });
}

function craterTable() {
  const t = T();
  const L = state.lang;
  const range = (v, d) => (Array.isArray(v) ? `${F.fmt(v[0], L, d)}–${F.fmt(v[1], L, d)}` : F.fmt(v, L, d));
  return el("div", { className: "table-wrap", tabindex: "0", role: "region", "aria-label": t.craterTableLabel }, [
    el("table", { className: "craters" }, [
      el("thead", {}, [el("tr", {}, t.craterColumns.map((c) => el("th", { scope: "col", text: c })))]),
      el(
        "tbody",
        {},
        SWEDISH_CRATERS.map((c) => {
          const d = Array.isArray(c.diameterKm) ? c.diameterKm : [c.diameterKm];
          const decimals = d.some((x) => x % 1 !== 0) ? 1 : 0;
          return el("tr", { "data-crater": c.id }, [
            el("th", { scope: "row", text: c.name }),
            el("td", { text: `${range(c.diameterKm, decimals)} km` }),
            el("td", { text: t.ageMa(range(c.ageMa, 0)) }),
            el("td", { text: t.craterNotes[c.id] }),
          ]);
        }),
      ),
    ]),
  ]);
}

// --- Map data --------------------------------------------------------------------------------------

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: "same-origin" });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function loadData() {
  const [nordicJson, worldJson, countiesJson] = await Promise.all([fetchJson(DATA_FILES.nordic), fetchJson(DATA_FILES.world), fetchJson(DATA_FILES.counties)]);
  const nordic = parseNordic(nordicJson);
  const world = parseWorld(worldJson);
  const counties = parseCounties(countiesJson);
  state.data = { nordic, world, counties, status: nordic && world ? "ready" : "failed" };
  map.setData({ nordic, world, counties });
  state.surface = surfaceAt(state.lon, state.lat, state.placeId);
  if (state.data.status === "failed" && !state.notice) state.notice = ["mapLoadFailed"];
  commit({ writeHash: false });
  // Paint the map with its data now rather than at the next frame, so that once the page says
  // the maps are ready, they are on screen (a slow device may otherwise show a blank map a while).
  map.redraw();
  document.documentElement.dataset.maps = state.data.status;
}

// --- Start -----------------------------------------------------------------------------------------

wire();
if (window.location.hash.includes("=")) applyHash(window.location.hash);
else commit({ writeHash: false });
renderLearn();
document.documentElement.dataset.ready = "true";
loadData();

// Exposed for the browser tests only: read-only snapshots of the current result.
Object.defineProperty(window, "__impact", {
  value: Object.freeze({
    snapshot: () =>
      JSON.parse(JSON.stringify({ result: state.result, zones: state.zones, view: map.view, lat: state.lat, lon: state.lon, levels: state.levels, ringMode: state.ringMode, close: map.close, probe: state.probe, distanceKm: state.distanceKm })),
  }),
});
