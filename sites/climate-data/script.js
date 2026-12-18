const $ = s => document.querySelector(s), E = KIT.esc;
const COLS = ["#5ab0ff", "#ffb35a", "#46e0a0", "#ff7a85"];
const D = {
  sv:{title:"Klimatdata",h:"Klimatdata",back:"← Alla sidor",qPh:"Sök stad, t.ex. Kiruna …",add:"Lägg till stad",stripesH:"Värmeränder",stripesTxt:"Varje rand är ett år (1950 →). Blå = kallare än medel för perioden, röd = varmare.",annualH:"Årsmedeltemperatur",monthH:"Månader: förr och nu",monthTxt:"Medeltemperatur per månad 1951–1980 (streckad) jämfört med 1995–2024 (heldragen) för första staden.",co2H:"Koldioxid i atmosfären",
    src:"Data: Open-Meteo historiskt väderarkiv (ERA5-återanalys från ECMWF) och NOAA Global Monitoring Laboratory (Mauna Loa).",
    loading:"Hämtar {c} …",err:"Kunde inte hämta data för {c}.",notFound:"Hittade ingen stad.",max:"Högst fyra städer.",
    trend:"Trend {v} °C per decennium",then:"1951–1980: {a} °C",now:"1995–2024: {b} °C",diff:"Förändring: {d} °C",warm:"Varmaste året: {y} ({v} °C)",
    co2:"{y}: {v} ppm – en ökning med {p} % sedan {y0}. Före industrialiseringen låg nivån på cirka 280 ppm.",co2Err:"Kunde inte hämta CO₂-data.",months:["jan","feb","mar","apr","maj","jun","jul","aug","sep","okt","nov","dec"],ma:"10-årsmedel"},
  en:{title:"Climate data",h:"Climate data",back:"← All sites",qPh:"Search city, e.g. Reykjavik …",add:"Add city",stripesH:"Warming stripes",stripesTxt:"Each stripe is one year (1950 →). Blue = colder than the period average, red = warmer.",annualH:"Annual mean temperature",monthH:"Months: then and now",monthTxt:"Mean temperature per month 1951–1980 (dashed) compared with 1995–2024 (solid) for the first city.",co2H:"Carbon dioxide in the atmosphere",
    src:"Data: Open-Meteo historical weather archive (ERA5 reanalysis from ECMWF) and NOAA Global Monitoring Laboratory (Mauna Loa).",
    loading:"Loading {c} …",err:"Could not load data for {c}.",notFound:"No city found.",max:"At most four cities.",
    trend:"Trend {v} °C per decade",then:"1951–1980: {a} °C",now:"1995–2024: {b} °C",diff:"Change: {d} °C",warm:"Warmest year: {y} ({v} °C)",
    co2:"{y}: {v} ppm – up {p}% since {y0}. Before industrialisation the level was about 280 ppm.",co2Err:"Could not load CO₂ data.",months:["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],ma:"10-year mean"}
};
const t = (k, v) => KIT.t(k, v);
const LAST = new Date().getUTCFullYear() - 1;
let cities = KIT.store.get("cd-cities", [{ n:"Stockholm", lat:59.33, lon:18.07 }]), data = {}, co2 = null;
const key = c => `${c.lat.toFixed(2)},${c.lon.toFixed(2)}`;
async function loadCity(c){
  const k = key(c), cache = KIT.store.get("cd-" + k, null); if (cache && cache.last === LAST) { data[k] = cache; return; }
  $("#status").textContent = t("loading", { c:c.n });
  try { const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${c.lat}&longitude=${c.lon}&start_date=1950-01-01&end_date=${LAST}-12-31&daily=temperature_2m_mean&timezone=UTC`); if (!r.ok) throw 0; const j = await r.json();
    const yr = {}, mo = {}; j.daily.time.forEach((d, i) => { const v = j.daily.temperature_2m_mean[i]; if (v == null) return; const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1; (yr[y] = yr[y] || [0, 0]); yr[y][0] += v; yr[y][1]++; const per = y >= 1951 && y <= 1980 ? "a" : y >= 1995 && y <= 2024 ? "b" : null; if (per) { const kk = per + m; (mo[kk] = mo[kk] || [0, 0]); mo[kk][0] += v; mo[kk][1]++; } });
    const years = Object.keys(yr).map(Number).filter(y => yr[y][1] > 300).sort(); const d = { last:LAST, years, annual:years.map(y => +(yr[y][0] / yr[y][1]).toFixed(2)), mA:[...Array(12)].map((_, m) => mo["a" + m] ? +(mo["a" + m][0] / mo["a" + m][1]).toFixed(2) : null), mB:[...Array(12)].map((_, m) => mo["b" + m] ? +(mo["b" + m][0] / mo["b" + m][1]).toFixed(2) : null) };
    data[k] = d; KIT.store.set("cd-" + k, d); $("#status").textContent = ""; } catch (e) { $("#status").textContent = t("err", { c:c.n }); }
}
async function loadCO2(){ try { const r = await fetch("https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_mlo.csv"); if (!r.ok) throw 0; co2 = (await r.text()).split("\n").filter(l => /^\d{4},/.test(l)).map(l => l.split(",").map(Number)).map(([y, v]) => [y, v]); } catch (e) { co2 = null; } }
function fit(c){ const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); c.width = r.width * d; c.height = r.height * d; const g = c.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, r.width, r.height); g.font = "11px system-ui"; return [g, r.width, r.height]; }
const nf = (n, d = 1) => (+n).toLocaleString(KIT.lang, { minimumFractionDigits:d, maximumFractionDigits:d });
function slope(xs, ys){ const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n; let a = 0, b = 0; xs.forEach((x, i) => { a += (x - mx) * (ys[i] - my); b += (x - mx) ** 2; }); return [a / b, my - a / b * mx]; }
function render(){
  const ready = cities.filter(c => data[key(c)]);
  $("#chips").innerHTML = cities.map((c, i) => `<span style="background:${COLS[i]}">${E(c.n)}${cities.length > 1 ? `<button type="button" data-i="${i}" aria-label="remove">✕</button>` : ""}</span>`).join("");
  $("#stripes").innerHTML = ready.map(c => { const d = data[key(c)], mean = d.annual.reduce((a, b) => a + b) / d.annual.length, sd = Math.sqrt(d.annual.reduce((a, b) => a + (b - mean) ** 2, 0) / d.annual.length) || 1;
    return `<div class="srow"><b>${E(c.n)}</b><div class="strip">${d.annual.map((v, i) => { const z = Math.max(-2.6, Math.min(2.6, (v - mean) / sd)) / 2.6; const col = z < 0 ? `rgb(${Math.round(240 + z * 200)},${Math.round(240 + z * 140)},255)` : `rgb(255,${Math.round(240 - z * 200)},${Math.round(240 - z * 220)})`; return `<i style="background:${col}" title="${d.years[i]}: ${nf(v)} °C"></i>`; }).join("")}</div></div>`; }).join("");
  // annual
  const [g, W, H] = fit($("#annual")), pad = { l:40, r:10, t:10, b:24 }; if (ready.length) {
    const all = ready.flatMap(c => data[key(c)].annual), lo = Math.floor(Math.min(...all)) - 1, hi = Math.ceil(Math.max(...all)) + 1, x = y => pad.l + (y - 1950) / (LAST - 1950) * (W - pad.l - pad.r), yv = v => H - pad.b - (v - lo) / (hi - lo) * (H - pad.t - pad.b);
    g.strokeStyle = "#ffffff12"; g.fillStyle = "#8c99b3"; for (let v = lo; v <= hi; v++) { if ((hi - lo) > 12 && v % 2) continue; g.beginPath(); g.moveTo(pad.l, yv(v)); g.lineTo(W - pad.r, yv(v)); g.stroke(); g.fillText(v + "°", 6, yv(v) + 4); } for (let y = 1950; y <= LAST; y += 10) g.fillText(y, x(y) - 12, H - 6);
    let kp = "";
    ready.forEach((c, ci) => { const d = data[key(c)], col = COLS[cities.indexOf(c)];
      g.strokeStyle = col + "66"; g.lineWidth = 1; g.beginPath(); d.years.forEach((y, i) => i ? g.lineTo(x(y), yv(d.annual[i])) : g.moveTo(x(y), yv(d.annual[i]))); g.stroke();
      g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); d.years.forEach((y, i) => { if (i < 9) return; const m = d.annual.slice(i - 9, i + 1).reduce((a, b) => a + b) / 10; i === 9 ? g.moveTo(x(y - 4.5), yv(m)) : g.lineTo(x(y - 4.5), yv(m)); }); g.stroke();
      const [s] = slope(d.years, d.annual), per = (a, b) => { const v = d.annual.filter((_, i) => d.years[i] >= a && d.years[i] <= b); return v.reduce((p, q) => p + q, 0) / v.length; }, A = per(1951, 1980), B = per(1995, 2024), wi = d.annual.indexOf(Math.max(...d.annual));
      kp += `<div style="border-left:4px solid ${col}"><b>${E(c.n)}</b>${E(t("trend", { v:(s >= 0 ? "+" : "") + nf(s * 10, 2) }))}<br>${E(t("then", { a:nf(A) }))} · ${E(t("now", { b:nf(B) }))}<br><b style="font-size:1rem;color:${B > A ? "#ff7a85" : "#5ab0ff"}">${E(t("diff", { d:(B - A >= 0 ? "+" : "") + nf(B - A) }))}</b>${E(t("warm", { y:d.years[wi], v:nf(d.annual[wi]) }))}</div>`; });
    $("#kpis").innerHTML = kp; g.fillStyle = "#8c99b3"; g.fillText("— " + t("ma"), W - 110, pad.t + 10);
  }
  // months (first city)
  const [m, MW, MH] = fit($("#month")), c0 = ready[0]; if (c0) { const d = data[key(c0)], all = d.mA.concat(d.mB).filter(v => v != null), lo = Math.floor(Math.min(...all)) - 2, hi = Math.ceil(Math.max(...all)) + 2, x = i => 34 + i / 11 * (MW - 48), y = v => MH - 22 - (v - lo) / (hi - lo) * (MH - 32);
    m.fillStyle = "#8c99b3"; t("months").forEach((n, i) => m.fillText(n, x(i) - 8, MH - 6)); for (let v = Math.ceil(lo / 5) * 5; v <= hi; v += 5) { m.fillText(v + "°", 4, y(v) + 4); m.strokeStyle = "#ffffff12"; m.beginPath(); m.moveTo(34, y(v)); m.lineTo(MW - 10, y(v)); m.stroke(); }
    [["mA", [5, 4], "#5ab0ff"], ["mB", [], "#ff7a85"]].forEach(([k, dash, col]) => { m.setLineDash(dash); m.strokeStyle = col; m.lineWidth = 2.5; m.beginPath(); d[k].forEach((v, i) => i ? m.lineTo(x(i), y(v)) : m.moveTo(x(i), y(v))); m.stroke(); }); m.setLineDash([]); }
  // co2
  const [cg, CW, CH] = fit($("#co2"));
  if (co2 && co2.length) { const y0 = co2[0][0], y1 = co2[co2.length - 1][0], lo = 300, hi = Math.ceil(co2[co2.length - 1][1] / 10) * 10 + 10, x = y => 40 + (y - y0) / (y1 - y0) * (CW - 52), y = v => CH - 22 - (v - lo) / (hi - lo) * (CH - 32);
    cg.fillStyle = "#8c99b3"; for (let v = lo; v <= hi; v += 20) { cg.fillText(v, 4, y(v) + 4); cg.strokeStyle = "#ffffff12"; cg.beginPath(); cg.moveTo(40, y(v)); cg.lineTo(CW - 10, y(v)); cg.stroke(); } for (let yy = Math.ceil(y0 / 10) * 10; yy <= y1; yy += 10) cg.fillText(yy, x(yy) - 12, CH - 6);
    cg.strokeStyle = "#ffd84d"; cg.lineWidth = 2.5; cg.beginPath(); co2.forEach(([yy, v], i) => i ? cg.lineTo(x(yy), y(v)) : cg.moveTo(x(yy), y(v))); cg.stroke();
    const [ly, lv] = co2[co2.length - 1]; $("#co2Txt").textContent = t("co2", { y:ly, v:nf(lv), p:Math.round((lv / co2[0][1] - 1) * 100), y0 }); } else $("#co2Txt").textContent = t("co2Err");
}
$("#chips").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; cities.splice(+b.dataset.i, 1); KIT.store.set("cd-cities", cities); render(); });
$("#sf").addEventListener("submit", async e => { e.preventDefault(); const q = $("#q").value.trim(); if (!q) return; if (cities.length >= 4) { $("#status").textContent = t("max"); return; }
  try { const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=${KIT.lang}`), j = await r.json(), c = j.results && j.results[0]; if (!c) { $("#status").textContent = t("notFound"); return; }
    const city = { n:c.name, lat:+c.latitude.toFixed(2), lon:+c.longitude.toFixed(2) }; cities.push(city); KIT.store.set("cd-cities", cities); $("#q").value = ""; await loadCity(city); render(); } catch (err) { $("#status").textContent = t("notFound"); } });
addEventListener("resize", render);
KIT.i18n(D, render);
(async () => { await Promise.all([...cities.map(loadCity), loadCO2()]); render(); })();
