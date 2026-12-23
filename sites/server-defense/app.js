// The page: wires the pure modules (sim, rules, lab, missions, urlstate, storage) to the DOM.
// One animation loop, running only while packets are sent, the page is visible and on the screen.
import { MAX_LIST, parseList } from "./addr.js?v=9f23131f69";
import { DEFAULT_SPEED, SPEEDS, advance, parseSpeed, travelTime } from "./clock.js?v=9f23131f69";
import { $, h } from "./dom.js?v=9f23131f69";
import { buildEditor, buildRules, changeRules, updateHits } from "./editor.js?v=9f23131f69";
import { TIMES, f2bTable, formatTime, jailLocal } from "./fail2ban.js?v=9f23131f69";
import { clock, fill, percent } from "./format.js?v=9f23131f69";
import { UI, UI_LANGS, pickUiLang } from "./i18n.js?v=9f23131f69";
import { act, chooseFile, makeLab } from "./lab.js?v=9f23131f69";
import { buildLab, updateLab } from "./labview.js?v=9f23131f69";
import { MISSIONS, solvedBy } from "./missions.js?v=9f23131f69";
import { tempLeft } from "./netfilter.js?v=9f23131f69";
import { addToken, buildStages, clearTokens, layoutPipe, markStages, moveTokens, tokenCount, updateStages } from "./pipeline.js?v=9f23131f69";
import { MAX_RULES, PRESETS, PRESET_IDS, makeRule, presetOf, rulesetLines } from "./rules.js?v=9f23131f69";
import { MAX_SEED, PROXY, SCENARIOS, isScenario } from "./scenarios.js?v=9f23131f69";
import { answerQuestion, buildChecklist, buildGlossary, buildMissions, buildQuiz, buildSources, markSolved } from "./sections.js?v=9f23131f69";
import { DEFAULT_F2B, IGNORABLE, STAGES, blockForNow, isDone, localJails, makeSim, nextPacket, runToEnd, setF2b, setRules, setWeb, shares } from "./sim.js?v=9f23131f69";
import { KEYS, emptyProgress, formatFlag, formatProgress, parseFlag, parseProgress } from "./storage.js?v=9f23131f69";
import { drawTimeline, eventTexts } from "./timeline.js?v=9f23131f69";
import { hitLines, scoreText, summaryText, traceNodes } from "./trace.js?v=9f23131f69";
import { MAX_RETRY, defaultState, formatHash, parseHash, plainTarget } from "./urlstate.js?v=9f23131f69";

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

const TEXT_INTERVAL_MS = 450; // the words and marks change at most this often while playing (no flicker)
const SLIDE_SPEED = 2; // up to this speed the marks follow the packet along the wires
const TOAST_MS = 6000;
const reducedQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

const state = {
  ...defaultState(),
  lang: pickUiLang(store.get(KEYS.lang), navigator.languages),
  speed: parseSpeed(store.get(KEYS.speed)) ?? DEFAULT_SPEED,
  shortcuts: parseFlag(store.get(KEYS.shortcuts), true),
  playing: false, // what the visitor wants; the loop also stops while the page is hidden or off screen
  stage: "input", // the stage that is explained
  editing: null, // the index of the rule in the form
  progress: emptyProgress(),
};
let t = UI[state.lang];
let sim = makeSim(state);
let lab = makeLab();
let frame = null;
let lastFrame = null;
let rest = 0;
let lastText = -Infinity;
let onScreen = true;
let tracing = true; // is the text about the latest packet up to date?
const unfolded = new Set(); // the stages whose list of rules that did not fit is open
let toastTimer = null;

const latest = () => sim.records.at(-1) ?? null;
const say = (text) => {
  $("live").textContent = text;
};
function showNotice(text) {
  $("notice-text").textContent = text;
  $("notice").hidden = false;
}
const setText = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};

// --- What follows the traffic ----------------------------------------------------------------------------------

function updateTrace() {
  const body = $("trace-body");
  // Read which lists are open from the page itself: the "toggle" event comes later, and the list may be replaced before it.
  for (const details of body.querySelectorAll("details")) {
    const { stage } = details.closest("[data-stage]").dataset;
    if (details.open) unfolded.add(stage);
    else unfolded.delete(stage);
  }
  body.replaceChildren(...traceNodes(latest(), sim, state.config, state.lang, t));
  for (const details of body.querySelectorAll("details")) {
    details.open = unfolded.has(details.closest("[data-stage]").dataset.stage);
  }
  $("block-now").disabled = !latest() || latest().event.kind === "nd";
}
function updateScore() {
  const { legit, hostile, spared } = shares(sim);
  setText("score-legit", percent(legit, state.lang));
  setText("score-hostile", percent(hostile, state.lang));
  setText("score-spared", percent(spared, state.lang));
}
/** The rule set as a file, with the line that decided about the latest packet marked. */
function updateNft() {
  const lines = rulesetLines(state.config, tempLeft(sim.kernel, sim.now));
  const text = lines.map((l) => l.text).join("\n");
  if ($("nft-text").textContent === text) return;
  $("nft-text").replaceChildren(...lines.map((l, i) => h("span", { text: l.text + (i < lines.length - 1 ? "\n" : ""), attrs: l.rule ? { "data-line": l.rule } : {} })));
}
/** Everything that depends on the packets so far. */
function updateTexts() {
  tracing = true;
  updateStages(sim, t);
  updateTrace();
  updateScore();
  updateNft();
  updateHits(sim.kernel, hitLines(latest()), t);
  drawTimeline($("timeline"), sim, t);
  $("events").replaceChildren(...eventTexts(sim.marks, t).map((text) => h("li", { text })));
  setText("f2b-text", f2bTable(localJails(sim)) || t.f2bTableEmpty);
  setText("clock", clock(sim.now));
  setText("summary", summaryText(sim, state.lang, t));
  $("sim").dataset.sent = String(sim.sent);
  $("sim").dataset.done = String(isDone(sim));
}
function updateStageInfo() {
  for (const id of STAGES) $(`stage-${id}`).setAttribute("aria-pressed", String(id === state.stage));
  $("stage-info").replaceChildren(h("strong", { text: `${t.stageNames[state.stage]}: ` }), t.stageText[state.stage]);
}
function updatePlayUi() {
  $("play-label").textContent = state.playing ? t.pause : t.play;
  $("play").classList.toggle("is-playing", state.playing);
  document.documentElement.dataset.playing = String(state.playing);
}

// --- What follows the settings -------------------------------------------------------------------------------------

const APACHE_PROXY = `RemoteIPHeader X-Forwarded-For\nRemoteIPInternalProxy ${PROXY}\n`;
const APACHE_DENY = '<LocationMatch "^/(wp-login\\.php|xmlrpc\\.php|\\.env|\\.git)">\n\tRequire all denied\n</LocationMatch>\n';

function updateRuleUi() {
  if (state.editing !== null && !state.config.rules[state.editing]) state.editing = null;
  buildRules(state.config, state.editing, t);
  if (state.editing === null) $("editor").hidden = true;
  $("early").checked = state.config.early;
  $("later").checked = state.config.later;
  $("admin-list").value = state.config.admin.join(", ");
  $("block-list").value = state.config.block.join(", ");
  for (const id of ["admin-list", "block-list"]) $(id).removeAttribute("aria-invalid");
  $("list-error").textContent = "";
  $("preset").value = presetOf(state.config) ?? "own";
}
function openEditor(index, focus = true) {
  state.editing = index;
  for (const row of document.querySelectorAll("[data-line^='input:']")) if (row.tagName === "TR") row.classList.toggle("editing", row.dataset.line === `input:${index}`);
  buildEditor(state.config.rules[index], index, t, (rule) => {
    const rules = [...state.config.rules];
    rules[index] = rule;
    changeConfig({ ...state.config, rules });
  });
  if (focus) $("editor-title").focus();
}
function updateF2bUi() {
  const { f2b, web } = state;
  $("jail-sshd").checked = f2b.sshd;
  $("jail-apache").checked = f2b.apache;
  $("increment").checked = f2b.increment;
  $("edge").checked = f2b.edge;
  for (const id of ["maxretry", "findtime", "bantime"]) $(id).value = String(f2b[id]);
  for (const id of Object.keys(IGNORABLE)) $(`ignore-${id}`).checked = f2b.ignore.includes(id);
  $("deny").checked = web.deny;
  $("remoteip").checked = web.remoteip;
  $("apache-text").textContent = [web.remoteip ? APACHE_PROXY : "", web.deny ? APACHE_DENY : ""].filter(Boolean).join("\n") || "–";
  $("jail-text").textContent = jailLocal({ config: { ...f2b, ignore: f2b.ignore.map((id) => IGNORABLE[id]) }, jails: { sshd: f2b.sshd, "apache-auth": f2b.apache }, edge: f2b.edge });
}

/** After a change of settings: a run that is over starts again, one that goes on gets them at once. */
function applyChange(change) {
  if (isDone(sim)) restart();
  else {
    change();
    checkMissions();
    updateTexts();
  }
  writeHash();
}
function changeConfig(config) {
  state.config = config;
  updateRuleUi();
  applyChange(() => setRules(sim, config));
}
function changeF2b(parts) {
  state.f2b = { ...state.f2b, ...parts };
  updateF2bUi();
  applyChange(() => setF2b(sim, state.f2b));
}
function changeWeb(parts) {
  state.web = { ...state.web, ...parts };
  updateF2bUi();
  applyChange(() => setWeb(sim, state.web));
}
function changeList(key, input) {
  const { ok, list, bad } = parseList(input.value);
  if (ok) {
    if (list.join() !== state.config[key].join()) changeConfig({ ...state.config, [key]: list });
    else updateRuleUi();
    return;
  }
  input.setAttribute("aria-invalid", "true");
  $("list-error").textContent = fill(t.badList, { bad: String(bad ?? `> ${MAX_LIST}`).slice(0, 60) });
}
/** Puts the source of the latest packet in a set with a timeout, and makes sure that a rule uses the set. */
function blockSource() {
  const ip = latest()?.event.src;
  if (!ip) return;
  const set = ip.includes(":") ? "temp6" : "temp4";
  let text = t.blocked;
  if (!state.config.rules.some((r) => r.src === set && r.verdict !== "none")) {
    if (state.config.rules.length >= MAX_RULES) {
      showNotice(fill(t.fullRules, { n: MAX_RULES }));
      return;
    }
    if (state.editing !== null) state.editing += 1;
    changeConfig({ ...state.config, rules: [makeRule({ src: set, counter: true, verdict: "drop" }), ...state.config.rules] });
    if (state.editing !== null) openEditor(state.editing, false);
    text = t.blockedRule;
  }
  blockForNow(sim, ip);
  updateTexts();
  toast(fill(text, { ip, set }));
}

// --- The address and missions -------------------------------------------------------------------------------------------

function writeHash() {
  const hash = formatHash(state);
  if (hash === window.location.hash) return;
  try {
    window.history.replaceState(null, "", hash || window.location.pathname + window.location.search);
  } catch {
    // Some embedded views refuse history changes; the page works without them.
  }
}
const saveProgress = () => store.set(KEYS.progress, formatProgress(state.progress));
function toast(text) {
  $("toast").textContent = `✓ ${text}`;
  $("toast").hidden = false;
  say(text);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => ($("toast").hidden = true), TOAST_MS);
}
function checkMissions() {
  for (const id of solvedBy({ sim, config: state.config, lab })) {
    if (state.progress.solved.includes(id)) continue;
    state.progress.solved = [...state.progress.solved, id];
    saveProgress();
    markSolved(id, state.progress.solved, t);
    toast(fill(t.solvedNow, { name: t.missions[id].name }));
  }
}

// --- Playing -----------------------------------------------------------------------------------------------------------------

const running = () => state.playing && onScreen && !document.hidden;
const slides = () => !reducedQuery?.matches;

function tick(now) {
  frame = null;
  if (!running()) return;
  const result = advance(rest, lastFrame === null ? 0 : now - lastFrame, state.speed);
  lastFrame = now;
  rest = result.rest;
  let record = null;
  for (let i = 0; i < result.count; i += 1) {
    record = nextPacket(sim);
    if (!record) break;
    if (slides()) addToken(record, now, travelTime(state.speed));
    tracing = false;
  }
  if (result.count) checkMissions();
  const follow = slides() && state.speed <= SLIDE_SPEED;
  const newest = moveTokens(now);
  if (!tracing && now - lastText >= Math.min(TEXT_INTERVAL_MS, 1000 / state.speed)) {
    lastText = now;
    updateTexts();
    if (!follow) markStages(latest());
  }
  if (follow && newest && tracing) markStages(newest.record, newest.count);
  if (isDone(sim) && (!tokenCount() || !slides())) {
    finish();
    return;
  }
  frame = window.requestAnimationFrame(tick);
}
/** Starts or stops the loop after a change of what it depends on. */
function syncLoop() {
  window.cancelAnimationFrame(frame);
  frame = null;
  lastFrame = null;
  if (running()) frame = window.requestAnimationFrame(tick);
  else {
    clearTokens();
    updateTexts();
    markStages(latest());
  }
}
function finish() {
  state.playing = false;
  updatePlayUi();
  syncLoop();
  say(`${fill(t.finished, { score: scoreText(sim, state.lang, t) })} ${t.finishedHint}`);
}
function setPlaying(on) {
  if (state.playing === on) return;
  if (on && isDone(sim)) restart();
  state.playing = on;
  if (on) rest = Math.max(rest, 900); // the first packet comes at once
  updatePlayUi();
  syncLoop();
  say(on ? t.playing : `${t.paused}. ${summaryText(sim, state.lang, t)}`);
}
function singleStep() {
  if (isDone(sim)) restart();
  state.playing = false;
  updatePlayUi();
  nextPacket(sim);
  checkMissions();
  syncLoop();
  say(summaryText(sim, state.lang, t));
}
function toEnd() {
  if (isDone(sim)) restart();
  runToEnd(sim);
  checkMissions();
  finish();
}
/** The same traffic from the start, with the settings as they are. */
function restart() {
  sim = makeSim(state);
  rest = 0;
  clearTokens();
  markStages(null);
  updateTexts();
}
/** Shows a state from the address or a mission. */
function openState(next) {
  Object.assign(state, next);
  state.editing = null;
  $("scenario").value = state.scenario;
  $("scenario-text").textContent = t.scenarios[state.scenario][1];
  updateRuleUi();
  updateF2bUi();
  restart();
  writeHash();
}
function changeTraffic(scenario, seed) {
  state.scenario = scenario;
  state.seed = seed;
  $("scenario-text").textContent = t.scenarios[scenario][1];
  restart();
  writeHash();
}

// --- Events ----------------------------------------------------------------------------------------------------------------------

function onKey(event) {
  if (!state.shortcuts || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("input, select, textarea")) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // Space on a button, link or summary activates it, and in a scroll area it scrolls, as everywhere else.
  if (key === " " && target?.closest("button, a[href], summary, [tabindex='0']")) return;
  const actions = { " ": () => setPlaying(!state.playing), ".": singleStep, e: toEnd, r: restart };
  if (!Object.hasOwn(actions, key)) return;
  event.preventDefault();
  actions[key]();
}
/** Runs action(element) for clicks on elements with the data attribute inside a container. */
const onClick = (id, name, action) =>
  $(id).addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest(`[data-${name}]`) : null;
    if (button) action(button);
  });

async function share() {
  writeHash();
  try {
    await navigator.clipboard.writeText(window.location.href);
    showNotice(t.shared);
  } catch {
    showNotice(t.shareFallback);
  }
}
async function copyText(button) {
  try {
    await navigator.clipboard.writeText($(button.dataset.copy).textContent);
    toast(t.copied);
  } catch {
    showNotice(t.copyFail);
  }
}
function openMission(id) {
  const { go } = MISSIONS.find((m) => m.id === id);
  if (go === "lab") {
    $("lab").scrollIntoView();
    $("lab-file").focus({ preventScroll: true });
    return;
  }
  setPlaying(false);
  openState({ ...defaultState(), scenario: go.scenario, config: PRESETS[go.preset], f2b: DEFAULT_F2B });
  $("sim").scrollIntoView();
  $("sim").focus({ preventScroll: true });
}

function wireSim() {
  $("play").addEventListener("click", () => setPlaying(!state.playing));
  $("step").addEventListener("click", singleStep);
  $("to-end").addEventListener("click", toEnd);
  $("reset").addEventListener("click", restart);
  $("speed").addEventListener("change", () => {
    state.speed = parseSpeed($("speed").value) ?? DEFAULT_SPEED;
    store.set(KEYS.speed, String(state.speed));
  });
  $("scenario").addEventListener("change", () => {
    if (isScenario($("scenario").value)) changeTraffic($("scenario").value, 1);
  });
  $("other-traffic").addEventListener("click", () => changeTraffic(state.scenario, (state.seed % MAX_SEED) + 1));
  $("preset").addEventListener("change", () => {
    const id = $("preset").value;
    if (!PRESET_IDS.includes(id)) return;
    state.editing = null;
    changeConfig(PRESETS[id]);
  });
  onClick("pipe", "stage", (button) => {
    state.stage = button.dataset.stage;
    updateStageInfo();
    say($("stage-info").textContent);
  });
  $("block-now").addEventListener("click", blockSource);
  $("share").addEventListener("click", share);
  $("notice-close").addEventListener("click", () => ($("notice").hidden = true));
  $("shortcuts").addEventListener("change", () => {
    state.shortcuts = $("shortcuts").checked;
    store.set(KEYS.shortcuts, formatFlag(state.shortcuts));
  });
  $("main").addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-copy]") : null;
    if (button) copyText(button);
  });
}
function wireSettings() {
  $("policy").addEventListener("change", () => changeConfig({ ...state.config, policy: $("policy").value === "accept" ? "accept" : "drop" }));
  $("add-rule").addEventListener("click", () => {
    const { rules, focus } = changeRules(state.config.rules, "add", null);
    state.editing = focus;
    changeConfig({ ...state.config, rules });
    openEditor(focus);
  });
  onClick("rule-table", "act", (button) => {
    const { act: what, rule } = button.dataset;
    const i = Number(rule);
    if (what === "edit") {
      openEditor(i);
      return;
    }
    const { rules, focus } = changeRules(state.config.rules, what, i);
    // The form follows the rule it belongs to.
    if (state.editing === i) state.editing = focus;
    else if (what === "remove" && state.editing > i) state.editing -= 1;
    else if (state.editing === focus) state.editing = i;
    changeConfig({ ...state.config, rules });
    if (state.editing !== null) openEditor(state.editing, false);
    const row = what === "remove" ? Math.min(i, rules.length - 1) : focus;
    const same = document.querySelector(`[data-act="${what}"][data-rule="${row}"]`);
    const next = same && !same.disabled ? same : document.querySelector(`[data-act="edit"][data-rule="${row}"]`);
    (next ?? $("add-rule")).focus();
  });
  $("early").addEventListener("change", () => changeConfig({ ...state.config, early: $("early").checked }));
  $("later").addEventListener("change", () => changeConfig({ ...state.config, later: $("later").checked }));
  for (const [id, key] of [["admin-list", "admin"], ["block-list", "block"]]) $(id).addEventListener("change", () => changeList(key, $(id)));

  for (const [id, key] of [["jail-sshd", "sshd"], ["jail-apache", "apache"], ["increment", "increment"], ["edge", "edge"]]) $(id).addEventListener("change", () => changeF2b({ [key]: $(id).checked }));
  for (const key of ["maxretry", "findtime", "bantime"]) $(key).addEventListener("change", () => changeF2b({ [key]: Number($(key).value) }));
  $("ignore").addEventListener("change", () => changeF2b({ ignore: Object.keys(IGNORABLE).filter((id) => $(`ignore-${id}`).checked) }));
  $("deny").addEventListener("change", () => changeWeb({ deny: $("deny").checked }));
  $("remoteip").addEventListener("change", () => changeWeb({ remoteip: $("remoteip").checked }));
}
function wireBelow() {
  onClick("lab", "lab", (button) => {
    act(lab, button.dataset.lab);
    updateLab(lab, t);
    checkMissions();
  });
  $("lab-file").addEventListener("change", () => {
    chooseFile(lab, $("lab-file").value);
    updateLab(lab, t);
  });
  $("lab-reset").addEventListener("click", () => {
    lab = makeLab(lab.file);
    updateLab(lab, t);
  });
  onClick("mission-list", "go", (button) => openMission(button.dataset.go));
  $("step-list").addEventListener("change", (event) => {
    const { value, checked } = event.target;
    state.progress.steps = checked ? [...state.progress.steps, value] : state.progress.steps.filter((id) => id !== value);
    saveProgress();
    $("check-score").textContent = fill(t.checkScore, { n: state.progress.steps.length, total: $("step-list").children.length });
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
}
function wire() {
  wireSim();
  wireSettings();
  wireBelow();
  for (const button of document.querySelectorAll("[data-ui-lang]")) {
    button.addEventListener("click", () => {
      if (!UI_LANGS.includes(button.dataset.uiLang) || button.dataset.uiLang === state.lang) return;
      state.lang = button.dataset.uiLang;
      store.set(KEYS.lang, state.lang);
      applyLanguage();
      markStages(latest());
    });
  }
  document.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", readHash);
  document.addEventListener("visibilitychange", syncLoop);
  reducedQuery?.addEventListener("change", () => {
    $("reduced-note").hidden = !reducedQuery.matches;
    if (reducedQuery.matches) setPlaying(false);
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
      layoutPipe();
      drawTimeline($("timeline"), sim, t);
    });
    observer.observe($("pipe"));
    observer.observe($("timeline"));
  }
}

function applyLanguage() {
  t = UI[state.lang];
  document.documentElement.lang = state.lang;
  document.title = t.title;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const button of document.querySelectorAll("[data-ui-lang]")) button.setAttribute("aria-pressed", String(button.dataset.uiLang === state.lang));
  const options = (id, list) => $(id).replaceChildren(...list.map(([value, text]) => h("option", { value: String(value), text: String(text) })));
  options("speed", SPEEDS.map((speed) => [speed, `${new Intl.NumberFormat(state.lang === "sv" ? "sv-SE" : "en-GB").format(speed)}×`]));
  $("speed").value = String(state.speed);
  options("scenario", SCENARIOS.map((id) => [id, t.scenarios[id][0]]));
  $("scenario").value = state.scenario;
  $("scenario-text").textContent = t.scenarios[state.scenario][1];
  options("preset", [...PRESET_IDS.map((id) => [id, t.presets[id]]), ["own", t.ownRules]]);
  $("preset").lastElementChild.disabled = true;
  options("maxretry", Array.from({ length: MAX_RETRY }, (_, i) => [i + 1, i + 1]));
  for (const id of ["findtime", "bantime"]) options(id, TIMES.map((s) => [s, formatTime(s)]));
  $("ignore").replaceChildren(...Object.entries(IGNORABLE).map(([id, ip]) => h("label", { class: "check" }, h("input", { type: "checkbox", id: `ignore-${id}` }), " ", h("span", { text: `${t.ignore[id]} (${ip})` }))));
  $("keys").replaceChildren(
    h("thead", {}, h("tr", {}, h("th", { text: t.key, attrs: { scope: "col" } }), h("th", { text: t.action, attrs: { scope: "col" } }))),
    h("tbody", {}, ...t.keys.map(([key, action]) => h("tr", {}, h("th", { attrs: { scope: "row" } }, h("kbd", { text: key })), h("td", { text: action })))),
  );
  buildStages(t, state.stage);
  updateStageInfo();
  layoutPipe();
  updateRuleUi();
  if (state.editing !== null) openEditor(state.editing, false);
  updateF2bUi();
  buildLab(lab, t);
  buildMissions(state.progress.solved, t);
  buildChecklist(state.progress.steps, state.lang, t);
  buildQuiz(state.progress.answers, state.lang, t);
  buildGlossary($("glossary-q").value, state.lang, t);
  buildSources(t);
  updateTexts();
  updatePlayUi();
}

/** Reads the address. Returns true when it held a state for the server. */
function readHash() {
  const { state: next, invalid, plain } = parseHash(window.location.hash);
  if (plain) return false;
  if (invalid.length) showNotice(fill(t.badHash, { list: invalid.join(", ") }));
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
  applyLanguage();
  if (status === "corrupt") showNotice(t.corrupt);
  readHash();
  wire();
  // A plain link such as #quiz: the sections were empty when the browser looked for it.
  const target = plainTarget(window.location.hash);
  if (target) document.getElementById(target)?.scrollIntoView();
  if (reducedQuery?.matches) $("reduced-note").hidden = false;
  else state.playing = true; // the traffic starts by itself, one packet a second
  updatePlayUi();
  syncLoop();
  document.documentElement.dataset.ready = "true";
}

init();
