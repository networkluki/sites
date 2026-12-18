/* JPEG inifrån: a real JPEG pipeline (YCbCr, 4:2:0, 8×8 DCT, standard quantisation tables, zig-zag) with a block inspector. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "JPEG inifrån", h: "JPEG inifrån", back: "← Alla sidor", h1: "JPEG inifrån",
    lead: "JPEG gör bilder upp till tio gånger mindre genom att kasta bort det ögat är dåligt på att se: fina detaljer och små färgskillnader. Här ser du varje steg. Dra i kvalitetsreglaget och klicka på ett block i bilden.",
    qL: "Kvalitet", subL: "Halv upplösning för färg (4:2:0)", own: "Välj egen bild", sample: "Exempelbild", privacy: "Din bild stannar i webbläsaren och laddas aldrig upp.",
    vOrig: "Original", vOut: "Efter JPEG", vDiff: "Skillnad (förstärkt ×5)",
    blk: "Block {x}, {y}", blkLead: "Klicka på en bild ovan för att välja ett block. Kedjan nedan visar vad som händer med ljusheten (Y) i blocket.",
    s1: "1. Pixlar (ljushet)", s2: "2. DCT: frekvenser", s3: "3. Kvantiseringstabell", s4: "4. Efter avrundning",
    zz: "I sicksack-ordning: {z}. {n} av 64 tal är inte noll.", eob: "slut",
    basisH: "De 64 mönster som varje block byggs av", basisLead: "Uppe till vänster är medelljusheten. Längre ner och till höger kommer allt finare mönster. Blocket ovan använder de markerade mönstren.", basisA: "De 64 DCT-mönstren",
    st: { raw: "Okomprimerad", est: "Uppskattad JPEG", real: "Webbläsarens JPEG", nz: "Tal som inte är noll", psnr: "Kvalitet (PSNR)" }, of: "{p} av okomprimerad",
    howH: "Så fungerar det", h1s: "Färgerna delas upp i ljushet (Y) och två färgkanaler (Cb, Cr). Ögat ser färg sämre än ljushet, så färgkanalerna får halv upplösning.",
    h2s: "Bilden delas i block på 8 × 8 pixlar. Varje block skrivs om som en summa av 64 vågmönster (DCT).",
    h3s: "Varje frekvens delas med ett tal ur kvantiseringstabellen och avrundas. Höga frekvenser delas med stora tal och blir oftast 0. Det är här kvalitet går förlorad.",
    h4s: "Talen läses i sicksack så att nollorna hamnar sist och packas sedan med Huffman-kodning.", bad: "Kunde inte läsa bilden." },
  en: { title: "JPEG inside", h: "JPEG inside", back: "← All sites", h1: "JPEG inside",
    lead: "JPEG makes images up to ten times smaller by throwing away what the eye is bad at seeing: fine detail and small colour differences. Here you see every step. Drag the quality slider and click a block in the image.",
    qL: "Quality", subL: "Half resolution for colour (4:2:0)", own: "Pick your own image", sample: "Sample image", privacy: "Your image stays in the browser and is never uploaded.",
    vOrig: "Original", vOut: "After JPEG", vDiff: "Difference (amplified ×5)",
    blk: "Block {x}, {y}", blkLead: "Click an image above to pick a block. The chain below shows what happens to the brightness (Y) in the block.",
    s1: "1. Pixels (brightness)", s2: "2. DCT: frequencies", s3: "3. Quantisation table", s4: "4. After rounding",
    zz: "In zig-zag order: {z}. {n} of 64 numbers are not zero.", eob: "end",
    basisH: "The 64 patterns every block is built from", basisLead: "Top left is the average brightness. Further down and to the right come finer and finer patterns. The block above uses the marked patterns.", basisA: "The 64 DCT patterns",
    st: { raw: "Uncompressed", est: "Estimated JPEG", real: "Browser's JPEG", nz: "Non-zero numbers", psnr: "Quality (PSNR)" }, of: "{p} of uncompressed",
    howH: "How it works", h1s: "The colours are split into brightness (Y) and two colour channels (Cb, Cr). The eye sees colour worse than brightness, so the colour channels get half resolution.",
    h2s: "The image is split into blocks of 8 × 8 pixels. Each block is rewritten as a sum of 64 wave patterns (DCT).",
    h3s: "Each frequency is divided by a number from the quantisation table and rounded. High frequencies are divided by large numbers and usually become 0. This is where quality is lost.",
    h4s: "The numbers are read in a zig-zag so the zeros end up last, and are then packed with Huffman coding.", bad: "Could not read the image." }
};
const W = 256, H = 256;
const QL = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const QC = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99, ...Array(32).fill(99)];
const ZZ = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const C = []; for (let u = 0; u < 8; u++) { C[u] = []; for (let x = 0; x < 8; x++) C[u][x] = (u ? 0.5 : 1 / Math.sqrt(8)) * Math.cos((2 * x + 1) * u * Math.PI / 16); } // orthonormal 8-point DCT
const qtable = (base, q) => { const s = q < 50 ? 5000 / q : 200 - 2 * q; return base.map(b => Math.min(255, Math.max(1, Math.floor((b * s + 50) / 100)))); };

function dct(b) { const tmp = new Float64Array(64), out = new Float64Array(64); for (let y = 0; y < 8; y++) for (let u = 0; u < 8; u++) { let s = 0; for (let x = 0; x < 8; x++) s += C[u][x] * b[y * 8 + x]; tmp[y * 8 + u] = s; } for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) { let s = 0; for (let y = 0; y < 8; y++) s += C[v][y] * tmp[y * 8 + u]; out[v * 8 + u] = s; } return out; }
function idct(F) { const tmp = new Float64Array(64), out = new Float64Array(64); for (let v = 0; v < 8; v++) for (let x = 0; x < 8; x++) { let s = 0; for (let u = 0; u < 8; u++) s += C[u][x] * F[v * 8 + u]; tmp[v * 8 + x] = s; } for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) { let s = 0; for (let v = 0; v < 8; v++) s += C[v][y] * tmp[v * 8 + x]; out[y * 8 + x] = s; } return out; }
const cat = v => { v = Math.abs(v); let c = 0; while (v) { c++; v >>= 1; } return c; };

/* ---------- image source ---------- */
function drawSample(g) {
  const sky = g.createLinearGradient(0, 0, 0, 160); sky.addColorStop(0, "#2b6cd8"); sky.addColorStop(1, "#b9dcff"); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.fillStyle = "#ffd447"; g.beginPath(); g.arc(196, 52, 26, 0, 7); g.fill();
  g.fillStyle = "#3f8f3a"; g.beginPath(); g.moveTo(0, 170); g.quadraticCurveTo(70, 120, 140, 165); g.quadraticCurveTo(200, 140, 256, 160); g.lineTo(256, 256); g.lineTo(0, 256); g.fill();
  g.fillStyle = "#c0392b"; g.fillRect(40, 150, 64, 50); g.fillStyle = "#7a1f16"; g.beginPath(); g.moveTo(32, 152); g.lineTo(72, 118); g.lineTo(112, 152); g.fill();
  g.fillStyle = "#fff"; g.fillRect(52, 162, 16, 14); g.fillRect(80, 162, 16, 14); g.fillStyle = "#5a3a1c"; g.fillRect(66, 180, 14, 20);
  g.fillStyle = "#fff"; g.font = "bold 34px system-ui"; g.fillText("JPEG", 140, 228);
  g.strokeStyle = "#111"; g.lineWidth = 1; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(150 + i * 4, 80); g.lineTo(150 + i * 4, 120); g.stroke(); }
}
let src = null, Y0, Cb0, Cr0, res = null, sel = { x: 9, y: 19 };
function loadFromCanvas(cv) {
  const d = cv.getContext("2d").getImageData(0, 0, W, H).data;
  src = d; Y0 = new Float64Array(W * H); Cb0 = new Float64Array(W * H); Cr0 = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; Y0[i] = 0.299 * r + 0.587 * g + 0.114 * b; Cb0[i] = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b; Cr0[i] = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b; }
}
function useSample() { const cv = $("#cOrig"), g = cv.getContext("2d"); drawSample(g); loadFromCanvas(cv); run(); }
$("#file").addEventListener("change", e => {
  const f = e.target.files[0]; if (!f) return;
  const url = URL.createObjectURL(f), img = new Image();
  img.onload = () => { const cv = $("#cOrig"), g = cv.getContext("2d"), s = Math.max(W / img.width, H / img.height), w = img.width * s, h = img.height * s; g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); URL.revokeObjectURL(url); loadFromCanvas(cv); run(); };
  img.onerror = () => { URL.revokeObjectURL(url); alert(t("bad")); };
  img.src = url;
});
$("#sample").addEventListener("click", useSample);

/* ---------- codec ---------- */
function codePlane(plane, w, h, q, keep) {
  const out = new Float64Array(w * h), blk = new Float64Array(64); let bits = 0, nz = 0, prevDC = 0;
  for (let by = 0; by < h; by += 8) for (let bx = 0; bx < w; bx += 8) {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) blk[y * 8 + x] = plane[(by + y) * w + bx + x] - 128;
    const F = dct(blk), Qz = new Int32Array(64);
    for (let i = 0; i < 64; i++) Qz[i] = Math.round(F[i] / q[i]);
    // entropy estimate: DC difference category + ~2 bits code; AC (run, size) ~4 bits + size bits; EOB 4 bits
    bits += 2 + cat(Qz[0] - prevDC) + 2; prevDC = Qz[0];
    let last = 0; for (let k = 63; k > 0; k--) if (Qz[ZZ[k]]) { last = k; break; }
    for (let k = 1; k <= last; k++) { const v = Qz[ZZ[k]]; if (v) { bits += 4 + cat(v); nz++; } }
    if (Qz[0]) nz++;
    bits += last < 63 ? 4 : 0;
    const R = new Float64Array(64); for (let i = 0; i < 64; i++) R[i] = Qz[i] * q[i];
    const px = idct(R);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) out[(by + y) * w + bx + x] = px[y * 8 + x] + 128;
    if (keep && keep.bx === bx && keep.by === by) keep.data = { pix: blk.map(v => v + 128), F, Qz };
  }
  return { out, bits, nz };
}
function run() {
  if (!Y0) return;
  const q = +$("#q").value, sub = $("#sub").checked, ql = qtable(QL, q), qc = qtable(QC, q);
  $("#qv").textContent = q;
  const keep = { bx: sel.x * 8, by: sel.y * 8 };
  const y = codePlane(Y0, W, H, ql, keep);
  let cb, cr;
  if (sub) {
    const w2 = W / 2, h2 = H / 2, a = new Float64Array(w2 * h2), b = new Float64Array(w2 * h2);
    for (let j = 0; j < h2; j++) for (let i = 0; i < w2; i++) { const k = 2 * j * W + 2 * i; a[j * w2 + i] = (Cb0[k] + Cb0[k + 1] + Cb0[k + W] + Cb0[k + W + 1]) / 4; b[j * w2 + i] = (Cr0[k] + Cr0[k + 1] + Cr0[k + W] + Cr0[k + W + 1]) / 4; }
    const ca = codePlane(a, w2, h2, qc), cbb = codePlane(b, w2, h2, qc);
    cb = { out: new Float64Array(W * H), bits: ca.bits, nz: ca.nz }; cr = { out: new Float64Array(W * H), bits: cbb.bits, nz: cbb.nz };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { cb.out[j * W + i] = ca.out[(j >> 1) * w2 + (i >> 1)]; cr.out[j * W + i] = cbb.out[(j >> 1) * w2 + (i >> 1)]; }
  } else { cb = codePlane(Cb0, W, H, qc); cr = codePlane(Cr0, W, H, qc); }
  const out = $("#cOut").getContext("2d"), img = out.createImageData(W, H), dif = $("#cDiff").getContext("2d").createImageData(W, H);
  let se = 0;
  for (let i = 0; i < W * H; i++) {
    const Yv = y.out[i], u = cb.out[i] - 128, v = cr.out[i] - 128;
    const r = Yv + 1.402 * v, g = Yv - 0.344136 * u - 0.714136 * v, b = Yv + 1.772 * u;
    const px = [r, g, b].map(c => Math.max(0, Math.min(255, Math.round(c))));
    for (let k = 0; k < 3; k++) { img.data[i * 4 + k] = px[k]; const d = px[k] - src[i * 4 + k]; se += d * d; dif.data[i * 4 + k] = Math.min(255, Math.abs(d) * 5); }
    img.data[i * 4 + 3] = 255; dif.data[i * 4 + 3] = 255;
  }
  out.putImageData(img, 0, 0); $("#cDiff").getContext("2d").putImageData(dif, 0, 0);
  drawGrid($("#cOut")); drawGrid($("#cDiff"));
  const mse = se / (W * H * 3), psnr = mse ? 10 * Math.log10(255 * 255 / mse) : 99;
  res = { bytes: Math.round((y.bits + cb.bits + cr.bits) / 8) + 600, nz: y.nz + cb.nz + cr.nz, psnr, block: keep.data, ql };
  renderStats(); renderBlock();
  realSize(q);
}
let realRun = 0, real = null;
function realSize(q) {
  const my = ++realRun;
  $("#cOrig").toBlob(b => { if (my !== realRun || !b) return; real = b.size; renderStats(); }, "image/jpeg", q / 100);
}
function drawGrid(cv) {
  const g = cv.getContext("2d");
  g.strokeStyle = "#ffb35a"; g.lineWidth = 2; g.strokeRect(sel.x * 8 - 1, sel.y * 8 - 1, 10, 10);
}
const nf = (n, d = 0) => new Intl.NumberFormat(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: d }).format(n);
function renderStats() {
  if (!res) return;
  const raw = W * H * 3, S = t("st"), pct = v => t("of", { p: nf(v / raw * 100, 1) + " %" });
  $("#stats").innerHTML = [[S.raw, nf(raw / 1024, 0) + " kB", ""], [S.est, nf(res.bytes / 1024, 1) + " kB", pct(res.bytes)], [S.real, real ? nf(real / 1024, 1) + " kB" : "…", real ? pct(real) : ""], [S.nz, nf(res.nz), ""], [S.psnr, nf(res.psnr, 1) + " dB", ""]]
    .map(([k, v, s]) => `<div class="st"><span class="muted small">${E(k)}</span><b>${E(v)}</b>${s ? `<small class="muted">${E(s)}</small>` : ""}</div>`).join("");
}
function cellsHtml(arr, kind, qt) {
  let max = 1; if (kind === "dct") for (let i = 1; i < 64; i++) max = Math.max(max, Math.abs(arr[i]));
  return Array.from({ length: 64 }, (_, i) => {
    const v = arr[i];
    let bg, txt;
    if (kind === "pix") { const c = Math.round(Math.max(0, Math.min(255, v))); bg = `rgb(${c},${c},${c})`; txt = c; return `<span style="background:${bg};color:${c > 128 ? "#000" : "#fff"}">${txt}</span>`; }
    if (kind === "q") { const a = Math.min(1, v / 120); return `<span style="background:rgba(255,179,90,${(0.12 + a * 0.28).toFixed(2)})">${v}</span>`; }
    const r = Math.round(v), a = i === 0 ? 0.36 : Math.min(1, Math.abs(v) / max) * 0.4; // capped so the light digits stay readable
    bg = r === 0 ? "transparent" : v > 0 ? `rgba(90,176,255,${(0.12 + a).toFixed(2)})` : `rgba(255,122,133,${(0.12 + a).toFixed(2)})`;
    return `<span class="${r === 0 ? "z" : ""}" style="background:${bg}">${r}</span>`;
  }).join("");
}
function renderBlock() {
  $("#blkH").textContent = t("blk", { x: sel.x, y: sel.y });
  const b = res && res.block; if (!b) return;
  $("#gPix").innerHTML = cellsHtml(b.pix, "pix"); $("#gDct").innerHTML = cellsHtml(b.F, "dct"); $("#gQ").innerHTML = cellsHtml(res.ql, "q"); $("#gQz").innerHTML = cellsHtml(b.Qz, "dct");
  let last = 0; for (let k = 63; k > 0; k--) if (b.Qz[ZZ[k]]) { last = k; break; }
  const seq = []; for (let k = 0; k <= last; k++) seq.push(b.Qz[ZZ[k]]);
  const nz = [...b.Qz].filter(v => v).length;
  $("#zz").textContent = t("zz", { z: seq.join(" ") + (last < 63 ? " " + t("eob") : ""), n: nz });
  drawBasis(b.Qz);
}
let basisImg = null;
function drawBasis(Qz) {
  const cv = $("#basis"), g = cv.getContext("2d"), cell = 32, pad = 3;
  if (!basisImg) {
    basisImg = g.createImageData(cv.width, cv.height);
    for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const val = C[u][x] * C[v][y] * (u || v ? 4 : 8), c = Math.round(128 + val * 127);
      for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) { const px = u * (cell + pad) + x * 4 + xx, py = v * (cell + pad) + y * 4 + yy, k = (py * cv.width + px) * 4; basisImg.data[k] = basisImg.data[k + 1] = basisImg.data[k + 2] = c; basisImg.data[k + 3] = 255; }
    }
  }
  g.clearRect(0, 0, cv.width, cv.height); g.putImageData(basisImg, 0, 0);
  g.strokeStyle = "#ffb35a"; g.lineWidth = 2;
  for (let i = 0; i < 64; i++) if (Qz[i]) { const u = i % 8, v = i >> 3; g.strokeRect(u * (cell + pad) + 1, v * (cell + pad) + 1, cell - 2, cell - 2); }
}
["#cOrig", "#cOut", "#cDiff"].forEach(id => $(id).addEventListener("click", e => {
  const r = e.target.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * W / 8), y = Math.floor((e.clientY - r.top) / r.height * H / 8);
  sel = { x: Math.max(0, Math.min(31, x)), y: Math.max(0, Math.min(31, y)) }; run();
}));
let deb = 0;
$("#q").addEventListener("input", () => { $("#qv").textContent = $("#q").value; clearTimeout(deb); deb = setTimeout(run, 30); });
$("#sub").addEventListener("change", run);
KIT.i18n(D, () => { renderStats(); renderBlock(); });
useSample();
