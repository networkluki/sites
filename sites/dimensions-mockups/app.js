// DOM wiring for the review page: screen tabs, device and theme switches, annotations,
// the live token table, the contrast checker and the component sheets.

import { DEFAULT_VIEW, DEVICES, SCREENS, THEMES, TOKENS, VIEW_KEY, nextTabIndex, parseView, screenById, serializeView } from "./screens.js";
import { contrastRatio, formatRatio, parseColor, THRESHOLDS, toHex, verdict, wcagLevels } from "./contrast.js";
import { buildFigure, buildFlatland } from "./figures.js";

const $ = (id) => document.getElementById(id);
const stage = $("stage");
const tabs = [...document.querySelectorAll('#screen-tabs [role="tab"]')];
const annotationsToggle = $("annotations-toggle");
const FRAME_DEVICES = ["phone", "desktop"];
const DEVICE_NAMES = { phone: "Phone", desktop: "Desktop" };

// --- stored view --------------------------------------------------------------------

function loadView() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(VIEW_KEY);
  } catch {
    raw = null;
  }
  const { view } = parseView(raw);
  if (raw === null && window.matchMedia("(prefers-color-scheme: dark)").matches) view.theme = "dark";
  return view;
}

function saveView() {
  try {
    window.localStorage.setItem(VIEW_KEY, serializeView(state));
  } catch {
    // Storage can be full or blocked; the review still works for this visit.
  }
}

const state = loadView();

// --- building screens -----------------------------------------------------------------

function cloneTemplate(id) {
  const tpl = document.getElementById(id);
  return tpl ? tpl.content.cloneNode(true) : document.createDocumentFragment();
}

function setRangeFill(input) {
  const min = Number(input.min) || 0;
  const max = Number(input.max) || 100;
  const value = Number(input.value);
  const pct = max > min && Number.isFinite(value) ? ((value - min) / (max - min)) * 100 : 50;
  input.style.setProperty("--fill", `${Math.min(100, Math.max(0, pct))}%`);
}

function fillFigures(root) {
  for (const slot of root.querySelectorAll("[data-fig]")) {
    const kind = slot.dataset.fig;
    if (kind === "flatland") slot.append(buildFlatland());
    else if (/^[0-5]$/.test(kind)) slot.append(buildFigure(Number(kind)));
  }
  for (const input of root.querySelectorAll('input[type="range"]')) setRangeFill(input);
}

function buildScreen(id) {
  const frag = cloneTemplate(`tpl-${id}`);
  for (const slot of frag.querySelectorAll('[data-slot="status"]')) slot.replaceWith(cloneTemplate("tpl-statusbar"));
  for (const slot of frag.querySelectorAll('[data-slot="nav"]')) {
    const nav = cloneTemplate("tpl-nav");
    const active = slot.dataset.active;
    for (const item of nav.querySelectorAll(".m-nav-item")) {
      if (item.dataset.nav === active) {
        item.classList.add("is-active");
        item.setAttribute("aria-current", "page");
      }
    }
    slot.replaceWith(nav);
  }
  fillFigures(frag);
  return frag;
}

function renderPins(device, notes) {
  const layer = document.querySelector(`.screen[data-device="${device}"] .pins`);
  layer.replaceChildren();
  notes.forEach((note, i) => {
    const pin = document.createElement("span");
    pin.className = "pin";
    pin.dataset.note = String(i + 1);
    pin.textContent = String(i + 1);
    pin.style.setProperty("--x", String(note.x));
    pin.style.setProperty("--y", String(note.y));
    layer.append(pin);
  });
}

function renderNotes(device, notes) {
  const list = document.querySelector(`.note-list[data-device="${device}"]`);
  list.replaceChildren();
  notes.forEach((note, i) => {
    const li = document.createElement("li");
    li.className = "note";
    li.dataset.note = String(i + 1);
    const num = document.createElement("span");
    num.className = "note-num";
    num.setAttribute("aria-hidden", "true");
    num.textContent = String(i + 1);
    const body = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = note.title;
    const text = document.createElement("p");
    text.textContent = note.text;
    body.append(title, text);
    li.append(num, body);
    const highlight = (on) => {
      li.classList.toggle("is-active", on);
      document.querySelector(`.screen[data-device="${device}"] .pin[data-note="${i + 1}"]`)?.classList.toggle("is-active", on);
    };
    li.addEventListener("mouseenter", () => highlight(true));
    li.addEventListener("mouseleave", () => highlight(false));
    list.append(li);
  });
}

function renderScreen() {
  const screen = screenById(state.screen) ?? SCREENS[0];
  for (const device of FRAME_DEVICES) {
    const host = document.querySelector(`.screen[data-device="${device}"] .screen-content`);
    host.replaceChildren(buildScreen(screen.id));
    const notes = screen.notes[device] ?? [];
    renderPins(device, notes);
    renderNotes(device, notes);
    $(`${device}-figure`).setAttribute("aria-label", `${DEVICE_NAMES[device]} mockup of the ${screen.label} screen`);
    $(`${device}-notes-title`).textContent = `${DEVICE_NAMES[device]} notes · ${screen.label}`;
  }
  stage.dataset.screen = screen.id;
  $("screen-title").textContent = screen.label;
  $("screen-goal").textContent = screen.goal;
  const live = $("screen-live");
  live.hidden = !screen.live;
  if (screen.live) $("screen-live-link").href = screen.live;
}

// --- view controls ------------------------------------------------------------------

function selectScreen(requested, { focus = false } = {}) {
  const id = screenById(requested) ? requested : DEFAULT_VIEW.screen;
  state.screen = id;
  for (const tab of tabs) {
    const selected = tab.dataset.screen === id;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected) {
      stage.setAttribute("aria-labelledby", tab.id);
      if (focus) tab.focus();
    }
  }
  renderScreen();
  saveView();
}

function applyDevice() {
  stage.dataset.device = state.device;
  for (const input of document.querySelectorAll('input[name="device"]')) input.checked = input.value === state.device;
}

function applyTheme() {
  stage.dataset.mockTheme = state.theme;
  for (const el of document.querySelectorAll(".screen, #type-scale, #space-scale")) {
    el.classList.toggle("theme-light", state.theme === "light");
    el.classList.toggle("theme-dark", state.theme === "dark");
  }
  for (const input of document.querySelectorAll('input[name="theme"]')) input.checked = input.value === state.theme;
}

function applyAnnotations() {
  stage.dataset.annotations = state.annotations ? "on" : "off";
  annotationsToggle.setAttribute("aria-pressed", String(state.annotations));
}

// --- colour tokens ------------------------------------------------------------------

function readToken(probe, token) {
  const span = probe.firstElementChild;
  span.style.setProperty("color", `var(${token})`);
  const rgb = parseColor(getComputedStyle(span).color);
  span.style.removeProperty("color");
  return rgb;
}

function ratioCell(fg, bg, use) {
  const td = document.createElement("td");
  const ratio = fg && bg ? contrastRatio(fg, bg) : null;
  const value = document.createElement("span");
  value.className = "ratio";
  value.textContent = formatRatio(ratio);
  const badge = document.createElement("span");
  if (ratio === null) {
    badge.className = "badge-fail";
    badge.textContent = "Not computed";
  } else {
    const v = verdict(ratio, use);
    badge.className = use === "decorative" ? "badge-info" : v.pass ? "badge-pass" : "badge-fail";
    badge.textContent = v.label;
  }
  td.append(value, badge);
  return { td, pass: ratio !== null && verdict(ratio, use).pass, checked: use !== "decorative" };
}

function swatchCell(rgb) {
  const td = document.createElement("td");
  const wrap = document.createElement("span");
  wrap.className = "swatch-cell";
  const swatch = document.createElement("span");
  swatch.className = "swatch";
  if (rgb) swatch.style.setProperty("background-color", toHex(rgb));
  const code = document.createElement("code");
  code.textContent = rgb ? toHex(rgb) : "–";
  wrap.append(swatch, code);
  td.append(wrap);
  return td;
}

function buildTokenTable() {
  const probes = { light: $("probe-light"), dark: $("probe-dark") };
  const body = $("token-table").tBodies[0];
  body.replaceChildren();
  let checked = 0;
  let failed = 0;
  const BACKGROUNDS = { "--c-bg": "Background", "--c-surface": "Surface", "--c-canvas": "Canvas" };
  const nameOf = (token) => BACKGROUNDS[token] ?? TOKENS.find((t) => t.token === token)?.name ?? token;
  for (const t of TOKENS) {
    const tr = document.createElement("tr");
    tr.dataset.token = t.token;
    const head = document.createElement("th");
    head.scope = "row";
    const name = document.createElement("span");
    name.className = "token-name";
    name.textContent = t.name;
    const code = document.createElement("code");
    code.textContent = t.token;
    const usage = document.createElement("span");
    usage.className = "token-usage";
    usage.textContent = t.usage;
    head.append(name, code, usage);
    const light = readToken(probes.light, t.token);
    const dark = readToken(probes.dark, t.token);
    const lightBg = readToken(probes.light, t.on);
    const darkBg = readToken(probes.dark, t.on);
    const on = document.createElement("td");
    on.textContent = nameOf(t.on);
    const lightRatio = ratioCell(light, lightBg, t.use);
    const darkRatio = ratioCell(dark, darkBg, t.use);
    lightRatio.td.dataset.theme = "light";
    darkRatio.td.dataset.theme = "dark";
    for (const r of [lightRatio, darkRatio]) {
      if (!r.checked) continue;
      checked += 1;
      if (!r.pass) failed += 1;
    }
    tr.append(head, swatchCell(light), swatchCell(dark), on, lightRatio.td, darkRatio.td);
    body.append(tr);
  }
  const summary = $("token-summary");
  summary.textContent = failed
    ? `${failed} of ${checked} checked pairs fail their threshold.`
    : `All ${checked} checked pairs meet their threshold in both themes.`;
}

// --- contrast checker ---------------------------------------------------------------

const checker = {
  fgText: $("fg-text"),
  bgText: $("bg-text"),
  fgPicker: $("fg-picker"),
  bgPicker: $("bg-picker"),
  result: $("checker-result"),
  ratio: $("checker-ratio"),
  sample: $("checker-sample"),
  levels: $("checker-levels"),
  error: $("checker-error"),
};

const LEVELS = [
  ["aaNormal", `AA text (${THRESHOLDS.aaNormal}:1)`],
  ["aaLarge", `AA large text (${THRESHOLDS.aaLarge}:1)`],
  ["aaaNormal", `AAA text (${THRESHOLDS.aaaNormal}:1)`],
  ["aaaLarge", `AAA large text (${THRESHOLDS.aaaLarge}:1)`],
  ["nonText", `UI and graphics (${THRESHOLDS.nonText}:1)`],
];

function updateChecker() {
  const fg = parseColor(checker.fgText.value);
  const bg = parseColor(checker.bgText.value);
  checker.fgText.setAttribute("aria-invalid", String(!fg));
  checker.bgText.setAttribute("aria-invalid", String(!bg));
  if (!fg || !bg) {
    const which = !fg && !bg ? "Both colours are" : !fg ? "The text colour is" : "The background colour is";
    checker.error.textContent = `${which} not valid. Use #rgb, #rrggbb or rgb(r, g, b).`;
    checker.error.hidden = false;
    checker.result.classList.add("is-invalid");
    checker.ratio.textContent = "–";
    checker.levels.replaceChildren();
    return;
  }
  checker.error.hidden = true;
  checker.result.classList.remove("is-invalid");
  checker.fgPicker.value = toHex(fg);
  checker.bgPicker.value = toHex(bg);
  const ratio = contrastRatio(fg, bg);
  checker.ratio.textContent = formatRatio(ratio);
  checker.sample.style.setProperty("color", toHex(fg));
  checker.sample.style.setProperty("background-color", toHex(bg));
  const levels = wcagLevels(ratio);
  checker.levels.replaceChildren(
    ...LEVELS.map(([key, label]) => {
      const li = document.createElement("li");
      li.className = levels[key] ? "pass" : "fail";
      li.dataset.level = key;
      li.textContent = `${levels[key] ? "Pass" : "Fail"}: ${label}`;
      return li;
    }),
  );
}

function initChecker() {
  for (const [text, picker] of [
    [checker.fgText, checker.fgPicker],
    [checker.bgText, checker.bgPicker],
  ]) {
    text.addEventListener("input", updateChecker);
    picker.addEventListener("input", () => {
      text.value = picker.value;
      updateChecker();
    });
  }
  $("swap-colors").addEventListener("click", () => {
    [checker.fgText.value, checker.bgText.value] = [checker.bgText.value, checker.fgText.value];
    updateChecker();
  });
  $("checker").addEventListener("submit", (e) => e.preventDefault());
  updateChecker();
}

// --- type, spacing and components -------------------------------------------------

function describeScales() {
  for (const li of document.querySelectorAll("#type-scale li")) {
    const sample = li.querySelector(".type-sample");
    const px = parseFloat(getComputedStyle(sample).fontSize);
    li.querySelector(".type-meta").textContent = `${li.dataset.token} · ${Math.round(px)} px · ${(px / 16).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")} rem`;
  }
  for (const li of document.querySelectorAll("#space-scale li")) {
    const bar = li.querySelector(".space-bar");
    const px = bar.getBoundingClientRect().width;
    li.querySelector(".space-meta").textContent = `${li.dataset.token} · ${Math.round(px)} px`;
  }
}

function buildComponentSheets() {
  for (const id of ["components-light", "components-dark"]) {
    const panel = $(id);
    const frag = cloneTemplate("tpl-components");
    for (const section of frag.querySelectorAll(".spec")) section.tabIndex = 0; // may scroll sideways on phones
    for (const input of frag.querySelectorAll('input[type="range"]')) setRangeFill(input);
    panel.append(frag);
  }
}

// --- events -------------------------------------------------------------------------

function init() {
  for (const tab of tabs) {
    tab.addEventListener("click", () => selectScreen(tab.dataset.screen));
    tab.addEventListener("keydown", (event) => {
      const index = tabs.indexOf(tab);
      const next = nextTabIndex(index, event.key, tabs.length);
      if (next === index && !["Home", "End"].includes(event.key)) return;
      event.preventDefault();
      selectScreen(tabs[next].dataset.screen, { focus: true });
    });
  }
  for (const input of document.querySelectorAll('input[name="device"]')) {
    input.addEventListener("change", () => {
      if (!DEVICES.includes(input.value)) return;
      state.device = input.value;
      applyDevice();
      saveView();
    });
  }
  for (const input of document.querySelectorAll('input[name="theme"]')) {
    input.addEventListener("change", () => {
      if (!THEMES.includes(input.value)) return;
      state.theme = input.value;
      applyTheme();
      saveView();
    });
  }
  annotationsToggle.addEventListener("click", () => {
    state.annotations = !state.annotations;
    applyAnnotations();
    saveView();
  });

  applyDevice();
  applyTheme();
  applyAnnotations();
  selectScreen(state.screen);
  buildTokenTable();
  initChecker();
  buildComponentSheets();
  describeScales();
  stage.dataset.ready = "true";
}

init();
