// The page: wires the pure modules (world, settings, challenges, urlstate, storage) to the DOM.
// One animation loop, running only while the simulator plays, is visible and is on the screen.
import { CHALLENGES, solvedBy } from "./challenges.js?v=337c859c29";
import { buildCalculators, drawFlat, setFlatHover, updateCalculators } from "./calcui.js?v=337c859c29";
import { drawChart } from "./chart.js?v=337c859c29";
import { COMMUTE_MAX, DEFAULT_SPEED, HOURS, MAX_DAYS, SPEEDS, advance, parseSpeed } from "./clock.js?v=337c859c29";
import { CONCEPTS } from "./concepts.js?v=337c859c29";
import { $, h } from "./dom.js?v=337c859c29";
import { fill, fixed, percent, short } from "./format.js?v=337c859c29";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=337c859c29";
import { layout, positions } from "./map.js?v=337c859c29";
import { STATES, drawTown, symbol } from "./render.js?v=337c859c29";
import { answerQuestion, buildCards, buildChallenges, buildDiseases, buildEquations, buildGlossary, buildQuiz, buildSources, markSolved } from "./sections.js?v=337c859c29";
import { threshold } from "./seir.js?v=337c859c29";
import { CLOSABLE, FIRST, MAX_SEED, PATHOGENS, PEOPLE, RANGES, RANGE_KEYS, SETUPS, STRUCTURE, change, defaults, hasMeasures, isSeed, pathogenOf, withoutMeasures } from "./settings.js?v=337c859c29";
import { KEYS, emptyProgress, formatFlag, formatProgress, parseFlag, parseProgress } from "./storage.js?v=337c859c29";
import { earlyR, infectedSoFar, settle, tally } from "./town.js?v=337c859c29";
import { formatHash, parseHash, plainTarget } from "./urlstate.js?v=337c859c29";
import { RUNS, basicR, controlledR, effectiveR, eqInfected, expectedFinal, makeWorld, noteChange, runOnce, stepWorld, summarize } from "./world.js?v=337c859c29";

// --- Storage: every access can fail (blocked, full); then things last for the visit only ---------------
const store = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Nothing to do: it stays in memory.
    }
  },
};

const TEXT_INTERVAL_MS = 200; // the numbers and the charts are redrawn this often while playing
const SUMMARY_INTERVAL_MS = 2000;
const TOAST_MS = 6000;
const SLICE_MS = 20; // the 50 runs are done in slices this long, so that the page stays alive
const media = (query) => (typeof window.matchMedia === "function" ? window.matchMedia(query) : null);
const reducedQuery = media("(prefers-reduced-motion: reduce)");
const darkQuery = media("(prefers-color-scheme: dark)");
const calm = () => Boolean(reducedQuery?.matches);

const state = {
  settings: defaults(),
  compare: false,
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  speed: parseSpeed(store.get(KEYS.speed)) ?? DEFAULT_SPEED,
  shortcuts: parseFlag(store.get(KEYS.shortcuts), true),
  playing: false, // what the visitor wants; the loop also stops while the page is hidden or off screen
  progress: emptyProgress(),
};
let t = UI[state.lang];
let own = null; // the world with the visitor's settings
let reference = null; // in compare mode: the same town and luck without measures
let frame = null;
let lastFrame = null;
let rest = 0;
let lastText = 0;
let lastSummary = 0;
let onScreen = true;
let toastTimer = null;
let series = null; // the last 50 runs: { key, yours, without, total, stopped }
let seriesTimer = null;

const views = { own: { canvas: $("view"), box: $("stage") }, reference: { canvas: $("view-ref"), box: $("stage-ref") } };
for (const v of Object.values(views)) Object.assign(v, { ctx: v.canvas.getContext("2d"), width: 0, height: 0, ratio: 1, plan: null, x: null, y: null, tx: null, ty: null });
const worldOf = (v) => (v === views.own ? own : reference);
const settingsOf = (v) => (v === views.own ? state.settings : withoutMeasures(state.settings));

// --- The picture ---------------------------------------------------------------------------------------------

let palette = {};
function readColours() {
  const style = getComputedStyle(document.documentElement);
  const c = (name) => style.getPropertyValue(name).trim();
  palette = Object.fromEntries(STATES.map((k) => [k, c(`--state-${k}`)]));
  Object.assign(palette, { ground: c("--ground"), home: c("--home"), building: c("--building"), edge: c("--edge"), gap: c("--line-strong"), text: c("--fg"), ink: c("--fg"), muted: c("--muted"), grid: c("--chart-grid"), axis: c("--chart-axis"), surface: c("--surface") });
}
/** Fits the canvases to their boxes. Returns true when a size has changed. */
function measure() {
  let changed = false;
  for (const v of Object.values(views)) {
    if (v.box.hidden) continue;
    const box = v.box.getBoundingClientRect();
    const width = Math.max(1, Math.round(box.width));
    const height = Math.max(1, Math.round(box.height));
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    if (width === v.width && height === v.height && ratio === v.ratio) continue;
    Object.assign(v, { width, height, ratio, plan: null });
    v.canvas.width = Math.round(width * ratio);
    v.canvas.height = Math.round(height * ratio);
    changed = true;
  }
  return changed;
}
const commute = () => !calm() && (!state.playing || state.speed <= COMMUTE_MAX);
/** Moves the people towards where they should be; returns true while someone is still on the way. */
function walk(dt) {
  let moving = false;
  for (const v of Object.values(views)) {
    const world = worldOf(v);
    if (!world || v.box.hidden) continue;
    const { town } = world;
    const jump = !v.plan || !v.x || v.x.length !== town.n || calm();
    if (!v.plan) v.plan = layout(town, v.width, v.height);
    if (!v.x || v.x.length !== town.n) for (const k of ["x", "y", "tx", "ty"]) v[k] = new Float32Array(town.n);
    positions(town, settingsOf(v), v.plan, commute(), v.tx, v.ty);
    const part = jump ? 1 : 1 - Math.exp(-dt / Math.min(0.35, 0.11 / state.speed));
    for (let i = 0; i < town.n; i += 1) {
      const dx = v.tx[i] - v.x[i];
      const dy = v.ty[i] - v.y[i];
      if (jump || Math.abs(dx) + Math.abs(dy) < 0.6) {
        v.x[i] = v.tx[i];
        v.y[i] = v.ty[i];
      } else {
        v.x[i] += dx * part;
        v.y[i] += dy * part;
        moving = true;
      }
    }
  }
  return moving;
}
function draw() {
  for (const v of Object.values(views)) {
    const world = worldOf(v);
    if (!world || v.box.hidden || !v.plan) continue;
    v.ctx.setTransform(v.ratio, 0, 0, v.ratio, 0, 0);
    drawTown(v.ctx, v.width, v.height, world.town, settingsOf(v), { plan: v.plan, x: v.x, y: v.y, colours: palette, names: t.places });
  }
}

// --- Words and numbers that follow the simulation -----------------------------------------------------------------

const outputs = {};
const counts = {};
const put = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};
const day = (world) => world.town.hour / HOURS;
const dayText = (d) => fixed(Math.floor(d), state.lang, 0);
const share = (n, of) => `${fixed(n, state.lang, 0)} (${percent(n / of, state.lang)})`;
const stopped = () => own.town.hour >= MAX_DAYS * HOURS;
const allOver = () => own.over && (!reference || reference.over);

function summary() {
  const s = state.settings;
  const c = tally(own.town, s);
  const text = fill(t.summary, { setup: t.setups[s.setup], d: dayText(day(own)), ...c, dead: c.d, d: dayText(day(own)), total: infectedSoFar(own.town), n: own.town.n });
  return reference ? `${text} ${fill(t.summaryWithout, { total: infectedSoFar(reference.town) })}` : text;
}
function updateTexts({ all = true } = {}) {
  const s = state.settings;
  const { lang } = state;
  const { town } = own;
  const c = tally(town, s);
  for (const key of STATES) put(counts[key], fixed(c[key], lang, 0));
  put($("day"), fill(t.dayLine, { d: dayText(day(own)) }));
  // One line, whatever it says: Re is among the readings as well.
  put($("day-re"), own.over ? "" : fill(t.dayRe, { re: fixed(effectiveR(own, s), lang, 2) }));
  put($("day-note"), own.over ? (stopped() ? t.dayStopped : t.dayOver) : "");
  $("sim").dataset.day = day(own).toFixed(2);
  $("sim").dataset.over = String(own.over);
  put($("own-label"), fill(t.labelYours, { n: infectedSoFar(town) }));
  if (reference) put($("ref-label"), fill(t.labelWithout, { n: infectedSoFar(reference.town) }));
  const early = earlyR(town);
  const limit = threshold(basicR(s));
  const values = {
    r0: fixed(basicR(s), lang, 2), rc: fixed(controlledR(town, s), lang, 2), re: fixed(effectiveR(own, s), lang, 2), limit: percent(limit, lang),
    infected: share(infectedSoFar(town), town.n), eq: share(eqInfected(own), town.n), final: percent(expectedFinal(town, s), lang),
    peak: fill(t.peakValue, { n: fixed(own.peak, lang, 0), d: dayText(own.peakDay) }), early: early === null ? t.notYet : fixed(early, lang, 1),
  };
  for (const [key, text] of Object.entries(values)) put(outputs[key], text);
  put($("why-now"), fill(t.whyNow, { crowd: percent(infectedSoFar(town) / town.n, lang), eq: percent(eqInfected(own) / town.n, lang), d: dayText(day(own)) }));
  drawCharts();
  if (!all) return;
  put($("view-summary"), summary());
  if ($("table-details").open) buildTable();
}

/** A canvas ready to draw on in CSS pixels, or null when it is not shown. */
function prepare(canvas) {
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const width = Math.round(box.width * ratio);
  const height = Math.round(box.height * ratio);
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width: box.width, height: box.height };
}
const hover = { ill: null, all: null };
/** The samples of the crowd, with those without measures beside them. */
function joined() {
  if (!reference) return own.samples;
  const count = Math.max(own.samples.length, reference.samples.length); // one may end before the other
  return Array.from({ length: count }, (_, i) => ({ t: reference.samples[i]?.t, ...own.samples[i], ref: reference.samples[i]?.i ?? null }));
}
function drawCharts() {
  const samples = joined();
  const common = { colours: palette, lang: state.lang, day: t.day, minDays: 40, marks: own.marks };
  const ill = prepare($("chart-ill"));
  if (ill) {
    const lines = [{ key: "i", name: t.crowd, colour: palette.i, width: 2.5 }, { key: "qi", name: t.equations, colour: palette.ink, dash: [6, 4], width: 1.75 }];
    if (reference) lines.push({ key: "ref", name: t.without, colour: palette.s, dash: [2, 2], width: 2 });
    drawChart(ill.ctx, ill.width, ill.height, samples, { ...common, series: lines, hover: hover.ill });
  }
  const everyone = prepare($("chart-all"));
  if (everyone) drawChart(everyone.ctx, everyone.width, everyone.height, samples, { ...common, max: own.town.n, series: shownStates().map((k) => ({ key: k, name: t.short[k], colour: palette[k], width: 2, state: k })), hover: hover.all });
}
const shownStates = () => STATES.filter((k) => (k !== "d" || state.settings.deaths) && (k !== "v" || state.settings.coverage > 0 || own.samples.some((p) => p.v > 0)));
/** The charts' numbers as a table: about 15 days spread over the outbreak. */
function buildTable() {
  const daily = joined().filter((p) => Number.isInteger(p.t));
  const every = Math.max(1, Math.ceil(daily.length / 15));
  const rows = daily.filter((p, i) => i % every === 0 || i === daily.length - 1);
  const cols = [...STATES.map((k) => [k, t.states[k]]), ["qi", t.tableEq], ...(reference ? [["ref", t.tableWithout]] : [])];
  $("table").replaceChildren(
    h("caption", { id: "table-caption", text: t.tableCaption }),
    h("thead", {}, h("tr", {}, h("th", { text: t.day, attrs: { scope: "col" } }), ...cols.map(([, name]) => h("th", { text: name, attrs: { scope: "col" } })))),
    h("tbody", {}, ...rows.map((p) => h("tr", {}, h("th", { text: fixed(p.t, state.lang, 0), attrs: { scope: "row" } }), ...cols.map(([k]) => h("td", { text: fixed(p[k], state.lang, k === "qi" ? 1 : 0) }))))),
  );
}

/** The text of a slider for a value. */
function sliderText(key, v) {
  const value = ["incubation", "infectious"].includes(key) ? (v === 1 ? t.dayOne : fill(t.days, { n: v })) : key === "contacts" ? short(v, state.lang) : percent(v / 100, state.lang, v % 1 ? 1 : 0);
  return fill(t.sliders[key], { v: value });
}
function updateControls() {
  const s = state.settings;
  for (const key of RANGE_KEYS) {
    const input = $(`set-${key}`);
    if (Number(input.value) !== s[key]) input.value = String(s[key]);
    const text = sliderText(key, s[key]);
    put(document.querySelector(`label[for="set-${key}"]`), text);
    input.setAttribute("aria-valuetext", text);
  }
  $("set-travel").closest(".slider").hidden = s.setup !== "two";
  $("set-fatality").disabled = !s.deaths;
  for (const id of CLOSABLE) $(`close-${id}`).checked = s[id];
  $("deaths").checked = s.deaths;
  $("compare").checked = state.compare;
  $("people").value = String(s.people);
  $("first").value = String(s.first);
  if (document.activeElement !== $("seed")) $("seed").value = String(s.seed);
  for (const b of document.querySelectorAll("[data-setup]")) b.setAttribute("aria-pressed", String(b.dataset.setup === s.setup));
  const pathogen = pathogenOf(s);
  for (const b of document.querySelectorAll("[data-pathogen]")) b.setAttribute("aria-pressed", String(b.dataset.pathogen === pathogen));
  $("clear").disabled = !hasMeasures(s) && s.coverage === 0;
  put($("view-label"), t.setupText[s.setup]);
  if (series) put($("runs-status"), seriesStatus());
}
function updatePlayUi() {
  put($("play-label"), state.playing ? t.pause : allOver() ? t.again : t.play);
  $("play").classList.toggle("is-playing", state.playing);
  document.documentElement.dataset.playing = String(state.playing);
}
const say = (text) => ($("live").textContent = text);
function showNotice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}

// --- The address -----------------------------------------------------------------------------------------------------

function writeHash() {
  const hash = formatHash(state);
  if (hash === window.location.hash) return;
  try {
    window.history.replaceState(null, "", hash || window.location.pathname + window.location.search);
  } catch {
    // Some embedded views refuse history changes; the page works without them.
  }
}

// --- Playing ---------------------------------------------------------------------------------------------------------

const running = () => state.playing && onScreen && !document.hidden;

function runHours(count) {
  if (!count) return;
  stepOne(own, state.settings, count);
  if (reference) stepOne(reference, withoutMeasures(state.settings), count);
  checkChallenges();
}
/** Hours pass, but a crowd in which nobody is ill any more stops where it is. */
function stepOne(world, s, count) {
  for (let k = 0; k < count && !world.over; k += 1) stepWorld(world, s, 1);
}
function tick(now) {
  frame = null;
  const elapsed = lastFrame === null ? 0 : Math.min(100, Math.max(0, now - lastFrame));
  lastFrame = now;
  if (running()) {
    const result = advance(rest, elapsed, state.speed);
    rest = result.rest;
    runHours(result.steps);
    if (allOver()) finish();
    else if (now - lastText >= TEXT_INTERVAL_MS) {
      lastText = now;
      const all = now - lastSummary >= SUMMARY_INTERVAL_MS;
      if (all) lastSummary = now;
      updateTexts({ all });
    }
  }
  const moving = walk(elapsed / 1000);
  draw();
  if (running() || (moving && onScreen && !document.hidden)) frame = window.requestAnimationFrame(tick);
  else lastFrame = null;
}
/** Redraws on the next frame, and goes on for as long as something moves. */
function requestDraw() {
  if (frame === null) frame = window.requestAnimationFrame(tick);
}
function syncLoop() {
  lastFrame = null;
  if (!running()) updateTexts();
  requestDraw();
}
function finish() {
  state.playing = false;
  updatePlayUi();
  updateTexts();
  say(stopped() ? t.dayStopped : fill(t.overSay, { d: dayText(day(own)), total: infectedSoFar(own.town), n: own.town.n }));
}
function setPlaying(on) {
  if (state.playing === on) return;
  if (on && allOver()) restart();
  state.playing = on;
  updatePlayUi();
  syncLoop();
  say(on ? t.playing : `${t.paused}. ${summary()}`);
}
function singleStep() {
  state.playing = false;
  runHours(HOURS);
  updatePlayUi();
  syncLoop();
  if (allOver()) finish();
  else say(summary());
}
/** A new outbreak with the settings as they are. */
function restart() {
  own = makeWorld(state.settings);
  reference = state.compare ? makeWorld(withoutMeasures(state.settings)) : null;
  rest = 0;
  for (const v of Object.values(views)) v.plan = null;
  $("stage-ref").hidden = !state.compare;
  $("own-label").hidden = !state.compare;
  $("stages").classList.toggle("comparing", state.compare);
  measure();
  updatePlayUi();
  updateTexts();
  requestDraw();
}

function checkChallenges() {
  const result = series && !seriesTimer && !series.stopped && series.key === seriesKey() ? summarize(series.yours) : null;
  for (const id of solvedBy({ world: own, settings: state.settings, reference, series: result })) {
    if (state.progress.solved.includes(id)) continue;
    state.progress.solved = [...state.progress.solved, id];
    saveProgress();
    markSolved(id, state.progress.solved, t);
    const text = fill(t.solvedNow, { name: t.challenges[id].name });
    $("toast").textContent = `✓ ${text}`;
    $("toast").hidden = false;
    say(text);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => ($("toast").hidden = true), TOAST_MS);
  }
}
const saveProgress = () => store.set(KEYS.progress, formatProgress(state.progress));

// --- Changing the settings ---------------------------------------------------------------------------------------------

/** Takes over new settings. A new town starts again; anything else goes on from where it is. */
function applySettings(next) {
  const before = state.settings;
  if (next === before) return updateControls();
  state.settings = next;
  const rebuild = STRUCTURE.some((k) => next[k] !== before[k]) || own.town.hour === 0;
  if (rebuild) restart();
  else {
    noteChange(own, next);
    stepWorld(own, next, 0); // moves people between susceptible and vaccinated in the equations
    settle(own.town, next);
    if (reference) {
      stepWorld(reference, withoutMeasures(next), 0);
      settle(reference.town, withoutMeasures(next));
    }
    updateTexts();
    requestDraw();
  }
  updateControls();
  writeHash();
  checkChallenges();
}
function openState({ settings, compare }) {
  state.settings = settings;
  state.compare = compare;
  restart();
  updateControls();
  writeHash();
  checkChallenges();
}
/** Opens settings from further down the page and brings the simulator into view. */
function openFromBelow(settings, compare) {
  state.playing = false;
  openState({ settings: { ...settings }, compare });
  $("sim").scrollIntoView();
  $("sim").focus({ preventScroll: true });
  if (!calm()) setPlaying(true);
}

// --- Fifty runs -----------------------------------------------------------------------------------------------------------

const seriesKey = () => formatHash({ settings: state.settings, compare: false });
function seriesStatus() {
  const n = series.yours.length + series.without.length;
  const text = seriesTimer ? fill(t.runsProgress, { n, total: series.total }) : series.stopped ? fill(t.runsStopped, { n, total: series.total }) : fill(t.runsProgress, { n, total: series.total });
  return series.key === seriesKey() ? text : `${text} ${t.runsOld}`;
}
function startSeries() {
  stopSeries(false);
  const settings = state.settings;
  const both = hasMeasures(settings);
  series = { key: seriesKey(), settings, yours: [], without: [], total: both ? 2 * RUNS : RUNS, stopped: false, eq: [expectedFinal(own.town, settings), expectedFinal(own.town, withoutMeasures(settings))] };
  $("runs-bar").max = series.total;
  $("runs-stop").disabled = false;
  $("runs-go").disabled = true;
  $("runs-stop").focus();
  seriesTimer = window.setTimeout(seriesSlice, 0);
  showSeries();
}
function seriesSlice() {
  const until = performance.now() + SLICE_MS;
  const plain = withoutMeasures(series.settings);
  do {
    if (series.yours.length < RUNS) series.yours.push(runOnce(series.settings, series.yours.length));
    else series.without.push(runOnce(plain, series.without.length));
  } while (series.yours.length + series.without.length < series.total && performance.now() < until);
  if (series.yours.length + series.without.length >= series.total) endSeries();
  else {
    seriesTimer = window.setTimeout(seriesSlice, 0);
    showSeries();
  }
}
function stopSeries(show = true) {
  if (!seriesTimer) return;
  window.clearTimeout(seriesTimer);
  series.stopped = true;
  if (show) endSeries();
  else seriesTimer = null;
}
function endSeries() {
  seriesTimer = null;
  const hadFocus = document.activeElement === $("runs-stop");
  $("runs-stop").disabled = true;
  $("runs-go").disabled = false;
  if (hadFocus) $("runs-go").focus();
  showSeries();
  checkChallenges();
}
function showSeries() {
  $("runs-bar").value = series ? series.yours.length + series.without.length : 0;
  if (!series) {
    put($("runs-status"), t.runsNone);
    $("runs-result").replaceChildren();
    return;
  }
  put($("runs-status"), seriesStatus());
  if (seriesTimer) return $("runs-result").replaceChildren();
  const { lang } = state;
  const p = (v) => percent(v, lang);
  const groups = [[t.runsYours, summarize(series.yours), series.eq[0], "yours"], [t.runsWithout, summarize(series.without), series.eq[1], "without"]].filter(([, sum]) => sum);
  const most = Math.max(...groups.flatMap(([, sum]) => sum.bins));
  const cell = (n, id) => {
    const bar = h("span", { class: `bar bar-${id}`, attrs: { "aria-hidden": "true" } });
    bar.style.setProperty("--part", String(n / most));
    return h("td", {}, h("span", { class: "bar-row" }, h("span", { class: "bar-n", text: String(n) }), bar));
  };
  $("runs-result").replaceChildren(
    ...groups.map(([name, sum, eq, id]) => h("p", { id: `runs-text-${id}` }, `${fill(t.runsResult, { name, median: p(sum.median), low: p(sum.low), high: p(sum.high), small: sum.small, n: sum.n, eq: p(eq) })} ${fill(t.runsMedianPeak, { v: p(sum.peak) })}`)),
    h("table", { class: "histogram" }, h("caption", { text: t.runsCaption }),
      h("thead", {}, h("tr", {}, h("th", { text: t.runsShare, attrs: { scope: "col" } }), ...groups.map(([name]) => h("th", { text: name, attrs: { scope: "col" } })))),
      h("tbody", {}, ...Array.from({ length: 10 }, (_, i) => h("tr", {}, h("th", { text: `${i * 10}–${percent((i + 1) / 10, lang)}`, attrs: { scope: "row" } }), ...groups.map(([, sum, , id]) => cell(sum.bins[i], id)))))),
  );
}

// --- Building what depends on the language ----------------------------------------------------------------------------------

function buildControls() {
  $("setups").replaceChildren(...SETUPS.map((id) => h("button", { type: "button", class: "btn", text: t.setups[id], attrs: { "data-setup": id } })));
  const groups = Object.fromEntries(["measures", "more", "infection", "town"].map((g) => [g, []]));
  for (const key of RANGE_KEYS) {
    const r = RANGES[key];
    const input = h("input", { type: "range", id: `set-${key}`, min: String(r.min), max: String(r.max), step: String(r.step), attrs: { "data-set": key } });
    groups[r.group].push(h("div", { class: "slider" }, h("label", { htmlFor: input.id }), input));
  }
  for (const [g, list] of Object.entries(groups)) $(`sliders-${g}`).replaceChildren(...list);
  $("closing").replaceChildren(...CLOSABLE.map((id) => h("label", { class: "check" }, h("input", { type: "checkbox", id: `close-${id}`, attrs: { "data-close": id } }), h("span", { text: t.closing[id] }))));
  $("pathogens").replaceChildren(...Object.keys(PATHOGENS).map((id) => h("button", { type: "button", class: "btn", text: t.pathogens[id], attrs: { "data-pathogen": id } })));
  const options = (list) => list.map((v) => h("option", { value: String(v), text: String(v) }));
  $("people").replaceChildren(...options(PEOPLE));
  $("first").replaceChildren(...options(FIRST));
  $("speed").replaceChildren(...SPEEDS.map((v) => h("option", { value: String(v), text: fill(t.perSecond, { n: short(v, state.lang, 2) }), attrs: { "aria-label": fill(t.perSecondLong, { n: short(v, state.lang, 2) }) } })));
  $("speed").value = String(state.speed);
  $("counts").replaceChildren(...STATES.map((k) => {
    counts[k] = h("strong", { id: `count-${k}` });
    return h("li", {}, symbol(k), h("span", { text: t.states[k] }), " ", counts[k]);
  }));
  $("readouts").replaceChildren(...Object.keys(t.r).map((key) => {
    outputs[key] = h("dd", { id: `out-${key}` });
    return h("div", {}, h("dt", { text: t.r[key] }), outputs[key]);
  }));
  $("keys").replaceChildren(
    h("thead", {}, h("tr", {}, h("th", { text: t.key, attrs: { scope: "col" } }), h("th", { text: t.action, attrs: { scope: "col" } }))),
    h("tbody", {}, ...t.keys.map(([key, action]) => h("tr", {}, h("th", { attrs: { scope: "row" } }, h("kbd", { text: key })), h("td", { text: action })))),
  );
  $("chart-ill").setAttribute("aria-label", `${t.chartIll}. ${fill(t.chartLabel, { series: `${t.crowd}, ${t.equations}` })}`);
  $("chart-all").setAttribute("aria-label", `${t.chartAll}. ${fill(t.chartLabel, { series: STATES.map((k) => t.states[k]).join(", ") })}`);
}
function calculate() {
  updateCalculators(state.lang, t);
  drawFlat(prepare, palette, state.lang, t);
}
function applyLanguage() {
  t = UI[state.lang];
  const { lang } = state;
  document.documentElement.lang = lang;
  document.title = t.title;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === lang));
  buildControls();
  buildEquations(t);
  buildCalculators(t, calculate);
  calculate();
  buildDiseases(lang, t);
  buildCards(lang, t);
  buildChallenges(state.progress.solved, t);
  buildQuiz(state.progress.answers, lang, t);
  buildGlossary($("glossary-q").value, lang, t);
  buildSources(t);
  showSeries();
  updateControls();
  updatePlayUi();
  updateTexts();
  requestDraw();
}

// --- Events ---------------------------------------------------------------------------------------------------------------------

function onKey(event) {
  if (!state.shortcuts || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("input, select, textarea")) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // Space on a button, link or summary activates it, as everywhere else.
  if (key === " " && target?.closest("button, a[href], summary")) return;
  const actions = { " ": () => setPlaying(!state.playing), ".": singleStep, r: restartSame };
  if (!Object.hasOwn(actions, key)) return;
  event.preventDefault();
  actions[key]();
}
function restartSame() {
  restart();
  say(t.restarted);
}
/** Runs action(element) for clicks on elements with the data attribute inside a container. */
const onClick = (id, name, action) =>
  $(id).addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest(`[data-${name}]`) : null;
    if (button) action(button);
  });
const set = (key, value) => applySettings(change(state.settings, key, value));

async function shareLink() {
  writeHash();
  try {
    await navigator.clipboard.writeText(window.location.href);
    showNotice(t.shared);
  } catch {
    showNotice(t.shareFallback);
  }
}

function wire() {
  $("play").addEventListener("click", () => setPlaying(!state.playing));
  $("step").addEventListener("click", singleStep);
  $("restart").addEventListener("click", restartSame);
  $("speed").addEventListener("change", () => {
    state.speed = parseSpeed($("speed").value) ?? DEFAULT_SPEED;
    store.set(KEYS.speed, String(state.speed));
  });
  onClick("setups", "setup", (b) => set("setup", b.dataset.setup));
  onClick("pathogens", "pathogen", (b) => applySettings({ ...state.settings, ...PATHOGENS[b.dataset.pathogen] }));
  $("sim").addEventListener("input", (event) => {
    const key = event.target.dataset.set;
    if (key) set(key, Number(event.target.value));
  });
  $("closing").addEventListener("change", (event) => set(event.target.dataset.close, event.target.checked));
  $("clear").addEventListener("click", () => {
    applySettings(withoutMeasures(state.settings));
    $("set-coverage").focus(); // the button itself is disabled now
  });
  $("deaths").addEventListener("change", () => set("deaths", $("deaths").checked));
  $("people").addEventListener("change", () => set("people", Number($("people").value)));
  $("first").addEventListener("change", () => set("first", Number($("first").value)));
  $("seed").addEventListener("change", () => {
    const seed = Number($("seed").value);
    if (isSeed(seed)) set("seed", seed);
    $("seed").value = String(state.settings.seed);
  });
  $("new-seed").addEventListener("click", () => {
    let seed = state.settings.seed;
    while (seed === state.settings.seed) seed = 1 + Math.floor(Math.random() * MAX_SEED);
    set("seed", seed);
    $("seed").value = String(seed);
  });
  $("compare").addEventListener("change", () => {
    state.compare = $("compare").checked;
    // The pictures above change size: keep the box where it is under the finger.
    const top = $("compare").getBoundingClientRect().top;
    restart(); // both from the same start
    window.scrollBy(0, $("compare").getBoundingClientRect().top - top);
    writeHash();
  });
  $("share").addEventListener("click", shareLink);
  $("shortcuts").addEventListener("change", () => {
    state.shortcuts = $("shortcuts").checked;
    store.set(KEYS.shortcuts, formatFlag(state.shortcuts));
  });
  $("table-details").addEventListener("toggle", () => updateTexts());
  $("notice-close").addEventListener("click", () => ($("notice").hidden = true));
  $("runs-go").addEventListener("click", startSeries);
  $("runs-stop").addEventListener("click", () => stopSeries());
  onClick("challenge-list", "go", (b) => {
    const c = CHALLENGES.find((x) => x.id === b.dataset.go);
    openFromBelow(c.start, c.compare);
  });
  onClick("concept-list", "concept", (b) => {
    const c = CONCEPTS.find((x) => x.id === b.dataset.concept);
    openFromBelow(c.start, c.compare);
  });
  $("quiz-list").addEventListener("change", (event) => {
    const { name, value } = event.target;
    state.progress.answers = { ...state.progress.answers, [name]: Number(value) };
    saveProgress();
    answerQuestion(name, state.progress.answers, state.lang, t);
  });
  $("quiz-reset").addEventListener("click", () => {
    state.progress.answers = {};
    saveProgress();
    buildQuiz(state.progress.answers, state.lang, t);
    say(t.quizCleared);
  });
  $("glossary-q").addEventListener("input", () => buildGlossary($("glossary-q").value, state.lang, t));
  for (const button of document.querySelectorAll("[data-ui-lang]")) {
    button.addEventListener("click", () => {
      if (!UI_LANGS.includes(button.dataset.uiLang) || button.dataset.uiLang === state.lang) return;
      state.lang = button.dataset.uiLang;
      store.set(KEYS.lang, state.lang);
      applyLanguage();
      say(t.langChanged);
    });
  }
  const follow = (id, action) => {
    for (const type of ["pointermove", "pointerdown", "pointerleave"]) {
      $(id).addEventListener(type, (event) => action(type === "pointerleave" ? null : event.clientX - $(id).getBoundingClientRect().left));
    }
  };
  follow("chart-ill", (x) => {
    hover.ill = x;
    drawCharts();
  });
  follow("chart-all", (x) => {
    hover.all = x;
    drawCharts();
  });
  follow("chart-flat", (x) => {
    setFlatHover(x);
    drawFlat(prepare, palette, state.lang, t);
  });
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", () => readHash());
  document.addEventListener("visibilitychange", syncLoop);
  darkQuery?.addEventListener("change", () => {
    readColours();
    drawCharts();
    drawFlat(prepare, palette, state.lang, t);
    requestDraw();
  });
  reducedQuery?.addEventListener("change", () => {
    $("reduced-note").hidden = !calm();
    if (calm()) setPlaying(false);
    requestDraw();
  });
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver((entries) => {
      const now = entries[entries.length - 1].isIntersecting;
      if (now === onScreen) return;
      onScreen = now;
      syncLoop();
    }).observe($("sim-core"));
  }
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => {
      if (measure()) {
        walk(0);
        draw();
      }
      drawCharts();
      drawFlat(prepare, palette, state.lang, t);
    });
    for (const id of ["stage", "stage-ref", "charts", "calc-r"]) observer.observe($(id));
  }
}

/** Reads the address. Returns true when it held settings for the simulator. */
function readHash() {
  const { state: next, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  if (invalid.length) showNotice(fill(t.noticeInvalid, { keys: invalid.join(", ") }));
  if (!next) return false;
  openState(next);
  return true;
}

function init() {
  const saved = store.get(KEYS.progress);
  const { status, progress } = parseProgress(saved);
  state.progress = progress;
  if (status === "corrupt") {
    store.set(KEYS.backup, String(saved).slice(0, 20000));
    saveProgress();
  }
  $("shortcuts").checked = state.shortcuts;
  readColours();
  own = makeWorld(state.settings);
  measure();
  applyLanguage();
  if (status === "corrupt") showNotice(t.storageCorrupt);
  readHash();
  wire();
  // A plain link such as #quiz: the sections were empty when the browser looked for it.
  const target = plainTarget(window.location.hash);
  if (target) document.getElementById(target)?.scrollIntoView();
  if (calm()) $("reduced-note").hidden = false;
  else state.playing = true; // the first outbreak starts by itself
  measure();
  walk(0);
  draw();
  updatePlayUi();
  syncLoop();
  document.documentElement.dataset.ready = "true";
}

init();
