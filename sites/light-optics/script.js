const $ = s => document.querySelector(s), E = KIT.esc;
const D = {
  sv:{title:"Ljus och optik",h:"Ljus och optik",back:"← Alla sidor",del:"🗑 Ta bort",hint:"Dra föremål för att flytta dem. Scrolla eller använd reglaget för att vrida det valda. Dra i ljuskällan för att sikta.",whyH:"Hur fungerar det?",
    kinds:{laser:"🔦 Laser",white:"💡 Vitt ljus",fan:"🌟 Punktljus",mirror:"🪞 Spegel",lens:"🔍 Samlingslins",dlens:"〰️ Spridningslins",prism:"🔺 Prisma",block:"⬛ Glasblock",wall:"🧱 Vägg"},
    presets:{"":"Exempel …",focus:"Lins samlar ljus i en brännpunkt",rainbow:"Prisma delar upp vitt ljus",periscope:"Periskop med två speglar",tir:"Totalreflektion i glas",telescope:"Enkel kikare (två linser)"},
    angle:"Vinkel",f:"Brännvidd",n:"Brytningsindex",len:"Storlek",rays:"Antal strålar",spread:"Spridning",sel:"Valt: {k}",none:"Klicka på ett föremål för att ändra det.",
    why:"<p>Ljus går rakt tills det träffar något. En <b>spegel</b> reflekterar så att infallsvinkel = reflektionsvinkel. När ljus går in i glas bryts det enligt <b>Snells lag</b>: n₁·sin θ₁ = n₂·sin θ₂. Går ljuset från glas ut i luft med för flack vinkel kan det inte komma ut – det <b>totalreflekteras</b> (så fungerar optiska fibrer).</p><p>Brytningsindex beror lite på färgen: blått bryts mer än rött. Därför delar ett <b>prisma</b> upp vitt ljus i ett spektrum – samma sak som händer i regndroppar när det blir regnbåge. En <b>samlingslins</b> böjer parallella strålar mot en brännpunkt; en <b>spridningslins</b> sprider dem.</p>"},
  en:{title:"Light and optics",h:"Light and optics",back:"← All sites",del:"🗑 Delete",hint:"Drag objects to move them. Scroll or use the slider to rotate the selected one. Drag the light source to aim.",whyH:"How does it work?",
    kinds:{laser:"🔦 Laser",white:"💡 White light",fan:"🌟 Point light",mirror:"🪞 Mirror",lens:"🔍 Converging lens",dlens:"〰️ Diverging lens",prism:"🔺 Prism",block:"⬛ Glass block",wall:"🧱 Wall"},
    presets:{"":"Examples …",focus:"Lens focuses light to a point",rainbow:"Prism splits white light",periscope:"Periscope with two mirrors",tir:"Total internal reflection",telescope:"Simple telescope (two lenses)"},
    angle:"Angle",f:"Focal length",n:"Refractive index",len:"Size",rays:"Number of rays",spread:"Spread",sel:"Selected: {k}",none:"Click an object to change it.",
    why:"<p>Light travels straight until it hits something. A <b>mirror</b> reflects so that the angle of incidence equals the angle of reflection. When light enters glass it bends according to <b>Snell's law</b>: n₁·sin θ₁ = n₂·sin θ₂. If light leaving glass meets the surface too flat it can't get out – it is <b>totally internally reflected</b> (that's how optical fibres work).</p><p>The refractive index depends slightly on colour: blue bends more than red. That's why a <b>prism</b> splits white light into a spectrum – the same thing that happens in raindrops to make a rainbow. A <b>converging lens</b> bends parallel rays towards a focal point; a <b>diverging lens</b> spreads them out.</p>"}
};
const t = (k, v) => KIT.t(k, v);
const SPECTRUM = [[700, "#ff3b3b"], [620, "#ff9a3b"], [580, "#ffe83b"], [530, "#46e05a"], [490, "#3bd0ff"], [450, "#3b6bff"], [410, "#b05bff"]];
const nAt = (n0, wl) => n0 + 0.018 * ((1 / (wl / 1000) ** 2) - (1 / .589 ** 2));  // dispersion exaggerated ~4× so the spectrum is easy to see // Cauchy-like dispersion around n0 at 589 nm
let O = [], sel = null, id = 1;
const mk = (k, x, y, a = 0, extra = {}) => Object.assign({ id:id++, k, x, y, a, len:k === "prism" ? 90 : k === "block" ? 120 : 110, f:120, n:1.5, rays:k === "fan" ? 24 : k === "white" ? 1 : 5, spread:k === "fan" ? 360 : 30 }, extra);
const PRE = {
  focus:() => [mk("laser", 90, 260, 0, { rays:9, spread:0, width:140 }), mk("lens", 360, 260, Math.PI / 2, { len:200, f:150 }), mk("wall", 720, 260, Math.PI / 2, { len:300 })],
  rainbow:() => [mk("white", 80, 330, -.4), mk("prism", 360, 250, 0, { len:150, n:1.5 }), mk("wall", 780, 260, Math.PI / 2, { len:480 })],
  periscope:() => [mk("laser", 80, 420, 0, { rays:3, spread:0, width:30 }), mk("mirror", 360, 420, Math.PI / 4 + Math.PI / 2, { len:90 }), mk("mirror", 360, 120, Math.PI / 4 + Math.PI / 2, { len:90 }), mk("wall", 720, 120, Math.PI / 2, { len:200 })],
  tir:() => [mk("laser", 90, 200, .35, { rays:1, spread:0 }), mk("block", 420, 300, 0, { len:520, h:120, n:1.6 })],
  telescope:() => [mk("laser", 70, 260, 0, { rays:7, spread:0, width:120 }), mk("lens", 260, 260, Math.PI / 2, { len:180, f:220 }), mk("lens", 560, 260, Math.PI / 2, { len:120, f:80 }), mk("wall", 780, 260, Math.PI / 2, { len:300 })]
};
const cv = $("#cv"), g = cv.getContext("2d"); let W = 0, H = 0, sx = 1;
function size(){ const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; sx = Math.min(W / 840, H / 520); g.setTransform(d * sx, 0, 0, d * sx, 0, 0); draw(); }
/* geometry: each optical object exposes segments [ax,ay,bx,by,kind,obj] */
function segs(o){
  const c = Math.cos(o.a), s = Math.sin(o.a), L = o.len / 2, P = (u, v) => [o.x + u * c - v * s, o.y + u * s + v * c];
  if (["mirror", "lens", "dlens", "wall"].includes(o.k)) { const a = P(-L, 0), b = P(L, 0); return [[...a, ...b, o.k, o]]; }
  let pts;
  if (o.k === "prism") pts = [P(0, -L * .9), P(L, L * .6), P(-L, L * .6)];
  else if (o.k === "block") { const h = (o.h || 80) / 2; pts = [P(-L, -h), P(L, -h), P(L, h), P(-L, h)]; }
  else return [];
  return pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return [...p, ...q, "glass", o]; });
}
function inside(o, x, y){ const ss = segs(o).filter(s => s[4] === "glass"); if (!ss.length) return false; let c = false; for (const [ax, ay, bx, by] of ss) if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) c = !c; return c; }
function trace(x, y, dx, dy, wl, col, depth, out, inGlass){
  if (depth > 40) return;
  let best = null, bt = 4000;
  for (const o of O) for (const s of segs(o)) { const [ax, ay, bx, by] = s, ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
    const tt = ((ax - x) * ey - (ay - y) * ex) / den, u = ((ax - x) * dy - (ay - y) * dx) / den; if (tt > 1e-3 && u >= 0 && u <= 1 && tt < bt) { bt = tt; best = { s, u }; } }
  const hx = x + dx * bt, hy = y + dy * bt; out.push([x, y, hx, hy, col]);
  if (!best) return;
  const [ax, ay, bx, by, kind, o] = best.s, ex = bx - ax, ey = by - ay, el = Math.hypot(ex, ey); let nx = -ey / el, ny = ex / el;
  if (kind === "wall") return;
  if (kind === "mirror") { const d = dx * nx + dy * ny; return trace(hx, hy, dx - 2 * d * nx, dy - 2 * d * ny, wl, col, depth + 1, out, inGlass); }
  if (kind === "lens" || kind === "dlens") { // thin-lens: deflect by h/f along the lens axis
    const h = (best.u - .5) * o.len, side = Math.sign(dx * nx + dy * ny) || 1, ax2 = nx * side, ay2 = ny * side, tx = ex / el, ty = ey / el;
    let ta = dx * tx + dy * ty, na = dx * ax2 + dy * ay2, slope = ta / na - (kind === "lens" ? 1 : -1) * h / o.f; const len = Math.hypot(1, slope);
    return trace(hx, hy, (ax2 + slope * tx) / len, (ay2 + slope * ty) / len, wl, col, depth + 1, out, inGlass); }
  // glass boundary: Snell + total internal reflection
  const n = nAt(o.n, wl || 589); let cosi = -(dx * nx + dy * ny); let n1 = 1, n2 = n;
  if (cosi < 0) { nx = -nx; ny = -ny; cosi = -cosi; } if (inGlass === o.id) { n1 = n; n2 = 1; }
  const eta = n1 / n2, k = 1 - eta * eta * (1 - cosi * cosi);
  if (k < 0) return trace(hx, hy, dx + 2 * cosi * nx, dy + 2 * cosi * ny, wl, col, depth + 1, out, inGlass);
  const tx2 = eta * dx + (eta * cosi - Math.sqrt(k)) * nx, ty2 = eta * dy + (eta * cosi - Math.sqrt(k)) * ny, tl = Math.hypot(tx2, ty2);
  trace(hx, hy, tx2 / tl, ty2 / tl, wl, col, depth + 1, out, inGlass === o.id ? null : o.id);
}
function rays(){
  const out = [];
  for (const o of O) { if (!["laser", "white", "fan"].includes(o.k)) continue;
    const n = Math.max(1, o.rays), c = Math.cos(o.a), s = Math.sin(o.a);
    for (let i = 0; i < n; i++) {
      let ox = o.x, oy = o.y, a = o.a;
      if (o.k === "fan") a = o.a + (n === 1 ? 0 : (i / n) * o.spread * Math.PI / 180);
      else if (o.width && n > 1) { const off = (i / (n - 1) - .5) * o.width; ox -= s * off; oy += c * off; }
      else if (n > 1) a = o.a + (i / (n - 1) - .5) * o.spread * Math.PI / 180;
      const dx = Math.cos(a), dy = Math.sin(a), start = inside0(ox, oy);
      if (o.k === "white") SPECTRUM.forEach(([wl, col]) => trace(ox, oy, dx, dy, wl, col + "cc", 0, out, start));
      else trace(ox, oy, dx, dy, 589, o.k === "fan" ? "#ffe08a" : "#ff4b4b", 0, out, start); } }
  return out;
}
function inside0(x, y){ for (const o of O) if (inside(o, x, y)) return o.id; return null; }
function draw(){
  g.fillStyle = "#04060c"; g.fillRect(0, 0, W / sx + 2, H / sx + 2); g.strokeStyle = "#ffffff08"; for (let x = 0; x < 840; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 520); g.stroke(); } for (let y = 0; y < 520; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(840, y); g.stroke(); }
  g.globalCompositeOperation = "lighter"; g.lineWidth = 1.6; for (const [x1, y1, x2, y2, col] of rays()) { g.strokeStyle = col; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); } g.globalCompositeOperation = "source-over";
  for (const o of O) {
    const ss = segs(o), isSel = o === sel;
    if (["prism", "block"].includes(o.k)) { g.fillStyle = "#7cc8ff22"; g.strokeStyle = isSel ? "#fff" : "#7cc8ff"; g.lineWidth = 1.5; g.beginPath(); ss.forEach(([ax, ay], i) => i ? g.lineTo(ax, ay) : g.moveTo(ax, ay)); g.closePath(); g.fill(); g.stroke(); }
    else if (ss.length) { const [ax, ay, bx, by] = ss[0]; g.lineWidth = o.k === "mirror" ? 5 : o.k === "wall" ? 6 : 4; g.strokeStyle = o.k === "mirror" ? "#d7e2f5" : o.k === "wall" ? "#5b4636" : "#7cc8ffaa"; if (isSel) g.strokeStyle = "#fff"; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      if (o.k === "lens" || o.k === "dlens") { const c = Math.cos(o.a), s = Math.sin(o.a), nx = -s, ny = c, d = o.k === "lens" ? 1 : -1; [[ax, ay, 1], [bx, by, -1]].forEach(([px, py, sg]) => { g.beginPath(); g.moveTo(px + c * 10 * sg * d + nx * 6, py + s * 10 * sg * d + ny * 6); g.lineTo(px, py); g.lineTo(px + c * 10 * sg * d - nx * 6, py + s * 10 * sg * d - ny * 6); g.stroke(); });
        const fx1 = o.x + -Math.sin(o.a) * o.f, fy1 = o.y + Math.cos(o.a) * o.f, fx2 = o.x + Math.sin(o.a) * o.f, fy2 = o.y - Math.cos(o.a) * o.f; g.fillStyle = "#ffb35a"; [[fx1, fy1], [fx2, fy2]].forEach(([px, py]) => { g.beginPath(); g.arc(px, py, 3, 0, 7); g.fill(); }); } }
    else { g.save(); g.translate(o.x, o.y); g.rotate(o.a); g.fillStyle = isSel ? "#fff" : o.k === "white" ? "#f5f5f5" : o.k === "fan" ? "#ffe08a" : "#ff4b4b"; g.fillRect(-22, -8, 24, 16); g.fillStyle = "#222"; g.fillRect(-26, -6, 6, 12); g.restore(); }
  }
}
function hit(x, y){ let best = null, bd = 18; for (const o of O) { if (inside(o, x, y)) return o; let d; const ss = segs(o); if (!ss.length) d = Math.hypot(x - o.x, y - o.y); else d = Math.min(...ss.map(([ax, ay, bx, by]) => { const ex = bx - ax, ey = by - ay, u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey))); return Math.hypot(x - ax - u * ex, y - ay - u * ey); })); if (d < bd) { bd = d; best = o; } } return best; }
let drag = null;
const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / sx, (e.clientY - r.top) / sx]; };
cv.addEventListener("pointerdown", e => { const [x, y] = pt(e); sel = hit(x, y); if (sel) { drag = { dx:x - sel.x, dy:y - sel.y, aim:["laser", "white", "fan"].includes(sel.k) && e.shiftKey }; cv.setPointerCapture(e.pointerId); } side(); draw(); });
cv.addEventListener("pointermove", e => { if (!drag || !sel) return; const [x, y] = pt(e); if (drag.aim) sel.a = Math.atan2(y - sel.y, x - sel.x); else { sel.x = Math.max(10, Math.min(830, x - drag.dx)); sel.y = Math.max(10, Math.min(510, y - drag.dy)); } draw(); });
addEventListener("pointerup", () => { drag = null; save(); });
cv.addEventListener("wheel", e => { if (!sel) return; e.preventDefault(); sel.a += (e.deltaY > 0 ? 1 : -1) * Math.PI / 90; side(); draw(); save(); }, { passive:false });
function side(){
  const el = $("#side"); $("#del").disabled = !sel;
  if (!sel) { el.innerHTML = `<p class="muted small">${E(t("none"))}</p>`; return; }
  const sl = (k, l, min, max, step, v, fmt) => `<label>${E(l)} <output>${fmt(v)}</output><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
  let h = `<b>${E(t("sel", { k:t("kinds")[sel.k] }))}</b>` + sl("a", t("angle"), -180, 180, 1, Math.round(sel.a * 180 / Math.PI), v => v + "°");
  if (["lens", "dlens"].includes(sel.k)) h += sl("f", t("f"), 30, 400, 5, sel.f, v => v);
  if (["prism", "block"].includes(sel.k)) h += sl("n", t("n"), 1, 2.4, .01, sel.n, v => (+v).toFixed(2));
  if (!["laser", "white", "fan"].includes(sel.k)) h += sl("len", t("len"), 30, 500, 5, sel.len, v => v);
  if (["laser", "fan"].includes(sel.k)) h += sl("rays", t("rays"), 1, 40, 1, sel.rays, v => v) + sl("spread", t("spread"), 0, 360, 1, sel.spread, v => v + "°");
  el.innerHTML = h;
  el.querySelectorAll("input").forEach(i => i.oninput = () => { const v = +i.value; if (i.dataset.k === "a") sel.a = v * Math.PI / 180; else sel[i.dataset.k] = v; i.previousElementSibling.textContent = i.dataset.k === "a" || i.dataset.k === "spread" ? v + "°" : i.dataset.k === "n" ? v.toFixed(2) : v; if (i.dataset.k === "spread" || i.dataset.k === "rays") sel.width = 0; draw(); save(); });
}
$("#del").onclick = () => { O = O.filter(o => o !== sel); sel = null; side(); draw(); save(); };
$("#preset").onchange = () => { const p = $("#preset").value; if (!p) return; id = 1; O = PRE[p](); sel = null; $("#preset").value = ""; side(); draw(); save(); };
$("#add").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const o = mk(b.dataset.k, 420, 260, ["mirror", "lens", "dlens", "wall"].includes(b.dataset.k) ? Math.PI / 2 : 0); if (o.k === "block") o.h = 80; O.push(o); sel = o; side(); draw(); save(); });
function save(){ KIT.store.set("optics", O); }
function ui(){ $("#preset").innerHTML = Object.entries(t("presets")).map(([k, v]) => `<option value="${k}">${E(v)}</option>`).join(""); $("#add").innerHTML = Object.entries(t("kinds")).map(([k, v]) => `<button type="button" data-k="${k}">${E(v)}</button>`).join(""); side(); }
const saved = KIT.store.get("optics", null); O = Array.isArray(saved) && saved.length ? saved : PRE.rainbow(); id = Math.max(0, ...O.map(o => o.id || 0)) + 1;
addEventListener("resize", size);
KIT.i18n(D, ui);
size();
