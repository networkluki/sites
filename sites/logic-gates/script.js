const $ = s => document.querySelector(s), E = KIT.esc, NS = "http://www.w3.org/2000/svg";
const T = {
  IN:{ i:0, o:1, f:(_, g) => [g.v ? 1 : 0] }, CLK:{ i:0, o:1, f:() => [Math.floor(performance.now() / 700) % 2] },
  OUT:{ i:1, o:0, f:() => [] },
  AND:{ i:2, o:1, f:([a, b]) => [a & b] }, OR:{ i:2, o:1, f:([a, b]) => [a | b] }, NOT:{ i:1, o:1, f:([a]) => [a ? 0 : 1] },
  NAND:{ i:2, o:1, f:([a, b]) => [(a & b) ? 0 : 1] }, NOR:{ i:2, o:1, f:([a, b]) => [(a | b) ? 0 : 1] }, XOR:{ i:2, o:1, f:([a, b]) => [a ^ b] }, XNOR:{ i:2, o:1, f:([a, b]) => [(a ^ b) ? 0 : 1] }
};
const D = {
  sv:{title:"Logikgrindar",h:"Logikgrindar",back:"← Alla sidor",clear:"🗑 Rensa",del:"Ta bort vald",ttH:"Sanningstabell",gatesH:"Grindarna",
    help:"Klicka på en grind i paletten för att lägga till den. Dra grindar för att flytta. Koppla genom att klicka på en utgång (höger) och sedan en ingång (vänster). Klicka på en brytare för att slå på/av. Klicka på en ledning för att ta bort den.",
    presets:{"":"Exempel …",half:"Halvadderare",full:"Heladderare",sr:"SR-latch (minne)",xnand:"XOR av bara NAND",blink:"Klocka + NOT"},
    noTT:"Lägg till minst en brytare (IN) och en lampa (OUT).",tooMany:"Sanningstabellen visas för upp till 5 brytare.",latch:"Kretsen har återkoppling (minne) – tabellen visar läget efter att varje kombination satts.",
    desc:{AND:"1 bara om båda ingångarna är 1",OR:"1 om minst en ingång är 1",NOT:"Vänder på signalen",NAND:"NOT AND – universell grind",NOR:"NOT OR – också universell",XOR:"1 om ingångarna är olika",XNOR:"1 om ingångarna är lika",IN:"Brytare – klicka för att slå på/av",OUT:"Lampa – lyser vid 1",CLK:"Klocka – växlar 0/1 av sig själv"}},
  en:{title:"Logic gates",h:"Logic gates",back:"← All sites",clear:"🗑 Clear",del:"Delete selected",ttH:"Truth table",gatesH:"The gates",
    help:"Click a gate in the palette to add it. Drag gates to move them. Wire by clicking an output (right) and then an input (left). Click a switch to toggle it. Click a wire to delete it.",
    presets:{"":"Examples …",half:"Half adder",full:"Full adder",sr:"SR latch (memory)",xnand:"XOR from NAND only",blink:"Clock + NOT"},
    noTT:"Add at least one switch (IN) and one lamp (OUT).",tooMany:"The truth table is shown for up to 5 switches.",latch:"The circuit has feedback (memory) – the table shows the state after each combination is set.",
    desc:{AND:"1 only if both inputs are 1",OR:"1 if at least one input is 1",NOT:"Inverts the signal",NAND:"NOT AND – universal gate",NOR:"NOT OR – also universal",XOR:"1 if the inputs differ",XNOR:"1 if the inputs are equal",IN:"Switch – click to toggle",OUT:"Lamp – lights at 1",CLK:"Clock – toggles 0/1 by itself"}}
};
const t = (k, v) => KIT.t(k, v);
let gates = [], wires = [], nid = 1, sel = null, pend = null;
const GW = 80, GH = 56;
const gH = g => Math.max(GH, (T[g.t].i || 1) * 28 + 12);
const inPos = (g, k) => [g.x, g.y + gH(g) * (k + 1) / (T[g.t].i + 1)];
const outPos = g => [g.x + GW, g.y + gH(g) / 2];
function add(type, x, y, label){ const g = { id:nid++, t:type, x:x ?? 120 + Math.random() * 600, y:y ?? 60 + Math.random() * 400, v:0, out:[0], label }; gates.push(g); return g; }
function wire(a, b, k){ wires = wires.filter(w => !(w.to === b.id && w.k === k)); wires.push({ from:a.id, to:b.id, k }); }
function sim(){
  // iterate to settle (handles feedback loops like latches)
  for (let it = 0; it < 20; it++) { let ch = false; for (const g of gates) { const ins = Array.from({ length:T[g.t].i }, (_, k) => { const w = wires.find(w => w.to === g.id && w.k === k); const s = w && gates.find(x => x.id === w.from); return s ? s.out[0] : 0; }); g.ins = ins; const o = T[g.t].f(ins, g); if (o.length && o[0] !== g.out[0]) { g.out = o; ch = true; } } if (!ch) break; }
}
const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
function draw(){
  sim();
  const W = $("#wires"), G = $("#gates"); W.innerHTML = ""; G.innerHTML = "";
  for (const w of wires) { const a = gates.find(g => g.id === w.from), b = gates.find(g => g.id === w.to); if (!a || !b) continue; const [x1, y1] = outPos(a), [x2, y2] = inPos(b, w.k), dx = Math.max(40, Math.abs(x2 - x1) / 2); const p = el("path", { d:`M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`, class:"wire" + (a.out[0] ? " on" : "") }, W); p.onclick = () => { wires = wires.filter(x => x !== w); save(); draw(); }; }
  for (const g of gates) {
    const h = gH(g), grp = el("g", { class:"g" + (sel === g ? " sel" : ""), transform:`translate(${g.x} ${g.y})` }, G); grp.dataset.id = g.id;
    el("rect", { width:GW, height:h, rx:10 }, grp);
    if (g.t === "IN") { const s = el("rect", { x:22, y:h / 2 - 12, width:36, height:24, rx:12, class:"sw" + (g.v ? " on" : "") }, grp); s.dataset.sw = 1; el("circle", { cx:g.v ? 46 : 34, cy:h / 2, r:8, fill:"#e8edf7", "pointer-events":"none" }, grp); }
    else if (g.t === "OUT") el("circle", { cx:GW / 2, cy:h / 2, r:16, class:"lamp" + (g.ins && g.ins[0] ? " on" : "") }, grp);
    else { const tx = el("text", { x:GW / 2, y:h / 2 + 5 }, grp); tx.textContent = g.t === "CLK" ? "⏱" : g.t; }
    if (g.label) { const l = el("text", { x:GW / 2, y:-6, style:"font-size:12px;fill:#8c99b3" }, grp); l.textContent = g.label; }
    for (let k = 0; k < T[g.t].i; k++) { const [x, y] = inPos(g, k); const c = el("circle", { cx:x - g.x, cy:y - g.y, r:7, class:"port" + (g.ins && g.ins[k] ? " on" : "") }, grp); c.dataset.in = k; }
    if (T[g.t].o) { const [x, y] = outPos(g); const c = el("circle", { cx:x - g.x, cy:y - g.y, r:7, class:"port" + (g.out[0] ? " on" : "") + (pend === g ? " pend" : "") }, grp); c.dataset.out = 1; }
  }
  $("#del").disabled = !sel;
  table();
}
function svgPt(e){ const s = $("#svg"), p = s.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(s.getScreenCTM().inverse()); }
let drag = null;
$("#svg").addEventListener("pointerdown", e => {
  const grp = e.target.closest(".g"); if (!grp) { sel = null; pend = null; $("#temp").setAttribute("d", ""); draw(); return; }
  const g = gates.find(x => x.id === +grp.dataset.id), d = e.target.dataset;
  if (d.out) { pend = pend === g ? null : g; draw(); return; }
  if (d.in != null) { if (pend && pend !== g) { wire(pend, g, +d.in); pend = null; $("#temp").setAttribute("d", ""); save(); draw(); } else { wires = wires.filter(w => !(w.to === g.id && w.k === +d.in)); save(); draw(); } return; }
  const p = svgPt(e); drag = { g, dx:p.x - g.x, dy:p.y - g.y, moved:false, sw:!!d.sw }; sel = g; $("#svg").setPointerCapture(e.pointerId); draw();
});
$("#svg").addEventListener("pointermove", e => {
  const p = svgPt(e);
  if (pend) { const [x1, y1] = outPos(pend); $("#temp").setAttribute("d", `M${x1} ${y1} L${p.x} ${p.y}`); }
  if (!drag) return; const nx = Math.round((p.x - drag.dx) / 10) * 10, ny = Math.round((p.y - drag.dy) / 10) * 10;
  if (Math.abs(nx - drag.g.x) + Math.abs(ny - drag.g.y) > 0) { drag.moved = true; drag.g.x = Math.max(0, Math.min(1000 - GW, nx)); drag.g.y = Math.max(10, Math.min(560 - gH(drag.g), ny)); draw(); }
});
$("#svg").addEventListener("pointerup", () => { if (drag) { if (!drag.moved && drag.g.t === "IN") { drag.g.v ^= 1; } save(); draw(); } drag = null; });
function delSel(){ if (!sel) return; wires = wires.filter(w => w.from !== sel.id && w.to !== sel.id); gates = gates.filter(g => g !== sel); sel = null; save(); draw(); }
$("#del").addEventListener("click", delSel);
addEventListener("keydown", e => { if ((e.key === "Delete" || e.key === "Backspace") && sel && !e.target.matches("input,select,textarea")) { e.preventDefault(); delSel(); } if (e.key === "Escape") { pend = null; $("#temp").setAttribute("d", ""); draw(); } });
$("#palette").innerHTML = Object.keys(T).map(k => `<button type="button" data-t2="${k}">${k === "CLK" ? "⏱ CLK" : k === "IN" ? "⏻ IN" : k === "OUT" ? "💡 OUT" : k}</button>`).join("");
$("#palette").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const n = b.dataset.t2; sel = add(n, n === "IN" || n === "CLK" ? 40 : n === "OUT" ? 860 : null, null, n === "IN" ? String.fromCharCode(65 + gates.filter(g => g.t === "IN").length) : n === "OUT" ? "Q" + gates.filter(g => g.t === "OUT").length : undefined); save(); draw(); });
$("#clear").addEventListener("click", () => { gates = []; wires = []; sel = pend = null; save(); draw(); });

function table(){
  const ins = gates.filter(g => g.t === "IN"), outs = gates.filter(g => g.t === "OUT"), box = $("#tt");
  if (!ins.length || !outs.length) { box.innerHTML = `<p class="muted">${E(t("noTT"))}</p>`; return; }
  if (ins.length > 5) { box.innerHTML = `<p class="muted">${E(t("tooMany"))}</p>`; return; }
  const saved = ins.map(g => g.v), state = gates.map(g => g.out), cur = saved.reduce((a, v, i) => a | (v << (ins.length - 1 - i)), 0);
  const fb = hasLoop();
  let h = `<table class="tbl"><tr>${ins.map(g => `<th>${E(g.label || "IN")}</th>`).join("")}<th>→</th>${outs.map(g => `<th>${E(g.label || "OUT")}</th>`).join("")}</tr>`;
  for (let m = 0; m < 1 << ins.length; m++) { ins.forEach((g, i) => g.v = (m >> (ins.length - 1 - i)) & 1); sim(); h += `<tr style="${m === cur ? "background:#5ab0ff22" : ""}">${ins.map(g => `<td class="${g.v ? "one" : ""}">${g.v}</td>`).join("")}<td></td>${outs.map(g => { const v = g.ins ? g.ins[0] : 0; return `<td class="${v ? "one" : ""}">${v}</td>`; }).join("")}</tr>`; }
  h += "</table>" + (fb ? `<p class="muted small">${E(t("latch"))}</p>` : "");
  ins.forEach((g, i) => g.v = saved[i]); gates.forEach((g, i) => g.out = state[i]); sim();
  box.innerHTML = h;
}
function hasLoop(){ const adj = {}; wires.forEach(w => (adj[w.from] = adj[w.from] || []).push(w.to)); const st = {}; const dfs = n => { st[n] = 1; for (const m of adj[n] || []) { if (st[m] === 1) return true; if (!st[m] && dfs(m)) return true; } st[n] = 2; return false; }; return gates.some(g => !st[g.id] && dfs(g.id)); }
const PRE = {
  half(){ const a = add("IN", 40, 120, "A"), b = add("IN", 40, 300, "B"), x = add("XOR", 380, 110), n = add("AND", 380, 300), s = add("OUT", 760, 110, "Sum"), c = add("OUT", 760, 300, "Carry"); wire(a, x, 0); wire(b, x, 1); wire(a, n, 0); wire(b, n, 1); wire(x, s, 0); wire(n, c, 0); },
  full(){ const a = add("IN", 30, 80, "A"), b = add("IN", 30, 220, "B"), ci = add("IN", 30, 400, "Cin"), x1 = add("XOR", 220, 100), x2 = add("XOR", 480, 160), a1 = add("AND", 480, 300), a2 = add("AND", 220, 300), o = add("OR", 680, 340), s = add("OUT", 880, 160, "Sum"), co = add("OUT", 880, 340, "Cout");
    wire(a, x1, 0); wire(b, x1, 1); wire(x1, x2, 0); wire(ci, x2, 1); wire(x1, a1, 0); wire(ci, a1, 1); wire(a, a2, 0); wire(b, a2, 1); wire(a1, o, 0); wire(a2, o, 1); wire(x2, s, 0); wire(o, co, 0); },
  sr(){ const s = add("IN", 40, 110, "S"), r = add("IN", 40, 350, "R"), n1 = add("NOR", 420, 110), n2 = add("NOR", 420, 340), q = add("OUT", 780, 110, "Q"), nq = add("OUT", 780, 340, "Q̅"); wire(r, n1, 0); wire(n2, n1, 1); wire(s, n2, 1); wire(n1, n2, 0); wire(n1, q, 0); wire(n2, nq, 0); },
  xnand(){ const a = add("IN", 30, 110, "A"), b = add("IN", 30, 350, "B"), n1 = add("NAND", 230, 220), n2 = add("NAND", 460, 100), n3 = add("NAND", 460, 340), n4 = add("NAND", 680, 220), o = add("OUT", 880, 220, "A⊕B"); wire(a, n1, 0); wire(b, n1, 1); wire(a, n2, 0); wire(n1, n2, 1); wire(n1, n3, 0); wire(b, n3, 1); wire(n2, n4, 0); wire(n3, n4, 1); wire(n4, o, 0); },
  blink(){ const c = add("CLK", 60, 220, "CLK"), n = add("NOT", 400, 330), o1 = add("OUT", 760, 120, "Q"), o2 = add("OUT", 760, 330, "Q̅"); wire(c, o1, 0); wire(c, n, 0); wire(n, o2, 0); }
};
$("#preset").addEventListener("change", () => { const p = $("#preset").value; if (!p) return; gates = []; wires = []; nid = 1; sel = pend = null; PRE[p](); $("#preset").value = ""; save(); draw(); });
function save(){ KIT.store.set("lg-circuit", { gates:gates.map(({ id, t:tt, x, y, v, label }) => ({ id, t:tt, x, y, v, label })), wires }); }
function load(){ const c = KIT.store.get("lg-circuit", null); if (c && c.gates && c.gates.length) { gates = c.gates.filter(g => T[g.t]).map(g => ({ ...g, out:[0] })); wires = c.wires || []; nid = Math.max(0, ...gates.map(g => g.id)) + 1; } else PRE.half(); }
function ui(){
  $("#preset").innerHTML = Object.entries(t("presets")).map(([k, v]) => `<option value="${k}">${E(v)}</option>`).join("");
  $("#ref").innerHTML = Object.keys(T).map(k => `<tr><td>${k}</td><td>${E(t("desc")[k])}</td></tr>`).join("");
  draw();
}
load();
KIT.i18n(D, ui);
setInterval(() => { if (gates.some(g => g.t === "CLK") && !drag) draw(); }, 350);
