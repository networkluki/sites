/* Stjärnhimlen just nu: an all-sky chart (stereographic, zenith in the centre) for a place and time.
   Stars: Yale BSC5; planets: JPL approximate elements; Moon: simplified lunar theory (Schlyter). */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const PLACES = [["Stockholm", 59.33, 18.07], ["Göteborg", 57.71, 11.97], ["Malmö", 55.6, 13.0], ["Uppsala", 59.86, 17.64], ["Umeå", 63.83, 20.26], ["Luleå", 65.58, 22.15], ["Kiruna", 67.86, 20.23], ["Östersund", 63.18, 14.64], ["Visby", 57.64, 18.3], ["Helsinki", 60.17, 24.94], ["Oslo", 59.91, 10.75], ["London", 51.51, -0.13], ["New York", 40.71, -74.01], ["Sydney", -33.87, 151.21]];
const D = {
  sv: { title: "Stjärnhimlen just nu", h: "Stjärnhimlen just nu", back: "← Alla sidor", placeL: "Plats", geo: "📍 Min position", whenL: "Tid", now: "Nu", play: "⏩ Tidslapse", shiftA: "Flytta tiden", oLines: "Stjärnbilder", oNames: "Namn", oGrid: "Rutnät", oFaint: "Svaga stjärnor", findP: "Hitta: Mars, Orion, Vega …", skyA: "Stjärnkarta",
    hint: "Håll himlen ovanför huvudet: norr uppåt, öster till vänster. Peka på en stjärna för att se vad det är.", visH: "Planeter och månen",
    about: "Positionerna räknas ut i webbläsaren: stjärnor från Yale Bright Star Catalogue (4 100 stjärnor ljusare än magnitud 5,8), planeter med JPL:s banelement och månen med en förenklad modell (± cirka 1°). Stjärnbildslinjer från d3-celestial (Olaf Frohn, BSD-licens).",
    day: "☀️ Dag", civil: "🌇 Skymning", nautical: "🌆 Nautisk skymning", astro: "🌌 Astronomisk skymning", night: "🌌 Natt", sunAlt: "Solen står {a}° {d} horisonten.", above: "över", below: "under",
    up: "{dir}, {alt}° upp", down: "under horisonten", mag: "magnitud {m}", inCon: "i {c}", temp: "{k} K", noFind: "Hittade inget som heter ”{q}”.", belowH: "{n} är under horisonten just nu.",
    moon: "Månen", sun: "Solen", phase: "{p} % belyst, {w}", waxing: "tilltagande", waning: "avtagande", geoErr: "Kunde inte hämta din position.", myPos: "Min position",
    dirs: ["N", "NO", "O", "SO", "S", "SV", "V", "NV"], planets: { mercury: "Merkurius", venus: "Venus", mars: "Mars", jupiter: "Jupiter", saturn: "Saturnus", uranus: "Uranus", neptune: "Neptunus" } },
  en: { title: "Night sky now", h: "Night sky now", back: "← All sites", placeL: "Place", geo: "📍 My location", whenL: "Time", now: "Now", play: "⏩ Time-lapse", shiftA: "Shift the time", oLines: "Constellations", oNames: "Names", oGrid: "Grid", oFaint: "Faint stars", findP: "Find: Mars, Orion, Vega …", skyA: "Star chart",
    hint: "Hold the sky above your head: north up, east to the left. Point at a star to see what it is.", visH: "Planets and the Moon",
    about: "Positions are computed in your browser: stars from the Yale Bright Star Catalogue (4,100 stars brighter than magnitude 5.8), planets with JPL's orbital elements and the Moon with a simplified model (± about 1°). Constellation lines from d3-celestial (Olaf Frohn, BSD licence).",
    day: "☀️ Day", civil: "🌇 Twilight", nautical: "🌆 Nautical twilight", astro: "🌌 Astronomical twilight", night: "🌌 Night", sunAlt: "The Sun is {a}° {d} the horizon.", above: "above", below: "below",
    up: "{dir}, {alt}° up", down: "below the horizon", mag: "magnitude {m}", inCon: "in {c}", temp: "{k} K", noFind: "Found nothing called “{q}”.", belowH: "{n} is below the horizon right now.",
    moon: "The Moon", sun: "The Sun", phase: "{p} % lit, {w}", waxing: "waxing", waning: "waning", geoErr: "Could not get your location.", myPos: "My location",
    dirs: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"], planets: { mercury: "Mercury", venus: "Venus", mars: "Mars", jupiter: "Jupiter", saturn: "Saturn", uranus: "Uranus", neptune: "Neptune" } }
};

/* ---------- astronomy ---------- */
const EL = {
  mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]]
};
const jd = d => d.getTime() / 864e5 + 2440587.5;
function helio(n, T) {
  const [e0, r] = EL[n], [a, e, I, L, wb, O] = e0.map((v, i) => v + r[i] * T), w = wb - O;
  const M = ((((L - wb) % 360) + 540) % 360 - 180) * D2R; let E2 = M + e * Math.sin(M);
  for (let k = 0; k < 8; k++) E2 -= (E2 - e * Math.sin(E2) - M) / (1 - e * Math.cos(E2));
  const xp = a * (Math.cos(E2) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E2);
  const cw = Math.cos(w * D2R), sw = Math.sin(w * D2R), cO = Math.cos(O * D2R), sO = Math.sin(O * D2R), cI = Math.cos(I * D2R), sI = Math.sin(I * D2R);
  return [(cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp, (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp, sw * sI * xp + cw * sI * yp];
}
const EPS = 23.4393 * D2R;
function eclToEq(x, y, z) { const ye = y * Math.cos(EPS) - z * Math.sin(EPS), ze = y * Math.sin(EPS) + z * Math.cos(EPS); return { ra: ((Math.atan2(ye, x) * R2D) + 360) % 360, dec: Math.atan2(ze, Math.hypot(x, ye)) * R2D, dist: Math.hypot(x, y, z) }; }
function moonPos(J) {
  const d = J - 2451543.5, rev = x => ((x % 360) + 360) % 360;
  const N = rev(125.1228 - 0.0529538083 * d), i = 5.1454, w = rev(318.0634 + 0.1643573223 * d), e = 0.0549, M = rev(115.3654 + 13.0649929509 * d);
  let E2 = M * D2R + e * Math.sin(M * D2R) * (1 + e * Math.cos(M * D2R));
  for (let k = 0; k < 6; k++) E2 -= (E2 - e * Math.sin(E2) - M * D2R) / (1 - e * Math.cos(E2));
  const xv = Math.cos(E2) - e, yv = Math.sqrt(1 - e * e) * Math.sin(E2), v = Math.atan2(yv, xv) * R2D;
  const lonR = (v + w) * D2R, Nr = N * D2R, ir = i * D2R;
  const xh = Math.cos(Nr) * Math.cos(lonR) - Math.sin(Nr) * Math.sin(lonR) * Math.cos(ir), yh = Math.sin(Nr) * Math.cos(lonR) + Math.cos(Nr) * Math.sin(lonR) * Math.cos(ir), zh = Math.sin(lonR) * Math.sin(ir);
  let lon = Math.atan2(yh, xh) * R2D, lat = Math.atan2(zh, Math.hypot(xh, yh)) * R2D;
  const Ms = rev(356.047 + 0.9856002585 * d), Ls = rev(Ms + 282.9404 + 4.70935e-5 * d), Lm = rev(N + w + M), Dd = Lm - Ls, F = Lm - N, s = x => Math.sin(x * D2R);
  lon += -1.274 * s(M - 2 * Dd) + 0.658 * s(2 * Dd) - 0.186 * s(Ms) - 0.059 * s(2 * M - 2 * Dd) - 0.057 * s(M - 2 * Dd + Ms) + 0.053 * s(M + 2 * Dd) + 0.046 * s(2 * Dd - Ms) + 0.041 * s(M - Ms) - 0.035 * s(Dd) - 0.031 * s(M + Ms) - 0.015 * s(2 * F - 2 * Dd) + 0.011 * s(M - 4 * Dd);
  lat += -0.173 * s(F - 2 * Dd) - 0.055 * s(M - F - 2 * Dd) - 0.046 * s(M + F - 2 * Dd) + 0.033 * s(F + 2 * Dd) + 0.017 * s(2 * M + F);
  const L = lon * D2R, B = lat * D2R;
  return { ...eclToEq(Math.cos(B) * Math.cos(L), Math.cos(B) * Math.sin(L), Math.sin(B)), lon: rev(lon), sunLon: Ls };
}
function bodies(date) {
  const J = jd(date), T = (J - 2451545) / 36525, earth = helio("earth", T);
  const out = Object.keys(EL).filter(n => n !== "earth").map(n => { const h = helio(n, T); return { id: n, ...eclToEq(h[0] - earth[0], h[1] - earth[1], h[2] - earth[2]) }; });
  const sun = { id: "sun", ...eclToEq(-earth[0], -earth[1], -earth[2]) };
  const m = moonPos(J), el = ((m.lon - m.sunLon) % 360 + 360) % 360;
  return { planets: out, sun, moon: { id: "moon", ra: m.ra, dec: m.dec, illum: (1 - Math.cos(el * D2R)) / 2, waxing: el < 180 } };
}
const lst = (date, lon) => ((280.46061837 + 360.98564736629 * (jd(date) - 2451545) + lon) % 360 + 360) % 360;
function altaz(ra, dec, LST, lat) {
  const H = (LST - ra) * D2R, d = dec * D2R, p = lat * D2R;
  const alt = Math.asin(Math.sin(d) * Math.sin(p) + Math.cos(d) * Math.cos(p) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H) * Math.cos(d), Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.sin(p) * Math.cos(H));
  return { alt: alt * R2D, az: ((az * R2D) + 360) % 360 };
}

/* ---------- state & drawing ---------- */
const st = { lat: 59.33, lon: 18.07, name: "Stockholm", base: new Date(), shift: 0, play: false, hl: null, hover: null };
const cv = $("#sky"), g = cv.getContext("2d");
let W = 600, R = 280, CX = 300, CY = 300, pts = [];
function size() { const w = Math.min(cv.parentElement.clientWidth - 2, 900), dpr = Math.min(devicePixelRatio || 1, 2); cv.style.width = w + "px"; cv.style.height = w + "px"; cv.width = w * dpr; cv.height = w * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); W = w; R = w / 2 - 22; CX = CY = w / 2; }
const proj = (alt, az) => { const r = R * Math.tan((90 - alt) / 2 * D2R); return [CX - r * Math.sin(az * D2R), CY - r * Math.cos(az * D2R)]; };
const starCol = k => { const T = k * 100; return T > 20000 ? "#9bb5ff" : T > 9000 ? "#cad7ff" : T > 7000 ? "#f4f6ff" : T > 5800 ? "#fff6e8" : T > 4800 ? "#ffe2b5" : T > 3800 ? "#ffc28a" : "#ffa070"; };
const cur = () => new Date(st.base.getTime() + st.shift * 60000);
const dirName = az => t("dirs")[Math.round(az / 45) % 8];
function draw() {
  const date = cur(), L = lst(date, st.lon), B = bodies(date), sunH = altaz(B.sun.ra, B.sun.dec, L, st.lat);
  const sa = sunH.alt, light = document.documentElement.dataset.theme === "light";
  const sky = sa > 0 ? ["#2e6db5", "#6fa3dd"] : sa > -6 ? ["#1d3566", "#6a5a8a"] : sa > -12 ? ["#0f1d40", "#243a6b"] : sa > -18 ? ["#081127", "#111d3d"] : ["#03060f", "#0a1226"];
  g.clearRect(0, 0, W, W);
  const grad = g.createRadialGradient(CX, CY, 0, CX, CY, R); grad.addColorStop(0, sky[0]); grad.addColorStop(1, sky[1]);
  g.fillStyle = grad; g.beginPath(); g.arc(CX, CY, R, 0, 2 * Math.PI); g.fill();
  g.save(); g.beginPath(); g.arc(CX, CY, R, 0, 2 * Math.PI); g.clip();
  pts = [];
  const vis = Math.max(0, Math.min(1, (-sa - 2) / 14)); // star visibility from twilight to night
  if ($("#oGrid").checked) { g.strokeStyle = "#ffffff22"; g.lineWidth = 1; for (const a of [30, 60]) { g.beginPath(); g.arc(CX, CY, R * Math.tan((90 - a) / 2 * D2R), 0, 2 * Math.PI); g.stroke(); } for (let az = 0; az < 360; az += 45) { const [x, y] = proj(0, az); g.beginPath(); g.moveTo(CX, CY); g.lineTo(x, y); g.stroke(); } }
  if ($("#oLines").checked && vis > 0.05) {
    g.strokeStyle = `rgba(125,180,255,${0.45 * vis})`; g.lineWidth = 1.1;
    for (const segs of Object.values(SKY.lines)) for (const seg of segs) { g.beginPath(); let pen = false; for (const [ra, dec] of seg) { const h = altaz(ra, dec, L, st.lat); if (h.alt < -2) { pen = false; continue; } const [x, y] = proj(Math.max(h.alt, 0), h.az); pen ? g.lineTo(x, y) : g.moveTo(x, y); pen = true; } g.stroke(); }
  }
  const limit = $("#oFaint").checked ? 5.8 : 4.2;
  for (const s of SKY.stars) {
    if (s[2] > limit) break;
    const h = altaz(s[0], s[1], L, st.lat); if (h.alt < 0) continue;
    const [x, y] = proj(h.alt, h.az), r = Math.max(0.5, (6.2 - s[2]) * 0.62), a = Math.min(1, vis * (1.15 - s[2] / 7));
    if (a <= 0.02) continue;
    g.globalAlpha = a; g.fillStyle = starCol(s[3]); g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill();
    if (s[2] < 3.5 || s[4]) pts.push({ x, y, kind: "star", s, h });
  }
  g.globalAlpha = 1;
  if ($("#oNames").checked && vis > 0.2) {
    g.font = "600 11px system-ui,sans-serif"; g.fillStyle = `rgba(160,200,255,${0.75 * vis})`; g.textAlign = "center";
    for (const [id, [ra, dec, en, sv, rank]] of Object.entries(SKY.names)) { if (rank > 2 && W < 700) continue; const h = altaz(ra, dec, L, st.lat); if (h.alt < 8) continue; const [x, y] = proj(h.alt, h.az); g.fillText((KIT.lang === "en" ? en : sv).toUpperCase(), x, y); }
    g.font = "11px system-ui,sans-serif"; g.fillStyle = `rgba(255,255,255,${0.8 * vis})`; g.textAlign = "left";
    for (const s of SKY.stars) { if (s[2] > 1.6) break; if (!s[4]) continue; const h = altaz(s[0], s[1], L, st.lat); if (h.alt < 2) continue; const [x, y] = proj(h.alt, h.az); g.fillText(s[4], x + 5, y - 4); }
  }
  // planets, moon, sun
  const list = [];
  for (const p of B.planets) { const h = altaz(p.ra, p.dec, L, st.lat); list.push({ ...p, h }); if (h.alt < 0) continue; const [x, y] = proj(h.alt, h.az); g.fillStyle = { mars: "#ff7b5c", jupiter: "#ffe0a8", saturn: "#f4d58d", venus: "#fffbe6", mercury: "#d9d4cc", uranus: "#a8f0ff", neptune: "#8fb0ff" }[p.id]; g.beginPath(); g.arc(x, y, p.id === "venus" || p.id === "jupiter" ? 4.5 : 3.6, 0, 2 * Math.PI); g.fill(); g.fillStyle = "#ffe9a8"; g.font = "700 12px system-ui,sans-serif"; g.fillText(t("planets")[p.id], x + 7, y + 4); pts.push({ x, y, kind: "planet", p, h }); }
  const mh = altaz(B.moon.ra, B.moon.dec, L, st.lat); list.push({ ...B.moon, h: mh });
  if (mh.alt > -1) { const [x, y] = proj(Math.max(0, mh.alt), mh.az); moonIcon(x, y, 9, B.moon); pts.push({ x, y, kind: "moon", m: B.moon, h: mh }); }
  if (sa > -1) { const [x, y] = proj(Math.max(0, sa), sunH.az); g.fillStyle = "#ffd54a"; g.shadowColor = "#ffd54a"; g.shadowBlur = 25; g.beginPath(); g.arc(x, y, 11, 0, 2 * Math.PI); g.fill(); g.shadowBlur = 0; }
  if (st.hl) { const h = st.hl.get(L); if (h && h.alt > 0) { const [x, y] = proj(h.alt, h.az); g.strokeStyle = "#fbbf24"; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 14, 0, 2 * Math.PI); g.stroke(); } }
  g.restore();
  // horizon ring + compass
  g.strokeStyle = light ? "#1d2b45" : "#8aa0c8"; g.lineWidth = 2; g.beginPath(); g.arc(CX, CY, R, 0, 2 * Math.PI); g.stroke();
  g.fillStyle = light ? "#15203a" : "#e8edf7"; g.font = "700 13px system-ui,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  [[0, 0], [90, 2], [180, 4], [270, 6]].forEach(([az, i]) => { const r = R + 12; g.fillText(t("dirs")[i], CX - r * Math.sin(az * D2R), CY - r * Math.cos(az * D2R)); });
  g.textBaseline = "alphabetic";
  // side panel
  const state = sa > 0 ? "day" : sa > -6 ? "civil" : sa > -12 ? "nautical" : sa > -18 ? "astro" : "night";
  $("#skyState").textContent = t(state);
  $("#sunInfo").textContent = t("sunAlt", { a: Math.abs(Math.round(sa)), d: sa >= 0 ? t("above") : t("below") });
  $("#vis").innerHTML = list.sort((a, b) => b.h.alt - a.h.alt).map(o => `<li class="${o.h.alt > 0 ? "" : "down"}"><b>${E(o.id === "moon" ? t("moon") : t("planets")[o.id])}</b> ${E(o.h.alt > 0 ? t("up", { dir: dirName(o.h.az), alt: Math.round(o.h.alt) }) : t("down"))}${o.id === "moon" ? ` · ${E(t("phase", { p: Math.round(o.illum * 100), w: o.waxing ? t("waxing") : t("waning") }))}` : ""}</li>`).join("");
  $("#when").value = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  if (st.hover) showInfo(st.hover);
}
function moonIcon(x, y, r, m) {
  g.fillStyle = "#2b2f3a"; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill();
  g.fillStyle = "#f4f1e6"; g.beginPath();
  const k = 2 * m.illum - 1; // terminator ellipse
  g.arc(x, y, r, -Math.PI / 2, Math.PI / 2, !m.waxing);
  g.ellipse(x, y, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, m.waxing ? k > 0 : k < 0);
  g.fill();
}
function showInfo(o) {
  let h = "";
  if (o.kind === "star") { const s = o.s, con = SKY.names[s[5]]; h = `<h3>${E(s[4] || (s[6] ? `${s[6]} ${s[5]}` : `HR star`))}</h3><p>${E(t("mag", { m: s[2] }))} · ${E(t("temp", { k: (s[3] * 100).toLocaleString() }))}${con ? ` · ${E(t("inCon", { c: KIT.lang === "en" ? con[2] : con[3] }))}` : ""}</p><p>${E(t("up", { dir: dirName(o.h.az), alt: Math.round(o.h.alt) }))}</p>`; }
  else if (o.kind === "planet") h = `<h3>${E(t("planets")[o.p.id])}</h3><p>${E(t("up", { dir: dirName(o.h.az), alt: Math.round(o.h.alt) }))} · ${o.p.dist.toFixed(2)} AU</p>`;
  else if (o.kind === "moon") h = `<h3>${E(t("moon"))}</h3><p>${E(t("phase", { p: Math.round(o.m.illum * 100), w: o.m.waxing ? t("waxing") : t("waning") }))}</p><p>${E(t("up", { dir: dirName(o.h.az), alt: Math.round(o.h.alt) }))}</p>`;
  $("#info").innerHTML = h;
}
cv.addEventListener("pointermove", e => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null, bd = 14; for (const p of pts) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } } st.hover = best; if (best) showInfo(best); });

/* ---------- search ---------- */
function findTargets() {
  const out = [];
  for (const id of Object.keys(EL)) if (id !== "earth") out.push([t("planets")[id], LST => { const b = bodies(cur()).planets.find(p => p.id === id); return altaz(b.ra, b.dec, LST, st.lat); }]);
  out.push([t("moon"), LST => { const m = bodies(cur()).moon; return altaz(m.ra, m.dec, LST, st.lat); }]);
  for (const [id, [ra, dec, en, sv]] of Object.entries(SKY.names)) out.push([KIT.lang === "en" ? en : sv, LST => altaz(ra, dec, LST, st.lat)]);
  for (const s of SKY.stars) if (s[4]) out.push([s[4], LST => altaz(s[0], s[1], LST, st.lat)]);
  return out;
}
let targets = [];
function find(q) {
  const s = q.trim().toLowerCase(); if (!s) { st.hl = null; draw(); return; }
  const hit = targets.find(([n]) => n.toLowerCase() === s) || targets.find(([n]) => n.toLowerCase().startsWith(s));
  if (!hit) { $("#info").innerHTML = `<p>${E(t("noFind", { q }))}</p>`; return; }
  st.hl = { get: hit[1] };
  const h = hit[1](lst(cur(), st.lon));
  $("#info").innerHTML = h.alt > 0 ? `<h3>${E(hit[0])}</h3><p>${E(t("up", { dir: dirName(h.az), alt: Math.round(h.alt) }))}</p>` : `<p>${E(t("belowH", { n: hit[0] }))}</p>`;
  draw();
}

/* ---------- controls ---------- */
function setPlace(lat, lon, name) { st.lat = lat; st.lon = lon; st.name = name; $("#coords").textContent = `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`; KIT.store.set("sky:place", [lat, lon, name]); draw(); }
$("#place").addEventListener("change", e => { const p = PLACES[+e.target.value]; if (p) setPlace(p[1], p[2], p[0]); });
$("#geo").addEventListener("click", () => navigator.geolocation && navigator.geolocation.getCurrentPosition(p => { setPlace(+p.coords.latitude.toFixed(2), +p.coords.longitude.toFixed(2), t("myPos")); $("#place").value = ""; }, () => { $("#info").textContent = t("geoErr"); }, { timeout: 10000 }));
$("#when").addEventListener("change", e => { const d = new Date(e.target.value); if (!isNaN(d)) { st.base = d; st.shift = 0; $("#shift").value = 0; $("#shiftV").textContent = "±0 h"; draw(); } });
$("#now").addEventListener("click", () => { st.base = new Date(); st.shift = 0; $("#shift").value = 0; $("#shiftV").textContent = "±0 h"; draw(); });
$("#shift").addEventListener("input", e => { st.shift = +e.target.value; const h = st.shift / 60; $("#shiftV").textContent = `${h >= 0 ? "+" : "−"}${Math.abs(h).toFixed(1).replace(".0", "")} h`; draw(); });
let timer = null;
$("#play").addEventListener("click", e => { st.play = !st.play; e.currentTarget.setAttribute("aria-pressed", st.play); clearInterval(timer); if (st.play) timer = setInterval(() => { st.base = new Date(st.base.getTime() + 4 * 60000); draw(); }, 60); });
["oLines", "oNames", "oGrid", "oFaint"].forEach(id => $("#" + id).addEventListener("change", draw));
$("#find").addEventListener("change", e => find(e.target.value));
$("#find").addEventListener("keydown", e => { if (e.key === "Enter") find(e.target.value); });
addEventListener("resize", () => { size(); draw(); });
addEventListener("kit-theme", draw);
setInterval(() => { if (!st.play && st.shift === 0 && Math.abs(Date.now() - st.base) < 120000) { st.base = new Date(); draw(); } }, 30000);

KIT.i18n(D, () => {
  $("#place").innerHTML = PLACES.map((p, i) => `<option value="${i}">${E(p[0])}</option>`).join("") + `<option value="" hidden>${E(t("myPos"))}</option>`;
  const saved = KIT.store.get("sky:place", null);
  if (saved) { const i = PLACES.findIndex(p => p[0] === saved[2]); $("#place").value = i >= 0 ? String(i) : ""; st.lat = saved[0]; st.lon = saved[1]; st.name = saved[2]; }
  $("#coords").textContent = `${st.lat.toFixed(2)}°, ${st.lon.toFixed(2)}°`;
  targets = findTargets();
  $("#findList").innerHTML = targets.slice(0, 160).map(([n]) => `<option value="${E(n)}">`).join("");
  size(); draw();
});
