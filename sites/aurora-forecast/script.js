const $ = s => document.querySelector(s), E = KIT.esc;
// approx Kp needed for aurora overhead/on northern horizon (geomagnetic latitude based)
const CITIES = [["Kiruna",67.86,20.23,1],["Abisko",68.35,18.83,1],["Luleå",65.58,22.15,2],["Skellefteå",64.75,20.95,3],["Umeå",63.83,20.26,3],["Östersund",63.18,14.64,3],["Sundsvall",62.39,17.31,4],["Falun",60.61,15.63,4],["Uppsala",59.86,17.64,5],["Stockholm",59.33,18.07,5],["Karlstad",59.38,13.5,5],["Örebro",59.27,15.21,5],["Linköping",58.41,15.62,5],["Visby",57.64,18.3,6],["Göteborg",57.71,11.97,6],["Växjö",56.88,14.81,6],["Malmö",55.6,13.0,6]];
const D = {
  sv:{title:"Norrskensprognos",h:"Norrskensprognos",back:"← Alla sidor",loading:"Hämtar rymdväder …",kpH:"Kp-index: senaste dygnen och prognos",citiesH:"Chans i svenska städer",when:"Tidpunkt",tonightH:"I kväll där du är",tipsH:"Tips för att se norrsken",credit:"Data: NOAA Space Weather Prediction Center · väder: Open-Meteo.",
    kpNow:"Kp just nu",lvl:["Lugnt","Lugnt","Lite aktivt","Aktivt","Aktivt","Geomagnetisk storm (G1)","Stark storm (G2)","Kraftig storm (G3)","Svår storm (G4)","Extrem storm (G5)"],
    wind:"Solvind {v} km/s",bz:"Bz {v} nT",bzS:"(negativt Bz = bättre)",maxNext:"Högsta Kp kommande 24 h: {k}",obs:"Uppmätt",pred:"Prognos",nowL:"Nu",
    ch:["Låg","Möjlig","Bra","Mycket bra"],need:"kräver Kp {k}",
    clouds:"Molnighet i kväll (21–01)",dark:"Mörkt",sunset:"Solnedgång {t}",kpT:"Högsta Kp i kväll",verd:["Små chanser i kväll.","Möjligt om det är klart – titta mot norr.","Goda chanser! Gå ut och titta mot norr.","Mycket goda chanser – norrsken kan synas högt på himlen!"],cloudy:"… men det är mycket moln.",noWx:"Kunde inte hämta väder.",
    tips:["Bästa tiden är oftast 21–02 lokal tid.","Gå bort från stadens ljus och titta mot norr.","Ge ögonen 15–20 minuter att vänja sig vid mörkret.","Mobilkameran ser ofta mer än ögat – prova nattläge eller lång exponering.","Kp är ett mått 0–9 på hur stört jordens magnetfält är. Ju högre Kp, desto längre söderut syns norrskenet."],
    err:"Kunde inte hämta data från NOAA."},
  en:{title:"Aurora forecast",h:"Aurora forecast",back:"← All sites",loading:"Loading space weather …",kpH:"Kp index: recent days and forecast",citiesH:"Chance in Swedish cities",when:"Time",tonightH:"Tonight where you are",tipsH:"Tips for seeing the aurora",credit:"Data: NOAA Space Weather Prediction Center · weather: Open-Meteo.",
    kpNow:"Kp now",lvl:["Quiet","Quiet","Unsettled","Active","Active","Geomagnetic storm (G1)","Strong storm (G2)","Severe storm (G3)","Very severe storm (G4)","Extreme storm (G5)"],
    wind:"Solar wind {v} km/s",bz:"Bz {v} nT",bzS:"(negative Bz = better)",maxNext:"Highest Kp next 24 h: {k}",obs:"Observed",pred:"Forecast",nowL:"Now",
    ch:["Low","Possible","Good","Very good"],need:"needs Kp {k}",
    clouds:"Cloud cover tonight (21–01)",dark:"Dark",sunset:"Sunset {t}",kpT:"Highest Kp tonight",verd:["Low chances tonight.","Possible if the sky is clear – look north.","Good chances! Go out and look north.","Very good chances – the aurora may be high in the sky!"],cloudy:"… but it is very cloudy.",noWx:"Could not load the weather.",
    tips:["The best time is usually 21–02 local time.","Get away from city lights and look north.","Give your eyes 15–20 minutes to adapt to the dark.","A phone camera often sees more than the eye – try night mode or long exposure.","Kp is a 0–9 measure of how disturbed Earth's magnetic field is. The higher the Kp, the further south the aurora is visible."],
    err:"Could not load data from NOAA."}
};
const t = (k, v) => KIT.t(k, v);
let kp = [], wind = null, mag = null, city = KIT.store.get("af-city", "Stockholm"), wx = null;
const kpColDark = k => k >= 7 ? "#ff5b6b" : k >= 5 ? "#ff9a4d" : k >= 4 ? "#ffd84d" : k >= 3 ? "#9be38f" : "#46e0a0";
/* text on a light page needs darker shades of the same scale */
const kpCol = k => document.documentElement.dataset.theme === "light" ? (k >= 7 ? "#c42c3d" : k >= 5 ? "#c25a00" : k >= 4 ? "#9a7400" : k >= 3 ? "#3d8a33" : "#13875a") : kpColDark(k);
const utc = s => new Date(s.replace(" ", "T") + (s.endsWith("Z") ? "" : "Z"));
const chance = (k, need) => k >= need + 1 ? 3 : k >= need ? 2 : k >= need - 1 ? 1 : 0;
const chCol = ["#33415c", "#ffd84d", "#9be38f", "#46e0a0"];
const chText = ch => ch === 0 ? "var(--mu)" : document.documentElement.dataset.theme === "light" ? ["", "#9a7400", "#3d8a33", "#13875a"][ch] : chCol[ch];
const fk = k => (+k).toLocaleString(KIT.lang, { maximumFractionDigits:1 });
async function load(){
  try {
    const [f, w, m] = await Promise.all([fetch("https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json").then(r => r.json()), fetch("https://services.swpc.noaa.gov/products/summary/solar-wind-speed.json").then(r => r.json()).catch(() => null), fetch("https://services.swpc.noaa.gov/products/summary/solar-wind-mag-field.json").then(r => r.json()).catch(() => null)]);
    // tolerate both object-array and legacy array-of-arrays format
    kp = (Array.isArray(f[0]) ? f.slice(1).map(r => ({ time_tag:r[0], kp:+r[1], observed:r[2] })) : f).map(x => ({ at:utc(x.time_tag), kp:+x.kp, pred:x.observed !== "observed" }));
    wind = w && (w[0] || w).proton_speed; mag = m && (m[0] || m).bz_gsm;
  } catch (e) { $("#now").innerHTML = `<p class="bad">${E(t("err"))}</p>`; return; }
  render(); weather();
}
function curIdx(){ const now = Date.now(); let i = kp.findIndex(x => +x.at > now) - 1; return i < 0 ? (kp.length ? kp.length - 1 : 0) : i; }
function render(){
  if (!kp.length) return;
  const i = curIdx(), k = kp[i].kp, lv = Math.min(9, Math.round(k));
  const next = kp.slice(i, i + 9).reduce((a, x) => Math.max(a, x.kp), 0);
  $("#now").innerHTML = `<div class="big" style="border-color:${kpColDark(k)};box-shadow:0 0 40px ${kpColDark(k)}55"><div><b>${fk(k)}</b><span>${E(t("kpNow"))}</span></div></div><div><h1>${E(t("lvl")[lv])}</h1><div class="kv">${wind ? `<span>💨 <b>${E(t("wind", { v:wind }))}</b></span>` : ""}${mag != null ? `<span>🧲 <b>${E(t("bz", { v:mag }))}</b> ${E(t("bzS"))}</span>` : ""}<span>📈 <b>${E(t("maxNext", { k:fk(next) }))}</b></span></div></div>`;
  let lastDay = "";
  $("#chart").innerHTML = [1, 3, 5, 7, 9].map(v => `<div class="ln" style="bottom:${v / 9 * 100}%">${v}</div>`).join("") + kp.map((x, j) => { const d = x.at.toLocaleDateString(KIT.lang, { weekday:"short", day:"numeric" }); const lab = d !== lastDay ? `<span class="day">${E(d)}</span>` : ""; lastDay = d; return `<div class="c ${x.pred ? "pred" : ""} ${j === i ? "nowc" : ""}" style="height:${Math.max(2, x.kp / 9 * 100)}%;background-color:${kpColDark(x.kp)}" title="${E(x.at.toLocaleString(KIT.lang, { weekday:"short", hour:"2-digit", minute:"2-digit" }))}: Kp ${fk(x.kp)}">${lab}</div>`; }).join("");
  $("#legend").innerHTML = `<i style="background:#46e0a0"></i>${E(t("obs"))} <i style="background:#46e0a0;opacity:.5"></i>${E(t("pred"))} <i style="outline:2px solid #fff;background:none"></i>${E(t("nowL"))}`;
  const sv = $("#slot").value;
  const slots = kp.slice(i).filter((x, j) => j === 0 || [18, 21, 0].includes(x.at.getUTCHours())).slice(0, 7);
  $("#slot").innerHTML = slots.map((x, j) => `<option value="${+x.at}">${E(j === 0 ? t("nowL") : x.at.toLocaleString(KIT.lang, { weekday:"short", hour:"2-digit", minute:"2-digit" }))} · Kp ${fk(x.kp)}</option>`).join("");
  if (slots.some(x => String(+x.at) === sv)) $("#slot").value = sv;
  cities();
}
function cities(){
  const sk = kp.find(x => String(+x.at) === $("#slot").value) || kp[curIdx()];
  $("#cities").innerHTML = CITIES.map(([n, , , need]) => { const c = chance(sk.kp, need); return `<tr><td>${E(n)}</td><td class="muted small">${E(t("need", { k:need }))}</td><td><span class="pill" style="background:${chCol[c]};${c ? "" : "color:#c9d4ea"}">${E(t("ch")[c])}</span></td></tr>`; }).join("");
}
async function weather(){
  const c = CITIES.find(x => x[0] === city) || CITIES[9];
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c[1]}&longitude=${c[2]}&hourly=cloud_cover&daily=sunset&timezone=Europe%2FStockholm&forecast_days=2`);
    if (!r.ok) throw 0; wx = await r.json();
  } catch (e) { wx = null; }
  tonight();
}
function tonight(){
  const c = CITIES.find(x => x[0] === city) || CITIES[9];
  const today = new Date().toLocaleDateString("sv-SE", { timeZone:"Europe/Stockholm" });
  // tonight window 21–01 Swedish time ≈ 20–00 UTC (winter)
  const base = Date.parse(today + "T18:00:00Z"), win = kp.filter(x => +x.at >= base && +x.at <= base + 6 * 36e5);
  const kT = win.length ? Math.max(...win.map(x => x.kp)) : kp[curIdx()].kp;
  let cloud = null, sunset = null;
  if (wx) { const idx = wx.hourly.time.map((tt, j) => [tt, j]).filter(([tt]) => (tt.startsWith(today) && +tt.slice(11, 13) >= 21) || tt.slice(0, 10) > today && +tt.slice(11, 13) <= 1).map(([, j]) => j); if (idx.length) cloud = Math.round(idx.reduce((a, j) => a + wx.hourly.cloud_cover[j], 0) / idx.length); sunset = wx.daily.sunset[0].slice(11, 16); }
  const ch = chance(kT, c[3]);
  $("#tonight").innerHTML = `<dl><dt>${E(t("kpT"))}</dt><dd><b style="color:${kpCol(kT)}">${fk(kT)}</b> (${E(t("need", { k:c[3] }))})</dd>${cloud != null ? `<dt>${E(t("clouds"))}</dt><dd>${cloud < 30 ? "✨" : cloud < 70 ? "⛅" : "☁️"} ${cloud} %</dd>` : `<dt></dt><dd class="muted">${E(t("noWx"))}</dd>`}${sunset ? `<dt>${E(t("dark"))}</dt><dd>${E(t("sunset", { t:sunset }))}</dd>` : ""}</dl><p class="verdict" style="color:${chText(ch)}">${E(t("verd")[ch])}${cloud != null && cloud >= 75 && ch ? " " + E(t("cloudy")) : ""}</p>`;
}
$("#city").innerHTML = CITIES.map(c => `<option>${E(c[0])}</option>`).join(""); $("#city").value = city;
$("#city").addEventListener("change", () => { city = $("#city").value; KIT.store.set("af-city", city); weather(); });
$("#slot").addEventListener("change", cities);
KIT.i18n(D, () => { render(); if (kp.length) tonight(); $("#tips").innerHTML = t("tips").map(x => `<li>${E(x)}</li>`).join(""); });
addEventListener("kit-theme", () => { if (kp.length) tonight(); });
load(); setInterval(() => { if (!document.hidden) load(); }, 15 * 6e4);
