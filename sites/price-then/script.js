/* Vad kostade det förr?: converts amounts between years with SCB's monthly CPI (July 1914 = 100, bundled in kpi.js),
   using annual averages; draws the index (log scale) and the yearly inflation. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Vad kostade det förr?", h: "Vad kostade det förr?", back: "← Alla sidor", h1: "Vad kostade det förr?",
    lead: "En hundralapp köpte mycket mer förr. Räkna om ett belopp mellan två år med konsumentprisindex (KPI) från SCB, som mäter hur priserna i en vanlig hushållsbudget har förändrats sedan 1914.",
    amountL: "Belopp i kronor", fromL: "År", toL: "Motsvarar år", swapA: "Byt plats på åren",
    ans: "{a} kr år {y1} motsvarar <b>{b} kr</b> år {y2}.", more: "Priserna var {x} gånger så höga {y2} som {y1}. Det är i snitt {p} % {dir} per år.", less: "Priserna var {x} gånger så höga {y1} som {y2}.", same: "Samma år, samma värde.",
    up: "ökning", down: "minskning", partial: "{y} (jan–{m})", bad: "Skriv ett belopp, till exempel 100.",
    exL: "Exempel:", ex1: "En hundralapp 1950", ex2: "Lön på 15 000 kr 1985", ex3: "En krona 1914", ex4: "1 000 kr i dag, värde 1980",
    iH: "Prisnivån sedan 1914", iNote: "Logaritmisk skala: varje steg uppåt är en tiodubbling. Prickarna visar åren du räknar mellan.", idxA: "Diagram över KPI 1914–{y}. Prisnivån har ökat {x} gånger.",
    fH: "Inflation år för år", inflA: "Stapeldiagram över inflationen per år 1915–{y}.",
    f: { max: "Högst inflation: {y} med {p} %.", min: "Störst prisfall: {y} med {p} %.", deflation: "Priserna sjönk under {n} år, främst under 1920- och 1930-talen men också till exempel 2009 och 2013–2015.", avg: "Sedan 1914 har inflationen i snitt varit {p} % per år.", recent: "{y}: {p} %.", total: "En vara som kostade 1 krona 1914 kostar i snitt {x} kronor i dag." },
    months: ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"],
    aboutH: "Om beräkningen",
    a1: "KPI visar hur mycket en genomsnittlig korg av varor och tjänster kostar, jämfört med ett basår. Den här serien har juli 1914 som bas (= 100) och hette från början levnadskostnadsindex. Sidan använder årsmedeltalet av månadsvärdena. För innevarande år används de månader som finns.",
    a2: "Omräkningen är belopp × KPI(år 2) / KPI(år 1). Den säger hur mycket mer eller mindre en vanlig hushållskorg kostade, inte vad en viss sak kostade. Bostäder, elektronik och resor har ändrat pris mycket mer eller mindre än genomsnittet, och lönerna har ökat snabbare än priserna.",
    a3: "Källa: SCB, tabellen ”Konsumentprisindex (KPI)/Levnadskostnadsindex utan direkta skatter och sociala förmåner, juli 1914=100”. Siffrorna hämtades när sidan byggdes och sträcker sig till" },
  en: { title: "What did it cost back then?", h: "What did it cost back then?", back: "← All sites", h1: "What did it cost back then?",
    lead: "A hundred kronor bought much more in the past. Convert an amount between two years with the consumer price index (CPI) from Statistics Sweden, which measures how the prices in an ordinary household budget have changed since 1914.",
    amountL: "Amount in kronor", fromL: "Year", toL: "Equals in year", swapA: "Swap the years",
    ans: "SEK {a} in {y1} equals <b>SEK {b}</b> in {y2}.", more: "Prices were {x} times as high in {y2} as in {y1}. That is on average {p}% {dir} per year.", less: "Prices were {x} times as high in {y1} as in {y2}.", same: "Same year, same value.",
    up: "increase", down: "decrease", partial: "{y} (Jan–{m})", bad: "Enter an amount, for example 100.",
    exL: "Examples:", ex1: "A hundred-krona note in 1950", ex2: "A salary of 15,000 in 1985", ex3: "One krona in 1914", ex4: "1,000 today, value in 1980",
    iH: "The price level since 1914", iNote: "Logarithmic scale: each step up is a tenfold increase. The dots show the years you compare.", idxA: "Chart of the CPI 1914–{y}. The price level has risen {x} times.",
    fH: "Inflation year by year", inflA: "Bar chart of inflation per year 1915–{y}.",
    f: { max: "Highest inflation: {y} at {p}%.", min: "Largest price fall: {y} at {p}%.", deflation: "Prices fell in {n} years, mainly in the 1920s and 1930s but also, for example, in 2009 and 2013–2015.", avg: "Since 1914 inflation has averaged {p}% per year.", recent: "{y}: {p}%.", total: "Something that cost 1 krona in 1914 costs on average {x} kronor today." },
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    aboutH: "About the calculation",
    a1: "The CPI shows how much an average basket of goods and services costs compared with a base period. This series has July 1914 as its base (= 100) and was originally called the cost-of-living index. The page uses the annual average of the monthly values. For the current year, the months available are used.",
    a2: "The conversion is amount × CPI(year 2) / CPI(year 1). It says how much more or less an ordinary household basket cost, not what a particular thing cost. Housing, electronics and travel have changed price much more or less than the average, and wages have risen faster than prices.",
    a3: "Source: Statistics Sweden, the table “Consumer Price Index (CPI)/Cost-of-living index excluding direct taxes and social benefits, July 1914=100”. The figures were fetched when the page was built and run to" }
};
/* annual averages from the monthly series */
const K = window.KPI, [Y0, M0] = K.start.split("M").map(Number), years = [], avg = {}, partial = {};
for (let i = 0; i < K.m.length; i += 12) {
  const y = Y0 + Math.floor(i / 12), vals = K.m.slice(i, i + 12).filter(v => v != null);
  if (vals.length) { avg[y] = vals.reduce((a, b) => a + b, 0) / vals.length; years.push(y); } // older years only have some months; the mean of those is used
}
const LAST = years[years.length - 1];
{ const tail = K.m.slice((LAST - Y0) * 12, (LAST - Y0) * 12 + 12); let lastM = -1; tail.forEach((v, i) => { if (v != null) lastM = i; }); if (lastM >= 0 && lastM < 11) partial[LAST] = lastM + 1; } // the current year so far
const loc = () => KIT.lang === "sv" ? "sv-SE" : "en-GB";
const nf = (v, d = 0) => v.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
const yl = y => partial[y] ? t("partial", { y, m: t("months")[partial[y] - 1] }) : String(y);
function parseAmount(s) { s = s.trim().replace(/\s|\u00a0/g, "").replace(/kr$/i, ""); if (KIT.lang === "sv" || /,\d{1,2}$/.test(s)) s = s.replace(/\.(?=\d{3}\b)/g, "").replace(",", "."); else s = s.replace(/,/g, ""); const v = Number(s); return Number.isFinite(v) && v >= 0 ? v : NaN; }
function calc() {
  const a = parseAmount($("#amount").value), y1 = +$("#from").value, y2 = +$("#to").value;
  KIT.store.set("pt:state", { a: $("#amount").value, y1, y2 });
  if (Number.isNaN(a)) { $("#answer").textContent = t("bad"); $("#detail").textContent = ""; drawIdx(y1, y2); return; }
  const r = avg[y2] / avg[y1], b = a * r, d = b >= 100 ? 0 : 2;
  $("#answer").innerHTML = t("ans", { a: E(nf(a, a % 1 ? 2 : 0)), y1: E(yl(y1)), b: E(nf(b, d)), y2: E(yl(y2)) });
  if (y1 === y2) $("#detail").textContent = t("same");
  else { const [lo, hi] = y1 < y2 ? [y1, y2] : [y2, y1], x = avg[hi] / avg[lo], p = (x ** (1 / (hi - lo)) - 1) * 100;
    $("#detail").textContent = y1 < y2 ? t("more", { x: nf(x, x < 10 ? 2 : 1), y1, y2, p: nf(Math.abs(p), 1), dir: p >= 0 ? t("up") : t("down") }) : t("less", { x: nf(x, x < 10 ? 2 : 1), y1, y2 }); }
  drawIdx(y1, y2);
}
/* ---------- charts ---------- */
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function frame(cv, P) { const c = cv.getContext("2d"); c.clearRect(0, 0, cv.width, cv.height); c.font = "13px system-ui"; c.fillStyle = css("--mu"); c.strokeStyle = css("--ln"); c.lineWidth = 1; return c; }
function drawIdx(y1, y2) {
  const cv = $("#idx"), P = { l: 60, r: 16, t: 14, b: 32 }, W = cv.width, H = cv.height, c = frame(cv, P);
  const lo = Math.log10(Math.min(...years.map(y => avg[y]))), hi = Math.log10(Math.max(...years.map(y => avg[y])));
  const X = y => P.l + (y - years[0]) / (LAST - years[0]) * (W - P.l - P.r), Y = v => H - P.b - (Math.log10(v) - Math.floor(lo)) / (Math.ceil(hi) - Math.floor(lo)) * (H - P.t - P.b);
  for (let e = Math.floor(lo); e <= Math.ceil(hi); e++) { const y = Y(10 ** e); c.beginPath(); c.moveTo(P.l, y); c.lineTo(W - P.r, y); c.stroke(); c.textAlign = "right"; c.fillText(nf(10 ** e), P.l - 8, y + 4); }
  c.textAlign = "center"; for (let y = 1920; y <= LAST; y += 10) c.fillText(String(y), X(y), H - 10);
  c.strokeStyle = css("--ac"); c.lineWidth = 2.5; c.beginPath(); years.forEach((y, i) => c[i ? "lineTo" : "moveTo"](X(y), Y(avg[y]))); c.stroke();
  [y1, y2].forEach((y, k) => { if (!avg[y]) return; c.fillStyle = k ? css("--ok") : css("--ac2"); c.beginPath(); c.arc(X(y), Y(avg[y]), 7, 0, 7); c.fill(); c.fillStyle = css("--tx"); c.font = "700 13px system-ui"; c.textAlign = X(y) > W - 80 ? "right" : "left"; c.fillText(String(y), X(y) + (X(y) > W - 80 ? -10 : 10), Y(avg[y]) - 10); });
  cv.setAttribute("aria-label", t("idxA", { y: LAST, x: nf(avg[LAST] / avg[years[0]], 0) }));
}
function inflation() { const out = []; for (let i = 1; i < years.length; i++) { const y = years[i]; out.push([y, (avg[y] / avg[years[i - 1]] - 1) * 100]); } return out; }
function drawInfl() {
  const cv = $("#infl"), P = { l: 50, r: 12, t: 14, b: 32 }, W = cv.width, H = cv.height, c = frame(cv, P), inf = inflation();
  const mx = Math.ceil(Math.max(...inf.map(x => x[1])) / 10) * 10, mn = Math.floor(Math.min(...inf.map(x => x[1])) / 10) * 10;
  const Y = v => H - P.b - (v - mn) / (mx - mn) * (H - P.t - P.b), bw = (W - P.l - P.r) / inf.length;
  for (let v = mn; v <= mx; v += 10) { c.beginPath(); c.moveTo(P.l, Y(v)); c.lineTo(W - P.r, Y(v)); c.stroke(); c.textAlign = "right"; c.fillText(v + " %", P.l - 6, Y(v) + 4); }
  inf.forEach(([y, p], i) => { c.fillStyle = p >= 0 ? css("--bad") : css("--ac"); const y0 = Y(0), y1 = Y(p); c.fillRect(P.l + i * bw + 0.5, Math.min(y0, y1), Math.max(1, bw - 1), Math.abs(y1 - y0)); });
  c.fillStyle = css("--mu"); c.textAlign = "center"; for (let y = 1920; y <= LAST; y += 10) c.fillText(String(y), P.l + (y - inf[0][0] + 0.5) * bw, H - 10);
  cv.setAttribute("aria-label", t("inflA", { y: LAST }));
  const F = t("f"), max = inf.reduce((a, b) => b[1] > a[1] ? b : a), min = inf.reduce((a, b) => b[1] < a[1] ? b : a), defl = inf.filter(x => x[1] < 0).length;
  const full = years.filter(y => !partial[y]), yf = full[full.length - 1], avgP = ((avg[yf] / avg[years[0]]) ** (1 / (yf - years[0])) - 1) * 100;
  const recent = inf.slice(-5).map(([y, p]) => F.recent.replace("{y}", yl(y)).replace("{p}", nf(p, 1))).join(" ");
  $("#facts").innerHTML = [F.max.replace("{y}", max[0]).replace("{p}", nf(max[1], 1)), F.min.replace("{y}", min[0]).replace("{p}", nf(min[1], 1)), F.deflation.replace("{n}", defl), F.avg.replace("{p}", nf(avgP, 1)), F.total.replace("{x}", nf(avg[LAST] / avg[1914], 0)), recent].map(s => `<li>${E(s)}</li>`).join("");
}
/* ---------- wiring ---------- */
function fill() {
  const opts = years.slice().reverse().map(y => `<option value="${y}">${E(yl(y))}</option>`).join("");
  const s = KIT.store.get("pt:state", null), f = $("#from").value || (s ? s.y1 : 1950), to = $("#to").value || (s ? s.y2 : LAST);
  $("#from").innerHTML = opts; $("#to").innerHTML = opts; $("#from").value = f; $("#to").value = to; if (s && !$("#amount").dataset.init) { $("#amount").value = s.a; $("#amount").dataset.init = 1; }
  $("#lastM").textContent = `${t("months")[(K.m.length - 1 + M0 - 1) % 12]} ${Y0 + Math.floor((K.m.length - 1 + M0 - 1) / 12)}`;
}
["#amount", "#from", "#to"].forEach(s => $(s).addEventListener("input", calc));
$("#calc").addEventListener("submit", e => { e.preventDefault(); calc(); });
$("#swap").addEventListener("click", () => { const a = $("#from").value; $("#from").value = $("#to").value; $("#to").value = a; calc(); });
$$("[data-ex]").forEach(b => b.addEventListener("click", () => { const [a, y1, y2] = b.dataset.ex.split(",").map(Number); $("#amount").value = nf(a); $("#from").value = y1 || LAST; $("#to").value = y2 || LAST; calc(); }));
new MutationObserver(() => { calc(); drawInfl(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
KIT.i18n(D, () => { fill(); calc(); drawInfl(); });
