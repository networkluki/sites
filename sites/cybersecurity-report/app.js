// Report page: colour-scheme switch, table of contents with scroll-spy, and charts
// loaded from data.json (validated before use).

import { validateReportData } from "./chart-scale.js";

const KEY_THEME = "sites.cybersecurity-report.theme";
const THEMES = ["auto", "light", "dark"];

// --- colour scheme -------------------------------------------------------------------

const themeSelect = document.getElementById("theme");

function readTheme() {
  try {
    const value = localStorage.getItem(KEY_THEME);
    return THEMES.includes(value) ? value : "auto";
  } catch {
    return "auto";
  }
}

function applyTheme(value) {
  const theme = THEMES.includes(value) ? value : "auto";
  if (theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  themeSelect.value = theme;
  return theme;
}

themeSelect.addEventListener("change", () => {
  const theme = applyTheme(themeSelect.value);
  try {
    if (theme === "auto") localStorage.removeItem(KEY_THEME);
    else localStorage.setItem(KEY_THEME, theme);
  } catch {
    // storage blocked: the choice lasts for this page view
  }
});
applyTheme(readTheme());

// --- table of contents and scroll-spy ------------------------------------------------

const tocLinks = Array.from(document.querySelectorAll('#toc a[href^="#"]'));
const sections = tocLinks.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1)))).filter(Boolean);
let chosenId = null; // set by a click on the contents until the reader scrolls themselves
let frame = 0;

function setActive(id) {
  for (const link of tocLinks) {
    if (link.hash.slice(1) === id) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
}

/** The section whose top has passed a reading line near the top of the viewport. */
export function currentSection() {
  const line = Math.min(160, window.innerHeight * 0.3);
  let active = sections[0];
  for (const section of sections) {
    if (section.getBoundingClientRect().top - line <= 0) active = section;
  }
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  if (atBottom) active = sections[sections.length - 1];
  return active;
}

function updateActive() {
  frame = 0;
  if (!sections.length) return;
  const chosen = chosenId && document.getElementById(chosenId);
  setActive(chosen ? chosenId : currentSection().id);
}

function scheduleUpdate() {
  if (!frame) frame = requestAnimationFrame(updateActive);
}

for (const link of tocLinks) {
  link.addEventListener("click", () => {
    chosenId = link.hash.slice(1);
    setActive(chosenId);
  });
}
for (const type of ["wheel", "touchstart", "keydown"]) {
  window.addEventListener(
    type,
    (event) => {
      if (type === "keydown" && !["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(event.key)) return;
      chosenId = null;
    },
    { passive: true },
  );
}
window.addEventListener("scroll", scheduleUpdate, { passive: true });
window.addEventListener("resize", scheduleUpdate);
window.addEventListener("hashchange", () => {
  const id = decodeURIComponent(location.hash.slice(1));
  if (sections.some((s) => s.id === id)) chosenId = id;
  scheduleUpdate();
});
updateActive();

// --- charts --------------------------------------------------------------------------

async function loadCharts() {
  const figures = Array.from(document.querySelectorAll("figure[data-chart]"));
  if (!figures.length) return;
  try {
    const [{ default: data }, { renderChart }] = await Promise.all([import("./data.json", { with: { type: "json" } }), import("./charts.js")]);
    const problems = validateReportData(data);
    if (problems.length) throw new Error(`invalid chart data: ${problems[0]}`);
    for (const figure of figures) {
      const chart = data.charts.find((c) => c.id === figure.dataset.chart);
      if (chart) renderChart(figure, chart, data.sources);
      else figure.querySelector(".chart-fallback").textContent = "Chart data is missing.";
    }
  } catch {
    for (const figure of figures) {
      const fallback = figure.querySelector(".chart-fallback");
      if (fallback) fallback.textContent = "This chart could not be loaded. The figures it shows are cited in the text above.";
    }
  }
  scheduleUpdate();
}

loadCharts();
