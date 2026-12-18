/* Befolkningspyramiden: Sweden's population by age (0-99, 100+) and sex for 1860-2025 plus SCB's projection 2026-2070
   (bundled in pop.js). Counties and municipalities (1968-2024) are fetched live from SCB's API when chosen. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Befolkningspyramiden", h: "Befolkningspyramiden", back: "← Alla sidor", h1: "Befolkningspyramiden",
    lead: "Hur gammal är Sverige? Pyramiden visar hur många män och kvinnor det finns i varje ålder, år för år från 1860 till 2025, och hur SCB tror att det blir fram till 2070. Spela upp historien eller välj ett län eller en kommun.",
    pH: "Pyramiden", regL: "Område", cmpL: "Jämför med", shareL: "Visa andelar i procent", play: "▶ Spela", stop: "⏸ Stoppa", yearL: "År", men: "Män", women: "Kvinnor", projKey: "Ljusare färg = framskrivning",
    sweden: "Hela Sverige", counties: "Län", munis: "Kommuner", none: "Inget", cmpKeyT: "Linje = {y}",
    loading: "Hämtar {r} från SCB …", loadErr: "Kunde inte hämta data från SCB: {e}", regionYears: "För län och kommuner finns åldersdata för 1968–2024.", proj: "Framskrivning",
    pyrA: "Befolkningspyramid för {r} år {y}: {n} invånare, medianålder {m} år.", age: "{a} år", tipT: "{a}: {m} män, {w} kvinnor", per: "{v} %",
    st: { total: "Folkmängd", median: "Medianålder", young: "0–19 år", work: "20–64 år", old: "65 år och äldre", ratio: "Försörjningskvot", c100: "100 år eller äldre" },
    ratioNote: "{v} personer under 20 eller över 64 per 100 i arbetsför ålder",
    lookH: "Att titta efter",
    l1: "<b>1860–1900:</b> en bred bas och en smal topp. Många barn föddes, många dog unga, och över en miljon svenskar emigrerade, mest till Nordamerika.",
    l2: "<b>1940-talet:</b> en stor puckel av barn som föddes efter krigsslutet. Följ den uppåt genom åren: 2025 är de omkring 80 år.",
    l3: "<b>Omkring 1990:</b> en ny babyboom, barnen till 1940-talisterna. Den syns som en puckel kring 35-årsåldern 2025.",
    l4: "<b>Efter 2000:</b> invandringen gör mittpartiet bredare, och fler blir mycket gamla. Antalet som är 100 år eller äldre har ökat från några tiotal 1950 till flera tusen.",
    l5: "<b>Fram till 2070:</b> SCB räknar med att befolkningen åldras ytterligare. Andelen över 80 ökar mest.",
    src: "Källa: SCB. Hela landet: folkmängden efter ålder och kön 1860–2025 och befolkningsframskrivningen 2026–2070 (inrikes och utrikes födda tillsammans). Län och kommuner: folkmängden efter region, ålder och kön 1968–2024, som hämtas direkt från SCB när du väljer området. Folkmängden avser den 31 december." },
  en: { title: "Population pyramid", h: "Population pyramid", back: "← All sites", h1: "Population pyramid",
    lead: "How old is Sweden? The pyramid shows how many men and women there are at each age, year by year from 1860 to 2025, and how Statistics Sweden expects it to look up to 2070. Play the history or pick a county or municipality.",
    pH: "The pyramid", regL: "Area", cmpL: "Compare with", shareL: "Show shares in per cent", play: "▶ Play", stop: "⏸ Stop", yearL: "Year", men: "Men", women: "Women", projKey: "Lighter colour = projection",
    sweden: "All of Sweden", counties: "Counties", munis: "Municipalities", none: "None", cmpKeyT: "Line = {y}",
    loading: "Fetching {r} from Statistics Sweden …", loadErr: "Could not fetch data from Statistics Sweden: {e}", regionYears: "Age data for counties and municipalities covers 1968–2024.", proj: "Projection",
    pyrA: "Population pyramid for {r} in {y}: {n} inhabitants, median age {m}.", age: "age {a}", tipT: "{a}: {m} men, {w} women", per: "{v}%",
    st: { total: "Population", median: "Median age", young: "Age 0–19", work: "Age 20–64", old: "65 and older", ratio: "Dependency ratio", c100: "Aged 100 or more" },
    ratioNote: "{v} people under 20 or over 64 per 100 of working age",
    lookH: "Things to look for",
    l1: "<b>1860–1900:</b> a wide base and a narrow top. Many children were born, many died young, and over a million Swedes emigrated, mostly to North America.",
    l2: "<b>The 1940s:</b> a big bulge of children born after the end of the war. Follow it upwards through the years: in 2025 they are around 80.",
    l3: "<b>Around 1990:</b> a new baby boom, the children of the 1940s generation. It shows as a bulge around age 35 in 2025.",
    l4: "<b>After 2000:</b> immigration widens the middle, and more people live to a great age. The number aged 100 or more has grown from a few dozen in 1950 to several thousand.",
    l5: "<b>Up to 2070:</b> Statistics Sweden expects the population to age further. The share over 80 grows the most.",
    src: "Source: Statistics Sweden. Whole country: population by age and sex 1860–2025 and the population projection 2026–2070 (born in Sweden and abroad together). Counties and municipalities: population by region, age and sex 1968–2024, fetched directly from Statistics Sweden when you pick the area. Population refers to 31 December." }
};
const P = window.POP, national = {};
P.years.forEach((y, i) => { national[y] = { d: P.data[i] }; });
P.proj.forEach((y, i) => { national[y] = { d: P.pdata[i], proj: true }; });
const store = { "00": national }; let region = "00", regionName = "", regions = [], playT = 0;
const loc = () => KIT.lang === "sv" ? "sv-SE" : "en-GB", nf = (v, d = 0) => v.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
const yearsOf = r => Object.keys(store[r]).map(Number).sort((a, b) => a - b);
/* ---------- live regions from SCB ---------- */
const API = "https://api.scb.se/OV0104/v1/doris/sv/ssd/BE/BE0101/BE0101A/BefolkningNy";
async function loadRegions() {
  try { const m = await (await fetch(API)).json(), v = m.variables.find(x => x.code === "Region"); regions = v.values.map((c, i) => [c, v.valueTexts[i]]).filter(([c]) => c !== "00"); fillRegions(); }
  catch (e) { /* the national data works without the API */ }
}
async function loadRegion(code) {
  if (store[code]) return;
  $("#status").textContent = t("loading", { r: regionLabel(code) });
  const ages = Array.from({ length: 100 }, (_, i) => String(i)).concat(["100+"]), years = Array.from({ length: 2024 - 1968 + 1 }, (_, i) => String(1968 + i));
  const body = JSON.stringify({ query: [{ code: "Region", selection: { filter: "item", values: [code] } }, { code: "Alder", selection: { filter: "item", values: ages } }, { code: "Kon", selection: { filter: "item", values: ["1", "2"] } }, { code: "ContentsCode", selection: { filter: "item", values: ["BE0101N1"] } }, { code: "Tid", selection: { filter: "item", values: years } }], response: { format: "json" } });
  const r = await fetch(API, { method: "POST", headers: { "Content-Type": "text/plain" }, body }); if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json(), out = {};
  for (const row of j.data) { const [, a, k, y] = row.key; const age = a === "100+" ? 100 : +a; (out[y] || (out[y] = { d: [new Array(101).fill(0), new Array(101).fill(0)] })).d[+k - 1][age] += +row.values[0]; }
  store[code] = out; $("#status").textContent = t("regionYears");
}
function regionLabel(code) { if (code === "00") return t("sweden"); const r = regions.find(x => x[0] === code); return r ? r[1] : code; }
function fillRegions() {
  const lan = regions.filter(([c]) => c.length === 2), kom = regions.filter(([c]) => c.length === 4).sort((a, b) => a[1].localeCompare(b[1], "sv"));
  $("#region").innerHTML = `<option value="00">${E(t("sweden"))}</option>` + (lan.length ? `<optgroup label="${E(t("counties"))}">${lan.map(([c, n]) => `<option value="${c}">${E(n)}</option>`).join("")}</optgroup><optgroup label="${E(t("munis"))}">${kom.map(([c, n]) => `<option value="${c}">${E(n)}</option>`).join("")}</optgroup>` : "");
  $("#region").value = region;
}
function fillCompare() {
  const ys = yearsOf(region), cur = $("#cmp").value, opts = ys.filter(y => y % 10 === 0 || y === ys[0] || y === ys[ys.length - 1]);
  $("#cmp").innerHTML = `<option value="">${E(t("none"))}</option>` + opts.map(y => `<option value="${y}">${y}${store[region][y].proj ? " (" + E(t("proj").toLowerCase()) + ")" : ""}</option>`).join("");
  $("#cmp").value = opts.includes(+cur) ? cur : "";
}
/* ---------- statistics ---------- */
function stats(d) {
  const tot = a => a.reduce((s, v) => s + v, 0), per = d[0].map((m, i) => m + d[1][i]), n = tot(per), sum = (a, b) => per.slice(a, b + 1).reduce((s, v) => s + v, 0);
  let acc = 0, med = 0; for (let i = 0; i <= 100; i++) { if (acc + per[i] >= n / 2) { med = i + (n / 2 - acc) / Math.max(1, per[i]); break; } acc += per[i]; }
  const y = sum(0, 19), w = sum(20, 64), o = sum(65, 100);
  return { n, med, young: y / n, work: w / n, old: o / n, ratio: (y + o) / w * 100, c100: per[100] };
}
/* ---------- drawing ---------- */
const cv = $("#pyr"), ctx = cv.getContext("2d"); let geo = null;
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function draw() {
  const ys = yearsOf(region), y = Math.max(ys[0], Math.min(ys[ys.length - 1], +$("#year").value)), rec = store[region][y]; if (!rec) return;
  $("#yearOut").textContent = y + (rec.proj ? "*" : "");
  const share = $("#share").checked, d = rec.d, s = stats(d), cy = +$("#cmp").value, crec = cy ? store[region][cy] : null;
  const val = (dd, k, a) => share ? dd[k][a] / stats(dd).n * 100 : dd[k][a];
  const W = cv.width, H = cv.height, mid = W / 2, gap = 34, top = 16, bot = 40, rowH = (H - top - bot) / 101;
  let mx = 0; for (let a = 0; a <= 100; a++) for (let k = 0; k < 2; k++) { mx = Math.max(mx, val(d, k, a)); if (crec) mx = Math.max(mx, val(crec.d, k, a)); }
  const half = mid - gap - 20, sx = v => v / mx * half;
  ctx.clearRect(0, 0, W, H); ctx.font = "12px system-ui"; ctx.fillStyle = css("--mu"); ctx.strokeStyle = css("--ln"); ctx.lineWidth = 1;
  // grid
  const step = niceStep(mx); ctx.textAlign = "center";
  for (let v = 0; v <= mx; v += step) for (const sgn of [-1, 1]) { const x = mid + sgn * (gap + sx(v)); ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, H - bot); ctx.stroke(); if (v || sgn > 0) ctx.fillText(share ? nf(v, v < 1 ? 1 : 0) + " %" : short(v), x, H - bot + 16); }
  const cm = rec.proj ? "#a9c6ff" : "#4c8dff", cw = rec.proj ? "#ffc6ad" : "#ff8a5c";
  for (let a = 0; a <= 100; a++) {
    const yy = H - bot - (a + 1) * rowH;
    ctx.fillStyle = cm; ctx.fillRect(mid - gap - sx(val(d, 0, a)), yy, sx(val(d, 0, a)), Math.max(1, rowH - 0.6));
    ctx.fillStyle = cw; ctx.fillRect(mid + gap, yy, sx(val(d, 1, a)), Math.max(1, rowH - 0.6));
  }
  ctx.fillStyle = css("--mu"); ctx.textAlign = "center"; for (let a = 0; a <= 100; a += 10) ctx.fillText(a === 100 ? "100+" : String(a), mid, H - bot - (a + 0.5) * rowH + 4);
  if (crec) { ctx.strokeStyle = css("--tx"); ctx.lineWidth = 1.6; for (const k of [0, 1]) { ctx.beginPath(); for (let a = 0; a <= 100; a++) { const v = sx(val(crec.d, k, a)), x = k ? mid + gap + v : mid - gap - v, y0 = H - bot - (a + 1) * rowH; ctx[a ? "lineTo" : "moveTo"](x, y0 + rowH); ctx.lineTo(x, y0); } ctx.stroke(); } }
  ctx.font = "700 15px system-ui"; ctx.fillStyle = css("--tx"); ctx.textAlign = "left"; ctx.fillText(t("men"), 14, top + 14); ctx.textAlign = "right"; ctx.fillText(t("women"), W - 14, top + 14);
  geo = { mid, gap, top, bot, rowH, H, d };
  const S = t("st");
  $("#stats").innerHTML = [[S.total, nf(s.n)], [S.median, nf(s.med, 1)], [S.young, nf(s.young * 100, 1) + " %"], [S.work, nf(s.work * 100, 1) + " %"], [S.old, nf(s.old * 100, 1) + " %"], [S.ratio, nf(s.ratio, 0)], [S.c100, nf(s.c100)]]
    .map(([k, v], i) => `<div${i === 5 ? ` title="${E(t("ratioNote", { v: nf(s.ratio, 0) }))}"` : ""}><dt>${E(k)}</dt><dd>${E(v)}</dd></div>`).join("");
  $("#cmpKey").hidden = !crec; if (crec) $("#cmpKey").textContent = t("cmpKeyT", { y: cy }); $("#projKey").hidden = !rec.proj;
  cv.setAttribute("aria-label", t("pyrA", { r: regionLabel(region), y, n: nf(s.n), m: nf(s.med, 1) }));
  KIT.store.set("pp:state", { region, y, cmp: $("#cmp").value, share });
}
function niceStep(mx) { const s0 = mx / 4, p = 10 ** Math.floor(Math.log10(s0)), m = s0 / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p; }
const short = v => v >= 1e6 ? nf(v / 1e6, 1) + " M" : v >= 1000 ? nf(v / 1000, v % 1000 ? 1 : 0) + " k" : nf(v);
cv.addEventListener("mousemove", e => {
  const tip = $("#tip"); if (!geo) return; const r = cv.getBoundingClientRect(), y = (e.clientY - r.top) / r.height * cv.height;
  const a = Math.floor((geo.H - geo.bot - y) / geo.rowH); if (a < 0 || a > 100) { tip.hidden = true; return; }
  tip.textContent = t("tipT", { a: t("age", { a: a === 100 ? "100+" : a }), m: nf(geo.d[0][a]), w: nf(geo.d[1][a]) }); tip.hidden = false;
  const wr = cv.parentElement.getBoundingClientRect(); tip.style.left = Math.min(wr.width - tip.offsetWidth - 4, e.clientX - wr.left + 12) + "px"; tip.style.top = (e.clientY - wr.top + 12) + "px";
});
cv.addEventListener("mouseleave", () => { $("#tip").hidden = true; });
/* ---------- controls ---------- */
function setRange() { const ys = yearsOf(region), el = $("#year"); el.min = ys[0]; el.max = ys[ys.length - 1]; if (+el.value > +el.max) el.value = el.max; if (+el.value < +el.min) el.value = el.min; }
$("#year").addEventListener("input", draw);
$("#cmp").addEventListener("change", draw);
$("#share").addEventListener("change", draw);
$("#region").addEventListener("change", async e => {
  const code = e.target.value; stopPlay();
  try { await loadRegion(code); region = code; } catch (err) { $("#status").textContent = t("loadErr", { e: err.message }); e.target.value = region; return; }
  if (code === "00") $("#status").textContent = "";
  setRange(); fillCompare(); draw();
});
function stopPlay() { if (playT) { clearInterval(playT); playT = 0; $("#play").textContent = t("play"); } }
$("#play").addEventListener("click", () => {
  if (playT) { stopPlay(); return; } const el = $("#year"); if (+el.value >= +el.max) el.value = el.min;
  $("#play").textContent = t("stop"); playT = setInterval(() => { const v = +el.value + 1; if (v > +el.max) { stopPlay(); return; } el.value = v; draw(); }, 140);
});
new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
const saved = KIT.store.get("pp:state", null);
KIT.i18n(D, () => {
  if (!playT) $("#play").textContent = t("play");
  if (!regions.length) { $("#region").innerHTML = `<option value="00">${E(t("sweden"))}</option>`; } else fillRegions();
  if (saved && !draw.once) { draw.once = true; if (saved.region === "00") { $("#year").value = saved.y; $("#share").checked = !!saved.share; } }
  setRange(); fillCompare(); if (saved && saved.cmp && !draw.cmpOnce) { draw.cmpOnce = true; $("#cmp").value = saved.cmp; } draw();
});
loadRegions();
