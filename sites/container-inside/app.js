// The page: wires the pure modules to the DOM and draws again after each choice. The only loop is the
// one for the limits, and it runs only while it is playing, on the screen and the page is visible.
import { build, edit, freshContext, moveLine, RECIPES } from "./build.js?v=c8717b70ed";
import { VIEW_OF, buildBuilder, drawCommands, updateBuilder } from "./builderview.js?v=c8717b70ed";
import { PARTS, checks, partText, script } from "./commands.js?v=c8717b70ed";
import { $, h, prose, shownText } from "./dom.js?v=c8717b70ed";
import { fill } from "./format.js?v=c8717b70ed";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=c8717b70ed";
import { buildBuild, buildOverlay, drawBuild, drawOverlay, options, secretState } from "./layersview.js?v=c8717b70ed";
import { begin, tick } from "./limits.js?v=c8717b70ed";
import { buildLimits, drawLimits, limitState } from "./limitsview.js?v=c8717b70ed";
import { MISSIONS, solvedBy } from "./missions.js?v=c8717b70ed";
import { FIREWALLS, FROM, PUBLISH } from "./net.js?v=c8717b70ed";
import { buildNet, drawNet } from "./netview.js?v=c8717b70ed";
import { doOp, makeLab } from "./overlaylab.js?v=c8717b70ed";
import { EXAMPLES, RISKS, buildRisks, drawMeasured, drawRun } from "./runview.js?v=c8717b70ed";
import { findings, parseLine, tally } from "./runline.js?v=c8717b70ed";
import { answerQuestion, buildGlossary, buildMissions, buildQuiz, buildSources, markSolved } from "./sections.js?v=c8717b70ed";
import { KEYS, emptyProgress, formatFlag, formatProgress, parseFlag, parseProgress } from "./storage.js?v=c8717b70ed";
import { defaultState, formatHash, parseHash } from "./urlstate.js?v=c8717b70ed";
import { ALL, DOCKER, NONE, VIEWS, WALLS, nextWall, setWall, takeover } from "./walls.js?v=c8717b70ed";

const TOAST_MS = 3500;
const STEP_MS = 200;
const HAND_RUNS = 34; // tests/hand-runs.json
const OVERLAY_COMMANDS = ["mkdir lower upper work merged", "echo color=red > lower/config", "mount -t overlay overlay -o lowerdir=lower,upperdir=upper,workdir=work merged", "echo size=9 >> merged/config", "cat upper/config lower/config", "rm merged/config", "ls -l upper", "umount merged"].join(" &&\n");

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
      return true;
    } catch {
      return false; // it stays in memory
    }
  },
};

const state = {
  ...defaultState(),
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  shortcuts: parseFlag(store.get(KEYS.shortcuts), true),
  progress: emptyProgress(),
  last: null, // the wall that was touched last
  byHand: false,
  lab: makeLab(), who: "a", overlay: { kind: "start" },
  lines: RECIPES.slow, context: freshContext(false), cache: new Set(), result: null, before: null,
  sim: null, playing: false,
  parsed: null, example: false, own: [], // own: lines of the reader that an example has taken the place of. In memory only.
};
let t = UI[state.lang];
let toastTimer = 0;
let warnedStorage = false;

// --- Messages -----------------------------------------------------------------------------------------

const say = (text) => {
  $("live").textContent = "";
  $("live").textContent = text;
};
let noticeKey = null;
function showNotice(key) {
  noticeKey = key;
  $("notice").hidden = !key;
  $("notice-text").textContent = key ? t[key] : "";
}
function toast(text) {
  $("toast").textContent = `✓ ${text}`;
  $("toast").hidden = false;
  say(text);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => ($("toast").hidden = true), TOAST_MS);
}
async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    showNotice("copyFailed");
  }
}
function save() {
  if (!store.set(KEYS.progress, formatProgress(state.progress)) && !warnedStorage) {
    warnedStorage = true;
    showNotice("storageOff");
  }
}

// --- Missions -----------------------------------------------------------------------------------------

/** what: the parts of the page that have just been used, so that nothing is ticked off by opening the page. */
function check(what) {
  for (const id of solvedBy(what)) {
    if (state.progress.solved.includes(id)) continue;
    state.progress.solved.push(id);
    markSolved(id, state.progress.solved, t);
    toast(fill(t.missionDone, { name: t.missions[id].name }));
    save();
  }
}

// --- Drawing ------------------------------------------------------------------------------------------

const net = () => ({ publish: state.publish, from: state.from, fw: state.fw, backend: state.backend });
const setup = () => ({ load: state.load, memory: state.memory, cpu: state.cpu, pids: state.pids });
function drawBuilder() {
  updateBuilder(state, t);
  drawCommands(state.walls, t);
}
const drawBuildPart = () => drawBuild({ recipe: state.lines, result: state.result }, state.lang, t);
const drawLimitPart = () => drawLimits(state.sim, state.lang, t);
function writeHash() {
  window.history.replaceState(null, "", `#${formatHash(state)}`);
}

function applyLanguage() {
  t = UI[state.lang];
  document.documentElement.lang = state.lang;
  document.title = t.title;
  for (const el of document.querySelectorAll("[data-i18n]")) el.replaceChildren(...prose(t[el.dataset.i18n]));
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", t[el.dataset.i18nLabel]);
  for (const el of document.querySelectorAll("[data-nav]")) el.textContent = t.nav[el.dataset.nav];
  for (const el of document.querySelectorAll("[data-ui-lang]")) el.setAttribute("aria-pressed", String(el.dataset.uiLang === state.lang));
  $("commands-intro").textContent = fill(t.commandsIntro, { n: HAND_RUNS });
  $("keys").replaceChildren(h("tbody", {}, ...t.keys.map(([key, text]) => h("tr", {}, h("th", { scope: "row" }, h("kbd", { text: key })), h("td", { text })))));
  $("net-facts").replaceChildren(...t.netFacts.map((text) => h("li", { text })));
  $("keep").replaceChildren(...t.keep.map((text) => h("li", { text })));
  $("leaks").replaceChildren(...t.leaks.map((text) => h("li", { text })));
  $("limit-facts").replaceChildren(...t.limitFacts.map((text) => h("li", { text })));
  $("net-note").textContent = fill(t.netNote, { n: PUBLISH.length * FROM.length * FIREWALLS.length });
  $("overlay-cmd").textContent = OVERLAY_COMMANDS;
  exampleChoices();
  if (noticeKey) showNotice(noticeKey);
  buildBuilder(t);
  buildOverlay(t);
  buildBuild({ recipeId: state.recipe, ignore: state.ignore }, t);
  buildNet(net(), t);
  buildLimits(setup(), state.lang, t);
  buildRisks(t);
  buildMissions(state.progress.solved, t);
  buildQuiz(state.progress.answers, state.lang, t);
  buildGlossary($("glossary-q").value, state.lang, t);
  buildSources(t);
  drawBuilder();
  drawOverlay(state.lab, state.overlay, state.who, t);
  drawBuildPart();
  drawNet(net(), t);
  drawLimitPart();
  showPlaying();
  drawRun(state.parsed, state.lang, t);
}

/** Takes over what the address says. */
function readHash() {
  const { state: next, invalid, plain } = parseHash(window.location.hash);
  if (invalid) showNotice("linkBroken");
  if (plain) {
    if (plain === "commands") $("commands").open = true;
    $(plain)?.scrollIntoView();
    return;
  }
  Object.assign(state, next, { byHand: false, last: null });
  takeRecipe(state.recipe);
  resetLimits();
}

// --- The builder --------------------------------------------------------------------------------------

function changeWalls(walls, { last = null, byHand = false, view = null } = {}) {
  Object.assign(state, { walls, last, byHand });
  if (view) state.view = view;
  drawBuilder();
  writeHash();
  check({ walls, byHand });
}
function toggleWall(id) {
  const on = !state.walls[id];
  const before = takeover(state.walls);
  changeWalls(setWall(state.walls, id, on), { last: id, byHand: true, view: VIEW_OF[id] });
  // The sentence about taking over the machine is said when it starts or stops being true.
  const news = takeover(state.walls) !== before ? ` ${shownText($("reach-over"))}` : "";
  say(`${fill(on ? t.wallUp : t.wallDown, { name: t.walls[id].short })} ${$("reach-count").textContent}.${news}`);
}
function preset(walls) {
  changeWalls(walls);
  say($("summary").textContent);
}
function putNext() {
  const id = nextWall(state.walls);
  if (id) toggleWall(id);
}
function setView(view) {
  state.view = view;
  drawBuilder();
  writeHash();
  say(shownText($("view-text")));
}

// --- Images -------------------------------------------------------------------------------------------

function overlayOp(op) {
  state.overlay = doOp(state.lab, state.who, op, $("file").value);
  drawOverlay(state.lab, state.overlay, state.who, t);
  check({ overlay: state.overlay.kind });
}
function takeRecipe(id) {
  Object.assign(state, { recipe: id, lines: RECIPES[id], result: null, before: null });
}
function doBuild() {
  const what = $("edit").value;
  if (state.context.ignore !== state.ignore) state.context = { ...state.context, ignore: state.ignore };
  state.context = edit(state.context, what);
  state.result = build(state.lines, state.context, state.cache);
  state.cache = state.result.cache;
  state.before = what;
  drawBuildPart();
  check({ build: state.result, before: state.before, leaks: secretState(state.result) });
}

// --- Limits -------------------------------------------------------------------------------------------

let onScreen = true;
let frame = 0;
let lastTime = null;
let rest = 0;
function resetLimits() {
  state.sim = begin(setup());
  setPlaying(false);
}
function stepLimits() {
  const before = limitState(state.sim);
  const next = tick(state.sim);
  if (next === state.sim) return setPlaying(false); // it has run as long as it can
  state.sim = next;
  drawLimitPart();
  const after = limitState(state.sim);
  if (after !== before) {
    say(shownText($("limit-state")));
    check({ limits: state.sim });
  }
  return state.sim.ended || state.sim.host === "down" ? setPlaying(false) : undefined;
}
function showPlaying() {
  $("play").classList.toggle("is-playing", state.playing);
  $("play-label").textContent = state.playing ? t.pause : t.play;
  document.documentElement.dataset.playing = String(state.playing);
}
function setPlaying(on) {
  state.playing = on;
  showPlaying();
  syncLoop();
}
const mayRun = () => state.playing && onScreen && !document.hidden;
function syncLoop() {
  const run = mayRun();
  if (run && !frame) {
    lastTime = null;
    frame = window.requestAnimationFrame(loop);
  } else if (!run && frame) {
    window.cancelAnimationFrame(frame);
    frame = 0;
  }
}
function loop(now) {
  frame = 0;
  if (!mayRun()) return; // asked again here: a frame that was already on its way must not keep the clock going
  rest += Math.min(STEP_MS, Math.max(0, now - (lastTime ?? now)));
  lastTime = now;
  frame = window.requestAnimationFrame(loop);
  if (rest >= STEP_MS) {
    rest -= STEP_MS;
    stepLimits();
  }
}

// --- The run line ---------------------------------------------------------------------------------------

const MOST_OWN = 9;
const isExample = (text) => Object.values(EXAMPLES).some((line) => line.trim() === text.trim());
/** The examples, and the reader's own lines that an example has taken the place of. */
function exampleChoices(chosen = "") {
  const own = state.own.map((line, i) => [`own-${i}`, state.own.length > 1 ? `${t.runOwn} ${i + 1}` : t.runOwn]);
  options($("run-example"), [["", "–"], ...own, ...Object.keys(EXAMPLES).map((id) => [id, t.runExamples[id]])], chosen);
  $("run-own").textContent = own.length ? t.runOwnKept : "";
}
/** Reads the line in the box. It is kept in memory only: no storage, no address. */
function explain() {
  const text = $("run-line").value;
  $("run-result").replaceChildren(); // an old answer must never stand beside a new line
  state.parsed = parseLine(text);
  state.example = isExample(text);
  drawRun(state.parsed, state.lang, t);
  // Read aloud: the sum, and everything the page did not understand.
  $("run-live").textContent = [...$("run-result").querySelectorAll(".run-sum, .verdict, .verdict p")].filter((el) => !el.querySelector("p")).map((el) => el.textContent).join(" ");
  if (!state.parsed.error && !state.parsed.unknown.length && !state.parsed.problems.length && state.parsed.image) check({ findings: findings(state.parsed), certain: tally(state.parsed).certain, example: state.example });
}

// --- Events -------------------------------------------------------------------------------------------

function listen() {
  const on = (id, type, handler) => $(id).addEventListener(type, handler);
  on("next", "click", putNext);
  on("preset-none", "click", () => preset(NONE));
  on("preset-docker", "click", () => preset(DOCKER));
  on("preset-all", "click", () => preset(ALL));
  on("walls", "click", (event) => {
    const id = event.target.closest("[data-wall]")?.dataset.wall;
    if (WALLS.includes(id)) toggleWall(id);
  });
  on("views", "click", (event) => {
    const id = event.target.closest("[data-view]")?.dataset.view;
    if (VIEWS.includes(id)) setView(id);
  });
  on("share", "click", () => {
    writeHash();
    copy(window.location.href, t.shareNote);
  });
  on("command-list", "click", (event) => {
    const part = event.target.closest("[data-part]")?.dataset.part;
    if (part === "checks") copy(partText(part, checks(state.walls)), t.copied);
    else if (PARTS.includes(part)) copy(partText(part, script(state.walls)[part]), t.copied);
  });
  on("notice-close", "click", () => {
    showNotice(null);
    $("sim").focus();
  });
  on("shortcuts", "change", () => {
    state.shortcuts = $("shortcuts").checked;
    store.set(KEYS.shortcuts, formatFlag(state.shortcuts));
  });
  for (const button of document.querySelectorAll("[data-ui-lang]")) {
    button.addEventListener("click", () => {
      if (!UI_LANGS.includes(button.dataset.uiLang) || button.dataset.uiLang === state.lang) return;
      state.lang = button.dataset.uiLang;
      store.set(KEYS.lang, state.lang);
      applyLanguage();
    });
  }

  on("who", "click", (event) => {
    const who = event.target.closest("[data-who]")?.dataset.who;
    if (who !== "a" && who !== "b") return;
    state.who = who;
    drawOverlay(state.lab, state.overlay, state.who, t);
  });
  for (const button of document.querySelectorAll("[data-op]")) button.addEventListener("click", () => overlayOp(button.dataset.op));
  on("ov-reset", "click", () => {
    Object.assign(state, { lab: makeLab(), overlay: { kind: "start" } });
    drawOverlay(state.lab, state.overlay, state.who, t);
  });
  on("recipe", "change", () => {
    takeRecipe($("recipe").value);
    drawBuildPart();
    writeHash();
  });
  on("ignore", "change", () => {
    state.ignore = $("ignore").checked;
    writeHash();
  });
  on("do-build", "click", doBuild);
  on("reset-cache", "click", () => {
    Object.assign(state, { cache: new Set(), result: null, before: null });
    drawBuildPart();
  });
  on("dockerfile", "click", (event) => {
    const move = event.target.closest("[data-move]")?.dataset.move;
    if (!move) return;
    const [index, by] = move.split(":").map(Number);
    Object.assign(state, { lines: moveLine(state.lines, index, by), result: null });
    drawBuildPart();
    // The line has moved: the focus follows it.
    const again = $("dockerfile").querySelector(`[data-move="${index + by}:${by}"]`);
    (again?.disabled ? $("dockerfile").querySelector(`[data-move="${index + by}:${-by}"]`) : again)?.focus();
  });

  for (const id of ["publish", "from", "fw", "backend"]) {
    on(id, "change", () => {
      state[id] = $(id).value;
      drawNet(net(), t);
      writeHash();
      check({ net: net() });
    });
  }
  for (const id of ["load", "memory", "cpu", "pids"]) {
    on(id, "change", () => {
      state[id] = id === "load" ? $(id).value : Number($(id).value);
      resetLimits();
      drawLimitPart();
      writeHash();
    });
  }
  on("play", "click", () => {
    if (!state.playing && (state.sim.ended || state.sim.host === "down")) resetLimits();
    setPlaying(!state.playing);
  });
  on("step", "click", () => {
    setPlaying(false);
    if (state.sim.ended) resetLimits();
    stepLimits();
  });
  on("limit-reset", "click", () => {
    resetLimits();
    drawLimitPart();
  });

  on("risk-list", "click", (event) => {
    const show = RISKS[event.target.closest("[data-risk]")?.dataset.risk];
    if (!show) return;
    changeWalls(show.walls, show);
    state.byHand = false;
    $("sim").scrollIntoView();
    $("sim").focus({ preventScroll: true });
  });
  on("measured", "change", () => drawMeasured(t));

  on("run-go", "click", explain);
  on("run-line", "keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      explain();
    }
  });
  on("run-clear", "click", () => {
    $("run-line").value = "";
    Object.assign(state, { parsed: null, example: false, own: [] });
    exampleChoices();
    drawRun(null, state.lang, t);
    $("run-line").focus();
  });
  on("run-example", "change", () => {
    const choice = $("run-example").value;
    const own = choice.startsWith("own-");
    const line = own ? state.own[Number(choice.slice(4))] : EXAMPLES[choice];
    if (!line) return;
    // Nothing that the reader has typed is thrown away: what stands in the box changes places with the choice.
    const typed = $("run-line").value;
    state.own = [...new Set([...state.own.filter((kept) => kept !== line), ...(typed.trim() && !isExample(typed) && typed !== line ? [typed] : [])])].slice(-MOST_OWN);
    $("run-line").value = line;
    exampleChoices(own ? "" : choice);
    explain();
  });

  on("mission-list", "click", (event) => {
    const mission = MISSIONS.find((m) => m.id === event.target.closest("[data-go]")?.dataset.go);
    if (!mission) return;
    const section = $(mission.go);
    section.tabIndex = -1;
    section.scrollIntoView();
    section.focus({ preventScroll: true });
  });
  on("quiz-list", "change", (event) => {
    const { name, value } = event.target;
    state.progress.answers[name] = Number(value);
    answerQuestion(name, state.progress.answers, state.lang, t);
    save();
  });
  on("quiz-reset", "click", () => {
    state.progress.answers = {};
    buildQuiz(state.progress.answers, state.lang, t);
    save();
  });
  on("glossary-q", "input", () => buildGlossary($("glossary-q").value, state.lang, t));

  document.addEventListener("keydown", (event) => {
    if (!state.shortcuts || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target.closest?.("input, textarea, select, [contenteditable]")) return;
    const key = event.key.toLowerCase();
    if (key === "n") putNext();
    else if (key === "0") preset(NONE);
    else if (key === "d") preset(DOCKER);
    else if (/^[1-8]$/.test(key)) setView(VIEWS[Number(key) - 1]);
    else return;
    event.preventDefault();
  });
  window.addEventListener("hashchange", () => {
    readHash();
    applyLanguage();
  });
  document.addEventListener("visibilitychange", syncLoop);
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      syncLoop();
    }).observe($("limits"));
  }
}

function start() {
  const saved = store.get(KEYS.progress);
  const { status, progress } = parseProgress(saved);
  state.progress = progress;
  if (status === "corrupt") {
    store.set(KEYS.backup, String(saved).slice(0, 20000));
    store.set(KEYS.progress, formatProgress(progress));
    showNotice("storageBroken");
  }
  $("shortcuts").checked = state.shortcuts;
  $("reduced-note").hidden = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  resetLimits();
  readHash();
  applyLanguage();
  if (parseHash(window.location.hash).plain) readHash(); // now the parts have their right height
  listen();
  document.documentElement.dataset.ready = "true";
}
start();
