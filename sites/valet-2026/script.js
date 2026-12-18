/* Valet 2026 på kartan: Riksdag election 2026 per municipality (data.js from Valmyndigheten) on the SCB municipality map. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const NS = "http://www.w3.org/2000/svg";
const PARTIES = ["S", "M", "SD", "V", "C", "KD", "MP", "L"];
const PC = { S: "#e8112d", SD: "#dddd00", M: "#52bdec", V: "#da291c", C: "#009933", KD: "#000077", MP: "#83cf39", L: "#006ab3", "Ö": "#8c99b3" };
const D = {
  sv: { title: "Valet 2026 på kartan", h: "Valet 2026 på kartan", back: "← Alla sidor", h1: "Riksdagsvalet 2026 på kartan",
    lead: "Så röstade Sveriges 290 kommuner i riksdagsvalet den 13 september 2026, jämfört med valet 2022. Välj vad kartan ska visa och klicka på en kommun.",
    viewsA: "Vad kartan visar", chgL: "Visa förändring sedan 2022", zAll: "Hela Sverige", zSthlm: "Stockholm", zVg: "Västra Götaland", zSk: "Skåne", mapA: "Karta över Sveriges kommuner färgade efter valresultatet",
    biggest: "Största parti", share: "Andel för {p}", change: "Förändring för {p} sedan 2022 (procentenheter)", nBig: "största i {n} kommuner",
    pn: { S: "Socialdemokraterna", M: "Moderaterna", SD: "Sverigedemokraterna", V: "Vänsterpartiet", C: "Centerpartiet", KD: "Kristdemokraterna", MP: "Miljöpartiet", L: "Liberalerna", "Ö": "Övriga partier" },
    riket: "Hela Sverige", natSub: "Valdeltagande {t} (2022: {t2}). {v} giltiga röster.", kSub: "{v} giltiga röster.", seats: "{n} mandat", seatsChg: "({d})",
    rankH: "{p}: starkast och svagast", rankChgH: "{p}: störst ökning och minskning", top: "Starkast", bottom: "Svagast", pp: "{v} p.e.", ofVotes: "{v} %", back2: "Tillbaka till hela Sverige",
    howH: "Om datan", how1: "Källa: Valmyndigheten, slutligt valresultat för riksdagsvalet 2026 (resultat.val.se). Valmyndighetens data får användas fritt med angiven källa. Andelarna gäller giltiga röster som påverkar mandatfördelningen. ”Övriga” är alla andra partier sammanlagt. Kommungränserna kommer från SCB.",
    how2: "Resultaten har hämtats en gång och ligger i en fil på sajten (data.js), eftersom Valmyndighetens server inte tillåter anrop direkt från andra webbplatser. Skriptet scripts/val/build_val.py bygger filen igen." },
  en: { title: "The 2026 election on the map", h: "The 2026 election on the map", back: "← All sites", h1: "The 2026 Swedish election on the map",
    lead: "How Sweden's 290 municipalities voted in the Riksdag election on 13 September 2026, compared with the 2022 election. Pick what the map shows and click a municipality.",
    viewsA: "What the map shows", chgL: "Show change since 2022", zAll: "All of Sweden", zSthlm: "Stockholm", zVg: "Västra Götaland", zSk: "Skåne", mapA: "Map of Sweden's municipalities coloured by the election result",
    biggest: "Largest party", share: "Share for {p}", change: "Change for {p} since 2022 (percentage points)", nBig: "largest in {n} municipalities",
    pn: { S: "Social Democrats", M: "Moderates", SD: "Sweden Democrats", V: "Left Party", C: "Centre Party", KD: "Christian Democrats", MP: "Green Party", L: "Liberals", "Ö": "Other parties" },
    riket: "All of Sweden", natSub: "Turnout {t} (2022: {t2}). {v} valid votes.", kSub: "{v} valid votes.", seats: "{n} seats", seatsChg: "({d})",
    rankH: "{p}: strongest and weakest", rankChgH: "{p}: biggest gain and loss", top: "Strongest", bottom: "Weakest", pp: "{v} pp", ofVotes: "{v}%", back2: "Back to all of Sweden",
    howH: "About the data", how1: "Source: Election Authority of Sweden (Valmyndigheten), final result of the 2026 Riksdag election (resultat.val.se). The data may be used freely with the source given. Shares are of valid votes that count for seats. “Others” are all other parties combined. Municipal borders come from SCB.",
    how2: "The results were fetched once and are stored in a file on the site (data.js), because the Election Authority's server does not allow requests straight from other websites. The script scripts/val/build_val.py rebuilds the file." }
};
let view = "big", showChg = false, sel = null;
const names = new Map(KMAP.k.map(k => [k[0], k[1]]));
const loc = () => KIT.lang === "sv" ? "sv-SE" : "en-GB";
const nf = (v, d = 0) => new Intl.NumberFormat(loc(), { maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
const share = (code, p) => { const k = VAL.k[code]; return k && k.p[p] ? k.p[p][0] : 0; };
const prev = (code, p) => { const k = VAL.k[code]; return k && k.p[p] ? k.p[p][1] : 0; };
const biggest = code => { const k = VAL.k[code]; if (!k) return null; return PARTIES.reduce((a, p) => (k.p[p] && (!a || k.p[p][0] > k.p[a][0]) ? p : a), null); };
function mix(a, b, f) { const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)); const x = h(a), y = h(b); return `rgb(${x.map((c, i) => Math.round(c + (y[i] - c) * f)).join(",")})`; }
const light = () => document.documentElement.dataset.theme === "light";
function fill(code) {
  if (view === "big") return PC[biggest(code)] || "#888";
  if (showChg) { const d = share(code, view) - prev(code, view), f = Math.min(1, Math.abs(d) / 8); return d >= 0 ? mix(light() ? "#eef0f3" : "#2a3140", "#00a888", f) : mix(light() ? "#eef0f3" : "#2a3140", "#e76624", f); }
  const vals = KMAP.k.map(k => share(k[0], view)), max = Math.max(...vals), min = Math.min(...vals), f = max > min ? (share(code, view) - min) / (max - min) : 1;
  return mix(light() ? "#f1f3f6" : "#1b2332", PC[view], 0.12 + f * 0.88);
}

/* map */
const svg = $("#map"), gK = $("#kom"), paths = new Map();
KMAP.k.forEach(([code, , d]) => { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); p.dataset.k = code; gK.appendChild(p); paths.set(code, p); });
$("#lan").setAttribute("d", KMAP.lan);
let vb = [0, 0, KMAP.w, KMAP.h]; const setVB = () => svg.setAttribute("viewBox", vb.map(v => v.toFixed(1)).join(" ")); setVB();
function zoomTo(codes) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; codes.forEach(c => { const b = paths.get(c).getBBox(); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); }); const r = svg.getBoundingClientRect(), ar = r.width / Math.max(1, r.height); let w = (x1 - x0) * 1.2, h = (y1 - y0) * 1.2; if (w / h < ar) w = h * ar; else h = w / ar; vb = [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w, h]; setVB(); }
document.querySelectorAll("[data-zoom]").forEach(b => b.addEventListener("click", () => { const z = b.dataset.zoom; if (z === "all") { vb = [0, 0, KMAP.w, KMAP.h]; setVB(); } else zoomTo(KMAP.k.filter(k => k[0].startsWith(z)).map(k => k[0])); }));
svg.addEventListener("wheel", e => { e.preventDefault(); const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse()), k = Math.exp(e.deltaY * 0.0015); vb = [q.x - (q.x - vb[0]) * k, q.y - (q.y - vb[1]) * k, vb[2] * k, vb[3] * k]; setVB(); }, { passive: false });
let drag = null, moved = 0;
svg.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, vb: vb.slice() }; moved = 0; svg.setPointerCapture(e.pointerId); });
svg.addEventListener("pointermove", e => { if (!drag) { hover(e); return; } moved = Math.max(moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y)); if (moved > 4) { const m = svg.getScreenCTM(); vb = [drag.vb[0] - (e.clientX - drag.x) / m.a, drag.vb[1] - (e.clientY - drag.y) / m.d, vb[2], vb[3]]; setVB(); } });
svg.addEventListener("pointerup", e => { const click = drag && moved <= 4; drag = null; if (click) { const el = document.elementFromPoint(e.clientX, e.clientY), p = el && el.closest && el.closest("#kom path"); if (p) { sel = sel === p.dataset.k ? null : p.dataset.k; renderSide(); renderSel(); } } });
svg.addEventListener("pointerleave", () => { $("#tip").hidden = true; });
function hover(e) {
  const p = e.target.closest && e.target.closest("#kom path"), tip = $("#tip"); if (!p) { tip.hidden = true; return; }
  const c = p.dataset.k, b = biggest(c), v = view === "big" ? b : view;
  tip.innerHTML = `<b>${E(names.get(c))}</b><br>${view === "big" ? `${E(t("biggest"))}: ${E(t("pn")[b])} ${nf(share(c, b), 1)} %` : `${E(v)}: ${nf(share(c, v), 1)} % <span class="muted">(2022: ${nf(prev(c, v), 1)} %)</span>`}`;
  tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - r.width - 6, e.clientX + 12) + "px"; tip.style.top = Math.max(6, e.clientY - r.height - 10) + "px";
}

/* rendering */
function paint() { paths.forEach((p, c) => { p.style.fill = fill(c); }); renderLegend(); renderSel(); }
function renderSel() { $("#sel").setAttribute("d", sel ? paths.get(sel).getAttribute("d") : ""); }
function renderLegend() {
  if (view === "big") {
    const cnt = {}; KMAP.k.forEach(k => { const b = biggest(k[0]); cnt[b] = (cnt[b] || 0) + 1; });
    $("#legend").innerHTML = `<b class="small">${E(t("biggest"))}</b><div class="lgs">${PARTIES.filter(p => cnt[p]).map(p => `<span><i style="background:${PC[p]}"></i>${E(p)} <small class="muted">${E(t("nBig", { n: cnt[p] }))}</small></span>`).join("")}</div>`;
  } else if (showChg) {
    $("#legend").innerHTML = `<b class="small">${E(t("change", { p: view }))}</b><div class="grad" style="background:linear-gradient(90deg,#e76624,${light() ? "#eef0f3" : "#2a3140"},#00a888)"></div><div class="ticks"><span>−8</span><span>0</span><span>+8</span></div>`;
  } else {
    const vals = KMAP.k.map(k => share(k[0], view));
    $("#legend").innerHTML = `<b class="small">${E(t("share", { p: t("pn")[view] }))}</b><div class="grad" style="background:linear-gradient(90deg,${mix(light() ? "#f1f3f6" : "#1b2332", PC[view], 0.12)},${PC[view]})"></div><div class="ticks"><span>${nf(Math.min(...vals), 1)} %</span><span>${nf(Math.max(...vals), 1)} %</span></div>`;
  }
}
function renderSide() {
  const isK = !!sel, k = isK ? VAL.k[sel] : VAL.national, pn = t("pn");
  $("#pH").innerHTML = isK ? `${E(names.get(sel))} <button type="button" class="linkish" id="back2">${E(t("back2"))}</button>` : E(t("riket"));
  $("#pSub").textContent = isK ? t("kSub", { v: nf(k.v) }) : t("natSub", { t: VAL.national.turnout, t2: VAL.national.turnout22, v: nf(VAL.national.v) });
  const max = Math.max(...[...PARTIES, "Ö"].map(p => Math.max(k.p[p] ? k.p[p][0] : 0, k.p[p] ? k.p[p][1] : 0)));
  $("#pBars").innerHTML = [...PARTIES, "Ö"].filter(p => k.p[p]).sort((a, b) => a === "Ö" ? 1 : b === "Ö" ? -1 : k.p[b][0] - k.p[a][0]).map(p => {
    const [a, b] = k.p[p], d = a - b, seat = !isK && VAL.national.seats[p];
    return `<div class="pb"><span class="pl"><i style="background:${PC[p]}"></i><b>${E(p)}</b> <small class="muted">${E(pn[p])}</small></span><span class="bt"><span class="b26" style="width:${(a / max * 100).toFixed(1)}%;background:${PC[p]}"></span><span class="b22" style="left:${(b / max * 100).toFixed(1)}%" title="2022: ${nf(b, 1)} %"></span></span><span class="pv"><b>${nf(a, 1)} %</b> <small class="${d >= 0 ? "up" : "down"}">${d >= 0 ? "+" : "−"}${nf(Math.abs(d), 1)}</small>${seat ? `<small class="muted"> · ${E(t("seats", { n: seat[0] }))} ${E(t("seatsChg", { d: (seat[0] - seat[1] >= 0 ? "+" : "−") + Math.abs(seat[0] - seat[1]) }))}</small>` : ""}</span></div>`;
  }).join("");
  const b2 = $("#back2"); if (b2) b2.addEventListener("click", () => { sel = null; renderSide(); renderSel(); });
  renderRank();
}
function renderRank() {
  const p = view === "big" ? "S" : view, val = c => showChg && view !== "big" ? share(c, p) - prev(c, p) : share(c, p);
  const list = KMAP.k.map(k => [k[0], val(k[0])]).sort((a, b) => b[1] - a[1]);
  $("#rankH").textContent = t(showChg && view !== "big" ? "rankChgH" : "rankH", { p: t("pn")[p] });
  const li = x => `<li><button type="button" class="linkish" data-k="${x[0]}">${E(names.get(x[0]))}</button><span>${showChg && view !== "big" ? (x[1] >= 0 ? "+" : "−") + nf(Math.abs(x[1]), 1) : nf(x[1], 1) + " %"}</span></li>`;
  $("#top").innerHTML = list.slice(0, 8).map(li).join(""); $("#bottom").innerHTML = list.slice(-8).reverse().map(li).join("");
}
document.querySelector(".side").addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (b) { sel = b.dataset.k; zoomTo([sel]); renderSide(); renderSel(); } });
function renderViews() {
  $("#views").innerHTML = `<button type="button" class="chip" data-v="big" aria-pressed="${view === "big"}">${E(t("biggest"))}</button>` + PARTIES.map(p => `<button type="button" class="chip" data-v="${p}" aria-pressed="${view === p}"><i style="background:${PC[p]}"></i>${p}</button>`).join("");
  $("#chg").disabled = view === "big";
}
$("#views").addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (!b) return; view = b.dataset.v; renderViews(); paint(); renderRank(); });
$("#chg").addEventListener("change", e => { showChg = e.target.checked; paint(); renderRank(); });
new MutationObserver(() => paint()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
KIT.i18n(D, () => { renderViews(); paint(); renderSide(); });
