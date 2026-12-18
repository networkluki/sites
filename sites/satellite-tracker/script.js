/* Satellitspåraren: CelesTrak orbital elements → SGP4 (satellite.js, in a worker) → points on a three.js globe; pass predictions over a place. */
import * as THREE from "../_kit/vendor/three.module.min.js";
import { json2satrec, propagate, gstime, eciToEcf, eciToGeodetic, ecfToLookAngles, degreesLat, degreesLong, sunPos, jday } from "./vendor/satellite.es.js";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const RE = 6371, D2R = Math.PI / 180;
const GROUPS = [["stations", "#fbbf24"], ["visual", "#7dd3fc"], ["starlink", "#a78bfa"], ["gps-ops", "#34d399"], ["galileo", "#2dd4bf"], ["weather", "#f472b6"], ["last-30-days", "#fb923c"]];
const PLACES = [["Stockholm", 59.33, 18.07], ["Göteborg", 57.71, 11.97], ["Malmö", 55.6, 13.0], ["Uppsala", 59.86, 17.64], ["Umeå", 63.83, 20.26], ["Luleå", 65.58, 22.15], ["Kiruna", 67.86, 20.23], ["Helsinki", 60.17, 24.94], ["Oslo", 59.91, 10.75], ["London", 51.51, -0.13]];
const D = {
  sv: { placeA: "Plats", title: "Satellitspåraren", h: "Satellitspåraren", back: "← Alla sidor", groupL: "Visa", searchP: "Sök satellit, t.ex. ISS eller HUBBLE", spin: "Rotera", globeA: "Jordglob med satelliter",
    hint: "Dra för att vrida, scrolla eller nyp för att zooma, klicka på en satellit.", passH: "När syns den över dig?", geo: "📍",
    passNote: "Synlig betyder att satelliten är solbelyst medan det är mörkt där du står. ISS är då ljusare än nästan alla stjärnor.",
    about: "Banelement från CelesTrak (uppdateras flera gånger per dag). Positionerna räknas med SGP4 i webbläsaren med satellite.js (MIT-licens). Jordens landkonturer: Natural Earth.",
    groups: { stations: "Rymdstationer (ISS, Tiangong …)", visual: "Ljusstarka satelliter", starlink: "Starlink (många!)", "gps-ops": "GPS", galileo: "Galileo", weather: "Vädersatelliter", "last-30-days": "Uppskjutna senaste 30 dagarna" },
    count: "{n} satelliter", loading: "Hämtar banelement …", err: "Kunde inte hämta data från CelesTrak ({e}).", cached: "sparade data",
    alt: "Höjd", speed: "Fart", inc: "Lutning", period: "Varv", pos: "Position", id: "NORAD-nr", launched: "Uppskjuten", min: "min", over: "över {p}",
    noPass: "Inga passager över 10° de närmaste tre dygnen.", visible: "👀 synlig", notVis: "ej synlig", maxEl: "högst {e}°", from: "från {a} till {b}", pick: "Klicka på en satellit eller sök efter en.", follow: "Följ", geoErr: "Kunde inte hämta din position.", myPos: "Min position",
    dirs: ["N", "NO", "O", "SO", "S", "SV", "V", "NV"] },
  en: { placeA: "Location", title: "Satellite tracker", h: "Satellite tracker", back: "← All sites", groupL: "Show", searchP: "Search a satellite, e.g. ISS or HUBBLE", spin: "Rotate", globeA: "Globe with satellites",
    hint: "Drag to turn, scroll or pinch to zoom, click a satellite.", passH: "When can you see it?", geo: "📍",
    passNote: "Visible means the satellite is lit by the Sun while it is dark where you are. The ISS is then brighter than almost every star.",
    about: "Orbital elements from CelesTrak (updated several times a day). Positions are computed with SGP4 in your browser using satellite.js (MIT licence). Land outlines: Natural Earth.",
    groups: { stations: "Space stations (ISS, Tiangong …)", visual: "Bright satellites", starlink: "Starlink (many!)", "gps-ops": "GPS", galileo: "Galileo", weather: "Weather satellites", "last-30-days": "Launched in the last 30 days" },
    count: "{n} satellites", loading: "Loading orbital elements …", err: "Could not load data from CelesTrak ({e}).", cached: "saved data",
    alt: "Altitude", speed: "Speed", inc: "Inclination", period: "Orbit", pos: "Position", id: "NORAD no.", launched: "Launched", min: "min", over: "over {p}",
    noPass: "No passes above 10° in the next three days.", visible: "👀 visible", notVis: "not visible", maxEl: "max {e}°", from: "from {a} to {b}", pick: "Click a satellite or search for one.", follow: "Follow", geoErr: "Could not get your location.", myPos: "My location",
    dirs: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] }
};

/* ---------- data (cached 2 h, as CelesTrak asks) ---------- */
async function loadGroup(g) {
  const url = `https://celestrak.org/NORAD/elements/gp.php?GROUP=${g}&FORMAT=json`;
  let cache = null; try { cache = await caches.open("celestrak-v1"); } catch (e) {}
  if (cache) { const hit = await cache.match(url); if (hit && Date.now() - +hit.headers.get("x-saved") < 2 * 3600e3) return { data: await hit.json(), cached: true }; }
  const r = await fetch(url, { referrerPolicy: "no-referrer" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const txt = await r.text();
  if (cache) cache.put(url, new Response(txt, { headers: { "content-type": "application/json", "x-saved": String(Date.now()) } })).catch(() => {});
  return { data: JSON.parse(txt), cached: false };
}

/* ---------- three.js globe ---------- */
const host = $("#globe"), renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); host.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.01, 200), world = new THREE.Group();
scene.add(world); camera.position.set(0, 0, 4.2);
const ecfToV = (x, y, z) => new THREE.Vector3(x / RE, z / RE, -y / RE);
const llToV = (lat, lon, r = 1) => ecfToV(Math.cos(lat * D2R) * Math.cos(lon * D2R) * RE * r, Math.cos(lat * D2R) * Math.sin(lon * D2R) * RE * r, Math.sin(lat * D2R) * RE * r);
world.add(new THREE.Mesh(new THREE.SphereGeometry(0.995, 64, 48), new THREE.MeshBasicMaterial({ color: 0x0b2447 })));
{ // land outlines + graticule
  const pts = [];
  for (const ring of window.LAND || []) for (let i = 0; i < ring.length - 1; i++) pts.push(llToV(ring[i][1], ring[i][0], 1.001), llToV(ring[i + 1][1], ring[i + 1][0], 1.001));
  world.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.75 })));
  const gr = [];
  for (let lat = -60; lat <= 60; lat += 30) for (let lon = -180; lon < 180; lon += 5) gr.push(llToV(lat, lon, 1.0005), llToV(lat, lon + 5, 1.0005));
  for (let lon = -180; lon < 180; lon += 30) for (let lat = -85; lat < 85; lat += 5) gr.push(llToV(lat, lon, 1.0005), llToV(lat + 5, lon, 1.0005));
  world.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gr), new THREE.LineBasicMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.6 })));
}
const satGeo = new THREE.BufferGeometry(), satMat = new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, color: 0x7dd3fc });
const sats = new THREE.Points(satGeo, satMat); world.add(sats);
const selMark = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfbbf24 })); selMark.visible = false; world.add(selMark);
const orbit = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.8 })); world.add(orbit);
const placeMark = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), new THREE.MeshBasicMaterial({ color: 0xf87171 })); world.add(placeMark);
world.rotation.x = 0.35;
function resize() { const w = host.clientWidth, h = Math.min(w, innerHeight * 0.72); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener("resize", resize);
let drag = null;
host.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, rx: world.rotation.x, ry: world.rotation.y, moved: false }; host.setPointerCapture(e.pointerId); });
host.addEventListener("pointermove", e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 3) drag.moved = true; world.rotation.y = drag.ry + dx * 0.006; world.rotation.x = Math.max(-1.4, Math.min(1.4, drag.rx + dy * 0.006)); });
host.addEventListener("pointerup", e => { if (drag && !drag.moved) pick(e); drag = null; });
host.addEventListener("wheel", e => { e.preventDefault(); camera.position.z = Math.max(1.35, Math.min(12, camera.position.z * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });

/* ---------- satellites ---------- */
let omms = [], recs = [], pos = null, sel = -1, group = "stations";
const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
worker.onmessage = e => {
  if (e.data.pos) {
    pos = e.data.pos;
    const arr = new Float32Array(pos.length);
    for (let i = 0; i < pos.length; i += 3) { if (isNaN(pos[i])) { arr[i] = arr[i + 1] = arr[i + 2] = 0; continue; } const v = ecfToV(pos[i], pos[i + 1], pos[i + 2]); arr[i] = v.x; arr[i + 1] = v.y; arr[i + 2] = v.z; }
    satGeo.setAttribute("position", new THREE.BufferAttribute(arr, 3)); satGeo.computeBoundingSphere();
    if (sel >= 0) updateSel();
  }
};
async function show(g) {
  group = g; sel = -1; selMark.visible = false; orbit.visible = false; $("#info").innerHTML = `<p class="muted">${E(t("pick"))}</p>`;
  $("#passes").innerHTML = "";
  $("#count").textContent = t("loading");
  try {
    const r = await loadGroup(g);
    omms = r.data; recs = omms.map(o => { try { return json2satrec(o); } catch (e) { return null; } });
    satMat.color.set(GROUPS.find(x => x[0] === g)[1]); satMat.size = omms.length > 2000 ? 1.6 : omms.length > 300 ? 2.4 : 4;
    worker.postMessage({ load: omms }); worker.postMessage({ tick: Date.now() });
    $("#count").textContent = t("count", { n: omms.length.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB") }) + (r.cached ? ` (${t("cached")})` : "");
    $("#satList").innerHTML = omms.slice(0, 400).map(o => `<option value="${E(o.OBJECT_NAME)}">`).join("");
    const iss = omms.findIndex(o => o.NORAD_CAT_ID === 25544);
    if (iss >= 0) select(iss);
  } catch (e) { $("#count").textContent = t("err", { e: e.message }); }
}
function pick(e) {
  if (!pos) return;
  const r = renderer.domElement.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  let best = -1, bd = 14;
  const v = new THREE.Vector3(), m = world.matrixWorld;
  for (let i = 0; i < pos.length / 3; i++) {
    if (isNaN(pos[i * 3])) continue;
    v.copy(ecfToV(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])).applyMatrix4(m);
    const camDir = v.clone().sub(camera.position);
    if (v.clone().normalize().dot(camera.position.clone().normalize()) < 0 && v.length() < 1.6) continue; // behind the Earth
    v.project(camera);
    const sx = (v.x + 1) / 2 * r.width, sy = (1 - v.y) / 2 * r.height, d = Math.hypot(sx - mx, sy - my);
    if (d < bd && camDir.length() > 0) { bd = d; best = i; }
  }
  if (best >= 0) select(best);
}
function select(i) {
  sel = i;
  const rec = recs[i], pts = [], now = Date.now(), period = (2 * Math.PI / rec.no); // minutes
  for (let k = 0; k <= 120; k++) { const d = new Date(now + k / 120 * period * 60000), p = propagate(rec, d).position; if (!p || typeof p === "boolean") continue; const f = eciToEcf(p, gstime(d)); pts.push(ecfToV(f.x, f.y, f.z)); }
  orbit.geometry.dispose(); orbit.geometry = new THREE.BufferGeometry().setFromPoints(pts); orbit.visible = true;
  updateSel(); passes();
}
function updateSel() {
  if (sel < 0 || !recs[sel]) return;
  const o = omms[sel], rec = recs[sel], d = new Date(), pv = propagate(rec, d);
  if (!pv.position || typeof pv.position === "boolean") return;
  const gd = eciToGeodetic(pv.position, gstime(d)), f = eciToEcf(pv.position, gstime(d));
  selMark.position.copy(ecfToV(f.x, f.y, f.z)); selMark.visible = true;
  const v = pv.velocity, speed = Math.hypot(v.x, v.y, v.z) * 3600, periodMin = 2 * Math.PI / rec.no;
  const nf = (n, d = 0) => n.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: d });
  $("#info").innerHTML = `<h2>${E(o.OBJECT_NAME)}</h2><dl class="kv">
    <dt>${E(t("alt"))}</dt><dd>${nf(gd.height)} km</dd><dt>${E(t("speed"))}</dt><dd>${nf(speed)} km/h</dd>
    <dt>${E(t("inc"))}</dt><dd>${nf(o.INCLINATION, 1)}°</dd><dt>${E(t("period"))}</dt><dd>${nf(periodMin, 1)} ${E(t("min"))}</dd>
    <dt>${E(t("pos"))}</dt><dd>${nf(degreesLat(gd.latitude), 2)}°, ${nf(degreesLong(gd.longitude), 2)}°</dd>
    <dt>${E(t("id"))}</dt><dd>${E(o.NORAD_CAT_ID)} · ${E(o.OBJECT_ID)}</dd></dl>`;
}

/* ---------- passes over a place ---------- */
let place = { lat: 59.33, lon: 18.07, name: "Stockholm" };
function passes() {
  if (sel < 0) return;
  const rec = recs[sel], obs = { latitude: place.lat * D2R, longitude: place.lon * D2R, height: 0.05 };
  placeMark.position.copy(llToV(place.lat, place.lon, 1.003));
  const out = [], start = Date.now(), end = start + 3 * 864e5;
  let cur = null;
  const look = d => { const pv = propagate(rec, d); if (!pv.position || typeof pv.position === "boolean") return null; const g = gstime(d), la = ecfToLookAngles(obs, eciToEcf(pv.position, g)); return { el: la.elevation / D2R, az: la.azimuth / D2R, eci: pv.position, g }; };
  for (let ms = start; ms < end && out.length < 8; ms += 20000) {
    const d = new Date(ms), l = look(d); if (!l) continue;
    if (l.el > 10) {
      if (!cur) cur = { start: d, az0: l.az, max: l.el, tmax: d, vis: false };
      if (l.el > cur.max) { cur.max = l.el; cur.tmax = d; }
      // visibility: dark at the observer and satellite in sunlight
      const j = jday(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds());
      const sp = sunPos(j).rsun, AU = 149597870.7, sun = { x: sp[0] * AU, y: sp[1] * AU, z: sp[2] * AU };
      const sunEl = ecfToLookAngles(obs, eciToEcf(sun, l.g)).elevation / D2R;
      const s = l.eci, n = Math.hypot(sun.x, sun.y, sun.z), u = { x: sun.x / n, y: sun.y / n, z: sun.z / n }, dot = s.x * u.x + s.y * u.y + s.z * u.z;
      const perp = Math.hypot(s.x - dot * u.x, s.y - dot * u.y, s.z - dot * u.z), lit = dot > 0 || perp > RE;
      if (sunEl < -6 && lit) cur.vis = true;
      cur.end = d; cur.az1 = l.az;
    } else if (cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  const fmt = d => d.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const dir = az => t("dirs")[Math.round(az / 45) % 8];
  $("#passes").innerHTML = out.length ? out.map(p => `<li class="${p.vis ? "vis" : ""}"><b>${E(fmt(p.start))}</b> · ${E(t("maxEl", { e: Math.round(p.max) }))} · ${E(t("from", { a: dir(p.az0), b: dir(p.az1) }))} · ${Math.round((p.end - p.start) / 60000)} ${E(t("min"))} <span class="tag">${E(p.vis ? t("visible") : t("notVis"))}</span></li>`).join("") : `<li class="muted">${E(t("noPass"))}</li>`;
}

/* ---------- loop & controls ---------- */
let lastTick = 0;
function loop(ts) {
  if (ts - lastTick > (omms.length > 2000 ? 2000 : 1000)) { lastTick = ts; if (omms.length) worker.postMessage({ tick: Date.now() }); }
  if ($("#spin").checked && !drag) world.rotation.y += 0.0008;
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
$("#group").addEventListener("change", e => show(e.target.value));
$("#search").addEventListener("change", e => { const q = e.target.value.trim().toUpperCase(); const i = omms.findIndex(o => o.OBJECT_NAME.toUpperCase() === q) >= 0 ? omms.findIndex(o => o.OBJECT_NAME.toUpperCase() === q) : omms.findIndex(o => o.OBJECT_NAME.toUpperCase().includes(q)); if (i >= 0) select(i); });
$("#place").addEventListener("change", e => { const p = PLACES[+e.target.value]; if (p) { place = { name: p[0], lat: p[1], lon: p[2] }; passes(); } });
$("#geo").addEventListener("click", () => navigator.geolocation && navigator.geolocation.getCurrentPosition(p => { place = { name: t("myPos"), lat: p.coords.latitude, lon: p.coords.longitude }; passes(); }, () => { $("#passes").innerHTML = `<li class="muted">${E(t("geoErr"))}</li>`; }, { timeout: 10000 }));
KIT.i18n(D, () => {
  $("#group").innerHTML = GROUPS.map(([g]) => `<option value="${g}">${E(t("groups")[g])}</option>`).join(""); $("#group").value = group;
  $("#place").innerHTML = PLACES.map((p, i) => `<option value="${i}">${E(p[0])}</option>`).join("");
  if (sel >= 0) { updateSel(); passes(); }
});
resize(); requestAnimationFrame(loop); show("stations");
