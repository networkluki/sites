// DOM wiring for "Titan explained". Pure logic lives in physics.js, format.js, model.js,
// orbit.js and i18n.js; three.js rendering in scene.js (loaded only when WebGL 2 works).
import { LANGS, UI, pickLang } from "./i18n.js";
import { MATERIALS, MATERIAL_TEXT, MEMORIAL, PART_INFO, PRESETS, REPORTS, SECTION_SOURCES, SOURCES, TEXT, TIMELINE } from "./content.js";
import {
  DIMENSIONS,
  DIVES,
  FLASH_AT,
  NOMINAL_MS,
  PART_IDS,
  SPEEDS,
  advanceReplay,
  diveStatus,
  phaseAt,
  replayMs,
  replaySeconds,
  speedById,
} from "./model.js";
import {
  KELVIN,
  adiabaticPressureRatio,
  adiabaticTemperature,
  cabinVolume,
  crackScenario,
  depthPanel,
  gaugePressure,
  hullDesign,
  ATM_PA,
  ratioForPressure,
} from "./physics.js";
import { dateText, durationText, flowText, forceText, num, pressureText, sig, speedText, temperatureText } from "./format.js";

const NS = "sites.titan-explained";
const KEY_LANG = `${NS}.lang`;
const DESCENT_SECONDS = 6;
const SECTION_IDS = ["top", "model", "implosion", "crack", "materials", "timeline", "investigations", "memory", "sources"];

const $ = (id) => document.getElementById(id);
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const state = {
  lang: "en",
  part: null,
  depth: 0,
  descent: null, // { from, start } while animating
  replay: { t: 0, playing: false, speed: SPEEDS[2], last: 0, frame: 0 },
  reduced: motionQuery.matches,
  flashes: 0,
  explore: null, // viewer objects once WebGL is up
  implosion: null,
};

// --- helpers ----------------------------------------------------------------------------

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
const tr = (pair) => pair[state.lang];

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

// --- static texts ---------------------------------------------------------------------------

function renderTexts() {
  document.documentElement.lang = state.lang;
  document.title = ui().docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = ui()[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", ui()[node.dataset.i18nLabel]);
  for (const node of document.querySelectorAll("[data-i18n-title]")) node.setAttribute("title", ui()[node.dataset.i18nTitle]);
  for (const node of document.querySelectorAll("[data-text]")) {
    node.replaceChildren(...tr(TEXT[node.dataset.text]).map((p) => el("p", { text: p })));
  }
  for (const button of document.querySelectorAll("[data-lang]")) {
    button.setAttribute("aria-pressed", String(button.dataset.lang === state.lang));
  }
  $("crack-volume-hint").textContent = ui().crackVolumeHint(sig(cabinVolume(DIMENSIONS), state.lang, 2));
}

function renderSectionSources() {
  for (const node of document.querySelectorAll("[data-sources]")) {
    const links = (SECTION_SOURCES[node.dataset.sources] ?? []).map(sourceLink).filter(Boolean);
    node.replaceChildren(el("h3", { text: ui().sectionSources }), el("ul", {}, links.map((a) => el("li", {}, [a]))));
  }
}

function renderSources() {
  const groups = Object.entries(ui().sourceGroups).map(([group, title]) =>
    el("section", { className: "source-group" }, [
      el("h3", { text: title }),
      el("ul", { className: "source-list" }, SOURCES.filter((s) => s.group === group).map((s) => el("li", {}, [sourceLink(s.id)].filter(Boolean)))),
    ]),
  );
  $("source-groups").replaceChildren(...groups);
}

function renderTimeline() {
  const items = TIMELINE.map((item) =>
    el("li", { className: "event" }, [
      el("p", { className: "when" }, [
        el("time", { datetime: item.date, text: dateText(item.date, state.lang, item.end) }),
        ...(item.time ? [el("span", { className: "time", text: ` · ${tr(item.time)}` })] : []),
      ]),
      el("h3", { text: tr(item.title) }),
      el("p", { text: tr(item.text) }),
    ]),
  );
  $("timeline-list").replaceChildren(...items);
}

function renderReports() {
  const cards = REPORTS.map((report) => {
    const links = [
      [report.report, ui().readReport],
      [report.release, ui().readRelease],
    ]
      .map(([id, label]) => {
        const link = sourceLink(id);
        if (link) link.textContent = label;
        return link;
      })
      .filter(Boolean);
    return el("article", { className: "report", id: `report-${report.id}` }, [
      el("p", { className: "agency", text: tr(report.agency) }),
      el("h3", { text: tr(report.name) }),
      el("p", { className: "muted", text: ui().released(dateText(report.released, state.lang)) }),
      el("ul", {}, tr(report.findings).map((f) => el("li", { text: f }))),
      el("p", { className: "report-links" }, links.flatMap((a, i) => (i ? [" · ", a] : [a]))),
    ]);
  });
  $("reports").replaceChildren(...cards);
}

function renderPeople() {
  $("people").replaceChildren(
    ...MEMORIAL.map((person) =>
      el("li", { className: "person" }, [el("h3", { text: person.name }), el("p", { className: "age", text: ui().age(person.age) }), el("p", { text: tr(person.text) })]),
    ),
  );
}

function renderMaterialText() {
  $("material-text").replaceChildren(
    ...MATERIAL_TEXT.map((block) => el("article", {}, [el("h3", { text: tr(block.title) }), ...tr(block.paras).map((p) => el("p", { text: p }))])),
  );
}

function renderDives() {
  const legend = ui().diveLegend;
  const cells = [];
  for (let n = 1; n <= DIVES.total; n += 1) {
    const status = diveStatus(n);
    const marked = n === DIVES.firstDamage || n === DIVES.furtherDamage || n === DIVES.casualty;
    cells.push(el("li", { className: `dive dive-${status}`, title: ui().diveCell(n, legend[status]), dataset: { dive: n } }, [marked ? el("span", { text: String(n) }) : ""]));
  }
  $("dives").replaceChildren(...cells);
  $("dive-legend").replaceChildren(
    ...["normal", "damage", "further", "damaged", "casualty"].map((status) =>
      el("li", {}, [el("span", { className: `swatch dive-${status}`, "aria-hidden": "true" }), el("span", { text: legend[status] })]),
    ),
  );
}

function renderSelects() {
  const speed = $("speed");
  speed.replaceChildren(
    ...SPEEDS.map((s) => el("option", { value: s.id, text: ui().speedOption(s.id, durationText(replaySeconds(s.factor), state.lang)), selected: s.id === state.replay.speed.id })),
  );
  const preset = $("preset");
  const presetValue = preset.value || "titan";
  preset.replaceChildren(...Object.keys(PRESETS).map((id) => el("option", { value: id, text: ui().presets[id], selected: id === presetValue })));
  const shape = $("shape");
  const shapeValue = shape.value || PRESETS.titan.shape;
  shape.replaceChildren(...Object.keys(ui().shapes).map((id) => el("option", { value: id, text: ui().shapes[id], selected: id === shapeValue })));
  const material = $("material");
  const materialValue = material.value || PRESETS.titan.material;
  material.replaceChildren(...Object.keys(MATERIALS).map((id) => el("option", { value: id, text: ui().materials[id], selected: id === materialValue })));
}

// --- parts and hotspots ------------------------------------------------------------------------

function renderParts() {
  $("parts").replaceChildren(
    ...PART_IDS.map((id, i) =>
      el("li", {}, [
        el("button", { type: "button", className: "part", dataset: { part: id }, "aria-pressed": String(state.part === id) }, [
          el("span", { className: "num", "aria-hidden": "true", text: String(i + 1) }),
          el("span", { text: tr(PART_INFO[id].name) }),
        ]),
      ]),
    ),
  );
  $("hotspots").replaceChildren(
    ...PART_IDS.map((id, i) =>
      el("button", { type: "button", className: "hotspot", dataset: { part: id }, "aria-pressed": String(state.part === id), "aria-label": `${i + 1}. ${tr(PART_INFO[id].name)}`, text: String(i + 1), hidden: true }),
    ),
  );
  updatePartInfo();
  positionHotspots();
}

function selectPart(id) {
  if (id !== null && !PART_IDS.includes(id)) return;
  state.part = id;
  for (const button of document.querySelectorAll("button[data-part]")) {
    button.setAttribute("aria-pressed", String(button.dataset.part === id));
  }
  updatePartInfo();
  state.explore?.setSelected(id);
}

function updatePartInfo() {
  const info = state.part ? PART_INFO[state.part] : null;
  $("part-empty").hidden = Boolean(info);
  $("part-name").hidden = !info;
  $("part-fact").hidden = !info;
  $("part-info").dataset.part = state.part ?? "";
  if (info) {
    $("part-name").textContent = tr(info.name);
    $("part-fact").textContent = tr(info.fact);
  }
}

function positionHotspots() {
  const viewer = state.explore;
  const show = Boolean(viewer) && $("labels").checked;
  const anchors = viewer && show ? new Map(viewer.anchors().map((a) => [a.id, a])) : new Map();
  for (const button of $("hotspots").children) {
    const a = anchors.get(button.dataset.part);
    button.hidden = !a || !a.visible;
    if (a) button.style.setProperty("transform", `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px) translate(-50%, -50%)`);
  }
}

// --- depth and physics panel ---------------------------------------------------------------------

function updateDepth() {
  const lang = state.lang;
  const depth = state.depth;
  const panel = depthPanel(depth, DIMENSIONS);
  $("depth").value = String(Math.round(depth));
  $("depth-value").textContent = `${num(depth, lang)} m`;
  $("phys-gauge").textContent = pressureText(panel.gauge, lang);
  $("phys-abs").textContent = ui().absoluteValue(num(panel.absolute / ATM_PA, lang), num(panel.noaaAtm, lang));
  $("phys-hull").textContent = forceText(panel.hullForce, lang);
  $("phys-viewport").textContent = forceText(panel.viewportForce, lang);
  $("phys-dome").textContent = forceText(panel.domeForce, lang);
  const load = Math.min(100, panel.load);
  $("gauge").setAttribute("aria-valuenow", String(Math.round(load)));
  $("gauge").setAttribute("aria-valuetext", `${num(panel.load, lang)} %`);
  $("gauge-fill").style.setProperty("width", `${load.toFixed(2)}%`);
  $("gauge").dataset.level = load >= 80 ? "high" : load >= 50 ? "mid" : "low";
  $("gauge-value").textContent = `${num(panel.load, lang)} %`;
  updateAdiabatic();
}

function stopDescent() {
  state.descent = null;
  $("descend").textContent = ui().descend;
}

function descentFrame(now) {
  if (!state.descent) return;
  const { from, start } = state.descent;
  const progress = Math.min(1, (now - start) / (DESCENT_SECONDS * 1000));
  const eased = progress * progress * (3 - 2 * progress);
  state.depth = from + (DIMENSIONS.implosionDepth - from) * eased;
  updateDepth();
  if (progress < 1) {
    requestAnimationFrame(descentFrame);
  } else {
    stopDescent();
    $("descent-status").textContent = ui().descentDone;
  }
}

function toggleDescent() {
  if (state.descent) {
    stopDescent();
    return;
  }
  $("descent-status").textContent = "";
  const from = state.depth >= DIMENSIONS.implosionDepth ? 0 : state.depth;
  if (state.reduced) {
    state.depth = DIMENSIONS.implosionDepth;
    updateDepth();
    $("descent-status").textContent = ui().descentDone;
    return;
  }
  state.descent = { from, start: performance.now() };
  $("descend").textContent = ui().stop;
  requestAnimationFrame(descentFrame);
}

/** Read a number input, validating it against its own min/max. Returns NaN when invalid. */
function readNumber(input) {
  const value = input.valueAsNumber;
  const min = Number(input.min);
  const max = Number(input.max);
  const ok = Number.isFinite(value) && value >= min && value <= max;
  const error = $(`${input.id}-error`);
  input.setAttribute("aria-invalid", String(!ok));
  if (error) {
    error.hidden = ok;
    error.textContent = ok ? "" : ui().invalidNumber(sig(min, state.lang, 4), sig(max, state.lang, 4));
  }
  return ok ? value : Number.NaN;
}

function updateAdiabatic() {
  const lang = state.lang;
  const ratio = Number($("ratio").value);
  $("ratio-value").textContent = num(ratio, lang);
  const t1 = readNumber($("t1"));
  if (Number.isNaN(t1)) {
    $("t2").textContent = "–";
  } else {
    $("t2").textContent = temperatureText(adiabaticTemperature(t1 + KELVIN, ratio), lang);
  }
  $("p-rise").textContent = ui().pressureRiseValue(sig(adiabaticPressureRatio(ratio), lang));
  const pressureRatio = (ATM_PA + gaugePressure(DIMENSIONS.implosionDepth)) / ATM_PA;
  $("balance").textContent = ui().balanceText(num(ratioForPressure(pressureRatio), lang));
}

// --- replay ---------------------------------------------------------------------------------------

function triggerFlash() {
  state.flashes += 1;
  const flash = $("flash");
  flash.dataset.count = String(state.flashes);
  flash.classList.remove("on");
  void flash.offsetWidth; // restart the animation
  flash.classList.add("on");
}

function updateReplayUI() {
  const { t, playing } = state.replay;
  $("scrub").value = String(Math.round(t * 1000));
  $("scrub").setAttribute("aria-valuetext", ui().timeReadout(num(replayMs(t), state.lang, 1), NOMINAL_MS));
  $("time-readout").textContent = ui().timeReadout(num(replayMs(t), state.lang, 1), NOMINAL_MS);
  $("phase").textContent = ui().phases[phaseAt(t).id];
  $("phase").dataset.phase = phaseAt(t).id;
  $("play").textContent = playing ? ui().pause : ui().play;
  $("play").setAttribute("aria-pressed", String(playing));
  state.implosion?.setCollapse(t, { reduced: state.reduced });
}

function replayFrame(now) {
  const replay = state.replay;
  replay.frame = 0;
  if (!replay.playing) return;
  const dt = Math.min(0.1, (now - replay.last) / 1000);
  replay.last = now;
  const before = replay.t;
  replay.t = advanceReplay(replay.t, dt, replay.speed.factor);
  if (before < FLASH_AT && replay.t >= FLASH_AT && !state.reduced) triggerFlash();
  if (replay.t >= 1) replay.playing = false;
  updateReplayUI();
  if (replay.playing) replay.frame = requestAnimationFrame(replayFrame);
}

function play() {
  const replay = state.replay;
  if (replay.playing) {
    replay.playing = false;
    if (replay.frame) cancelAnimationFrame(replay.frame);
    replay.frame = 0;
    updateReplayUI();
    return;
  }
  if (replay.t >= 1) replay.t = 0;
  replay.playing = true;
  replay.last = performance.now();
  updateReplayUI();
  replay.frame = requestAnimationFrame(replayFrame);
}

function restart() {
  const replay = state.replay;
  replay.playing = false;
  replay.t = 0;
  delete $("implosion-canvas").dataset.shaken;
  play();
}

function setReduced(on) {
  state.reduced = Boolean(on);
  $("reduced").checked = state.reduced;
  document.body.classList.toggle("reduced-motion", state.reduced);
  if (state.reduced) $("flash").classList.remove("on");
  updateReplayUI();
}

// --- crack simulator ---------------------------------------------------------------------------------

function updateCrack() {
  const lang = state.lang;
  const values = ["crack-depth", "crack-hole", "crack-volume", "crack-viewport"].map((id) => readNumber($(id)));
  const invalid = values.some(Number.isNaN);
  $("crack-summary").hidden = !invalid;
  $("crack-summary").textContent = invalid ? ui().invalidSummary : "";
  $("crack-results").dataset.valid = String(!invalid);
  const outputs = ["out-dp", "out-speed", "out-flow", "out-fill", "out-force"];
  if (invalid) {
    for (const id of outputs) $(id).textContent = "–";
    return;
  }
  const [depth, holeMm, volume, viewportMm] = values;
  const r = crackScenario({ depth, holeDiameter: holeMm / 1000, cabinVolume: volume, viewportDiameter: viewportMm / 1000 });
  $("out-dp").textContent = pressureText(r.deltaP, lang);
  $("out-speed").textContent = speedText(r.speed, lang);
  $("out-flow").textContent = flowText(r.flow, lang);
  $("out-fill").textContent = durationText(r.fillTime, lang);
  $("out-force").textContent = forceText(r.viewportForce, lang);
}

// --- pressure playground ------------------------------------------------------------------------------

function design() {
  const shape = $("shape").value === "sphere" ? "sphere" : "cylinder";
  const materialId = Object.hasOwn(MATERIALS, $("material").value) ? $("material").value : "cfrp";
  const material = MATERIALS[materialId];
  return {
    shape,
    innerRadius: Number($("radius").value),
    thickness: Number($("thickness").value) / 1000,
    density: material.density,
    yieldStrength: material.yieldStrength,
  };
}

function applyPreset(id) {
  const preset = PRESETS[id];
  if (!preset) return;
  $("shape").value = preset.shape;
  $("material").value = preset.material;
  $("radius").value = String(preset.innerRadius);
  $("thickness").value = String(preset.thicknessMm);
  updatePlayground();
}

function updatePlayground() {
  const lang = state.lang;
  const depth = Number($("play-depth").value);
  const d = design();
  $("radius-value").textContent = `${num(d.innerRadius, lang, 2)} m`;
  $("thickness-value").textContent = `${num(d.thickness * 1000, lang)} mm`;
  $("play-depth-value").textContent = `${num(depth, lang)} m`;
  const r = hullDesign(d, depth);
  $("out-stress").textContent = `${num(r.stress / 1e6, lang)} MPa`;
  $("out-thin").textContent = `${num(r.thinStress / 1e6, lang)} MPa`;
  $("out-yield").textContent = r.yieldFraction === null ? ui().outYieldNA : `${num(100 * r.yieldFraction, lang)} %`;
  $("out-buoyancy").textContent = `${num(r.buoyancy, lang, 2)} – ${r.buoyancy < 1 ? ui().buoyancyFloats : ui().buoyancySinks}`;
  const rows = Object.entries(PRESETS).map(([id, p]) => {
    const m = MATERIALS[p.material];
    const result = hullDesign({ shape: p.shape, innerRadius: p.innerRadius, thickness: p.thicknessMm / 1000, density: m.density, yieldStrength: m.yieldStrength }, depth);
    return { id, mpa: result.stress / 1e6, yieldFraction: result.yieldFraction, buoyancy: result.buoyancy };
  });
  const max = Math.max(1, ...rows.map((row) => row.mpa));
  $("compare").replaceChildren(
    ...rows.map((row) => {
      const bar = el("span", { className: `bar bar-${row.id}`, "aria-hidden": "true" });
      bar.style.setProperty("--w", `${((100 * row.mpa) / max).toFixed(1)}%`);
      return el("li", {}, [el("span", { className: "bar-label", text: ui().compareRow(ui().presets[row.id], num(row.mpa, lang), ui().compareExtra(row.yieldFraction === null ? null : num(100 * row.yieldFraction, lang), num(row.buoyancy, lang, 2))) }), el("span", { className: "bar-track" }, [bar])]);
    }),
  );
}

// --- language ------------------------------------------------------------------------------------------

function renderAll() {
  renderTexts();
  renderSelects();
  renderParts();
  renderTimeline();
  renderReports();
  renderPeople();
  renderMaterialText();
  renderDives();
  renderSources();
  renderSectionSources();
  updateDepth();
  updateReplayUI();
  updateCrack();
  updatePlayground();
  if (state.descent) $("descend").textContent = ui().stop;
}

function setLang(lang) {
  if (!LANGS.includes(lang)) return;
  storageSet(KEY_LANG, lang);
  if (lang === state.lang) return;
  state.lang = lang;
  renderAll();
}

// --- WebGL boot -------------------------------------------------------------------------------------------

function hasWebGL2() {
  try {
    if (typeof window.WebGL2RenderingContext === "undefined") return false;
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

function showFallback() {
  for (const prefix of ["explore", "implosion"]) {
    $(`${prefix}-viewer`).dataset.state = "unsupported";
    $(`${prefix}-fallback`).hidden = false;
    $(`${prefix}-status`).hidden = true;
  }
  $("hotspots").hidden = true;
  for (const id of ["explode", "cutaway", "labels", "reset-view"]) $(id).disabled = true;
}

async function bootViewers() {
  if (!hasWebGL2()) {
    showFallback();
    return;
  }
  try {
    const [{ createViewer }, { attachControls }] = await Promise.all([import("./scene.js"), import("./viewer.js")]);
    const exploreCanvas = $("explore-canvas");
    const implosionCanvas = $("implosion-canvas");
    state.explore = createViewer(exploreCanvas, { mode: "explore" });
    state.implosion = createViewer(implosionCanvas, { mode: "implosion" });
    attachControls(exploreCanvas, state.explore, { onPick: (id) => id && selectPart(id) });
    attachControls(implosionCanvas, state.implosion);
    exploreCanvas.addEventListener("viewer-render", positionHotspots);
    for (const [canvas, prefix] of [
      [exploreCanvas, "explore"],
      [implosionCanvas, "implosion"],
    ]) {
      canvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault();
        $(`${prefix}-status`).hidden = false;
        $(`${prefix}-status`).textContent = ui().contextLost;
      });
      canvas.addEventListener("webglcontextrestored", () => {
        $(`${prefix}-status`).hidden = true;
        state[prefix]?.invalidate();
      });
    }
    const observer = new ResizeObserver(() => {
      state.explore.invalidate();
      state.implosion.invalidate();
    });
    observer.observe(exploreCanvas);
    observer.observe(implosionCanvas);
    state.explore.setExplode(Number($("explode").value) / 100);
    state.explore.setCutaway($("cutaway").checked);
    state.explore.setSelected(state.part);
    state.implosion.setCollapse(state.replay.t, { reduced: state.reduced });
    state.explore.render();
    state.implosion.render();
    for (const prefix of ["explore", "implosion"]) {
      $(`${prefix}-viewer`).dataset.state = "ready";
      $(`${prefix}-status`).hidden = true;
    }
  } catch {
    state.explore?.dispose();
    state.implosion?.dispose();
    state.explore = null;
    state.implosion = null;
    showFallback();
  }
}

// --- init ---------------------------------------------------------------------------------------------------

function scrollToHash() {
  const id = /^#([a-z]+)$/.exec(window.location.hash)?.[1];
  if (id && SECTION_IDS.includes(id)) $(id)?.scrollIntoView();
}

function init() {
  state.lang = pickLang(storageGet(KEY_LANG), navigator.languages?.length ? navigator.languages : [navigator.language]);
  setReduced(motionQuery.matches);
  renderAll();

  for (const button of document.querySelectorAll("[data-lang]")) button.addEventListener("click", () => setLang(button.dataset.lang));

  // Model section.
  $("parts").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-part]");
    if (button) selectPart(button.dataset.part);
  });
  $("hotspots").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-part]");
    if (button) selectPart(button.dataset.part);
  });
  $("explode").addEventListener("input", () => {
    const value = Number($("explode").value);
    $("explode-value").textContent = `${num(value, state.lang)} %`;
    state.explore?.setExplode(value / 100);
  });
  $("cutaway").addEventListener("change", () => {
    state.explore?.setCutaway($("cutaway").checked);
    positionHotspots();
  });
  $("labels").addEventListener("change", positionHotspots);
  $("reset-view").addEventListener("click", () => state.explore?.resetOrbit());

  // Depth and physics.
  $("depth").addEventListener("input", () => {
    if (state.descent) stopDescent();
    $("descent-status").textContent = "";
    state.depth = Number($("depth").value);
    updateDepth();
  });
  $("descend").addEventListener("click", toggleDescent);
  $("t1").addEventListener("input", updateAdiabatic);
  $("ratio").addEventListener("input", updateAdiabatic);

  // Replay.
  $("play").addEventListener("click", play);
  $("restart").addEventListener("click", restart);
  $("speed").addEventListener("change", () => {
    state.replay.speed = speedById($("speed").value) ?? SPEEDS[2];
  });
  $("scrub").addEventListener("input", () => {
    state.replay.playing = false;
    state.replay.t = Math.min(1, Math.max(0, Number($("scrub").value) / 1000));
    updateReplayUI();
  });
  $("reduced").addEventListener("change", () => setReduced($("reduced").checked));
  motionQuery.addEventListener("change", () => setReduced(motionQuery.matches));
  $("flash").addEventListener("animationend", () => $("flash").classList.remove("on"));

  // Crack simulator.
  $("crack-form").addEventListener("input", updateCrack);
  $("crack-form").addEventListener("submit", (event) => event.preventDefault());

  // Playground.
  $("preset").addEventListener("change", () => applyPreset($("preset").value));
  for (const id of ["shape", "material", "radius", "thickness", "play-depth"]) $(id).addEventListener("input", updatePlayground);

  applyPreset("titan");
  $("explode-value").textContent = `${num(Number($("explode").value), state.lang)} %`;
  scrollToHash();
  document.body.classList.add("ready");
  bootViewers();
}

init();
