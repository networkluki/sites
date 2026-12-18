const $ = s => document.querySelector(s), E = KIT.esc, R2 = Math.PI / 180;
const D = {
  sv:{title:"Jordskalv just nu",h:"Jordskalv just nu",back:"← Alla sidor",period:"Period",pH:"Senaste timmen",pD:"Senaste dygnet",pW:"Senaste veckan",pM:"Senaste månaden",minMag:"Magnitud",sig:"Betydande",reload:"↻ Uppdatera",depth:"Djup:",drag:"dra för att snurra, scrolla för zoom",globeA:"Jordglob med jordskalv",sort:"Sortera:",sTime:"Senaste",sMag:"Störst",aboutH:"Om magnitud",
    about:"Magnitudskalan är logaritmisk: varje helt steg betyder ungefär 32 gånger mer frigjord energi. Under 2,5 märks sällan, 4–5 kan kännas tydligt, 6+ kan orsaka skador och 7+ räknas som stora jordskalv. Röda punkter är grunda skalv, som oftast känns mest.",
    count:"skalv",max:"största",strong:"≥ 5,0",loading:"Hämtar …",updated:"Uppdaterad {t}",err:"Kunde inte hämta data från USGS. Försök igen om en stund.",none:"Inga skalv i urvalet.",
    mag:"Magnitud",dep:"Djup",when:"Tid",where:"Plats",tsu:"Tsunamivarning",felt:"Kändes av",people:"{n} rapporter",more:"Mer hos USGS →",ago:"{n} sedan",min:"min",hr:"h",d:"d",yes:"Ja"},
  en:{title:"Earthquakes now",h:"Earthquakes now",back:"← All sites",period:"Period",pH:"Past hour",pD:"Past day",pW:"Past week",pM:"Past month",minMag:"Magnitude",sig:"Significant",reload:"↻ Refresh",depth:"Depth:",drag:"drag to spin, scroll to zoom",globeA:"Globe with earthquakes",sort:"Sort:",sTime:"Latest",sMag:"Largest",aboutH:"About magnitude",
    about:"The magnitude scale is logarithmic: each whole step means about 32 times more energy released. Below 2.5 is rarely felt, 4–5 can be clearly felt, 6+ can cause damage and 7+ counts as a major earthquake. Red dots are shallow quakes, which are usually felt the most.",
    count:"quakes",max:"largest",strong:"≥ 5.0",loading:"Loading …",updated:"Updated {t}",err:"Could not load data from USGS. Try again in a moment.",none:"No quakes in this selection.",
    mag:"Magnitude",dep:"Depth",when:"Time",where:"Place",tsu:"Tsunami warning",felt:"Felt",people:"{n} reports",more:"More at USGS →",ago:"{n} ago",min:"min",hr:"h",d:"d",yes:"Yes"}
};
const t = (k, v) => KIT.t(k, v);
let quakes = [], sel = null, sortBy = "time", fetchedAt = 0;
const depthCol = d => d < 70 ? "#ff5b6b" : d < 300 ? "#ffb35a" : "#5ab0ff";
const magCol = m => m >= 6 ? "#ff5b6b" : m >= 4.5 ? "#ff9a4d" : m >= 2.5 ? "#ffd84d" : "#9be38f";
function ago(ms){ const m = (Date.now() - ms) / 6e4; return t("ago", { n: m < 60 ? Math.max(1, Math.round(m)) + " " + t("min") : m < 2880 ? Math.round(m / 60) + " " + t("hr") : Math.round(m / 1440) + " " + t("d") }); }
const fmt = (n, d = 1) => (+n).toLocaleString(KIT.lang, { minimumFractionDigits:d, maximumFractionDigits:d });

async function load(){
  const p = $("#period").value, m = $("#mag").value;
  const feed = m === "significant" ? `significant_${p}` : `${m === "all" ? "all" : m}_${p}`;
  $("#status").textContent = t("loading");
  try {
    const r = await fetch(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${feed}.geojson`);
    if (!r.ok) throw 0;
    const j = await r.json();
    quakes = j.features.filter(f => f.properties.mag != null).map(f => ({ id:f.id, mag:f.properties.mag, place:f.properties.place || "?", time:f.properties.time, url:f.properties.url, tsu:f.properties.tsunami, felt:f.properties.felt, lon:f.geometry.coordinates[0], lat:f.geometry.coordinates[1], depth:f.geometry.coordinates[2] }));
    fetchedAt = Date.now(); sel = null; $("#detail").hidden = true;
    $("#status").textContent = t("updated", { t:new Date().toLocaleTimeString(KIT.lang, { hour:"2-digit", minute:"2-digit" }) });
    const big = quakes.reduce((a, q) => !a || q.mag > a.mag ? q : a, null);
    if (big) { yawT = -big.lon * R2; pitchT = big.lat * R2; }
  } catch (e) { $("#status").textContent = t("err"); }
  side();
}
function side(){
  const big = quakes.reduce((a, q) => Math.max(a, q.mag), 0);
  $("#kpis").innerHTML = [[quakes.length.toLocaleString(KIT.lang), t("count")], [quakes.length ? fmt(big) : "–", t("max")], [quakes.filter(q => q.mag >= 5).length, t("strong")]].map(([b, s]) => `<div><b>${E(b)}</b><span>${E(s)}</span></div>`).join("");
  const list = [...quakes].sort((a, b) => sortBy === "mag" ? b.mag - a.mag : b.time - a.time).slice(0, 300);
  $("#list").innerHTML = list.length ? list.map(q => `<li data-id="${E(q.id)}" class="${sel && sel.id === q.id ? "sel" : ""}" tabindex="0"><span class="mag" style="background:${magCol(q.mag)}">${fmt(q.mag)}</span><span class="p"><b>${E(q.place)}</b><span>${E(ago(q.time))} · ${fmt(q.depth, 0)} km</span></span></li>`).join("") : `<li class="muted">${E(t("none"))}</li>`;
  if (sel) detail();
}
function detail(){
  const q = sel, d = $("#detail"); d.hidden = false;
  const rows = [[t("mag"), fmt(q.mag)], [t("dep"), fmt(q.depth, 0) + " km"], [t("when"), new Date(q.time).toLocaleString(KIT.lang) + " (" + ago(q.time) + ")"], [t("where"), `${fmt(q.lat, 2)}°, ${fmt(q.lon, 2)}°`]];
  if (q.felt) rows.push([t("felt"), t("people", { n:q.felt })]); if (q.tsu) rows.push([t("tsu"), t("yes")]);
  d.innerHTML = `<h3>${E(q.place)}</h3><dl>${rows.map(([a, b]) => `<dt>${E(a)}</dt><dd>${E(b)}</dd>`).join("")}</dl><a href="${E(q.url)}" target="_blank" rel="noopener">${E(t("more"))}</a>`;
}
function pick(id){ sel = quakes.find(q => q.id === id) || null; if (sel) { yawT = -sel.lon * R2; pitchT = sel.lat * R2; } side(); }
$("#list").addEventListener("click", e => { const li = e.target.closest("li[data-id]"); if (li) pick(li.dataset.id); });
$("#list").addEventListener("keydown", e => { if (e.key === "Enter") { const li = e.target.closest("li[data-id]"); if (li) pick(li.dataset.id); } });
["sTime", "sMag"].forEach(id => $("#" + id).addEventListener("click", () => { sortBy = id === "sMag" ? "mag" : "time"; $("#sTime").setAttribute("aria-pressed", sortBy === "time"); $("#sMag").setAttribute("aria-pressed", sortBy === "mag"); side(); }));
$("#period").addEventListener("change", load); $("#mag").addEventListener("change", load); $("#reload").addEventListener("click", load);
setInterval(() => { if (!document.hidden && Date.now() - fetchedAt > 3e5) load(); }, 3e4);

/* globe */
const cv = $("#cv"), g = cv.getContext("2d");
let W = 0, yaw = 0, pitch = .3, yawT = null, pitchT = null, zoom = 1, drag = null, spin = true;
function size(){ const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; cv.width = W * d; cv.height = W * d; g.setTransform(d, 0, 0, d, 0, 0); }
const v3 = (la, lo, r = 1) => { const p = la * R2, l = lo * R2; return [Math.cos(p) * Math.sin(l) * r, Math.sin(p) * r, Math.cos(p) * Math.cos(l) * r]; };
function pr([x, y, z]){ const cy = Math.cos(yaw), sy = Math.sin(yaw), x1 = x * cy + z * sy, z1 = -x * sy + z * cy, cp = Math.cos(pitch), sp = Math.sin(pitch), y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, Rr = W * .45 * zoom; return [W / 2 + x1 * Rr, W / 2 - y1 * Rr, z2]; }
// land dots: fibonacci sphere points tested against land rings
const LANDV = (window.LAND || []).map(r => ({ r, b:r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [999, 999, -999, -999]) }));
const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const DOTS = []; { const N = 9000; for (let i = 0; i < N; i++) { const y = 1 - (i + .5) / N * 2, la = Math.asin(y) / R2, lo = ((i * 137.50776) % 360) - 180; let land = false; for (const L of LANDV) if (lo >= L.b[0] && lo <= L.b[2] && la >= L.b[1] && la <= L.b[3] && inRing(L.r, lo, la)) { land = !land; } DOTS.push([v3(la, lo), land]); } }
const LANDP = LANDV.map(L => L.r.map(([lo, la]) => v3(la, lo)));
function line(pts, col, w){ g.strokeStyle = col; g.lineWidth = w; g.beginPath(); let on = false; for (const p of pts) { const q = pr(p); if (q[2] < 0) { on = false; continue; } on ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); on = true; } g.stroke(); }
function draw(){
  if (yawT != null && !drag) { const dy = ((yawT - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; yaw += dy * .08; pitch += (pitchT - pitch) * .08; if (Math.abs(dy) < .002 && Math.abs(pitchT - pitch) < .002) { yawT = null; spin = false; } }
  else if (!drag && spin) yaw += .0015;
  const Rr = W * .45 * zoom, c = W / 2; g.clearRect(0, 0, W, W);
  const b = g.createRadialGradient(c - Rr * .3, c - Rr * .3, Rr * .1, c, c, Rr); b.addColorStop(0, "#14305c"); b.addColorStop(1, "#060e1e"); g.fillStyle = b; g.beginPath(); g.arc(c, c, Rr, 0, 7); g.fill();
  for (const [p, land] of DOTS) { if (!land) continue; const q = pr(p); if (q[2] > 0) { g.fillStyle = `rgba(110,200,150,${.25 + q[2] * .5})`; g.fillRect(q[0] - 1, q[1] - 1, 2.2, 2.2); } }
  for (const ring of LANDP) line(ring, "#6fd3a055", 1);
  for (let la = -60; la <= 60; la += 30) line(Array.from({ length:73 }, (_, i) => v3(la, i * 5 - 180)), "#ffffff10", 1);
  const now = Date.now(), pulse = (now % 2000) / 2000;
  const qs = [...quakes].sort((a, b2) => a.mag - b2.mag);
  for (const q of qs) { const s = pr(v3(q.lat, q.lon, 1.005)); if (s[2] <= 0) continue; const r = Math.max(2, Math.pow(1.6, q.mag) * .9) * Math.sqrt(zoom) * W / 600; g.globalAlpha = .35 + s[2] * .6; g.fillStyle = depthCol(q.depth); g.beginPath(); g.arc(s[0], s[1], r, 0, 7); g.fill();
    if (now - q.time < 3.6e6 || (sel && sel.id === q.id)) { g.strokeStyle = sel && sel.id === q.id ? "#fff" : depthCol(q.depth); g.lineWidth = 2; g.globalAlpha = 1 - pulse; g.beginPath(); g.arc(s[0], s[1], r + pulse * 18, 0, 7); g.stroke(); } }
  g.globalAlpha = 1;
  requestAnimationFrame(draw);
}
function hit(x, y){ let best = null, bd = 400; for (const q of quakes) { const s = pr(v3(q.lat, q.lon)); if (s[2] <= 0) continue; const d = (s[0] - x) ** 2 + (s[1] - y) ** 2; if (d < bd) { bd = d; best = q; } } return best; }
cv.addEventListener("pointerdown", e => { drag = { x:e.clientX, y:e.clientY, yaw, pitch, moved:false }; cv.setPointerCapture(e.pointerId); spin = false; yawT = null; });
cv.addEventListener("pointermove", e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true; yaw = drag.yaw + dx / (W * .45 * zoom); pitch = Math.max(-1.4, Math.min(1.4, drag.pitch + dy / (W * .45 * zoom))); });
cv.addEventListener("pointerup", e => { if (drag && !drag.moved) { const r = cv.getBoundingClientRect(), q = hit(e.clientX - r.left, e.clientY - r.top); if (q) pick(q.id); } drag = null; });
cv.addEventListener("wheel", e => { e.preventDefault(); zoom = Math.max(.8, Math.min(4, zoom * (e.deltaY < 0 ? 1.12 : .89))); }, { passive:false });
addEventListener("resize", size);
KIT.i18n(D, () => side());
size(); draw(); load();
