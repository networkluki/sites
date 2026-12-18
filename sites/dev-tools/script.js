"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], t = KIT.t, esc = KIT.esc;
const T = {
 sv:{jsonA: "JSON-indata", title:"Utvecklarverktyg",back:"← Alla sidor",h:"Utvecklarverktyg",tCol:"Färg",tMisc:"UUID & tid",fmt:"Formatera",min:"Minifiera",indent:"Indrag",copy:"Kopiera",copied:"Kopierat ✓",jOk:"✓ Giltig JSON",jErr:"✗ Fel: {m}",contrast:"Kontrast (WCAG)",shades:"Nyanser",qrP:"Text eller länk …",ecc:"Felkorrigering",dl:"⬇ PNG",qInfo:"Version {v} · {n}×{n} moduler · {b} byte",qTooLong:"För mycket text för en QR-kod.",nextRuns:"Nästa körningar",cronHelp:"Fält: minut timme dag-i-månad månad veckodag. Stöder *, listor (1,2), intervall (1-5) och steg (*/15).",newU:"Ny",ts:"Tidsstämpel",now:"Nu",
  reNone:"Inga träffar.",reMatches:"{n} träffar",reBad:"Ogiltigt uttryck: {m}",group:"Grupp",match:"Träff",pass:"✓ godkänd",fail:"✗ underkänd",onW:"på vitt",onB:"på svart",
  crBad:"Ogiltigt cron-uttryck (behöver 5 fält).",every:"varje",at:"Kl",minute:"minut",hour:"timme",ex:["30 8 * * 1-5","*/15 * * * *","0 0 1 * *","0 22 * * 5","0 9,17 * * *"],
  cr:{min:"minut {v}",hour:"timme {v}",dom:"dag {v} i månaden",mon:"i {v}",dow:"på {v}",any:"varje minut",step:"var {n}:e {u}",days:["söndag","måndag","tisdag","onsdag","torsdag","fredag","lördag"],months:["januari","februari","mars","april","maj","juni","juli","augusti","september","oktober","november","december"]},
  tsRows:["Unix (s)","Unix (ms)","ISO 8601 (UTC)","Lokal tid","Relativt"],ago:"{n} sedan",in:"om {n}"},
 en:{jsonA: "JSON input", title:"Developer Toolbox",back:"← All sites",h:"Developer Toolbox",tCol:"Colour",tMisc:"UUID & time",fmt:"Format",min:"Minify",indent:"Indent",copy:"Copy",copied:"Copied ✓",jOk:"✓ Valid JSON",jErr:"✗ Error: {m}",contrast:"Contrast (WCAG)",shades:"Shades",qrP:"Text or link …",ecc:"Error correction",dl:"⬇ PNG",qInfo:"Version {v} · {n}×{n} modules · {b} bytes",qTooLong:"Too much text for a QR code.",nextRuns:"Next runs",cronHelp:"Fields: minute hour day-of-month month weekday. Supports *, lists (1,2), ranges (1-5) and steps (*/15).",newU:"New",ts:"Timestamp",now:"Now",
  reNone:"No matches.",reMatches:"{n} matches",reBad:"Invalid expression: {m}",group:"Group",match:"Match",pass:"✓ pass",fail:"✗ fail",onW:"on white",onB:"on black",
  crBad:"Invalid cron expression (needs 5 fields).",every:"every",at:"At",minute:"minute",hour:"hour",ex:["30 8 * * 1-5","*/15 * * * *","0 0 1 * *","0 22 * * 5","0 9,17 * * *"],
  cr:{min:"minute {v}",hour:"hour {v}",dom:"day {v} of the month",mon:"in {v}",dow:"on {v}",any:"every minute",step:"every {n} {u}s",days:["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],months:["January","February","March","April","May","June","July","August","September","October","November","December"]},
  tsRows:["Unix (s)","Unix (ms)","ISO 8601 (UTC)","Local time","Relative"],ago:"{n} ago",in:"in {n}"}};
const L = () => KIT.lang === "sv" ? "sv-SE" : "en-GB";
/* tabs */
function tab(v){ $$("#tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.v === v)); $$(".view").forEach(s => s.hidden = s.dataset.view !== v); KIT.store.set("dt-tab", v); }
$("#tabs").onclick = e => { const b = e.target.closest("[data-v]"); if (b) tab(b.dataset.v); };
const copy = (txt, btn) => { navigator.clipboard && navigator.clipboard.writeText(txt).then(() => { const o = btn.textContent; btn.textContent = t("copied"); setTimeout(() => btn.textContent = o, 1200); }).catch(() => {}); };
/* JSON */
function jRun(min){ const v = $("#jIn").value; try { const o = JSON.parse(v), ind = $("#jInd").value === "t" ? "\t" : +$("#jInd").value; $("#jIn").value = min ? JSON.stringify(o) : JSON.stringify(o, null, ind); $("#jMsg").innerHTML = `<span class="ok">${t("jOk")}</span>`; }
  catch (e) { let m = e.message; const p = (m.match(/position (\d+)/) || [])[1]; if (p && !/line/i.test(m)) { const before = v.slice(0, +p), line = before.split("\n").length, col = +p - before.lastIndexOf("\n"); m += ` (${KIT.lang === "sv" ? "rad" : "line"} ${line}, ${KIT.lang === "sv" ? "kolumn" : "col"} ${col})`; } $("#jMsg").innerHTML = `<span class="bad">${esc(t("jErr", { m }))}</span>`; } }
$("#jFmt").onclick = () => jRun(false); $("#jMin").onclick = () => jRun(true); $("#jCopy").onclick = e => copy($("#jIn").value, e.target);
/* Regex */
function reRun(){ const txt = $("#rT").value; let re; try { re = new RegExp($("#rP").value, $("#rF").value.replace(/[^gimsuyd]/g, "")); } catch (e) { $("#rOut").textContent = t("reBad", { m: e.message }); $("#rG").innerHTML = ""; return; }
  const ms = []; if (re.global || re.sticky) { let m, n = 0; re.lastIndex = 0; while ((m = re.exec(txt)) && n++ < 500) { ms.push(m); if (m[0] === "") re.lastIndex++; } } else { const m = re.exec(txt); if (m) ms.push(m); }
  let out = "", last = 0; ms.forEach(m => { out += esc(txt.slice(last, m.index)) + `<mark>${esc(m[0])}</mark>`; last = m.index + m[0].length; }); out += esc(txt.slice(last)); $("#rOut").innerHTML = out || "&nbsp;";
  const g = Math.max(0, ...ms.map(m => m.length - 1));
  $("#rG").innerHTML = ms.length ? `<p>${t("reMatches", { n: ms.length })}</p><table><tr><th>#</th><th>${t("match")}</th>${Array.from({ length: g }, (_, i) => `<th>${t("group")} ${i + 1}</th>`).join("")}</tr>${ms.slice(0, 50).map((m, i) => `<tr><td>${i + 1}</td><td>${esc(m[0])}</td>${Array.from({ length: g }, (_, k) => `<td>${esc(m[k + 1] ?? "")}</td>`).join("")}</tr>`).join("")}</table>` : `<p class="muted">${t("reNone")}</p>`; }
["#rP", "#rF", "#rT"].forEach(s => $(s).oninput = reRun);
/* Colour */
const hex2rgb = h => { h = h.replace("#", ""); if (h.length === 3) h = [...h].map(c => c + c).join(""); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const rgb2hex = (r, g, b) => "#" + [r, g, b].map(x => Math.round(x).toString(16).padStart(2, "0")).join("");
function rgb2hsl(r, g, b){ r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [Math.round(h), Math.round(s * 100), Math.round(l * 100)]; }
function hsl2rgb(h, s, l){ s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return [f(0) * 255, f(8) * 255, f(4) * 255]; }
const lum = (r, g, b) => { const c = [r, g, b].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const x = lum(...a), y = lum(...b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
function setCol(rgb, from){ const [r, g, b] = rgb.map(v => Math.max(0, Math.min(255, v))), hex = rgb2hex(r, g, b), hsl = rgb2hsl(r, g, b);
  if (from !== "pick") $("#cPick").value = hex; if (from !== "hex") $("#cHex").value = hex; if (from !== "rgb") $("#cRgb").value = `rgb(${[r, g, b].map(Math.round).join(", ")})`; if (from !== "hsl") $("#cHsl").value = `hsl(${hsl[0]}, ${hsl[1]}%, ${hsl[2]}%)`;
  $("#cSw").style.background = hex;
  $("#cCon").innerHTML = [[[255, 255, 255], "#fff", t("onW")], [[0, 0, 0], "#000", t("onB")]].map(([bg, bgc, lab]) => { const q = ratio([r, g, b], bg); return `<div class="box" style="background:${bgc};color:${hex}">Aa ${q.toFixed(2)}:1<small style="color:${bgc === "#fff" ? "#333" : "#ccc"}">${lab} · AA ${q >= 4.5 ? t("pass") : t("fail")} · AAA ${q >= 7 ? t("pass") : t("fail")}</small></div>`; }).join("");
  $("#cSh").innerHTML = [92, 84, 74, 64, hsl[2], 40, 30, 20, 12].map(l2 => { const c = rgb2hex(...hsl2rgb(hsl[0], hsl[1], l2)); return `<button type="button" style="background:${c}" data-c="${c}" title="${c}">${c}</button>`; }).join(""); KIT.store.set("dt-col", hex); }
$("#cPick").oninput = e => setCol(hex2rgb(e.target.value), "pick");
$("#cHex").oninput = e => { if (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(e.target.value.trim())) setCol(hex2rgb(e.target.value.trim()), "hex"); };
$("#cRgb").oninput = e => { const m = e.target.value.match(/(\d+)\D+(\d+)\D+(\d+)/); if (m) setCol([+m[1], +m[2], +m[3]], "rgb"); };
$("#cHsl").oninput = e => { const m = e.target.value.match(/(\d+)\D+(\d+)\D+(\d+)/); if (m) setCol(hsl2rgb(+m[1], +m[2], +m[3]), "hsl"); };
$("#cSh").onclick = e => { const b = e.target.closest("[data-c]"); if (b) setCol(hex2rgb(b.dataset.c)); };
/* QR */
qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
function qr(){ const txt = $("#qT").value, cv = $("#qC"), c = cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height); if (!txt) { $("#qInfo").textContent = ""; return; }
  try { const q = qrcode(0, $("#qE").value); q.addData(txt); q.make(); const n = q.getModuleCount(), cell = Math.floor((cv.width - 32) / n), off = Math.floor((cv.width - cell * n) / 2); c.fillStyle = "#000"; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) c.fillRect(off + k * cell, off + r * cell, cell, cell);
    $("#qInfo").textContent = t("qInfo", { v: (n - 17) / 4, n, b: new TextEncoder().encode(txt).length }); } catch (e) { $("#qInfo").textContent = t("qTooLong"); } }
$("#qT").oninput = qr; $("#qE").onchange = qr;
$("#qDl").onclick = () => { const a = document.createElement("a"); a.href = $("#qC").toDataURL("image/png"); a.download = "qr.png"; a.click(); };
/* Cron */
function field(s, lo, hi){ const out = new Set(); for (const part of s.split(",")) { const m = part.match(/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/); if (!m) return null; let a = lo, b = hi; if (m[1] !== "*") { const [x, y] = m[1].split("-").map(Number); a = x; b = y ?? (m[2] ? hi : x); } const st = +(m[2] || 1); if (a < lo || b > hi || a > b || st < 1) return null; for (let v = a; v <= b; v += st) out.add(v); } return out; }
function cron(){ const p = $("#crIn").value.trim().split(/\s+/), C = T[KIT.lang].cr; if (p.length !== 5) { $("#crTxt").textContent = t("crBad"); $("#crNext").innerHTML = ""; return; }
  const F = [field(p[0], 0, 59), field(p[1], 0, 23), field(p[2], 1, 31), field(p[3], 1, 12), field(p[4].replace(/\b7\b/g, "0"), 0, 6)]; if (F.some(x => !x)) { $("#crTxt").textContent = t("crBad"); $("#crNext").innerHTML = ""; return; }
  const list = (set, names, off = 0) => [...set].map(v => names ? names[v - off] : v).join(", ");
  const timeStr = () => { if (p[0] === "*" && p[1] === "*") return C.any; const st = p[0].match(/^\*\/(\d+)$/); if (st && p[1] === "*") return C.step.replace("{n}", st[1]).replace("{u}", t("minute")); if (F[0].size <= 4 && F[1].size <= 6 && !p[1].includes("*")) return `${t("at")} ` + [...F[1]].flatMap(h => [...F[0]].map(m => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`)).join(", "); return `${C.min.replace("{v}", p[0])}, ${C.hour.replace("{v}", p[1])}`; };
  const parts = [timeStr()]; if (p[2] !== "*") parts.push(C.dom.replace("{v}", list(F[2]))); if (p[3] !== "*") parts.push(C.mon.replace("{v}", list(F[3], C.months, 1))); if (p[4] !== "*") parts.push(C.dow.replace("{v}", list(F[4], C.days)));
  $("#crTxt").textContent = parts.join(", ") + ".";
  const res = []; const d = new Date(); d.setSeconds(0, 0); d.setMinutes(d.getMinutes() + 1); const domAny = p[2] === "*", dowAny = p[4] === "*";
  for (let i = 0; i < 600000 && res.length < 5; i++) { const ok = F[0].has(d.getMinutes()) && F[1].has(d.getHours()) && F[3].has(d.getMonth() + 1) && (domAny && dowAny ? true : domAny ? F[4].has(d.getDay()) : dowAny ? F[2].has(d.getDate()) : F[2].has(d.getDate()) || F[4].has(d.getDay())); if (ok) res.push(new Date(d)); d.setMinutes(d.getMinutes() + 1); }
  $("#crNext").innerHTML = res.map(x => `<li>${esc(x.toLocaleString(L(), { weekday: "short", dateStyle: undefined, year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }))}</li>`).join(""); }
$("#crIn").oninput = cron; $("#crEx").onchange = e => { $("#crIn").value = e.target.value; cron(); };
/* UUID + timestamp */
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
$("#uNew").onclick = () => $("#uuid").textContent = uuid(); $("#uCopy").onclick = e => copy($("#uuid").textContent, e.target);
function rel(ms){ const s = Math.round(Math.abs(ms) / 1000), rtf = new Intl.RelativeTimeFormat(L(), { numeric: "auto" }), sign = ms < 0 ? -1 : 1; const u = [[31536000, "year"], [2592000, "month"], [86400, "day"], [3600, "hour"], [60, "minute"], [1, "second"]].find(x => s >= x[0]) || [1, "second"]; return rtf.format(sign * Math.round(s / u[0]), u[1]); }
function ts(){ const v = $("#tsIn").value.trim(); let d; if (/^\d{9,11}$/.test(v)) d = new Date(+v * 1000); else if (/^\d{12,14}$/.test(v)) d = new Date(+v); else d = new Date(v); if (isNaN(d)) { $("#tsOut").textContent = "–"; return; }
  const R = T[KIT.lang].tsRows; $("#tsOut").innerHTML = [[R[0], Math.floor(d / 1000)], [R[1], +d], [R[2], d.toISOString()], [R[3], d.toLocaleString(L())], [R[4], rel(d - Date.now())]].map(([k, x]) => `<div><span class="muted">${k}:</span> ${esc(x)}</div>`).join(""); }
$("#tsIn").oninput = ts; $("#tsNow").onclick = () => { $("#tsIn").value = Math.floor(Date.now() / 1000); ts(); };
KIT.i18n(T, () => { $("#crEx").innerHTML = T[KIT.lang].ex.map(x => `<option>${x}</option>`).join(""); reRun(); cron(); qr(); ts(); setCol(hex2rgb($("#cPick").value)); });
$("#uuid").textContent = uuid(); $("#tsIn").value = Math.floor(Date.now() / 1000); ts(); setCol(hex2rgb(KIT.store.get("dt-col", "#5ab0ff"))); tab(KIT.store.get("dt-tab", "json"));
