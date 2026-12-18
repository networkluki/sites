"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], t = KIT.t, esc = KIT.esc;
const T = {
 sv:{fromA: "Från dator", title:"Nätverkslabbet",back:"← Alla sidor",h:"Nätverkslabbet",pc:"Dator",sw:"Switch",rt:"Router",link:"Koppla ihop",del:"Ta bort",preset:"Exempel",props:"Egenskaper",toP:"IP-adress",
  p1:"Ett lokalt nät",p2:"Två nät + router",p3:"Felsök: fel gateway",p4:"Tomt",
  hintIdle:"Dra enheter för att flytta dem. Klicka på en enhet eller kabel för att ändra den.",hintLink:"Klicka på två enheter för att koppla ihop dem.",
  noSel:"Välj en enhet eller kabel.",name:"Namn",ip:"IP-adress",mask:"Nätmask (prefix)",gw:"Standardgateway",ifc:"Port mot {n}",swInfo:"En switch skickar vidare trafik inom samma lokala nät. Den har ingen IP-adress.",linkInfo:"Kabel mellan {a} och {b}.",
  bad:"Ogiltig IP-adress",start:"Ping från {a} till {b} …",ok:"✅ Svar från {b}! Vägen: {p}",fNoTarget:"❌ Ingen enhet har adressen {b}.",fSame:"❌ {b} ligger i samma nät men nås inte – saknas en kabel?",fGw:"❌ {b} ligger i ett annat nät och {a} har ingen fungerande gateway.",fGw2:"❌ Gatewayen {g} finns inte i {a}s lokala nät.",fRoute:"❌ Routern har ingen port i {b}s nät.",fRouteL2:"❌ Routern når inte {b} – saknas en kabel?",fBack:"❌ Paketet kom fram, men svaret hittar inte tillbaka: {b} har fel eller ingen gateway.",fSelf:"✅ Svar från dig själv (loopback).",
  help:"<b>Tips</b><ul><li>Datorer i <b>samma nät</b> (t.ex. 192.168.1.x/24) når varandra via en switch.</li><li>För att nå ett <b>annat nät</b> behövs en router, och datorn måste ha routerns IP som <b>gateway</b>.</li><li>Svaret behöver också en väg tillbaka – kolla mottagarens gateway.</li></ul>"},
 en:{fromA: "From computer", title:"Network Lab",back:"← All sites",h:"Network Lab",pc:"Computer",sw:"Switch",rt:"Router",link:"Connect",del:"Delete",preset:"Example",props:"Properties",toP:"IP address",
  p1:"One local network",p2:"Two networks + router",p3:"Troubleshoot: wrong gateway",p4:"Empty",
  hintIdle:"Drag devices to move them. Click a device or cable to edit it.",hintLink:"Click two devices to connect them.",
  noSel:"Select a device or cable.",name:"Name",ip:"IP address",mask:"Netmask (prefix)",gw:"Default gateway",ifc:"Port towards {n}",swInfo:"A switch forwards traffic within the same local network. It has no IP address.",linkInfo:"Cable between {a} and {b}.",
  bad:"Invalid IP address",start:"Ping from {a} to {b} …",ok:"✅ Reply from {b}! Path: {p}",fNoTarget:"❌ No device has the address {b}.",fSame:"❌ {b} is in the same network but can't be reached – missing a cable?",fGw:"❌ {b} is in another network and {a} has no working gateway.",fGw2:"❌ The gateway {g} isn't in {a}'s local network.",fRoute:"❌ The router has no port in {b}'s network.",fRouteL2:"❌ The router can't reach {b} – missing a cable?",fBack:"❌ The packet arrived, but the reply can't get back: {b} has a wrong or missing gateway.",fSelf:"✅ Reply from yourself (loopback).",
  help:"<b>Tips</b><ul><li>Computers in the <b>same network</b> (e.g. 192.168.1.x/24) reach each other through a switch.</li><li>To reach <b>another network</b> you need a router, and the computer must use the router's IP as its <b>gateway</b>.</li><li>The reply needs a way back too – check the receiver's gateway.</li></ul>"}};
/* ---- model ---- */
let D = [], L = [], seq = 1, sel = null, linkMode = false, linkFirst = null;
const ICON = { pc: "🖥️", sw: "🔀", rt: "📡" };
const ip2n = s => { const m = String(s).trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/); if (!m) return null; const p = m.slice(1).map(Number); if (p.some(x => x > 255)) return null; return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]; };
const sameNet = (a, b, pre) => { const A = ip2n(a), B = ip2n(b); if (A == null || B == null) return false; const m = pre === 0 ? 0 : (0xffffffff << (32 - pre)) >>> 0; return ((A & m) >>> 0) === ((B & m) >>> 0); };
function add(type, x, y, props = {}){ const n = { id: "d" + seq++, type, x, y, name: props.name || (type === "pc" ? "PC" : type === "sw" ? "SW" : "R") + (D.filter(d => d.type === type).length + 1), ip: props.ip || "", pre: props.pre ?? 24, gw: props.gw || "", ifs: {} }; D.push(n); return n; }
function connect(a, b, ipA, ipB){ if (a === b || L.some(l => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id))) return; const l = { id: "l" + seq++, a: a.id, b: b.id }; L.push(l); if (a.type === "rt") a.ifs[l.id] = { ip: ipA || "", pre: 24 }; if (b.type === "rt") b.ifs[l.id] = { ip: ipB || "", pre: 24 }; return l; }
const dev = id => D.find(d => d.id === id), other = (l, id) => l.a === id ? l.b : l.a;
/* L2 domain from a device through a given link (or all links) passing only through switches */
function l2From(startId, viaLink){
  const seen = new Set(), out = []; const q = [];
  const links = viaLink ? [viaLink] : L.filter(l => l.a === startId || l.b === startId);
  links.forEach(l => q.push({ id: other(l, startId), link: l.id, path: [startId] }));
  while (q.length) { const { id, link, path } = q.shift(); const key = id + "|" + link; if (seen.has(key)) continue; seen.add(key); const d = dev(id); if (!d) continue; out.push({ d, link, path: [...path, id] });
    if (d.type === "sw") L.filter(l => (l.a === id || l.b === id) && l.id !== link).forEach(l => q.push({ id: other(l, id), link: l.id, path: [...path, id] })); }
  return out;
}
function ownerOf(ip){ for (const d of D) { if (d.type === "pc" && d.ip === ip) return { d }; if (d.type === "rt") for (const [lid, f] of Object.entries(d.ifs)) if (f.ip === ip) return { d, lid }; } return null; }
/* can src (pc or router-iface) reach device that owns ip within L2? returns path */
function l2Reach(fromId, viaLink, target){ const r = l2From(fromId, viaLink).find(x => x.d.id === target.d.id && (target.d.type !== "rt" || x.link === target.lid)); return r ? r.path : null; }
function ping(src, dstIp){
  const log = [t("start", { a: src.name, b: dstIp })];
  if (src.ip === dstIp) return { log: [...log, t("fSelf")], path: [src.id] };
  const tgt = ownerOf(dstIp); if (!tgt) return { log: [...log, t("fNoTarget", { b: dstIp })] };
  if (sameNet(src.ip, dstIp, src.pre)) { const p = l2Reach(src.id, null, tgt); return p ? { log: [...log, t("ok", { b: dstIp, p: p.map(i => dev(i).name).join(" → ") })], path: p } : { log: [...log, t("fSame", { b: dstIp })] }; }
  if (!src.gw || ip2n(src.gw) == null) return { log: [...log, t("fGw", { a: src.name, b: dstIp })] };
  const g = ownerOf(src.gw); if (!g || g.d.type !== "rt" || !sameNet(src.ip, src.gw, src.pre)) return { log: [...log, t("fGw2", { g: src.gw, a: src.name })] };
  const p1 = l2Reach(src.id, null, g); if (!p1) return { log: [...log, t("fGw2", { g: src.gw, a: src.name })] };
  const R = g.d; let out = null;
  for (const [lid, f] of Object.entries(R.ifs)) if (f.ip && sameNet(f.ip, dstIp, f.pre)) out = lid;
  if (!out) return { log: [...log, t("fRoute", { b: dstIp })], path: p1 };
  if (tgt.d.id === R.id) return { log: [...log, t("ok", { b: dstIp, p: p1.map(i => dev(i).name).join(" → ") })], path: p1 };
  const p2 = l2Reach(R.id, L.find(l => l.id === out), tgt); if (!p2) return { log: [...log, t("fRouteL2", { b: dstIp })], path: p1 };
  if (tgt.d.type === "pc") { const bg = tgt.d.gw, bo = ownerOf(bg); if (!bg || !bo || bo.d.id !== R.id || !sameNet(tgt.d.ip, bg, tgt.d.pre)) return { log: [...log, t("fBack", { b: dstIp })], path: [...p1, ...p2.slice(1)] }; }
  const path = [...p1, ...p2.slice(1)]; return { log: [...log, t("ok", { b: dstIp, p: path.map(i => dev(i).name).join(" → ") })], path };
}
/* ---- presets ---- */
function preset(k){
  D = []; L = []; seq = 1; sel = null; $("#log").innerHTML = "";
  if (k === "p1") { const s = add("sw", 330, 200), a = add("pc", 140, 90, { ip: "192.168.1.10" }), b = add("pc", 140, 320, { ip: "192.168.1.11" }), c = add("pc", 520, 200, { ip: "192.168.1.12" }); [a, b, c].forEach(x => connect(x, s)); }
  if (k === "p2" || k === "p3") { const s1 = add("sw", 180, 230), s2 = add("sw", 560, 230), r = add("rt", 370, 110), a = add("pc", 70, 380, { ip: "192.168.1.10", gw: "192.168.1.1" }), b = add("pc", 270, 400, { ip: "192.168.1.11", gw: "192.168.1.1" }), c = add("pc", 660, 390, { ip: "10.0.0.20", gw: k === "p3" ? "10.0.0.99" : "10.0.0.1" });
    connect(a, s1); connect(b, s1); connect(c, s2); connect(r, s1, "192.168.1.1"); connect(r, s2, "10.0.0.1"); $("#to").value = "10.0.0.20"; }
  const vw = svg.viewBox.baseVal.width || 720, k2 = Math.min(1, (vw - 40) / 720); D.forEach(d => { d.x = 20 + d.x * k2; });
  render(); fillFrom(); props();
}
/* ---- view ---- */
const svg = $("#svg");
function render(){
  const pts = {}; D.forEach(d => pts[d.id] = d);
  let h = L.map(l => { const a = pts[l.a], b = pts[l.b]; if (!a || !b) return ""; const lab = [a, b].map(d => d.type === "rt" && d.ifs[l.id] && d.ifs[l.id].ip ? `<text class="lip" x="${d.x + (other(l, d.id) === b.id ? (b.x - a.x) : (a.x - b.x)) * .42}" y="${d.y + (other(l, d.id) === b.id ? (b.y - a.y) : (a.y - b.y)) * .42 - 6}">${esc(d.ifs[l.id].ip)}</text>` : "").join("");
    return `<line class="link${sel === l.id ? " sel" : ""}" data-l="${l.id}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/><line data-l="${l.id}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="transparent" stroke-width="16"/>${lab}`; }).join("");
  h += D.map(d => `<g class="node${sel === d.id || linkFirst === d.id ? " sel" : ""}" data-d="${d.id}" transform="translate(${d.x},${d.y})"><rect x="-30" y="-24" width="60" height="44" rx="10" fill="#162136" stroke="#2c3b58"/><text class="ic" y="8">${ICON[d.type]}</text><text y="36">${esc(d.name)}</text>${d.type === "pc" && d.ip ? `<text y="50" class="lip">${esc(d.ip)}/${d.pre}</text>` : ""}</g>`).join("");
  svg.innerHTML = h + '<circle id="dot" class="pathdot" r="7" cx="-50" cy="-50"/>';
  $("#hint").textContent = linkMode ? t("hintLink") : t("hintIdle");
  $("#linkBtn").classList.toggle("primary", linkMode);
}
function fillFrom(){ const v = $("#from").value; $("#from").innerHTML = D.filter(d => d.type === "pc").map(d => `<option value="${d.id}">${esc(d.name)} (${esc(d.ip || "–")})</option>`).join(""); if (v && dev(v)) $("#from").value = v; }
function props(){
  const box = $("#props"); const d = dev(sel), l = L.find(x => x.id === sel);
  if (l) { box.innerHTML = `<p>${t("linkInfo", { a: esc(dev(l.a).name), b: esc(dev(l.b).name) })}</p>`; return; }
  if (!d) { box.innerHTML = `<p class="muted">${t("noSel")}</p>`; return; }
  let h = `<label>${t("name")}<input data-f="name" value="${esc(d.name)}" maxlength="16"></label>`;
  if (d.type === "pc") h += `<label>${t("ip")}<input data-f="ip" value="${esc(d.ip)}" placeholder="192.168.1.10"></label><label>${t("mask")}<input data-f="pre" type="number" min="0" max="32" value="${d.pre}"></label><label>${t("gw")}<input data-f="gw" value="${esc(d.gw)}" placeholder="192.168.1.1"></label>`;
  if (d.type === "sw") h += `<p class="muted small">${t("swInfo")}</p>`;
  if (d.type === "rt") h += Object.entries(d.ifs).map(([lid, f]) => { const l2 = L.find(x => x.id === lid); return `<div class="ifc"><b class="small">${t("ifc", { n: esc(dev(other(l2, d.id)).name) })}</b><label>${t("ip")}<input data-if="${lid}" data-f="ip" value="${esc(f.ip)}"></label><label>${t("mask")}<input data-if="${lid}" data-f="pre" type="number" min="0" max="32" value="${f.pre}"></label></div>`; }).join("");
  box.innerHTML = h;
}
$("#props").addEventListener("input", e => { const d = dev(sel), el = e.target; if (!d || !el.dataset.f) return; const f = el.dataset.f; let v = f === "pre" ? Math.max(0, Math.min(32, +el.value || 0)) : el.value.trim().slice(0, 40);
  if ((f === "ip" || f === "gw") && v && ip2n(v) == null) { el.setCustomValidity(t("bad")); el.reportValidity(); return; } el.setCustomValidity("");
  if (el.dataset.if) d.ifs[el.dataset.if][f] = v; else d[f] = v; render(); fillFrom(); });
/* drag / select / link */
let drag = null;
function svgPt(e){ const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal; return [(e.clientX - r.left) * (vb.width / r.width), (e.clientY - r.top) * (vb.height / r.height)]; }
function fitView(){ const r = svg.getBoundingClientRect(); svg.setAttribute("viewBox", `0 0 ${Math.max(360, Math.round(r.width))} ${Math.round(r.height)}`); }
svg.addEventListener("pointerdown", e => { const g = e.target.closest("[data-d]"), ln = e.target.closest("[data-l]");
  if (g) { const id = g.dataset.d; if (linkMode) { if (!linkFirst) linkFirst = id; else { connect(dev(linkFirst), dev(id)); linkFirst = null; sel = id; props(); } render(); return; }
    sel = id; const [x, y] = svgPt(e), d = dev(id); drag = { id, dx: x - d.x, dy: y - d.y }; svg.setPointerCapture(e.pointerId); props(); render(); return; }
  if (ln) { sel = ln.dataset.l; props(); render(); return; } sel = null; linkFirst = null; props(); render(); });
svg.addEventListener("pointermove", e => { if (!drag) return; const [x, y] = svgPt(e), d = dev(drag.id), vb = svg.viewBox.baseVal; d.x = Math.max(32, Math.min(vb.width - 32, x - drag.dx)); d.y = Math.max(28, Math.min(vb.height - 56, y - drag.dy)); render(); });
svg.addEventListener("pointerup", () => drag = null);
$$("[data-add]").forEach(b => b.onclick = () => { const vb = svg.viewBox.baseVal, n = add(b.dataset.add, 60 + Math.random() * (vb.width - 120), 50 + Math.random() * (vb.height - 140)); sel = n.id; render(); fillFrom(); props(); });
$("#linkBtn").onclick = () => { linkMode = !linkMode; linkFirst = null; render(); };
$("#delBtn").onclick = () => { if (!sel) return; if (L.some(l => l.id === sel)) { L = L.filter(l => l.id !== sel); D.forEach(d => delete d.ifs[sel]); } else { L.filter(l => l.a === sel || l.b === sel).forEach(l => D.forEach(d => delete d.ifs[l.id])); L = L.filter(l => l.a !== sel && l.b !== sel); D = D.filter(d => d.id !== sel); } sel = null; render(); fillFrom(); props(); };
document.addEventListener("keydown", e => { if ((e.key === "Delete" || e.key === "Backspace") && sel && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) $("#delBtn").click(); });
$("#ping").onclick = () => { const src = dev($("#from").value), to = $("#to").value.trim(); if (!src) return; if (ip2n(to) == null) { $("#log").innerHTML = `<li>${t("bad")}</li>`; return; } const r = ping(src, to); $("#log").innerHTML = r.log.map(x => `<li>${esc(x)}</li>`).join(""); animate(r.path || []); };
let anim = null;
function animate(path){ cancelAnimationFrame(anim); if (path.length < 2) return; const pts = path.map(id => dev(id)); let k = 0;
  const step = () => { const dot = $("#dot"); if (!dot) return; const i = Math.floor(k), u = k - i; if (i >= pts.length - 1) { dot.setAttribute("cx", -50); return; } dot.setAttribute("cx", pts[i].x + (pts[i + 1].x - pts[i].x) * u); dot.setAttribute("cy", pts[i].y + (pts[i + 1].y - pts[i].y) * u); k += .03; anim = requestAnimationFrame(step); }; step(); }
$("#preset").onchange = e => preset(e.target.value);
addEventListener("resize", () => { fitView(); render(); });
fitView();
KIT.i18n(T, () => { const v = $("#preset").value || "p2"; $("#preset").innerHTML = ["p1","p2","p3","p4"].map(k => `<option value="${k}">${t(k)}</option>`).join(""); $("#preset").value = v; render(); props(); });
preset("p2");
