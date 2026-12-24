// Puts the page together: language, tabs, the address, what is stored, and the missions.
import { $ } from './dom.js?v=e5c169374e';
import { VERSIONS } from './calendar.js?v=e5c169374e';
import { fill, pickUiLang } from './i18n.js?v=e5c169374e';
import { MISSIONS } from './learn.js?v=e5c169374e';
import { buildCommands, buildGlossary, buildMissions, buildQuiz, buildRest, answerQuestion } from './sections.js?v=e5c169374e';
import { emptyProgress, formatProgress, KEYS, openStore, parseOld, parseProgress, parseText } from './storage.js?v=e5c169374e';
import { options, page, setText, t } from './ui.js?v=e5c169374e';
import { DEFAULT_VERSION, formatHash, parseHash, plainTarget, TABS, TIMER_DEFAULTS } from './urlstate.js?v=e5c169374e';
import { drawHarden, hardenFacts, hardenState, labelHarden, setHarden, startHarden } from './view-harden.js?v=e5c169374e';
import { labelLimits, limitState, setLimit, startLimits } from './view-limits.js?v=e5c169374e';
import { drawOrder, labelOrder, orderFacts, orderState, pauseOrder, setScenario, startOrder } from './view-order.js?v=e5c169374e';
import { cronFacts, drawCron, drawTimers, labelTimers, setTimer, startTimers, timerFacts, timerFrom, timerState } from './view-timers.js?v=e5c169374e';
import { drawOld, drawUnit, keepOld, labelUnit, meetOthers, showExample, showText, startUnit, unitExample, unitFacts, unitTexts } from './view-unit.js?v=e5c169374e';
import { zoneKind } from './zone.js?v=e5c169374e';

const store = openStore();
const state = { tab: 'unit', progress: emptyProgress(), ready: false, loaded: new Set(), written: '', unsaved: false, stored: [] };
page.now = () => Date.now();

function notice(text) { setText($('notice-text'), text); $('notice').hidden = !text; }
page.say = (text) => { $('live').textContent = ''; $('live').textContent = text; };

// ---------- language ----------

function setLang(lang) {
  page.lang = lang;
  const words = t();
  document.documentElement.lang = lang;
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = words[node.dataset.i18n];
  for (const node of document.querySelectorAll('[data-i18n-label]')) node.setAttribute('aria-label', words[node.dataset.i18nLabel]);
  for (const button of document.querySelectorAll('[data-ui-lang]')) button.setAttribute('aria-pressed', String(button.dataset.uiLang === lang));
  for (const button of document.querySelectorAll('[data-tab]')) button.textContent = words.tabs[button.dataset.tab];
  options('version', VERSIONS.map((version) => [version, words.versions[version]]), page.version);
  state.loaded.clear();
  loadTab(state.tab);
  buildCommands();
  buildMissions(state.progress.solved);
  buildQuiz(state.progress.answers);
  buildGlossary();
  buildRest();
}

// ---------- tabs: a tool is drawn when it is opened, and again when the language or the version has changed ----------

const LABEL = { unit: labelUnit, harden: labelHarden, timers: labelTimers, order: labelOrder, limits: labelLimits };
function loadTab(tab) {
  if (state.loaded.has(tab)) return;
  state.loaded.add(tab);
  LABEL[tab]();
}
function openTab(tab, focus = false) {
  if (tab !== 'order') pauseOrder();
  state.tab = tab;
  for (const button of document.querySelectorAll('[data-tab]')) {
    const on = button.dataset.tab === tab;
    button.setAttribute('aria-selected', String(on));
    button.tabIndex = on ? 0 : -1;
    $(`panel-${button.dataset.tab}`).hidden = !on;
    if (on && focus) button.focus();
  }
  loadTab(tab);
}
function setVersion(version) {
  page.version = version;
  $('version').value = version;
  const draw = { unit: drawUnit, harden: drawHarden, timers: () => { drawTimers(); drawCron(); }, order: () => drawOrder({ editor: false }), limits: () => {} };
  const { tab } = state;
  if (!state.loaded.has(tab)) return;
  state.loaded = new Set([tab]);
  draw[tab]();
}

// ---------- address and storage ----------

const current = () => ({ tab: state.tab, version: page.version, example: unitExample(), ...hardenState(), timer: timerState(), zone: page.zone, scenario: orderState(), ...limitState() });
function facts() {
  return { unit: state.tab === 'unit' ? unitFacts() : null, harden: state.tab === 'harden' ? hardenFacts() : null, timer: state.tab === 'timers' ? timerFacts() : null, cron: state.tab === 'timers' ? cronFacts() : null, order: state.tab === 'order' ? orderFacts() : null };
}
function checkMissions() {
  const now = facts();
  const fresh = MISSIONS.filter(({ id, tab, done }) => tab === state.tab && !state.progress.solved.includes(id) && done(now));
  if (!fresh.length) return;
  state.progress.solved = MISSIONS.map(({ id }) => id).filter((id) => state.progress.solved.includes(id) || fresh.some((mission) => mission.id === id));
  store.set(KEYS.progress, formatProgress(state.progress));
  buildMissions(state.progress.solved);
  const text = fresh.map((mission) => fill(t().missionDone, { name: mission[page.lang][0] })).join(' ');
  notice(`✓ ${text}`);
}
/** Only what the reader has written is remembered. An example or a link never takes its place. */
function keepText() {
  if (!$('unit-keep').checked) return;
  // another tab may have stored a text since this one did. When this tab has none of its own, that one stays where it is
  const theirs = parseText(store.get(KEYS.text)), fresh = theirs.trim() !== '' && !state.stored.includes(theirs), leave = fresh && unitTexts().text === null;
  meetOthers([...parseOld(store.get(KEYS.old)), ...(leave ? [] : [theirs])], state.stored);
  const { text, old } = unitTexts();
  // the earlier texts first: the stored text may only go when it is safe among them
  let kept = true;
  if (old.length) kept = store.set(KEYS.old, JSON.stringify(old)); else store.remove(KEYS.old);
  if (text) kept = parseText(text) !== '' && store.set(KEYS.text, text) && kept; else if (kept && !leave) store.remove(KEYS.text);
  state.stored = [...old, ...(text ? [text] : [])];
  if (!kept && !state.unsaved) notice(t().notSaved);
  state.unsaved = !kept;
}
/**
 * Shows a text from the memory of the browser. The mark is taken away when the text is on the screen. If it is still there
 * the next time the page opens, the browser gave up on the text, so it is not shown again by itself.
 */
function careful(show) {
  store.set(KEYS.open, '1');
  show();
  window.requestAnimationFrame(() => window.setTimeout(() => store.remove(KEYS.open), 0));
}
/** Called after every change somebody makes. */
page.change = () => {
  if (!state.ready) return;
  const hash = formatHash(current());
  state.written = hash;
  window.history.replaceState(null, '', hash);
  if (state.tab === 'unit') keepText();
  checkMissions();
};

function useHash() {
  const { state: given, invalid, plain } = parseHash(window.location.hash);
  if (plain) {
    const id = plainTarget(window.location.hash);
    const target = id && document.getElementById(id);
    if (target) { target.scrollIntoView(); target.focus({ preventScroll: true }); }
    return;
  }
  if (invalid.length) notice(t().badHash);
  if (!given) return;
  if (given.version) setVersion(given.version);
  if (given.zone) { page.zone = given.zone; $('timer-zone').value = given.zone; }
  if (given.example) showExample(given.example);
  if (given.profile) setHarden({ profile: given.profile, choices: given.choices });
  if (given.timer) setTimer(given.timer);
  if (given.scenario) setScenario(given.scenario);
  if (given.limit) setLimit(given.limit, given.values);
  if (given.tab) { state.loaded.delete(given.tab); openTab(given.tab); }
}

async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); page.say(done); return true; } catch { notice(t().copyFailed); return false; }
}

function start() {
  const zone = (() => { try { return new Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'UTC'; } })();
  page.zone = zone && zoneKind(zone) !== 'none' ? zone : 'UTC';
  page.lang = pickUiLang(store.get(KEYS.lang), navigator.languages);
  const savedVersion = store.get(KEYS.version);
  page.version = VERSIONS.includes(savedVersion) ? savedVersion : DEFAULT_VERSION;
  const saved = store.get(KEYS.progress);
  const { status, progress } = parseProgress(saved);
  state.progress = progress;
  if (status === 'corrupt') { store.set(KEYS.backup, String(saved).slice(0, 10000)); store.set(KEYS.progress, formatProgress(progress)); }

  startUnit({ careful, openTimer: (unit, values, own) => { timerFrom(unit, values, own); openTab('timers', true); page.change(); } });
  startHarden();
  startTimers();
  startOrder();
  startLimits();
  $('command-unit').value = 'my-app.service';
  const kept = store.get(KEYS.keep) === '1';
  $('unit-keep').checked = kept;
  const own = kept ? parseText(store.get(KEYS.text)) : '', stopped = own !== '' && store.get(KEYS.open) !== null;
  if (kept) keepOld(parseOld(store.get(KEYS.old)));
  if (kept) state.stored = [...parseOld(store.get(KEYS.old)), ...(own ? [own] : [])];
  store.remove(KEYS.open);
  window.addEventListener('pagehide', () => store.remove(KEYS.open));
  if (stopped) keepOld([own]);
  if (own && !stopped) careful(() => showText(own)); else showExample('api');
  setTimer(TIMER_DEFAULTS);

  setLang(page.lang);
  openTab('unit');
  if (status === 'corrupt') notice(t().corrupt);
  if (stopped) { notice(t().setAside); keepText(); }
  useHash();
  state.ready = true;

  for (const button of document.querySelectorAll('[data-ui-lang]')) button.addEventListener('click', () => { store.set(KEYS.lang, button.dataset.uiLang); setLang(button.dataset.uiLang); });
  $('tabs').addEventListener('click', (event) => { const button = event.target.closest('[data-tab]'); if (button) { openTab(button.dataset.tab); page.change(); } });
  $('tabs').addEventListener('keydown', (event) => {
    const at = TABS.indexOf(state.tab);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    openTab(TABS[(next + TABS.length) % TABS.length], true);
    page.change();
  });
  $('version').addEventListener('change', (event) => { store.set(KEYS.version, event.target.value); setVersion(event.target.value); page.change(); });
  $('unit-keep').addEventListener('change', (event) => { store.set(KEYS.keep, event.target.checked ? '1' : '0'); if (!event.target.checked) { store.remove(KEYS.text); store.remove(KEYS.old); state.stored = []; } keepText(); drawOld(); });
  // the choice is the same in every open tab, or one of them would throw away what another is asked to remember
  window.addEventListener('storage', ({ key, newValue }) => { if (key === KEYS.keep) { $('unit-keep').checked = newValue === '1'; state.stored = []; drawOld(); } });
  $('notice-close').addEventListener('click', () => { notice(''); $('lab').focus(); });
  $('share').addEventListener('click', () => { const url = new URL(window.location.href); url.hash = formatHash(current()); copy(url.href, t().copied); });
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-copy]');
    if (!button || !await copy(button.dataset.copy, t().copied)) return;
    button.textContent = `✓ ${t().copied}`;
    window.setTimeout(() => { button.textContent = t().copy; }, 1500);
  });
  $('command-unit').addEventListener('input', buildCommands);
  $('command-group').addEventListener('change', buildCommands);
  $('mission-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-go]');
    if (!button) return;
    const mission = MISSIONS.find(({ id }) => id === button.dataset.go);
    if (mission.go && mission.tab === 'unit') showExample(mission.go);
    if (mission.go && mission.tab === 'harden') setHarden({ profile: mission.go, choices: {} });
    if (mission.go && mission.tab === 'order') setScenario(mission.go);
    openTab(mission.tab);
    page.change();
    $('lab').scrollIntoView();
    $(`tab-${mission.tab}`).focus({ preventScroll: true });
  });
  $('quiz-list').addEventListener('change', (event) => {
    const id = event.target.dataset.question;
    if (!id) return;
    state.progress.answers = { ...state.progress.answers, [id]: Number(event.target.value) };
    store.set(KEYS.progress, formatProgress(state.progress));
    answerQuestion(id, state.progress.answers);
  });
  $('quiz-reset').addEventListener('click', () => { state.progress.answers = {}; store.set(KEYS.progress, formatProgress(state.progress)); buildQuiz({}); });
  $('glossary-q').addEventListener('input', buildGlossary);
  window.addEventListener('hashchange', () => { if (window.location.hash !== state.written) useHash(); });
  document.documentElement.dataset.ready = 'true';
}
start();
