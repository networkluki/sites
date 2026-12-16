// DOM wiring for "How big is the Internet?". Pure logic lives in the other modules; the
// three.js scenes are imported only when WebGL 2 works.
import { DEFAULT_LANG, LANGS, UI, pickLang } from "./i18n.js";
import { FACTS, FACT_BY_ID, HEADLINE_FACTS, SERIES, SERIES_YEARS, SOURCES, SOURCE_BY_ID } from "./facts.js";
import { factValue, factWhen } from "./factformat.js";
import { NBSP, SECONDS_PER_YEAR, bigint, bitrate, byteParts, bytesText, distance, duration, large, ms, num, percent, sci, sig, superscript } from "./format.js";
import { IEC_PREFIXES, SI_PREFIXES, SPEED_UNITS, binaryExcessPercent, parseDecimal, parseSize, parseSpeed } from "./units.js";
import { bluray, compareLength, compareVolume, paper, sand } from "./analogies.js";
import { IPV4_TOTAL, IPV6_PER_IPV4, IPV6_TOTAL, countYears, digitCount, downloadSeconds, energyMWh, ipv6PerMm2, perSeconds, pueBreakdown } from "./calc.js";
import { CITIES, CITY_BY_ID, C_VACUUM_KM_S, EARTH_RADIUS_KM, JOURNEY_HOPS, STRETCH, haversineKm, latencyBudget, parseLatLon, propagationMs } from "./geo.js";
import { DNS_NODES, dnsSteps, upstreamQueries } from "./dns.js";
import { DEMO_NETWORK, shortestPath } from "./graph.js";
import { SCALE_STEPS, moveStep } from "./scale.js";
import { journeyHash, parseHash, stepHash } from "./deeplink.js";
import { QUIZ, score } from "./quiz.js";
import { MARKERS, REGIONS } from "./world.js";

const NS = "sites.internet-size";
const KEY_LANG = `${NS}.lang`;
const UNIVERSE_YEARS = FACT_BY_ID.get("universeAge").value;
const PEAK_FACT = FACT_BY_ID.get("decixPeak");
const PEAK_BPS = PEAK_FACT.value * 1e12;
const JOURNEY_STEPS = JOURNEY_HOPS.length + 1; // the hops out, then "back home"
const PLAY_MS = 1500;

const $ = (id) => document.getElementById(id);
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

const state = {
  lang: DEFAULT_LANG,
  reduced: motionQuery.matches,
  step: 0,
  journey: { from: "stockholm", to: "tokyo", stretch: STRETCH.default, hop: 0, timer: 0 },
  dns: { scenario: "cold", index: 0, timer: 0 },
  growth: { series: "users", year: SERIES_YEARS.max },
  tab: "cable",
  highlight: null,
  broken: new Set(),
  quiz: {},
  started: performance.now(),
  scenes: { scale: null, globe: null, journey: null, inside: null },
};

// --- helpers ---------------------------------------------------------------------------------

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
    // Storage unavailable: the choice lasts for this visit only.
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

const SVG_NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (text !== null) node.textContent = text;
  return node;
}

/** A link to one of our own sources; only https URLs from the list are ever rendered. */
function sourceLink(id, label = null) {
  const source = SOURCE_BY_ID.get(id);
  if (!source || !/^https:\/\//.test(source.url)) return null;
  return el("a", { href: source.url, rel: "noreferrer", text: label ?? source.publisher });
}

/** "6.3 billion people · 2026 · Estimate · ITU" with a link to the source. */
function factChip(id, { withLabel = true } = {}) {
  const fact = FACT_BY_ID.get(id);
  if (!fact) return null;
  const t = T();
  return el("span", { className: "fact", dataset: { fact: id, kind: fact.kind } }, [
    withLabel ? el("span", { className: "fact-label", text: t.facts[id] }) : null,
    el("strong", { className: "fact-value", text: factValue(fact, L()) }),
    el("span", { className: "fact-meta" }, [
      el("span", { text: factWhen(fact, L()) }),
      el("span", { className: `kind kind-${fact.kind}`, text: t.kinds[fact.kind] }),
      sourceLink(fact.source),
    ]),
  ]);
}

/** Width in CSS px available to an SVG, so its text is drawn at its real size. */
function svgWidth(node) {
  const box = node.parentElement;
  const style = getComputedStyle(box);
  const inner = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  return Math.max(240, Math.round(inner || 600));
}

/** Writes a label into an SVG text element, on two lines when it is wider than `max` px. */
function svgLabel(x, y, text, { max, size = 14, className = "" } = {}) {
  const node = svg("text", { x, y, "text-anchor": "middle", class: className });
  const fits = text.length * size * 0.56 <= max;
  const space = text.indexOf(" ", Math.floor(text.length / 2) - 4);
  if (fits || space < 0) {
    node.setAttribute("y", y + size * 0.35);
    node.textContent = text;
    return node;
  }
  node.append(svg("tspan", { x, y: y - size * 0.25 }, text.slice(0, space)), svg("tspan", { x, y: y + size * 0.95 }, text.slice(space + 1)));
  return node;
}

function setError(id, message) {
  const node = $(id);
  node.hidden = !message;
  node.textContent = message || "";
}

function dl(target, rows) {
  target.replaceChildren(...rows.flatMap(([term, value]) => [el("dt", { text: term }), el("dd", { text: value })]));
}

function volumeString(m3) {
  const lang = L();
  if (m3 < 1e-6) return `${sig(m3 * 1e9, lang, 3)}${NBSP}mm³`;
  if (m3 < 1e-3) return `${sig(m3 * 1e6, lang, 3)}${NBSP}cm³`;
  if (m3 < 1) return T().volumeCompare.litres(sig(m3 * 1000, lang, 3));
  if (m3 < 1e9) return `${sig(m3, lang, 3)}${NBSP}m³`;
  return `${large(m3 / 1e9, lang, 3)}${NBSP}km³`;
}

function lengthComparison(metres) {
  const { kind, value } = compareLength(metres);
  if (kind === "metres" || kind === "km" || kind === "invalid") return "";
  return T().lengthCompare[kind](sig(value, L(), 3));
}

/** The three physical analogies for an amount of bytes, as text. */
function analogies(bytes) {
  const t = T();
  const lang = L();
  const s = sand(bytes);
  const v = compareVolume(s.volumeM3);
  const sandComparison = ["pools", "cube", "earths"].includes(v.kind) ? t.volumeCompare[v.kind](sig(v.value, lang, 3)) : "";
  const p = paper(bytes);
  const b = bluray(bytes);
  return {
    sand: t.analogy.sand(volumeString(s.volumeM3), sandComparison),
    paper: p.pages < 1 ? t.analogy.pagePart(percent(p.pages * 100, lang, p.pages < 0.01 ? 2 : 1)) : t.analogy.paper(large(p.pages, lang, 3), distance(p.heightM, lang), lengthComparison(p.heightM)),
    bluray: b.discs < 1 ? t.analogy.discPart(b.discs < 1e-4 ? `${sci(b.discs * 100, lang, 2)}${lang === "sv" ? NBSP : ""}%` : percent(b.discs * 100, lang, 3)) : t.analogy.bluray(large(b.discs, lang, 3), distance(b.heightM, lang), lengthComparison(b.heightM)),
  };
}

// --- static texts --------------------------------------------------------------------------------

function renderTexts() {
  const t = T();
  document.documentElement.lang = state.lang;
  document.title = t.docTitle;
  for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t[node.dataset.i18n];
  for (const node of document.querySelectorAll("[data-i18n-label]")) node.setAttribute("aria-label", t[node.dataset.i18nLabel]);
  for (const node of document.querySelectorAll("[data-text]")) node.replaceChildren(...t.text[node.dataset.text].map((p) => el("p", { text: p })));
  for (const button of document.querySelectorAll("[data-lang]")) button.setAttribute("aria-pressed", String(button.dataset.lang === state.lang));
  $("dns-diagram-title").textContent = t.dnsDiagramTitle;
  $("route-svg-title").textContent = t.routeSvgTitle;
  $("inside-canvas").setAttribute("aria-label", state.tab === "cable" ? t.cableCanvasLabel : t.dcCanvasLabel);
}

/** Fact chips and source lines placed in the page with data-facts / data-sources. */
function renderPlacedFacts() {
  for (const node of document.querySelectorAll("[data-facts]")) node.replaceChildren(...node.dataset.facts.split(" ").map((id) => factChip(id)).filter(Boolean));
  for (const node of document.querySelectorAll("[data-sources]")) {
    const links = node.dataset.sources.split(" ").map((id) => sourceLink(id, SOURCE_BY_ID.get(id)?.title)).filter(Boolean);
    node.replaceChildren(`${T().sourcesLabel}: `, ...links.flatMap((a, i) => (i ? ["; ", a] : [a])));
  }
}

function renderHeadline() {
  $("headline").replaceChildren(...HEADLINE_FACTS.map((id) => el("li", { className: "headline-card" }, [factChip(id)])));
}

// --- live counters ------------------------------------------------------------------------------

const COUNTERS = [
  { id: "searches", perYear: FACT_BY_ID.get("googleSearches").value, bytes: false },
  { id: "ixBytes", perYear: FACT_BY_ID.get("decix2025").value * 1e18, bytes: true },
  { id: "mobileBytes", perYear: FACT_BY_ID.get("mobileTraffic").value * 1e18 * 12, bytes: true },
];

function renderCounters() {
  const t = T();
  $("counters").replaceChildren(
    ...COUNTERS.map((c) =>
      el("li", { className: "counter" }, [
        el("span", { className: "counter-label", text: t.counters[c.id].label }),
        el("strong", { className: "counter-value", id: `counter-${c.id}`, text: "0" }),
        el("span", { className: "counter-since", id: `counter-${c.id}-since` }),
      ]),
    ),
  );
  tickCounters();
}

function tickCounters() {
  const seconds = Math.max(0, (performance.now() - state.started) / 1000);
  const lang = L();
  for (const c of COUNTERS) {
    const value = perSeconds(c.perYear, seconds);
    const node = $(`counter-${c.id}`);
    if (!node) continue;
    node.textContent = c.bytes ? bytesText(value, lang) : `${num(Math.floor(value), lang)} ${T().counters[c.id].unit}`.trim();
    $(`counter-${c.id}-since`).textContent = T().since(T().secondsShort(num(Math.floor(seconds), lang)));
  }
}

// --- no single answer -------------------------------------------------------------------------------

const ANSWER_FACTS = { created: ["datasphere"], moved: ["mobileTraffic", "decix2025"], stored: ["storage2030"], indexed: ["googleIndex", "wayback", "sites", "domains"] };

function renderAnswer() {
  const t = T();
  $("answer-cards").replaceChildren(
    ...Object.entries(ANSWER_FACTS).map(([id, facts]) =>
      el("li", { className: "card", dataset: { answer: id } }, [el("h3", { text: t.answerCards[id].title }), el("p", { text: t.answerCards[id].text }), ...facts.map((f) => factChip(f))]),
    ),
  );
}

// --- scale explorer ------------------------------------------------------------------------------------

function renderScaleList() {
  const t = T();
  $("scale-list").replaceChildren(
    ...SCALE_STEPS.map((s, i) =>
      el("li", {}, [
        el("button", { type: "button", className: "step-button", dataset: { step: s.id, index: i }, "aria-current": i === state.step ? "step" : null, tabindex: i === state.step ? "0" : "-1" }, [
          el("span", { className: `dot basis-${s.basis}`, "aria-hidden": "true" }),
          el("span", { className: "step-name", text: t.steps[s.id].name }),
          el("span", { className: "step-size", text: bytesText(s.bytes, L()) }),
        ]),
      ]),
    ),
  );
  $("assumptions-list").replaceChildren(...Object.values(t.assumptions).map((a) => el("li", { text: a })));
}

function renderScaleDetail() {
  const t = T();
  const lang = L();
  const s = SCALE_STEPS[state.step];
  $("scale-name").textContent = t.steps[s.id].name;
  $("scale-size").textContent = `${bytesText(s.bytes, lang)} = ${s.bytes >= 1e6 ? sci(s.bytes, lang, 3) : num(s.bytes, lang)} byte${lang === "en" && s.bytes !== 1 ? "s" : ""}`;
  $("scale-iec").textContent = byteParts(s.bytes, "iec").power > 0 ? t.sizeIec(bytesText(s.bytes, lang, { system: "iec" })) : "";
  $("scale-basis").replaceChildren(el("span", { className: `dot basis-${s.basis}`, "aria-hidden": "true" }), el("span", { text: t.basis[s.basis] }));
  $("scale-desc").replaceChildren(el("span", { text: t.steps[s.id].desc }), s.fact ? el("span", { className: "inline-source" }, [" ", factChip(s.fact, { withLabel: false })]) : "");
  const a = analogies(s.bytes);
  $("scale-analogies").replaceChildren(
    ...["sand", "paper", "bluray"].flatMap((k) => [el("dt", { text: t.analogyTitles[k] }), el("dd", { text: a[k] })]),
  );
  $("scale-count").textContent = t.stepCount(state.step + 1, SCALE_STEPS.length);
  $("scale-prev").disabled = state.step === 0;
  $("scale-next").disabled = state.step === SCALE_STEPS.length - 1;
  for (const button of document.querySelectorAll("#scale-list .step-button")) {
    const on = Number(button.dataset.index) === state.step;
    if (on) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
    button.tabIndex = on ? 0 : -1;
  }
}

function setStep(index, { focus = false, updateHash = true } = {}) {
  state.step = Math.min(SCALE_STEPS.length - 1, Math.max(0, index));
  renderScaleDetail();
  state.scenes.scale?.setStep(state.step);
  state.scenes.scale?.setLabel(`${T().steps[SCALE_STEPS[state.step].id].name} · ${bytesText(SCALE_STEPS[state.step].bytes, L())}`);
  if (!state.scenes.scale) $("scale-canvas").dataset.targetStep = SCALE_STEPS[state.step].id;
  if (focus) document.querySelector(`#scale-list .step-button[data-index="${state.step}"]`)?.focus();
  if (updateHash) history.replaceState(null, "", stepHash(SCALE_STEPS[state.step].id));
}

function wireScale() {
  $("scale-prev").addEventListener("click", () => setStep(state.step - 1));
  $("scale-next").addEventListener("click", () => setStep(state.step + 1));
  $("scale-list").addEventListener("click", (e) => {
    const button = e.target.closest(".step-button");
    if (button) setStep(Number(button.dataset.index));
  });
  $("scale-list").addEventListener("keydown", (e) => {
    const deltas = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Home: -Infinity, End: Infinity, PageDown: 3, PageUp: -3 };
    if (!(e.key in deltas) || !e.target.closest(".step-button")) return;
    e.preventDefault();
    setStep(moveStep(state.step, deltas[e.key]), { focus: true });
  });
}

// --- globe ----------------------------------------------------------------------------------------------

const regionShare = (region) => FACT_BY_ID.get(region.fact).value;

function renderGlobeTables() {
  const t = T();
  const lang = L();
  $("regions-table").tBodies[0].replaceChildren(
    ...REGIONS.map((r) => {
      const fact = FACT_BY_ID.get(r.fact);
      const v = fact.value;
      const share = typeof v === "object" ? `${num(v.min, lang)}–${percent(v.max, lang)} (${t.sharedRange})` : percent(v, lang);
      return el("tr", {}, [el("th", { scope: "row", text: t.regions[r.id] }), el("td", { text: share }), el("td", {}, [sourceLink(fact.source)])]);
    }),
  );
  $("markers-list").replaceChildren(
    ...MARKERS.map((m) => el("li", {}, [el("span", { className: `swatch ${m.type === "ixp" ? "sw-ixp" : "sw-dc"}`, "aria-hidden": "true" }), ` ${m.name} – ${t.markerTypes[m.type]}`])),
  );
}

function wireGlobe() {
  for (const [id, layer] of [["layer-cables", "cables"], ["layer-pulses", "pulses"], ["layer-ixps", "ixps"], ["layer-dcs", "dcs"], ["layer-users", "users"]]) {
    $(id).addEventListener("change", (e) => state.scenes.globe?.setLayer(layer, e.target.checked));
  }
  $("globe-spin").addEventListener("change", (e) => state.scenes.globe?.setSpin(e.target.checked));
}

// --- packet journey ------------------------------------------------------------------------------------------

function cityOptions(select, selected) {
  select.replaceChildren(...CITIES.map((c) => el("option", { value: c.id, text: c.name[state.lang], selected: c.id === selected })));
}

function journeyBudget() {
  const j = state.journey;
  return latencyBudget(CITY_BY_ID.get(j.from), CITY_BY_ID.get(j.to), j.stretch);
}

function renderJourney() {
  const t = T();
  const lang = L();
  const j = state.journey;
  const b = journeyBudget();
  $("journey-stretch-value").textContent = t.stretchValue(num(j.stretch, lang, { decimals: 1, keepZeros: true }));
  const rows = [
    [t.extras.wifi, `${num(b.extras[0].min, lang)}–${ms(b.extras[0].max, lang)}`, t.basisIllustrative, "illustrative"],
    [t.extras.access, `${num(b.extras[1].min, lang)}–${ms(b.extras[1].max, lang)}`, t.basisIllustrative, "illustrative"],
    [t.hopFibre(distance(b.routeKm * 2000, lang)), ms(b.fibreRttMs, lang), t.basisComputed, "computed"],
    [t.extras.queues, `${num(b.extras[2].min, lang)}–${ms(b.extras[2].max, lang)}`, t.basisIllustrative, "illustrative"],
    [t.extras.server, `${num(b.extras[3].min, lang)}–${ms(b.extras[3].max, lang)}`, t.basisIllustrative, "illustrative"],
  ];
  $("journey-table").tBodies[0].replaceChildren(
    ...rows.map(([name, time, basis, kind]) => el("tr", { dataset: { basis: kind } }, [el("th", { scope: "row", text: name }), el("td", { text: time }), el("td", { text: basis })])),
  );
  dl($("journey-totals"), [
    [t.totals.distance, distance(b.greatCircleKm * 1000, lang)],
    [t.totals.route, distance(b.routeKm * 1000, lang)],
    [t.totals.minRtt, ms(b.minRttMs, lang)],
    [t.totals.typicalRtt, ms(b.typicalRttMs, lang)],
    [t.totals.typicalRange, `${num(Math.round(b.typicalRangeMs[0]), lang)}–${ms(Math.round(b.typicalRangeMs[1]), lang)}`],
  ]);
  $("journey-totals").dataset.minRtt = b.minRttMs.toFixed(2);
  $("journey-formula").textContent = t.journeyFormula(`${num(Math.round(b.speedKmS), lang)} km/s`, distance(b.greatCircleKm * 1000, lang), ms(b.minRttMs, lang));
  renderHop();
}

function renderHop() {
  const t = T();
  const i = state.journey.hop;
  const done = i >= JOURNEY_HOPS.length;
  $("journey-hop-name").textContent = done ? t.hops.device.name : t.hops[JOURNEY_HOPS[i].id].name;
  $("journey-hop-text").textContent = done ? t.journeyDone : t.hops[JOURNEY_HOPS[i].id].text;
  $("journey-prev").disabled = i === 0;
  $("journey-next").disabled = i >= JOURNEY_STEPS - 1;
  $("journey-viewer").dataset.hop = String(i);
  const playing = Boolean(state.journey.timer);
  $("journey-play").setAttribute("aria-pressed", String(playing));
  $("journey-play").textContent = playing ? t.pause : t.play;
}

function setHop(i) {
  state.journey.hop = Math.min(JOURNEY_STEPS - 1, Math.max(0, i));
  const target = state.journey.hop >= JOURNEY_HOPS.length ? 2 : JOURNEY_HOPS[state.journey.hop].at;
  state.scenes.journey?.setProgress(target);
  renderHop();
}

function stopJourney() {
  clearInterval(state.journey.timer);
  state.journey.timer = 0;
}

function setJourney(from, to, { updateHash = true } = {}) {
  stopJourney();
  state.journey.from = from;
  state.journey.to = to;
  state.journey.hop = 0;
  $("journey-from").value = from;
  $("journey-to").value = to;
  state.scenes.journey?.setJourney(CITY_BY_ID.get(from), CITY_BY_ID.get(to));
  renderJourney();
  if (updateHash) history.replaceState(null, "", journeyHash(from, to));
}

function wireJourney() {
  const change = () => {
    let from = $("journey-from").value;
    let to = $("journey-to").value;
    if (!CITY_BY_ID.has(from)) from = "stockholm";
    if (!CITY_BY_ID.has(to)) to = "tokyo";
    if (from === to) {
      to = CITIES.find((c) => c.id !== from).id;
      $("journey-to").value = to;
    }
    setJourney(from, to);
  };
  $("journey-from").addEventListener("change", change);
  $("journey-to").addEventListener("change", change);
  $("journey-stretch").addEventListener("input", (e) => {
    const v = Number(e.target.value);
    state.journey.stretch = Number.isFinite(v) ? Math.min(STRETCH.max, Math.max(STRETCH.min, v)) : STRETCH.default;
    renderJourney();
  });
  $("journey-prev").addEventListener("click", () => {
    stopJourney();
    setHop(state.journey.hop - 1);
  });
  $("journey-next").addEventListener("click", () => {
    stopJourney();
    setHop(state.journey.hop + 1);
  });
  $("journey-play").addEventListener("click", () => {
    if (state.journey.timer) {
      stopJourney();
      renderHop();
      return;
    }
    if (state.journey.hop >= JOURNEY_STEPS - 1) setHop(0);
    state.journey.timer = setInterval(() => {
      if (state.journey.hop >= JOURNEY_STEPS - 1) {
        stopJourney();
        renderHop();
        return;
      }
      setHop(state.journey.hop + 1);
    }, PLAY_MS);
    renderHop();
  });
}

// --- latency calculator --------------------------------------------------------------------------------------

function renderLatency() {
  const t = T();
  const lang = L();
  const mode = document.querySelector('input[name="latency-mode"]:checked')?.value === "coords" ? "coords" : "cities";
  $("latency-cities").hidden = mode !== "cities";
  $("latency-coords").hidden = mode !== "coords";
  let a;
  let b;
  if (mode === "cities") {
    a = CITY_BY_ID.get($("latency-a").value);
    b = CITY_BY_ID.get($("latency-b").value);
  } else {
    a = parseLatLon($("lat-a").value, $("lon-a").value);
    b = parseLatLon($("lat-b").value, $("lon-b").value);
    for (const id of ["lat-a", "lon-a"]) $(id).setAttribute("aria-invalid", String(!a));
    for (const id of ["lat-b", "lon-b"]) $(id).setAttribute("aria-invalid", String(!b));
  }
  const results = $("latency-results");
  if (!a || !b) {
    setError("latency-error", t.coordsError);
    results.replaceChildren();
    delete results.dataset.km;
    return;
  }
  const km = haversineKm(a, b);
  if (km < 0.001) {
    setError("latency-error", t.samePoint);
    results.replaceChildren();
    delete results.dataset.km;
    return;
  }
  setError("latency-error", "");
  const oneWay = propagationMs(km);
  dl(results, [
    [t.results.distance, distance(km * 1000, lang)],
    [t.results.oneWay, ms(oneWay, lang)],
    [t.results.rtt, ms(oneWay * 2, lang)],
    [t.results.vacuum, ms((km / C_VACUUM_KM_S) * 1000, lang)],
  ]);
  results.dataset.km = km.toFixed(1);
  $("latency-formula").textContent = t.latencyFormula;
}

function wireLatency() {
  $("latency-form").addEventListener("input", renderLatency);
  $("latency-form").addEventListener("change", renderLatency);
  $("latency-form").addEventListener("submit", (e) => e.preventDefault());
}

// --- DNS --------------------------------------------------------------------------------------------------------

/** Node positions for the DNS diagram: side by side on wide screens, in columns on phones. */
function dnsLayout(w) {
  if (w >= 560) {
    const box = Math.min(176, Math.round(w * 0.26));
    return { w, h: 300, box, pos: { browser: [w * 0.15, 60], stub: [w * 0.15, 238], recursive: [w * 0.5, 149], root: [w * 0.84, 48], tld: [w * 0.84, 149], authoritative: [w * 0.84, 250] } };
  }
  const box = Math.min(170, Math.round(w * 0.45));
  return { w, h: 470, box, pos: { browser: [w * 0.25, 40], stub: [w * 0.25, 160], recursive: [w * 0.25, 310], root: [w * 0.75, 200], tld: [w * 0.75, 310], authoritative: [w * 0.75, 420] } };
}

function renderDns() {
  const t = T();
  const steps = dnsSteps(state.dns.scenario);
  state.dns.index = Math.min(state.dns.index, steps.length - 1);
  const step = steps[state.dns.index];
  const diagram = $("dns-diagram");
  const title = $("dns-diagram-title");
  const layout = dnsLayout(svgWidth(diagram));
  const DNS_POS = layout.pos;
  diagram.setAttribute("viewBox", `0 0 ${layout.w} ${layout.h}`);
  diagram.replaceChildren(title);
  const defs = svg("defs");
  const marker = svg("marker", { id: "dns-arrow", viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
  marker.append(svg("path", { d: "M0,0 L10,5 L0,10 z", class: "arrow-head" }));
  defs.append(marker);
  diagram.append(defs);
  const links = [["browser", "stub"], ["stub", "recursive"], ["recursive", "root"], ["recursive", "tld"], ["recursive", "authoritative"]];
  for (const [a, b] of links) {
    const [x1, y1] = DNS_POS[a];
    const [x2, y2] = DNS_POS[b];
    diagram.append(svg("line", { x1, y1, x2, y2, class: "dns-link" }));
  }
  if (step.from !== step.to) {
    const [x1, y1] = DNS_POS[step.from];
    const [x2, y2] = DNS_POS[step.to];
    const shorten = (p, q, d) => {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      return [p[0] + ((q[0] - p[0]) * d) / len, p[1] + ((q[1] - p[1]) * d) / len];
    };
    const [sx, sy] = shorten([x1, y1], [x2, y2], 34);
    const [ex, ey] = shorten([x2, y2], [x1, y1], 36);
    diagram.append(svg("line", { x1: sx, y1: sy, x2: ex, y2: ey, class: `dns-message kind-${step.kind}`, "marker-end": "url(#dns-arrow)" }));
    if (!state.reduced) {
      // A dot carries the message along the arrow once; skipped when motion is reduced.
      const dot = svg("circle", { r: 7, cx: 0, cy: 0, class: "dns-packet" });
      const motion = svg("animateMotion", { dur: "0.8s", begin: "indefinite", fill: "freeze", path: `M${sx},${sy} L${ex},${ey}` });
      dot.append(motion);
      diagram.append(dot);
      requestAnimationFrame(() => motion.beginElement?.());
    }
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2;
    diagram.append(svg("text", { x: mx, y: my - 8, class: "dns-kind", "text-anchor": "middle" }, t.dnsKinds[step.kind]));
  }
  for (const id of DNS_NODES) {
    const [x, y] = DNS_POS[id];
    const active = id === step.from || id === step.to;
    const g = svg("g", { class: `dns-node${active ? " active" : ""}`, "data-node": id });
    g.append(svg("rect", { x: x - layout.box / 2, y: y - 25, width: layout.box, height: 50, rx: 10 }));
    g.append(svgLabel(x, y, t.dnsNodes[id], { max: layout.box - 14 }));
    diagram.append(g);
  }
  $("dns-text").textContent = t.dnsSteps[step.id];
  $("dns-count").textContent = t.dnsStepLabel(state.dns.index + 1, steps.length);
  $("dns-prev").disabled = state.dns.index === 0;
  $("dns-next").disabled = state.dns.index === steps.length - 1;
  diagram.dataset.step = step.id;
  $("dns-list").replaceChildren(
    ...steps.map((s, i) => el("li", { className: i === state.dns.index ? "current" : "", "aria-current": i === state.dns.index ? "step" : null, text: t.dnsSteps[s.id] })),
    el("li", { className: "summary", text: `${t.dnsSummary(upstreamQueries(state.dns.scenario))} ${t.dnsAddressNote}` }),
  );
  const playing = Boolean(state.dns.timer);
  $("dns-play").setAttribute("aria-pressed", String(playing));
  $("dns-play").textContent = playing ? t.pause : t.play;
}

function stopDns() {
  clearInterval(state.dns.timer);
  state.dns.timer = 0;
}

function wireDns() {
  for (const radio of document.querySelectorAll('input[name="dns-scenario"]')) {
    radio.addEventListener("change", () => {
      stopDns();
      state.dns.scenario = ["cold", "warm", "expired"].includes(radio.value) ? radio.value : "cold";
      state.dns.index = 0;
      renderDns();
    });
  }
  $("dns-prev").addEventListener("click", () => {
    stopDns();
    state.dns.index = Math.max(0, state.dns.index - 1);
    renderDns();
  });
  $("dns-next").addEventListener("click", () => {
    stopDns();
    state.dns.index += 1;
    renderDns();
  });
  $("dns-play").addEventListener("click", () => {
    if (state.dns.timer) {
      stopDns();
      renderDns();
      return;
    }
    const total = dnsSteps(state.dns.scenario).length;
    if (state.dns.index >= total - 1) state.dns.index = 0;
    state.dns.timer = setInterval(() => {
      if (state.dns.index >= dnsSteps(state.dns.scenario).length - 1) {
        stopDns();
      } else {
        state.dns.index += 1;
      }
      renderDns();
    }, PLAY_MS);
    renderDns();
  });
}

// --- growth chart ----------------------------------------------------------------------------------------------

const CHART = { right: 16, top: 18, bottom: 36 };

function seriesValueText(series, value) {
  const fake = { id: series.id, value, unit: series.unit, kind: series.kind, period: null, bound: null };
  return factValue(fake, L());
}

function niceMax(v) {
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function renderGrowthControls() {
  const t = T();
  const box = $("growth-series");
  const legend = box.querySelector("legend");
  box.replaceChildren(
    legend,
    ...SERIES.map((s) =>
      el("label", { className: "check" }, [el("input", { type: "radio", name: "growth-series", value: s.id, checked: s.id === state.growth.series }), " ", el("span", { text: t.series[s.id].name })]),
    ),
  );
}

function renderGrowth() {
  const t = T();
  const lang = L();
  const series = SERIES.find((s) => s.id === state.growth.series) ?? SERIES[0];
  const year = state.growth.year;
  $("growth-year-value").textContent = String(year);
  const chart = $("growth-chart");
  const title = $("growth-chart-title");
  title.textContent = t.series[series.id].name;
  chart.replaceChildren(title);
  const { right, top, bottom } = CHART;
  const x0 = SERIES_YEARS.min;
  const x1 = SERIES_YEARS.max;
  const max = niceMax(Math.max(...series.points.map((p) => p.value)));
  const tickText = (v) => (series.unit.startsWith("percent") ? percent(v, lang) : series.unit === "EBPerYear" ? `${num(v, lang)} EB` : large(v, lang, 2));
  const w = svgWidth(chart);
  const h = Math.max(220, Math.min(320, Math.round(w * 0.45)));
  const left = Math.max(...[0, 1, 2, 3, 4].map((k) => tickText((max * k) / 4).length)) * 7.4 + 16;
  const yearStep = (w - left - right) / (x1 - x0) >= 40 ? 1 : (w - left - right) / (x1 - x0) >= 21 ? 2 : 4;
  chart.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const X = (yr) => left + ((yr - x0) / (x1 - x0)) * (w - left - right);
  const Y = (v) => h - bottom - (v / max) * (h - top - bottom);
  for (let k = 0; k <= 4; k += 1) {
    const v = (max * k) / 4;
    chart.append(svg("line", { x1: left, x2: w - right, y1: Y(v), y2: Y(v), class: "grid" }));
    chart.append(svg("text", { x: left - 8, y: Y(v) + 4, class: "axis", "text-anchor": "end" }, tickText(v)));
  }
  for (let yr = x0; yr <= x1; yr += 1) {
    chart.append(svg("line", { x1: X(yr), x2: X(yr), y1: h - bottom, y2: h - bottom + 5, class: "tick" }));
    if ((yr - x0) % yearStep === 0) chart.append(svg("text", { x: X(yr), y: h - bottom + 20, class: "axis", "text-anchor": "middle" }, String(yr)));
  }
  chart.append(svg("rect", { x: X(year) + 4, y: top, width: Math.max(0, w - right - X(year) - 4), height: h - top - bottom, class: "future" }));
  const shown = series.points.filter((p) => p.year <= year);
  for (let i = 1; i < shown.length; i += 1) {
    if (shown[i].year - shown[i - 1].year !== 1) continue; // a gap stays a gap
    chart.append(svg("line", { x1: X(shown[i - 1].year), y1: Y(shown[i - 1].value), x2: X(shown[i].year), y2: Y(shown[i].value), class: "series-line" }));
  }
  for (const p of shown) chart.append(svg("circle", { cx: X(p.year), cy: Y(p.value), r: 5.5, class: `series-dot${p.year === year ? " current" : ""}`, "data-year": p.year }));
  chart.dataset.points = String(shown.length);
  $("growth-caption").textContent = `${t.growthCaption(t.series[series.id].name, x0, x1)} ${t.series[series.id].note}`;
  const exact = series.points.find((p) => p.year === year);
  const when = (p) => (p.period ? t.periodText(p.period, p.year) : String(p.year));
  const readout = $("growth-readout");
  if (exact) readout.textContent = t.growthReadout(t.series[series.id].name, seriesValueText(series, exact.value), when(exact));
  else if (shown.length) {
    const last = shown[shown.length - 1];
    readout.textContent = `${t.growthGap(year)} ${t.growthReadout(t.series[series.id].name, seriesValueText(series, last.value), when(last))}`;
  } else readout.textContent = t.growthEmpty;
  readout.dataset.year = String(year);
  readout.dataset.gap = String(!exact);
  $("growth-table").tBodies[0].replaceChildren(
    ...series.points.map((p) => el("tr", {}, [el("th", { scope: "row", text: when(p) }), el("td", { text: seriesValueText(series, p.value) }), el("td", {}, [sourceLink(p.source)])])),
  );
}

function wireGrowth() {
  $("growth-series").addEventListener("change", (e) => {
    if (e.target.name !== "growth-series") return;
    state.growth.series = SERIES.some((s) => s.id === e.target.value) ? e.target.value : SERIES[0].id;
    renderGrowth();
  });
  $("growth-year").addEventListener("input", (e) => {
    const y = Math.round(Number(e.target.value));
    state.growth.year = Number.isFinite(y) ? Math.min(SERIES_YEARS.max, Math.max(SERIES_YEARS.min, y)) : SERIES_YEARS.max;
    renderGrowth();
  });
}

// --- inside: cable and data centre -------------------------------------------------------------------------------

const CABLE_ORDER = ["armour", "sheath", "steel", "copper", "barrier", "tube", "fibres"];
const DC_ORDER = ["racks", "servers", "cold", "hot", "cooling", "power", "network"];

function partList(target, ids, texts) {
  target.replaceChildren(
    ...ids.map((id) =>
      el("li", {}, [
        el("button", { type: "button", className: "part-button", dataset: { part: id }, "aria-pressed": String(state.highlight === id) }, [el("span", { className: "part-name", text: texts[id].name })]),
        el("p", { text: texts[id].text }),
      ]),
    ),
  );
}

function renderInside() {
  const t = T();
  partList($("cable-layers"), CABLE_ORDER, t.cableLayers);
  partList($("dc-parts"), DC_ORDER, t.dcParts);
  $("cable-facts").replaceChildren(...["cables", "cablesPlanned", "cableKm", "dunantCapacity", "dunantPairs", "repeaterSpacing"].map((id) => factChip(id)));
  $("energy-facts").replaceChildren(...["pueAverage", "pueGoogle", "dcElectricity", "dcShare", "dcElectricity2030", "networkElectricity", "networkShare"].map((id) => factChip(id)));
  $("cable-facts").hidden = state.tab !== "cable";
  $("pue-block").hidden = state.tab !== "datacentre";
  renderPue();
}

function setTab(tab, { focus = false } = {}) {
  state.tab = tab === "datacentre" ? "datacentre" : "cable";
  state.highlight = null;
  for (const id of ["cable", "datacentre"]) {
    const on = id === state.tab;
    const button = $(`tab-${id}`);
    button.setAttribute("aria-selected", String(on));
    button.tabIndex = on ? 0 : -1;
    $(id).hidden = !on;
    if (on && focus) button.focus();
  }
  $("inside-canvas").setAttribute("aria-label", state.tab === "cable" ? T().cableCanvasLabel : T().dcCanvasLabel);
  state.scenes.inside?.setMode(state.tab);
  renderInside();
}

function renderPue() {
  const t = T();
  const lang = L();
  const pue = Number($("pue-value").value);
  $("pue-value-out").textContent = num(pue, lang, { decimals: 2, keepZeros: true });
  const it = parseDecimal($("pue-it").value);
  const valid = Number.isFinite(it) && it >= 1 && it <= 1_000_000;
  $("pue-it").setAttribute("aria-invalid", String(!valid));
  const results = $("pue-results");
  if (!valid) {
    setError("pue-error", t.pueError);
    results.replaceChildren();
    return;
  }
  setError("pue-error", "");
  const r = pueBreakdown(it, pue);
  dl(results, [
    [t.pueResults.total, `${num(r.totalKw, lang, { decimals: 1 })}${NBSP}kW`],
    [t.pueResults.overhead, `${num(r.overheadKw, lang, { decimals: 1 })}${NBSP}kW`],
    [t.pueResults.share, percent(r.overheadShare * 100, lang, 1)],
    [t.pueResults.year, `${num(energyMWh(r.totalKw, 8766), lang)}${NBSP}MWh`],
  ]);
  results.dataset.total = r.totalKw.toFixed(2);
}

function wireInside() {
  const tabs = [$("tab-cable"), $("tab-datacentre")];
  for (const tab of tabs) {
    tab.addEventListener("click", () => setTab(tab.id.replace("tab-", "")));
    tab.addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === "Home" ? "cable" : e.key === "End" ? "datacentre" : state.tab === "cable" ? "datacentre" : "cable";
      setTab(next, { focus: true });
    });
  }
  for (const list of [$("cable-layers"), $("dc-parts")]) {
    list.addEventListener("click", (e) => {
      const button = e.target.closest(".part-button");
      if (!button) return;
      const id = button.dataset.part;
      state.highlight = state.highlight === id ? null : id;
      if (state.highlight === "armour") {
        $("cable-armour").checked = true;
        state.scenes.inside?.setArmour(true);
      }
      state.scenes.inside?.setHighlight(state.highlight);
      for (const b of document.querySelectorAll(".part-button")) b.setAttribute("aria-pressed", String(b.dataset.part === state.highlight));
    });
  }
  $("cable-armour").addEventListener("change", (e) => state.scenes.inside?.setArmour(e.target.checked));
  $("pue-form").addEventListener("input", renderPue);
  $("pue-form").addEventListener("submit", (e) => e.preventDefault());
}

// --- routing -------------------------------------------------------------------------------------------------------

function renderRouting() {
  const t = T();
  const lang = L();
  $("routing-facts").replaceChildren(...["ases", "transitAses", "bgpRoutes", "rootIdentities"].map((id) => factChip(id)));
  const path = shortestPath(DEMO_NETWORK, DEMO_NETWORK.from, DEMO_NETWORK.to, state.broken);
  const onPath = new Set(path?.links ?? []);
  const nodeOnPath = new Set(path?.nodes ?? []);
  const drawing = $("route-svg");
  const title = $("route-svg-title");
  const w = svgWidth(drawing);
  const narrow = w < 520;
  const h = narrow ? 470 : 320;
  drawing.setAttribute("viewBox", `0 0 ${w} ${h}`);
  drawing.replaceChildren(title);
  // Wide: the layout as drawn (600 × 320), stretched to the width. Narrow: turned on its side.
  const NARROW = { A: [0.5, 50], B: [0.15, 160], C: [0.13, 320], D: [0.85, 160], F: [0.85, 320], E: [0.5, 420] };
  const place = (n) => (narrow ? { id: n.id, x: w * NARROW[n.id][0], y: NARROW[n.id][1] } : { id: n.id, x: 30 + ((n.x - 40) / 530) * (w - 60), y: n.y });
  const pos = new Map(DEMO_NETWORK.nodes.map((n) => [n.id, place(n)]));
  for (const link of DEMO_NETWORK.links) {
    const a = pos.get(link.a);
    const b = pos.get(link.b);
    const broken = state.broken.has(link.id);
    drawing.append(svg("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: `route-link${onPath.has(link.id) ? " on-path" : ""}${broken ? " broken" : ""}`, "data-link": link.id }));
    // On narrow screens the cost sits a little nearer the upper node, clear of the nodes below.
    const along = narrow ? 0.4 : 0.5;
    const mx = a.x + (b.x - a.x) * along;
    const my = a.y + (b.y - a.y) * along;
    drawing.append(svg("rect", { x: mx - 26, y: my - 13, width: 52, height: 24, rx: 6, class: `route-cost${broken ? " broken" : ""}` }));
    drawing.append(svg("text", { x: mx, y: my + 4, class: "route-cost-text", "text-anchor": "middle" }, broken ? "✕" : `${link.ms} ms`));
  }
  for (const node of DEMO_NETWORK.nodes.map(place)) {
    const g = svg("g", { class: `route-node${nodeOnPath.has(node.id) ? " on-path" : ""}` });
    g.append(svg("circle", { cx: node.x, cy: node.y, r: 24 }));
    g.append(svg("text", { x: node.x, y: node.y + 6, "text-anchor": "middle", class: "route-node-id" }, node.id));
    // Names are drawn next to the nodes when there is room; the legend below always lists them.
    if (!narrow) g.append(svg("text", { x: node.x, y: node.y + (node.y > 200 ? 44 : -33), "text-anchor": "middle", class: "route-node-name" }, t.routeNodes[node.id].split(": ")[1]));
    drawing.append(g);
  }
  $("route-links").replaceChildren(
    ...DEMO_NETWORK.links.map((link) =>
      el("button", { type: "button", className: "link-button", dataset: { link: link.id }, "aria-pressed": String(state.broken.has(link.id)) }, [
        el("span", { text: t.routeLinkLabel(link.a, link.b, num(link.ms, lang)) }),
        state.broken.has(link.id) ? el("span", { className: "broken-tag", text: ` (${t.routeBroken})` }) : null,
      ]),
    ),
  );
  $("route-legend").textContent = Object.values(t.routeNodes).join(" · ");
  const readout = $("route-readout");
  readout.textContent = path ? t.routePath(path.nodes.join(" → "), num(path.cost, lang)) : t.routeNone;
  readout.dataset.path = path ? path.nodes.join("") : "";
}

function wireRouting() {
  $("route-links").addEventListener("click", (e) => {
    const button = e.target.closest(".link-button");
    if (!button) return;
    const id = button.dataset.link;
    if (!DEMO_NETWORK.links.some((l) => l.id === id)) return;
    if (state.broken.has(id)) state.broken.delete(id);
    else state.broken.add(id);
    renderRouting();
    document.querySelector(`#route-links .link-button[data-link="${id}"]`)?.focus();
  });
  $("route-reset").addEventListener("click", () => {
    state.broken.clear();
    renderRouting();
  });
}

// --- addresses ------------------------------------------------------------------------------------------------------

function renderAddresses() {
  const t = T();
  const lang = L();
  const v4digits = digitCount(IPV4_TOTAL);
  const v6digits = digitCount(IPV6_TOTAL);
  const row = (text, digits, cls) =>
    el("div", { className: `ip-row ${cls}` }, [
      el("p", { className: "ip-text", text }),
      el("div", { className: "ip-bar", role: "img", "aria-label": t.ipBarLabel(digits) }, [el("span", { className: "ip-fill", dataset: { digits } })]),
    ]);
  const box = $("ip-compare");
  box.replaceChildren(
    row(t.ipRows.ipv4(bigint(IPV4_TOTAL, lang), v4digits), v4digits, "v4"),
    row(t.ipRows.ipv6(bigint(IPV6_TOTAL, lang), v6digits), v6digits, "v6"),
    el("p", { className: "ip-ratio", text: t.ipRows.ratio(sci(Number(IPV6_PER_IPV4), lang, 3)) }),
    el("div", { className: "fact-row" }, [factChip("ipv4"), factChip("ipv6"), factChip("ipv4Exhausted"), factChip("ipv6Share")]),
  );
  for (const fill of box.querySelectorAll(".ip-fill")) fill.style.setProperty("--share", String(Number(fill.dataset.digits) / v6digits));
  renderCount();
  const ratioM3 = (Number(IPV6_PER_IPV4) * 1e-9);
  const earthM3 = (4 / 3) * Math.PI * (EARTH_RADIUS_KM * 1000) ** 3;
  dl($("ip-analogies"), [
    [t.ipAnalogies.sandTitle, t.ipAnalogies.sand(volumeString(ratioM3), percent((ratioM3 / earthM3) * 100, lang, 1))],
    [t.ipAnalogies.surfaceTitle, t.ipAnalogies.surface(large(ipv6PerMm2(EARTH_RADIUS_KM * 1000), lang, 2))],
  ]);
}

function renderCount() {
  const t = T();
  const lang = L();
  const text = $("count-rate").value.trim().replace(/[\s ]/g, "");
  const valid = /^\d{1,13}$/.test(text) && Number(text) >= 1 && Number(text) <= 1e12;
  $("count-rate").setAttribute("aria-invalid", String(!valid));
  const results = $("count-results");
  if (!valid) {
    setError("count-error", t.countError);
    results.replaceChildren();
    return;
  }
  setError("count-error", "");
  const rate = Number(text);
  const v4 = countYears(IPV4_TOTAL, rate) * SECONDS_PER_YEAR;
  const v6Years = countYears(IPV6_TOTAL, rate);
  dl(results, [
    [t.countResults.ipv4, duration(v4, lang)],
    [t.countResults.ipv6, duration(v6Years * SECONDS_PER_YEAR, lang)],
    [t.countResults.universe, t.universeTimes(large(v6Years / UNIVERSE_YEARS, lang, 3))],
  ]);
  results.dataset.v4Seconds = String(Math.round(v4));
}

// --- download ---------------------------------------------------------------------------------------------------------

const DOWNLOAD_OPTIONS = ["film", "bluray", "googleIndex", "ixDay", "ixYear", "mobileMonth", "datasphere"];

function renderDownloadControls() {
  const t = T();
  const what = $("download-what");
  const current = what.value || "googleIndex";
  what.replaceChildren(
    ...DOWNLOAD_OPTIONS.map((id) => el("option", { value: id, text: t.steps[id].name, selected: id === current })),
    el("option", { value: "custom", text: t.customOption, selected: current === "custom" }),
  );
  const unit = $("download-unit");
  const u = unit.value || "mbit";
  unit.replaceChildren(...SPEED_UNITS.map((s) => el("option", { value: s.id, text: s.label, selected: s.id === u })));
}

function renderDownload() {
  const t = T();
  const lang = L();
  const what = $("download-what").value;
  const custom = what === "custom";
  $("download-custom-field").hidden = !custom;
  const step = SCALE_STEPS.find((s) => s.id === what);
  const bytes = custom ? parseSize($("download-custom").value) : step?.bytes ?? null;
  const bps = parseSpeed($("download-speed").value, $("download-unit").value);
  $("download-custom").setAttribute("aria-invalid", String(custom && bytes === null));
  $("download-speed").setAttribute("aria-invalid", String(bps === null));
  const results = $("download-results");
  const problems = [];
  if (bytes === null) problems.push(t.sizeError);
  if (bps === null) problems.push(t.speedError);
  if (problems.length) {
    setError("download-error", problems.join(" "));
    results.replaceChildren();
    delete results.dataset.seconds;
    return;
  }
  setError("download-error", "");
  const seconds = downloadSeconds(bytes, bps);
  const years = seconds / SECONDS_PER_YEAR;
  const rows = [
    [t.downloadResults.size, `${bytesText(bytes, lang)} (${bytesText(bytes, lang, { system: "iec" })})`],
    [t.downloadResults.time, duration(seconds, lang)],
    [t.downloadResults.peak(factValue(PEAK_FACT, lang), factWhen(PEAK_FACT, lang)), duration(downloadSeconds(bytes, PEAK_BPS), lang)],
  ];
  if (years >= 1e6) rows.push([t.downloadResults.universe, t.universeTimes(large(years / UNIVERSE_YEARS, lang, 3))]);
  dl(results, rows);
  results.dataset.seconds = String(seconds);
  results.dataset.speed = bitrate(bps, "en");
}

function wireDownload() {
  $("download-form").addEventListener("input", renderDownload);
  $("download-form").addEventListener("change", renderDownload);
  $("download-form").addEventListener("submit", (e) => e.preventDefault());
}

// --- compare ------------------------------------------------------------------------------------------------------------

function renderCompareControls() {
  const t = T();
  for (const [id, fallback] of [["compare-a", "film"], ["compare-b", "datasphere"]]) {
    const select = $(id);
    const current = select.value || fallback;
    select.replaceChildren(
      ...SCALE_STEPS.map((s) => el("option", { value: s.id, text: `${t.steps[s.id].name} (${bytesText(s.bytes, L())})`, selected: s.id === current })),
      el("option", { value: "custom", text: t.customOption, selected: current === "custom" }),
    );
  }
}

function compareSide(selectId, customId) {
  const t = T();
  const id = $(selectId).value;
  const custom = id === "custom";
  $(customId).hidden = !custom;
  if (custom) {
    const bytes = parseSize($(customId).value);
    $(customId).setAttribute("aria-invalid", String(bytes === null));
    return bytes === null ? null : { bytes, name: bytesText(bytes, L()) };
  }
  const step = SCALE_STEPS.find((s) => s.id === id) ?? SCALE_STEPS[0];
  return { bytes: step.bytes, name: t.steps[step.id].name };
}

function renderCompare() {
  const t = T();
  const lang = L();
  const a = compareSide("compare-a", "compare-a-custom");
  const b = compareSide("compare-b", "compare-b-custom");
  const ratioNode = $("compare-ratio");
  if (!a || !b) {
    setError("compare-error", t.sizeError);
    ratioNode.textContent = "";
    $("compare-cols").replaceChildren();
    delete ratioNode.dataset.ratio;
    return;
  }
  setError("compare-error", "");
  const ratio = b.bytes / a.bytes;
  const ratioText = (x) => (x >= 1e6 ? large(x, lang, 3) : sig(x, lang, 3));
  ratioNode.textContent = Math.abs(ratio - 1) < 1e-12 ? t.compareSame : ratio > 1 ? t.compareRatio(a.name, b.name, ratioText(ratio)) : t.compareSmaller(a.name, b.name, ratioText(1 / ratio));
  ratioNode.dataset.ratio = String(ratio);
  const column = (side) => {
    const an = analogies(side.bytes);
    return el("article", { className: "compare-col" }, [
      el("h3", { text: side.name }),
      el("p", { className: "big", text: bytesText(side.bytes, lang) }),
      el("dl", { className: "analogies" }, ["sand", "paper", "bluray"].flatMap((k) => [el("dt", { text: t.analogyTitles[k] }), el("dd", { text: an[k] })])),
    ]);
  };
  $("compare-cols").replaceChildren(column(a), column(b));
}

function wireCompare() {
  $("compare-form").addEventListener("input", renderCompare);
  $("compare-form").addEventListener("change", renderCompare);
  $("compare-form").addEventListener("submit", (e) => e.preventDefault());
}

// --- explanations, glossary, prefixes ------------------------------------------------------------------------------------

function renderExplain() {
  const t = T();
  const lang = L();
  $("explain-articles").replaceChildren(
    ...t.articles.map((a) =>
      el("article", { className: "article", id: `explain-${a.id}` }, [
        el("h3", { text: a.title }),
        ...a.paras.map((p) => el("p", { text: p })),
        a.id === "energy" ? el("div", { className: "fact-row" }, ["dcElectricity", "dcShare", "networkElectricity"].map((id) => factChip(id))) : null,
        a.id === "deep" ? el("p", {}, [sourceLink("tor-metrics", "Tor Metrics")]) : null,
      ]),
    ),
  );
  $("prefix-table").tBodies[0].replaceChildren(
    ...SI_PREFIXES.map((si, i) => {
      const iec = IEC_PREFIXES[i];
      return el("tr", {}, [
        el("td", { text: `${si.symbol}B (${si.name}byte) = 10${superscript(si.exp10)}` }),
        el("td", { text: iec ? `${iec.symbol}B (${iec.name}byte) = 2${superscript(iec.exp2)}` : "–" }),
        el("td", { text: iec ? percent(binaryExcessPercent(i), lang, 1) : "–" }),
      ]);
    }),
  );
  $("glossary-list").replaceChildren(...t.glossary.flatMap((g) => [el("dt", { text: g.term }), el("dd", { text: g.def })]));
}

// --- quiz -------------------------------------------------------------------------------------------------------------------

function renderQuiz() {
  const t = T();
  $("quiz-list").replaceChildren(
    ...QUIZ.map((q, n) => {
      const text = t.quiz[q.id];
      const chosen = state.quiz[q.id];
      const answered = chosen !== undefined;
      const fieldset = el("fieldset", { className: "quiz-q", dataset: { q: q.id } }, [
        el("legend", { text: `${n + 1}. ${text.q}` }),
        ...text.options.map((option, i) =>
          el("label", { className: `check${answered && i === q.answer ? " right" : ""}${answered && i === chosen && i !== q.answer ? " wrong" : ""}` }, [
            el("input", { type: "radio", name: `quiz-${q.id}`, value: String(i), checked: answered ? i === chosen : false, disabled: answered }),
            " ",
            el("span", { text: option }),
          ]),
        ),
      ]);
      const feedback = el("div", { className: "quiz-feedback", "aria-live": "polite" });
      if (answered) {
        const right = chosen === q.answer;
        feedback.append(
          el("p", { className: right ? "ok" : "bad", text: right ? t.quizCorrect : t.quizWrong(text.options[q.answer]) }),
          el("p", { text: text.explain }),
        );
        const fact = q.fact ? FACT_BY_ID.get(q.fact) : null;
        if (fact) feedback.append(el("p", { className: "quiz-source" }, [`${t.source}: `, sourceLink(fact.source, SOURCE_BY_ID.get(fact.source).title)]));
      }
      return el("li", {}, [fieldset, answered ? null : el("button", { type: "button", className: "quiz-check", dataset: { q: q.id }, text: t.quizCheck }), feedback]);
    }),
  );
  const answeredCount = Object.keys(state.quiz).length;
  const s = score(state.quiz);
  $("quiz-score").textContent = answeredCount ? t.quizScore(s.correct, s.total, answeredCount) : "";
}

function wireQuiz() {
  $("quiz-list").addEventListener("click", (e) => {
    const button = e.target.closest(".quiz-check");
    if (!button) return;
    const q = QUIZ.find((x) => x.id === button.dataset.q);
    if (!q) return;
    const picked = document.querySelector(`input[name="quiz-${q.id}"]:checked`);
    const li = button.closest("li");
    if (!picked) {
      li.querySelector(".quiz-feedback").replaceChildren(el("p", { className: "bad", text: T().quizChoose }));
      return;
    }
    const index = Number(picked.value);
    if (!Number.isInteger(index) || index < 0 || index > 3) return;
    state.quiz[q.id] = index;
    renderQuiz();
    const feedback = document.querySelector(`.quiz-q[data-q="${q.id}"]`)?.closest("li")?.querySelector(".quiz-feedback");
    if (feedback) {
      feedback.tabIndex = -1;
      feedback.focus();
    }
  });
  $("quiz-form").addEventListener("submit", (e) => e.preventDefault());
  $("quiz-reset").addEventListener("click", () => {
    state.quiz = {};
    renderQuiz();
  });
}

// --- sources ------------------------------------------------------------------------------------------------------------------

function renderSources() {
  const t = T();
  $("facts-table").tBodies[0].replaceChildren(
    ...FACTS.map((f) =>
      el("tr", { dataset: { fact: f.id } }, [
        el("th", { scope: "row", text: t.facts[f.id] }),
        el("td", { text: factValue(f, L()) }),
        el("td", { text: factWhen(f, L()) }),
        el("td", { text: t.kinds[f.kind] }),
        el("td", {}, [sourceLink(f.source)]),
      ]),
    ),
  );
  $("source-list").replaceChildren(
    ...SOURCES.map((s) => el("li", { id: `source-${s.id}` }, [sourceLink(s.id, s.title), ` – ${s.publisher}, ${t.sourceDate(s.date)}`])),
  );
}

// --- language -----------------------------------------------------------------------------------------------------------------

function renderAll() {
  renderTexts();
  renderHeadline();
  renderPlacedFacts();
  renderCounters();
  renderAnswer();
  renderScaleList();
  renderScaleDetail();
  renderGlobeTables();
  cityOptions($("journey-from"), state.journey.from);
  cityOptions($("journey-to"), state.journey.to);
  const la = $("latency-a").value || "stockholm";
  const lb = $("latency-b").value || "newyork";
  cityOptions($("latency-a"), la);
  cityOptions($("latency-b"), lb);
  renderJourney();
  renderLatency();
  renderDns();
  renderGrowthControls();
  renderGrowth();
  renderInside();
  renderRouting();
  renderAddresses();
  renderDownloadControls();
  renderDownload();
  renderCompareControls();
  renderCompare();
  renderExplain();
  renderQuiz();
  renderSources();
}

function setLang(lang, { persist = true } = {}) {
  state.lang = LANGS.includes(lang) ? lang : DEFAULT_LANG;
  if (persist) storageSet(KEY_LANG, state.lang);
  renderAll();
}

// --- deep links ---------------------------------------------------------------------------------------------------------------

function applyHash({ scroll = true } = {}) {
  const link = parseHash(window.location.hash);
  if (!link) return;
  if (link.step) setStep(SCALE_STEPS.findIndex((s) => s.id === link.step), { updateHash: false });
  if (link.from) setJourney(link.from, link.to, { updateHash: false });
  if (link.section === "cable" || link.section === "datacentre") setTab(link.section);
  if (scroll && (link.step || link.from)) $(link.section)?.scrollIntoView({ block: "start" });
}

// --- WebGL ----------------------------------------------------------------------------------------------------------------------

const VIEWERS = ["scale", "globe", "journey", "inside"];

function hasWebGL2() {
  try {
    if (typeof window.WebGL2RenderingContext === "undefined") return false;
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

function showFallback() {
  for (const id of VIEWERS) {
    $(`${id}-viewer`).dataset.state = "unsupported";
    $(`${id}-fallback`).hidden = false;
    $(`${id}-status`).hidden = true;
  }
  for (const id of ["layer-cables", "layer-pulses", "layer-ixps", "layer-dcs", "layer-users", "globe-spin", "cable-armour"]) $(id).disabled = true;
  $("globe-canvas").removeAttribute("tabindex");
  $("inside-canvas").removeAttribute("tabindex");
}

function disposeScenes() {
  for (const key of Object.keys(state.scenes)) {
    state.scenes[key]?.dispose();
    state.scenes[key] = null;
  }
}

async function bootScenes() {
  if (!hasWebGL2()) {
    showFallback();
    return;
  }
  try {
    const [{ createScale }, { createGlobe }, { createInside }] = await Promise.all([import("./scale-scene.js"), import("./globe-scene.js"), import("./inside-scene.js")]);
    const dark = darkQuery.matches;
    const overlay = el("div", { className: "scale-labels", "aria-hidden": "true" });
    $("scale-viewer").append(overlay);
    state.scenes.scale = createScale($("scale-canvas"), overlay, { steps: SCALE_STEPS, reduced: state.reduced, dark });
    state.scenes.scale.setStep(state.step, { instant: true });
    state.scenes.scale.setLabel(`${T().steps[SCALE_STEPS[state.step].id].name} · ${bytesText(SCALE_STEPS[state.step].bytes, L())}`);
    state.scenes.globe = createGlobe($("globe-canvas"), {
      mode: "overview",
      reduced: state.reduced,
      dark,
      regions: REGIONS.map((r) => ({ lat: r.lat, lon: r.lon, share: regionShare(r) })),
    });
    state.scenes.globe.setSpin($("globe-spin").checked);
    for (const [id, layer] of [["layer-cables", "cables"], ["layer-pulses", "pulses"], ["layer-ixps", "ixps"], ["layer-dcs", "dcs"], ["layer-users", "users"]]) state.scenes.globe.setLayer(layer, $(id).checked);
    state.scenes.journey = createGlobe($("journey-canvas"), { mode: "journey", reduced: state.reduced, dark, hops: JOURNEY_HOPS });
    state.scenes.journey.setJourney(CITY_BY_ID.get(state.journey.from), CITY_BY_ID.get(state.journey.to));
    state.scenes.inside = createInside($("inside-canvas"), { reduced: state.reduced, dark });
    state.scenes.inside.setMode(state.tab);
    state.scenes.inside.setArmour($("cable-armour").checked);
    for (const id of VIEWERS) {
      const canvas = $(`${id}-canvas`);
      canvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault();
        $(`${id}-status`).hidden = false;
        $(`${id}-status`).textContent = T().contextLost;
      });
      canvas.addEventListener("webglcontextrestored", () => {
        $(`${id}-status`).hidden = true;
        state.scenes[id]?.view.invalidate();
      });
      $(`${id}-viewer`).dataset.state = "ready";
      $(`${id}-status`).hidden = true;
    }
  } catch {
    disposeScenes();
    showFallback();
  }
}

// --- start ------------------------------------------------------------------------------------------------------------------------

function start() {
  const stored = storageGet(KEY_LANG);
  state.lang = pickLang(stored, navigator.languages);
  wireScale();
  wireGlobe();
  wireJourney();
  wireLatency();
  wireDns();
  wireGrowth();
  wireInside();
  wireRouting();
  $("count-form").addEventListener("input", renderCount);
  $("count-form").addEventListener("submit", (e) => e.preventDefault());
  wireDownload();
  wireCompare();
  wireQuiz();
  for (const button of document.querySelectorAll("[data-lang]")) button.addEventListener("click", () => setLang(button.dataset.lang));
  renderAll();
  applyHash();
  window.addEventListener("hashchange", () => applyHash());
  setInterval(tickCounters, 1000);
  motionQuery.addEventListener("change", (e) => {
    state.reduced = e.matches;
    state.scenes.scale?.setReduced(e.matches);
    state.scenes.globe?.setReduced(e.matches);
    state.scenes.journey?.setReduced(e.matches);
    state.scenes.inside?.setReduced(e.matches);
    if (!e.matches) state.scenes.globe?.setSpin($("globe-spin").checked);
  });
  // A page stored in the back-forward cache (persisted) comes back as it was, 3D views
  // included, and nothing would recreate them; only a page that is really unloaded frees WebGL.
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) disposeScenes();
  });
  const widths = new Map();
  let resizeFrame = 0;
  const svgResize = new ResizeObserver((entries) => {
    let changed = false;
    for (const e of entries) {
      const w = Math.round(e.contentRect.width);
      if (widths.get(e.target) !== w) {
        widths.set(e.target, w);
        changed = true;
      }
    }
    if (!changed || resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      renderDns();
      renderGrowth();
      renderRouting();
    });
  });
  for (const id of ["dns-diagram", "growth-chart", "route-svg"]) svgResize.observe($(id).parentElement);
  bootScenes();
}

start();
