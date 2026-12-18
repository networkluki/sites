/* Fantomköer: cars on a 300 m ring road driven by the Intelligent Driver Model with small random throttle noise.
   Shows the ring, a space-time diagram and statistics; one car can become a "smoothing" automated vehicle. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Fantomköer", h: "Fantomköer", back: "← Alla sidor", h1: "Fantomköer",
    lead: "Ibland står trafiken still utan att något har hänt: ingen olycka, inget vägarbete. 2008 lät japanska forskare 22 bilar köra i ring på en bana. Efter en stund uppstod en kö helt av sig själv. Här kan du se varför, och prova vad som hjälper.",
    ringH: "Ringvägen", ringA: "Ringväg med bilar", ringDesc: "{n} bilar kör i ring. Snittfart {v} km/h, {s} står still.", slow: "Står still", fast: "Kör fort", avKey: "◯ självkörande bil",
    stH: "Var bilarna har varit", stA: "Diagram över bilarnas läge över tid", stNote: "Tiden går åt höger och läget runt ringen uppåt. Varje bil blir ett streck. Mörka band är köer, och de lutar nedåt: kön flyttar sig bakåt medan bilarna kör framåt.",
    ctlH: "Prova själv", nL: "Antal bilar", tL: "Avstånd till bilen framför", noiseL: "Ojämn körning", speedL: "Simuleringstakt",
    av: "Gör en bil självkörande", brake: "🛑 Låt en bil tvärbromsa", pause: "⏸ Pausa", play: "▶ Fortsätt", reset: "↺ Börja om",
    st: { mean: "Snittfart", min: "Långsammaste bilen", flow: "Flöde", stopped: "Står still", wave: "Kön rör sig", time: "Tid" },
    kmh: "{v} km/h", perh: "{v} bilar/h", cars: "{n} bilar", waveBack: "{v} km/h bakåt", none: "–", sec: "{n} s",
    vJam: "🚗🚗🚗 Det har bildats en fantomkö. Ingen orsak, bara små ryck som växer från bil till bil.", vWave: "Trafiken går i vågor: bilarna saktar in och accelererar om vartannat.", vFree: "✅ Trafiken flyter jämnt.",
    howH: "Varför händer det?",
    how1: "När bilen framför bromsar lite bromsar du lite mer, eftersom du reagerar sent. Föraren bakom dig bromsar ännu mer. Störningen växer för varje bil tills någon måste stanna. Sedan kör de främsta bilarna ifrån kön, medan nya bilar kommer in bakifrån. Kön vandrar alltså bakåt, ofta med 15–20 km/h, fast alla bilar kör framåt.",
    how2: "Med större avstånd till bilen framför hinner varje förare dämpa störningen i stället för att förstärka den. Det kostar lite fart i lugn trafik, men bilarna slipper stanna.",
    how3: "Försök i Arizona (publicerade 2018) visade att en enda självkörande bil bland drygt tjugo kan få vågorna att dö ut. Den håller en jämn fart nära snittet och låter avståndet framför variera, så att den inte för vågen vidare bakåt. Här gör den självkörande bilen samma sak.",
    how4: "Bilarna styrs av Intelligent Driver Model (Treiber, Hennecke och Helbing, 2000), en vanlig modell för hur förare håller avstånd och väljer fart. Varje bil får dessutom små slumpmässiga ryck i gasen. Ringen är 300 meter lång och bilarna 4,5 meter." },
  en: { title: "Phantom traffic jams", h: "Phantom traffic jams", back: "← All sites", h1: "Phantom traffic jams",
    lead: "Sometimes traffic stops without anything happening: no accident, no roadworks. In 2008 Japanese researchers had 22 cars drive in a circle on a track. After a while a jam formed all by itself. Here you can see why, and try what helps.",
    ringH: "The ring road", ringA: "Ring road with cars", ringDesc: "{n} cars drive in a circle. Average speed {v} km/h, {s} standing still.", slow: "Standing still", fast: "Driving fast", avKey: "◯ automated car",
    stH: "Where the cars have been", stA: "Diagram of the cars' positions over time", stNote: "Time runs to the right and position around the ring upwards. Each car becomes a line. Dark bands are jams, and they slope downwards: the jam moves backwards while the cars drive forwards.",
    ctlH: "Try it yourself", nL: "Number of cars", tL: "Gap to the car in front", noiseL: "Uneven driving", speedL: "Simulation speed",
    av: "Make one car automated", brake: "🛑 Make one car brake hard", pause: "⏸ Pause", play: "▶ Continue", reset: "↺ Start over",
    st: { mean: "Average speed", min: "Slowest car", flow: "Flow", stopped: "Standing still", wave: "The jam moves", time: "Time" },
    kmh: "{v} km/h", perh: "{v} cars/h", cars: "{n} cars", waveBack: "{v} km/h backwards", none: "–", sec: "{n} s",
    vJam: "🚗🚗🚗 A phantom jam has formed. No cause, just small jerks growing from car to car.", vWave: "Traffic moves in waves: the cars slow down and speed up in turn.", vFree: "✅ Traffic flows smoothly.",
    howH: "Why does it happen?",
    how1: "When the car in front brakes a little, you brake a little more because you react late. The driver behind you brakes even more. The disturbance grows with every car until someone has to stop. Then the front cars drive away from the jam while new cars join from behind. So the jam travels backwards, often at 15–20 km/h, even though every car drives forwards.",
    how2: "With a larger gap to the car in front, each driver has time to damp the disturbance instead of amplifying it. It costs a little speed in calm traffic, but nobody has to stop.",
    how3: "Experiments in Arizona (published 2018) showed that a single automated car among about twenty can make the waves die out. It keeps a steady speed near the average and lets the gap in front vary, so it does not pass the wave on backwards. The automated car here does the same.",
    how4: "The cars are driven by the Intelligent Driver Model (Treiber, Hennecke and Helbing, 2000), a common model of how drivers keep their distance and choose speed. Each car also gets small random jerks on the throttle. The ring is 300 metres long and the cars 4.5 metres." }
};
const L = 300, LEN = 4.5, V0 = 15, A = 0.8, B = 1.5, S0 = 2, DT = 0.1, HIST = 180;
const sim = { n: 22, T: 1.2, noise: 0.5, speed: 4, av: false, paused: false };
let x, v, nz, brakeT, avMean, time, hist, slowTrack, seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
function reset() {
  const n = sim.n; x = Array.from({ length: n }, (_, i) => i * L / n + (rnd() - 0.5) * 0.4); v = Array(n).fill(6); nz = Array(n).fill(0); brakeT = Array(n).fill(0);
  avMean = 6; time = 0; hist = []; slowTrack = [];
}
function step() {
  const n = x.length, acc = new Array(n);
  if (Math.round(time / DT) % 5 === 0) for (let i = 0; i < n; i++) nz[i] = gauss() * sim.noise * 0.4;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let s = x[j] - x[i] - LEN; if (s < 0) s += L; s = Math.max(s, 0.1);
    const dv = v[i] - v[j], isAv = sim.av && i === 0;
    const T = isAv ? Math.max(sim.T, 1.8) : sim.T, a = isAv ? 0.6 : A, v0 = isAv ? Math.max(2, avMean * 1.05) : V0;
    const sStar = S0 + Math.max(0, v[i] * T + v[i] * dv / (2 * Math.sqrt(a * B)));
    acc[i] = a * (1 - (v[i] / v0) ** 4 - (sStar / s) ** 2) + (isAv ? 0 : nz[i]);
    if (brakeT[i] > 0) { acc[i] = Math.min(acc[i], -5); brakeT[i] -= DT; }
  }
  for (let i = 0; i < n; i++) { v[i] = Math.max(0, v[i] + acc[i] * DT); x[i] = (x[i] + v[i] * DT) % L; }
  if (sim.av) avMean += (v[0] - avMean) * DT / 60;
  time += DT;
  if (Math.round(time / DT) % 5 === 0) { hist.push({ t: time, x: x.slice(), v: v.slice() }); while (hist.length && hist[0].t < time - HIST) hist.shift(); }
  if (Math.round(time / DT) % 10 === 0) { // track the slowest car's position to estimate how fast the jam moves
    const mean = v.reduce((p, q) => p + q) / n; let k = 0; v.forEach((s, i) => { if (s < v[k]) k = i; });
    if (v[k] < 0.5 * mean && v[k] < 3) slowTrack.push({ t: time, x: x[k] }); else slowTrack = [];
    while (slowTrack.length > 25) slowTrack.shift();
  }
}
/* plasma-like colour scale for speed */
const STOPS = [[0, [52, 40, 170]], [0.25, [126, 3, 168]], [0.5, [204, 71, 120]], [0.75, [248, 149, 64]], [1, [240, 249, 33]]];
function col(s) { const u = Math.min(1, s / 12); let i = 0; while (i < STOPS.length - 2 && STOPS[i + 1][0] < u) i++; const [a, ca] = STOPS[i], [b, cb] = STOPS[i + 1], f = (u - a) / (b - a); return `rgb(${ca.map((c, k) => Math.round(c + (cb[k] - c) * f)).join(",")})`; }
const ring = $("#ring"), rc = ring.getContext("2d"), stc = $("#st"), sc = stc.getContext("2d");
function drawRing() {
  const W = ring.width, cx = W / 2, R = W * 0.38, n = x.length;
  rc.fillStyle = "#0a0f1c"; rc.fillRect(0, 0, W, W);
  rc.strokeStyle = "#2a3247"; rc.lineWidth = 46; rc.beginPath(); rc.arc(cx, cx, R, 0, Math.PI * 2); rc.stroke();
  rc.strokeStyle = "#5b6580"; rc.lineWidth = 1.5; rc.setLineDash([10, 12]); rc.beginPath(); rc.arc(cx, cx, R, 0, Math.PI * 2); rc.stroke(); rc.setLineDash([]);
  for (let i = 0; i < n; i++) {
    const a = x[i] / L * Math.PI * 2 - Math.PI / 2, px = cx + R * Math.cos(a), py = cx + R * Math.sin(a), lw = LEN / L * Math.PI * 2 * R;
    rc.save(); rc.translate(px, py); rc.rotate(a + Math.PI / 2); rc.fillStyle = col(v[i]); rc.fillRect(-lw / 2, -11, lw, 22);
    if (sim.av && i === 0) { rc.strokeStyle = "#fff"; rc.lineWidth = 3; rc.strokeRect(-lw / 2 - 3, -14, lw + 6, 28); }
    rc.restore();
  }
  const mean = v.reduce((p, q) => p + q) / n;
  rc.fillStyle = "#e8edf7"; rc.font = "700 44px system-ui"; rc.textAlign = "center"; rc.fillText(`${Math.round(mean * 3.6)} km/h`, cx, cx + 8);
  rc.font = "18px system-ui"; rc.fillStyle = "#aeb8cc"; rc.fillText(t("st").mean.toLowerCase(), cx, cx + 36);
}
function drawST() {
  const W = stc.width, H = stc.height; sc.fillStyle = "#0a0f1c"; sc.fillRect(0, 0, W, H);
  if (!hist.length) return; const t1 = time, t0 = t1 - HIST, pad = 30;
  sc.fillStyle = "#aeb8cc"; sc.font = "13px system-ui"; sc.textAlign = "right";
  for (let s = Math.ceil(t0 / 30) * 30; s <= t1; s += 30) { const px = pad + (s - t0) / HIST * (W - pad - 6); if (px > pad + 20 && px < W - 24) sc.fillText(t("sec", { n: Math.round(s) }), px + 14, H - 6); sc.fillStyle = "#1c2438"; sc.fillRect(px, 0, 1, H - 22); sc.fillStyle = "#aeb8cc"; }
  for (const h of hist) { const px = pad + (h.t - t0) / HIST * (W - pad - 6); for (let i = 0; i < h.x.length; i++) { sc.fillStyle = col(h.v[i]); sc.fillRect(px, (1 - h.x[i] / L) * (H - 28) + 2, 3, 3); } }
}
const nf = (v, d = 0) => v.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
let statT = 0;
function stats() {
  const n = v.length, mean = v.reduce((p, q) => p + q) / n, min = Math.min(...v), stopped = v.filter(s => s < 0.5).length, S = t("st");
  let wave = null;
  if (slowTrack.length >= 8) { // least squares slope of the unwrapped position of the slowest car
    const pts = []; let off = 0; slowTrack.forEach((p, i) => { if (i) { let d = p.x - slowTrack[i - 1].x; if (d > L / 2) off -= L; if (d < -L / 2) off += L; } pts.push([p.t, p.x + off]); });
    const mt = pts.reduce((a, p) => a + p[0], 0) / pts.length, mx = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const slope = pts.reduce((a, p) => a + (p[0] - mt) * (p[1] - mx), 0) / pts.reduce((a, p) => a + (p[0] - mt) ** 2, 0);
    if (slope < -1) wave = -slope * 3.6;
  }
  $("#stats").innerHTML = [[S.mean, t("kmh", { v: nf(mean * 3.6) })], [S.min, t("kmh", { v: nf(min * 3.6) })], [S.flow, t("perh", { v: nf(Math.round(n / L * mean * 3600 / 10) * 10) })], [S.stopped, t("cars", { n: stopped })], [S.wave, wave ? t("waveBack", { v: nf(wave) }) : t("none")], [S.time, t("sec", { n: nf(time) })]]
    .map(([k, val]) => `<div><dt>${E(k)}</dt><dd>${E(val)}</dd></div>`).join("");
  const verdict = stopped > 0 ? t("vJam") : min < mean * 0.6 ? t("vWave") : t("vFree");
  if ($("#verdict").textContent !== verdict) $("#verdict").textContent = verdict;
  ring.setAttribute("aria-label", `${t("ringA")}. ${t("ringDesc", { n, v: nf(mean * 3.6), s: t("cars", { n: stopped }) })}`);
}
let last = performance.now();
function loop(now) {
  const real = Math.min(0.1, (now - last) / 1000); last = now;
  if (!sim.paused && !document.hidden) { const steps = Math.round(real * sim.speed / DT); for (let k = 0; k < steps; k++) step(); }
  drawRing(); drawST(); if (now - statT > 500) { statT = now; stats(); }
  requestAnimationFrame(loop);
}
/* ---------- controls ---------- */
const out = (id, txt) => { $("#" + id).textContent = txt; };
$("#n").addEventListener("input", e => { sim.n = +e.target.value; out("nOut", sim.n); reset(); });
$("#T").addEventListener("input", e => { sim.T = +e.target.value; out("tOut", nf(sim.T, 1) + " s"); });
$("#noise").addEventListener("input", e => { sim.noise = +e.target.value / 100; out("noiseOut", e.target.value + " %"); });
$("#speed").addEventListener("input", e => { sim.speed = +e.target.value; out("speedOut", sim.speed + "×"); });
$("#av").addEventListener("change", e => { sim.av = e.target.checked; avMean = v[0]; });
$("#brake").addEventListener("click", () => { brakeT[Math.min(5, v.length - 1)] = 1.6; });
$("#pause").addEventListener("click", () => { sim.paused = !sim.paused; $("#pause").textContent = sim.paused ? t("play") : t("pause"); });
$("#reset").addEventListener("click", () => { seed = 1 + Math.floor(Math.random() * 1e6); reset(); });
reset();
KIT.i18n(D, () => { $("#pause").textContent = sim.paused ? t("play") : t("pause"); out("tOut", nf(sim.T, 1) + " s"); stats(); });
requestAnimationFrame(loop);
