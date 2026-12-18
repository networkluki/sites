/* Fraktalzoomen: Mandelbrot and Julia sets rendered progressively (coarse pass, then full) by a pool of Web Workers
   in float64. Pan/zoom with mouse, touch and keyboard; view is kept in the URL hash. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Fraktalzoomen", h: "Fraktalzoomen", back: "← Alla sidor", h1: "Fraktalzoomen",
    lead: "Mandelbrotmängden kommer från en enda enkel regel, z → z² + c, men hur långt du än zoomar dyker det upp nya mönster. Klicka för att zooma in, dra för att flytta och prova platserna nedan.",
    placesL: "Platser:", pHome: "Hela mängden", pSea: "Sjöhästdalen", pEle: "Elefantdalen", pMini: "Liten kopia", pSpiral: "Djup spiral",
    vH: "Fraktalen", cvA: "Fraktalbild", cvDesc: "{m} kring {x} + {y}i, förstorad {z} gånger.", mandel: "Mandelbrotmängden", juliaSet: "Juliamängden för c = {c}",
    keys: "Klick: zooma in. Skift-klick eller högerklick: zooma ut. Dra: flytta. Mushjul eller två fingrar: zooma. Tangentbord: pilar flyttar, + och − zoomar.",
    zinA: "Zooma in", zoutA: "Zooma ut", julia: "Julia för mittpunkten", palL: "Färger", denL: "Färgtäthet", detL: "Detalj", save: "💾 Spara bild", share: "🔗 Kopiera länk", copied: "✓ Kopierad",
    pals: { fire: "Eld", ice: "Is", rainbow: "Regnbåge", night: "Natt", gray: "Gråskala" },
    st: { center: "Mittpunkt", zoom: "Förstoring", iter: "Max antal varv", time: "Ritad på", threads: "Trådar" },
    times: "{n} gånger", ms: "{n} ms", limit: "Här tar decimalerna slut: datorns 64-bitars tal räcker inte längre, så bilden blir pixlig om du zoomar mer.",
    howH: "Vad är det man ser?",
    how1: "Varje bildpunkt är ett komplext tal c. Börja med z = 0 och upprepa z → z² + c. Om z växer över alla gränser ligger c utanför mängden, och färgen visar hur snabbt det gick. Om z stannar nära noll efter tusentals varv räknas c som en del av mängden och blir svart.",
    how2: "Juliamängder använder samma regel men håller c fast och låter bildpunkten vara startvärdet för z. Varje punkt i Mandelbrotmängden ger en sammanhängande Juliamängd, punkter utanför ger damm.",
    how3: "Allt räknas i din webbläsare, fördelat på flera trådar (Web Workers). Bilden ritas först grovt och sedan i full upplösning. Ju djupare du zoomar, desto fler varv krävs, så det tar längre tid.",
    how4: "Datorns vanliga decimaltal (64 bitar) har ungefär 16 siffrors noggrannhet. Vid en förstoring på runt 1 000 miljarder gånger tar siffrorna slut och bilden blir pixlig. Riktigt djupa zoomningar kräver specialtekniker med extra precision." },
  en: { title: "Fractal zoom", h: "Fractal zoom", back: "← All sites", h1: "Fractal zoom",
    lead: "The Mandelbrot set comes from one simple rule, z → z² + c, yet however far you zoom new patterns appear. Click to zoom in, drag to move and try the places below.",
    placesL: "Places:", pHome: "The whole set", pSea: "Seahorse valley", pEle: "Elephant valley", pMini: "Small copy", pSpiral: "Deep spiral",
    vH: "The fractal", cvA: "Fractal image", cvDesc: "{m} around {x} + {y}i, magnified {z} times.", mandel: "The Mandelbrot set", juliaSet: "The Julia set for c = {c}",
    keys: "Click: zoom in. Shift-click or right-click: zoom out. Drag: move. Mouse wheel or two fingers: zoom. Keyboard: arrows move, + and − zoom.",
    zinA: "Zoom in", zoutA: "Zoom out", julia: "Julia for the centre", palL: "Colours", denL: "Colour density", detL: "Detail", save: "💾 Save image", share: "🔗 Copy link", copied: "✓ Copied",
    pals: { fire: "Fire", ice: "Ice", rainbow: "Rainbow", night: "Night", gray: "Greyscale" },
    st: { center: "Centre", zoom: "Magnification", iter: "Max iterations", time: "Drawn in", threads: "Threads" },
    times: "{n} times", ms: "{n} ms", limit: "This is where the decimals run out: the computer's 64-bit numbers are no longer enough, so the image gets blocky if you zoom further.",
    howH: "What are you looking at?",
    how1: "Each pixel is a complex number c. Start with z = 0 and repeat z → z² + c. If z grows without bound, c is outside the set and the colour shows how fast that happened. If z stays small after thousands of steps, c counts as part of the set and is black.",
    how2: "Julia sets use the same rule but keep c fixed and let the pixel be the starting value of z. Every point in the Mandelbrot set gives a connected Julia set, points outside give dust.",
    how3: "Everything is computed in your browser, spread over several threads (Web Workers). The image is drawn coarsely first and then at full resolution. The deeper you zoom, the more steps are needed, so it takes longer.",
    how4: "The computer's ordinary decimals (64 bits) have about 16 digits of precision. Around a magnification of a trillion the digits run out and the image gets blocky. Really deep zooms need special techniques with extra precision." }
};
const PLACES = {
  home: [-0.6, 0, 3.4], seahorse: [-0.7453, 0.1127, 0.012], elephant: [0.2855, 0.0105, 0.012],
  mini: [-1.7549, 0, 0.034], spiral: [-0.743643887037158, 0.131825904205312, 2e-10]
};
const PALS = {
  fire: [[0, "#000004"], [.2, "#3b0f70"], [.45, "#b5367a"], [.7, "#fb8761"], [.9, "#fcfdbf"], [1, "#000004"]],
  ice: [[0, "#001021"], [.3, "#0a4c8a"], [.6, "#7cc6ff"], [.8, "#f4fbff"], [1, "#001021"]],
  rainbow: [[0, "#ff4d4d"], [.17, "#ffb84d"], [.33, "#f7f74d"], [.5, "#4dff88"], [.67, "#4dc3ff"], [.83, "#a64dff"], [1, "#ff4d4d"]],
  night: [[0, "#0b1026"], [.35, "#2a3d8f"], [.55, "#f2c14e"], [.7, "#f78154"], [.85, "#4d9078"], [1, "#0b1026"]],
  gray: [[0, "#000000"], [.5, "#ffffff"], [1, "#000000"]]
};
function lut(stops) {
  const out = new Uint8Array(1024 * 3), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  for (let i = 0; i < 1024; i++) {
    const x = i / 1023; let j = 0; while (j < stops.length - 2 && stops[j + 1][0] < x) j++;
    const [a, ca] = stops[j], [b, cb] = stops[j + 1], u = (x - a) / ((b - a) || 1), A = rgb(ca), B = rgb(cb);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(A[c] + (B[c] - A[c]) * u);
  }
  return out;
}
/* ---------- state ---------- */
const cv = $("#cv"), ctx = cv.getContext("2d");
const st = { x: -0.6, y: 0, w: 3.4, julia: false, jx: 0, jy: 0, pal: "fire", den: 12, det: 3, lut: null };
const NW = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
const workers = Array.from({ length: NW }, () => new Worker("worker.js"));
let job = 0, queue = [], busy = 0, img = null, W = 0, H = 0, t0 = 0, lastData = [];
function size() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const w = Math.max(240, Math.round(r.width * dpr)), h = Math.round(w * 2 / 3);
  if (w !== W || h !== H) { W = cv.width = w; H = cv.height = h; img = ctx.createImageData(W, H); return true; }
  return false;
}
const maxIter = () => { const L = Math.max(0, Math.log10(3.4 / st.w)); return Math.min(60000, Math.round((120 + 40 * L + 25 * L * L) * st.det / 3)); }; // deep zooms need many more steps
function render() {
  size(); job++; queue = []; lastData = []; t0 = performance.now(); $("#busy").classList.add("on");
  const d = st.w / W, x0 = st.x - st.w / 2, y0 = st.y + (H * d) / 2, max = maxIter();
  for (const step of [6, 1]) { const rows = step === 1 ? 24 : 48; for (let y = 0; y < H; y += rows) queue.push({ job, x0, y0, d, w: W, y1: y, y2: Math.min(H, y + rows), step, max, julia: st.julia, cx: st.jx, cy: st.jy }); }
  workers.forEach(w => { if (!w.busy) dispatch(w); });
  info(); saveHash();
}
function dispatch(w) { const m = queue.shift(); if (!m) { w.busy = false; return; } w.busy = true; w.postMessage(m); }
function paint(m) {
  const L = st.lut, den = st.den / 100, data = img.data, { y1, y2, step, cols } = m, arr = m.data;
  let k = 0;
  for (let py = y1; py < y2; py += step) for (let px = 0; px < W; px += step) {
    const v = arr[k++]; let r = 0, g = 0, b = 0;
    if (v >= 0) { const i = Math.floor(((Math.sqrt(v) * den) % 1) * 1023) * 3; r = L[i]; g = L[i + 1]; b = L[i + 2]; }
    for (let yy = py; yy < Math.min(py + step, y2); yy++) { let o = (yy * W + px) * 4; for (let xx = px; xx < Math.min(px + step, W); xx++, o += 4) { data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255; } }
  }
  ctx.putImageData(img, 0, 0, 0, y1, W, y2 - y1);
}
workers.forEach(w => w.onmessage = e => {
  const m = e.data; if (m.job === job) { paint(m); if (m.step === 1) lastData.push(m); }
  dispatch(w);
  if (!queue.length && workers.every(x => !x.busy)) { $("#busy").classList.remove("on"); info(performance.now() - t0); }
});
/* repaint from stored samples when only colours change */
function recolor() { if (lastData.length) lastData.forEach(paint); else render(); }

/* ---------- info ---------- */
const nf = (v, o) => v.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", o);
function zoomText() { const z = 3.4 / st.w; return z < 1e6 ? nf(Math.round(z)) : z.toExponential(2).replace("e+", " × 10^"); }
function info(ms) {
  const S = t("st"), prec = Math.max(4, Math.ceil(-Math.log10(st.w / W)) + 1);
  const rows = [[S.center, `${st.x.toFixed(Math.min(17, prec))} ${st.y < 0 ? "−" : "+"} ${Math.abs(st.y).toFixed(Math.min(17, prec))}i`], [S.zoom, t("times", { n: zoomText() })], [S.iter, nf(maxIter())], [S.threads, String(NW)]];
  if (ms != null) rows.push([S.time, t("ms", { n: nf(Math.round(ms)) })]); else if ($("#stats").dataset.ms) rows.push([S.time, $("#stats").dataset.ms]);
  if (ms != null) $("#stats").dataset.ms = t("ms", { n: nf(Math.round(ms)) });
  $("#stats").innerHTML = rows.map(([k, v]) => `<div><dt>${E(k)}</dt><dd>${E(v)}</dd></div>`).join("");
  const lim = st.w / W < 4e-16 * Math.max(1, Math.abs(st.x), Math.abs(st.y)) * 4; $("#limit").hidden = !lim; if (lim) $("#limit").textContent = t("limit");
  const m = st.julia ? t("juliaSet", { c: `${st.jx.toFixed(5)} ${st.jy < 0 ? "−" : "+"} ${Math.abs(st.jy).toFixed(5)}i` }) : t("mandel");
  cv.setAttribute("aria-label", `${t("cvA")}: ${t("cvDesc", { m, x: st.x.toPrecision(8), y: st.y.toPrecision(8), z: zoomText() })}`);
}
function saveHash() { history.replaceState(null, "", `#x=${st.x}&y=${st.y}&w=${st.w}${st.julia ? `&jx=${st.jx}&jy=${st.jy}` : ""}`); }
function loadHash() {
  const p = new URLSearchParams(location.hash.slice(1)), n = k => { const v = parseFloat(p.get(k)); return Number.isFinite(v) ? v : null; };
  if (n("x") != null && n("y") != null && n("w") > 0) { st.x = n("x"); st.y = n("y"); st.w = Math.min(10, n("w")); }
  if (n("jx") != null && n("jy") != null) { st.julia = true; st.jx = n("jx"); st.jy = n("jy"); }
}

/* ---------- interaction ---------- */
const toC = (px, py) => { const d = st.w / W; return [st.x + (px - W / 2) * d, st.y - (py - H / 2) * d]; };
const cssToPx = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
function zoomAt(px, py, f) { const [cx, cy] = toC(px, py); st.w = Math.min(10, st.w / f); const d = st.w / W; st.x = cx - (px - W / 2) * d; st.y = cy + (py - H / 2) * d; render(); }
let ptrs = new Map(), dragStart = null, moved = false, pinch = null, wheelT = 0;
cv.addEventListener("contextmenu", e => e.preventDefault());
cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, cssToPx(e)); moved = false; dragStart = { p: cssToPx(e), x: st.x, y: st.y, btn: e.button, shift: e.shiftKey };
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { dist: Math.hypot(a[0] - b[0], a[1] - b[1]), w: st.w, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], x: st.x, y: st.y }; } });
cv.addEventListener("pointermove", e => {
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, cssToPx(e));
  if (pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1]); if (dist > 10) { const f = dist / pinch.dist, d0 = pinch.w / W, c = [pinch.x + (pinch.mid[0] - W / 2) * d0, pinch.y - (pinch.mid[1] - H / 2) * d0]; st.w = pinch.w / f; const d = st.w / W; st.x = c[0] - (pinch.mid[0] - W / 2) * d; st.y = c[1] + (pinch.mid[1] - H / 2) * d; moved = true; preview(); } return; }
  if (!dragStart) return; const p = cssToPx(e), dx = p[0] - dragStart.p[0], dy = p[1] - dragStart.p[1];
  if (Math.hypot(dx, dy) > 6) { moved = true; cv.classList.add("drag"); const d = st.w / W; st.x = dragStart.x - dx * d; st.y = dragStart.y + dy * d; preview(dx, dy); }
});
let previewBase = null;
function preview(dx, dy) { // quick visual feedback while dragging: shift the last image
  if (!previewBase) { previewBase = document.createElement("canvas"); previewBase.width = W; previewBase.height = H; previewBase.getContext("2d").drawImage(cv, 0, 0); }
  if (dx != null) { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); ctx.drawImage(previewBase, dx, dy); }
}
cv.addEventListener("pointerup", e => {
  ptrs.delete(e.pointerId); cv.classList.remove("drag");
  if (pinch) { if (ptrs.size < 2) { pinch = null; previewBase = null; render(); } return; }
  if (dragStart && !moved) { const p = cssToPx(e); zoomAt(p[0], p[1], dragStart.btn === 2 || dragStart.shift ? 0.5 : 2); }
  else if (moved) { previewBase = null; render(); }
  dragStart = null;
});
cv.addEventListener("pointercancel", e => { ptrs.delete(e.pointerId); pinch = null; dragStart = null; previewBase = null; });
cv.addEventListener("wheel", e => { e.preventDefault(); const p = cssToPx(e), f = Math.exp(-e.deltaY * 0.0015); const [cx, cy] = toC(p[0], p[1]); st.w = Math.min(10, st.w / f); const d = st.w / W; st.x = cx - (p[0] - W / 2) * d; st.y = cy + (p[1] - H / 2) * d; clearTimeout(wheelT); wheelT = setTimeout(render, 90); }, { passive: false });
cv.addEventListener("keydown", e => {
  const d = st.w * 0.12, k = e.key;
  if (k === "ArrowLeft") st.x -= d; else if (k === "ArrowRight") st.x += d; else if (k === "ArrowUp") st.y += d; else if (k === "ArrowDown") st.y -= d;
  else if (k === "+" || k === "=" || k === "Enter") st.w /= 2; else if (k === "-" || k === "_") st.w = Math.min(10, st.w * 2); else return;
  e.preventDefault(); render();
});
$("#zin").addEventListener("click", () => zoomAt(W / 2, H / 2, 2));
$("#zout").addEventListener("click", () => zoomAt(W / 2, H / 2, 0.5));
$("#julia").addEventListener("click", () => {
  if (st.julia) { st.julia = false; st.x = st.jx; st.y = st.jy; st.w = 0.05; }
  else { st.julia = true; st.jx = st.x; st.jy = st.y; st.x = 0; st.y = 0; st.w = 3.4; }
  $("#julia").setAttribute("aria-pressed", st.julia); render();
});
$$("[data-p]").forEach(b => b.addEventListener("click", () => { const [x, y, w] = PLACES[b.dataset.p]; Object.assign(st, { x, y, w, julia: false }); $("#julia").setAttribute("aria-pressed", "false"); render(); }));
$("#pal").addEventListener("change", e => { st.pal = e.target.value; st.lut = lut(PALS[st.pal]); KIT.store.set("fz:pal", st.pal); recolor(); });
$("#den").addEventListener("input", e => { st.den = +e.target.value; recolor(); });
$("#det").addEventListener("change", e => { st.det = +e.target.value; render(); });
$("#save").addEventListener("click", () => cv.toBlob(b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "fraktal.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }));
$("#share").addEventListener("click", async () => { try { await navigator.clipboard.writeText(location.href); $("#share").textContent = t("copied"); setTimeout(() => { $("#share").textContent = t("share"); }, 1500); } catch (e) {} });
let rT = 0; window.addEventListener("resize", () => { clearTimeout(rT); rT = setTimeout(() => { if (size()) render(); }, 200); });

st.pal = KIT.store.get("fz:pal", "fire"); if (!PALS[st.pal]) st.pal = "fire"; st.lut = lut(PALS[st.pal]);
loadHash(); $("#julia").setAttribute("aria-pressed", st.julia);
KIT.i18n(D, () => {
  $("#pal").innerHTML = Object.keys(PALS).map(k => `<option value="${k}"${k === st.pal ? " selected" : ""}>${E(t("pals")[k])}</option>`).join("");
  if (!W) render(); else info();
});
