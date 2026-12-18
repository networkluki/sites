"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const T = {
 sv:{back:"← Alla sidor",live:"Live",tOv:"Översikt",tDev:"Enheter",tPol:"Policyer",tAlr:"Larm",tAud:"Granskningslogg",topo:"Topologi",topoHint:"Klicka på en nod för detaljer.",traffic:"Trafik (Gbit/s)",in:"In",out:"Ut",search:"Sök…",all:"Alla",name:"Namn",role:"Roll",ver:"Version",add:"Lägg till",action:"Åtgärd",hits:"Träffar",push:"Skicka konfiguration till alla enheter",ackAll:"Kvittera alla",devices:"Enheter",upK:"Uppe",thr:"Genomströmning",lat:"Latens p95",alarms:"Aktiva larm",healthy:"Frisk",warn:"Varning",del:"Ta bort",maint:"Underhåll",restart:"Starta om",ack:"Kvittera",pushing:"Skickar…",pushed:"Klar: {n} enheter uppdaterade, {f} misslyckades",badCidr:"Ogiltig adress: använd IP, CIDR eller any",badPort:"Ogiltig port (1–65535 eller intervall)",dup:"Regeln finns redan",close:"Stäng",links:"Länkar",up:"uppe",down:"nere"},
 en:{back:"← All sites",live:"Live",tOv:"Overview",tDev:"Devices",tPol:"Policies",tAlr:"Alerts",tAud:"Audit log",topo:"Topology",topoHint:"Click a node for details.",traffic:"Traffic (Gbit/s)",in:"In",out:"Out",search:"Search…",all:"All",name:"Name",role:"Role",ver:"Version",add:"Add",action:"Action",hits:"Hits",push:"Push config to all devices",ackAll:"Acknowledge all",devices:"Devices",upK:"Up",thr:"Throughput",lat:"Latency p95",alarms:"Active alerts",healthy:"Healthy",warn:"Warning",del:"Delete",maint:"Maintenance",restart:"Restart",ack:"Ack",pushing:"Pushing…",pushed:"Done: {n} devices updated, {f} failed",badCidr:"Invalid address: use IP, CIDR or any",badPort:"Invalid port (1–65535 or range)",dup:"Rule already exists",close:"Close",links:"Links",up:"up",down:"down"}};
let lang = "sv"; try { lang = (localStorage.getItem("kit-lang") || localStorage.getItem("ncp-lang")) || "sv"; } catch (e) {}
const t = k => T[lang][k];

const D = [
 {id:"ctl-1",role:"controller",ip:"10.0.0.1",x:300,y:40},{id:"core-1",role:"core",ip:"10.0.1.1",x:180,y:130},{id:"core-2",role:"core",ip:"10.0.1.2",x:420,y:130},
 {id:"agg-1",role:"aggregation",ip:"10.0.2.1",x:90,y:225},{id:"agg-2",role:"aggregation",ip:"10.0.2.2",x:240,y:225},{id:"agg-3",role:"aggregation",ip:"10.0.2.3",x:360,y:225},{id:"agg-4",role:"aggregation",ip:"10.0.2.4",x:510,y:225},
 {id:"edge-1",role:"edge",ip:"10.0.3.1",x:60,y:310},{id:"edge-2",role:"edge",ip:"10.0.3.2",x:200,y:310},{id:"edge-3",role:"edge",ip:"10.0.3.3",x:400,y:310},{id:"edge-4",role:"edge",ip:"10.0.3.4",x:540,y:310}
].map(d => ({ ...d, st: "up", cpu: 20 + Math.random() * 30, ver: "4.2.1" }));
const L = [["ctl-1","core-1"],["ctl-1","core-2"],["core-1","core-2"],["core-1","agg-1"],["core-1","agg-2"],["core-2","agg-3"],["core-2","agg-4"],["core-1","agg-3"],["core-2","agg-2"],["agg-1","edge-1"],["agg-2","edge-2"],["agg-3","edge-3"],["agg-4","edge-4"]];
const byId = id => D.find(d => d.id === id);
let P = [{action:"allow",src:"10.0.0.0/8",dst:"any",port:"443",hits:1203},{action:"deny",src:"any",dst:"10.0.0.1",port:"22",hits:57},{action:"rate-limit",src:"0.0.0.0/0",dst:"10.0.3.0/24",port:"53",hits:8812}];
let A = [], audit = [], hist = Array.from({ length: 60 }, (_, i) => [40 + Math.sin(i / 6) * 8, 30 + Math.cos(i / 7) * 6]), sel = null;

function log(msg){ audit.unshift(`${new Date().toISOString().replace("T", " ").slice(0, 19)}  admin  ${msg}`); $("#audit").textContent = audit.join("\n"); }
function alert_(sev, msg){ A.unshift({ sev, msg, ts: new Date().toLocaleTimeString(lang), ack: false }); if (A.length > 50) A.pop(); renderAlerts(); }

/* topology */
function renderTopo(){
  const col = s => ({ up: "#34d399", degraded: "#fbbf24", down: "#f87171", maint: "#a78bfa" })[s];
  $("#topo").innerHTML = L.map(([a, b]) => { const A1 = byId(a), B = byId(b), dn = A1.st === "down" || B.st === "down", hot = A1.cpu > 75 || B.cpu > 75; return `<line class="link ${dn ? "dn" : hot ? "hot" : ""}" x1="${A1.x}" y1="${A1.y}" x2="${B.x}" y2="${B.y}"/>`; }).join("")
    + D.map(d => `<g class="node" tabindex="0" role="button" data-id="${d.id}" aria-label="${d.id} ${d.st}"><circle cx="${d.x}" cy="${d.y}" r="${d.role === "controller" ? 18 : 14}" fill="${col(d.st)}" stroke="${sel === d.id ? "#fff" : "#0a0e17"}" stroke-width="3"/><text x="${d.x}" y="${d.y + (d.y > 300 ? -20 : 30)}">${d.id}</text></g>`).join("");
}
$("#topo").addEventListener("click", e => { const g = e.target.closest(".node"); if (g) showNode(g.dataset.id); });
$("#topo").addEventListener("keydown", e => { const g = e.target.closest(".node"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); showNode(g.dataset.id); } });
function showNode(id){
  sel = id; const d = byId(id), links = L.filter(l => l.includes(id)).map(l => { const o = byId(l[0] === id ? l[1] : l[0]); return `${o.id} (${o.st === "down" || d.st === "down" ? t("down") : t("up")})`; });
  const box = $("#nodeInfo"); box.hidden = false;
  box.innerHTML = `<h2>${esc(d.id)} · ${d.role}</h2><p>IP ${d.ip} · <span class="st ${d.st}">${d.st}</span> · CPU ${d.cpu.toFixed(0)}% · v${d.ver}</p><p class="muted">${t("links")}: ${links.join(", ")}</p><div class="row"><button data-a="maint">${t("maint")}</button><button data-a="restart">${t("restart")}</button><button data-a="close">${t("close")}</button></div>`;
  box.onclick = e => { const a = e.target.dataset.a; if (!a) return; if (a === "close") { box.hidden = true; sel = null; renderTopo(); return; } devAction(id, a); showNode(id); };
  renderTopo();
}

/* chart */
function renderChart(){
  const c = $("#chart"), x = c.getContext("2d"), W = c.width, H = c.height, max = 80;
  x.clearRect(0, 0, W, H); x.strokeStyle = "#1f2a3d"; x.fillStyle = "#8a97ad"; x.font = "11px system-ui";
  for (let v = 0; v <= max; v += 20) { const y = H - 20 - (v / max) * (H - 30); x.beginPath(); x.moveTo(30, y); x.lineTo(W, y); x.stroke(); x.fillText(v, 4, y + 4); }
  [[0, "#4f9cff"], [1, "#34d399"]].forEach(([k, color]) => { x.strokeStyle = color; x.lineWidth = 2; x.beginPath(); hist.forEach((h, i) => { const px = 30 + (i / (hist.length - 1)) * (W - 32), py = H - 20 - (Math.min(h[k], max) / max) * (H - 30); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); });
}

/* kpis */
function renderKpis(){
  const up = D.filter(d => d.st === "up").length, last = hist[hist.length - 1], act = A.filter(a => !a.ack).length, lat = (2 + D.filter(d => d.st !== "up").length * 3.5 + Math.random()).toFixed(1);
  $("#kpis").innerHTML = [[t("devices"), D.length], [t("upK"), `${up}/${D.length}`], [t("thr"), (last[0] + last[1]).toFixed(1) + " Gb/s"], [t("lat"), lat + " ms"], [t("alarms"), act]].map(([k, v]) => `<div class="kpi"><span>${k}</span><b>${v}</b></div>`).join("");
  const bad = D.some(d => d.st === "down"), warn = D.some(d => d.st === "degraded") || act;
  $("#health").textContent = "● " + (bad ? t("warn") + " – " + D.filter(d => d.st === "down").length + " " + t("down") : warn ? t("warn") : t("healthy")); $("#health").style.color = bad ? "#f87171" : warn ? "#fbbf24" : "#34d399";
}

/* devices */
function renderDevices(){
  const q = $("#dq").value.toLowerCase(), f = $("#df").value;
  $("#dt").innerHTML = D.filter(d => (!f || d.st === f) && (d.id + d.ip + d.role).toLowerCase().includes(q)).map(d => `<tr><td>${d.id}</td><td>${d.role}</td><td>${d.ip}</td><td><span class="st ${d.st}">${d.st}</span></td><td><span class="cpu"><i style="width:${d.cpu}%;background:${d.cpu > 75 ? "#f87171" : d.cpu > 55 ? "#fbbf24" : "#34d399"}"></i></span>${d.cpu.toFixed(0)}%</td><td>${d.ver}</td><td><button data-id="${d.id}" data-a="maint">${t("maint")}</button> <button data-id="${d.id}" data-a="restart">${t("restart")}</button></td></tr>`).join("");
}
$("#dt").onclick = e => { const b = e.target.closest("button"); if (b) devAction(b.dataset.id, b.dataset.a); };
$("#dq").oninput = renderDevices; $("#df").onchange = renderDevices;
function devAction(id, a){
  const d = byId(id);
  if (a === "maint") { d.st = d.st === "maint" ? "up" : "maint"; log(`device ${id} maintenance=${d.st === "maint"}`); alert_("info", `${id}: ${d.st === "maint" ? "maintenance on" : "maintenance off"}`); }
  if (a === "restart") { d.st = "down"; d.cpu = 0; log(`device ${id} restart`); alert_("info", `${id} restarting`); setTimeout(() => { d.st = "up"; d.cpu = 15; alert_("info", `${id} back online`); renderAll(); }, 2500); }
  renderAll();
}

/* policies */
const IP = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}(\/([0-9]|[12]\d|3[0-2]))?$/;
const okAddr = s => s === "any" || IP.test(s), okPort = s => !s || /^\d{1,5}(-\d{1,5})?$/.test(s) && s.split("-").every(n => +n >= 1 && +n <= 65535);
function renderPol(){ $("#pt").innerHTML = P.map((p, i) => `<tr><td>${i + 1}</td><td><span class="st ${p.action === "allow" ? "up" : p.action === "deny" ? "down" : "degraded"}">${p.action}</span></td><td>${esc(p.src)}</td><td>${esc(p.dst)}</td><td>${esc(p.port || "*")}</td><td>${p.hits}</td><td><button data-i="${i}" data-a="up" aria-label="up">↑</button> <button data-i="${i}" data-a="del">${t("del")}</button></td></tr>`).join(""); }
$("#pf").onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); f.src = f.src.trim(); f.dst = f.dst.trim(); f.port = f.port.trim();
  const err = !okAddr(f.src) || !okAddr(f.dst) ? t("badCidr") : !okPort(f.port) ? t("badPort") : P.some(p => p.action === f.action && p.src === f.src && p.dst === f.dst && p.port === f.port) ? t("dup") : "";
  $("#pErr").textContent = err; if (err) return; P.push({ ...f, hits: 0 }); log(`policy add ${f.action} ${f.src} -> ${f.dst}:${f.port || "*"}`); e.target.reset(); renderPol(); };
$("#pt").onclick = e => { const b = e.target.closest("button"); if (!b) return; const i = +b.dataset.i; if (b.dataset.a === "del") { const [p] = P.splice(i, 1); log(`policy delete ${p.action} ${p.src} -> ${p.dst}`); } else if (i > 0) { [P[i - 1], P[i]] = [P[i], P[i - 1]]; log(`policy move #${i + 1} up`); } renderPol(); };
$("#push").onclick = () => { const tg = D.filter(d => d.st !== "maint"); let i = 0, fail = 0; $("#push").disabled = true; $("#pushSt").textContent = t("pushing"); log(`config push v${P.length} to ${tg.length} devices`);
  const step = () => { if (i < tg.length) { if (tg[i].st === "down") fail++; else tg[i].ver = "4.2." + (2 + P.length); i++; $("#pushBar").style.width = (i / tg.length * 100) + "%"; setTimeout(step, 180); } else { $("#push").disabled = false; $("#pushSt").textContent = t("pushed").replace("{n}", tg.length - fail).replace("{f}", fail); alert_(fail ? "warn" : "info", `config push: ${tg.length - fail} ok, ${fail} failed`); renderAll(); } }; step(); };

/* alerts */
function renderAlerts(){ $("#al").innerHTML = A.map((a, i) => `<li class="${a.sev} ${a.ack ? "ack" : ""}"><b>${a.sev.toUpperCase()}</b><span>${esc(a.msg)}</span><small>${a.ts}</small>${a.ack ? "" : `<button data-i="${i}">${t("ack")}</button>`}</li>`).join(""); renderKpis(); }
$("#al").onclick = e => { const b = e.target.closest("button"); if (b) { A[+b.dataset.i].ack = true; log("alert ack: " + A[+b.dataset.i].msg); renderAlerts(); } };
$("#ackAll").onclick = () => { A.forEach(a => a.ack = true); log("alert ack all"); renderAlerts(); };

/* simulation */
function tick(){
  if (!$("#live").checked) return;
  const l = hist[hist.length - 1]; hist.push([Math.max(5, Math.min(78, l[0] + (Math.random() - .5) * 8)), Math.max(5, Math.min(78, l[1] + (Math.random() - .5) * 7))]); hist.shift();
  D.forEach(d => { if (d.st === "up" || d.st === "degraded") { d.cpu = Math.max(3, Math.min(99, d.cpu + (Math.random() - .5) * 12)); if (d.cpu > 85 && d.st === "up") { d.st = "degraded"; alert_("warn", `${d.id}: CPU ${d.cpu.toFixed(0)}%`); } else if (d.cpu < 70 && d.st === "degraded") d.st = "up"; } });
  if (Math.random() < .03) { const d = D.filter(x => x.role === "edge" && x.st === "up")[0 | Math.random() * 4]; if (d) { d.st = "down"; alert_("crit", `${d.id} unreachable (BGP session down)`); setTimeout(() => { if (d.st === "down") { d.st = "up"; alert_("info", `${d.id} recovered`); } }, 8000); } }
  P.forEach(p => p.hits += 0 | Math.random() * 20);
  renderAll(true);
}
function renderAll(fromTick){ renderTopo(); renderChart(); renderKpis(); renderDevices(); if (!fromTick || $("[data-view=pol]").classList.contains("on")) renderPol(); }
$("#tabs").onclick = e => { const b = e.target.closest("button"); if (!b) return; $$("#tabs button").forEach(x => x.classList.toggle("on", x === b)); $$(".view").forEach(v => v.classList.toggle("on", v.dataset.view === b.dataset.v)); renderAll(); };
function applyLang(){ document.documentElement.lang = lang; $$("[data-t]").forEach(e => e.textContent = t(e.dataset.t)); $$("[data-tp]").forEach(e => e.placeholder = t(e.dataset.tp)); $("#lang").textContent = lang === "sv" ? "EN" : "SV"; renderAll(); renderAlerts(); if (sel) showNode(sel); }
$("#lang").onclick = () => { lang = lang === "sv" ? "en" : "sv"; try { localStorage.setItem("ncp-lang", lang); localStorage.setItem("kit-lang", lang); } catch (e) {} applyLang(); };
log("session start"); alert_("info", "control plane online · 11 devices"); applyLang(); setInterval(tick, 1000);
