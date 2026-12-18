"use strict";
const $ = s => document.querySelector(s), t = KIT.t, esc = KIT.esc;
const T = {
 sv:{title:"ISS i realtid",back:"← Alla sidor",h:"ISS i realtid",follow:"Följ ISS",drag:"Dra för att snurra · scrolla för zoom",near:"Nära din stad",me:"📍 Min plats",myPos:"Min plats",
  nearNote:"Visar när ISS passerar inom ca 2 000 km under de kommande 3 timmarna. Om den syns beror på mörker och väder – bäst i skymning och gryning.",
  lat:"Latitud",lon:"Longitud",alt:"Höjd",vel:"Hastighet",vis:"Belysning",upd:"Uppdaterad",daylight:"I solljus",eclipsed:"I jordskugga",now:"Avstånd just nu: {d} km",none:"Ingen passage inom 2 000 km de närmaste 3 timmarna.",pass:"{time} – ca {d} km bort",fail:"Kunde inte hämta position just nu. Försöker igen …",geoFail:"Positionen kunde inte hämtas.",
  facts:"<h2>Visste du?</h2><ul><li>ISS färdas ca 27 600 km/h – ett varv runt jorden tar ungefär 92 minuter.</li><li>Den ligger ca 400 km upp, ungefär avståndet Stockholm–Göteborg.</li><li>Besättningen ser ca 16 soluppgångar per dygn.</li><li>Stationen är stor som en fotbollsplan och har varit bemannad sedan år 2000.</li></ul><p class='muted'>Data: wheretheiss.at</p>"},
 en:{title:"ISS Live Tracker",back:"← All sites",h:"ISS Live Tracker",follow:"Follow ISS",drag:"Drag to spin · scroll to zoom",near:"Near your city",me:"📍 My location",myPos:"My location",
  nearNote:"Shows when the ISS passes within about 2,000 km over the next 3 hours. Whether you can see it depends on darkness and weather – best at dusk and dawn.",
  lat:"Latitude",lon:"Longitude",alt:"Altitude",vel:"Speed",vis:"Lighting",upd:"Updated",daylight:"In sunlight",eclipsed:"In Earth's shadow",now:"Distance right now: {d} km",none:"No pass within 2,000 km in the next 3 hours.",pass:"{time} – about {d} km away",fail:"Couldn't get the position right now. Retrying …",geoFail:"Couldn't get your position.",
  facts:"<h2>Did you know?</h2><ul><li>The ISS travels about 27,600 km/h – one lap around Earth takes about 92 minutes.</li><li>It is about 400 km up, roughly the distance from Stockholm to Gothenburg.</li><li>The crew sees about 16 sunrises a day.</li><li>The station is the size of a football pitch and has been crewed since 2000.</li></ul><p class='muted'>Data: wheretheiss.at</p>"}};
const CITIES = [["Stockholm",59.33,18.07],["Göteborg",57.71,11.97],["Malmö",55.6,13],["Umeå",63.83,20.26],["Kiruna",67.86,20.23],["London",51.51,-.13],["New York",40.71,-74.01],["Los Angeles",34.05,-118.24],["Tokyo",35.68,139.69],["Sydney",-33.87,151.21],["Kapstaden",-33.92,18.42],["Rio de Janeiro",-22.91,-43.17]];
let place = KIT.store.get("iss-place", { n: "Stockholm", lat: 59.33, lon: 18.07 }), cur = null, track = [], trail = KIT.store.get("iss-trail", []), last = 0;
const R2 = Math.PI / 180, ER = 6371;
const dist = (a1, o1, a2, o2) => { const d = Math.sin((a2 - a1) * R2 / 2) ** 2 + Math.cos(a1 * R2) * Math.cos(a2 * R2) * Math.sin((o2 - o1) * R2 / 2) ** 2; return 2 * ER * Math.asin(Math.sqrt(d)); };
async function fetchNow(){ try { const r = await fetch("https://api.wheretheiss.at/v1/satellites/25544"); if (!r.ok) throw 0; cur = await r.json(); last = Date.now(); trail.push([cur.latitude, cur.longitude, cur.timestamp]); trail = trail.filter(p => cur.timestamp - p[2] < 5400).slice(-400); KIT.store.set("iss-trail", trail); stats(); near(); } catch (e) { $("#stats").innerHTML = `<p class="muted">${t("fail")}</p>`; } }
async function fetchTrack(){ try { const now = Math.floor(Date.now() / 1000); let pts = []; for (let k = 0; k < 2; k++) { const ts = Array.from({ length: 10 }, (_, j) => now + (k * 10 + j + 1) * 540).join(","); const r = await fetch(`https://api.wheretheiss.at/v1/satellites/25544/positions?timestamps=${ts}&units=kilometers`); if (!r.ok) throw 0; pts = pts.concat(await r.json()); } track = pts.map(p => [p.latitude, p.longitude, p.timestamp]); near(); } catch (e) {} }
function stats(){ if (!cur) return; const L = KIT.lang === "sv" ? "sv-SE" : "en-GB", f = (n, d = 0) => n.toLocaleString(L, { maximumFractionDigits: d });
  $("#stats").innerHTML = [[t("lat"), f(cur.latitude, 2) + "°"], [t("lon"), f(cur.longitude, 2) + "°"], [t("alt"), f(cur.altitude) + " km"], [t("vel"), f(cur.velocity) + " km/h"], [t("vis"), cur.visibility === "daylight" ? "☀️ " + t("daylight") : "🌑 " + t("eclipsed")], [t("upd"), new Date(cur.timestamp * 1000).toLocaleTimeString(L)]].map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join(""); }
function near(){ if (!cur) return; const L = KIT.lang === "sv" ? "sv-SE" : "en-GB"; $("#dist").textContent = t("now", { d: Math.round(dist(cur.latitude, cur.longitude, place.lat, place.lon)).toLocaleString(L) });
  const ps = track.map(p => ({ p, d: dist(p[0], p[1], place.lat, place.lon) })).filter(x => x.d < 2000);
  $("#passes").innerHTML = ps.length ? ps.map(x => `<li>${t("pass", { time: new Date(x.p[2] * 1000).toLocaleTimeString(L, { hour: "2-digit", minute: "2-digit" }), d: Math.round(x.d).toLocaleString(L) })}</li>`).join("") : `<li class="muted">${t("none")}</li>`; }
function fillCity(){ const me = place.n === "__me"; $("#city").innerHTML = (me ? `<option value="__me">📍 ${t("myPos")}</option>` : "") + CITIES.map(c => `<option>${esc(c[0])}</option>`).join(""); $("#city").value = me ? "__me" : place.n; }
$("#city").onchange = e => { const c = CITIES.find(x => x[0] === e.target.value); if (!c) return; place = { n: c[0], lat: c[1], lon: c[2] }; KIT.store.set("iss-place", place); fillCity(); near(); };
$("#geo").onclick = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => { place = { n: "__me", lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) }; KIT.store.set("iss-place", place); fillCity(); near(); }, () => { $("#dist").textContent = t("geoFail"); }) : ($("#dist").textContent = t("geoFail"));
/* globe */
const cv = $("#cv"), g = cv.getContext("2d"); let W = 0, yaw = -.3, pitch = .5, zoom = 1, drag = null;
function size(){ const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; cv.width = W * d; cv.height = W * d; g.setTransform(d, 0, 0, d, 0, 0); }
const v3 = (la, lo, r = 1) => { const p = la * R2, l = lo * R2; return [Math.cos(p) * Math.sin(l) * r, Math.sin(p) * r, Math.cos(p) * Math.cos(l) * r]; };
function pr([x, y, z]){ const cy = Math.cos(yaw), sy = Math.sin(yaw), x1 = x * cy + z * sy, z1 = -x * sy + z * cy, cp = Math.cos(pitch), sp = Math.sin(pitch), y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp, R = W * .4 * zoom; return [W / 2 + x1 * R, W / 2 - y1 * R, z2]; }
const dots = Array.from({ length: 1600 }, (_, i) => { const y = 1 - (i + .5) / 800, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
function line(pts, col, w, dash){ g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); let on = false; pts.forEach(p => { const q = pr(p); if (q[2] < 0) { on = false; return; } on ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); on = true; }); g.stroke(); g.setLineDash([]); }
function draw(){
  if (cur && $("#follow").checked && !drag) { const ty = -cur.longitude * R2, tp = cur.latitude * R2; let dy = ((ty - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; yaw += dy * .05; pitch += (tp - pitch) * .05; } else if (!drag) yaw += .002;
  const R = W * .4 * zoom, c = W / 2; g.clearRect(0, 0, W, W);
  const halo = g.createRadialGradient(c, c, R * .95, c, c, R * 1.25); halo.addColorStop(0, "#5ab0ff44"); halo.addColorStop(1, "#5ab0ff00"); g.fillStyle = halo; g.beginPath(); g.arc(c, c, R * 1.25, 0, 7); g.fill();
  const b = g.createRadialGradient(c - R * .3, c - R * .3, R * .1, c, c, R); b.addColorStop(0, "#1b3f7a"); b.addColorStop(1, "#071226"); g.fillStyle = b; g.beginPath(); g.arc(c, c, R, 0, 7); g.fill();
  dots.forEach(d => { const q = pr(d); if (q[2] > 0) { g.fillStyle = `rgba(140,190,255,${.1 + q[2] * .3})`; g.fillRect(q[0], q[1], 1.3, 1.3); } });
  for (let la = -60; la <= 60; la += 30) line(Array.from({ length: 73 }, (_, i) => v3(la, i * 5 - 180)), "#ffffff14", 1);
  for (let lo = -180; lo < 180; lo += 30) line(Array.from({ length: 37 }, (_, i) => v3(i * 5 - 90, lo)), "#ffffff14", 1);
  line(Array.from({ length: 73 }, (_, i) => v3(0, i * 5 - 180)), "#ffffff30", 1);
  CITIES.forEach(([n, la, lo]) => { const q = pr(v3(la, lo)); if (q[2] > .1) { g.fillStyle = "#ffd36e"; g.fillRect(q[0] - 1.5, q[1] - 1.5, 3, 3); if (zoom > 1.2 || n === place.n) { g.fillStyle = "#c9d4ea"; g.font = "11px system-ui"; g.fillText(n, q[0] + 4, q[1] - 3); } } });
  const pq = pr(v3(place.lat, place.lon)); if (pq[2] > 0) { g.strokeStyle = "#46e0a0"; g.lineWidth = 2; g.beginPath(); g.arc(pq[0], pq[1], 6, 0, 7); g.stroke(); }
  if (trail.length > 1) line(trail.map(p => v3(p[0], p[1], 1.06)), "#ffffff55", 2);
  if (cur && track.length) line([[cur.latitude, cur.longitude], ...track].map(p => v3(p[0], p[1], 1.06)), "#ffb35a", 2, [6, 5]);
  if (cur) { const q = pr(v3(cur.latitude, cur.longitude, 1.06)); if (q[2] > 0) { const fr = cur.footprint / 2 / ER; const ring = Array.from({ length: 61 }, (_, i) => { const a = i / 60 * Math.PI * 2, la = Math.asin(Math.sin(cur.latitude * R2) * Math.cos(fr) + Math.cos(cur.latitude * R2) * Math.sin(fr) * Math.cos(a)), lo = cur.longitude * R2 + Math.atan2(Math.sin(a) * Math.sin(fr) * Math.cos(cur.latitude * R2), Math.cos(fr) - Math.sin(cur.latitude * R2) * Math.sin(la)); return v3(la / R2, lo / R2); }); line(ring, "#5ab0ff66", 1.5); g.font = "22px system-ui"; g.textAlign = "center"; g.fillText("🛰️", q[0], q[1] + 7); g.textAlign = "left"; g.fillStyle = "#fff"; g.font = "600 12px system-ui"; g.fillText("ISS", q[0] + 14, q[1] - 10); } }
  requestAnimationFrame(draw);
}
cv.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener("pointermove", e => { if (!drag) return; yaw -= (e.clientX - drag.x) * .008; pitch = Math.max(-1.4, Math.min(1.4, pitch + (e.clientY - drag.y) * .008)); drag = { x: e.clientX, y: e.clientY }; $("#follow").checked = false; });
cv.addEventListener("pointerup", () => drag = null);
cv.addEventListener("wheel", e => { e.preventDefault(); zoom = Math.max(.7, Math.min(2.5, zoom * (e.deltaY < 0 ? 1.08 : .93))); }, { passive: false });
addEventListener("resize", size);
size(); KIT.i18n(T, () => { fillCity(); stats(); near(); });
fetchNow(); fetchTrack(); setInterval(fetchNow, 5000); setInterval(fetchTrack, 10 * 60e3); requestAnimationFrame(draw);
