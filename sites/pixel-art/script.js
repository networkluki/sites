const $ = s => document.querySelector(s), E = KIT.esc;
const PAL = ["#000000","#1d2b53","#7e2553","#008751","#ab5236","#5f574f","#c2c3c7","#fff1e8","#ff004d","#ffa300","#ffec27","#00e436","#29adff","#83769c","#ff77a8","#ffccaa","#5ab0ff","#46e0a0","#ffb35a","#ff7a85","#c78bff","#7cf2ff","#ffffff","#3b4252"];
const TOOLS = { pen:"✏️", erase:"🧽", fill:"🪣", line:"📏", rect:"▭", circle:"◯", pick:"💧", move:"✥" };
const D = {
  sv:{title:"Pixelkonst",h:"Pixelkonst",back:"← Alla sidor",size:"Storlek",mirror:"Spegla",gridL:"Rutnät",onion:"Lökskal",undo:"↶",redo:"↷",colorH:"Färg",framesH:"Bildrutor",addF:"＋ Ny",dupF:"⧉ Kopiera",delF:"🗑",prevA:"Förhandsvisning",fps:"Bilder/sekund",exportH:"Exportera",scale:"Skala",png:"⬇ PNG",sheet:"⬇ Sprite sheet",gif:"⬇ GIF",clear:"Töm bildrutan",
    tools:{pen:"Penna (P)",erase:"Sudd (E)",fill:"Fyll (F)",line:"Linje (L)",rect:"Rektangel (R)",circle:"Cirkel (C)",pick:"Pipett (I)",move:"Flytta (M)"},sizeWarn:"Byta storlek tömmer teckningen. Fortsätta?"},
  en:{title:"Pixel art",h:"Pixel art",back:"← All sites",size:"Size",mirror:"Mirror",gridL:"Grid",onion:"Onion skin",undo:"↶",redo:"↷",colorH:"Colour",framesH:"Frames",addF:"＋ New",dupF:"⧉ Copy",delF:"🗑",prevA:"Preview",fps:"Frames/second",exportH:"Export",scale:"Scale",png:"⬇ PNG",sheet:"⬇ Sprite sheet",gif:"⬇ GIF",clear:"Clear frame",
    tools:{pen:"Pencil (P)",erase:"Eraser (E)",fill:"Fill (F)",line:"Line (L)",rect:"Rectangle (R)",circle:"Circle (C)",pick:"Picker (I)",move:"Move (M)"},sizeWarn:"Changing size clears the drawing. Continue?"}
};
const t = (k, v) => KIT.t(k, v);
let N = 32, frames = [], cur = 0, tool = "pen", color = "#5ab0ff", undoS = [], redoS = [], start = null, preview = null;
const blank = () => Array(N * N).fill(null);
function load(){ const s = KIT.store.get("px-doc", null); if (s && s.N && Array.isArray(s.frames) && s.frames.length) { N = s.N; frames = s.frames.map(f => f.slice(0, N * N)); } else { N = 32; frames = [demo()]; } $("#size").value = N; }
function demo(){ const f = blank(), set = (x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N) f[y * N + x] = c; }; // small heart
  ["..XX.XX..", ".XXXXXXX.", ".XXXXXXX.", "..XXXXX..", "...XXX...", "....X...."].forEach((r, y) => [...r].forEach((ch, x) => { if (ch === "X") set(x + 11, y + 12, "#ff004d"); })); return f; }
const save = () => KIT.store.set("px-doc", { N, frames });
const F = () => frames[cur];
const cv = $("#cv"), g = cv.getContext("2d"); const PX = 600;
function draw(){
  cv.width = PX; cv.height = PX; const s = PX / N; g.clearRect(0, 0, PX, PX);
  if ($("#onion").checked && cur > 0) { g.globalAlpha = .25; frames[cur - 1].forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect(i % N * s, Math.floor(i / N) * s, s, s); } }); g.globalAlpha = 1; }
  const f = preview || F(); f.forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect(i % N * s, Math.floor(i / N) * s, s, s); } });
  if ($("#grid").checked && N <= 64) { g.strokeStyle = "#ffffff18"; g.lineWidth = 1; for (let i = 1; i < N; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, PX); g.moveTo(0, i * s); g.lineTo(PX, i * s); g.stroke(); } }
  if ($("#mirror").checked) { g.strokeStyle = "#ffb35a88"; g.beginPath(); g.moveTo(PX / 2, 0); g.lineTo(PX / 2, PX); g.stroke(); }
}
function thumb(f, c){ c.width = N; c.height = N; const x = c.getContext("2d"), img = x.createImageData(N, N); f.forEach((col, i) => { if (!col) return; const v = parseInt(col.slice(1), 16); img.data.set([v >> 16, v >> 8 & 255, v & 255, 255], i * 4); }); x.putImageData(img, 0, 0); }
function framesUI(){ $("#frames").innerHTML = frames.map((_, i) => `<canvas data-i="${i}" class="${i === cur ? "on" : ""}" aria-label="frame ${i + 1}"></canvas>`).join(""); [...$("#frames").children].forEach((c, i) => thumb(frames[i], c)); }
function push(){ undoS.push({ frames:frames.map(f => f.slice()), cur }); if (undoS.length > 80) undoS.shift(); redoS = []; }
const set = (f, x, y, c) => { if (x < 0 || y < 0 || x >= N || y >= N) return; f[y * N + x] = c; if ($("#mirror").checked) f[y * N + (N - 1 - x)] = c; };
function line(f, x0, y0, x1, y1, c){ const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy; for (;;) { set(f, x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } }
function fill(f, x, y, c){ const tgt = f[y * N + x]; if (tgt === c) return; const st = [[x, y]]; while (st.length) { const [a, b] = st.pop(); if (a < 0 || b < 0 || a >= N || b >= N || f[b * N + a] !== tgt) continue; f[b * N + a] = c; st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); } }
function shape(f, a, b, c){ const [x0, y0] = a, [x1, y1] = b, col = tool === "erase" ? null : c;
  if (tool === "line") line(f, x0, y0, x1, y1, col);
  else if (tool === "rect") { line(f, x0, y0, x1, y0, col); line(f, x1, y0, x1, y1, col); line(f, x1, y1, x0, y1, col); line(f, x0, y1, x0, y0, col); }
  else if (tool === "circle") { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2 + .01, ry = Math.abs(y1 - y0) / 2 + .01; for (let k = 0; k < 360; k += 1) { const a2 = k * Math.PI / 180; set(f, Math.round(cx + Math.cos(a2) * rx), Math.round(cy + Math.sin(a2) * ry), col); } } }
const cell = e => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * N), Math.floor((e.clientY - r.top) / r.height * N)]; };
let down = false, last = null;
cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); const [x, y] = cell(e); down = true; last = [x, y]; start = [x, y];
  if (tool === "pick") { const c = F()[y * N + x]; if (c) setColor(c); return; } push();
  if (tool === "fill") { fill(F(), x, y, color); done(); return; }
  if (tool === "pen" || tool === "erase") { set(F(), x, y, tool === "erase" ? null : color); draw(); }
  if (tool === "move") preview = null; });
cv.addEventListener("pointermove", e => { if (!down) return; const [x, y] = cell(e);
  if (tool === "pen" || tool === "erase") { line(F(), last[0], last[1], x, y, tool === "erase" ? null : color); last = [x, y]; draw(); }
  else if (["line", "rect", "circle"].includes(tool)) { preview = F().slice(); shape(preview, start, [x, y], color); draw(); }
  else if (tool === "move") { const dx = x - start[0], dy = y - start[1], src = F(); preview = blank(); src.forEach((c, i) => { const nx = i % N + dx, ny = Math.floor(i / N) + dy; if (c && nx >= 0 && ny >= 0 && nx < N && ny < N) preview[ny * N + nx] = c; }); draw(); } });
addEventListener("pointerup", () => { if (!down) return; down = false; if (preview) { frames[cur] = preview; preview = null; } done(); });
function done(){ save(); draw(); framesUI(); }
function setColor(c){ color = c; $("#col").value = c; $("#hex").textContent = c; $("#pal").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.c === c)); }
$("#col").oninput = () => setColor($("#col").value);
$("#pal").innerHTML = PAL.map(c => `<button type="button" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join("");
$("#pal").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setColor(b.dataset.c); });
$("#tools").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { tool = b.dataset.k; toolsUI(); } });
addEventListener("keydown", e => { if (e.target.matches("input,select")) return; const k = { p:"pen", e:"erase", f:"fill", l:"line", r:"rect", c:"circle", i:"pick", m:"move" }[e.key.toLowerCase()]; if (k && !e.ctrlKey && !e.metaKey) { tool = k; toolsUI(); } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); } });
function undo(){ const s = undoS.pop(); if (!s) return; redoS.push({ frames:frames.map(f => f.slice()), cur }); frames = s.frames; cur = Math.min(s.cur, frames.length - 1); done(); }
function redo(){ const s = redoS.pop(); if (!s) return; undoS.push({ frames:frames.map(f => f.slice()), cur }); frames = s.frames; cur = Math.min(s.cur, frames.length - 1); done(); }
$("#undo").onclick = undo; $("#redo").onclick = redo;
$("#frames").addEventListener("click", e => { const c = e.target.closest("canvas"); if (c) { cur = +c.dataset.i; framesUI(); draw(); } });
$("#addF").onclick = () => { push(); frames.splice(cur + 1, 0, blank()); cur++; done(); };
$("#dupF").onclick = () => { push(); frames.splice(cur + 1, 0, F().slice()); cur++; done(); };
$("#delF").onclick = () => { if (frames.length < 2) return; push(); frames.splice(cur, 1); cur = Math.max(0, cur - 1); done(); };
$("#clear").onclick = () => { push(); frames[cur] = blank(); done(); };
$("#size").onchange = () => { if (!confirm(t("sizeWarn"))) { $("#size").value = N; return; } N = +$("#size").value; frames = [blank()]; cur = 0; undoS = []; done(); };
["grid", "onion", "mirror"].forEach(id => $("#" + id).onchange = draw);
$("#fps").oninput = () => $("#fpsO").textContent = $("#fps").value;
let pf = 0; setInterval(() => { pf = (pf + 1) % frames.length; thumb(frames[pf], $("#prev")); }, 120); // preview loop uses fps below
(function anim(){ setTimeout(() => { pf = (pf + 1) % frames.length; thumb(frames[pf] || frames[0], $("#prev")); anim(); }, 1000 / +$("#fps").value); })();
/* export */
function render(f, sc){ const c = document.createElement("canvas"); c.width = c.height = N * sc; const x = c.getContext("2d"); f.forEach((col, i) => { if (col) { x.fillStyle = col; x.fillRect(i % N * sc, Math.floor(i / N) * sc, sc, sc); } }); return c; }
const dl = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
$("#png").onclick = () => render(F(), +$("#scale").value).toBlob(b => dl(b, "pixel-art.png"));
$("#sheet").onclick = () => { const sc = +$("#scale").value, c = document.createElement("canvas"); c.width = N * sc * frames.length; c.height = N * sc; const x = c.getContext("2d"); frames.forEach((f, i) => x.drawImage(render(f, sc), i * N * sc, 0)); c.toBlob(b => dl(b, "sprite-sheet.png")); };
$("#gif").onclick = () => { const sc = +$("#scale").value, delay = Math.round(100 / +$("#fps").value); dl(new Blob([gif(frames, sc, delay)], { type:"image/gif" }), "pixel-art.gif"); };
/* minimal GIF89a encoder: global palette of used colours + transparent index 0, LZW per frame */
function gif(frs, sc, delay){
  const cols = [...new Set(frs.flat().filter(Boolean))].slice(0, 255), pal = [null, ...cols], bits = Math.max(1, Math.ceil(Math.log2(pal.length))), size = 1 << bits, w = N * sc;
  const out = [], b = (...v) => out.push(...v), w16 = v => b(v & 255, v >> 8 & 255), str = s => [...s].forEach(c => b(c.charCodeAt(0)));
  str("GIF89a"); w16(w); w16(w); b(0x80 | (bits - 1), 0, 0);
  for (let i = 0; i < size; i++) { const c = pal[i]; if (c) { const v = parseInt(c.slice(1), 16); b(v >> 16, v >> 8 & 255, v & 255); } else b(0, 0, 0); }
  b(0x21, 0xff, 11); str("NETSCAPE2.0"); b(3, 1, 0, 0, 0);
  for (const f of frs) {
    b(0x21, 0xf9, 4, 0x09, delay & 255, delay >> 8, 0, 0); b(0x2c); w16(0); w16(0); w16(w); w16(w); b(0);
    const idx = new Uint8Array(w * w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const c = f[Math.floor(y / sc) * N + Math.floor(x / sc)]; idx[y * w + x] = c ? pal.indexOf(c) : 0; }
    const minCode = Math.max(2, bits); b(minCode); const data = lzw(idx, minCode); for (let i = 0; i < data.length; i += 255) { const ch = data.slice(i, i + 255); b(ch.length, ...ch); } b(0);
  }
  b(0x3b); return new Uint8Array(out);
}
function lzw(px, min){
  const clear = 1 << min, eoi = clear + 1, out = []; let size = min + 1, dict = new Map(), next = eoi + 1, cur = 0, nb = 0;
  const emit = c => { cur |= c << nb; nb += size; while (nb >= 8) { out.push(cur & 255); cur >>= 8; nb -= 8; } };
  emit(clear); let w = String(px[0]);
  for (let i = 1; i < px.length; i++) { const k = px[i], wk = w + "," + k; if (dict.has(wk)) { w = wk; continue; } emit(w.includes(",") ? dict.get(w) : +w); if (next < 4096) { dict.set(wk, next++); if (next > (1 << size) && size < 12) size++; } else { emit(clear); dict = new Map(); next = eoi + 1; size = min + 1; } w = String(k); }
  emit(w.includes(",") ? dict.get(w) : +w); emit(eoi); if (nb > 0) out.push(cur & 255); return out;
}
function toolsUI(){ $("#tools").innerHTML = Object.entries(TOOLS).map(([k, ic]) => `<button type="button" data-k="${k}" aria-pressed="${k === tool}" title="${E(t("tools")[k])}" aria-label="${E(t("tools")[k])}">${ic}</button>`).join(""); }
load(); setColor(color);
KIT.i18n(D, () => { toolsUI(); framesUI(); draw(); });
