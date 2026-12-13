// DOM layer of the Mossbell prototype: device frame, screens, tokens panel.
// All user text is rendered with textContent; templates hold constant markup.
import {
  LIGHT_LABELS,
  NAV_PATTERNS,
  PRESETS,
  ROOMS,
  addPlant,
  clampWidth,
  comingUp,
  deletePlant,
  dueIn,
  dueLabel,
  dueToday,
  findPlant,
  fitScale,
  formatDate,
  frameSize,
  greeting,
  isTime,
  nextWatering,
  parsePlants,
  parseSettings,
  parseUi,
  samplePlants,
  searchPlants,
  serializePlants,
  summary,
  toISODate,
  updatePlant,
  validatePlantDraft,
  validateUserName,
  waterPlant,
  LIMITS,
} from "./state.js";
import { TOKENS, contrastRatio, contrastReport, cssVars, normalizeHex, rating } from "./tokens.js";

const NS = "sites.mobile-app-design";
const KEYS = Object.freeze({ plants: `${NS}.plants.v1`, settings: `${NS}.settings.v1`, ui: `${NS}.ui.v1` });
const TOAST_MS = 6000;
const TITLES = { today: "Today", plants: "Plants", detail: "Plants", add: "Add plant", edit: "Edit plant", settings: "Settings" };
const NAV_FOR = { today: "today", plants: "plants", detail: "plants", add: "add", edit: "plants", settings: "settings" };

const $ = (id) => document.getElementById(id);
const els = {
  notice: $("notice"),
  noticeText: $("notice-text"),
  stage: $("stage"),
  box: $("device-box"),
  device: $("device"),
  app: $("app"),
  nav: $("app-nav"),
  title: $("app-title"),
  back: $("app-back"),
  backLabel: $("app-back-label"),
  content: $("app-content"),
  toast: $("app-toast"),
  toastText: $("app-toast-text"),
  toastUndo: $("app-toast-undo"),
  width: $("frame-width"),
  widthOut: $("frame-width-out"),
  status: $("layout-status"),
  stageNote: $("stage-note"),
  themeBtn: $("proto-theme"),
  guidesBtn: $("proto-guides"),
  announcer: $("app-announcer"),
  picker: $("primary-picker"),
};

const state = {
  plants: [],
  settings: parseSettings(null),
  ui: parseUi(null),
  screen: "today",
  plantId: null,
  query: "",
  room: "all",
  primary: null,
  saveBlocked: false,
  undo: null,
  toastTimer: 0,
};

const today = () => toISODate(new Date());

// --- storage ----------------------------------------------------------------

function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function showNotice(text) {
  els.noticeText.textContent = text;
  els.notice.hidden = false;
}

function backup(key, raw) {
  const backupKey = `${key}.corrupt-${Date.now()}`;
  if (write(backupKey, raw)) return backupKey;
  return null;
}

function loadPlants() {
  const t = today();
  const raw = read(KEYS.plants);
  const parsed = parsePlants(raw, { today: t });
  if (parsed.plants === null) {
    state.plants = samplePlants(t);
    return;
  }
  if (parsed.error || parsed.dropped) {
    const saved = backup(KEYS.plants, raw);
    if (!saved) state.saveBlocked = true;
    const where = saved ? `A copy was kept under the key "${saved}".` : "It could not be backed up, so changes will not be saved during this visit.";
    if (parsed.error) {
      state.plants = samplePlants(t);
      showNotice(`Saved plants could not be read (${parsed.error}). ${where} Showing the sample plants instead.`);
    } else {
      state.plants = parsed.plants;
      const n = parsed.dropped;
      showNotice(`${n} saved ${n === 1 ? "plant was" : "plants were"} invalid and skipped. ${where}`);
    }
    return;
  }
  state.plants = parsed.plants;
}

function savePlants() {
  if (state.saveBlocked) return;
  if (!write(KEYS.plants, serializePlants(state.plants))) {
    showNotice("Could not save your plants: browser storage is full or blocked. Changes last until you leave the page.");
  }
}

function saveSettings() {
  write(KEYS.settings, JSON.stringify(state.settings));
}

function saveUi() {
  write(KEYS.ui, JSON.stringify(state.ui));
}

// --- small DOM helpers --------------------------------------------------------

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name) {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "app-icon");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const use = document.createElementNS(svgNS, "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}

function cloneTemplate(id) {
  return document.getElementById(id).content.firstElementChild.cloneNode(true);
}

function fillRooms(select) {
  for (const room of ROOMS) {
    const option = document.createElement("option");
    option.value = room;
    option.textContent = room;
    select.append(option);
  }
}

function announce(text) {
  els.announcer.textContent = "";
  // A fresh text node after clearing makes screen readers repeat identical messages.
  requestAnimationFrame(() => {
    els.announcer.textContent = text;
  });
}

// --- toast with undo ---------------------------------------------------------

function showToast(text, undo = null) {
  clearTimeout(state.toastTimer);
  state.undo = undo;
  els.toastText.textContent = text;
  els.toastUndo.hidden = !undo;
  els.toast.hidden = false;
  state.toastTimer = setTimeout(hideToast, TOAST_MS);
}

function hideToast() {
  clearTimeout(state.toastTimer);
  state.undo = null;
  els.toast.hidden = true;
}

function snapshotUndo(label, after = () => render()) {
  const before = state.plants;
  return () => {
    state.plants = before;
    savePlants();
    after();
    announce(`${label} undone`);
  };
}

// --- theme and tokens ------------------------------------------------------------

function applyTokens() {
  const vars = cssVars(state.ui.theme, { textSize: state.settings.textSize, overrides: { primary: state.primary } });
  for (const [name, value] of Object.entries(vars)) els.app.style.setProperty(name, value);
  els.app.dataset.theme = state.ui.theme;
  els.themeBtn.setAttribute("aria-pressed", String(state.ui.theme === "dark"));
  els.picker.value = vars["--mb-color-primary"];
  renderTokens();
}

function computedToken(name) {
  return getComputedStyle(els.app).getPropertyValue(name).trim();
}

function renderTokens() {
  $("tokens-theme").textContent = state.ui.theme;
  const colors = {};
  const swatches = [];
  for (const name of Object.keys(TOKENS.color.light)) {
    const value = computedToken(`--mb-color-${name}`);
    colors[name] = value;
    const li = el("li", "swatch");
    const chip = el("span", "swatch-chip");
    chip.style.setProperty("background-color", value);
    const text = el("span");
    text.append(el("code", "", `--mb-color-${name}`), el("span", "swatch-value", value));
    li.append(chip, text);
    swatches.push(li);
  }
  $("swatches").replaceChildren(...swatches);

  const row = (label, visual) => {
    const li = el("li", "token-row");
    li.append(el("span", "token-label", label), visual);
    return li;
  };

  $("type-scale").replaceChildren(
    ...Object.keys(TOKENS.type).map((name) => {
      const value = computedToken(`--mb-font-${name}`);
      const sample = el("span", "type-sample", "Water today");
      sample.style.setProperty("font-size", value);
      return row(`${name} · ${value}`, sample);
    }),
  );
  $("spacing").replaceChildren(
    ...Object.keys(TOKENS.space).map((name) => {
      const value = computedToken(`--mb-space-${name}`);
      const bar = el("span", "space-bar");
      bar.style.setProperty("width", value);
      return row(`space-${name} · ${value}`, bar);
    }),
  );
  $("radii").replaceChildren(
    ...Object.keys(TOKENS.radius).map((name) => {
      const value = computedToken(`--mb-radius-${name}`);
      const box = el("span", "radius-box");
      box.style.setProperty("border-radius", value);
      return row(`radius-${name} · ${value}`, box);
    }),
  );
  $("sizes").replaceChildren(
    ...Object.keys(TOKENS.size).map((name) => {
      const value = computedToken(`--mb-size-${name}`);
      const bar = el("span", "size-box");
      bar.style.setProperty("width", value);
      return row(`size-${name} · ${value}`, bar);
    }),
  );

  const rows = contrastReport(colors).map((r) => {
    const tr = document.createElement("tr");
    const fgCell = document.createElement("td");
    const sample = el("span", "pair-sample", "Aa");
    sample.style.setProperty("color", colors[r.fg]);
    sample.style.setProperty("background-color", colors[r.bg]);
    fgCell.append(sample, document.createTextNode(r.fg));
    const result = el("td", r.pass ? "" : "result-fail", r.pass ? `Pass (${r.rating})` : `Fail (${r.rating})`);
    tr.append(fgCell, el("td", "", r.bg), el("td", "", `${r.ratio.toFixed(2)}:1`), result);
    tr.dataset.pair = `${r.fg}/${r.bg}`;
    return tr;
  });
  $("contrast-body").replaceChildren(...rows);

  const onPrimary = contrastRatio(colors["on-primary"], colors.primary);
  const onSurface = contrastRatio(colors.primary, colors.surface);
  const custom = state.primary ? "Custom primary" : "Primary";
  let report = `${custom} ${colors.primary}: label text on it is ${colors["on-primary"]} (${onPrimary.toFixed(2)}:1, ${rating(onPrimary)}); as text on the surface it reaches ${onSurface.toFixed(2)}:1 (${rating(onSurface)}).`;
  if (onSurface < 4.5) report += " That is too low for text such as links and selected labels.";
  $("primary-report").textContent = report;
}

// --- device frame ---------------------------------------------------------------

function layoutFrame() {
  const { w, h, kind } = frameSize(state.ui.width);
  els.device.dataset.kind = kind;
  els.device.style.setProperty("--frame-w", `${w}px`);
  els.device.style.setProperty("--frame-h", `${h}px`);
  // Layout sizes are not affected by the scale transform.
  const outerW = els.device.offsetWidth;
  const outerH = els.device.offsetHeight;
  const styles = getComputedStyle(els.stage);
  const availW = els.stage.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
  const availH = Math.max(440, window.innerHeight - 40);
  const scale = fitScale(outerW, outerH, availW, availH);
  els.device.style.setProperty("--frame-scale", String(scale));
  els.box.style.setProperty("width", `${Math.floor(outerW * scale)}px`);
  els.box.style.setProperty("height", `${Math.floor(outerH * scale)}px`);

  els.width.value = String(w);
  els.widthOut.textContent = `${w} px`;
  const radio = document.querySelector(`input[name="device"][value="${kind}"]`);
  if (radio) radio.checked = true;
  els.status.textContent = `Layout: ${NAV_PATTERNS[kind]}, app ${w} px wide.`;
  els.stageNote.textContent = scale < 1 ? `Shown at ${Math.round(scale * 100)}% so the whole frame fits your screen.` : "Shown at actual size.";
}

function setWidth(width) {
  state.ui.width = clampWidth(width);
  layoutFrame();
}

// --- navigation -------------------------------------------------------------------

function navigate(screen, { plantId = null, focus = "heading" } = {}) {
  state.screen = screen;
  state.plantId = plantId;
  render({ focus });
}

function render({ focus = "none" } = {}) {
  const { screen } = state;
  els.app.dataset.screen = screen;
  els.title.textContent = screen === "edit" ? `Edit ${findPlant(state.plants, state.plantId)?.name ?? "plant"}` : TITLES[screen];
  for (const button of els.nav.querySelectorAll("[data-nav]")) {
    if (button.dataset.nav === NAV_FOR[screen]) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  els.back.hidden = !(screen === "detail" || screen === "edit");
  els.backLabel.textContent = screen === "edit" ? "Back to plant" : "Back to all plants";

  const renderers = { today: renderToday, plants: renderPlants, detail: renderPlants, add: renderForm, edit: renderForm, settings: renderSettings };
  renderers[screen]();
  els.content.scrollTop = 0;

  if (focus === "heading") {
    const target = screen === "detail" ? els.content.querySelector("#detail-name") : null;
    (target || els.title).focus({ preventScroll: true });
  }
}

// --- screens ---------------------------------------------------------------------

function taskRow(plant, t, { withWater }) {
  const li = el("li", "task");
  const open = el("button", "row-button");
  open.type = "button";
  open.dataset.open = plant.id;
  const avatar = el("span", "avatar");
  avatar.setAttribute("aria-hidden", "true");
  avatar.append(icon("plants"));
  const text = el("span", "row-text");
  const days = dueIn(plant, t);
  const meta = el("span", `row-meta${days < 0 ? " is-overdue" : ""}`, `${plant.room} · ${dueLabel(days)}`);
  text.append(el("span", "row-title", plant.name), meta);
  open.append(avatar, text);
  li.append(open);
  if (withWater) {
    const water = el("button", "btn btn-primary");
    water.type = "button";
    water.dataset.water = plant.id;
    water.append(icon("drop"), document.createTextNode("Water"), el("span", "visually-hidden", ` ${plant.name}`));
    li.append(water);
  }
  return li;
}

function renderToday() {
  const t = today();
  const node = cloneTemplate("tpl-today");
  node.querySelector("[data-greeting]").textContent = greeting(state.settings);
  const stats = summary(state.plants, t);
  node.querySelector('[data-stat="due"]').textContent = String(stats.due);
  node.querySelector('[data-stat="week"]').textContent = String(stats.week);
  node.querySelector('[data-stat="total"]').textContent = String(stats.total);
  const due = dueToday(state.plants, t);
  const soon = comingUp(state.plants, t);
  node.querySelector('[data-list="due"]').append(...due.map((p) => taskRow(p, t, { withWater: true })));
  node.querySelector('[data-list="soon"]').append(...soon.map((p) => taskRow(p, t, { withWater: false })));
  node.querySelector('[data-empty="due"]').hidden = due.length > 0;
  node.querySelector('[data-empty="soon"]').hidden = soon.length > 0;
  els.content.replaceChildren(node);
}

function renderPlantList(root = els.content) {
  const list = root.querySelector(".plant-list");
  if (!list) return;
  const t = today();
  const found = searchPlants(state.plants, state.query, state.room);
  const total = state.plants.length;
  const count = root.querySelector("[data-count]");
  if (!total) count.textContent = "No plants yet. Add your first one.";
  else if (found.length === total) count.textContent = `${total} ${total === 1 ? "plant" : "plants"}`;
  else count.textContent = `${found.length} of ${total} plants match`;
  list.replaceChildren(
    ...found.map((plant) => {
      const li = el("li");
      const button = el("button", "row-button");
      button.type = "button";
      button.dataset.open = plant.id;
      if (state.screen === "detail" && plant.id === state.plantId) button.setAttribute("aria-current", "true");
      const avatar = el("span", "avatar");
      avatar.setAttribute("aria-hidden", "true");
      avatar.append(icon("plants"));
      const days = dueIn(plant, t);
      const text = el("span", "row-text");
      text.append(
        el("span", "row-title", plant.name),
        el("span", `row-meta${days < 0 ? " is-overdue" : ""}`, `${plant.room} · ${dueLabel(days)}`),
      );
      const chevron = el("span", "row-chevron");
      chevron.append(icon("chevron"));
      button.append(avatar, text, chevron);
      li.append(button);
      return li;
    }),
  );
}

function renderDetail(pane) {
  const plant = findPlant(state.plants, state.plantId);
  if (!plant) {
    pane.replaceChildren(cloneTemplate("tpl-detail-empty"));
    return;
  }
  const t = today();
  const node = cloneTemplate("tpl-detail");
  const set = (sel, text) => {
    node.querySelector(sel).textContent = text;
  };
  set("[data-name]", plant.name);
  set("[data-species]", plant.species || "Species not set");
  const days = dueIn(plant, t);
  set("[data-due]", dueLabel(days));
  node.querySelector("[data-due]").classList.toggle("is-overdue", days < 0);
  set("[data-room]", plant.room);
  set("[data-every]", `${plant.everyDays} ${plant.everyDays === 1 ? "day" : "days"}`);
  set("[data-light]", LIGHT_LABELS[plant.light]);
  set("[data-last]", formatDate(plant.lastWatered));
  set("[data-next]", formatDate(nextWatering(plant)));
  const notes = node.querySelector("[data-notes]");
  notes.textContent = plant.notes;
  notes.hidden = !plant.notes;
  for (const button of node.querySelectorAll("[data-action]")) {
    const label = { water: "Water", edit: "Edit", delete: "Delete" }[button.dataset.action];
    button.setAttribute("aria-label", `${label} ${plant.name}`);
  }
  pane.replaceChildren(node);
}

function renderPlants() {
  if (state.screen === "detail" && !findPlant(state.plants, state.plantId)) {
    state.screen = "plants";
    state.plantId = null;
    els.app.dataset.screen = "plants";
    els.back.hidden = true;
  }
  const node = cloneTemplate("tpl-plants");
  const layout = node.querySelector(".plants-layout");
  layout.dataset.view = state.screen === "detail" ? "detail" : "list";
  const search = node.querySelector("[data-search]");
  const room = node.querySelector("[data-room]");
  fillRooms(room);
  search.value = state.query;
  room.value = ROOMS.includes(state.room) ? state.room : "all";
  search.addEventListener("input", () => {
    state.query = search.value.slice(0, 60);
    renderPlantList();
  });
  room.addEventListener("change", () => {
    state.room = ROOMS.includes(room.value) ? room.value : "all";
    renderPlantList();
  });
  renderPlantList(node);
  renderDetail(node.querySelector("[data-detail]"));
  els.content.replaceChildren(node);
}

function showFieldErrors(form, errors) {
  let first = null;
  for (const field of ["name", "species", "room", "everyDays", "lastWatered", "light", "notes"]) {
    const message = errors[field];
    const error = form.querySelector(`#f-${field}-error`);
    const controls = form.querySelectorAll(`[name="${field}"]`);
    error.textContent = message || "";
    error.hidden = !message;
    for (const control of controls) {
      if (message) control.setAttribute("aria-invalid", "true");
      else control.removeAttribute("aria-invalid");
    }
    if (message && !first) first = controls[0];
  }
  return first;
}

function renderForm() {
  const t = today();
  const editing = state.screen === "edit" ? findPlant(state.plants, state.plantId) : null;
  if (state.screen === "edit" && !editing) {
    navigate("plants", { focus: "heading" });
    return;
  }
  const node = cloneTemplate("tpl-form");
  const form = node.querySelector("form");
  fillRooms(form.elements.room);
  const values = editing || { name: "", species: "", room: "", everyDays: 7, light: "medium", lastWatered: t, notes: "" };
  form.elements.name.value = values.name;
  form.elements.species.value = values.species;
  form.elements.room.value = values.room;
  form.elements.everyDays.value = String(values.everyDays);
  form.elements.lastWatered.value = values.lastWatered;
  form.elements.lastWatered.max = t;
  form.elements.notes.value = values.notes;
  for (const radio of form.querySelectorAll('[name="light"]')) radio.checked = radio.value === values.light;
  const submit = form.querySelector("[data-submit]");
  submit.textContent = editing ? "Save changes" : "Save plant";

  const counter = form.querySelector("#f-notes-count");
  const updateCounter = () => {
    counter.textContent = `${form.elements.notes.value.length} / ${LIMITS.notes} characters`;
  };
  updateCounter();
  form.elements.notes.addEventListener("input", updateCounter);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const draft = {
      name: form.elements.name.value,
      species: form.elements.species.value,
      room: form.elements.room.value,
      everyDays: form.elements.everyDays.value,
      light: form.querySelector('[name="light"]:checked')?.value ?? "",
      lastWatered: form.elements.lastWatered.value,
      notes: form.elements.notes.value,
    };
    const checked = validatePlantDraft(draft, { today: today() });
    const summaryEl = form.querySelector("[data-summary]");
    if (!checked.ok) {
      const first = showFieldErrors(form, checked.errors);
      const n = Object.keys(checked.errors).length;
      summaryEl.textContent = `Please fix ${n} ${n === 1 ? "field" : "fields"} before saving.`;
      summaryEl.hidden = false;
      first?.focus();
      return;
    }
    showFieldErrors(form, {});
    summaryEl.hidden = true;
    const undo = snapshotUndo(editing ? "Edit" : "Add", () => navigate("plants", { focus: "none" }));
    try {
      if (editing) {
        state.plants = updatePlant(state.plants, editing.id, draft, { today: today() });
        savePlants();
        navigate("detail", { plantId: editing.id });
        showToast(`Saved changes to ${checked.value.name}.`, undo);
      } else {
        const result = addPlant(state.plants, draft, { today: today() });
        state.plants = result.plants;
        savePlants();
        navigate("detail", { plantId: result.plant.id });
        showToast(`Added ${result.plant.name}.`, undo);
      }
    } catch (error) {
      summaryEl.textContent = error.message;
      summaryEl.hidden = false;
    }
  });

  form.querySelector("[data-cancel]").addEventListener("click", () => {
    if (editing) navigate("detail", { plantId: editing.id });
    else navigate("plants");
  });

  els.content.replaceChildren(node);
}

function renderSettings() {
  const node = cloneTemplate("tpl-settings");
  const form = node.querySelector("form");
  form.addEventListener("submit", (event) => event.preventDefault());
  const name = node.querySelector("#s-name");
  const nameError = node.querySelector("#s-name-error");
  const reminders = node.querySelector("#s-reminders");
  const time = node.querySelector("#s-time");

  name.value = state.settings.userName;
  name.addEventListener("input", () => {
    const result = validateUserName(name.value);
    if (!result.ok) {
      name.setAttribute("aria-invalid", "true");
      nameError.textContent = result.error;
      nameError.hidden = false;
      return;
    }
    name.removeAttribute("aria-invalid");
    nameError.hidden = true;
    state.settings.userName = result.value;
    saveSettings();
  });

  for (const radio of node.querySelectorAll('[name="textSize"]')) {
    radio.checked = radio.value === state.settings.textSize;
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      state.settings.textSize = radio.value === "large" ? "large" : "default";
      saveSettings();
      applyTokens();
    });
  }

  const syncReminders = () => {
    reminders.setAttribute("aria-checked", String(state.settings.reminders));
    time.disabled = !state.settings.reminders;
  };
  time.value = state.settings.reminderTime;
  syncReminders();
  reminders.addEventListener("click", () => {
    state.settings.reminders = !state.settings.reminders;
    syncReminders();
    saveSettings();
  });
  time.addEventListener("change", () => {
    if (isTime(time.value)) {
      state.settings.reminderTime = time.value;
      saveSettings();
    } else {
      time.value = state.settings.reminderTime;
    }
  });

  node.querySelector("[data-reset]").addEventListener("click", () => {
    const undo = snapshotUndo("Reset");
    state.plants = samplePlants(today());
    savePlants();
    showToast("Sample plants restored.", undo);
  });

  els.content.replaceChildren(node);
}

// --- actions inside the app -----------------------------------------------------

function water(id) {
  const plant = findPlant(state.plants, id);
  if (!plant) return;
  const undo = snapshotUndo("Watering");
  const buttons = [...els.content.querySelectorAll("[data-water]")];
  const index = buttons.findIndex((b) => b.dataset.water === id);
  state.plants = waterPlant(state.plants, id, today());
  savePlants();
  render();
  showToast(`${plant.name} watered.`, undo);
  // Keep keyboard focus nearby after the row disappears.
  if (index >= 0) {
    const remaining = [...els.content.querySelectorAll("[data-water]")];
    (remaining[Math.min(index, remaining.length - 1)] || els.title).focus();
  } else {
    els.content.querySelector('[data-action="water"]')?.focus();
  }
}

function remove(id) {
  const plant = findPlant(state.plants, id);
  if (!plant) return;
  const undo = snapshotUndo("Delete", () => navigate("detail", { plantId: id }));
  state.plants = deletePlant(state.plants, id);
  savePlants();
  navigate("plants");
  showToast(`Deleted ${plant.name}.`, undo);
}

els.content.addEventListener("click", (event) => {
  const target = event.target.closest("button");
  if (!target || !els.content.contains(target)) return;
  if (target.dataset.water) water(target.dataset.water);
  else if (target.dataset.open) navigate("detail", { plantId: target.dataset.open });
  else if (target.dataset.action === "water") water(state.plantId);
  else if (target.dataset.action === "edit") navigate("edit", { plantId: state.plantId });
  else if (target.dataset.action === "delete") remove(state.plantId);
});

els.nav.addEventListener("click", (event) => {
  const button = event.target.closest("[data-nav]");
  if (!button) return;
  const screen = button.dataset.nav;
  navigate(screen, { focus: "none" });
  announce(`${TITLES[screen]} screen`);
});

els.back.addEventListener("click", () => {
  if (state.screen === "edit") navigate("detail", { plantId: state.plantId });
  else navigate("plants");
});

els.toastUndo.addEventListener("click", () => {
  const undo = state.undo;
  hideToast();
  if (undo) undo();
});

$("notice-close").addEventListener("click", () => {
  els.notice.hidden = true;
});

// --- page controls ----------------------------------------------------------------

for (const radio of document.querySelectorAll('input[name="device"]')) {
  radio.addEventListener("change", () => {
    if (!radio.checked || !(radio.value in PRESETS)) return;
    setWidth(PRESETS[radio.value]);
    saveUi();
  });
}

els.width.addEventListener("input", () => setWidth(els.width.value));
els.width.addEventListener("change", saveUi);

els.themeBtn.addEventListener("click", () => {
  state.ui.theme = state.ui.theme === "dark" ? "light" : "dark";
  applyTokens();
  saveUi();
});

function applyGuides() {
  els.app.classList.toggle("show-guides", state.ui.guides);
  els.guidesBtn.setAttribute("aria-pressed", String(state.ui.guides));
}

els.guidesBtn.addEventListener("click", () => {
  state.ui.guides = !state.ui.guides;
  applyGuides();
  saveUi();
});

els.picker.addEventListener("input", () => {
  const hex = normalizeHex(els.picker.value);
  if (!hex) return;
  state.primary = hex;
  applyTokens();
});

$("primary-reset").addEventListener("click", () => {
  state.primary = null;
  applyTokens();
});

// --- start -------------------------------------------------------------------------

loadPlants();
state.settings = parseSettings(read(KEYS.settings));
state.ui = parseUi(read(KEYS.ui));
applyTokens();
applyGuides();
layoutFrame();
render();

// Refit the frame when the stage gets narrower or wider. Work is deferred to
// the next frame so resizing the box never loops inside the observer.
let lastStageWidth = els.stage.clientWidth;
let refitQueued = false;
function queueRefit() {
  if (refitQueued) return;
  refitQueued = true;
  requestAnimationFrame(() => {
    refitQueued = false;
    layoutFrame();
  });
}
if ("ResizeObserver" in window) {
  new ResizeObserver(() => {
    if (els.stage.clientWidth === lastStageWidth) return;
    lastStageWidth = els.stage.clientWidth;
    queueRefit();
  }).observe(els.stage);
}
window.addEventListener("resize", queueRefit);
