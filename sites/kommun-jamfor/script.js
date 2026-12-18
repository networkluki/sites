/* Kommunjämföraren: choropleth map of Sweden's 290 municipalities with SCB statistics, compare two side by side.
   Data: SCB open API (api.scb.se, POST as text/plain so no CORS preflight is needed). Boundaries: SCB Digitala gränser (CC0), see map.js. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const SCB = "https://api.scb.se/OV0104/v1/doris/sv/ssd/";
const NS = "http://www.w3.org/2000/svg";
const D = {
  sv: { title: "Kommunjämföraren", h: "Kommunjämföraren", back: "← Alla sidor", h1: "Hur ser din kommun ut i siffror?",
    lead: "Välj ett mått och se hur det skiljer sig mellan Sveriges 290 kommuner. Klicka på kartan eller sök för att jämföra två kommuner sida vid sida. Siffrorna hämtas direkt från SCB.",
    metricA: "Välj mått", zoomA: "Zooma till", zAll: "Hela Sverige", zSthlm: "Stockholm", zVg: "Västra Götaland", zSkane: "Skåne", zIn: "Zooma in", zOut: "Zooma ut",
    mapA: "Karta över Sveriges kommuner färgade efter valt mått", mapHint: "Scrolla eller nyp för att zooma och dra för att flytta. Klicka på en kommun för att välja den.",
    cmpH: "Jämför", kA: "Kommun A", kB: "Kommun B", qP: "Sök kommun", clickSets: "Klick på kartan väljer:", swap: "Byt plats",
    rankNote: "Plats 1 = högst värde bland de 290 kommunerna.", top: "Högst", bottom: "Lägst", allH: "Alla kommuner i en tabell", thK: "Kommun", thM: "Mått", riket: "Riket",
    rankH: "{m}: högst och lägst", rank: "plats {r}", tipRank: "plats {r} av 290", pick: "Välj en kommun på kartan eller i sökrutan.", noKommun: "Hittade ingen kommun som heter ”{q}”.",
    loading: "Hämtar statistik från SCB …", loadingN: "Hämtar statistik från SCB ({n} av {m}) …", err: "Kunde inte hämta all statistik från SCB ({e}). Försök igen om en stund.", cached: "",
    howH: "Om siffrorna", how1: "Källa: Statistiska centralbyrån (SCB), via SCB:s öppna API. Siffrorna hämtas från din webbläsare och sparas i en dag så att sidan laddar snabbt nästa gång. Varje mått visar vilket år eller vilken månad det gäller.",
    how2: "Kommungränserna kommer från SCB:s digitala gränser (licens CC0). De är förenklade för att visa statistik och passar inte för exakta mätningar.",
    how3: "Färgerna delar in kommunerna i sju lika stora grupper (septiler). Befolkningsförändringen visas i stället med fasta gränser runt noll: rött betyder minskning och blått ökning.",
    m: { pop: "Folkmängd", growth: "Befolkningsförändring", density: "Invånare per km²", age: "Medelålder", old: "65 år och äldre", kids: "0–17 år", income: "Medianinkomst", edu: "Eftergymnasial utbildning", tax: "Kommunalskatt", area: "Landareal" },
    md: { pop: "Antal invånare {p}", growth: "Förändring av folkmängden {p}", density: "Invånare per kvadratkilometer land {p}", age: "Befolkningens medelålder {p}", old: "Andel av befolkningen som är 65 år eller äldre {p}", kids: "Andel av befolkningen som är 0–17 år {p}", income: "Medianinkomst (sammanräknad förvärvsinkomst) för 20–64-åringar {p}", edu: "Andel 16–74-åringar med eftergymnasial utbildning {p}", tax: "Total kommunalskatt (kommun och region) {p}", area: "Landareal {p}" },
    u: { age: "år", income: "tkr/år", area: "km²" } },
  en: { title: "Municipality compare", h: "Municipality compare", back: "← All sites", h1: "What does your municipality look like in numbers?",
    lead: "Pick a measure and see how it differs between Sweden's 290 municipalities. Click the map or search to compare two municipalities side by side. The numbers come straight from Statistics Sweden (SCB).",
    metricA: "Pick a measure", zoomA: "Zoom to", zAll: "All of Sweden", zSthlm: "Stockholm", zVg: "Västra Götaland", zSkane: "Skåne", zIn: "Zoom in", zOut: "Zoom out",
    mapA: "Map of Sweden's municipalities coloured by the selected measure", mapHint: "Scroll or pinch to zoom and drag to pan. Click a municipality to select it.",
    cmpH: "Compare", kA: "Municipality A", kB: "Municipality B", qP: "Search municipality", clickSets: "Clicking the map selects:", swap: "Swap",
    rankNote: "Rank 1 = highest value among the 290 municipalities.", top: "Highest", bottom: "Lowest", allH: "All municipalities in a table", thK: "Municipality", thM: "Measure", riket: "Sweden",
    rankH: "{m}: highest and lowest", rank: "rank {r}", tipRank: "rank {r} of 290", pick: "Pick a municipality on the map or in the search box.", noKommun: "Found no municipality called “{q}”.",
    loading: "Fetching statistics from SCB …", loadingN: "Fetching statistics from SCB ({n} of {m}) …", err: "Could not fetch all statistics from SCB ({e}). Try again in a while.", cached: "",
    howH: "About the numbers", how1: "Source: Statistics Sweden (SCB), through SCB's open API. The numbers are fetched by your browser and kept for a day so the page loads quickly next time. Each measure shows which year or month it refers to.",
    how2: "The municipal boundaries come from SCB's digital boundaries (CC0 licence). They are simplified for showing statistics and are not suited for exact measurements.",
    how3: "The colours split the municipalities into seven equally large groups (septiles). Population change instead uses fixed breaks around zero: red means decline and blue means growth.",
    m: { pop: "Population", growth: "Population change", density: "People per km²", age: "Mean age", old: "Aged 65 and over", kids: "Aged 0–17", income: "Median income", edu: "Post-secondary education", tax: "Municipal tax", area: "Land area" },
    md: { pop: "Number of inhabitants {p}", growth: "Change in population {p}", density: "Inhabitants per square kilometre of land {p}", age: "Mean age of the population {p}", old: "Share of the population aged 65 or over {p}", kids: "Share of the population aged 0–17 {p}", income: "Median income (total earned income) for people aged 20–64 {p}", edu: "Share of people aged 16–74 with post-secondary education {p}", tax: "Total municipal tax rate (municipality and region) {p}", area: "Land area {p}" },
    u: { age: "years", income: "SEK k/yr", area: "km²" } }
};
const METRICS = ["pop", "growth", "density", "age", "old", "kids", "income", "edu", "tax", "area"];

/* ---------- SCB ---------- */
const ALL = { code: "Region", selection: { filter: "all", values: ["*"] } };
const latest = n => ({ code: "Tid", selection: { filter: "top", values: [String(n)] } });
const it = (code, values) => ({ code, selection: { filter: "item", values } });
const QUERIES = {
  month: ["BE/BE0101/BE0101A/BefolkManadCKM", [ALL, it("Alder", ["TotSA"]), it("Kon", ["TotSa"]), latest(1)]],
  dens: ["BE/BE0101/BE0101C/BefArealTathetKon", [ALL, it("Kon", ["1+2"]), it("ContentsCode", ["BE0101U1", "BE0101U2", "BE0101U3"]), latest(11)]],
  age: ["BE/BE0101/BE0101B/BefolkningMedelAlder", [ALL, it("Kon", ["1+2"]), latest(1)]],
  groups: ["BE/BE0101/BE0101A/FolkmangdDecCKM", [ALL, it("Alder", ["TotSA", "0-17", "65+"]), it("Kon", ["TotSa"]), latest(1)]],
  income: ["HE/HE0110/HE0110A/SamForvInk1", [ALL, it("Kon", ["1+2"]), it("Alder", ["20-64"]), it("Inkomstklass", ["TOT"]), it("ContentsCode", ["HE0110J8"]), latest(1)]],
  edu: ["UF/UF0506/UF0506B/Utbildning", [ALL, it("UtbildningsNiva", ["1", "2", "3", "4", "5", "6", "7"]), it("ContentsCode", ["UF0506A1"]), latest(1)]],
  tax: ["OE/OE0101/Kommunalskatter2000", [ALL, it("ContentsCode", ["OE0101D1"]), latest(1)]]
};
async function scb(path, query, ms = 30000) {
  const c = new AbortController(), tm = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(SCB + path, { method: "POST", body: JSON.stringify({ query, response: { format: "json-stat2" } }), headers: { "Content-Type": "text/plain" }, signal: c.signal, referrerPolicy: "no-referrer" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally { clearTimeout(tm); }
}
/* json-stat2: value(d, {Region:"0114", Tid:"2025", ...}); unspecified dimensions use their first category */
function value(d, sel) {
  let idx = 0;
  d.id.forEach((dim, i) => {
    const cat = d.dimension[dim].category.index, key = sel[dim];
    const pos = key == null ? 0 : (Array.isArray(cat) ? cat.indexOf(key) : cat[key]);
    if (pos == null || pos < 0) { idx = NaN; return; }
    idx = idx * d.size[i] + pos;
  });
  const v = Number.isNaN(idx) ? null : d.value[idx];
  return v == null ? null : +v;
}
const times = d => { const c = d.dimension.Tid.category.index; return Array.isArray(c) ? c : Object.keys(c).sort((a, b) => c[a] - c[b]); };

const CACHE = "kommun-jamfor:v1", TTL = 12 * 3600e3;
async function loadData() {
  try { const raw = localStorage.getItem(CACHE); if (raw) { const o = JSON.parse(raw); if (Date.now() - o.at < TTL && o.data && o.data.k) return o.data; } } catch (e) {}
  const keys = Object.keys(QUERIES); let done = 0;
  status("loadingN", { n: 0, m: keys.length });
  const got = {};
  /* SCB allows about 30 calls per 10 s per user; 7 calls in parallel is well within that */
  const res = await Promise.allSettled(keys.map(k => scb(...QUERIES[k]).then(d => { got[k] = d; status("loadingN", { n: ++done, m: keys.length }); })));
  const bad = res.find(r => r.status === "rejected");
  const data = build(got);
  if (!bad) try { localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), data })); } catch (e) {}
  else data.error = String(bad.reason && bad.reason.message || bad.reason);
  return data;
}
function build(g) {
  const codes = KMAP.k.map(k => k[0]), out = { k: {}, riket: {}, period: {} };
  const regs = [...codes, "00"];
  const put = (code, key, v) => { const o = code === "00" ? out.riket : (out.k[code] = out.k[code] || {}); if (v != null && Number.isFinite(v)) o[key] = v; };
  if (g.month) { const tt = times(g.month), last = tt[tt.length - 1]; out.period.pop = last; regs.forEach(r => put(r, "pop", value(g.month, { Region: r, Tid: last }))); }
  if (g.dens) {
    const tt = times(g.dens), a = tt[0], b = tt[tt.length - 1];
    out.period.growth = a + "–" + b; out.period.density = b; out.period.area = b;
    regs.forEach(r => {
      const p0 = value(g.dens, { Region: r, ContentsCode: "BE0101U2", Tid: a }), p1 = value(g.dens, { Region: r, ContentsCode: "BE0101U2", Tid: b });
      put(r, "growth", p0 ? (p1 - p0) / p0 : null);
      put(r, "density", value(g.dens, { Region: r, ContentsCode: "BE0101U1", Tid: b }));
      put(r, "area", value(g.dens, { Region: r, ContentsCode: "BE0101U3", Tid: b }));
      if (!g.month) put(r, "pop", p1);
    });
    if (!g.month) out.period.pop = b;
  }
  if (g.age) { const tt = times(g.age), y = tt[tt.length - 1]; out.period.age = y; regs.forEach(r => put(r, "age", value(g.age, { Region: r, Tid: y }))); }
  if (g.groups) {
    const tt = times(g.groups), y = tt[tt.length - 1]; out.period.old = out.period.kids = y;
    regs.forEach(r => { const tot = value(g.groups, { Region: r, Alder: "TotSA", Tid: y }); if (!tot) return; put(r, "old", value(g.groups, { Region: r, Alder: "65+", Tid: y }) / tot); put(r, "kids", value(g.groups, { Region: r, Alder: "0-17", Tid: y }) / tot); });
  }
  if (g.income) { const tt = times(g.income), y = tt[tt.length - 1]; out.period.income = y; regs.forEach(r => put(r, "income", value(g.income, { Region: r, Tid: y }))); }
  if (g.edu) {
    const tt = times(g.edu), y = tt[tt.length - 1]; out.period.edu = y;
    regs.forEach(r => { let all = 0, high = 0; ["1", "2", "3", "4", "5", "6", "7"].forEach(l => { const v = value(g.edu, { Region: r, UtbildningsNiva: l, Tid: y }) || 0; all += v; if (l >= "5") high += v; }); put(r, "edu", all ? high / all : null); });
  }
  if (g.tax) { const tt = times(g.tax), y = tt[tt.length - 1]; out.period.tax = y; regs.forEach(r => put(r, "tax", value(g.tax, { Region: r, Tid: y }))); }
  return out;
}

/* ---------- formatting ---------- */
const loc = () => KIT.lang === "sv" ? "sv-SE" : "en-GB";
const nf = (n, d = 0) => new Intl.NumberFormat(loc(), { maximumFractionDigits: d, minimumFractionDigits: d }).format(n);
function period(p) {
  if (!p) return "";
  const m = /^(\d{4})M(\d{2})$/.exec(p);
  if (m) return new Intl.DateTimeFormat(loc(), { month: "long", year: "numeric" }).format(new Date(+m[1], +m[2] - 1, 1));
  return p;
}
function fmt(m, v) {
  if (v == null) return "–";
  switch (m) {
    case "pop": return nf(v);
    case "growth": return (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v * 100), 1) + " %";
    case "density": return nf(v, v < 10 ? 1 : 0);
    case "age": return nf(v, 1) + " " + t("u").age;
    case "old": case "kids": case "edu": return nf(v * 100, 1) + " %";
    case "income": return nf(v) + " " + t("u").income;
    case "tax": return nf(v, 2) + " %";
    case "area": return nf(v) + " " + t("u").area;
  }
  return String(v);
}
const status = (k, v) => { $("#status").textContent = k ? t(k, v) : ""; };

/* ---------- colours ---------- */
const SEQ_L = ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"];
const SEQ_D = ["#123a6b", "#16508f", "#1d66b6", "#338ced", "#6aabf1", "#9dc8f7", "#cce3fd"];
const DIV_L = ["#b3261e", "#e0605a", "#f5b5b0", "#e6e6e6", "#b6d5f8", "#519ced", "#1757ac"];
const DIV_D = ["#ff8a80", "#c9534d", "#6e3a38", "#3a3f4a", "#2c4a6e", "#338ced", "#9dc8f7"];
const GROWTH_BREAKS = [-0.1, -0.05, -0.01, 0.01, 0.05, 0.1];
const isLight = () => document.documentElement.dataset.theme === "light";

/* ---------- state ---------- */
let DATA = null, metric = "pop", sel = { a: null, b: null }, slot = "a", ranks = {}, breaks = [];
const names = new Map(KMAP.k.map(k => [k[0], k[1]]));
const byName = new Map(KMAP.k.map(k => [k[1].toLowerCase(), k[0]]));
try { const s = JSON.parse(localStorage.getItem("kommun-jamfor:sel") || "{}"); if (s.metric && METRICS.includes(s.metric)) metric = s.metric; if (names.has(s.a)) sel.a = s.a; if (names.has(s.b)) sel.b = s.b; } catch (e) {}
const saveSel = () => { try { localStorage.setItem("kommun-jamfor:sel", JSON.stringify({ metric, a: sel.a, b: sel.b })); } catch (e) {} };

function computeRanks() {
  ranks = {};
  METRICS.forEach(m => {
    const list = KMAP.k.map(k => [k[0], DATA.k[k[0]] && DATA.k[k[0]][m]]).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]);
    const r = new Map(); list.forEach((x, i) => r.set(x[0], i + 1)); ranks[m] = { list, r };
  });
}
function classOf(v) {
  if (v == null) return -1;
  let i = 0; while (i < breaks.length && v >= breaks[i]) i++;
  return i;
}
function computeBreaks() {
  if (metric === "growth") { breaks = GROWTH_BREAKS; return; }
  const vals = ranks[metric].list.map(x => x[1]).sort((a, b) => a - b), n = vals.length;
  breaks = []; for (let i = 1; i < 7; i++) breaks.push(vals[Math.min(n - 1, Math.floor(i * n / 7))]);
}
function palette() { return metric === "growth" ? (isLight() ? DIV_L : DIV_D) : (isLight() ? SEQ_L : SEQ_D); }

/* ---------- map ---------- */
const svg = $("#map"), gK = $("#kom"), gSel = $("#selG");
const paths = new Map();
KMAP.k.forEach(([code, name, d]) => { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); p.dataset.k = code; p.setAttribute("tabindex", "-1"); gK.appendChild(p); paths.set(code, p); });
$("#lan").setAttribute("d", KMAP.lan);
let vb = [0, 0, KMAP.w, KMAP.h];
const setVB = () => svg.setAttribute("viewBox", vb.map(x => x.toFixed(1)).join(" "));
setVB();
function paint() {
  if (!DATA) return;
  const pal = palette();
  paths.forEach((p, code) => { const v = DATA.k[code] && DATA.k[code][metric], c = classOf(v); p.style.fill = c < 0 ? "var(--nodata)" : pal[c]; });
  gSel.innerHTML = "";
  ["a", "b"].forEach(s => { if (!sel[s]) return; const p = document.createElementNS(NS, "path"); p.setAttribute("d", paths.get(sel[s]).getAttribute("d")); p.setAttribute("class", "sel " + s); gSel.appendChild(p); });
  renderLegend();
}
function renderLegend() {
  const pal = palette(), lab = [];
  for (let i = 0; i < 7; i++) {
    const lo = i === 0 ? null : breaks[i - 1], hi = i === 6 ? null : breaks[i];
    const f = v => metric === "growth" ? fmt("growth", v) : fmt(metric, v);
    lab.push(`<span class="lg"><i style="background:${pal[i]}"></i>${E(lo == null ? "< " + f(hi) : hi == null ? "≥ " + f(lo) : f(lo) + " – " + f(hi))}</span>`);
  }
  $("#legend").innerHTML = `<b class="small">${E(t("m")[metric])}</b> <span class="muted small">${E(period(DATA.period[metric]))}</span><div class="lgs">${lab.join("")}</div>`;
}
/* pan & zoom */
function toSvg(x, y) { const pt = svg.createSVGPoint(); pt.x = x; pt.y = y; return pt.matrixTransform(svg.getScreenCTM().inverse()); }
function zoomAt(f, cx, cy) {
  const nw = Math.min(KMAP.h * 1.6, Math.max(60, vb[2] * f)), k = nw / vb[2];
  vb = [cx - (cx - vb[0]) * k, cy - (cy - vb[1]) * k, vb[2] * k, vb[3] * k]; setVB();
}
svg.addEventListener("wheel", e => { e.preventDefault(); const p = toSvg(e.clientX, e.clientY); zoomAt(Math.exp(e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
const ptrs = new Map(); let drag = null, moved = 0, pinch = null;
svg.addEventListener("pointerdown", e => { svg.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; drag = { x: e.clientX, y: e.clientY, vb: vb.slice() }; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), vb: vb.slice(), c: toSvg((a.x + b.x) / 2, (a.y + b.y) / 2) }; } });
svg.addEventListener("pointermove", e => {
  if (!ptrs.has(e.pointerId)) { hover(e); return; }
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); vb = pinch.vb.slice(); zoomAt(pinch.d / Math.max(10, d), pinch.c.x, pinch.c.y); moved = 99; return; }
  if (!drag) return;
  const ctm = svg.getScreenCTM(), dx = (e.clientX - drag.x) / ctm.a, dy = (e.clientY - drag.y) / ctm.d;
  moved = Math.max(moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
  if (moved > 4) { vb = [drag.vb[0] - dx, drag.vb[1] - dy, vb[2], vb[3]]; setVB(); tip.hidden = true; }
});
const endPtr = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!ptrs.size) drag = null; };
svg.addEventListener("pointerup", e => { const wasClick = moved <= 4 && ptrs.size === 1; endPtr(e); if (wasClick) { const el = document.elementFromPoint(e.clientX, e.clientY), p = el && el.closest && el.closest("#kom path"); if (p) choose(p.dataset.k); } });
svg.addEventListener("pointercancel", endPtr);
svg.addEventListener("pointerleave", () => { tip.hidden = true; });
$("#zin").addEventListener("click", () => zoomAt(0.7, vb[0] + vb[2] / 2, vb[1] + vb[3] / 2));
$("#zout").addEventListener("click", () => zoomAt(1 / 0.7, vb[0] + vb[2] / 2, vb[1] + vb[3] / 2));
function zoomTo(codes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  codes.forEach(c => { const b = paths.get(c).getBBox(); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); });
  const pad = 0.12, w = Math.max(80, (x1 - x0) * (1 + 2 * pad)), h = Math.max(80, (y1 - y0) * (1 + 2 * pad));
  const r = svg.getBoundingClientRect(), ar = r.width / Math.max(1, r.height);
  let W = w, H = h; if (W / H < ar) W = H * ar; else H = W / ar;
  vb = [(x0 + x1) / 2 - W / 2, (y0 + y1) / 2 - H / 2, W, H]; setVB();
}
$$("[data-zoom]").forEach(b => b.addEventListener("click", () => { const z = b.dataset.zoom; if (z === "all") { vb = [0, 0, KMAP.w, KMAP.h]; setVB(); } else zoomTo(KMAP.k.filter(k => k[0].startsWith(z)).map(k => k[0])); }));

/* tooltip */
const tip = $("#tip");
function hover(e) {
  const p = e.target.closest && e.target.closest("#kom path");
  if (!p || !DATA) { tip.hidden = true; return; }
  const code = p.dataset.k, v = DATA.k[code] && DATA.k[code][metric], r = ranks[metric] && ranks[metric].r.get(code);
  tip.innerHTML = `<b>${E(names.get(code))}</b><br>${E(t("m")[metric])}: ${E(fmt(metric, v))}${r ? `<br><span class="muted">${E(t("tipRank", { r }))}</span>` : ""}`;
  tip.hidden = false;
  const b = tip.getBoundingClientRect();
  tip.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, e.clientX + 14)) + "px";
  tip.style.top = Math.max(6, e.clientY - b.height - 12) + "px";
}

/* ---------- selection & panels ---------- */
function setSlot(s) { slot = s; $$("[data-slot]").forEach(b => b.setAttribute("aria-pressed", b.dataset.slot === s)); }
function choose(code, s = slot) {
  sel[s] = code; $(s === "a" ? "#qa" : "#qb").value = names.get(code) || "";
  if (s === "a" && !sel.b) setSlot("b");
  saveSel(); paint(); renderCmp();
}
$$("[data-slot]").forEach(b => b.addEventListener("click", () => setSlot(b.dataset.slot)));
$("#swap").addEventListener("click", () => { [sel.a, sel.b] = [sel.b, sel.a]; $("#qa").value = names.get(sel.a) || ""; $("#qb").value = names.get(sel.b) || ""; saveSel(); paint(); renderCmp(); });
["a", "b"].forEach(s => {
  const inp = $(s === "a" ? "#qa" : "#qb");
  const go = () => { const q = inp.value.trim(); if (!q) { sel[s] = null; saveSel(); paint(); renderCmp(); return; } const code = byName.get(q.toLowerCase()); if (code) { choose(code, s); zoomTo([code]); status(); } else if (q.length > 2) status("noKommun", { q }); };
  inp.addEventListener("change", go);
  inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); go(); } });
});
function renderCmp() {
  if (!DATA) return;
  const cols = [sel.a, sel.b];
  const head = `<thead><tr><th scope="col">${E(t("thM"))}</th>${cols.map((c, i) => `<th scope="col"><span class="badge ${i ? "b" : "a"}">${i ? "B" : "A"}</span> ${c ? E(names.get(c)) : `<span class="muted small">–</span>`}</th>`).join("")}<th scope="col" class="muted">${E(t("riket"))}</th></tr></thead>`;
  const rows = METRICS.map(m => `<tr class="${m === metric ? "cur" : ""}"><th scope="row"><button type="button" class="linkish" data-m="${m}">${E(t("m")[m])}</button><span class="muted small per">${E(period(DATA.period[m]))}</span></th>${cols.map(c => {
    if (!c) return `<td class="muted">–</td>`;
    const v = DATA.k[c] && DATA.k[c][m], r = ranks[m].r.get(c);
    return `<td><b>${E(fmt(m, v))}</b>${r ? `<span class="muted small rk">${E(t("rank", { r }))}</span>` : ""}</td>`;
  }).join("")}<td class="muted">${E(fmt(m, DATA.riket[m]))}</td></tr>`).join("");
  $("#cmp").innerHTML = head + `<tbody>${rows}</tbody>` + (!sel.a && !sel.b ? `<caption class="muted small">${E(t("pick"))}</caption>` : "");
}
$("#cmp").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (b) setMetric(b.dataset.m); });
function renderRanks() {
  if (!ranks[metric]) return;
  const L = ranks[metric].list;
  $("#rankH").textContent = t("rankH", { m: t("m")[metric] });
  const li = (x, i) => `<li value="${i}"><button type="button" class="linkish" data-k="${x[0]}">${E(names.get(x[0]))}</button><span>${E(fmt(metric, x[1]))}</span></li>`;
  $("#top").innerHTML = L.slice(0, 10).map((x, i) => li(x, i + 1)).join("");
  $("#bottom").innerHTML = L.slice(-10).reverse().map((x, i) => li(x, L.length - i)).join("");
  $("#thV").textContent = t("m")[metric] + " " + period(DATA.period[metric]);
  if ($(".all").open) fillAll();
}
function fillAll() { $("#allBody").innerHTML = ranks[metric].list.map((x, i) => `<tr><td class="num">${i + 1}</td><td><button type="button" class="linkish" data-k="${x[0]}">${E(names.get(x[0]))}</button></td><td class="num">${E(fmt(metric, x[1]))}</td></tr>`).join(""); }
$(".all").addEventListener("toggle", () => { if ($(".all").open) fillAll(); });
document.querySelector(".side").addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (b) { choose(b.dataset.k); zoomTo([b.dataset.k]); } });
function renderMetrics() {
  $("#metrics").innerHTML = METRICS.map(m => `<button type="button" class="chip" data-metric="${m}" aria-pressed="${m === metric}">${E(t("m")[m])}</button>`).join("");
  if (DATA) $("#metrics").insertAdjacentHTML("beforeend", `<p class="mdesc muted small" id="mdesc">${E(t("md")[metric].replace("{p}", "(" + period(DATA.period[metric]) + ")"))}</p>`);
}
$("#metrics").addEventListener("click", e => { const b = e.target.closest("[data-metric]"); if (b) setMetric(b.dataset.metric); });
function setMetric(m) { metric = m; saveSel(); if (!DATA || !ranks[metric]) { renderMetrics(); return; } computeBreaks(); renderMetrics(); paint(); renderCmp(); renderRanks(); }
function renderAll() { if (!DATA) { renderMetrics(); return; } computeBreaks(); renderMetrics(); paint(); renderCmp(); renderRanks(); }

/* repaint when the kit theme toggle switches light/dark */
new MutationObserver(() => paint()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

KIT.i18n(D, () => { renderAll(); $("#qa").value = names.get(sel.a) || ""; $("#qb").value = names.get(sel.b) || ""; });
$("#klist").innerHTML = [...KMAP.k].sort((a, b) => a[1].localeCompare(b[1], "sv")).map(k => `<option value="${E(k[1])}"></option>`).join("");
$("#qa").value = names.get(sel.a) || ""; $("#qb").value = names.get(sel.b) || "";
if (sel.a && !sel.b) setSlot("b");
renderMetrics();
status("loading");
loadData().then(d => {
  DATA = d; computeRanks(); renderAll();
  d.error ? status("err", { e: d.error }) : status();
}).catch(e => status("err", { e: e.message }));
