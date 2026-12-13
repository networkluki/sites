// Entry point for "3D printing meets AI": language handling, static texts and the views.
// Pure logic lives in printer.js, topology.js, detector.js, controller.js, optimiser.js,
// text3d.js, lab.js, combos.js, prompts.js, showcase.js, format.js and i18n.js.
import { LANGS, UI, pickLang } from "./i18n.js";
import { TEXT } from "./content.js";
import { NS, el, storageGet, storageSet } from "./dom.js";
import { initPrinter } from "./view-printer.js";
import { initStatic } from "./view-static.js";
import { initTopology } from "./view-topology.js";
import { initDetector } from "./view-detector.js";
import { initControl } from "./view-control.js";
import { initOptimiser } from "./view-optimiser.js";
import { initText3d } from "./view-text3d.js";
import { initLab } from "./view-lab.js";
import { initCombos } from "./view-combos.js";
import { initPrompts } from "./view-prompts.js";

const KEY_LANG = `${NS}.lang`;

const app = {
  current: pickLang(storageGet(KEY_LANG), navigator.languages ?? [navigator.language]),
  lang() {
    return this.current;
  },
  ui() {
    return UI[this.current];
  },
  text(key) {
    return TEXT[key]?.[this.current] ?? [];
  },
};

/** Look up a dotted key such as "objects.cube" in the UI strings; only strings are used. */
function lookup(path) {
  let node = app.ui();
  for (const part of String(path).split(".")) node = node && typeof node === "object" ? node[part] : undefined;
  return typeof node === "string" ? node : null;
}

function renderTexts() {
  document.documentElement.lang = app.lang();
  document.title = app.ui().docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const text = lookup(node.dataset.i18n);
    if (text !== null) node.textContent = text;
  }
  for (const node of document.querySelectorAll("[data-i18n-label]")) {
    const text = lookup(node.dataset.i18nLabel);
    if (text !== null) node.setAttribute("aria-label", text);
  }
  for (const node of document.querySelectorAll("[data-text]")) {
    node.replaceChildren(...app.text(node.dataset.text).map((p) => el("p", { text: p })));
  }
  for (const button of document.querySelectorAll("[data-lang]")) {
    button.setAttribute("aria-pressed", String(button.dataset.lang === app.lang()));
  }
}

const views = [];
function setLang(lang) {
  if (!LANGS.includes(lang)) return;
  app.current = lang;
  renderTexts();
  for (const view of views) view.setLang();
}

views.push(initPrinter(app), initStatic(app), initTopology(app), initDetector(app), initControl(app), initOptimiser(app), initText3d(app), initLab(app));
app.combos = initCombos(app);
app.prompts = initPrompts(app);
views.push(app.combos, app.prompts);

for (const button of document.querySelectorAll("[data-lang]")) {
  button.addEventListener("click", () => {
    const lang = button.dataset.lang;
    storageSet(KEY_LANG, lang);
    setLang(lang);
  });
}

setLang(app.current);
