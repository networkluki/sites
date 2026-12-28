// Wires the page together: language, appearance, tabs and the simulator.
import { $, h } from "./dom.js?v=2d2f7d4d1b";
import { WORLD, COUNTRIES, yearsSinceHiroshima } from "./facts.js?v=2d2f7d4d1b";
import { formatter } from "./format.js?v=2d2f7d4d1b";
import { clampToBox, destination, distanceKm, nearestTown, parseMap, parsePlaces, peopleWithin, SWEDEN_VIEW } from "./geo.js?v=2d2f7d4d1b";
import { createMap } from "./map.js?v=2d2f7d4d1b";
import { casualties, circleArea, fallout, FALLOUT_MAX_KT, radii, WEAPONS, weaponById, WIND_KMH, YIELD, ZONES } from "./model.js?v=2d2f7d4d1b";
import * as sections from "./sections.js?v=2d2f7d4d1b";
import { fromSlider, parseUrl, SLIDER_MAX, TABS, toSlider, toUrl } from "./state.js?v=2d2f7d4d1b";
import { EN } from "./text-en.js?v=2d2f7d4d1b";
import { SV } from "./text-sv.js?v=2d2f7d4d1b";

const TEXT = { sv: SV, en: EN };
const NS = "sites.nuclear-weapons.";
const store = {
  get(key) {
    try {
      return localStorage.getItem(NS + key);
    } catch {
      return null; // storage may be blocked; the page works without it
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(NS + key, value);
    } catch {
      // see get()
    }
  },
};
const DISPLAY = { theme: ["auto", "dark", "light"], size: ["s", "m", "l"], accent: ["ember", "blue", "green", "amber"] };
const DISPLAY_DEFAULT = { theme: "auto", size: "m", accent: "ember" };

const root = document.documentElement;
const state = parseUrl(location.search, location.hash);
const hidden = new Set((store.get("hidden") ?? "burn2,burn1").split(",").filter((id) => ZONES.some((z) => z.id === id)));
let lang = pickLang();
let t = TEXT[lang];
let f = formatter(t);
let places = null;
let historyFilter = "all";
let probe = 0;
let focus = null;

function pickLang() {
  const saved = store.get("lang");
  if (saved in TEXT) return saved;
  for (const tag of navigator.languages ?? []) {
    const base = String(tag).toLowerCase().split("-")[0];
    if (base in TEXT) return base;
  }
  return "en";
}

const map = createMap($("map"), {
  onPick(lat, lon) {
    Object.assign(state, { lat, lon });
    update();
  },
});

// --- Address bar -----------------------------------------------------------------------------------
let urlTimer = 0;
/** Browsers limit how often the address may change, so a dragged slider writes it once at the end. */
function saveUrl() {
  clearTimeout(urlTimer);
  urlTimer = setTimeout(writeUrl, 200);
}
function writeUrl() {
  clearTimeout(urlTimer);
  const next = toUrl(state);
  if (next !== location.search + location.hash) history.replaceState(null, "", next);
}

// --- Simulator -------------------------------------------------------------------------------------
const townNow = () => places?.towns.find((x) => x.se && Math.abs(x.lat - state.lat) < 0.0006 && Math.abs(x.lon - state.lon) < 0.0006) ?? null;
const weaponName = () => (state.weapon === "custom" ? t.sim.custom : t.weapons[state.weapon][0]);

function placeName() {
  const town = townNow();
  if (town) return town.name;
  const near = places && nearestTown(places.towns, state.lat, state.lon);
  return near ? t.sim.near(f.dist(near.km), near.town.name) : `${f.num(state.lat, 2)}° N, ${f.num(state.lon, 2)}° E`;
}

const shown = () => ZONES.filter((z) => !hidden.has(z.id));
const zonesNow = () => radii(state.kt, state.burst);
const towards = () => (state.wind * 45 + 180) % 360;

function drawMap() {
  const r = zonesNow();
  map.setScene({
    lat: state.lat,
    lon: state.lon,
    rings: shown().filter((z) => r[z.id] > 0).map((z) => ({ id: z.id, group: z.group, km: r[z.id] })),
    fallout: fallout(state.kt, state.burst).reverse(),
    towards: towards(),
    probeKm: probe,
    focus,
  });
}

function fit() {
  const r = zonesNow();
  const outer = Math.max(...shown().map((z) => r[z.id]), r.psi5);
  const box = $("map").getBoundingClientRect();
  map.moveTo({ lat: state.lat, lon: state.lon, heightKm: outer * 2.35 * Math.max(1, box.width ? box.height / box.width : 1) });
}

function fitFallout() {
  const all = fallout(state.kt, state.burst);
  if (!all.length) return;
  const length = all[1].length;
  const [lat, lon] = destination(state.lat, state.lon, towards(), length / 2);
  map.moveTo({ lat, lon, heightKm: length * 1.4 });
}

function stat(label, value) {
  return h("div", {}, h("dt", {}, label), h("dd", {}, value));
}

function showZones(r) {
  const people = (km) => (places ? f.people(peopleWithin(places.discs, state.lat, state.lon, km).total) : "–");
  const list = $("zones");
  const active = document.activeElement?.dataset?.zone;
  list.replaceChildren(...ZONES.map((z) => {
    const [name, text] = t.zones[z.id];
    const box = h("input", { type: "checkbox", "data-zone": z.id, checked: !hidden.has(z.id), "aria-label": `${t.sim.show}: ${name}` });
    box.addEventListener("change", () => {
      if (box.checked) hidden.delete(z.id);
      else hidden.add(z.id);
      store.set("hidden", [...hidden].join(","));
      drawMap();
    });
    const km = r[z.id];
    const row = h("li", { class: "zone", id: `zone-${z.id}` },
      h("label", { class: "pick" }, box, h("span", { class: `dot d-${z.id}`, "aria-hidden": "true" })),
      h("div", { class: "zone-text" }, h("h4", {}, name), h("p", {}, text)),
      h("dl", { class: "zone-num" },
        h("div", {}, h("dt", {}, t.sim.radius), h("dd", {}, km > 0 ? f.dist(km) : t.sim.noReach)),
        km > 0 && h("div", {}, h("dt", {}, t.sim.area), h("dd", {}, f.area(circleArea(km)))),
        km > 0 && h("div", {}, h("dt", {}, t.sim.people), h("dd", {}, people(km)))));
    const mark = (id) => () => {
      focus = id;
      drawMap();
    };
    row.addEventListener("pointerenter", mark(z.id));
    row.addEventListener("pointerleave", mark(null));
    return row;
  }));
  if (active) list.querySelector(`[data-zone="${active}"]`)?.focus();
}

function showProbe(r) {
  const max = Math.max(...Object.values(r)) * 1.3;
  const v = Number($("probe").value) / 1000;
  probe = v * v * max; // finer steps close to the explosion
  $("probe").setAttribute("aria-valuetext", f.dist(probe));
  const hits = ZONES.filter((z) => r[z.id] >= probe && r[z.id] > 0);
  // Show the worst blast and the worst burn only; the milder ones are implied.
  const worst = ["core", "ray", "blast", "heat"].map((g) => hits.find((z) => z.group === g)).filter(Boolean);
  $("probe-out").replaceChildren(
    h("p", { class: "readout" }, t.sim.probeAt(f.dist(probe))),
    worst.length ? h("ul", { class: "links" }, worst.map((z) => h("li", {}, h("strong", {}, t.zones[z.id][0]), `. ${t.zones[z.id][1]}`))) : h("p", {}, t.sim.probeNone),
  );
}

function showFallout() {
  const all = fallout(state.kt, state.burst);
  const s = t.sim;
  const box = $("fallout");
  $("fit-fallout").hidden = !all.length;
  if (!all.length) {
    box.replaceChildren(h("p", {}, state.burst === "ground" && state.kt > FALLOUT_MAX_KT ? s.falloutBig : s.falloutAir));
    return;
  }
  box.replaceChildren(
    h("p", {}, s.falloutText(`${f.int(WIND_KMH)} km/h`)),
    h("ul", { class: "legend" }, all.map((x) => h("li", {}, h("span", { class: `dot d-${x.id}`, "aria-hidden": "true" }), h("span", {}, h("strong", {}, s.falloutRows[x.id]), h("br"), s.falloutLine(f.num(x.rate, 1), f.dist(x.length), f.dist(x.width)))))),
    h("p", { class: "help" }, s.falloutNote),
  );
}

function update({ zoom = false } = {}) {
  const r = zonesNow();
  const s = t.sim;
  $("weapon").value = state.weapon;
  $("kt-range").value = String(toSlider(state.kt));
  $("kt-range").setAttribute("aria-valuetext", f.yield(state.kt));
  if (document.activeElement !== $("kt") || Number($("kt").value) !== state.kt) $("kt").value = String(state.kt);
  const town = townNow();
  $("place").value = town ? town.name : "";
  $("place-near").textContent = town ? "" : placeName();
  for (const el of document.querySelectorAll('input[name="burst"]')) el.checked = el.value === state.burst;
  $("burst-help").textContent = s.burstHelp[state.burst];
  $("wind-field").hidden = state.burst !== "ground";
  $("wind").value = String(state.wind);
  $("map").setAttribute("aria-label", s.mapLabel(placeName()));
  $("summary").textContent = s.summary(weaponName(), f.yield(state.kt), placeName(), s.bursts[state.burst].toLowerCase());

  const stats = [];
  if (places) {
    const within = (km) => peopleWithin(places.discs, state.lat, state.lon, km);
    const hurt = casualties(r, (km) => within(km).total);
    const all = within(r.psi1);
    stats.push(stat(s.dead, f.people(hurt.dead)), stat(s.hurt, f.people(hurt.hurt)), stat(s.inside, f.people(all.total)));
    $("abroad").hidden = all.abroad < 100;
    $("abroad").textContent = s.abroad(f.people(all.abroad));
  }
  stats.push(stat(s.hiroshima, f.ratio(state.kt / 15)));
  $("result-stats").replaceChildren(...stats);

  showZones(r);
  showProbe(r);
  showFallout();
  drawMap();
  if (zoom) fit();
  saveUrl();
}

function setWeapon(id) {
  state.weapon = id;
  const w = weaponById(id);
  if (w) state.kt = w.kt;
  update({ zoom: true });
}

function setKt(kt) {
  state.kt = kt;
  state.weapon = WEAPONS.find((w) => w.kt === kt)?.id ?? "custom";
  update({ zoom: true });
}

// --- Tabs ------------------------------------------------------------------------------------------
function showTab(id, { focusTab = false } = {}) {
  state.tab = id;
  for (const name of TABS) {
    const tab = $(`tab-${name}`);
    const on = name === id;
    tab.setAttribute("aria-selected", String(on));
    tab.tabIndex = on ? 0 : -1;
    $(`panel-${name}`).hidden = !on;
    if (on && focusTab) tab.focus();
  }
  if (id === "simulator") map.redraw();
  saveUrl();
}

function goTo(id) {
  showTab(id);
  $("tabs").scrollIntoView({ block: "start" });
  $(`panel-${id}`).focus({ preventScroll: true });
}

$("tabs").addEventListener("keydown", (e) => {
  const i = TABS.indexOf(state.tab);
  const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
  if (next === undefined) return;
  e.preventDefault();
  showTab(TABS[(next + TABS.length) % TABS.length], { focusTab: true });
});

// --- Language and appearance -----------------------------------------------------------------------
const lookup = (path) => path.split(".").reduce((o, k) => o?.[k], t);

function applyDisplay() {
  for (const [key, options] of Object.entries(DISPLAY)) {
    const saved = store.get(key);
    root.dataset[key] = options.includes(saved) ? saved : DISPLAY_DEFAULT[key];
  }
  map.redraw();
}

function renderDisplay() {
  const d = t.display;
  const names = { theme: [d.theme, d.themes], size: [d.size, d.sizes], accent: [d.accent, d.accents] };
  $("display-body").replaceChildren(...Object.entries(names).map(([key, [title, labels]]) => {
    const select = h("select", { id: `set-${key}` }, DISPLAY[key].map((v) => h("option", { value: v }, labels[v])));
    select.value = root.dataset[key];
    select.addEventListener("change", () => {
      store.set(key, select.value);
      applyDisplay();
      root.dataset[key] = select.value; // also when nothing can be stored
      map.redraw();
    });
    return h("div", { class: "field" }, h("label", { for: `set-${key}` }, title), select);
  }));
}

function renderHistory() {
  $("panel-history").replaceChildren(...sections.history(t, historyFilter, (id) => {
    historyFilter = id;
    renderHistory();
    document.querySelector(`[data-filter="${id}"]`).focus();
  }));
}

function renderPlaces() {
  const names = (places?.towns ?? []).filter((x) => x.se && x.people >= 10000).map((x) => x.name).sort(new Intl.Collator("sv").compare);
  $("place").replaceChildren(h("option", { value: "" }, t.sim.ownPlace), h("optgroup", { label: t.sim.placeGroup }, [...new Set(names)].map((n) => h("option", { value: n }, n))));
}

function render() {
  t = TEXT[lang];
  f = formatter(t);
  root.lang = t.htmlLang;
  document.title = t.docTitle;
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = lookup(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", lookup(el.dataset.i18nLabel));
  for (const el of document.querySelectorAll("[data-lang]")) el.setAttribute("aria-pressed", String(el.dataset.lang === lang));
  $("tabs").replaceChildren(...TABS.map((id) => h("button", { type: "button", role: "tab", id: `tab-${id}`, "aria-controls": `panel-${id}`, onclick: () => showTab(id) }, t.tabs[id])));
  $("hero-stats").replaceChildren(stat(t.stats.warheads, f.int(WORLD.total)), stat(t.stats.states, f.int(COUNTRIES.length)), stat(t.stats.years, f.int(yearsSinceHiroshima())), stat(t.stats.tsar, f.int(50000 / 15)));
  $("weapon").replaceChildren(...WEAPONS.map((w) => h("option", { value: w.id }, `${t.weapons[w.id][0]} (${f.yield(w.kt)})`)), h("option", { value: "custom" }, t.sim.custom));
  $("wind").replaceChildren(...t.sim.winds.map((name, i) => h("option", { value: String(i) }, name)));
  renderPlaces();
  renderDisplay();
  $("panel-weapons").replaceChildren(...sections.weapons(t, f, (id) => {
    setWeapon(id);
    goTo("simulator");
    fit();
  }));
  $("panel-effects").replaceChildren(...sections.effects(t, f));
  renderHistory();
  $("panel-countries").replaceChildren(...sections.countries(t, f));
  $("panel-protection").replaceChildren(...sections.protection(t));
  $("panel-peace").replaceChildren(...sections.peace(t));
  $("panel-sources").replaceChildren(...sections.sources(t, lang));
  $("share-status").textContent = "";
  showTab(state.tab);
  update();
}

// --- Events ----------------------------------------------------------------------------------------
for (const el of document.querySelectorAll("[data-lang]")) {
  el.addEventListener("click", () => {
    lang = el.dataset.lang;
    store.set("lang", lang);
    render();
  });
}
$("controls").addEventListener("submit", (e) => e.preventDefault());
$("weapon").addEventListener("change", (e) => setWeapon(e.target.value));
$("kt-range").addEventListener("input", (e) => setKt(fromSlider(Math.min(SLIDER_MAX, Number(e.target.value)))));
$("kt").addEventListener("input", (e) => {
  const v = e.target.valueAsNumber;
  if (v >= YIELD.min && v <= YIELD.max) setKt(Math.round(v * 100) / 100);
});
$("kt").addEventListener("change", (e) => {
  const v = e.target.valueAsNumber;
  const kt = Number.isFinite(v) ? Math.min(YIELD.max, Math.max(YIELD.min, Math.round(v * 100) / 100)) : state.kt;
  setKt(kt);
  e.target.value = String(kt);
});
$("place").addEventListener("change", (e) => {
  const town = places?.towns.find((x) => x.se && x.name === e.target.value);
  if (!town) {
    update();
    return;
  }
  Object.assign(state, { lat: town.lat, lon: town.lon });
  update({ zoom: true });
});
for (const el of document.querySelectorAll('input[name="burst"]')) {
  el.addEventListener("change", () => {
    state.burst = el.value;
    update({ zoom: true });
  });
}
$("wind").addEventListener("change", (e) => {
  state.wind = Number(e.target.value);
  update();
});
$("probe").addEventListener("input", () => {
  showProbe(zonesNow());
  drawMap();
});
$("zoom-in").addEventListener("click", () => map.zoom(1 / 1.6));
$("zoom-out").addEventListener("click", () => map.zoom(1.6));
$("fit").addEventListener("click", fit);
$("fit-fallout").addEventListener("click", fitFallout);
$("fit-all").addEventListener("click", () => map.moveTo({ ...SWEDEN_VIEW }));
$("share").addEventListener("click", async () => {
  writeUrl();
  try {
    await navigator.clipboard.writeText(location.href);
    $("share-status").textContent = t.sim.copied;
  } catch {
    $("share-status").textContent = t.sim.copyFail;
  }
});
document.querySelector("[data-goto]").addEventListener("click", (e) => {
  e.preventDefault();
  goTo("protection");
});
window.addEventListener("hashchange", () => {
  const id = location.hash.slice(1);
  if (TABS.includes(id)) showTab(id);
});
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", map.redraw);
window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", map.redraw);

// --- Start -----------------------------------------------------------------------------------------
async function load(url, parse) {
  try {
    const res = await fetch(url);
    return res.ok ? parse(await res.json()) : null;
  } catch {
    return null;
  }
}

applyDisplay();
render();
const [mapData, placeData] = await Promise.all([load("./map.json?v=2d2f7d4d1b", parseMap), load("./places.json?v=2d2f7d4d1b", parsePlaces)]);
places = placeData;
map.setData(mapData, placeData);
$("map-fail").hidden = Boolean(mapData && placeData);
renderPlaces();
update({ zoom: true });
document.fonts?.ready.then(map.redraw);
root.dataset.ready = mapData && placeData ? "true" : "partial";
// Read-only values for the tests.
window.__nuclear = { state: () => ({ ...state }), view: () => map.view, toPx: map.toPx, distanceKm, clampToBox };
