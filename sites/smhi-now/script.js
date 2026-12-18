/* Sverige just nu: latest-hour observations from SMHI's open API on the municipality map (../kommun-jamfor/map.js).
   Station positions are projected from WGS84 to SWEREF 99 TM (Lantmäteriet's Gauss–Krüger formulas). */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const API = "https://opendata-download-metobs.smhi.se/api/version/1.0/parameter/";
const NS = "http://www.w3.org/2000/svg";
const P = {
  temp: { id: 1, dec: 1, unit: "°C", lo: -25, hi: 25, div: 0 },
  wind: { id: 4, dec: 1, unit: "m/s", lo: 0, hi: 20 },
  gust: { id: 21, dec: 1, unit: "m/s", lo: 0, hi: 30 },
  rain: { id: 7, dec: 1, unit: "mm", lo: 0, hi: 5 },
  hum: { id: 6, dec: 0, unit: "%", lo: 40, hi: 100 },
  pres: { id: 9, dec: 1, unit: "hPa", lo: 970, hi: 1040, div: 1013 }
};
const D = {
  sv: { title: "Sverige just nu", h: "Sverige just nu", back: "← Alla sidor", h1: "Sverige just nu",
    lead: "Mätvärden från SMHI:s väderstationer den senaste timmen. Välj vad du vill se, och peka på en station för detaljer.",
    metricA: "Välj mått", zIn: "Zooma in", zOut: "Zooma ut", zAll: "Hela Sverige", mapA: "Karta över Sverige med SMHI:s mätstationer",
    m: { temp: "Temperatur", wind: "Vind", gust: "Byvind", rain: "Nederbörd (1 h)", hum: "Luftfuktighet", pres: "Lufttryck" },
    hi: { temp: "Varmast", wind: "Blåsigast", gust: "Kraftigast byar", rain: "Mest nederbörd", hum: "Fuktigast", pres: "Högst tryck" },
    lo: { temp: "Kallast", wind: "Lugnast", gust: "Svagast byar", rain: "Torrast", hum: "Torrast luft", pres: "Lägst tryck" },
    statH: "Översikt", st: { n: "Stationer", min: "Lägst", mean: "Medel", max: "Högst" }, updated: "Mätt {t}", loading: "Hämtar från SMHI …", err: "Kunde inte hämta från SMHI ({e}).", noData: "svaret innehöll inga mätvärden",
    howH: "Om datan", how1: "Källa: SMHI:s öppna data för meteorologiska observationer (licens CC BY 4.0, SMHI). Värdena är okontrollerade senaste värden och hämtas direkt från din webbläsare var tionde minut. Stationer utan värde den senaste timmen visas inte." },
  en: { title: "Sweden right now", h: "Sweden right now", back: "← All sites", h1: "Sweden right now",
    lead: "Measurements from SMHI's weather stations in the last hour. Pick what to show, and point at a station for details.",
    metricA: "Pick a measure", zIn: "Zoom in", zOut: "Zoom out", zAll: "All of Sweden", mapA: "Map of Sweden with SMHI's weather stations",
    m: { temp: "Temperature", wind: "Wind", gust: "Gusts", rain: "Precipitation (1 h)", hum: "Humidity", pres: "Air pressure" },
    hi: { temp: "Warmest", wind: "Windiest", gust: "Strongest gusts", rain: "Most precipitation", hum: "Most humid", pres: "Highest pressure" },
    lo: { temp: "Coldest", wind: "Calmest", gust: "Weakest gusts", rain: "Driest", hum: "Driest air", pres: "Lowest pressure" },
    statH: "Overview", st: { n: "Stations", min: "Lowest", mean: "Average", max: "Highest" }, updated: "Measured {t}", loading: "Fetching from SMHI …", err: "Could not fetch from SMHI ({e}).", noData: "the answer held no measurements",
    howH: "About the data", how1: "Source: SMHI open data for meteorological observations (CC BY 4.0 licence, SMHI). The values are unchecked latest values and are fetched straight from your browser every ten minutes. Stations without a value in the last hour are not shown." }
};

/* WGS84 -> SWEREF 99 TM (Lantmäteriet, Gauss conformal projection) */
function sweref(lat, lon) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, lon0 = 15 * Math.PI / 180, FE = 500000;
  const e2 = f * (2 - f), n = f / (2 - f), ar = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64);
  const A = e2, B = (5 * e2 * e2 - e2 ** 3) / 6, C = (104 * e2 ** 3 - 45 * e2 ** 4) / 120, Dd = 1237 * e2 ** 4 / 1260;
  const b1 = n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16 + 41 * n ** 4 / 180, b2 = 13 * n * n / 48 - 3 * n ** 3 / 5 + 557 * n ** 4 / 1440, b3 = 61 * n ** 3 / 240 - 103 * n ** 4 / 140, b4 = 49561 * n ** 4 / 161280;
  const phi = lat * Math.PI / 180, lam = lon * Math.PI / 180, s = Math.sin(phi), c = Math.cos(phi);
  const ps = phi - s * c * (A + B * s * s + C * s ** 4 + Dd * s ** 6), dl = lam - lon0;
  const xi = Math.atan(Math.tan(ps) / Math.cos(dl)), eta = Math.atanh(Math.cos(ps) * Math.sin(dl));
  const N = k0 * ar * (xi + b1 * Math.sin(2 * xi) * Math.cosh(2 * eta) + b2 * Math.sin(4 * xi) * Math.cosh(4 * eta) + b3 * Math.sin(6 * xi) * Math.cosh(6 * eta) + b4 * Math.sin(8 * xi) * Math.cosh(8 * eta));
  const Ea = k0 * ar * (eta + b1 * Math.cos(2 * xi) * Math.sinh(2 * eta) + b2 * Math.cos(4 * xi) * Math.sinh(4 * eta) + b3 * Math.cos(6 * xi) * Math.sinh(6 * eta) + b4 * Math.cos(8 * xi) * Math.sinh(8 * eta)) + FE;
  return [Ea, N];
}
const [MINX, MAXY, UNIT] = KMAP.b;
const toMap = (lat, lon) => { const [x, y] = sweref(lat, lon); return [(x - MINX) / UNIT + 1, (MAXY - y) / UNIT + 1]; };

/* colours */
const SEQ = ["#e7f1fd", "#b6d5f8", "#84b9f3", "#519ced", "#2370cd", "#1757ac", "#0e3d7e"];
const DIV = ["#1757ac", "#519ced", "#b6d5f8", "#eef0f3", "#f5b5b0", "#e0605a", "#b3261e"];
function color(key, v) {
  const p = P[key], pal = p.div != null ? DIV : SEQ;
  let r;
  if (p.div != null) r = v < p.div ? 0.5 * (v - p.lo) / (p.div - p.lo) : 0.5 + 0.5 * (v - p.div) / (p.hi - p.div);
  else r = (v - p.lo) / (p.hi - p.lo);
  r = Math.max(0, Math.min(1, r));
  const x = r * (pal.length - 1), i = Math.min(pal.length - 2, Math.floor(x)), f = x - i;
  const h = s => [1, 3, 5].map(k => parseInt(s.slice(k, k + 2), 16)), a = h(pal[i]), b = h(pal[i + 1]);
  return `rgb(${a.map((c, k) => Math.round(c + (b[k] - c) * f)).join(",")})`;
}

/* data */
let metric = KIT.store.get("smhi-now:m", "temp"), data = {}, when = {};
if (!P[metric]) metric = "temp";
async function load(key) {
  const r = await fetch(`${API}${P[key].id}/station-set/all/period/latest-hour/data.json`, { referrerPolicy: "no-referrer" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const d = await r.json();
  const list = (Array.isArray(d && d.station) ? d.station : []).filter(s => s && Array.isArray(s.value) && s.value[0] && s.value[0].value !== "" && s.value[0].value != null)
    .map(s => ({ name: String(s.name ?? ""), lat: +s.latitude, lon: +s.longitude, v: +s.value[0].value, at: +s.value[0].date, h: s.height }))
    .filter(s => [s.lat, s.lon, s.v, s.at].every(Number.isFinite));
  if (!list.length) throw new Error(t("noData")); // an empty or odd answer: keep what is shown and say so
  data[key] = list; when[key] = Math.max(...list.map(s => s.at));
}
async function show(key, force) {
  metric = key; KIT.store.set("smhi-now:m", key); renderMetrics();
  if (!data[key] || force) {
    $("#status").textContent = t("loading");
    try { await load(key); $("#status").textContent = ""; } catch (e) { $("#status").textContent = t("err", { e: e.message }); return; }
  }
  render();
}

/* map */
const svg = $("#map");
$("#kom").setAttribute("d", KMAP.k.map(k => k[2]).join(""));
$("#lan").setAttribute("d", KMAP.lan);
let vb = [0, 0, KMAP.w, KMAP.h];
const setVB = () => svg.setAttribute("viewBox", vb.map(v => v.toFixed(1)).join(" "));
setVB();
function zoomAt(f, cx, cy) { const k = Math.min(1.6, Math.max(0.06, (vb[3] * f) / KMAP.h)) * KMAP.h / vb[3]; vb = [cx - (cx - vb[0]) * k, cy - (cy - vb[1]) * k, vb[2] * k, vb[3] * k]; setVB(); render(); }
function pt(x, y) { const p = svg.createSVGPoint(); p.x = x; p.y = y; return p.matrixTransform(svg.getScreenCTM().inverse()); }
svg.addEventListener("wheel", e => { e.preventDefault(); const p = pt(e.clientX, e.clientY); zoomAt(Math.exp(e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
let drag = null;
svg.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, vb: vb.slice() }; svg.setPointerCapture(e.pointerId); });
svg.addEventListener("pointermove", e => { if (!drag) { hover(e); return; } const m = svg.getScreenCTM(); vb = [drag.vb[0] - (e.clientX - drag.x) / m.a, drag.vb[1] - (e.clientY - drag.y) / m.d, vb[2], vb[3]]; setVB(); });
svg.addEventListener("pointerup", () => { drag = null; }); svg.addEventListener("pointerleave", () => { $("#tip").hidden = true; });
$("#zin").addEventListener("click", () => zoomAt(0.6, vb[0] + vb[2] / 2, vb[1] + vb[3] / 2));
$("#zout").addEventListener("click", () => zoomAt(1 / 0.6, vb[0] + vb[2] / 2, vb[1] + vb[3] / 2));
$("#zall").addEventListener("click", () => { vb = [0, 0, KMAP.w, KMAP.h]; setVB(); render(); });

const loc = () => KIT.lang === "sv" ? "sv-SE" : "en-GB";
const fmt = (key, v) => new Intl.NumberFormat(loc(), { minimumFractionDigits: P[key].dec, maximumFractionDigits: P[key].dec }).format(v) + " " + P[key].unit;
const time = ms => new Intl.DateTimeFormat(loc(), { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }).format(new Date(ms));
function render() {
  const list = data[metric]; if (!list || !list.length) return;
  const r = Math.max(6, vb[3] / KMAP.h * 26), g = $("#dots");
  g.innerHTML = list.map((s, i) => { const [x, y] = toMap(s.lat, s.lon); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${color(metric, s.v)}" data-i="${i}"/>`; }).join("");
  if (vb[3] < KMAP.h * 0.45) g.insertAdjacentHTML("beforeend", list.map(s => { const [x, y] = toMap(s.lat, s.lon); return `<text x="${(x + r * 1.3).toFixed(1)}" y="${(y + r * 0.45).toFixed(1)}" font-size="${(r * 1.4).toFixed(1)}">${E(fmt(metric, s.v).replace(" " + P[metric].unit, ""))}</text>`; }).join(""));
  const vals = list.map(s => s.v), S = t("st");
  $("#stats").innerHTML = [[S.n, list.length], [S.min, fmt(metric, Math.min(...vals))], [S.mean, fmt(metric, vals.reduce((a, b) => a + b, 0) / vals.length)], [S.max, fmt(metric, Math.max(...vals))]].map(([k, v]) => `<div class="st"><span class="muted small">${E(k)}</span><b>${E(String(v))}</b></div>`).join("");
  const sorted = list.slice().sort((a, b) => b.v - a.v), li = s => `<li><span>${E(s.name)}</span><b>${E(fmt(metric, s.v))}</b></li>`;
  $("#hiH").textContent = t("hi")[metric]; $("#loH").textContent = t("lo")[metric];
  $("#hi").innerHTML = sorted.slice(0, 5).map(li).join(""); $("#lo").innerHTML = sorted.slice(-5).reverse().map(li).join("");
  $("#updated").textContent = t("updated", { t: time(when[metric]) });
  const p = P[metric], steps = 6, ticks = Array.from({ length: steps + 1 }, (_, i) => p.lo + (p.hi - p.lo) * i / steps);
  $("#legend").innerHTML = `<div class="grad" style="background:linear-gradient(90deg,${ticks.map(v => color(metric, v)).join(",")})"></div><div class="ticks">${ticks.map(v => `<span>${E(new Intl.NumberFormat(loc(), { maximumFractionDigits: 0 }).format(v))}</span>`).join("")}</div><p class="muted small">${E(t("m")[metric])}, ${E(p.unit)}</p>`;
}
function hover(e) {
  const c = e.target.closest && e.target.closest("circle"), tip = $("#tip");
  if (!c) { tip.hidden = true; return; }
  const s = data[metric][+c.dataset.i];
  tip.innerHTML = `<b>${E(s.name)}</b><br>${E(t("m")[metric])}: ${E(fmt(metric, s.v))}<br><span class="muted">${E(time(s.at))}${s.h != null ? ` · ${Math.round(s.h)} m ö.h.` : ""}</span>`;
  tip.hidden = false; const b = tip.getBoundingClientRect();
  tip.style.left = Math.min(innerWidth - b.width - 6, e.clientX + 12) + "px"; tip.style.top = Math.max(6, e.clientY - b.height - 10) + "px";
}
function renderMetrics() { const m = t("m"); $("#metrics").innerHTML = Object.keys(P).map(k => `<button type="button" class="chip" data-m="${k}" aria-pressed="${k === metric}">${E(m[k])}</button>`).join(""); }
$("#metrics").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (b) show(b.dataset.m); });
KIT.i18n(D, () => { renderMetrics(); render(); });
show(metric);
setInterval(() => { if (!document.hidden) show(metric, true); }, 600e3);
