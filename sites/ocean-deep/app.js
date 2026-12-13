import {
  MAX_DEPTH,
  OCEAN_HEIGHT,
  ZONES,
  clampDepth,
  depthToY,
  hullLoad,
  lightFraction,
  lightLevel,
  metresToFeet,
  pressureUnits,
  temperatureC,
  vesselStatus,
  waterColour,
  yToDepth,
} from "./depth.js";
import { CREATURES, LAB_INFO, LANDMARKS, LANGS, MARKERS, SOURCES, UI, VESSELS, ZONES_TEXT } from "./content.js";
import { CREATURE_ART, FACES_RIGHT, VESSEL_ART, debrisArt } from "./art.js";
import { el } from "./dom.js";
import { createRail } from "./rail.js";
import { createLab } from "./lab-ui.js";
import { createQuizUI } from "./quiz-ui.js";
import { OceanSound } from "./sound.js";
import { createAutopilot } from "./autopilot-ui.js";
import { DARK_FROM, createLights } from "./lights.js";
import { createLandmarks } from "./landmarks-ui.js";
import { createSonar } from "./sonar-ui.js";
import { createLog } from "./log-ui.js";

// Shared origin with the other sites: prefix storage keys with the slug.
const NS = "sites.ocean-deep";
const KEY_LANG = `${NS}.lang`;
const KEY_VESSEL = `${NS}.vessel`;
const KEY_VOLUME = `${NS}.volume`;
const BOTTOM_PAD = 520; // px of seabed below MAX_DEPTH
const RESET_MARGIN = 60; // m above the loss depth before the simulation resets
const MARKER_GAP = 18; // px between stacked info cards
const RESET_NOTICE_MS = 4000;

const $ = (id) => document.getElementById(id);
const els = {
  ocean: $("ocean"),
  scale: $("scale"),
  life: $("life"),
  glowLife: $("glow-life"),
  markers: $("markers"),
  sources: $("sources"),
  after: $("after"),
  vesselSelect: $("vessel"),
  jump: $("jump"),
  langButtons: [...document.querySelectorAll("[data-lang]")],
  hud: $("hud"),
  depth: $("hud-depth"),
  pressure: $("hud-pressure"),
  load: $("hud-load"),
  temp: $("hud-temp"),
  light: $("hud-light"),
  zone: $("hud-zone"),
  hullName: $("hull-name"),
  hullState: $("hull-state"),
  hullMeter: $("hull-meter"),
  hullFill: $("hull-fill"),
  hullCaption: $("hull-caption"),
  sprite: $("vessel-sprite"),
  vesselArt: $("vessel-art"),
  debris: $("debris"),
  vesselMsg: $("vessel-msg"),
  snow: $("snow"),
  flash: $("flash"),
  info: $("info"),
  infoName: $("info-name"),
  infoDepth: $("info-depth"),
  infoFact: $("info-fact"),
  infoLog: $("info-log"),
  infoClose: $("info-close"),
  soundToggle: $("sound-toggle"),
  volume: $("volume"),
  soundStatus: $("sound-status"),
  coloursInfo: $("colours-info"),
  pressureInfo: $("pressure-info"),
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  lang: "sv",
  vessel: VESSELS[0],
  depth: 0,
  status: null,
  lost: false,
  oceanTop: 0,
  afterTop: Infinity,
  frame: 0,
  messageKey: "",
  resetAt: -Infinity,
  info: null, // what the info box shows: { creature } or { lab }
};

// --- helpers ----------------------------------------------------------------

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
    // Storage disabled: the choice lasts for this visit only.
  }
}

const ui = () => UI[state.lang];
const tr = (value) => (value && typeof value === "object" ? value[state.lang] : value);

function numberFormat(digits = 0) {
  return new Intl.NumberFormat(state.lang === "sv" ? "sv-SE" : "en-GB", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

function fmt(value, digits = 0) {
  return numberFormat(digits).format(value);
}

function metres(value) {
  return `${fmt(value)} m`;
}

// Deterministic pseudo-random numbers so creatures keep their places across re-renders.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- static rendering ---------------------------------------------------------

function renderTexts() {
  document.documentElement.lang = state.lang;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    node.textContent = ui()[node.dataset.i18n];
  }
  for (const node of document.querySelectorAll("[data-i18n-label]")) {
    node.setAttribute("aria-label", ui()[node.dataset.i18nLabel]);
  }
  for (const button of els.langButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.lang === state.lang));
  }
  document.title = `${ui().title} – ${state.lang === "sv" ? "från ytan till botten" : "from surface to seafloor"}`;
}

function renderVesselOptions() {
  els.vesselSelect.replaceChildren(
    ...VESSELS.map((v) => el("option", { value: v.id, text: tr(v.name), selected: v.id === state.vessel.id })),
  );
}

// Places the jump menu offers; the reduced-motion autopilot steps between the same stops.
function jumpTargets() {
  return [
    { depth: 0, label: `${ui().surface} (0 m)` },
    ...ZONES.slice(1).map((z) => ({ depth: z.from, label: `${tr(ZONES_TEXT[z.id]).name} (${metres(z.from)})` })),
    ...MARKERS.filter((m) => m.jump).map((m) => ({ depth: m.depth, label: tr(m.title) })),
  ].sort((a, b) => a.depth - b.depth);
}

function renderJumpOptions() {
  const targets = jumpTargets();
  els.jump.replaceChildren(
    el("option", { value: "", text: ui().jumpPlaceholder }),
    ...targets.map((t) => el("option", { value: String(t.depth), text: t.label })),
  );
}

function renderScale() {
  const ticks = [];
  const add = (depth, major) =>
    ticks.push(el("span", { className: major ? "tick major" : "tick", style: { top: `${depthToY(depth)}px` }, text: major ? metres(depth) : "" }));
  for (let d = 10; d < 200; d += 10) add(d, d % 50 === 0);
  for (let d = 200; d < 1000; d += 50) add(d, d % 100 === 0);
  for (let d = 1000; d < 4000; d += 100) add(d, d % 500 === 0);
  for (let d = 4000; d <= 10000; d += 500) add(d, d % 1000 === 0);
  add(MAX_DEPTH, true);
  els.scale.replaceChildren(...ticks);
}

function renderZones() {
  return ZONES.map((zone) => {
    const text = tr(ZONES_TEXT[zone.id]);
    const range = zone.to === Infinity ? `${metres(zone.from)} –` : `${fmt(zone.from)}–${metres(zone.to)}`;
    return {
      depth: zone.from,
      node: el("section", { className: `marker kind-zone zone-${zone.id}`, dataset: { depth: zone.from } }, [
        el("p", { className: "marker-kind", text: `${ui().kinds.zone} · ${range}` }),
        el("h2", { text: text.name }),
        el("p", { text: text.text }),
      ]),
    };
  });
}

function placeButton(id) {
  const button = el("button", { type: "button", className: "log-place", dataset: { log: id } });
  renderPlaceButton(button);
  return button;
}

function renderPlaceButton(button) {
  const found = log.has(button.dataset.log);
  button.textContent = found ? ui().logPlaceDone : ui().logPlace;
  button.dataset.found = String(found);
}

function renderMarkers() {
  const cards = MARKERS.map((marker) => ({
    depth: marker.depth,
    node: el("article", { className: `marker kind-${marker.kind}`, id: marker.id ? `marker-${marker.id}` : undefined, dataset: { depth: marker.depth } }, [
      el("p", { className: "marker-kind", text: `${ui().kinds[marker.kind]} · ${metres(marker.depth)}` }),
      el("h3", { text: tr(marker.title) }),
      ...tr(marker.body).map((p) => el("p", { text: p })),
      ...(marker.link ? [el("p", { className: "marker-link" }, [el("a", { href: marker.link.href, text: tr(marker.link.text) })])] : []),
      ...(marker.log ? [el("p", { className: "marker-log" }, [placeButton(marker.log)])] : []),
    ]),
  }));
  // Zone headings first at equal depth, then by depth: this is also the reading order.
  const all = [...renderZones(), ...cards].sort((a, b) => a.depth - b.depth);
  els.markers.replaceChildren(...all.map((c) => c.node));
  layoutMarkers();
}

// Position cards at their depth, pushing a card down if it would overlap the previous one.
function layoutMarkers() {
  let bottom = -Infinity;
  for (const node of els.markers.children) {
    const target = depthToY(Number(node.dataset.depth));
    const top = Math.max(target, bottom + MARKER_GAP);
    node.style.top = `${top}px`;
    bottom = top + node.offsetHeight;
  }
  const needed = Math.max(OCEAN_HEIGHT + BOTTOM_PAD, bottom + 80);
  els.ocean.style.height = `${needed}px`;
}

// Rows of glowing creatures in the dark zone get a twin in #glow-life that holds only
// the glowing parts, for lights-off mode (see lights.js).
const twinOf = new WeakMap();
const twinPairs = [];
// The shallowest swimmer of each species: where "show me" in the discovery log goes.
const firstOf = new Map();

function makeTwin(row, swimmer, classes) {
  const twin = el("div", { className: `twin${classes}`, style: { top: row.style.top } });
  const twinSwimmer = el("span", { className: "twin-swimmer" });
  for (const prop of ["--dur", "--delay", "--size", "--x"]) twinSwimmer.style.setProperty(prop, swimmer.style.getPropertyValue(prop));
  twinSwimmer.innerHTML = swimmer.innerHTML; // constant artwork from art.js
  for (const svg of twinSwimmer.querySelectorAll("svg")) {
    for (const part of [...svg.children]) if (!part.matches(".glow") && !part.querySelector(".glow")) part.remove();
  }
  twin.append(twinSwimmer);
  twinOf.set(row, twin);
  twinPairs.push([row, twin]);
  return twin;
}

// Each creature is a stationary full-width row (observed for visibility) holding
// an animated button. Observing the row, not the swimmer, keeps a creature that
// swims out sideways from being paused off-screen for good. Places such as the
// hydrothermal vent are "still": they keep their spot and do not swim.
// Most drawings face left: CSS mirrors them when they swim right (see art.js).
function renderCreatures() {
  const items = [];
  const twins = [];
  CREATURES.forEach((def, defIndex) => {
    const rand = mulberry32(1000 + defIndex * 97);
    for (let i = 0; i < def.count; i += 1) {
      const depth = def.from + rand() * (def.to - def.from);
      const leftward = rand() < 0.5 && !def.still;
      const duration = (def.drift ? 14 : 18) + rand() * (def.drift ? 10 : 22);
      const size = def.still ? def.width : def.width * (0.75 + rand() * 0.5);
      const kind = def.still ? " still" : def.drift ? " drift" : "";
      const classes = `${leftward ? " leftward" : ""}${kind}${FACES_RIGHT.has(def.art) ? " faces-right" : ""}`;
      const row = el("div", {
        className: `creature c-${def.id}${classes}`,
        dataset: { creature: def.id },
        style: { top: `${depthToY(depth)}px` },
      });
      const swimmer = el("button", {
        type: "button",
        className: "swimmer",
        "aria-label": tr(def.name),
        style: {
          "--dur": `${duration.toFixed(1)}s`,
          "--delay": `${(-rand() * duration).toFixed(1)}s`,
          "--size": `${size.toFixed(0)}px`,
          "--x": `${(def.still ? 40 + rand() * 3 : 4 + rand() * 82).toFixed(1)}%`,
        },
      });
      const art = CREATURE_ART[def.art];
      if (def.school) {
        const [min, max] = def.school;
        const n = min + Math.floor(rand() * (max - min + 1));
        const colour = def.colours ? def.colours[Math.floor(rand() * def.colours.length)] : undefined;
        for (let f = 0; f < n; f += 1) {
          const fish = el("span", {
            className: "school-member",
            style: { "--dx": `${(rand() * 220 - 30).toFixed(0)}px`, "--dy": `${(rand() * 100 - 50).toFixed(0)}px` },
          });
          fish.innerHTML = art(colour);
          swimmer.append(fish);
        }
      } else {
        const body = el("span", { className: "single" });
        body.innerHTML = art();
        swimmer.append(body);
      }
      row.append(swimmer);
      items.push({ depth, def, row, swimmer });
      if (def.bioluminescent && depth >= DARK_FROM - 100) twins.push(makeTwin(row, swimmer, classes));
    }
  });
  // Depth order is also the tab order; only the shallowest of each species is a tab stop.
  items.sort((x, y) => x.depth - y.depth);
  for (const item of items) {
    if (firstOf.has(item.def.id)) item.swimmer.tabIndex = -1;
    else firstOf.set(item.def.id, item);
  }
  els.life.replaceChildren(...items.map((item) => item.row));
  els.glowLife.replaceChildren(...twins);
  observeCreatures();
}

function relabelCreatures() {
  for (const swimmer of els.life.querySelectorAll(".swimmer")) {
    const def = CREATURES.find((c) => c.id === swimmer.parentElement.dataset.creature);
    if (def) swimmer.setAttribute("aria-label", tr(def.name));
  }
}

let creatureObserver;
function observeCreatures() {
  creatureObserver?.disconnect();
  creatureObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        entry.target.classList.toggle("in-view", entry.isIntersecting);
        twinOf.get(entry.target)?.classList.toggle("in-view", entry.isIntersecting);
      }
    },
    { rootMargin: "200px 0px" },
  );
  for (const node of els.life.children) creatureObserver.observe(node);
}

function renderSources() {
  els.sources.replaceChildren(
    ...SOURCES.map((s) => el("li", {}, [el("a", { href: s.url, rel: "noreferrer", text: s.label })])),
  );
}

function renderVesselArt() {
  els.vesselArt.innerHTML = VESSEL_ART[state.vessel.art]();
  els.debris.innerHTML = debrisArt();
  els.sprite.dataset.vessel = state.vessel.id;
}

function renderSoundState() {
  els.soundToggle.setAttribute("aria-pressed", String(sound.enabled));
  els.soundStatus.textContent = !sound.supported ? ui().soundUnsupported : sound.enabled ? "" : ui().soundOffHint;
}

function renderAll() {
  renderTexts();
  renderVesselOptions();
  renderJumpOptions();
  renderScale();
  renderMarkers();
  renderSources();
  rail.render();
  lab.render();
  quizUI.render();
  renderSoundState();
  autopilot.render();
  lights.render();
  landmarks.render();
  sonar.render(state.depth);
  log.render();
  state.messageKey = "";
  update(true);
}

// --- live updates -------------------------------------------------------------

function measure() {
  state.oceanTop = els.ocean.getBoundingClientRect().top + window.scrollY;
  state.afterTop = els.after.getBoundingClientRect().top + window.scrollY;
}

// Which layer the middle of the screen is in. Uses cached positions only, so it is cheap
// enough for every scroll frame and never forces a layout.
function updateLayers() {
  const centre = window.scrollY + window.innerHeight / 2;
  document.body.classList.toggle("underwater", centre > state.oceanTop);
  document.body.classList.toggle("after-dive", centre > state.afterTop);
}

function currentDepth() {
  const y = window.scrollY + window.innerHeight / 2 - state.oceanTop;
  return clampDepth(yToDepth(y));
}

function setMessage(key, text) {
  if (state.messageKey === key) return;
  state.messageKey = key;
  els.vesselMsg.textContent = text || "";
  els.vesselMsg.hidden = !text;
}

function updateHud(depth) {
  const p = pressureUnits(depth);
  els.depth.textContent = `${metres(depth)} · ${fmt(metresToFeet(depth))} ft`;
  els.pressure.textContent = `${fmt(p.bar, p.bar < 10 ? 1 : 0)} bar · ${fmt(p.psi)} psi`;
  els.load.textContent = ui().kgPerCm2(fmt(p.kgPerCm2, p.kgPerCm2 < 10 ? 1 : 0));
  els.temp.textContent = `≈ ${fmt(temperatureC(depth), 1)} °C`;
  els.light.textContent = ui().lightLevels[lightLevel(depth)];
  const zone = ZONES.find((z) => depth >= z.from && depth < z.to) ?? ZONES.at(-1);
  els.zone.textContent = tr(ZONES_TEXT[zone.id]).name;
}

function updateHull(depth, status) {
  const vessel = state.vessel;
  const load = state.lost ? 0 : hullLoad(vessel, depth);
  const shown = Math.min(150, load);
  els.hullName.textContent = tr(vessel.name);
  els.hullState.textContent = ui().status[status];
  els.hullState.dataset.status = status;
  els.hullFill.style.width = `${(shown / 150) * 100}%`;
  els.hullMeter.setAttribute("aria-valuenow", String(Math.round(shown)));
  els.hullMeter.dataset.status = status;
  els.hullCaption.textContent = state.lost
    ? `${tr(vessel.limitLabel)}: ${metres(vessel.ratedDepth)}`
    : ui().hullCaption(fmt(load), tr(vessel.limitLabel), metres(vessel.ratedDepth));
}

function vesselMessage(status, depth) {
  const messages = state.vessel.messages;
  if (state.vessel.id === "limiting" && depth >= MAX_DEPTH - 40) return ["bottom", tr(messages.bottom)];
  const text = tr(messages[status]) || (status === "ok" ? tr(messages.ok) : "");
  return [status, text];
}

function implode() {
  state.lost = true;
  document.body.classList.add("vessel-lost");
  els.sprite.classList.add("lost");
  if (!reducedMotion.matches) {
    els.flash.classList.remove("on");
    void els.flash.offsetWidth; // restart the animation
    els.flash.classList.add("on");
    // Shake the ocean, HUD and vessel; a transform on <body> would break the fixed layers.
    document.body.classList.add("shake");
    setTimeout(() => document.body.classList.remove("shake"), 700);
  }
}

function resetVessel(announce) {
  const wasLost = state.lost;
  state.lost = false;
  document.body.classList.remove("vessel-lost", "shake");
  els.sprite.classList.remove("lost", "turnback");
  els.flash.classList.remove("on");
  if (announce && wasLost) {
    state.resetAt = performance.now();
    // Re-render once the notice expires, even if the reader stops scrolling.
    setTimeout(() => update(true), RESET_NOTICE_MS + 50);
  }
}

function updateVessel(depth) {
  const vessel = state.vessel;
  let status = vesselStatus(vessel, depth);
  if (state.lost && status !== "lost") {
    // Stay lost until the reader scrolls back clearly above the loss depth.
    if (depth > vessel.lostDepth - RESET_MARGIN) status = "lost";
    else resetVessel(true);
  }
  if (status === "lost" && !state.lost) implode();
  els.sprite.classList.toggle("turnback", status === "turnback");
  els.sprite.classList.toggle("strain", status === "strain");
  if (status === "strain") {
    const progress = (depth - (vessel.lostDepth - vessel.strainRange)) / vessel.strainRange;
    els.sprite.style.setProperty("--strain", Math.min(1, Math.max(0, progress)).toFixed(2));
  }
  els.sprite.dataset.status = status;
  state.status = status;
  updateHull(depth, status);
  const [key, text] = vesselMessage(status, depth);
  const showReset = performance.now() - state.resetAt < RESET_NOTICE_MS;
  setMessage(`${vessel.id}:${key}:${showReset}`, showReset ? `${ui().reset} ${text}`.trim() : text);
}

function updateScene(depth) {
  const [r, g, b] = waterColour(depth);
  document.body.style.setProperty("--water", `rgb(${r} ${g} ${b})`);
  document.body.style.setProperty("--sun", lightFraction(depth).toFixed(3));
  document.body.style.setProperty("--snow", Math.min(0.8, Math.max(0, (depth - 150) / 600)).toFixed(2));
}

function update(force = false) {
  state.frame = 0;
  updateLayers();
  lights.update();
  const depth = currentDepth();
  if (!force && Math.abs(depth - state.depth) < 0.05) return;
  state.depth = depth;
  updateHud(depth);
  updateVessel(depth);
  updateScene(depth);
  rail.update(depth);
  lab.update(depth);
  sonar.update(depth);
  sound.setDepth(depth);
  sound.setStatus(state.status);
  log.reach(state.vessel, depth);
}

function scheduleUpdate() {
  if (!state.frame) state.frame = window.requestAnimationFrame(() => update());
}

function scrollToDepth(depth, smooth = true) {
  const top = state.oceanTop + depthToY(clampDepth(depth)) - window.innerHeight / 2 + 1;
  window.scrollTo({ top: Math.max(0, top), behavior: smooth && !reducedMotion.matches ? "smooth" : "auto" });
}

// The autopilot's scroll: instant, to a whole pixel, and it reports where it went so a
// scroll that differs can be recognised as the reader's own.
function pilotScrollTo(depth) {
  const top = Math.max(0, Math.round(state.oceanTop + depthToY(clampDepth(depth)) - window.innerHeight / 2));
  window.scrollTo(0, top);
  return top;
}

function jumpTo(depth) {
  autopilot.pause("input");
  const d = Math.round(clampDepth(depth));
  history.replaceState(null, "", `#depth=${d}`);
  scrollToDepth(d);
}

function depthFromHash() {
  const match = /^#depth=(\d{1,5})$/.exec(window.location.hash);
  return match ? clampDepth(Number(match[1])) : null;
}

// --- info box -------------------------------------------------------------------

function showInfo(id) {
  const def = CREATURES.find((c) => c.id === id);
  if (!def) return;
  els.infoName.textContent = tr(def.name);
  els.infoDepth.textContent = def.depthNote ? tr(def.depthNote) : ui().infoDepth(fmt(def.range[0]), metres(def.range[1]));
  els.infoDepth.hidden = false;
  els.infoFact.textContent = tr(def.fact);
  els.infoLog.textContent = log.has(id) ? ui().logInfo(log.count, log.total) : "";
  els.infoLog.hidden = !log.has(id);
  els.info.hidden = false;
  els.info.dataset.creature = id;
  delete els.info.dataset.landmark;
  state.info = { creature: id };
}

function showLandmarkInfo(id) {
  const landmark = LANDMARKS.find((l) => l.id === id);
  if (!landmark) return;
  const height = `${fmt(landmark.height, landmark.digits ?? 0)} m`;
  els.infoName.textContent = tr(landmark.name);
  els.infoDepth.textContent = landmark.approx ? ui().landmarkHeightApprox(height) : ui().landmarkHeight(height);
  els.infoDepth.hidden = false;
  els.infoFact.textContent = tr(landmark.fact);
  els.infoLog.hidden = true;
  els.info.hidden = false;
  delete els.info.dataset.creature;
  els.info.dataset.landmark = id;
  state.info = { landmark: id };
}

function showLabInfo(key) {
  const text = tr(LAB_INFO[key]);
  if (!text) return;
  els.infoName.textContent = text.title;
  els.infoDepth.textContent = "";
  els.infoDepth.hidden = true;
  els.infoFact.textContent = text.text;
  els.infoLog.hidden = true;
  els.info.hidden = false;
  delete els.info.dataset.creature;
  delete els.info.dataset.landmark;
  state.info = { lab: key };
}

function hideInfo() {
  els.info.hidden = true;
  state.info = null;
}

// --- modules that need the helpers above ----------------------------------------

const context = { ui, tr, fmt, metres, jump: jumpTo };
const rail = createRail(context);
const lab = createLab(context, {
  get: (key) => storageGet(`${NS}.${key}`),
  set: (key, value) => storageSet(`${NS}.${key}`, value),
});
const quizUI = createQuizUI(context);
// Created now, but the AudioContext itself only exists once the reader turns sound on.
const sound = new OceanSound({ AudioContext: window.AudioContext ?? window.webkitAudioContext });
const prefs = {
  get: (key) => storageGet(`${NS}.${key}`),
  set: (key, value) => storageSet(`${NS}.${key}`, value),
};
const autopilot = createAutopilot(context, {
  rate: () => lab.rate(),
  depth: () => currentDepth(),
  scrollTo: pilotScrollTo,
  jump: jumpTo,
  stops: jumpTargets,
  reducedMotion,
  storage: prefs,
});
const lights = createLights(context, {
  storage: prefs,
  twins: () => twinPairs,
  twinOf: (row) => twinOf.get(row),
  oceanTop: () => state.oceanTop,
});
const landmarks = createLandmarks(context, { storage: prefs, onSelect: showLandmarkInfo });
const sonar = createSonar(context, { sound, depth: () => state.depth });
const log = createLog(context, {
  storage: { get: storageGet, set: storageSet },
  jump: jumpTo,
  firstDepth: (id) => firstOf.get(id)?.depth,
  target: (id) => firstOf.get(id)?.swimmer ?? [...els.markers.querySelectorAll(".log-place")].find((b) => b.dataset.log === id),
  onChange: () => {
    for (const button of els.markers.querySelectorAll(".log-place")) renderPlaceButton(button);
  },
});

// --- wiring -------------------------------------------------------------------

// Where the reader is, so a re-render (which changes card heights) can keep them there:
// in the sky, at a depth, or somewhere in the section after the dive (quiz, sources).
function readingPosition() {
  const centre = window.scrollY + window.innerHeight / 2;
  if (centre <= state.oceanTop) return { sky: window.scrollY };
  if (centre >= els.after.offsetTop) return { after: window.scrollY - els.after.offsetTop };
  return { depth: state.depth };
}

function restorePosition(position) {
  if ("depth" in position) scrollToDepth(position.depth, false);
  else if ("after" in position) window.scrollTo({ top: els.after.offsetTop + position.after, behavior: "auto" });
  else window.scrollTo({ top: position.sky, behavior: "auto" });
}

function setLang(lang) {
  if (!LANGS.includes(lang) || lang === state.lang) return;
  const position = readingPosition();
  state.lang = lang;
  storageSet(KEY_LANG, lang);
  renderAll();
  relabelCreatures();
  measure();
  if (state.info?.creature) showInfo(state.info.creature);
  else if (state.info?.lab) showLabInfo(state.info.lab);
  else if (state.info?.landmark) showLandmarkInfo(state.info.landmark);
  restorePosition(position);
  autopilot.resync();
}

function setVessel(id) {
  const vessel = VESSELS.find((v) => v.id === id);
  if (!vessel) return;
  resetVessel(false);
  state.vessel = vessel;
  storageSet(KEY_VESSEL, id);
  renderVesselArt();
  state.messageKey = "";
  update(true);
}

function toggleSound() {
  if (sound.enabled) sound.disable();
  else if (sound.enable()) {
    sound.setDepth(state.depth);
    sound.setStatus(state.status);
  }
  renderSoundState();
}

function init() {
  const savedLang = storageGet(KEY_LANG);
  state.lang = LANGS.includes(savedLang) ? savedLang : navigator.language?.toLowerCase().startsWith("sv") ? "sv" : "en";
  state.vessel = VESSELS.find((v) => v.id === storageGet(KEY_VESSEL)) ?? VESSELS[0];
  const savedVolume = Number.parseInt(storageGet(KEY_VOLUME) ?? "", 10);
  if (Number.isInteger(savedVolume) && savedVolume >= 0 && savedVolume <= 100) els.volume.value = String(savedVolume);
  sound.setVolume(Number(els.volume.value) / 100);

  renderVesselArt();
  renderCreatures();
  renderAll();
  measure();

  els.vesselSelect.addEventListener("change", () => setVessel(els.vesselSelect.value));
  els.jump.addEventListener("change", () => {
    if (els.jump.value === "") return;
    jumpTo(Number(els.jump.value));
    els.jump.value = "";
  });
  for (const button of els.langButtons) button.addEventListener("click", () => setLang(button.dataset.lang));
  els.life.addEventListener("click", (event) => {
    const creature = event.target.closest("[data-creature]");
    if (!creature) return;
    log.discover(creature.dataset.creature);
    showInfo(creature.dataset.creature);
  });
  els.markers.addEventListener("click", (event) => {
    const button = event.target.closest(".log-place");
    if (button) log.discover(button.dataset.log);
  });
  els.infoClose.addEventListener("click", hideInfo);
  els.coloursInfo.addEventListener("click", () => showLabInfo("colours"));
  els.pressureInfo.addEventListener("click", () => showLabInfo("pressure"));
  els.soundToggle.addEventListener("click", toggleSound);
  els.volume.addEventListener("input", () => {
    sound.setVolume(Number(els.volume.value) / 100);
    storageSet(KEY_VOLUME, els.volume.value);
  });
  document.addEventListener("visibilitychange", () => sound.setHidden(document.hidden));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !els.info.hidden) hideInfo();
  });
  window.addEventListener(
    "scroll",
    () => {
      autopilot.noticeScroll();
      scheduleUpdate();
    },
    { passive: true },
  );
  window.addEventListener("resize", () => {
    layoutMarkers();
    measure();
    autopilot.resync();
    update(true);
  });
  window.addEventListener("hashchange", () => {
    const depth = depthFromHash();
    if (depth !== null) scrollToDepth(depth);
  });
  els.flash.addEventListener("animationend", () => els.flash.classList.remove("on"));

  const hashDepth = depthFromHash();
  if (hashDepth !== null) scrollToDepth(hashDepth, false);
  update(true);
  document.body.classList.add("ready");
}

init();
