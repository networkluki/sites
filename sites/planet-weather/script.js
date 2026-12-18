const $ = s => document.querySelector(s), E = KIT.esc;
const CITIES = [["Stockholm",59.33,18.07],["Göteborg",57.71,11.97],["Malmö",55.6,13.0],["Kiruna",67.86,20.23],["London",51.51,-0.13],["New York",40.71,-74.01],["Dubai",25.2,55.27],["Tokyo",35.68,139.69],["Sydney",-33.87,151.21],["Antarktis (Vostok)",-78.46,106.84]];
const D = {
  sv:{title:"Väder på Mars",h:"Väder på Mars",back:"← Alla sidor",loading:"Hämtar data från NASA …",chartH:"Temperatur de senaste soler (marsdygn)",nowH:"Mars just nu",cmpH:"Mars och jorden",aboutH:"Om datan",credit:"Data: NASA/JPL-Caltech, Centro de Astrobiología (CAB) · Jordens väder: Open-Meteo",
    about:"Mätningarna kommer från instrumentet REMS på NASA:s rover Curiosity, som står i Gale-kratern nära Mars ekvator. Datan publiceras med några veckors eller månaders fördröjning. En sol är ett marsdygn: 24 timmar och 39 minuter.",
    sol:"Sol {n}",measured:"Mätt {d}",hi:"Max",lo:"Min",press:"Lufttryck",ground:"Marktemperatur",sky:"Himlen",uv:"UV-strålning",sunrise:"Soluppgång",sunset:"Solnedgång",season:"Årstid",ls:"Solens longitud (Ls)",msd:"Dagens sol (beräknad)",
    seasons:["Vår","Sommar","Höst","Vinter"],hemi:"norra halvklotet",legend:"Stapeln går från dygnets lägsta till högsta temperatur. Streckad linje = 0 °C.",
    nowE:"Nu",feels:"Vind {w} m/s",err:"Kunde inte hämta data från NASA. Försök igen senare.",wErr:"Kunde inte hämta jordens väder.",
    rows:[["Medeltemperatur","−63 °C","+15 °C"],["Lufttryck","~0,6 % av jordens (≈6 hPa)","1013 hPa"],["Atmosfär","95 % koldioxid","78 % kväve, 21 % syre"],["Gravitation","3,7 m/s² (38 %)","9,8 m/s²"],["Dygn","24 h 39 min","24 h"],["År","687 dagar","365 dagar"],["Avstånd till solen","228 milj. km","150 milj. km"],["Månar","2 (Phobos, Deimos)","1"]],cols:["","Mars","Jorden"],
    sky_:{Sunny:"Soligt",Cloudy:"Molnigt"},uv_:{Low:"Låg",Moderate:"Måttlig",High:"Hög","Very_High":"Mycket hög"},pstr:{Higher:"högre än normalt",Lower:"lägre än normalt"}},
  en:{title:"Weather on Mars",h:"Weather on Mars",back:"← All sites",loading:"Loading data from NASA …",chartH:"Temperature over the last sols (Mars days)",nowH:"Mars right now",cmpH:"Mars and Earth",aboutH:"About the data",credit:"Data: NASA/JPL-Caltech, Centro de Astrobiología (CAB) · Earth weather: Open-Meteo",
    about:"The measurements come from the REMS instrument on NASA's Curiosity rover in Gale crater near the Martian equator. Data is published with a delay of weeks or months. A sol is a Mars day: 24 hours and 39 minutes.",
    sol:"Sol {n}",measured:"Measured {d}",hi:"High",lo:"Low",press:"Pressure",ground:"Ground temperature",sky:"Sky",uv:"UV radiation",sunrise:"Sunrise",sunset:"Sunset",season:"Season",ls:"Solar longitude (Ls)",msd:"Today's sol (computed)",
    seasons:["Spring","Summer","Autumn","Winter"],hemi:"northern hemisphere",legend:"Each bar spans the day's lowest to highest temperature. Dashed line = 0 °C.",
    nowE:"Now",feels:"Wind {w} m/s",err:"Could not load data from NASA. Try again later.",wErr:"Could not load Earth's weather.",
    rows:[["Average temperature","−63 °C","+15 °C"],["Air pressure","~0.6% of Earth's (≈6 hPa)","1013 hPa"],["Atmosphere","95% carbon dioxide","78% nitrogen, 21% oxygen"],["Gravity","3.7 m/s² (38%)","9.8 m/s²"],["Day","24 h 39 min","24 h"],["Year","687 days","365 days"],["Distance to the Sun","228 million km","150 million km"],["Moons","2 (Phobos, Deimos)","1"]],cols:["","Mars","Earth"],
    sky_:{Sunny:"Sunny",Cloudy:"Cloudy"},uv_:{Low:"Low",Moderate:"Moderate",High:"High","Very_High":"Very high"},pstr:{Higher:"higher than normal",Lower:"lower than normal"}}
};
const t = (k, v) => KIT.t(k, v);
let sols = [], city = KIT.store.get("pw-city", "Stockholm"), wx = null;
const num = v => v == null || v === "--" || v === "" ? null : +v;
// Mars Sol Date (Allison & McEwen) and Curiosity mission sol ≈ MSD − 49268.5 (landing 2012-08-06)
function msd(){ const jd = Date.now() / 864e5 + 2440587.5, jdtt = jd + 69.184 / 86400; return (jdtt - 2405522.0028779) / 1.0274912517; }
async function load(){
  const c = KIT.store.get("pw-cache", null);
  if (c && Date.now() - c.at < 6 * 36e5) sols = c.sols;
  else { try { const r = await fetch("https://mars.nasa.gov/rss/api/?feed=weather&category=msl&feedtype=json"); if (!r.ok) throw 0; const j = await r.json(); sols = j.soles.filter(s => num(s.max_temp) != null && num(s.min_temp) != null).slice(0, 60); KIT.store.set("pw-cache", { at:Date.now(), sols }); } catch (e) { if (c) sols = c.sols; else { $("#mars").innerHTML = `<p>${E(t("err"))}</p>`; return; } } }
  render();
}
async function weather(){
  const c = CITIES.find(x => x[0] === city) || CITIES[0];
  try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c[1]}&longitude=${c[2]}&current=temperature_2m,surface_pressure,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1&wind_speed_unit=ms`); if (!r.ok) throw 0; wx = await r.json(); } catch (e) { wx = null; }
  earth();
}
const fmt = n => n == null ? "–" : (n > 0 ? "+" : "") + Math.round(n) + " °C";
function render(){
  if (!sols.length) return; const s = sols[0];
  $("#mars").innerHTML = `<div class="big">${fmt(num(s.max_temp))}</div><div class="sub">${E(t("lo"))} ${fmt(num(s.min_temp))}</div><div class="sub">${E(t("sol", { n:s.sol }))} · ${E(t("measured", { d:new Date(s.terrestrial_date).toLocaleDateString(KIT.lang, { day:"numeric", month:"long", year:"numeric" }) }))}</div>`;
  const ls = +s.ls, si = Math.floor(((ls % 360) + 360) % 360 / 90);
  const rows = [[t("hi") + " / " + t("lo"), `${fmt(num(s.max_temp))} / ${fmt(num(s.min_temp))}`], [t("ground"), `${fmt(num(s.max_gts_temp))} / ${fmt(num(s.min_gts_temp))}`], [t("press"), `${s.pressure} Pa (${(t("pstr")[s.pressure_string] || s.pressure_string || "").toString()})`], [t("sky"), t("sky_")[s.atmo_opacity] || s.atmo_opacity], [t("uv"), t("uv_")[s.local_uv_irradiance_index] || s.local_uv_irradiance_index], [t("sunrise"), s.sunrise], [t("sunset"), s.sunset], [t("season"), `${t("seasons")[si]} (${t("hemi")})`], [t("ls"), ls + "°"], [t("msd"), "≈ " + Math.floor(msd() - 49268.5)]];
  $("#now").innerHTML = rows.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join("");
  const list = sols.slice(0, 40).reverse(), lo = Math.min(...list.map(x => num(x.min_temp))) - 5, hi = Math.max(5, ...list.map(x => num(x.max_temp))) + 5, y = v => (v - lo) / (hi - lo) * 100;
  $("#chart").innerHTML = `<div class="zero" style="bottom:${y(0)}%">0°</div>` + list.map((x, i) => `<div class="col" title="${E(t("sol", { n:x.sol }))}: ${fmt(num(x.min_temp))} … ${fmt(num(x.max_temp))}"><div class="bar" style="bottom:${y(num(x.min_temp))}%;height:${y(num(x.max_temp)) - y(num(x.min_temp))}%"></div>${i % 8 === 0 ? `<span class="lab">${E(t("sol", { n:x.sol }))}</span>` : ""}</div>`).join("");
  $("#legend").textContent = t("legend");
  $("#cmp").innerHTML = `<tr>${t("cols").map(c => `<th>${E(c)}</th>`).join("")}</tr>` + t("rows").map(r => `<tr>${r.map(c => `<td>${E(c)}</td>`).join("")}</tr>`).join("");
  earth();
}
const WMO = { 0:"☀️", 1:"🌤️", 2:"⛅", 3:"☁️", 45:"🌫️", 48:"🌫️", 51:"🌦️", 53:"🌦️", 55:"🌧️", 61:"🌧️", 63:"🌧️", 65:"🌧️", 71:"🌨️", 73:"🌨️", 75:"❄️", 80:"🌦️", 81:"🌧️", 82:"⛈️", 95:"⛈️" };
function earth(){
  $("#cityName").textContent = city;
  if (!wx || !wx.current) { $("#earth").innerHTML = `<p>${E(t("wErr"))}</p>`; return; }
  const c = wx.current, d = wx.daily;
  $("#earth").innerHTML = `<div class="big">${WMO[c.weather_code] || ""} ${fmt(c.temperature_2m)}</div><div class="sub">${E(t("hi"))} ${fmt(d.temperature_2m_max[0])} · ${E(t("lo"))} ${fmt(d.temperature_2m_min[0])}</div><div class="sub">${E(t("press"))} ${Math.round(c.surface_pressure * 100).toLocaleString(KIT.lang)} Pa · ${E(t("feels", { w:Math.round(c.wind_speed_10m) }))}</div>`;
}
$("#city").innerHTML = CITIES.map(c => `<option>${E(c[0])}</option>`).join(""); $("#city").value = city;
$("#city").addEventListener("change", () => { city = $("#city").value; KIT.store.set("pw-city", city); weather(); });
KIT.i18n(D, () => render());
load(); weather();
