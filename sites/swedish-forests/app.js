// DOM wiring for "Sweden's forests". Pure logic and data live in the other modules.
import { DEFAULT_LANG, LANGS, UI, pickLang } from "./i18n.js";
import {
  BEETLE_YEARS, COUNTIES, COUNTY_BY_CODE, COUNTY_SOURCE, FACTS, FACT_BY_ID, HEADLINE_FACTS, HISTORY, METRICS, METRIC_IDS,
  SOURCES, SOURCE_BY_ID, SPECIES, SPECIES_IDS, ZONES, classOf, countyStats,
} from "./facts.js";
import { NEWS, NEWSROOMS, NEWS_UPDATED } from "./news.js";
import { factValue, factWhen } from "./factformat.js";
import { NBSP, dateText, hectares, millions, num, percent } from "./format.js";
import { countyHash, parseHash, speciesHash } from "./deeplink.js";
import { linePath, northToSouth, parseMapData, project, ringsPath, viewBoxFor } from "./geo.js";
import { ZONE_LABELS, ZONE_LINES } from "./zones.js";

const NS = "sites.swedish-forests";
const KEY_LANG = `${NS}.lang`;
const MAP_URL = "sweden-counties.json";
const MAP_TIMEOUT_MS = 10_000;
const SVG_NS = "http://www.w3.org/2000/svg";

const $ = (id) => document.getElementById(id);

const state = {
  lang: DEFAULT_LANG,
  metric: "share",
  zones: false,
  county: null,
  species: "pine",
  beetleYear: 2021,
  sort: "code",
  map: null, // { byCode, order, paths: Map<code, SVGPathElement>, svg }
};

// --- helpers ------------------------------------------------------------------------------

function storageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage unavailable (private mode, blocked): the choice lasts for this visit only.
  }
}

const T = () => UI[state.lang];
const L = () => state.lang;

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key === "className") node.className = value;
    else if (key === "dataset") Object.assign(node.dataset, value);
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

function svg(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (text !== null) node.textContent = text;
  return node;
}

/** Reads "a.b.c" from the language object. */
function lookup(obj, path) {
  return path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), obj);
}

/** A link to one of our own sources; only https URLs from the list are ever rendered. */
function sourceLink(id, label = null) {
  const source = SOURCE_BY_ID.get(id);
  if (!source || !/^https:\/\//.test(source.url)) return null;
  return el("a", { href: source.url, rel: "noreferrer", text: label ?? source.publisher });
}

/** A fact as a small card: label, value, and year · kind · source. */
function factChip(id, { withLabel = true } = {}) {
  const fact = FACT_BY_ID.get(id);
  if (!fact) return null;
  const t = T();
  return el("div", { className: "fact", dataset: { fact: id, kind: fact.kind } }, [
    withLabel ? el("span", { className: "fact-label", text: t.facts[id] }) : null,
    el("strong", { className: "fact-value", text: factValue(fact, L()) }),
    el("span", { className: "fact-meta" }, [
      el("span", { text: factWhen(fact) }),
      el("span", { className: `kind kind-${fact.kind}`, text: t.kinds[fact.kind] }),
      fact.calc ? el("span", { className: "calc", text: t.calc }) : null,
      sourceLink(fact.source),
    ]),
  ]);
}

const pct1 = (value) => percent(Math.round(value * 10) / 10, L(), 1, true);
const ha = (value) => `${num(value, L())}${NBSP}ha`;

// --- static texts ---------------------------------------------------------------------------

function renderTexts() {
  const t = T();
  document.documentElement.lang = state.lang;
  document.title = t.docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const value = lookup(t, node.dataset.i18n);
    if (typeof value === "string") node.textContent = value;
  }
  for (const node of document.querySelectorAll("[data-i18n-label]")) {
    const value = lookup(t, node.dataset.i18nLabel);
    if (typeof value === "string") node.setAttribute("aria-label", value);
  }
  for (const node of document.querySelectorAll("[data-text]")) {
    const paras = lookup(t, node.dataset.text);
    if (Array.isArray(paras)) node.replaceChildren(...paras.map((p) => el("p", { text: p })));
  }
  for (const node of document.querySelectorAll("[data-list]")) {
    const items = lookup(t, node.dataset.list);
    if (Array.isArray(items)) node.replaceChildren(...items.map((p) => el("li", { text: p })));
  }
  for (const button of document.querySelectorAll("[data-lang]")) button.setAttribute("aria-pressed", String(button.dataset.lang === state.lang));
}

function renderSectionSources() {
  for (const node of document.querySelectorAll("[data-sources]")) {
    const links = node.dataset.sources
      .split(/\s+/)
      .map((id) => SOURCE_BY_ID.get(id) && sourceLink(id, `${SOURCE_BY_ID.get(id).publisher} – ${SOURCE_BY_ID.get(id).title}`))
      .filter(Boolean);
    const parts = [`${T().sourcesLabel}: `];
    links.forEach((a, i) => parts.push(...(i ? [" · ", a] : [a])));
    node.replaceChildren(...parts);
  }
}

function renderFactRows() {
  for (const node of document.querySelectorAll("[data-facts]")) {
    node.replaceChildren(...node.dataset.facts.split(/\s+/).map((id) => factChip(id)).filter(Boolean));
  }
}

function renderHeadline() {
  $("headline").replaceChildren(...HEADLINE_FACTS.map((id) => el("li", {}, [factChip(id)])));
}

// --- map -------------------------------------------------------------------------------------

function metricValue(code, metric = state.metric) {
  return METRICS[metric].value(COUNTY_BY_CODE.get(code));
}

function metricText(metric, value) {
  return metric === "forest" ? ha(Math.round(value)) : pct1(value);
}

function legendLabel(metric, i) {
  const { breaks } = METRICS[metric];
  const fmt = (b) => (metric === "forest" ? hectares(b, L(), 1) : percent(b, L()));
  const lo = i > 0 ? fmt(breaks[i - 1]) : null;
  const hi = i < breaks.length ? fmt(breaks[i]) : null;
  return T().legendRange(lo, hi);
}

function renderLegend() {
  const { breaks } = METRICS[state.metric];
  const items = [];
  for (let i = 0; i <= breaks.length; i += 1) {
    items.push(el("li", {}, [el("span", { className: `swatch c${i}`, "aria-hidden": "true" }), el("span", { text: legendLabel(state.metric, i) })]));
  }
  $("legend").replaceChildren(...items);
}

function paintMap() {
  if (!state.map) return;
  const { breaks } = METRICS[state.metric];
  for (const [code, path] of state.map.paths) {
    const cls = classOf(metricValue(code), breaks);
    path.setAttribute("class", `county c${cls}${code === state.county ? " is-selected" : ""}`);
  }
  // Draw the selected county last so its outline is on top.
  if (state.county && state.map.paths.has(state.county)) state.map.counties.append(state.map.paths.get(state.county));
  state.map.svg.setAttribute("aria-label", T().mapLabel(T().metricLong[state.metric]));
  state.map.svg.dataset.metric = state.metric;
  state.map.svg.dataset.selected = state.county ?? "";
  state.map.zones.setAttribute("display", state.zones ? "inline" : "none");
  for (const label of state.map.zoneLabels) label.textContent = T().zones[label.dataset.zone].short;
}

function buildMap(byCode) {
  const box = viewBoxFor([...byCode.values()]);
  const root = svg("svg", {
    id: "map-svg",
    class: "map-svg",
    viewBox: box.text,
    role: "group",
    tabindex: "0",
    "aria-describedby": "map-hint",
    "data-state": "ready",
  });
  const defs = svg("defs");
  const clip = svg("clipPath", { id: "sf-clip" });
  const counties = svg("g", { class: "counties" });
  const paths = new Map();
  for (const county of COUNTIES) {
    const rings = byCode.get(county.code);
    const d = ringsPath(rings);
    clip.append(svg("path", { d }));
    const path = svg("path", { d, "data-code": county.code });
    path.append(svg("title", {}, county.short));
    paths.set(county.code, path);
    counties.append(path);
  }
  defs.append(clip);
  const zones = svg("g", { class: "zones", display: "none" });
  const lines = svg("g", { "clip-path": "url(#sf-clip)" });
  for (const line of ZONE_LINES) lines.append(svg("path", { d: linePath(line.points), class: `zone-line zone-${line.id}` }));
  zones.append(lines);
  const zoneLabels = [];
  for (const label of ZONE_LABELS) {
    const [x, y] = project(label.at);
    const text = svg("text", { x: x.toFixed(1), y: y.toFixed(1), class: "zone-label", "text-anchor": label.anchor, "data-zone": label.id });
    zoneLabels.push(text);
    zones.append(text);
  }
  root.append(defs, counties, zones);
  state.map = { byCode, order: northToSouth(byCode), paths, svg: root, counties, zones, zoneLabels };

  counties.addEventListener("click", (event) => {
    const code = event.target.closest?.("path[data-code]")?.dataset.code;
    if (code) selectCounty(code);
  });
  root.addEventListener("keydown", onMapKey);
  const frame = $("map-frame");
  frame.replaceChildren(root);
  frame.dataset.state = "ready";
  paintMap();
}

function onMapKey(event) {
  const { order } = state.map;
  const i = order.indexOf(state.county);
  let next = null;
  if (event.key === "ArrowDown" || event.key === "ArrowRight") next = i < 0 ? 0 : Math.min(order.length - 1, i + 1);
  else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = i < 0 ? order.length - 1 : Math.max(0, i - 1);
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = order.length - 1;
  if (next === null) return;
  event.preventDefault();
  selectCounty(order[next]);
}

async function loadMap() {
  const frame = $("map-frame");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MAP_TIMEOUT_MS);
  try {
    const response = await fetch(MAP_URL, { signal: controller.signal, credentials: "same-origin" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const byCode = parseMapData(await response.json());
    if (!byCode) throw new Error("invalid map data");
    buildMap(byCode);
  } catch {
    frame.dataset.state = "error";
    const status = el("p", { className: "map-status", id: "map-status", role: "status", text: T().mapError, dataset: { i18n: "mapError" } });
    frame.replaceChildren(status);
  } finally {
    clearTimeout(timer);
  }
}

function renderCountySelect() {
  const t = T();
  const select = $("county-select");
  const options = [el("option", { value: "", text: t.chooseCounty })];
  for (const c of COUNTIES) options.push(el("option", { value: c.code, text: c[L()] }));
  select.replaceChildren(...options);
  select.value = state.county ?? "";
}

function rankOf(code) {
  const sorted = COUNTIES.map((c) => c.code).sort((a, b) => metricValue(b) - metricValue(a));
  return sorted.indexOf(code) + 1;
}

function renderCountyDetail() {
  const t = T();
  const box = $("county-detail");
  const row = (label, value, extra = null) => el("div", {}, [el("dt", { text: label }), el("dd", {}, [value, extra ? el("span", { className: "dd-extra", text: ` (${extra})` }) : null])]);
  const total = COUNTIES.reduce((acc, x) => ({ forest: acc.forest + countyStats(x).forest, productive: acc.productive + x.productive, land: acc.land + x.land }), { forest: 0, productive: 0, land: 0 });
  const meta = el("p", { className: "fact-meta" }, [el("span", { text: "2020" }), el("span", { className: "kind kind-estimate", text: t.kinds.estimate }), sourceLink(COUNTY_SOURCE)]);
  box.dataset.code = state.county ?? "";
  if (!state.county) {
    box.replaceChildren(
      el("h3", { className: "detail-title", text: t.totalRow }),
      el("p", { className: "big-share" }, [el("strong", { text: pct1((total.forest / total.land) * 100) }), " ", el("span", { text: t.detail.share.toLowerCase() })]),
      el("dl", { className: "detail-list" }, [row(t.detail.forest, ha(total.forest)), row(t.detail.productive, ha(total.productive)), row(t.detail.land, ha(total.land))]),
      el("p", { className: "note", text: t.detailEmpty }),
      meta,
    );
    return;
  }
  const c = COUNTY_BY_CODE.get(state.county);
  const s = countyStats(c);
  box.replaceChildren(
    el("h3", { className: "detail-title", text: c[L()] }),
    el("p", { className: "big-share" }, [el("strong", { text: pct1(s.share) }), " ", el("span", { text: t.detail.share.toLowerCase() })]),
    el("dl", { className: "detail-list" }, [
      row(t.detail.forest, ha(s.forest)),
      row(t.detail.productive, ha(c.productive), pct1(s.productiveShare)),
      row(t.detail.unproductive, ha(c.unproductive)),
      row(t.detail.land, ha(c.land)),
    ]),
    el("p", { className: "rank", text: t.detail.rank(rankOf(c.code), COUNTIES.length, t.metricLong[state.metric]) }),
    el("p", { className: "note", text: t.detail.national(percent(Math.round((total.forest / total.land) * 100), L())) }),
    meta,
  );
}

function sortedCounties() {
  const list = [...COUNTIES];
  if (state.sort === "share") list.sort((a, b) => countyStats(b).share - countyStats(a).share);
  else if (state.sort === "forest") list.sort((a, b) => countyStats(b).forest - countyStats(a).forest);
  return list;
}

function renderCountyTable() {
  const t = T();
  const rows = sortedCounties().map((c) => {
    const s = countyStats(c);
    const selected = c.code === state.county;
    return el("tr", { dataset: { code: c.code }, className: selected ? "is-selected" : "" }, [
      el("th", { scope: "row" }, [el("button", { type: "button", className: "row-button", "aria-pressed": String(selected), "aria-label": c[L()], dataset: { code: c.code }, text: c.short })]),
      el("td", { className: "num", text: ha(s.forest) }),
      el("td", { className: "num", text: pct1(s.share) }),
      el("td", { className: "num col-wide", text: ha(c.productive) }),
      el("td", { className: "num col-wide", text: ha(c.land) }),
    ]);
  });
  $("county-table").tBodies[0].replaceChildren(...rows);
  const total = COUNTIES.reduce((acc, c) => ({ forest: acc.forest + countyStats(c).forest, productive: acc.productive + c.productive, land: acc.land + c.land }), { forest: 0, productive: 0, land: 0 });
  $("county-table").tFoot.replaceChildren(
    el("tr", {}, [
      el("th", { scope: "row", text: t.totalRow }),
      el("td", { className: "num", text: ha(total.forest) }),
      el("td", { className: "num", text: pct1((total.forest / total.land) * 100) }),
      el("td", { className: "num col-wide", text: ha(total.productive) }),
      el("td", { className: "num col-wide", text: ha(total.land) }),
    ]),
  );
}

function selectCounty(code, { updateHash = true } = {}) {
  if (!COUNTY_BY_CODE.has(code)) return;
  state.county = code;
  paintMap();
  renderCountyDetail();
  renderCountyTable();
  $("county-select").value = code;
  if (updateHash) history.replaceState(null, "", countyHash(code));
}

function setMetric(metric) {
  if (!METRIC_IDS.includes(metric)) return;
  state.metric = metric;
  for (const input of document.querySelectorAll('input[name="metric"]')) input.checked = input.value === metric;
  renderLegend();
  paintMap();
  renderCountyDetail();
}

function setZones(on) {
  state.zones = on;
  $("zones-toggle").checked = on;
  $("zones-note").hidden = !on;
  paintMap();
}

function wireMap() {
  for (const input of document.querySelectorAll('input[name="metric"]')) input.addEventListener("change", () => input.checked && setMetric(input.value));
  $("zones-toggle").addEventListener("change", (e) => setZones(e.target.checked));
  $("county-select").addEventListener("change", (e) => {
    if (e.target.value) selectCounty(e.target.value);
  });
  $("county-sort").addEventListener("change", (e) => {
    state.sort = ["code", "share", "forest"].includes(e.target.value) ? e.target.value : "code";
    renderCountyTable();
  });
  $("county-table").addEventListener("click", (e) => {
    const code = e.target.closest?.("button[data-code]")?.dataset.code;
    if (code) selectCounty(code);
  });
  $("zones-show").addEventListener("click", () => {
    setZones(true);
    $("map").scrollIntoView({ block: "start" });
    state.map?.svg.focus({ preventScroll: true });
  });
}

// --- zones -------------------------------------------------------------------------------------

function renderZoneList() {
  const t = T();
  $("zone-list").replaceChildren(
    ...ZONES.map((id) => el("li", { className: `zone zone-${id}`, dataset: { zone: id } }, [el("h3", { text: t.zones[id].name }), el("p", { text: t.zones[id].text })])),
  );
}

// --- species ----------------------------------------------------------------------------------

function renderBars(target, rows, max) {
  target.replaceChildren(
    ...rows.map((r) => {
      const bar = el("span", { className: `bar ${r.className ?? ""}`, "aria-hidden": "true" });
      bar.style.setProperty("--w", `${Math.max(0, Math.min(100, (r.value / max) * 100)).toFixed(2)}%`);
      return el("li", { dataset: r.data ?? {} }, [el("span", { className: "bar-label", text: r.label }), el("span", { className: "bar-track", "aria-hidden": "true" }, [bar]), el("span", { className: "bar-value", text: r.text })]);
    }),
  );
}

function renderShareChart() {
  const t = T();
  const ids = ["speciesPine", "speciesSpruce", "speciesBirch", "speciesAspen", "speciesAlder", "speciesOak", "speciesBeech", "speciesOther"];
  renderBars(
    $("share-chart"),
    ids.map((id) => {
      const f = FACT_BY_ID.get(id);
      return { label: t.facts[id], value: f.value, text: percent(f.value, L(), 1), data: { fact: id } };
    }),
    50,
  );
}

function renderSpeciesPicker() {
  const t = T();
  $("species-picker").replaceChildren(
    ...SPECIES.map((s) =>
      el("button", { type: "button", className: "chip", "aria-pressed": String(s.id === state.species), "aria-controls": "species-detail", dataset: { species: s.id }, text: t.species[s.id].name }),
    ),
  );
}

function renderSpeciesDetail() {
  const t = T();
  const s = SPECIES.find((x) => x.id === state.species);
  const text = t.species[s.id];
  const f = t.speciesFields;
  const share = s.share ? factChip(s.share, { withLabel: false }) : el("p", { className: "note", text: t.noShare });
  $("species-detail").replaceChildren(
    el("h3", { text: text.name }),
    el("p", { className: "latin" }, [el("i", { lang: "la", text: s.latin })]),
    el("div", { className: "species-share" }, [el("span", { className: "fact-label", text: f.share }), share]),
    el("dl", { className: "species-facts" }, [
      ...["where", "identify", "uses", "threats"].flatMap((k) => [el("dt", { text: f[k] }), el("dd", { text: text[k] })]),
    ]),
  );
  $("species-detail").dataset.species = s.id;
}

function selectSpecies(id, { updateHash = true, focus = false } = {}) {
  if (!SPECIES_IDS.includes(id)) return;
  state.species = id;
  for (const b of $("species-picker").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.species === id));
  renderSpeciesDetail();
  if (focus) $("species-picker").querySelector(`[data-species="${id}"]`)?.focus();
  if (updateHash) history.replaceState(null, "", speciesHash(id));
}

function wireSpecies() {
  const picker = $("species-picker");
  picker.addEventListener("click", (e) => {
    const id = e.target.closest?.("button[data-species]")?.dataset.species;
    if (id) selectSpecies(id);
  });
  picker.addEventListener("keydown", (e) => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const i = SPECIES_IDS.indexOf(state.species);
    selectSpecies(SPECIES_IDS[(i + keys[e.key] + SPECIES_IDS.length) % SPECIES_IDS.length], { focus: true });
  });
}

// --- growth and owners ---------------------------------------------------------------------------

function renderGrowth() {
  const t = T();
  const growth = FACT_BY_ID.get("growth");
  const harvest = FACT_BY_ID.get("harvestNfi");
  renderBars(
    $("balance-chart"),
    [
      { label: t.facts.growth, value: growth.value, text: factValue(growth, L()), className: "bar-growth", data: { fact: "growth" } },
      { label: t.facts.harvestNfi, value: harvest.value, text: factValue(harvest, L()), className: "bar-harvest", data: { fact: "harvestNfi" } },
    ],
    growth.value,
  );
  $("balance-rest").textContent = t.balanceRest(`${millions(growth.value - harvest.value, L(), 0)} m³sk`);
  const felling = ["felling2024", "felling2025", "felling2026"].map((id) => FACT_BY_ID.get(id));
  renderBars(
    $("felling-chart"),
    felling.map((f) => ({ label: t.facts[f.id], value: f.value, text: factValue(f, L()), className: f.kind === "projection" ? "bar-forecast" : "bar-harvest", data: { fact: f.id } })),
    growth.value,
  );
}

function renderOwners() {
  const t = T();
  const ids = ["ownIndividuals", "ownCompanies", "ownPublic", "ownOtherPrivate"];
  $("owners-bar").replaceChildren(
    ...ids.map((id, i) => {
      const seg = el("span", { className: `seg seg-${i}` });
      seg.style.setProperty("--w", `${FACT_BY_ID.get(id).value}%`);
      return seg;
    }),
  );
  $("owners-list").replaceChildren(
    ...ids.map((id, i) => {
      const f = FACT_BY_ID.get(id);
      return el("li", { dataset: { fact: id } }, [
        el("span", { className: `swatch seg-${i}`, "aria-hidden": "true" }),
        el("span", { className: "stack-label", text: t.facts[id] }),
        el("strong", { text: percent(f.value, L()) }),
        f.calc ? el("span", { className: "calc", text: ` (${t.calc})` }) : null,
      ]);
    }),
  );
}

// --- spruce bark beetle chart ----------------------------------------------------------------------

const BEETLE = { left: 34, right: 6, top: 22, bottom: 30, max: 9 };
let beetleWidth = 0;

/** The chart is drawn at the frame's real width so its text keeps its CSS size. */
function beetleSize() {
  const w = Math.max(260, Math.min(768, Math.round($("beetle-frame").clientWidth || 640)));
  return { w, h: w < 480 ? 230 : 280 };
}

function beetleValueText(year) {
  const row = BEETLE_YEARS.find((r) => r.year === year);
  return row?.fact ? factValue(FACT_BY_ID.get(row.fact), L()) : null;
}

function renderBeetleChart() {
  const t = T();
  const { left, right, top, bottom, max } = BEETLE;
  const { w, h } = beetleSize();
  beetleWidth = w;
  const plotH = h - top - bottom;
  const step = (w - left - right) / BEETLE_YEARS.length;
  const y = (v) => top + plotH - (v / 1e6 / max) * plotH;
  const root = svg("svg", { viewBox: `0 0 ${w} ${h}`, class: "beetle-svg", role: "img", "aria-labelledby": "beetle-title", "data-selected": state.beetleYear });
  for (let v = 0; v <= 8; v += 2) {
    const yy = y(v * 1e6).toFixed(1);
    root.append(svg("line", { x1: left, x2: w - right, y1: yy, y2: yy, class: v ? "grid" : "axis" }), svg("text", { x: left - 6, y: Number(yy) + 4, class: "tick", "text-anchor": "end" }, num(v, L())));
  }
  root.append(svg("text", { x: 2, y: 13, class: "tick unit" }, t.beetleUnit));
  BEETLE_YEARS.forEach((row, i) => {
    const x = left + i * step + step * 0.18;
    const bw = step * 0.64;
    const selected = row.year === state.beetleYear;
    const g = svg("g", { class: `beetle-bar${selected ? " is-selected" : ""}${row.fact ? "" : " is-gap"}`, "data-year": row.year });
    if (row.fact) {
      const f = FACT_BY_ID.get(row.fact);
      const v = f.value;
      if (typeof v === "object") {
        g.append(svg("rect", { x, y: y(v.min), width: bw, height: y(0) - y(v.min), class: "bar-fill" }));
        g.append(svg("rect", { x, y: y(v.max), width: bw, height: y(v.min) - y(v.max), class: "bar-range" }));
      } else {
        g.append(svg("rect", { x, y: y(v), width: bw, height: Math.max(1, y(0) - y(v)), class: "bar-fill" }));
      }
    } else {
      // A pale band over the whole column, so the gap cannot be read as a value.
      g.append(svg("rect", { x, y: top, width: bw, height: plotH, class: "bar-gap" }));
      g.append(svg("text", { x: x + bw / 2, y: top + plotH / 2 + 6, class: "gap-label", "text-anchor": "middle" }, "?"));
    }
    // A wide invisible target so a tap anywhere in the column selects the year.
    g.append(svg("rect", { x: left + i * step, y: top, width: step, height: plotH, class: "hit" }));
    g.append(svg("text", { x: x + bw / 2, y: h - 10, class: "tick year", "text-anchor": "middle" }, w < 420 ? `’${String(row.year).slice(2)}` : String(row.year)));
    root.append(g);
  });
  root.addEventListener("click", (e) => {
    const year = Number(e.target.closest?.("[data-year]")?.dataset.year);
    if (year) selectBeetleYear(year);
  });
  $("beetle-frame").replaceChildren(root);
}

function renderBeetleButtons() {
  $("beetle-years").replaceChildren(
    ...BEETLE_YEARS.map((r) => el("button", { type: "button", className: "chip chip-year", "aria-pressed": String(r.year === state.beetleYear), dataset: { year: r.year }, text: String(r.year) })),
  );
}

function renderBeetleReadout() {
  const t = T();
  const value = beetleValueText(state.beetleYear);
  $("beetle-readout").textContent = value ? t.beetleReadout(state.beetleYear, value) : t.beetleGap(state.beetleYear);
}

function renderBeetleTable() {
  const t = T();
  $("beetle-table").tBodies[0].replaceChildren(
    ...BEETLE_YEARS.map((r) => {
      const f = r.fact ? FACT_BY_ID.get(r.fact) : null;
      return el("tr", {}, [
        el("th", { scope: "row", text: String(r.year) }),
        el("td", { text: f ? factValue(f, L()) : t.beetleNoData }),
        el("td", {}, [sourceLink(f ? f.source : r.source)]),
      ]);
    }),
  );
}

function selectBeetleYear(year, { focus = false } = {}) {
  if (!BEETLE_YEARS.some((r) => r.year === year)) return;
  state.beetleYear = year;
  renderBeetleChart();
  for (const b of $("beetle-years").querySelectorAll("button")) b.setAttribute("aria-pressed", String(Number(b.dataset.year) === year));
  renderBeetleReadout();
  if (focus) $("beetle-years").querySelector(`[data-year="${year}"]`)?.focus();
}

function wireBeetle() {
  const group = $("beetle-years");
  group.addEventListener("click", (e) => {
    const year = Number(e.target.closest?.("button[data-year]")?.dataset.year);
    if (year) selectBeetleYear(year);
  });
  group.addEventListener("keydown", (e) => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const years = BEETLE_YEARS.map((r) => r.year);
    const i = years.indexOf(state.beetleYear);
    selectBeetleYear(years[Math.max(0, Math.min(years.length - 1, i + keys[e.key]))], { focus: true });
  });
}

// --- events, history, news, sources ------------------------------------------------------------------

const EVENT_FACTS = { gudrun: ["gudrun"], fire2014: ["fire2014"], fires2018: ["fires2018"], browsing: ["browsing2025", "browsingTarget"], diseases: [] };
const EVENT_SOURCES = { gudrun: ["smhi-gudrun"], fire2014: ["msb-2014"], fires2018: ["sou-2019-7"], browsing: ["sks-damage-2025"], diseases: ["redlist-news", "sks-damage-2025"] };

function renderEvents() {
  const t = T();
  $("events").replaceChildren(
    ...Object.keys(EVENT_FACTS).map((id) =>
      el("li", { className: "card", dataset: { event: id } }, [
        el("h4", { text: t.events[id].title }),
        el("p", { text: t.events[id].text }),
        ...EVENT_FACTS[id].map((f) => factChip(f)),
        el("p", { className: "section-sources" }, [`${t.source}: `, ...EVENT_SOURCES[id].flatMap((s, i) => (i ? [" · ", sourceLink(s)] : [sourceLink(s)]))]),
      ]),
    ),
  );
}

function renderTimeline() {
  const t = T();
  $("timeline").replaceChildren(
    ...HISTORY.map((h) =>
      el("li", { dataset: { year: h.year } }, [
        el("span", { className: "tl-year", text: String(h.year) }),
        el("div", { className: "tl-body" }, [
          el("h3", { text: t.history[h.id].title }),
          el("p", { text: t.history[h.id].text }),
          el("p", { className: "section-sources" }, [`${t.source}: `, ...h.sources.flatMap((s, i) => (i ? [" · ", sourceLink(s)] : [sourceLink(s)]))]),
        ]),
      ]),
    ),
  );
}

const safeUrl = (url) => (typeof url === "string" && /^https:\/\/[^\s]+$/.test(url) ? url : null);

function renderNews() {
  const t = T();
  $("news-updated").textContent = t.newsUpdated(dateText(NEWS_UPDATED, L()));
  $("news-list").replaceChildren(
    ...NEWS.map((n) => {
      const url = safeUrl(n.url);
      return el("li", { className: "news-item", dataset: { news: n.id } }, [
        el("p", { className: "news-meta" }, [el("time", { datetime: n.date, text: dateText(n.date, L()) }), " · ", el("span", { text: n.source })]),
        el("h3", {}, [url ? el("a", { href: url, rel: "noreferrer", text: n.title[L()] }) : n.title[L()]]),
        el("p", { text: n.summary[L()] }),
      ]);
    }),
  );
  $("newsrooms").replaceChildren(...NEWSROOMS.map((r) => el("li", {}, [el("a", { href: safeUrl(r.url[L()]) ?? "#news", rel: "noreferrer", className: "button-link", text: r.name })])));
}

function renderSources() {
  const t = T();
  $("facts-table").tBodies[0].replaceChildren(
    ...FACTS.map((f) =>
      el("tr", { dataset: { fact: f.id } }, [
        el("th", { scope: "row", text: t.facts[f.id] }),
        el("td", { text: factValue(f, L()) + (f.calc ? ` (${t.calc})` : "") }),
        el("td", { text: factWhen(f) }),
        el("td", { text: t.kinds[f.kind] }),
        el("td", {}, [sourceLink(f.source)]),
      ]),
    ),
  );
  $("source-list").replaceChildren(...SOURCES.map((s) => el("li", { id: `source-${s.id}` }, [sourceLink(s.id, s.title), ` – ${s.publisher}, ${t.sourceDate(s.date)}`])));
}

// --- language and deep links ------------------------------------------------------------------------

function renderAll() {
  renderTexts();
  renderSectionSources();
  renderHeadline();
  renderFactRows();
  renderLegend();
  renderCountySelect();
  renderCountyDetail();
  renderCountyTable();
  paintMap();
  renderZoneList();
  renderShareChart();
  renderSpeciesPicker();
  renderSpeciesDetail();
  renderGrowth();
  renderOwners();
  renderBeetleChart();
  renderBeetleButtons();
  renderBeetleReadout();
  renderBeetleTable();
  renderEvents();
  renderTimeline();
  renderNews();
  renderSources();
}

function setLang(lang, { persist = true } = {}) {
  state.lang = LANGS.includes(lang) ? lang : DEFAULT_LANG;
  if (persist) storageSet(KEY_LANG, state.lang);
  renderAll();
}

function applyHash({ scroll = true } = {}) {
  const link = parseHash(window.location.hash);
  if (!link) return;
  if (link.county) selectCounty(link.county, { updateHash: false });
  if (link.species) selectSpecies(link.species, { updateHash: false });
  if (scroll) $(link.section)?.scrollIntoView({ block: "start" });
}

function start() {
  state.lang = pickLang(storageGet(KEY_LANG), navigator.languages);
  for (const button of document.querySelectorAll("[data-lang]")) button.addEventListener("click", () => setLang(button.dataset.lang));
  wireMap();
  wireSpecies();
  wireBeetle();
  renderAll();
  window.addEventListener("hashchange", () => applyHash());
  applyHash();
  // Redraw the bark beetle chart when its width changes (rotation, window resize).
  let frame = 0;
  new ResizeObserver(() => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (beetleSize().w !== beetleWidth) renderBeetleChart();
    });
  }).observe($("beetle-frame"));
  // The map frame keeps its size while loading, so nothing below it moves when it arrives.
  loadMap();
}

start();
