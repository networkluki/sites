const $ = s => document.querySelector(s), E = KIT.esc;
const C = window.COUNTRIES.map(([a2, sv, en, rings]) => ({ a2, sv, en, rings, area:rings.reduce((s, r) => s + Math.abs(r.reduce((a, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return a + x * y2 - x2 * y; }, 0) / 2), 0) }));
const WCITY = [["Stockholm","Stockholm",59.33,18.07],["London","London",51.51,-.13],["Paris","Paris",48.86,2.35],["Berlin","Berlin",52.52,13.4],["Madrid","Madrid",40.42,-3.7],["Rom","Rome",41.9,12.5],["Moskva","Moscow",55.76,37.62],["Kairo","Cairo",30.04,31.24],["Nairobi","Nairobi",-1.29,36.82],["Kapstaden","Cape Town",-33.92,18.42],["Lagos","Lagos",6.52,3.38],["Istanbul","Istanbul",41.01,28.98],["Dubai","Dubai",25.2,55.27],["Mumbai","Mumbai",19.08,72.88],["Delhi","Delhi",28.61,77.21],["Peking","Beijing",39.9,116.4],["Shanghai","Shanghai",31.23,121.47],["Tokyo","Tokyo",35.68,139.69],["Seoul","Seoul",37.57,126.98],["Bangkok","Bangkok",13.76,100.5],["Singapore","Singapore",1.35,103.82],["Jakarta","Jakarta",-6.2,106.85],["Sydney","Sydney",-33.87,151.21],["Auckland","Auckland",-36.85,174.76],["New York","New York",40.71,-74.01],["Los Angeles","Los Angeles",34.05,-118.24],["Chicago","Chicago",41.88,-87.63],["Toronto","Toronto",43.65,-79.38],["Mexico City","Mexico City",19.43,-99.13],["Havanna","Havana",23.11,-82.37],["Bogotá","Bogotá",4.71,-74.07],["Lima","Lima",-12.05,-77.04],["Rio de Janeiro","Rio de Janeiro",-22.91,-43.17],["Buenos Aires","Buenos Aires",-34.6,-58.38],["Santiago","Santiago",-33.45,-70.67],["Reykjavik","Reykjavik",64.15,-21.94],["Oslo","Oslo",59.91,10.75],["Helsingfors","Helsinki",60.17,24.94],["Aten","Athens",37.98,23.73],["Teheran","Tehran",35.69,51.39],["Karachi","Karachi",24.86,67.0],["Anchorage","Anchorage",61.22,-149.9],["Honolulu","Honolulu",21.31,-157.86]];
const SCITY = [["Stockholm",59.33,18.07],["Göteborg",57.71,11.97],["Malmö",55.6,13.0],["Uppsala",59.86,17.64],["Västerås",59.61,16.55],["Örebro",59.27,15.21],["Linköping",58.41,15.62],["Helsingborg",56.05,12.69],["Jönköping",57.78,14.16],["Norrköping",58.59,16.18],["Lund",55.7,13.19],["Umeå",63.83,20.26],["Gävle",60.67,17.14],["Borås",57.72,12.94],["Sundsvall",62.39,17.31],["Karlstad",59.38,13.5],["Växjö",56.88,14.81],["Halmstad",56.67,12.86],["Luleå",65.58,22.15],["Östersund",63.18,14.64],["Kiruna",67.86,20.23],["Falun",60.61,15.63],["Kalmar",56.66,16.36],["Visby",57.64,18.3],["Karlskrona",56.16,15.59],["Skellefteå",64.75,20.95],["Mora",61.0,14.54],["Ystad",55.43,13.82]];
const MODES = { world:{ view:[-180, -60, 180, 85], pool:"countries" }, europe:{ view:[-25, 34, 45, 72], pool:"countries" }, cities:{ view:[-180, -60, 180, 85], pool:"wcity" }, sweden:{ view:[9, 54.8, 25.5, 69.5], pool:"scity" } };
const EUROPE = new Set("AL AT BA BE BG BY CH CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LT LU LV MD ME MK NL NO PL PT RO RS RU SE SI SK UA XK CY".split(" "));
const D = {
  sv:{title:"Geoquizet",h:"Geoquizet",back:"← Alla sidor",start:"▶ Starta",again:"↺ Spela igen",mapA:"Karta",bestH:"Rekord",
    modes:{world:"🌍 Länder i världen",europe:"🇪🇺 Länder i Europa",cities:"🏙️ Världsstäder",sweden:"🇸🇪 Svenska städer"},
    ask:"Klicka på <b>{n}</b>",score:"Fråga {i}/10 · {p} poäng",right:"✔ Rätt! +{p}",wrong:"✘ Det där var {c}.",dist:"{d} km bort · +{p} poäng",end:"Klart! {p} poäng av 1000.",newBest:"Nytt rekord! 🎉",intro:"Välj ett läge och tryck Starta. Tio frågor per omgång.",
    sea:"havet",bestRow:"{m}: {p}"},
  en:{title:"Geo quiz",h:"Geo quiz",back:"← All sites",start:"▶ Start",again:"↺ Play again",mapA:"Map",bestH:"Best scores",
    modes:{world:"🌍 Countries of the world",europe:"🇪🇺 Countries of Europe",cities:"🏙️ World cities",sweden:"🇸🇪 Swedish cities"},
    ask:"Click <b>{n}</b>",score:"Question {i}/10 · {p} points",right:"✔ Correct! +{p}",wrong:"✘ That was {c}.",dist:"{d} km away · +{p} points",end:"Done! {p} points out of 1000.",newBest:"New record! 🎉",intro:"Choose a mode and press Start. Ten questions per round.",
    sea:"the sea",bestRow:"{m}: {p}"}
};
const t = (k, v) => KIT.t(k, v), nm = o => KIT.lang === "en" ? o.en : o.sv;
let mode = KIT.store.get("gq-mode", "europe"), Q = [], qi = -1, score = 0, wait = false, marks = [], view = MODES[mode].view;
const cv = $("#map"), g = cv.getContext("2d"); let W = 0, H = 0;
function size(){ const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); draw(); }
// equirectangular with cos(lat) correction for the view centre
const proj = (lon, lat) => { const [x0, y0, x1, y1] = view, k = Math.cos((y0 + y1) / 2 * Math.PI / 180), sx = W / ((x1 - x0) * k), sy = H / (y1 - y0), s = Math.min(sx, sy), ox = (W - (x1 - x0) * k * s) / 2, oy = (H - (y1 - y0) * s) / 2; return [ox + (lon - x0) * k * s, oy + (y1 - lat) * s]; };
const unproj = (px, py) => { const [x0, y0, x1, y1] = view, k = Math.cos((y0 + y1) / 2 * Math.PI / 180), s = Math.min(W / ((x1 - x0) * k), H / (y1 - y0)), ox = (W - (x1 - x0) * k * s) / 2, oy = (H - (y1 - y0) * s) / 2; return [(px - ox) / (k * s) + x0, y1 - (py - oy) / s]; };
function inRing(r, x, y){ let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
const countryAt = (lon, lat) => C.find(c => c.rings.some(r => inRing(r, lon, lat)));
function draw(){
  g.fillStyle = "#0b2a4a"; g.fillRect(0, 0, W, H);
  const cur = Q[qi], answered = wait && cur;
  for (const c of C) { let fill = "#2f5d3a"; if (answered && cur.kind === "c" && c === cur.o) fill = "#46e0a0"; if (marks.some(m => m.c === c)) fill = marks.find(m => m.c === c).ok ? "#46e0a0" : "#ff7a85";
    if (mode === "sweden" && c.a2 === "SE") fill = "#3d7a4a";
    g.fillStyle = fill; g.strokeStyle = "#163a22"; g.lineWidth = .7; for (const r of c.rings) { g.beginPath(); r.forEach(([x, y], i) => { const [px, py] = proj(x, y); i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath(); g.fill(); g.stroke(); } }
  marks.forEach(m => { if (!m.p) return; const [x, y] = proj(...m.p); g.fillStyle = "#ffb35a"; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); if (m.t) { const [tx, ty] = proj(...m.t); g.strokeStyle = "#fff8"; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]); g.fillStyle = "#46e0a0"; g.beginPath(); g.arc(tx, ty, 6, 0, 7); g.fill(); g.fillStyle = "#fff"; g.font = "bold 13px system-ui"; g.fillText(m.label, tx + 8, ty - 6); } });
}
function newRound(){
  const M = MODES[mode]; view = M.view; let pool;
  if (M.pool === "countries") pool = C.filter(c => c.a2 !== "AQ" && c.a2 !== "XX" && (mode === "europe" ? EUROPE.has(c.a2) : c.area > 4)).map(o => ({ kind:"c", o }));
  else if (M.pool === "wcity") pool = WCITY.map(([sv, en, lat, lon]) => ({ kind:"p", o:{ sv, en, lat, lon } }));
  else pool = SCITY.map(([n, lat, lon]) => ({ kind:"p", o:{ sv:n, en:n, lat, lon } }));
  Q = pool.sort(() => Math.random() - .5).slice(0, 10); qi = 0; score = 0; marks = []; wait = false; ask(); size();
}
function ask(){ if (qi >= Q.length) return end(); $("#ask").innerHTML = t("ask", { n:E(nm(Q[qi].o)) }); $("#fb").textContent = ""; $("#score").textContent = t("score", { i:qi + 1, p:score }); }
function hav(a, b){ const R = 6371, r = Math.PI / 180, dl = (b[1] - a[1]) * r, dp = (b[0] - a[0]) * r, x = Math.sin(dl / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dp / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); } // points as [lon,lat]
cv.addEventListener("click", e => {
  if (qi < 0 || qi >= Q.length) return; if (wait) { wait = false; marks = []; qi++; ask(); draw(); return; }
  const r = cv.getBoundingClientRect(), [lon, lat] = unproj(e.clientX - r.left, e.clientY - r.top), q = Q[qi];
  if (q.kind === "c") { const c = countryAt(lon, lat), ok = c === q.o; if (ok) score += 100; marks = [{ c:q.o, ok:true }]; if (c && !ok) marks.push({ c, ok:false }); $("#fb").textContent = ok ? t("right", { p:100 }) : t("wrong", { c:c ? nm(c) : t("sea") }); }
  else { const d = hav([lon, lat], [q.o.lon, q.o.lat]), lim = mode === "sweden" ? 300 : 3000, p = Math.max(0, Math.round(100 * (1 - d / lim))); score += p; marks = [{ p:[lon, lat], t:[q.o.lon, q.o.lat], label:nm(q.o) }]; $("#fb").textContent = t("dist", { d:Math.round(d).toLocaleString(KIT.lang), p }); }
  wait = true; $("#score").textContent = t("score", { i:qi + 1, p:score }); draw();
});
function end(){ const b = KIT.store.get("gq-best", {}), rec = score > (b[mode] || 0); if (rec) { b[mode] = score; KIT.store.set("gq-best", b); } $("#ask").innerHTML = E(t("end", { p:score })) + (rec ? ` <span class="ok">${E(t("newBest"))}</span>` : ""); $("#start").textContent = t("again"); qi = -1; bestUI(); }
function bestUI(){ const b = KIT.store.get("gq-best", {}); $("#best").innerHTML = Object.keys(MODES).map(m => `<span>${E(t("bestRow", { m:t("modes")[m], p:b[m] || 0 }))}</span>`).join(""); }
$("#start").onclick = newRound;
$("#modes").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; mode = b.dataset.m; KIT.store.set("gq-mode", mode); view = MODES[mode].view; qi = -1; marks = []; ui(); $("#ask").textContent = t("intro"); draw(); });
function ui(){ $("#modes").innerHTML = Object.entries(t("modes")).map(([k, v]) => `<button type="button" data-m="${k}" aria-pressed="${k === mode}">${E(v)}</button>`).join(""); if (qi >= 0) ask(); else $("#ask").textContent = t("intro"); $("#start").textContent = t("start"); bestUI(); }
addEventListener("resize", size);
KIT.i18n(D, ui);
size();
