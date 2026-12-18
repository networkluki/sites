/* Sveriges väder förr: SMHI monthly mean temperatures for five long series and daily means for Stockholm since 1859
   (bundled in data.js). Views: annual means, climate stripes, one month across the years, and "this date in history". */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Sveriges väder förr", h: "Sveriges väder förr", back: "← Alla sidor", h1: "Sveriges väder förr",
    lead: "I Lund har temperaturen mätts sedan 1753 och i Stockholm sedan 1756. Här kan du se hur varmt det har varit år för år, hur varje månad har förändrats och hur dagens datum brukar vara.",
    stL: "Mätstation", tab: { year: "År för år", stripes: "Klimatrandar", month: "Månad för månad", today: "Idag förr" },
    vH: { year: "Årsmedeltemperatur i {s}", stripes: "Klimatrandar för {s}", month: "{m} i {s} genom åren", today: "Den {d} i Stockholm sedan {y}" },
    monthL: "Månad", dayL: "Datum", months: ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"],
    note: { year: "Stapeln visar årets medeltemperatur, färgad efter skillnaden mot 1961–1990. Linjen är ett glidande medelvärde över 10 år.", stripes: "Ett streck per år från {a} till {b}. Blått är kallare och rött varmare än medel för 1961–1990.", month: "Varje punkt är månadens medeltemperatur. Linjen är ett glidande medelvärde över 30 år.", today: "Varje punkt är dygnets medeltemperatur det datumet ett visst år. Linjen är ett glidande medelvärde över 30 år.", onlySthlm: "Dygnsvärden finns bara för Stockholm, så den här vyn visar alltid Stockholm." },
    st: { n6190: "Medel 1961–1990", n9120: "Medel 1991–2020", diff: "Skillnad", warm: "Varmaste året", cold: "Kallaste året", last: "Senaste 12 månaderna", since: "Mätt sedan", recW: "Varmast", recC: "Kallast", avg: "Medel 1991–2020", latest: "Senast" },
    deg: "{v} °C", vs: "{v} °C mot 1991–2020", yrs: "{n} hela år", tipY: "{y}: {v} °C", tipD: "{y}: {v} °C",
    cvA: "{v}. {n}",
    aboutH: "Om mätningarna",
    a1: "Värdena är månadsmedeltemperaturer från SMHI:s öppna data, och dygnsmedeltemperaturer för Stockholm. De äldsta mätningarna gjordes med andra instrument och på andra platser än i dag. SMHI har kvalitetskontrollerat dem, men små skillnader mellan olika tider finns kvar.",
    a2: "Ett år räknas bara om alla tolv månader finns. Normalperioder är 30-årsmedelvärden som SMHI använder för att jämföra: 1961–1990 och 1991–2020.",
    a3: "Klimatrandarna är en idé från klimatforskaren Ed Hawkins: ett streck per år, blått för kallare och rött för varmare än normalperioden 1961–1990.",
    a4: "Källa: SMHI, öppna data (licens CC BY 4.0). Stockholm är station 98210, som fortsätter som 98230. Datan hämtades när sidan byggdes." },
  en: { title: "Sweden's weather in the past", h: "Sweden's weather in the past", back: "← All sites", h1: "Sweden's weather in the past",
    lead: "Temperature has been measured in Lund since 1753 and in Stockholm since 1756. See how warm it has been year by year, how each month has changed and what today's date is usually like.",
    stL: "Weather station", tab: { year: "Year by year", stripes: "Climate stripes", month: "Month by month", today: "This day in history" },
    vH: { year: "Annual mean temperature in {s}", stripes: "Climate stripes for {s}", month: "{m} in {s} over the years", today: "{d} in Stockholm since {y}" },
    monthL: "Month", dayL: "Date", months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    note: { year: "Each bar is the year's mean temperature, coloured by the difference from 1961–1990. The line is a 10-year moving average.", stripes: "One stripe per year from {a} to {b}. Blue is colder and red warmer than the 1961–1990 average.", month: "Each point is the month's mean temperature. The line is a 30-year moving average.", today: "Each point is the day's mean temperature on that date in a given year. The line is a 30-year moving average.", onlySthlm: "Daily values exist only for Stockholm, so this view always shows Stockholm." },
    st: { n6190: "Mean 1961–1990", n9120: "Mean 1991–2020", diff: "Difference", warm: "Warmest year", cold: "Coldest year", last: "Last 12 months", since: "Measured since", recW: "Warmest", recC: "Coldest", avg: "Mean 1991–2020", latest: "Latest" },
    deg: "{v} °C", vs: "{v} °C vs 1991–2020", yrs: "{n} full years", tipY: "{y}: {v} °C", tipD: "{y}: {v} °C",
    cvA: "{v}. {n}",
    aboutH: "About the measurements",
    a1: "The values are monthly mean temperatures from SMHI's open data, and daily mean temperatures for Stockholm. The oldest measurements were made with different instruments and in different places from today. SMHI has quality-checked them, but small differences between periods remain.",
    a2: "A year only counts if all twelve months exist. Normal periods are 30-year averages that SMHI uses for comparison: 1961–1990 and 1991–2020.",
    a3: "The climate stripes are an idea from climate scientist Ed Hawkins: one stripe per year, blue for colder and red for warmer than the 1961–1990 normal.",
    a4: "Source: SMHI open data (licence CC BY 4.0). Stockholm is station 98210, continued as 98230. The data was fetched when the page was built." }
};
const WX = window.WX, now = new Date();
let st = KIT.store.get("wh:state", { s: "stockholm", v: "year", m: now.getMonth(), d: null });
const loc = () => KIT.lang === "sv" ? "sv-SE" : "en-GB", nf = (v, d = 1) => v.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
const station = () => WX.stations.find(s => s.key === st.s) || WX.stations[0];
function annual(s) { const out = []; s.m.forEach((r, i) => { if (r.every(v => v != null)) out.push([s.y0 + i, r.reduce((a, b) => a + b, 0) / 12]); }); return out; }
const meanOf = (arr, a, b) => { const x = arr.filter(([y]) => y >= a && y <= b).map(p => p[1]); return x.length ? x.reduce((p, q) => p + q, 0) / x.length : NaN; };
function moving(arr, w) { return arr.map(([y], i) => { const x = arr.filter(([yy]) => yy > y - w && yy <= y).map(p => p[1]); return x.length >= w * 0.7 ? [y, x.reduce((p, q) => p + q, 0) / x.length] : null; }).filter(Boolean); }
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function anomColor(a) { // diverging blue-white-red, ±2.5 °C
  const u = Math.max(-1, Math.min(1, a / 2.5)), B = [33, 102, 172], W = [247, 247, 247], R = [178, 24, 43], c = u < 0 ? W.map((w, i) => w + (B[i] - w) * -u) : W.map((w, i) => w + (R[i] - w) * u);
  return `rgb(${c.map(Math.round).join(",")})`;
}
const cv = $("#cv"), cx = cv.getContext("2d"); let hover = null;
function axes(xs, ys, yfmt) {
  const W = cv.width, H = cv.height, P = { l: 56, r: 14, t: 14, b: 30 };
  cx.clearRect(0, 0, W, H); cx.font = "12.5px system-ui"; cx.fillStyle = css("--mu"); cx.strokeStyle = css("--ln"); cx.lineWidth = 1;
  const X = v => P.l + (v - xs[0]) / (xs[1] - xs[0]) * (W - P.l - P.r), Y = v => H - P.b - (v - ys[0]) / (ys[1] - ys[0]) * (H - P.t - P.b);
  const step = (ys[1] - ys[0]) > 20 ? 5 : (ys[1] - ys[0]) > 8 ? 2 : 1;
  for (let v = Math.ceil(ys[0] / step) * step; v <= ys[1]; v += step) { cx.beginPath(); cx.moveTo(P.l, Y(v)); cx.lineTo(W - P.r, Y(v)); cx.stroke(); cx.textAlign = "right"; cx.fillText(yfmt(v), P.l - 6, Y(v) + 4); }
  const ystep = (xs[1] - xs[0]) > 150 ? 25 : 10; cx.textAlign = "center"; for (let y = Math.ceil(xs[0] / ystep) * ystep; y <= xs[1]; y += ystep) cx.fillText(String(y), X(y), H - 10);
  return { X, Y, P };
}
function drawLine(pts, X, Y, color, w = 2.5) { cx.strokeStyle = color; cx.lineWidth = w; cx.beginPath(); pts.forEach(([x, y], i) => cx[i ? "lineTo" : "moveTo"](X(x), Y(y))); cx.stroke(); }
function view() {
  const s = station(), V = st.v, S = t("st"); hover = null; $("#tip").hidden = true;
  $$("#tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.v === V));
  if (V === "today" && st.s !== "stockholm") { /* daily values only exist for Stockholm */ }
  const ann = annual(s), n1 = meanOf(ann, 1961, 1990), n2 = meanOf(ann, 1991, 2020);
  let statRows = [], note = t("note")[V], label = "";
  if (V === "year" || V === "stripes") {
    $("#vH").textContent = t("vH")[V].replace("{s}", s.name); $("#sub").innerHTML = "";
    const lo = Math.floor(Math.min(...ann.map(p => p[1]))) - 1, hi = Math.ceil(Math.max(...ann.map(p => p[1]))) + 1, xs = [ann[0][0] - 1, ann[ann.length - 1][0] + 1];
    if (V === "year") {
      const { X, Y } = axes(xs, [lo, hi], v => v + " °C"), bw = Math.max(1, X(1) - X(0) - 1);
      ann.forEach(([y, v]) => { cx.fillStyle = anomColor(v - n1); cx.fillRect(X(y) - bw / 2, Y(v), bw, Y(lo) - Y(v)); });
      drawLine(moving(ann, 10), X, Y, css("--tx"), 2.5); hover = { pts: ann, X, Y, kind: "y" };
    } else {
      const W = cv.width, H = cv.height, w = W / ann.length; cx.clearRect(0, 0, W, H);
      ann.forEach(([y, v], i) => { cx.fillStyle = anomColor(v - n1); cx.fillRect(Math.floor(i * w), 0, Math.ceil(w) + 1, H - 26); });
      cx.fillStyle = css("--mu"); cx.font = "12.5px system-ui"; cx.textAlign = "center"; for (let y = Math.ceil(ann[0][0] / 25) * 25; y <= ann[ann.length - 1][0]; y += 25) cx.fillText(String(y), ((y - ann[0][0]) + 0.5) * w, H - 8);
      hover = { pts: ann, X: y => (y - ann[0][0] + 0.5) * w, Y: () => 0, kind: "s" }; note = note.replace("{a}", ann[0][0]).replace("{b}", ann[ann.length - 1][0]);
    }
    const warm = ann.reduce((a, b) => b[1] > a[1] ? b : a), cold = ann.reduce((a, b) => b[1] < a[1] ? b : a);
    const flat = s.m.flat(), lastIdx = flat.map((v, i) => v != null ? i : -1).filter(i => i >= 0).pop(), last12 = flat.slice(lastIdx - 11, lastIdx + 1), l12 = last12.every(v => v != null) ? last12.reduce((a, b) => a + b, 0) / 12 : NaN;
    statRows = [[S.since, String(s.y0), t("yrs", { n: ann.length })], [S.n6190, t("deg", { v: nf(n1) })], [S.n9120, t("deg", { v: nf(n2) })], [S.diff, (n2 - n1 >= 0 ? "+" : "") + t("deg", { v: nf(n2 - n1) })], [S.warm, String(warm[0]), t("deg", { v: nf(warm[1]) })], [S.cold, String(cold[0]), t("deg", { v: nf(cold[1]) })], [S.last, t("deg", { v: nf(l12) }), t("vs", { v: (l12 - n2 >= 0 ? "+" : "") + nf(l12 - n2) })]];
    label = t("vH")[V].replace("{s}", s.name);
  } else if (V === "month") {
    const m = st.m, M = t("months")[m]; $("#vH").textContent = t("vH").month.replace("{m}", M[0].toUpperCase() + M.slice(1)).replace("{s}", s.name);
    $("#sub").innerHTML = `<label class="lbl"><span>${E(t("monthL"))}</span> <select id="msel">${t("months").map((x, i) => `<option value="${i}"${i === m ? " selected" : ""}>${E(x)}</option>`).join("")}</select></label>`;
    $("#msel").addEventListener("change", e => { st.m = +e.target.value; save(); view(); });
    const pts = s.m.map((r, i) => [s.y0 + i, r[m]]).filter(p => p[1] != null), lo = Math.floor(Math.min(...pts.map(p => p[1]))) - 1, hi = Math.ceil(Math.max(...pts.map(p => p[1]))) + 1;
    const { X, Y } = axes([pts[0][0] - 1, pts[pts.length - 1][0] + 1], [lo, hi], v => v + " °C"), m1 = meanOf(pts, 1961, 1990), m2 = meanOf(pts, 1991, 2020);
    pts.forEach(([y, v]) => { cx.fillStyle = anomColor(v - m1); cx.beginPath(); cx.arc(X(y), Y(v), 3.4, 0, 7); cx.fill(); });
    drawLine(moving(pts, 30), X, Y, css("--tx"), 2.5); hover = { pts, X, Y, kind: "y" };
    const warm = pts.reduce((a, b) => b[1] > a[1] ? b : a), cold = pts.reduce((a, b) => b[1] < a[1] ? b : a), lastP = pts[pts.length - 1];
    statRows = [[S.n6190, t("deg", { v: nf(m1) })], [S.n9120, t("deg", { v: nf(m2) })], [S.diff, (m2 - m1 >= 0 ? "+" : "") + t("deg", { v: nf(m2 - m1) })], [S.recW, String(warm[0]), t("deg", { v: nf(warm[1]) })], [S.recC, String(cold[0]), t("deg", { v: nf(cold[1]) })], [S.latest, String(lastP[0]), t("deg", { v: nf(lastP[1]) })]];
    label = $("#vH").textContent;
  } else {
    const dl = WX.daily, ref = new Date(2000, 0, 1); let doy = st.d; if (doy == null) { const d0 = new Date(2000, now.getMonth(), now.getDate()); doy = Math.round((d0 - ref) / 864e5); }
    const dd = new Date(2000, 0, 1 + doy), dateTxt = `${dd.getDate()} ${t("months")[dd.getMonth()]}`;
    $("#vH").textContent = t("vH").today.replace("{d}", dateTxt[0].toUpperCase() + dateTxt.slice(1)).replace("{y}", dl.y0);
    $("#sub").innerHTML = `<label class="lbl"><span>${E(t("dayL"))}</span> <input type="date" id="dsel" value="${now.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, "0")}-${String(dd.getDate()).padStart(2, "0")}"></label>`;
    $("#dsel").addEventListener("change", e => { const v = e.target.value; if (!v) return; const [, mm, dd2] = v.split("-").map(Number); st.d = Math.round((new Date(2000, mm - 1, dd2) - ref) / 864e5); save(); view(); });
    const pts = dl.d.map((r, i) => [dl.y0 + i, r[doy]]).filter(p => p[1] != null), lo = Math.floor(Math.min(...pts.map(p => p[1]))) - 1, hi = Math.ceil(Math.max(...pts.map(p => p[1]))) + 1;
    const { X, Y } = axes([pts[0][0] - 1, pts[pts.length - 1][0] + 1], [lo, hi], v => v + " °C"), avg = meanOf(pts, 1991, 2020), m1 = meanOf(pts, 1961, 1990);
    pts.forEach(([y, v]) => { cx.fillStyle = anomColor(v - m1); cx.beginPath(); cx.arc(X(y), Y(v), 3.4, 0, 7); cx.fill(); });
    drawLine(moving(pts, 30), X, Y, css("--tx"), 2.5); hover = { pts, X, Y, kind: "y" };
    const warm = pts.reduce((a, b) => b[1] > a[1] ? b : a), cold = pts.reduce((a, b) => b[1] < a[1] ? b : a), lastP = pts[pts.length - 1];
    statRows = [[S.avg, t("deg", { v: nf(avg) })], [S.recW, String(warm[0]), t("deg", { v: nf(warm[1]) })], [S.recC, String(cold[0]), t("deg", { v: nf(cold[1]) })], [S.latest, String(lastP[0]), t("deg", { v: nf(lastP[1]) })]];
    if (st.s !== "stockholm") note = t("note").onlySthlm + " " + note;
    label = $("#vH").textContent;
  }
  $("#note").textContent = note;
  $("#stats").innerHTML = statRows.map(([k, v, sub]) => `<div><dt>${E(k)}</dt><dd>${E(v)}${sub ? `<small>${E(sub)}</small>` : ""}</dd></div>`).join("");
  cv.setAttribute("aria-label", t("cvA", { v: label, n: statRows.map(r => `${r[0]}: ${r[1]}${r[2] ? " (" + r[2] + ")" : ""}`).join(", ") }));
}
cv.addEventListener("mousemove", e => {
  const tip = $("#tip"); if (!hover) return; const r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * cv.width;
  let best = null, bd = 1e9; for (const p of hover.pts) { const d = Math.abs(hover.X(p[0]) - mx); if (d < bd) { bd = d; best = p; } }
  if (!best || bd > 12) { tip.hidden = true; return; }
  tip.textContent = t("tipY", { y: best[0], v: nf(best[1]) }); tip.hidden = false; const wr = cv.parentElement.getBoundingClientRect();
  tip.style.left = Math.min(wr.width - tip.offsetWidth - 4, e.clientX - wr.left + 12) + "px"; tip.style.top = (e.clientY - wr.top + 12) + "px";
});
cv.addEventListener("mouseleave", () => { $("#tip").hidden = true; });
function save() { KIT.store.set("wh:state", st); }
function controls() {
  $("#station").innerHTML = WX.stations.map(s => `<option value="${s.key}"${s.key === st.s ? " selected" : ""}>${E(s.name)} (${s.y0}–)</option>`).join("");
  $("#tabs").innerHTML = ["year", "stripes", "month", "today"].map(v => `<button type="button" role="tab" data-v="${v}" aria-selected="${v === st.v}">${E(t("tab")[v])}</button>`).join("");
  $$("#tabs button").forEach(b => b.addEventListener("click", () => { st.v = b.dataset.v; save(); view(); }));
}
$("#station").addEventListener("change", e => { st.s = e.target.value; save(); view(); });
new MutationObserver(view).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
KIT.i18n(D, () => { controls(); view(); });
