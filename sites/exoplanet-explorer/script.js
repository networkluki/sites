const $ = s => document.querySelector(s), E = KIT.esc;
const P = window.EXO.map(a => ({ name:a[0], host:a[1], ly:a[2], r:a[3], m:a[4], per:a[5], teq:a[6], ins:a[7], teff:a[8], year:a[9], method:a[10], a:a[11] }));
P.forEach(p => { p.hz = p.ins != null && p.ins >= .35 && p.ins <= 1.75 && p.r < 2.5; p.type = p.r < 1.25 ? "rock" : p.r < 2 ? "super" : p.r < 4 ? "mini" : p.r < 10 ? "nept" : "jup"; });
const TCOL = { rock:"#c49a6c", super:"#e0b386", mini:"#7cc8ff", nept:"#5b7cff", jup:"#ffb35a" };
const D = {
  sv:{title:"Exoplanetutforskaren",h:"Exoplanetutforskaren",back:"← Alla sidor",qPh:"Sök planet eller stjärna …",onlyHz:"Bara i beboelig zon",view:"Diagram",chartA:"Diagram över exoplaneter",listH:"Planeterna",src:"Data: NASA Exoplanet Archive (planeter med känt avstånd och radie – de ~450 närmaste plus alla möjligt beboeliga). Hämtat december 2026.",
    charts:{dist:"Avstånd och storlek",hz:"Beboelig zon (instrålning)",year:"Upptäckter per år"},allM:"Alla metoder",
    k:["planeter i urvalet","möjligt beboeliga","närmaste (ljusår)","vanligaste metoden"],
    types:{rock:"Stenplanet",super:"Superjord",mini:"Mini-Neptunus",nept:"Neptunuslik",jup:"Gasjätte"},
    cols:["Planet","Stjärna","Avstånd (ljusår)","Radie (jorden=1)","Massa (jorden=1)","Omloppstid (dagar)","Temp (°C)","Upptäckt"],
    host:"Stjärna",dist:"Avstånd",radius:"Radie",mass:"Massa",period:"Ett varv",temp:"Jämviktstemperatur",ins:"Instrålning",year:"Upptäckt",method:"Metod",orbit:"Avstånd till stjärnan",type:"Typ",hzB:"I beboelig zon",earth:"Jorden",jupiter:"Jupiter",lightyears:"ljusår",days:"dagar",au:"AE",xEarth:"× jorden",
    travel:"Med den snabbaste rymdsonden (Parker, 690 000 km/h) tar resan ungefär {y} år.",pick:"Klicka på en planet i diagrammet eller listan.",
    nDist:"Varje prick är en planet. X: avstånd (log), Y: radie (log). Grönt band = jordstora.",nHz:"X: hur mycket solljus planeten får jämfört med jorden. Det gröna bandet är den beboeliga zonen där flytande vatten kan finnas.",nYear:"Antal upptäckta planeter (i urvalet) per år och metod."},
  en:{title:"Exoplanet explorer",h:"Exoplanet explorer",back:"← All sites",qPh:"Search planet or star …",onlyHz:"Only in habitable zone",view:"Chart",chartA:"Chart of exoplanets",listH:"The planets",src:"Data: NASA Exoplanet Archive (planets with known distance and radius – the ~450 closest plus all potentially habitable ones). Fetched December 2026.",
    charts:{dist:"Distance and size",hz:"Habitable zone (insolation)",year:"Discoveries per year"},allM:"All methods",
    k:["planets in this set","potentially habitable","closest (light years)","most common method"],
    types:{rock:"Rocky planet",super:"Super-Earth",mini:"Mini-Neptune",nept:"Neptune-like",jup:"Gas giant"},
    cols:["Planet","Star","Distance (ly)","Radius (Earth=1)","Mass (Earth=1)","Orbit (days)","Temp (°C)","Found"],
    host:"Star",dist:"Distance",radius:"Radius",mass:"Mass",period:"One orbit",temp:"Equilibrium temperature",ins:"Insolation",year:"Discovered",method:"Method",orbit:"Distance to star",type:"Type",hzB:"In habitable zone",earth:"Earth",jupiter:"Jupiter",lightyears:"light years",days:"days",au:"AU",xEarth:"× Earth",
    travel:"With the fastest probe (Parker, 690,000 km/h) the trip would take about {y} years.",pick:"Click a planet in the chart or the list.",
    nDist:"Each dot is a planet. X: distance (log), Y: radius (log). Green band = Earth-sized.",nHz:"X: how much starlight the planet gets compared with Earth. The green band is the habitable zone where liquid water could exist.",nYear:"Number of discovered planets (in this set) per year and method."}
};
const t = (k, v) => KIT.t(k, v);
let chart = "dist", sel = null, sortK = 2, sortD = 1;
const nf = (n, d = 1) => n == null ? "–" : (+n).toLocaleString(KIT.lang, { maximumFractionDigits:d });
function list(){ const q = $("#q").value.trim().toLowerCase(), m = $("#method").value, hz = $("#hz").checked; return P.filter(p => (!q || p.name.toLowerCase().includes(q) || p.host.toLowerCase().includes(q)) && (!m || p.method === m) && (!hz || p.hz)); }
const cv = $("#cv"), g = cv.getContext("2d"); let W = 0, H = 0, pts = [];
function size(){ const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); }
function draw(){
  const F = list(), pad = { l:46, r:14, t:14, b:34 }; g.clearRect(0, 0, W, H); pts = []; g.font = "11px system-ui";
  const lx = (v, a, b) => pad.l + (Math.log10(v) - Math.log10(a)) / (Math.log10(b) - Math.log10(a)) * (W - pad.l - pad.r), ly = (v, a, b) => H - pad.b - (Math.log10(v) - Math.log10(a)) / (Math.log10(b) - Math.log10(a)) * (H - pad.t - pad.b);
  const axes = (xs, ys, fx, fy) => { g.strokeStyle = "#ffffff14"; g.fillStyle = "#8c99b3"; xs.forEach(v => { const x = fx(v); g.beginPath(); g.moveTo(x, pad.t); g.lineTo(x, H - pad.b); g.stroke(); g.fillText(v, x - 8, H - pad.b + 14); }); ys.forEach(v => { const y = fy(v); g.beginPath(); g.moveTo(pad.l, y); g.lineTo(W - pad.r, y); g.stroke(); g.fillText(v, 6, y + 4); }); };
  if (chart === "dist") { const fx = v => lx(v, 3, 5000), fy = v => ly(v, .3, 30); axes([5, 10, 50, 100, 500, 1000, 5000], [.5, 1, 2, 5, 10, 20], fx, fy);
    g.fillStyle = "#46e0a022"; g.fillRect(pad.l, fy(1.25), W - pad.l - pad.r, fy(.8) - fy(1.25)); g.fillStyle = "#8c99b3"; g.fillText(t("lightyears") + " →", W - 70, H - 6);
    F.forEach(p => { if (p.ly < 3 || p.r < .3) return; const x = fx(p.ly), y = fy(Math.min(30, p.r)); pts.push([x, y, p]); dot(x, y, p); }); }
  else if (chart === "hz") { const fx = v => lx(v, .01, 3000), fy = v => ly(v, .3, 30); axes([.01, .1, 1, 10, 100, 1000], [.5, 1, 2, 5, 10, 20], fx, fy);
    g.fillStyle = "#46e0a026"; g.fillRect(fx(.35), pad.t, fx(1.75) - fx(.35), H - pad.t - pad.b); g.fillStyle = "#46e0a0"; g.fillText("🌍", fx(1) - 7, fy(1) + 4);
    g.fillStyle = "#8c99b3"; g.fillText("← " + (KIT.lang === "sv" ? "kallare" : "colder") + "   " + (KIT.lang === "sv" ? "varmare" : "hotter") + " →", W / 2 - 50, H - 6);
    F.forEach(p => { if (p.ins == null) return; const x = fx(Math.max(.01, Math.min(3000, p.ins))), y = fy(Math.min(30, p.r)); pts.push([x, y, p]); dot(x, y, p); }); }
  else { const yrs = {}; F.forEach(p => { const y = p.year; yrs[y] = yrs[y] || {}; yrs[y][p.method] = (yrs[y][p.method] || 0) + 1; }); const ys = Object.keys(yrs).map(Number).sort(), y0 = Math.min(...ys, 1995), y1 = Math.max(...ys, 2026), mx = Math.max(1, ...ys.map(y => Object.values(yrs[y]).reduce((a, b) => a + b, 0))), bw = (W - pad.l - pad.r) / (y1 - y0 + 1), MC = { Transit:"#5ab0ff", "Radial Velocity":"#ffb35a", Imaging:"#c78bff", Microlensing:"#46e0a0" };
    for (let y = y0; y <= y1; y++) { let acc = 0; Object.entries(yrs[y] || {}).forEach(([m, n]) => { const h = n / mx * (H - pad.t - pad.b); g.fillStyle = MC[m] || "#8c99b3"; g.fillRect(pad.l + (y - y0) * bw + 1, H - pad.b - acc - h, bw - 2, h); acc += h; }); if (y % 5 === 0) { g.fillStyle = "#8c99b3"; g.fillText(y, pad.l + (y - y0) * bw - 6, H - pad.b + 14); } }
    let lxp = pad.l; Object.entries(MC).forEach(([m, c]) => { g.fillStyle = c; g.fillRect(lxp, pad.t, 10, 10); g.fillStyle = "#c9d4ea"; g.fillText(m, lxp + 14, pad.t + 9); lxp += g.measureText(m).width + 30; }); }
  $("#chartNote").textContent = t({ dist:"nDist", hz:"nHz", year:"nYear" }[chart]);
}
function dot(x, y, p){ g.fillStyle = TCOL[p.type] + (p.hz ? "" : "bb"); g.beginPath(); g.arc(x, y, p === sel ? 7 : p.hz ? 4.5 : 3, 0, 7); g.fill(); if (p.hz) { g.strokeStyle = "#46e0a0"; g.lineWidth = 1.5; g.stroke(); } if (p === sel) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.stroke(); g.fillStyle = "#fff"; g.fillText(p.name, x + 9, y - 6); } }
cv.addEventListener("click", e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null, bd = 196; pts.forEach(([px, py, p]) => { const d = (px - x) ** 2 + (py - y) ** 2; if (d < bd) { bd = d; best = p; } }); if (best) { sel = best; draw(); detail(); } });
function detail(){
  const el = $("#detail"); if (!sel) { el.innerHTML = `<p class="muted">${E(t("pick"))}</p>`; return; } const p = sel;
  const yrs = p.ly * 9.4607e12 / 690000 / 24 / 365.25, er = Math.min(110, Math.max(4, p.r * 14)), jr = 11.2 * 14 > 110 ? 110 : 11.2 * 14;
  el.innerHTML = `<h2>${E(p.name)}</h2>${p.hz ? `<span class="hzb">🌱 ${E(t("hzB"))}</span>` : ""}<div class="cmp"><div><i style="width:14px;height:14px;background:#4f9dff"></i>${E(t("earth"))}</div><div><i style="width:${er}px;height:${er}px;background:${TCOL[p.type]}"></i>${E(p.name)}</div>${p.r > 4 ? `<div><i style="width:${jr * .7}px;height:${jr * .7}px;background:#e0b386"></i>${E(t("jupiter"))}</div>` : ""}</div>
  <dl class="kv"><dt>${E(t("type"))}</dt><dd>${E(t("types")[p.type])}</dd><dt>${E(t("host"))}</dt><dd>${E(p.host)}${p.teff ? ` (${nf(p.teff, 0)} K)` : ""}</dd><dt>${E(t("dist"))}</dt><dd>${nf(p.ly)} ${E(t("lightyears"))}</dd><dt>${E(t("radius"))}</dt><dd>${nf(p.r, 2)} ${E(t("xEarth"))}</dd><dt>${E(t("mass"))}</dt><dd>${p.m == null ? "–" : nf(p.m, 2) + " " + t("xEarth")}</dd><dt>${E(t("period"))}</dt><dd>${nf(p.per, 2)} ${E(t("days"))}</dd><dt>${E(t("orbit"))}</dt><dd>${p.a == null ? "–" : nf(p.a, 3) + " " + t("au")}</dd><dt>${E(t("temp"))}</dt><dd>${p.teq == null ? "–" : nf(p.teq - 273, 0) + " °C"}</dd><dt>${E(t("ins"))}</dt><dd>${p.ins == null ? "–" : nf(p.ins, 2) + " " + t("xEarth")}</dd><dt>${E(t("year"))}</dt><dd>${p.year} · ${E(p.method)}</dd></dl>
  <p class="small muted">${E(t("travel", { y:nf(yrs, 0) }))}</p>`;
}
function table(){
  const F = list(), keys = ["name", "host", "ly", "r", "m", "per", "teq", "year"];
  F.sort((a, b) => { const k = keys[sortK], x = a[k] ?? -1e9, y = b[k] ?? -1e9; return (typeof x === "string" ? x.localeCompare(y) : x - y) * sortD; });
  $("#tbl").innerHTML = `<tr>${t("cols").map((c, i) => `<th data-i="${i}">${E(c)}${i === sortK ? (sortD > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr>` + F.slice(0, 400).map((p, i) => `<tr data-n="${E(p.name)}"><td>${p.hz ? "🌱 " : ""}${E(p.name)}</td><td>${E(p.host)}</td><td class="n">${nf(p.ly)}</td><td class="n">${nf(p.r, 2)}</td><td class="n">${nf(p.m, 1)}</td><td class="n">${nf(p.per, 1)}</td><td class="n">${p.teq == null ? "–" : nf(p.teq - 273, 0)}</td><td class="n">${p.year}</td></tr>`).join("");
  const near = [...P].sort((a, b) => a.ly - b.ly)[0], meth = {}; P.forEach(p => meth[p.method] = (meth[p.method] || 0) + 1);
  $("#kpis").innerHTML = [[F.length, t("k")[0]], [F.filter(p => p.hz).length, t("k")[1]], [nf(near.ly) + " · " + near.name, t("k")[2]], [Object.entries(meth).sort((a, b) => b[1] - a[1])[0][0], t("k")[3]]].map(([b, s]) => `<div><b>${E(String(b))}</b><span>${E(s)}</span></div>`).join("");
}
$("#tbl").addEventListener("click", e => { const th = e.target.closest("th"); if (th) { const i = +th.dataset.i; sortD = sortK === i ? -sortD : 1; sortK = i; table(); return; } const tr = e.target.closest("tr[data-n]"); if (tr) { sel = P.find(p => p.name === tr.dataset.n); draw(); detail(); $("#detail").scrollIntoView({ behavior:"smooth", block:"nearest" }); } });
["q", "method", "hz"].forEach(id => $("#" + id).addEventListener("input", () => { draw(); table(); }));
$("#chart").onchange = () => { chart = $("#chart").value; draw(); };
addEventListener("resize", () => { size(); draw(); });
sel = P.find(p => p.name === "Proxima Cen b") || P[0];
KIT.i18n(D, () => { const ms = [...new Set(P.map(p => p.method))].sort(); const mv = $("#method").value; $("#method").innerHTML = `<option value="">${E(t("allM"))}</option>` + ms.map(m => `<option>${E(m)}</option>`).join(""); $("#method").value = mv; $("#chart").innerHTML = Object.entries(t("charts")).map(([k, v]) => `<option value="${k}" ${k === chart ? "selected" : ""}>${E(v)}</option>`).join(""); size(); draw(); detail(); table(); });
