// The page: keeps the state and wires the pure modules to the DOM. Nothing here moves on its own.
import { getAnimal, nameOf } from "./animals.js?v=f4486934cb";
import { $ } from "./dom.js?v=f4486934cb";
import { nearestPlace } from "./finds.js?v=f4486934cb";
import { fill, metres } from "./format.js?v=f4486934cb";
import { makeGames } from "./game-ui.js?v=f4486934cb";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=f4486934cb";
import { makeKnow } from "./know-ui.js?v=f4486934cb";
import { ITEM_IDS, LINEUP_IDS, MAX_ITEMS, add, change, cleanState, has, lineupState, remove, startState } from "./lineup.js?v=f4486934cb";
import { makeRandom } from "./prng.js?v=f4486934cb";
import { answerQuestion, buildAbout, buildFacts, buildFilters, buildGallery, buildGlossary, buildMap, buildNames, buildPickers, buildQuiz, buildSources, buildTime, buildTree, markToggles, setBranches, updateMap, updateMeet, updateMoment } from "./sections.js?v=f4486934cb";
import { describe, makeStage, zoomOn } from "./stage.js?v=f4486934cb";
import { KEYS, emptyProgress, formatLineup, formatProgress, parseLineup, parseProgress } from "./storage.js?v=f4486934cb";
import { formatHash, parseHash, plainTarget } from "./urlstate.js?v=f4486934cb";

// --- Storage: every access can fail (blocked, full); then things last for the visit only ---------------
const memory = new Map();
let blocked = false;
const store = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      blocked = true;
      return memory.get(key) ?? null;
    }
  },
  set(key, value) {
    memory.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      blocked = true;
    }
  },
};

const storedLineup = parseLineup(store.get(KEYS.lineup));
const storedProgress = parseProgress(store.get(KEYS.progress));
if (storedLineup.status === "corrupt") store.set(KEYS.lineupBackup, store.get(KEYS.lineup) ?? "");
if (storedProgress.status === "corrupt") store.set(KEYS.progressBackup, store.get(KEYS.progress) ?? "");

const app = {
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  own: storedLineup.state ?? startState(), // what is stored, or will be at the first change
  lineup: null, // what the picture shows
  shared: false, // true while the picture shows a line-up from a link
  chosen: null,
  zoom: 0,
  centre: null, // metres; null follows the whole line-up
  moment: 150,
  meet: ["tyrannosaurus", "stegosaurus"],
  place: "hellcreek",
  tree: "classic",
  progress: storedProgress.progress,
};
let t = UI[app.lang];
let notice = [];
let hashTimer = null;
let ready = false;
const seed = new Uint32Array(1);
globalThis.crypto?.getRandomValues?.(seed);
const random = makeRandom(seed[0] || Date.now() % 4294967296);
const live = (text) => ($("live").textContent = text);
const label = (id) => (getAnimal(id) ? nameOf(getAnimal(id), app.lang) : t.props[id]);

// --- Notices ------------------------------------------------------------------------------------------------
/** notice: [[text key, values]], kept as keys so that it can change language. */
function drawNotice() {
  $("notice").hidden = !notice.length;
  $("notice").dataset.float = String(notice.some(([key]) => ["noticeFull", "noticeCopied", "noticeCopyFailed", "noticeKept"].includes(key)));
  $("notice-text").textContent = notice.map(([key, values]) => fill(t[key], values ?? {})).join(" ");
  $("notice-mine").hidden = !app.shared;
  $("notice-keep").hidden = !app.shared;
}
function showNotice(...list) {
  notice = list;
  drawNotice();
}

// --- The line-up ----------------------------------------------------------------------------------------------
const stage = makeStage($("stage"), {
  choose: (id) => choose(id),
  move: (id, metresMoved, first) => {
    if (first) dragFrom = app.lineup.items.find((i) => i.id === id)?.move ?? 0;
    setLineup(change(app.lineup, id, { move: dragFrom + metresMoved }), { quick: true });
  },
  settled: () => draw(),
  pan: (by) => pan(by),
  step: (id, way, far) => step(id, way, far),
  remove: (id) => takeAway(id),
});
let dragFrom = 0;

function draw() {
  const { seen, centre, scene } = stage.draw({ state: app.lineup, chosen: app.chosen, zoom: app.zoom, centre: app.centre, lang: app.lang, t });
  if (app.centre !== null) app.centre = centre;
  $("zoom-value").textContent = fill(t.zoomValue, { m: metres(seen, app.lang) });
  $("zoom").value = String(app.zoom);
  $("zoom").setAttribute("aria-valuetext", $("zoom-value").textContent);
  $("stage-summary").textContent = describe(app.lineup, scene, app.lang, t);
  return scene;
}
function drawControls() {
  const { items, human, size, feathers } = app.lineup;
  $("human").value = String(human);
  $("human-value").textContent = `${human} cm`;
  $("human").setAttribute("aria-valuetext", $("human-value").textContent);
  $("feathers").checked = feathers;
  for (const input of $("sizes").querySelectorAll("input")) input.checked = input.value === size;
  const ids = items.map((i) => i.id);
  const select = $("chosen");
  if ([...select.options].map((o) => `${o.value}${o.text}`).join() !== ids.map((id) => `${id}${label(id)}`).join()) {
    select.replaceChildren(...ids.map((id) => new Option(label(id), id)));
  }
  select.value = app.chosen ?? "";
  for (const id of ["chosen", "left", "right", "turn", "remove", "near"]) $(id).disabled = !app.chosen;
  markToggles(app.lineup);
}
function save() {
  window.clearTimeout(hashTimer);
  if (app.shared) hashTimer = window.setTimeout(() => window.history.replaceState(null, "", formatHash(app.lineup)), 250);
  else {
    app.own = app.lineup;
    store.set(KEYS.lineup, formatLineup(app.lineup));
  }
}
/** Shows a changed line-up and keeps it. quick: only the picture and the panel need to follow. */
function setLineup(next, { quick = false } = {}) {
  app.lineup = next;
  if (!has(next, app.chosen)) app.chosen = next.items.at(-1)?.id ?? null;
  draw();
  if (!quick) drawControls();
  buildAbout(app.lineup, app.chosen, app.lang, t);
  save();
}
function choose(id) {
  if (!has(app.lineup, id) || id === app.chosen) return;
  app.chosen = id;
  draw();
  drawControls();
  buildAbout(app.lineup, id, app.lang, t);
}
function put(id) {
  if (!ITEM_IDS.includes(id)) return;
  if (has(app.lineup, id)) { choose(id); return; }
  if (app.lineup.items.length >= MAX_ITEMS) { showNotice(["noticeFull", { n: MAX_ITEMS }]); return; }
  app.chosen = id;
  fitView();
  setLineup(add(app.lineup, id));
  live(fill(t.added, { name: label(id) }));
}
function takeAway(id) {
  if (!has(app.lineup, id)) return;
  const at = app.lineup.items.findIndex((i) => i.id === id);
  const focused = $("stage").contains(document.activeElement);
  const next = remove(app.lineup, id);
  if (app.chosen === id) app.chosen = (next.items[at] ?? next.items.at(-1))?.id ?? null;
  setLineup(next);
  live(fill(t.removed, { name: label(id) }));
  if (focused) { if (app.chosen) stage.focus(app.chosen); else $("pick").focus(); }
}
function step(id, way, far) {
  const item = app.lineup.items.find((i) => i.id === id);
  if (item) setLineup(change(app.lineup, id, { move: item.move + way * Math.max(0.01, stage.seen() * (far ? 0.1 : 0.02)) }), { quick: true });
}
const fitView = () => Object.assign(app, { zoom: 0, centre: null });
const middleOf = (id) => { const i = draw().list.find((x) => x.id === id); return i ? i.x + i.width / 2 : null; };
function pan(by) {
  const { centre } = stage.draw({ state: app.lineup, chosen: app.chosen, zoom: app.zoom, centre: app.centre, lang: app.lang, t });
  app.centre = centre + by;
  draw();
}
/** Shows a line-up from elsewhere: a ready-made one, a link or the stored one. */
function openLineup(state) {
  app.lineup = state;
  app.chosen = state.items.find((i) => getAnimal(i.id))?.id ?? state.items[0]?.id ?? null;
  fitView();
}
function readLink() {
  const { state, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  const list = [];
  if (state && formatHash(state) !== formatHash(app.own)) {
    app.shared = true;
    openLineup(state);
    list.push(["noticeLink"]);
  } else if (app.shared || !app.lineup) {
    app.shared = false;
    openLineup(app.own);
  }
  if (invalid.length) list.push(["noticeBad", { list: invalid.join(", ") }]);
  notice = list;
  return true;
}
function leaveLink() {
  window.clearTimeout(hashTimer);
  app.shared = false;
  if (!plainTarget(window.location.hash)) window.history.replaceState(null, "", window.location.pathname + window.location.search);
}
const drawAll = () => { draw(); drawControls(); buildAbout(app.lineup, app.chosen, app.lang, t); drawNotice(); };

// --- Language ---------------------------------------------------------------------------------------------------
const know = makeKnow(random);
const games = makeGames(random, () => app.progress, (game, points) => {
  if (app.progress[game] === null || points > app.progress[game]) app.progress[game] = points;
  saveProgress();
});
const saveProgress = () => store.set(KEYS.progress, formatProgress(app.progress));

function applyLanguage() {
  t = UI[app.lang];
  document.documentElement.lang = app.lang;
  document.title = t.title;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === app.lang));
  live("");
  buildPickers(app.lang, t);
  buildFilters(t);
  buildGallery(app.lineup, app.lang, t);
  buildTime(app.moment, app.meet, app.lang, t);
  buildMap(app.place, app.lang, t);
  updateMap(app.place, app.lineup, app.lang, t);
  buildTree(app.tree, app.lineup, app.lang, t, ready ? null : new Set(["dinosaurs", "saurischia", "ornithischia"]));
  buildFacts(app.lang, t);
  know.render(app.lang, t);
  games.render(app.lang, t);
  buildQuiz(app.progress.answers, app.lang, t);
  buildNames(app.lang, t);
  buildGlossary($("glossary-search").value, app.lang, t);
  buildSources(t);
  drawAll();
}

// --- Events -------------------------------------------------------------------------------------------------------
const on = (id, type, action) => $(id).addEventListener(type, action);
for (const button of document.querySelectorAll("[data-ui-lang]")) button.addEventListener("click", () => {
  if (!UI_LANGS.includes(button.dataset.uiLang)) return;
  app.lang = button.dataset.uiLang;
  store.set(KEYS.lang, app.lang);
  applyLanguage();
});
on("notice-close", "click", () => showNotice());
on("notice-mine", "click", () => { leaveLink(); openLineup(app.own); notice = []; drawAll(); $("chosen").focus(); });
on("notice-keep", "click", () => { leaveLink(); save(); showNotice(["noticeKept"]); $("notice-close").focus(); });
on("add", "click", () => put($("pick").value));
on("ready", "change", () => {
  const id = $("ready").value;
  $("ready").value = "";
  if (!LINEUP_IDS.includes(id)) return;
  openLineup(lineupState(id, app.lineup));
  setLineup(app.lineup);
  live($("stage-summary").textContent);
});
on("chosen", "change", () => choose($("chosen").value));
on("left", "click", () => step(app.chosen, -1, false));
on("right", "click", () => step(app.chosen, 1, false));
on("turn", "click", () => { const i = app.lineup.items.find((x) => x.id === app.chosen); if (i) setLineup(change(app.lineup, i.id, { turned: !i.turned })); });
on("remove", "click", () => { if (app.chosen) { takeAway(app.chosen); if (!app.chosen) $("pick").focus(); } });
on("zoom", "input", () => {
  const wanted = Number($("zoom").value); // read first: drawing writes the slider
  if (app.centre === null && app.chosen) app.centre = middleOf(app.chosen);
  app.zoom = wanted;
  if (!app.zoom) app.centre = null;
  draw();
});
on("human", "input", () => setLineup(cleanState({ ...app.lineup, human: Number($("human").value) })));
on("fit", "click", () => { fitView(); draw(); });
on("near", "click", () => {
  const scene = draw();
  const item = scene.list.find((i) => i.id === app.chosen);
  if (!item) return;
  app.zoom = zoomOn(scene, item, ...stage.size());
  app.centre = item.x + item.width / 2;
  draw();
});
on("pan-left", "click", () => pan(-stage.seen() * 0.3));
on("pan-right", "click", () => pan(stage.seen() * 0.3));
on("sizes", "change", (event) => setLineup(cleanState({ ...app.lineup, size: event.target.value })));
on("feathers", "change", () => setLineup(cleanState({ ...app.lineup, feathers: $("feathers").checked })));
on("about", "change", (event) => { if (event.target.name === "view") setLineup(change(app.lineup, app.chosen, { old: event.target.value === "then" })); });
on("share", "click", async () => {
  const hash = formatHash(app.lineup);
  try {
    await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}${hash}`);
    showNotice(["noticeCopied"]);
  } catch {
    window.history.replaceState(null, "", hash);
    showNotice(["noticeCopyFailed"]);
  }
});
document.addEventListener("click", (event) => {
  const id = event.target.closest?.("[data-toggle]")?.dataset.toggle;
  if (id) { if (has(app.lineup, id)) takeAway(id); else put(id); }
});
for (const id of ["filter-group", "filter-period"]) on(id, "change", () => buildGallery(app.lineup, app.lang, t));
on("moment", "input", () => { app.moment = Number($("moment").value); updateMoment(app.moment, app.lang, t); });
["meet-a", "meet-b"].forEach((id, i) => on(id, "change", () => { app.meet[i] = $(id).value; updateMeet(app.meet, app.lang, t); }));
const openPlace = (id) => { app.place = id; updateMap(id, app.lineup, app.lang, t); };
on("place", "change", () => openPlace($("place").value));
on("world", "click", (event) => {
  const box = $("world").firstElementChild.getBoundingClientRect();
  const id = nearestPlace((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  if (id) openPlace(id);
});
on("tree-kind", "change", (event) => { app.tree = event.target.value; buildTree(app.tree, app.lineup, app.lang, t); });
on("tree-open", "click", () => setBranches(true));
on("tree-close", "click", () => setBranches(false));
on("quiz-list", "change", (event) => {
  app.progress.answers[event.target.name] = Number(event.target.value);
  saveProgress();
  answerQuestion(event.target.name, app.progress.answers, app.lang, t);
});
on("quiz-reset", "click", () => { app.progress = { ...app.progress, answers: emptyProgress().answers }; saveProgress(); buildQuiz(app.progress.answers, app.lang, t); });
on("glossary-search", "input", () => buildGlossary($("glossary-search").value, app.lang, t));
window.addEventListener("hashchange", () => { if (readLink()) drawAll(); });
window.addEventListener("pagehide", () => { if (hashTimer !== null && app.shared && !plainTarget(window.location.hash)) window.history.replaceState(null, "", formatHash(app.lineup)); });

// --- Start --------------------------------------------------------------------------------------------------------
if (!readLink()) openLineup(app.own);
if (storedLineup.status === "corrupt" || storedProgress.status === "corrupt") notice.push(["noticeCorrupt"]);
if (blocked) notice.push(["noticeStorage"]);
applyLanguage();
ready = true;
$("pick").value = "spinosaurus";
let width = window.innerWidth;
new ResizeObserver(() => {
  draw();
  if (window.innerWidth === width) return;
  width = window.innerWidth;
  updateMoment(app.moment, app.lang, t);
  updateMeet(app.meet, app.lang, t);
  know.resize();
}).observe($("stage"));
const target = plainTarget(window.location.hash);
if (target) document.getElementById(target)?.scrollIntoView();
document.documentElement.dataset.ready = "true";
