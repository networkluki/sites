/* Datautforskaren: CSV in, column summaries, a chart builder (scatter, line, bar) and a sortable table out.
   Parsing and statistics run in parse.js (a Web Worker); nothing leaves the browser. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Datautforskaren", h: "Datautforskaren", back: "← Alla sidor", h1: "Datautforskaren",
    lead: "Släpp in en CSV-fil så tar sidan reda på vilka kolumner den har, vilken sorts data de innehåller och hur värdena fördelar sig. Sedan kan du rita diagram och bläddra i tabellen.",
    pick: "Välj en CSV-fil", dropL: "… eller dra och släpp den här", exL: "Exempel:", exKom: "Sveriges kommuner", exTemp: "Temperatur i Stockholm 2014–2023", paste: "Klistra in text", pasteL: "Text att läsa in", pasteGo: "Läs in texten",
    privacy: "Filen läses bara i din webbläsare. Sidan får inte skicka något, eftersom dess säkerhetsregler bara tillåter anrop till sajten själv.",
    reading: "Läser {f} …", errParse: "Filen gick inte att läsa: {e}", errEmpty: "Filen verkar vara tom.", tooBig: "Filen är {s} MB. Sidan klarar upp till 60 MB.",
    fmt: "{r} rader och {c} kolumner. Avgränsare: {d}. {dec}{enc}{hl}", dComma: "komma", dSemi: "semikolon", dTab: "tabb", dPipe: "lodstreck", decComma: "Decimalkomma. ", decDot: "", encWin: "Teckenkodning: Windows-1252. ", noHeader: "Ingen rubrikrad hittades, så kolumnerna har fått nummer.",
    types: { num: "Tal", date: "Datum", bool: "Sant/falskt", text: "Text" },
    s: { count: "Värden", missing: "Saknas", min: "Minst", max: "Störst", mean: "Medel", med: "Median", sd: "Standardavvikelse", sum: "Summa", unique: "Olika värden", bad: "Ogiltiga", span: "Period" },
    chH: "Diagram", typeL: "Typ", xL: "X-axel", yL: "Y-axel", aggL: "Värde", ct: { scatter: "Punktdiagram", line: "Linjediagram", bar: "Stapeldiagram", hist: "Histogram" },
    ag: { count: "Antal rader", sum: "Summa av Y", mean: "Medel av Y" },
    rNote: "Korrelation (Pearson r) mellan {x} och {y}: {r}, {w}.", rW: ["ingen tydlig linjär koppling", "svag koppling", "måttlig koppling", "stark koppling"], points: "{n} punkter.",
    lineNote: "{n} punkter. Medelvärdet används där samma X förekommer flera gånger.", barNote: "De {n} största av {m} grupper visas.", histNote: "{n} värden i {b} intervall.", needNum: "Det här diagrammet behöver en kolumn med tal.",
    chartA: "{t}: {y} mot {x}.", tbH: "Tabellen", filterL: "Filtrera raderna", filterP: "Filtrera …", tblInfo: "Visar {n} av {m} rader.", sortA: "Sortera efter {c}",
    aboutH: "Så fungerar det",
    about1: "Sidan gissar avgränsaren (komma, semikolon, tabb eller lodstreck), om talen har decimalkomma som i svenska Excel-filer och vilken teckenkodning filen har. Varje kolumn räknas som tal, datum, sant/falskt eller text, beroende på vad minst 90 procent av värdena ser ut som.",
    about2: "Exemplen kommer från SCB och Valmyndigheten (kommunerna) och SMHI (dygnsmedeltemperatur vid Stockholm-Observatoriekullen). Kommunfilen är sparad med semikolon och decimalkomma, precis som svenska Excel gör.", days: "{n} dagar" },
  en: { title: "Data explorer", h: "Data explorer", back: "← All sites", h1: "Data explorer",
    lead: "Drop in a CSV file and the page works out which columns it has, what kind of data they hold and how the values are distributed. Then you can draw charts and browse the table.",
    pick: "Choose a CSV file", dropL: "… or drag and drop it here", exL: "Examples:", exKom: "Swedish municipalities", exTemp: "Temperature in Stockholm 2014–2023", paste: "Paste text", pasteL: "Text to read", pasteGo: "Read the text",
    privacy: "The file is only read in your browser. The page cannot send anything, because its security rules only allow requests to the site itself.",
    reading: "Reading {f} …", errParse: "The file could not be read: {e}", errEmpty: "The file seems to be empty.", tooBig: "The file is {s} MB. The page handles up to 60 MB.",
    fmt: "{r} rows and {c} columns. Delimiter: {d}. {dec}{enc}{hl}", dComma: "comma", dSemi: "semicolon", dTab: "tab", dPipe: "pipe", decComma: "Decimal comma. ", decDot: "", encWin: "Encoding: Windows-1252. ", noHeader: "No header row was found, so the columns have been numbered.",
    types: { num: "Number", date: "Date", bool: "True/false", text: "Text" },
    s: { count: "Values", missing: "Missing", min: "Min", max: "Max", mean: "Mean", med: "Median", sd: "Standard deviation", sum: "Sum", unique: "Distinct values", bad: "Invalid", span: "Period" },
    chH: "Chart", typeL: "Type", xL: "X axis", yL: "Y axis", aggL: "Value", ct: { scatter: "Scatter plot", line: "Line chart", bar: "Bar chart", hist: "Histogram" },
    ag: { count: "Number of rows", sum: "Sum of Y", mean: "Mean of Y" },
    rNote: "Correlation (Pearson r) between {x} and {y}: {r}, {w}.", rW: ["no clear linear relationship", "weak relationship", "moderate relationship", "strong relationship"], points: "{n} points.",
    lineNote: "{n} points. The mean is used where the same X appears more than once.", barNote: "The {n} largest of {m} groups are shown.", histNote: "{n} values in {b} bins.", needNum: "This chart needs a column with numbers.",
    chartA: "{t}: {y} against {x}.", tbH: "The table", filterL: "Filter the rows", filterP: "Filter …", tblInfo: "Showing {n} of {m} rows.", sortA: "Sort by {c}",
    aboutH: "How it works",
    about1: "The page guesses the delimiter (comma, semicolon, tab or pipe), whether numbers use a decimal comma as in Swedish Excel files and which character encoding the file has. Each column counts as numbers, dates, true/false or text, depending on what at least 90 per cent of the values look like.",
    about2: "The examples come from Statistics Sweden and the Swedish Election Authority (the municipalities) and SMHI (daily mean temperature at Stockholm-Observatoriekullen). The municipality file is saved with semicolons and decimal commas, just as Swedish Excel does.", days: "{n} days" }
};
const worker = new Worker("parse.js");
let data = null, encWin = false, sortCol = -1, sortDir = 1;
const nf = (v, d) => Number.isFinite(v) ? v.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: d ?? (Math.abs(v) >= 100 ? 1 : Math.abs(v) >= 1 ? 2 : 4) }) : "–";
const fdate = v => Number.isFinite(v) ? new Date(v).toISOString().slice(0, v % 86400000 ? 16 : 10).replace("T", " ") : "–";
const fval = (c, v) => c.type === "date" ? fdate(v) : c.type === "num" ? nf(v) : v == null ? "" : String(v);
function err(m) { const e = $("#err"); e.textContent = m; e.hidden = !m; }

/* ---------- loading ---------- */
async function loadBuffer(buf, name) {
  if (buf.byteLength > 60 * 1024 * 1024) { err(t("tooBig", { s: nf(buf.byteLength / 1048576, 0) })); return; }
  let text = new TextDecoder("utf-8").decode(buf); encWin = false;
  const bad = (text.match(/\uFFFD/g) || []).length; if (bad > 3) { text = new TextDecoder("windows-1252").decode(buf); encWin = true; }
  text = text.replace(/^\uFEFF/, "");
  if (!text.trim()) { err(t("errEmpty")); return; }
  err(""); $("#fmt").textContent = t("reading", { f: name }); worker.postMessage({ text, name });
}
worker.onmessage = e => {
  const r = e.data; if (!r.ok) { err(t("errParse", { e: r.error })); return; }
  data = r; sortCol = -1; $("#filter").value = ""; summary(); setupChart(); table();
};
$("#file").addEventListener("change", async e => { const f = e.target.files[0]; if (f) loadBuffer(await f.arrayBuffer(), f.name); e.target.value = ""; });
const drop = $("#drop");
["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("on"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("on"); }));
drop.addEventListener("drop", async e => { const f = e.dataTransfer.files[0]; if (f) loadBuffer(await f.arrayBuffer(), f.name); });
$$("[data-s]").forEach(b => b.addEventListener("click", async () => { const r = await fetch(b.dataset.s); loadBuffer(await r.arrayBuffer(), b.dataset.s); }));
$("#pasteBtn").addEventListener("click", () => { const box = $("#pasteBox"); box.hidden = !box.hidden; $("#pasteBtn").setAttribute("aria-expanded", !box.hidden); if (!box.hidden) $("#pasteTa").focus(); });
$("#pasteGo").addEventListener("click", () => { const txt = $("#pasteTa").value; if (txt.trim()) loadBuffer(new TextEncoder().encode(txt).buffer, KIT.lang === "en" ? "pasted text" : "inklistrad text"); });

/* ---------- column summaries ---------- */
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function summary() {
  const d = data, S = t("s");
  $("#sumCard").hidden = false; $("#fileH").textContent = d.name;
  const dl = { ",": t("dComma"), ";": t("dSemi"), "\t": t("dTab"), "|": t("dPipe") }[d.delim];
  $("#fmt").textContent = t("fmt", { r: nf(d.rows, 0), c: d.cols.length, d: dl, dec: d.comma ? t("decComma") : t("decDot"), enc: encWin ? t("encWin") : "", hl: d.headerless ? t("noHeader") : "" });
  $("#cols").innerHTML = d.cols.map((c, i) => {
    const st = c.stats || {}; let rows = [];
    if (c.type === "num") rows = [[S.count, nf(st.count, 0)], [S.missing, nf(c.missing, 0)], [S.min, nf(st.min)], [S.max, nf(st.max)], [S.mean, nf(st.mean)], [S.med, nf(st.med)], [S.sd, nf(st.sd)]];
    else if (c.type === "date") rows = [[S.count, nf(st.count, 0)], [S.missing, nf(c.missing, 0)], [S.min, fdate(st.min)], [S.max, fdate(st.max)], [S.span, t("days", { n: nf(Math.round((st.max - st.min) / 864e5), 0) })]];
    else rows = [[S.count, nf(st.count, 0)], [S.missing, nf(c.missing, 0)], [S.unique, nf(st.unique, 0)]];
    if (c.bad) rows.push([S.bad, nf(c.bad, 0)]);
    const viz = c.hist ? `<canvas width="440" height="112" data-h="${i}" role="img" aria-label="${E(t("ct").hist)}: ${E(c.name)}"></canvas>` : c.stats && c.stats.top ? `<ul class="bars">${c.stats.top.slice(0, 5).map(([v, n]) => `<li><i style="width:${(n / c.stats.top[0][1] * 100).toFixed(1)}%"></i><span>${E(v)}</span><span>${nf(n, 0)}</span></li>`).join("")}</ul>` : "";
    return `<div class="col"><span class="type">${E(t("types")[c.type])}</span><h3>${E(c.name)}</h3><dl>${rows.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join("")}</dl>${viz}</div>`;
  }).join("");
  $$("#cols canvas").forEach(cv => { const h = data.cols[+cv.dataset.h].hist, c = cv.getContext("2d"), mx = Math.max(...h), w = cv.width / h.length; c.fillStyle = css("--ac"); h.forEach((v, i) => { const bh = v / mx * (cv.height - 4); c.fillRect(i * w + 1, cv.height - bh, w - 2, bh); }); });
}

/* ---------- chart ---------- */
const cv = $("#chart"), cx = cv.getContext("2d");
let plot = null; // what was drawn, for the tooltip
function setupChart() {
  const d = data, nums = d.cols.map((c, i) => [c, i]).filter(([c]) => c.type === "num"), dates = d.cols.map((c, i) => [c, i]).filter(([c]) => c.type === "date"), texts = d.cols.map((c, i) => [c, i]).filter(([c]) => c.type === "text" || c.type === "bool");
  $("#chartCard").hidden = false;
  const opt = (sel, list, v) => { $(sel).innerHTML = list.map(([c, i]) => `<option value="${i}"${i === v ? " selected" : ""}>${E(c.name)}</option>`).join(""); };
  const all = d.cols.map((c, i) => [c, i]);
  let type = dates.length && nums.length ? "line" : nums.length >= 2 ? "scatter" : texts.length ? "bar" : "hist";
  $("#ctype").innerHTML = ["scatter", "line", "bar", "hist"].map(k => `<option value="${k}"${k === type ? " selected" : ""}>${E(t("ct")[k])}</option>`).join("");
  $("#agg").innerHTML = ["count", "sum", "mean"].map(k => `<option value="${k}">${E(t("ag")[k])}</option>`).join("");
  const x0 = type === "line" ? dates[0][1] : type === "scatter" ? nums[0][1] : type === "bar" ? texts[0][1] : (nums[0] || all[0])[1];
  const y0 = type === "line" ? nums[0][1] : type === "scatter" ? nums[1][1] : (nums[0] || all[0])[1];
  opt("#cx", all, x0); opt("#cy", all, y0);
  if (type === "bar" && nums.length) $("#agg").value = "count";
  draw();
}
["#ctype", "#cx", "#cy", "#agg"].forEach(s => $(s).addEventListener("change", draw));
function nice(lo, hi, n = 6) {
  if (lo === hi) { lo -= 1; hi += 1; } const span = hi - lo, step0 = span / n, p = 10 ** Math.floor(Math.log10(step0)), m = step0 / p, step = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, ticks = []; for (let v = a; v <= b + step / 2; v += step) ticks.push(+v.toPrecision(12)); return { lo: a, hi: b, ticks };
}
function axes(xs, ys, xlab, ylab, xfmt, yfmt) {
  const W = cv.width, H = cv.height, P = { l: 78, r: 18, t: 16, b: 58 }, fg = css("--mu"), ln = css("--ln");
  cx.clearRect(0, 0, W, H); cx.font = "13px system-ui"; cx.fillStyle = fg; cx.strokeStyle = ln; cx.lineWidth = 1;
  const X = v => P.l + (v - xs.lo) / (xs.hi - xs.lo) * (W - P.l - P.r), Y = v => H - P.b - (v - ys.lo) / (ys.hi - ys.lo) * (H - P.t - P.b);
  cx.textAlign = "right"; ys.ticks.forEach(v => { const y = Y(v); cx.beginPath(); cx.moveTo(P.l, y); cx.lineTo(W - P.r, y); cx.stroke(); cx.fillText(yfmt(v), P.l - 8, y + 4); });
  cx.textAlign = "center"; (xs.labels || xs.ticks).forEach((v, i) => { const x = xs.labels ? P.l + (i + 0.5) * (W - P.l - P.r) / xs.labels.length : X(v); const s = xs.labels ? String(v).slice(0, 14) : xfmt(v); cx.fillText(s, x, H - P.b + 18); });
  cx.fillStyle = css("--tx"); cx.font = "600 13px system-ui"; cx.fillText(xlab, (P.l + W - P.r) / 2, H - 12);
  cx.save(); cx.translate(16, (P.t + H - P.b) / 2); cx.rotate(-Math.PI / 2); cx.fillText(ylab, 0, 0); cx.restore();
  return { X, Y, P };
}
function draw() {
  if (!data) return; const type = $("#ctype").value, xi = +$("#cx").value, yi = +$("#cy").value, xc = data.cols[xi], yc = data.cols[yi], agg = $("#agg").value;
  $("#cyWrap").hidden = type === "hist" || (type === "bar" && agg === "count"); $("#aggWrap").hidden = type !== "bar";
  const note = $("#chartNote"), ac = css("--ac"); $("#tip").hidden = true; plot = null;
  const numeric = c => c.type === "num" || c.type === "date";
  if (type === "hist") {
    if (xc.type !== "num" || !xc.hist) { axes(nice(0, 1), nice(0, 1), "", "", nf, nf); note.textContent = t("needNum"); return; }
    const h = xc.hist, st = xc.stats, B = h.length, w = (st.max - st.min) / B || 1, ys = nice(0, Math.max(...h)), xs = nice(st.min, st.max);
    const { X, Y } = axes(xs, ys, xc.name, t("ag").count, v => nf(v), v => nf(v, 0));
    cx.fillStyle = ac; h.forEach((v, i) => { const x0 = X(st.min + i * w), x1 = X(st.min + (i + 1) * w); cx.fillRect(x0 + 1, Y(v), Math.max(1, x1 - x0 - 2), Y(0) - Y(v)); });
    note.textContent = t("histNote", { n: nf(st.count, 0), b: B }); aria(type, xc, { name: t("ag").count }); return;
  }
  if (type === "bar") {
    const groups = new Map(); for (let i = 0; i < data.rows; i++) { let k = xc.values[i]; if (k == null || (typeof k === "number" && Number.isNaN(k))) continue; k = fval(xc, k); const g = groups.get(k) || { n: 0, s: 0, c: 0 }; g.n++; const y = yc.values[i]; if (typeof y === "number" && !Number.isNaN(y)) { g.s += y; g.c++; } groups.set(k, g); }
    if (agg !== "count" && !numeric(yc)) { axes(nice(0, 1), nice(0, 1), "", "", nf, nf); note.textContent = t("needNum"); return; }
    const vals = [...groups].map(([k, g]) => [k, agg === "count" ? g.n : agg === "sum" ? g.s : g.c ? g.s / g.c : NaN]).filter(x => Number.isFinite(x[1])).sort((a, b) => b[1] - a[1]), top = vals.slice(0, 25);
    const ys = nice(Math.min(0, ...top.map(x => x[1])), Math.max(0, ...top.map(x => x[1]))), xs = { labels: top.map(x => x[0]) };
    const { Y, P } = axes(xs, ys, xc.name, agg === "count" ? t("ag").count : `${t("ag")[agg].replace(/Y$/, "")}${yc.name}`, v => v, v => nf(v));
    const bw = (cv.width - P.l - P.r) / top.length; cx.fillStyle = ac;
    top.forEach(([k, v], i) => { const y0 = Y(0), y1 = Y(v); cx.fillRect(P.l + i * bw + bw * 0.12, Math.min(y0, y1), bw * 0.76, Math.abs(y1 - y0)); });
    plot = { kind: "bar", top, bw, P }; note.textContent = t("barNote", { n: top.length, m: vals.length }); aria(type, xc, agg === "count" ? { name: t("ag").count } : yc); return;
  }
  if (!numeric(xc) || !numeric(yc)) { axes(nice(0, 1), nice(0, 1), "", "", nf, nf); note.textContent = t("needNum"); return; }
  let pts = []; for (let i = 0; i < data.rows; i++) { const x = xc.values[i], y = yc.values[i]; if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y, i]); }
  if (type === "line") { const m = new Map(); for (const [x, y] of pts) { const g = m.get(x) || [0, 0]; g[0] += y; g[1]++; m.set(x, g); } pts = [...m].map(([x, g]) => [x, g[0] / g[1]]).sort((a, b) => a[0] - b[0]); }
  if (!pts.length) { axes(nice(0, 1), nice(0, 1), "", "", nf, nf); note.textContent = t("needNum"); return; }
  const xmin = Math.min(...pts.map(p => p[0])), xmax = Math.max(...pts.map(p => p[0])), ymin = Math.min(...pts.map(p => p[1])), ymax = Math.max(...pts.map(p => p[1]));
  const xs = xc.type === "date" ? { lo: xmin, hi: xmax, ticks: dateTicks(xmin, xmax) } : nice(xmin, xmax), ys = nice(ymin, ymax);
  const xfmt = xc.type === "date" ? v => fdate(v).slice(0, (xmax - xmin) > 3 * 365 * 864e5 ? 4 : 7) : v => nf(v), { X, Y, P } = axes(xs, ys, xc.name, yc.name, xfmt, v => nf(v));
  if (type === "line") { cx.strokeStyle = ac; cx.lineWidth = pts.length > 600 ? 1 : 2; cx.beginPath(); pts.forEach(([x, y], i) => cx[i ? "lineTo" : "moveTo"](X(x), Y(y))); cx.stroke(); note.textContent = t("lineNote", { n: nf(pts.length, 0) }); }
  else {
    cx.fillStyle = ac; cx.globalAlpha = pts.length > 2000 ? 0.35 : 0.75; for (const [x, y] of pts) { cx.beginPath(); cx.arc(X(x), Y(y), pts.length > 2000 ? 2 : 3.5, 0, 7); cx.fill(); } cx.globalAlpha = 1;
    const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
    let sxy = 0, sxx = 0, syy = 0; for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
    const r = sxy / Math.sqrt(sxx * syy), a = Math.abs(r), w = t("rW")[a < 0.2 ? 0 : a < 0.4 ? 1 : a < 0.7 ? 2 : 3];
    if (Number.isFinite(r)) { const b = sxy / sxx, c0 = my - b * mx; cx.save(); cx.beginPath(); cx.rect(P.l, P.t, cv.width - P.l - P.r, cv.height - P.t - P.b); cx.clip(); cx.strokeStyle = css("--ac2"); cx.lineWidth = 2; cx.setLineDash([6, 5]); cx.beginPath(); cx.moveTo(X(xs.lo), Y(c0 + b * xs.lo)); cx.lineTo(X(xs.hi), Y(c0 + b * xs.hi)); cx.stroke(); cx.setLineDash([]); cx.restore(); }
    note.textContent = (Number.isFinite(r) ? t("rNote", { x: xc.name, y: yc.name, r: r.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), w }) + " " : "") + t("points", { n: nf(n, 0) });
  }
  plot = { kind: type, pts, X, Y, xc, yc }; aria(type, xc, yc);
}
function dateTicks(a, b) { const y0 = new Date(a).getUTCFullYear(), y1 = new Date(b).getUTCFullYear(), step = Math.max(1, Math.ceil((y1 - y0 + 1) / 8)), out = []; for (let y = y0; y <= y1 + 1; y += step) { const v = Date.UTC(y, 0, 1); if (v >= a && v <= b) out.push(v); } return out.length >= 2 ? out : [a, b]; }
function aria(type, xc, yc) { cv.setAttribute("aria-label", t("chartA", { t: t("ct")[type], x: xc.name, y: yc.name }) + " " + $("#chartNote").textContent); }
cv.addEventListener("mousemove", e => {
  const tip = $("#tip"); if (!plot) { tip.hidden = true; return; }
  const r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * cv.width, my = (e.clientY - r.top) / r.height * cv.height;
  let html = null;
  if (plot.kind === "bar") { const i = Math.floor((mx - plot.P.l) / plot.bw); if (i >= 0 && i < plot.top.length) html = `<b>${E(plot.top[i][0])}</b>: ${E(nf(plot.top[i][1]))}`; }
  else { let best = null, bd = 400; for (const p of plot.pts) { const d = (plot.X(p[0]) - mx) ** 2 + (plot.kind === "line" ? 0 : (plot.Y(p[1]) - my) ** 2); if (d < bd) { bd = d; best = p; } } if (best) html = `${E(plot.xc.name)}: <b>${E(fval(plot.xc, best[0]))}</b><br>${E(plot.yc.name)}: <b>${E(nf(best[1]))}</b>${best[2] != null && data.cols[0].type === "text" ? `<br>${E(String(data.cols[0].values[best[2]] ?? ""))}` : ""}`; }
  if (!html) { tip.hidden = true; return; }
  tip.innerHTML = html; tip.hidden = false; const wr = cv.parentElement.getBoundingClientRect();
  tip.style.left = Math.min(wr.width - tip.offsetWidth - 4, e.clientX - wr.left + 12) + "px"; tip.style.top = (e.clientY - wr.top + 12) + "px";
});
cv.addEventListener("mouseleave", () => { $("#tip").hidden = true; });

/* ---------- table ---------- */
const MAXROWS = 200;
function table() {
  const d = data; $("#tableCard").hidden = false;
  let idx = Array.from({ length: d.rows }, (_, i) => i);
  const f = $("#filter").value.trim().toLowerCase();
  if (f) idx = idx.filter(i => d.cols.some(c => fval(c, c.values[i]).toLowerCase().includes(f)));
  if (sortCol >= 0) { const c = d.cols[sortCol]; idx.sort((a, b) => { const x = c.values[a], y = c.values[b], nx = x == null || Number.isNaN(x), ny = y == null || Number.isNaN(y); if (nx || ny) return nx - ny; return (typeof x === "number" ? x - y : String(x).localeCompare(String(y), KIT.lang)) * sortDir; }); }
  $("#tbl").innerHTML = `<thead><tr>${d.cols.map((c, i) => `<th scope="col" aria-sort="${i === sortCol ? (sortDir > 0 ? "ascending" : "descending") : "none"}"><button type="button" data-c="${i}" aria-label="${E(t("sortA", { c: c.name }))}">${E(c.name)}${i === sortCol ? (sortDir > 0 ? " ▲" : " ▼") : ""}</button></th>`).join("")}</tr></thead>
    <tbody>${idx.slice(0, MAXROWS).map(i => `<tr>${d.cols.map(c => { const v = c.values[i], na = v == null || (typeof v === "number" && Number.isNaN(v)); return `<td class="${c.type === "num" ? "num" : ""}${na ? " na" : ""}">${na ? "–" : E(fval(c, v))}</td>`; }).join("")}</tr>`).join("")}</tbody>`;
  $("#tblInfo").textContent = t("tblInfo", { n: nf(Math.min(MAXROWS, idx.length), 0), m: nf(idx.length, 0) });
}
$("#tbl").addEventListener("click", e => { const b = e.target.closest("[data-c]"); if (!b) return; const c = +b.dataset.c; sortDir = sortCol === c ? -sortDir : 1; sortCol = c; table(); });
let ft = 0; $("#filter").addEventListener("input", () => { clearTimeout(ft); ft = setTimeout(table, 200); });
new MutationObserver(() => data && (summary(), draw())).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
KIT.i18n(D, () => { if (data) { summary(); const s = [$("#ctype").value, $("#cx").value, $("#cy").value, $("#agg").value]; setupChart(); [$("#ctype").value, $("#cx").value, $("#cy").value, $("#agg").value] = s; draw(); table(); } });
