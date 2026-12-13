// Entry point: wires the sections of the page together.

import { CHECKS } from "./checks.js";
import { LAYERS } from "./content.js";
import { loadManifest } from "./net.js";
import { initDiagram } from "./ui-diagram.js";
import { initSelfTest } from "./ui-selftest.js";
import { initSites } from "./ui-sites.js";
import { initTesting } from "./ui-testing.js";

const THEME_KEY = "sites.github-test-page.theme";
const THEMES = ["auto", "light", "dark"];

const pageUrl = new URL(window.location.href);
const manifestUrl = new URL("../manifest.json", pageUrl).href;
const rootUrl = new URL("../../", pageUrl).href;

function readTheme() {
  try {
    const value = window.localStorage.getItem(THEME_KEY);
    return THEMES.includes(value) ? value : "auto";
  } catch {
    return "auto";
  }
}

function saveTheme(value) {
  try {
    if (value === "auto") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, value);
  } catch {
    // Storage may be disabled; the choice then lasts for this page view.
  }
}

function applyTheme(value) {
  if (value === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = value;
}

function initTheme() {
  const fieldset = document.getElementById("theme");
  const theme = readTheme();
  applyTheme(theme);
  const input = fieldset.querySelector(`input[value="${theme}"]`);
  if (input) input.checked = true;
  fieldset.addEventListener("change", (event) => {
    const value = THEMES.includes(event.target.value) ? event.target.value : "auto";
    applyTheme(value);
    saveTheme(value);
  });
}

function main() {
  initTheme();
  initDiagram();
  initTesting();
  document.getElementById("stat-layers").textContent = String(LAYERS.length);
  document.getElementById("stat-checks").textContent = String(CHECKS.length);

  const sites = initSites({
    load: () => loadManifest(manifestUrl),
    rootUrl,
    onLoaded: (result) => {
      document.getElementById("stat-sites").textContent = result.ok ? String(result.sites.length) : "–";
    },
  });
  sites.refresh();
  initSelfTest({ manifestUrl, rootUrl, dashboardUrl: rootUrl });
}

main();
