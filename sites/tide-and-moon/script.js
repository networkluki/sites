const $ = s => document.querySelector(s), E = KIT.esc, R = Math.PI / 180;
const PRE = [["Stockholm",59.33,18.07,"Europe/Stockholm"],["Göteborg",57.71,11.97,"Europe/Stockholm"],["Malmö",55.6,13.0,"Europe/Stockholm"],["Kiruna",67.86,20.23,"Europe/Stockholm"],["Oslo",59.91,10.75,"Europe/Oslo"],["London",51.51,-0.13,"Europe/London"],["New York",40.71,-74.01,"America/New_York"],["Nairobi",-1.29,36.82,"Africa/Nairobi"],["Tokyo",35.68,139.69,"Asia/Tokyo"],["Sydney",-33.87,151.21,"Australia/Sydney"],["Longyearbyen",78.22,15.65,"Arctic/Longyearbyen"]];
const D = {
  sv:{title:"Sol och måne",h:"Sol och måne",back:"← Alla sidor",searchPh:"Sök stad …",search:"Sök",geo:"📍 Min plats",myPos:"Min plats",moonA:"Månens fas",sunA:"Solens bana",yearH:"Dagslängd över året",tideH:"Tidvatten och månen",nextH:"Kommande månfaser",
    tideTxt:"Månens dragningskraft lyfter havet på sidan som vetter mot månen – och på motsatt sida. Vid nymåne och fullmåne drar solen och månen i samma linje: då blir det springflod med extra stor skillnad mellan ebb och flod. Vid halvmåne drar de vinkelrätt: nipflod med liten skillnad. I Östersjön är tidvattnet bara några centimeter – vid Atlantkusten kan det vara flera meter.",
    phases:["Nymåne","Tilltagande skära","Första kvarteret","Tilltagande måne","Fullmåne","Avtagande måne","Sista kvarteret","Avtagande skära"],
    illum:"Belyst",age:"Ålder",days:"dagar",nextFull:"Nästa fullmåne",nextNew:"Nästa nymåne",sunrise:"Soluppgång",sunset:"Solnedgång",noon:"Sol högst",daylen:"Dagslängd",dawn:"Gryning (borgerlig)",dusk:"Skymning (borgerlig)",elev:"Solhöjd mitt på dagen",diff:"Jämfört med i går",
    polarDay:"Midnattssol – solen går inte ner",polarNight:"Polarnatt – solen går inte upp",cal:"Månkalender {m}",wd:["Mån","Tis","Ons","Tor","Fre","Lör","Sön"],
    spring:"🌊 Springflod – stor skillnad mellan ebb och flod",neap:"〰️ Nipflod – liten skillnad mellan ebb och flod",mid:"↔️ Mellan spring- och nipflod",
    yNote:"Kortaste dagen: {a} ({ad}) · Längsta dagen: {b} ({bd}). Den vertikala linjen är valt datum.",notFound:"Hittade ingen stad.",geoFail:"Kunde inte hämta din position.",min:"min",hr:"tim"},
  en:{title:"Sun and moon",h:"Sun and moon",back:"← All sites",searchPh:"Search city …",search:"Search",geo:"📍 My location",myPos:"My location",moonA:"Moon phase",sunA:"Sun path",yearH:"Day length over the year",tideH:"Tides and the moon",nextH:"Upcoming moon phases",
    tideTxt:"The moon's gravity lifts the ocean on the side facing the moon – and on the opposite side. At new and full moon the sun and moon pull in line: spring tides with an extra large range between low and high tide. At half moon they pull at right angles: neap tides with a small range. In the Baltic the tide is only a few centimetres – on the Atlantic coast it can be several metres.",
    phases:["New moon","Waxing crescent","First quarter","Waxing gibbous","Full moon","Waning gibbous","Last quarter","Waning crescent"],
    illum:"Illuminated",age:"Age",days:"days",nextFull:"Next full moon",nextNew:"Next new moon",sunrise:"Sunrise",sunset:"Sunset",noon:"Solar noon",daylen:"Day length",dawn:"Dawn (civil)",dusk:"Dusk (civil)",elev:"Sun height at noon",diff:"Compared with yesterday",
    polarDay:"Midnight sun – the sun doesn't set",polarNight:"Polar night – the sun doesn't rise",cal:"Moon calendar {m}",wd:["Mon","Tue","Wed","Thu","Fri","Sat","Sun"],
    spring:"🌊 Spring tide – large range between low and high tide",neap:"〰️ Neap tide – small range between low and high tide",mid:"↔️ Between spring and neap tide",
    yNote:"Shortest day: {a} ({ad}) · Longest day: {b} ({bd}). The vertical line is the chosen date.",notFound:"No city found.",geoFail:"Could not get your location.",min:"min",hr:"h"}
};
const t = (k, v) => KIT.t(k, v);
let place = KIT.store.get("tm-place", { n:"Stockholm", lat:59.33, lon:18.07, tz:"Europe/Stockholm" }), day = new Date();
const SYN = 29.530588853, jd = ms => ms / 864e5 + 2440587.5, fromJd = j => (j - 2440587.5) * 864e5;
/* sunrise equation; alt = -0.833 (rise/set) or -6 (civil twilight). Returns {rise, set, noon} in ms or polar flags */
function sun(dateMs, lat, lon, alt = -0.833){
  const n = Math.round(jd(dateMs) - 2451545 + .0008), Js = n - lon / 360, M = (357.5291 + .98560028 * Js) % 360, C = 1.9148 * Math.sin(M * R) + .02 * Math.sin(2 * M * R) + .0003 * Math.sin(3 * M * R), lam = (M + C + 180 + 102.9372) % 360;
  const Jt = 2451545 + Js + .0053 * Math.sin(M * R) - .0069 * Math.sin(2 * lam * R), dec = Math.asin(Math.sin(lam * R) * Math.sin(23.4397 * R));
  const cw = (Math.sin(alt * R) - Math.sin(lat * R) * Math.sin(dec)) / (Math.cos(lat * R) * Math.cos(dec));
  const noon = fromJd(Jt), elev = 90 - Math.abs(lat - dec / R);
  if (cw < -1) return { noon, polar:"day", len:24, elev, dec }; if (cw > 1) return { noon, polar:"night", len:0, elev, dec };
  const w = Math.acos(cw) / R; return { noon, rise:fromJd(Jt - w / 360), set:fromJd(Jt + w / 360), len:w / 7.5, elev, dec };
}
// date at local noon of the place
function localNoon(d){ return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12) - place.lon / 15 * 36e5; }
const age = ms => ((jd(ms) - 2451550.1) / SYN % 1 + 1) % 1;
const phaseIdx = a => Math.floor(((a * 8) + .5) % 8);
const tf = ms => new Date(ms).toLocaleTimeString(KIT.lang, { hour:"2-digit", minute:"2-digit", timeZone:place.tz || undefined });
const df = (ms, o) => new Date(ms).toLocaleDateString(KIT.lang, Object.assign({ day:"numeric", month:"short", timeZone:place.tz || undefined }, o || {}));
const hm = h => `${Math.floor(h)} ${t("hr")} ${Math.round(h % 1 * 60)} ${t("min")}`;
function nextPhase(fromMs, target){ let a = age(fromMs), dd = ((target - a + 1) % 1) * SYN; if (dd < .2) dd += SYN; let ms = fromMs + dd * 864e5; for (let i = 0; i < 3; i++) { const e = ((age(ms) - target + 1.5) % 1) - .5; ms -= e * SYN * 864e5; } return ms; }
function drawMoon(a){
  const c = $("#moon"), g = c.getContext("2d"), r = 100, cx = 110, cy = 110; g.clearRect(0, 0, 220, 220);
  const glow = g.createRadialGradient(cx, cy, r * .9, cx, cy, r * 1.1); glow.addColorStop(0, "#ffffff22"); glow.addColorStop(1, "#0000"); g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, r * 1.1, 0, 7); g.fill();
  g.fillStyle = "#1a2236"; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  // lit region per row: waxing lit x in [k·w, w], waning lit x in [−w, −k·w], k = cos(2πa); mirrored in the southern hemisphere
  const k = Math.cos(a * 2 * Math.PI), waxing = a < .5, flip = place.lat < 0 ? -1 : 1, N = 80, L = [], Rr = [];
  for (let i = 0; i <= N; i++) { const y = -1 + 2 * i / N, w = Math.sqrt(Math.max(0, 1 - y * y)); const [x1, x2] = waxing ? [k * w, w] : [-w, -k * w]; L.push([x1 * flip, y]); Rr.push([x2 * flip, y]); }
  g.fillStyle = "#f2ecd8"; g.beginPath(); L.forEach(([x, y], i) => i ? g.lineTo(cx + x * r, cy + y * r) : g.moveTo(cx + x * r, cy + y * r)); for (let i = Rr.length - 1; i >= 0; i--) g.lineTo(cx + Rr[i][0] * r, cy + Rr[i][1] * r); g.closePath(); g.fill();
  g.fillStyle = "#00000018"; [[-30, -25, 18], [25, 10, 24], [-10, 40, 12], [40, -40, 10]].forEach(([x, y, s]) => { g.beginPath(); g.arc(cx + x, cy + y, s, 0, 7); g.fill(); });
}
function render(){
  const noonMs = localNoon(day), a = age(noonMs), pi = phaseIdx(a), illum = Math.round((1 - Math.cos(a * 2 * Math.PI)) / 2 * 100);
  drawMoon(a); $("#phaseName").textContent = t("phases")[pi];
  $("#moonKv").innerHTML = [[t("illum"), illum + " %"], [t("age"), (a * SYN).toLocaleString(KIT.lang, { maximumFractionDigits:1 }) + " " + t("days")], [t("nextFull"), df(nextPhase(noonMs, .5), { weekday:"short" })], [t("nextNew"), df(nextPhase(noonMs, 0), { weekday:"short" })]].map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join("");
  const s = sun(noonMs, place.lat, place.lon), tw = sun(noonMs, place.lat, place.lon, -6), y = sun(noonMs - 864e5, place.lat, place.lon);
  $("#placeH").textContent = `☀️ ${place.n === "__me" ? t("myPos") : place.n} · ${df(noonMs, { weekday:"long", year:"numeric" })}`;
  const dl = s.len - y.len, rows = s.polar ? [[t("daylen"), s.polar === "day" ? t("polarDay") : t("polarNight")]] : [[t("sunrise"), tf(s.rise)], [t("sunset"), tf(s.set)], [t("daylen"), hm(s.len)], [t("diff"), (dl >= 0 ? "+" : "−") + Math.round(Math.abs(dl) * 60) + " " + t("min")]];
  rows.push([t("noon"), tf(s.noon)], [t("elev"), Math.max(0, Math.round(s.elev)) + "°"]); if (!tw.polar) rows.push([t("dawn"), tf(tw.rise)], [t("dusk"), tf(tw.set)]);
  $("#sunKv").innerHTML = rows.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join("");
  arc(s); year(); cal(); tide(a);
}
function fit(c){ const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); c.width = r.width * d; c.height = r.height * d; const g = c.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); return [g, r.width, r.height]; }
function arc(s){
  const [g, W, H] = fit($("#arc")); g.clearRect(0, 0, W, H); const base = H - 22, amp = H - 40;
  const sky = g.createLinearGradient(0, 0, 0, base); sky.addColorStop(0, "#16264a"); sky.addColorStop(1, "#0b1220"); g.fillStyle = sky; g.fillRect(0, 0, W, base);
  g.strokeStyle = "#ffffff33"; g.beginPath(); g.moveTo(0, base); g.lineTo(W, base); g.stroke();
  // sun altitude over 24h local solar time
  const top = Math.max(20, s.elev + 5); const pts = []; for (let i = 0; i <= 96; i++) { const hr = i / 4 - 12, alt = Math.asin(Math.sin(place.lat * R) * Math.sin(s.dec) + Math.cos(place.lat * R) * Math.cos(s.dec) * Math.cos(hr * 15 * R)) / R; pts.push([i / 96 * W, base - Math.max(-12, alt) / top * amp]); }
  g.strokeStyle = "#ffd36e"; g.lineWidth = 2; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
  const now = Date.now(), isToday = Math.abs(now - localNoon(day)) < 864e5 / 2 + 36e5 * 3;
  if (isToday) { const hr = (now - s.noon) / 36e5, alt = Math.asin(Math.sin(place.lat * R) * Math.sin(s.dec) + Math.cos(place.lat * R) * Math.cos(s.dec) * Math.cos(hr * 15 * R)) / R, x = (hr + 12) / 24 * W; if (x >= 0 && x <= W) { g.fillStyle = alt > 0 ? "#ffd36e" : "#8c99b3"; g.beginPath(); g.arc(x, base - Math.max(-12, alt) / top * amp, 7, 0, 7); g.fill(); } }
  g.fillStyle = "#8c99b3"; g.font = "11px system-ui"; ["00", "06", "12", "18", "24"].forEach((l, i) => g.fillText(l, i / 4 * W - (i === 4 ? 14 : 0), H - 6));
}
function year(){
  const [g, W, H] = fit($("#year")); g.clearRect(0, 0, W, H); const Y = day.getFullYear(), pad = 28, ch = H - 30;
  const vals = []; for (let i = 0; i < 366; i++) { const d = new Date(Y, 0, 1 + i); if (d.getFullYear() !== Y) break; const s = sun(Date.UTC(Y, 0, 1 + i, 12) - place.lon / 15 * 36e5, place.lat, place.lon); vals.push([d, s.len]); }
  [0, 6, 12, 18, 24].forEach(h => { const y = ch - h / 24 * (ch - 10); g.strokeStyle = "#ffffff12"; g.beginPath(); g.moveTo(pad, y); g.lineTo(W, y); g.stroke(); g.fillStyle = "#8c99b3"; g.font = "10px system-ui"; g.fillText(h + "h", 2, y + 3); });
  const bw = (W - pad) / vals.length;
  vals.forEach(([d, l], i) => { const h = l / 24 * (ch - 10); g.fillStyle = `hsl(${40 + (1 - l / 24) * 180},80%,${45 + l}%)`; g.fillRect(pad + i * bw, ch - h, Math.max(1, bw), h); });
  for (let m = 0; m < 12; m++) { const i = Math.round((new Date(Y, m, 1) - new Date(Y, 0, 1)) / 864e5); g.fillStyle = "#8c99b3"; g.fillText(new Date(Y, m, 1).toLocaleDateString(KIT.lang, { month:"short" }), pad + i * bw + 2, H - 8); }
  const di = Math.round((new Date(day.getFullYear(), day.getMonth(), day.getDate()) - new Date(Y, 0, 1)) / 864e5); g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.moveTo(pad + di * bw, 0); g.lineTo(pad + di * bw, ch); g.stroke();
  const mn = vals.reduce((a, v) => v[1] < a[1] ? v : a), mx = vals.reduce((a, v) => v[1] > a[1] ? v : a);
  $("#yearNote").textContent = t("yNote", { a:hm(mn[1]), ad:mn[0].toLocaleDateString(KIT.lang, { day:"numeric", month:"short" }), b:hm(mx[1]), bd:mx[0].toLocaleDateString(KIT.lang, { day:"numeric", month:"short" }) });
}
const EMO = ["🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"];
function cal(){
  const Y = day.getFullYear(), M = day.getMonth(), first = new Date(Y, M, 1), off = (first.getDay() + 6) % 7, nd = new Date(Y, M + 1, 0).getDate();
  $("#calH").textContent = t("cal", { m:first.toLocaleDateString(KIT.lang, { month:"long", year:"numeric" }) });
  let h = t("wd").map(w => `<div class="hd">${E(w)}</div>`).join("") + "<div class='empty'></div>".repeat(off);
  const today = new Date(); for (let d = 1; d <= nd; d++) { const a = age(Date.UTC(Y, M, d, 21)), e = EMO[phaseIdx(a)]; const isT = d === day.getDate(); h += `<div class="${isT ? "today" : ""}" title="${E(t("phases")[phaseIdx(a)])}"><b>${place.lat < 0 ? `<span style="display:inline-block;transform:scaleX(-1)">${e}</span>` : e}</b>${d}</div>`; }
  $("#cal").innerHTML = h;
  const nx = []; let ms = localNoon(day); const names = [[0, 0], [.25, 2], [.5, 4], [.75, 6]]; for (const [tg, i] of names) nx.push([nextPhase(ms, tg), i]); nx.sort((a, b) => a[0] - b[0]);
  $("#next").innerHTML = nx.map(([m, i]) => `<li><span style="font-size:1.4rem">${EMO[i]}</span><b>${E(t("phases")[i])}</b><span class="muted">${E(df(m, { weekday:"short" }))} ${E(tf(m))}</span></li>`).join("");
}
function tide(a){ const d = Math.min(Math.abs(a - 0), Math.abs(a - .5), Math.abs(a - 1)) * SYN, q = Math.min(Math.abs(a - .25), Math.abs(a - .75)) * SYN; $("#tideNow").textContent = d <= 2.5 ? t("spring") : q <= 2.5 ? t("neap") : t("mid"); }
function pickUI(){ $("#pick").innerHTML = (place.n === "__me" || !PRE.some(p => p[0] === place.n) ? `<option value="__cur">${E(place.n === "__me" ? t("myPos") : place.n)}</option>` : "") + PRE.map(p => `<option>${E(p[0])}</option>`).join(""); $("#pick").value = PRE.some(p => p[0] === place.n) ? place.n : "__cur"; }
function setPlace(p){ place = p; KIT.store.set("tm-place", p); pickUI(); render(); }
$("#pick").addEventListener("change", () => { const p = PRE.find(x => x[0] === $("#pick").value); if (p) setPlace({ n:p[0], lat:p[1], lon:p[2], tz:p[3] }); });
$("#sf").addEventListener("submit", async e => { e.preventDefault(); const q = $("#q").value.trim(); if (!q) return; $("#msg").textContent = "…";
  try { const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=${KIT.lang}`), j = await r.json(), c = j.results && j.results[0]; if (!c) { $("#msg").textContent = t("notFound"); return; } $("#msg").textContent = ""; setPlace({ n:c.name + (c.country ? ", " + c.country : ""), lat:c.latitude, lon:c.longitude, tz:c.timezone }); } catch (err) { $("#msg").textContent = t("notFound"); } });
$("#geo").onclick = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => setPlace({ n:"__me", lat:+p.coords.latitude.toFixed(3), lon:+p.coords.longitude.toFixed(3), tz:Intl.DateTimeFormat().resolvedOptions().timeZone }), () => $("#msg").textContent = t("geoFail")) : ($("#msg").textContent = t("geoFail"));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
$("#date").value = iso(day); $("#date").addEventListener("change", () => { const [y, m, d] = $("#date").value.split("-").map(Number); if (y) { day = new Date(y, m - 1, d); render(); } });
addEventListener("resize", () => render());
KIT.i18n(D, () => { pickUI(); render(); });
