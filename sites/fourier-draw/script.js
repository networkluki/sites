/* Fourier-ritaren: a closed curve is resampled to 256 points, treated as complex numbers and decomposed with a DFT.
   The terms are drawn as chained rotating circles (epicycles), largest first. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Fourier-ritaren", h: "Fourier-ritaren", back: "← Alla sidor", h1: "Fourier-ritaren",
    lead: "Varje sluten figur kan ritas av en kedja cirklar som snurrar i olika takt. Rita något själv eller välj en figur, och se hur några få cirklar ger grova drag och hur fler cirklar fyller i detaljerna.",
    shapesL: "Figurer:", sHeart: "Hjärta", sStar: "Stjärna", sSquare: "Fyrkant", sInf: "Oändlighet", sNote: "Blomma", draw: "✏️ Rita själv", own: "din egen figur",
    stH: "Ritytan", cvA: "Fourier-ritning", cvDesc: "{n} snurrande cirklar ritar {s}.", drawHint: "Rita en sammanhängande figur med musen eller fingret. Släpp för att låta cirklarna ta över.",
    ctH: "Inställningar", nL: "Antal cirklar", spL: "Hastighet", showC: "Visa cirklar", showO: "Visa originalet", pause: "⏸ Pausa", play: "▶ Fortsätt", auto: "▶ Visa 1 → 200 cirklar", stopAuto: "⏹ Stoppa",
    st: { n: "Cirklar", err: "Avvikelse", big: "Största cirkeln", share: "Andel av formen" }, specH: "Cirklarna, störst först", specA: "Stapeldiagram över cirklarnas storlek per frekvens",
    specNote: "Varje stapel är en cirkel. Höjden visar radien (i kvadratrotsskala, så att små cirklar syns) och positionen hur många varv den snurrar per varv av hela figuren. Negativa tal snurrar åt andra hållet. Gula staplar är med i ritningen.",
    howH: "Hur det fungerar",
    how1: "Figuren görs om till 256 punkter jämnt utspridda längs kanten. Varje punkt behandlas som ett komplext tal, x + iy. En diskret Fouriertransform räknar ut hur stor varje cirkel ska vara, vilken vinkel den startar i och hur snabbt den snurrar.",
    how2: "Cirklarna sorteras efter storlek och kopplas ihop, så att varje cirkel sitter på kanten av den förra. Punkten längst ut ritar figuren. Med alla 256 cirklar blir figuren exakt, men oftast räcker ett tjugotal för att den ska gå att känna igen.",
    how3: "Samma idé används överallt: JPEG och MP3 delar upp bilder och ljud i vågor av olika frekvens och sparar bara de som märks mest. Hörn och skarpa kanter kräver många höga frekvenser, därför blir fyrkanten krusig med få cirklar.",
    jpegLink: "Se hur JPEG använder samma idé →", tooShort: "Rita lite längre, så att figuren får form." },
  en: { title: "Fourier drawing", h: "Fourier drawing", back: "← All sites", h1: "Fourier drawing",
    lead: "Every closed shape can be drawn by a chain of circles spinning at different speeds. Draw something yourself or pick a shape, and see how a few circles give the rough outline and more circles fill in the details.",
    shapesL: "Shapes:", sHeart: "Heart", sStar: "Star", sSquare: "Square", sInf: "Infinity", sNote: "Flower", draw: "✏️ Draw your own", own: "your own shape",
    stH: "Drawing area", cvA: "Fourier drawing", cvDesc: "{n} spinning circles draw {s}.", drawHint: "Draw one connected shape with the mouse or your finger. Let go and the circles take over.",
    ctH: "Settings", nL: "Number of circles", spL: "Speed", showC: "Show circles", showO: "Show the original", pause: "⏸ Pause", play: "▶ Continue", auto: "▶ Show 1 → 200 circles", stopAuto: "⏹ Stop",
    st: { n: "Circles", err: "Deviation", big: "Largest circle", share: "Share of the shape" }, specH: "The circles, largest first", specA: "Bar chart of circle size by frequency",
    specNote: "Each bar is a circle. The height shows the radius (on a square-root scale so small circles show) and the position how many turns it makes per turn of the whole shape. Negative numbers turn the other way. Yellow bars are used in the drawing.",
    howH: "How it works",
    how1: "The shape is turned into 256 points spread evenly along its edge. Each point is treated as a complex number, x + iy. A discrete Fourier transform works out how big each circle must be, at which angle it starts and how fast it spins.",
    how2: "The circles are sorted by size and chained, each sitting on the edge of the one before. The outermost point draws the shape. With all 256 circles the shape is exact, but usually about twenty are enough to recognise it.",
    how3: "The same idea is everywhere: JPEG and MP3 split images and sound into waves of different frequency and keep only those that matter most. Corners and sharp edges need many high frequencies, which is why the square ripples with few circles.",
    jpegLink: "See how JPEG uses the same idea →", tooShort: "Draw a little longer so the shape takes form." }
};
const N = 256, W = 800;
const cv = $("#cv"), ctx = cv.getContext("2d"), sp = $("#spec"), sctx = sp.getContext("2d");

/* ---------- shapes ---------- */
const TAU = Math.PI * 2;
const param = (f, n = 600) => Array.from({ length: n }, (_, i) => f(i / n * TAU));
const poly = pts => pts.concat([pts[0]]);
const SHAPES = {
  heart: () => param(a => [16 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]),
  star: () => poly(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.42 : 1, a = -Math.PI / 2 + i * Math.PI / 5; return [r * Math.cos(a), r * Math.sin(a)]; })),
  square: () => poly([[-1, -1], [1, -1], [1, 1], [-1, 1]]),
  inf: () => param(a => { const d = 1 + Math.sin(a) ** 2; return [Math.cos(a) / d, Math.sin(a) * Math.cos(a) / d]; }),
  note: () => param(a => { const r = 0.32 + 0.68 * Math.abs(Math.cos(2.5 * a)); return [r * Math.cos(a), r * Math.sin(a)]; }, 1200)
};
/* resample a closed polyline to n points evenly spaced along its length, centred and scaled into the canvas */
function resample(pts, n = N) {
  const P = pts.slice(); const f = P[0], l = P[P.length - 1]; if (f[0] !== l[0] || f[1] !== l[1]) P.push(f);
  const seg = []; let total = 0; for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push(d); total += d; }
  const out = []; let i = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const target = k / n * total; while (i < seg.length - 1 && acc + seg[i] < target) { acc += seg[i]; i++; }
    const u = seg[i] ? (target - acc) / seg[i] : 0; out.push([P[i][0] + (P[i + 1][0] - P[i][0]) * u, P[i][1] + (P[i + 1][1] - P[i][1]) * u]);
  }
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity; for (const [x, y] of out) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
  const s = 0.72 * W / Math.max(maxx - minx, maxy - miny, 1e-9), cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
  return out.map(([x, y]) => [(x - cx) * s + W / 2, (y - cy) * s + W / 2]);
}
/* ---------- DFT ---------- */
function dft(pts) {
  const n = pts.length, terms = [];
  for (let k = -n / 2; k < n / 2; k++) {
    let re = 0, im = 0;
    for (let j = 0; j < n; j++) { const a = -TAU * k * j / n, x = pts[j][0], y = pts[j][1]; re += x * Math.cos(a) - y * Math.sin(a); im += x * Math.sin(a) + y * Math.cos(a); }
    re /= n; im /= n; terms.push({ k, re, im, amp: Math.hypot(re, im), ph: Math.atan2(im, re) });
  }
  const c0 = terms.find(x => x.k === 0), rest = terms.filter(x => x.k !== 0).sort((a, b) => b.amp - a.amp);
  return [c0, ...rest];
}
/* ---------- state ---------- */
const st = { pts: null, terms: null, name: "heart", M: 20, t: 0, trail: [], paused: false, drawing: null, autoT: null, errCache: new Map() };
function setShape(pts, name) {
  st.pts = resample(pts); st.terms = dft(st.pts); st.name = name; st.t = 0; st.trail = []; st.errCache.clear();
  $$("[data-s]").forEach(b => b.setAttribute("aria-pressed", b.dataset.s === name)); $("#drawBtn").setAttribute("aria-pressed", name === "own");
  stats(); spectrum(); describe();
}
function errorFor(M) {
  if (st.errCache.has(M)) return st.errCache.get(M);
  let sum = 0; const T = st.terms.slice(0, M + 1);
  for (let j = 0; j < N; j++) { let x = 0, y = 0; for (const c of T) { const a = TAU * c.k * j / N; x += c.re * Math.cos(a) - c.im * Math.sin(a); y += c.re * Math.sin(a) + c.im * Math.cos(a); } sum += (x - st.pts[j][0]) ** 2 + (y - st.pts[j][1]) ** 2; }
  const e = Math.sqrt(sum / N) / (0.72 * W) * 100; st.errCache.set(M, e); return e;
}
const nf = (v, d = 1) => v.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
function stats() {
  const S = t("st"), T = st.terms, energy = T.slice(1).reduce((a, c) => a + c.amp * c.amp, 0), kept = T.slice(1, st.M + 1).reduce((a, c) => a + c.amp * c.amp, 0);
  $("#stats").innerHTML = [[S.n, String(st.M)], [S.err, nf(errorFor(st.M)) + " %"], [S.share, nf(energy ? kept / energy * 100 : 100) + " %"], [S.big, nf(T[1] ? T[1].amp : 0, 0) + " px"]]
    .map(([k, v]) => `<div><dt>${E(k)}</dt><dd>${E(v)}</dd></div>`).join("");
}
function describe() { cv.setAttribute("aria-label", t("cvA") + ": " + t("cvDesc", { n: st.M, s: st.name === "own" ? t("own") : t({ heart: "sHeart", star: "sStar", square: "sSquare", inf: "sInf", note: "sNote" }[st.name]).toLowerCase() })); }
function spectrum() {
  const w = sp.width, h = sp.height, K = 40, used = new Set(st.terms.slice(1, st.M + 1).map(c => c.k)), max = Math.max(...st.terms.slice(1).map(c => c.amp)), bw = w / (2 * K + 1);
  const dark = document.documentElement.dataset.theme !== "light";
  sctx.clearRect(0, 0, w, h); sctx.fillStyle = dark ? "#8c99b3" : "#5a6781"; sctx.font = "12px system-ui"; sctx.textAlign = "center";
  for (const c of st.terms) { if (c.k === 0 || Math.abs(c.k) > K) continue; const x = (c.k + K) * bw, bh = Math.max(1, Math.sqrt(c.amp / max) * (h - 26)); sctx.fillStyle = used.has(c.k) ? (dark ? "#ffd166" : "#b26b00") : (dark ? "#2b3854" : "#c8d2e3"); sctx.fillRect(x + 1, h - 18 - bh, bw - 2, bh); }
  sctx.fillStyle = dark ? "#8c99b3" : "#5a6781"; [-30, -15, 0, 15, 30].forEach(k => sctx.fillText(String(k), (k + K + 0.5) * bw, h - 4));
}
/* ---------- animation ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  ctx.fillStyle = "#060a14"; ctx.fillRect(0, 0, W, W);
  if (st.drawing) {
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3; ctx.lineJoin = ctx.lineCap = "round"; ctx.beginPath(); st.drawing.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y)); ctx.stroke();
  } else if (st.terms) {
    if ($("#showO").checked) { ctx.strokeStyle = "#ffffff26"; ctx.lineWidth = 2; ctx.beginPath(); st.pts.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y)); ctx.closePath(); ctx.stroke(); }
    if (!st.paused) { st.t += dt * (+$("#sp").value) / 40; if (st.t >= 1) { st.t -= 1; st.trail = []; } }
    let x = 0, y = 0; const T = st.terms.slice(0, st.M + 1), show = $("#showC").checked;
    T.forEach((c, i) => {
      const a = TAU * c.k * st.t + c.ph, nx = x + c.amp * Math.cos(a), ny = y + c.amp * Math.sin(a);
      if (show && i > 0) { ctx.strokeStyle = "rgba(140,170,255,.28)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, c.amp, 0, TAU); ctx.stroke(); ctx.strokeStyle = "rgba(200,215,255,.75)"; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke(); }
      x = nx; y = ny;
    });
    if (!st.paused) st.trail.push([x, y]);
    ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3; ctx.lineJoin = ctx.lineCap = "round"; ctx.beginPath(); st.trail.forEach(([px, py], i) => ctx[i ? "lineTo" : "moveTo"](px, py)); ctx.stroke();
    ctx.fillStyle = "#ff6b6b"; ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill();
  }
  requestAnimationFrame(frame);
}
/* ---------- controls ---------- */
function setM(m) { st.M = Math.max(1, Math.min(N, m)); $("#n").value = Math.min(200, st.M); $("#nOut").textContent = st.M; st.trail = []; stats(); spectrum(); describe(); }
$("#n").addEventListener("input", e => { stopAuto(); setM(+e.target.value); });
$$("[data-s]").forEach(b => b.addEventListener("click", () => { stopAuto(); $("#drawHint").hidden = true; setShape(SHAPES[b.dataset.s](), b.dataset.s); }));
$("#drawBtn").addEventListener("click", () => { stopAuto(); $("#drawHint").hidden = false; $("#drawHint").textContent = t("drawHint"); st.drawing = []; });
$("#pause").addEventListener("click", () => { st.paused = !st.paused; $("#pause").textContent = st.paused ? t("play") : t("pause"); });
function stopAuto() { if (st.autoT) { clearInterval(st.autoT); st.autoT = null; $("#auto").textContent = t("auto"); } }
$("#auto").addEventListener("click", () => {
  if (st.autoT) { stopAuto(); return; }
  let m = 1; setM(m); $("#auto").textContent = t("stopAuto");
  st.autoT = setInterval(() => { m = m < 10 ? m + 1 : m < 40 ? m + 3 : m + 10; if (m > 200) { stopAuto(); return; } setM(m); }, 900);
});
const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * W]; };
cv.addEventListener("pointerdown", e => { stopAuto(); cv.setPointerCapture(e.pointerId); st.drawing = [pos(e)]; $("#drawHint").hidden = true; });
cv.addEventListener("pointermove", e => { if (st.drawing && e.buttons) { const p = pos(e), q = st.drawing[st.drawing.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 2) st.drawing.push(p); } });
cv.addEventListener("pointerup", () => {
  const d = st.drawing; st.drawing = null; if (!d) return;
  let len = 0; for (let i = 1; i < d.length; i++) len += Math.hypot(d[i][0] - d[i - 1][0], d[i][1] - d[i - 1][1]);
  if (d.length < 10 || len < 120) { $("#drawHint").hidden = false; $("#drawHint").textContent = t("tooShort"); return; }
  setShape(d, "own"); setM(Math.max(st.M, 40));
});
KIT.i18n(D, () => {
  $("#pause").textContent = st.paused ? t("play") : t("pause"); if (!st.autoT) $("#auto").textContent = t("auto");
  if (!st.terms) setShape(SHAPES.heart(), "heart"); else { stats(); spectrum(); describe(); }
});
new MutationObserver(() => st.terms && spectrum()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
requestAnimationFrame(frame);
