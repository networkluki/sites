/* Livet i siffror: age in many units, age on other planets, rough body estimates, travel through space and upcoming
   "round" milestones (day 10 000, a billion seconds …) with calendar files. Everything is computed locally. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const DAY = 86400e3;
const D = {
  sv: { title: "Livet i siffror", h: "Livet i siffror", back: "← Alla sidor", h1: "Ditt liv i siffror",
    lead: "Skriv in när du föddes. Då räknar sidan ut din ålder på andra planeter, ungefär hur många hjärtslag och andetag du har hunnit med och när du fyller jämnt i dagar, timmar eller sekunder.",
    dateL: "Födelsedag", timeL: "Klockslag (om du vet)", ex: "Prova med ett exempel", remember: "Kom ihåg datumet i den här webbläsaren",
    privacy: "Datumet skickas aldrig någonstans. Allt räknas ut i din webbläsare.", future: "Datumet ligger i framtiden. Välj ett datum som redan har varit.", tooOld: "Välj ett datum från år 1900 eller senare.",
    aliveFor: "Du har levt i", daysW: "dagar", secsW: "sekunder",
    ageLine: "Du är {y} år, {m} månader och {d} dagar. Nästa födelsedag är om {n} dagar, en {wd}.", ageLine0: "Grattis på födelsedagen! Du fyller {y} i dag.",
    bornLine: "Du föddes en {wd}.", noTime: "Utan klockslag räknar sidan med klockan 12.00.",
    unitsH: "Din ålder i olika enheter", u: { years: "år", months: "månader", weeks: "veckor", days: "dagar", hours: "timmar", minutes: "minuter", seconds: "sekunder" },
    planetsH: "Din ålder på andra planeter", planetsLead: "Ett år är tiden det tar för en planet att gå ett varv runt solen. Stapeln visar hur långt det är kvar till nästa födelsedag på varje planet.",
    pYears: "{a} år", pNext: "Fyller {n} den {d}", pNextFar: "Fyller {n} år {y}", pEarth: "Fyller {n} den {d}",
    planets: { mercury: "Merkurius", venus: "Venus", earth: "Jorden", mars: "Mars", jupiter: "Jupiter", saturn: "Saturnus", uranus: "Uranus", neptune: "Neptunus", pluto: "Pluto (dvärgplanet)" },
    msH: "Jämna dagar framåt", msLead: "Jämna tal i dagar, veckor, timmar, minuter och sekunder, och födelsedagar på andra planeter. Lägg in dem i kalendern så missar du inte dag 10 000.",
    pastH: "Jämna dagar du redan har passerat", inDays: "om {n} dagar", today: "i dag!", tomorrow: "i morgon", agoDays: "för {n} dagar sedan", ics: "Lägg i kalendern",
    ms: { day: "Dag {n}", week: "Vecka {n}", month: "Månad {n}", hour: "Timme {n}", minute: "Minut {n}", second: "Sekund {n}", planet: "{n} år på {p}" }, icsDesc: "Ett jämnt tal i ditt liv, uträknat på nqu97.github.io (Livet i siffror).",
    bodyH: "Kroppen (ungefär)", bodyHow: "Så räknar sidan", bodyHowP: "Siffrorna är uppskattningar som bygger på typiska genomsnitt för varje ålder. Din egen puls, andning och sömn kan skilja sig mycket.",
    b: { beats: "hjärtslag", breaths: "andetag", sleep: "år av sömn", blinks: "blinkningar", meals: "måltider" },
    rateH: { age: "Ålder", hr: "Puls/min", br: "Andetag/min", sl: "Sömn h/dygn", bl: "Blinkningar/min vaken" },
    spaceH: "Resan genom rymden", spaceNote: "Jorden går runt solen i cirka 29,8 km/s, och solsystemet går runt Vintergatans mitt i cirka 230 km/s.",
    s: { sun: "km runt solen", galaxy: "km runt Vintergatans mitt", laps: "varv runt solen", moons: "fullmånar", spins: "varv som jorden snurrat" },
    worldH: "Världen sedan du föddes", world: "När du föddes fanns det ungefär {a} miljarder människor på jorden. I dag är vi cirka {b} miljarder, alltså {c} miljarder fler.",
    worldSrc: "Jordens befolkning enligt FN:s uppskattningar, avrundat. Åren mellan uppgifterna är interpolerade.",
    big: { bn: "{n} miljarder", mn: "{n} miljoner" } },
  en: { title: "Life in numbers", h: "Life in numbers", back: "← All sites", h1: "Your life in numbers",
    lead: "Enter when you were born. The page works out your age on other planets, roughly how many heartbeats and breaths you have had, and when you reach round numbers of days, hours or seconds.",
    dateL: "Birthday", timeL: "Time of day (if you know it)", ex: "Try an example", remember: "Remember the date in this browser",
    privacy: "The date is never sent anywhere. Everything is calculated in your browser.", future: "That date is in the future. Pick a date that has already happened.", tooOld: "Pick a date from 1900 or later.",
    aliveFor: "You have been alive for", daysW: "days", secsW: "seconds",
    ageLine: "You are {y} years, {m} months and {d} days old. Your next birthday is in {n} days, on a {wd}.", ageLine0: "Happy birthday! You turn {y} today.",
    bornLine: "You were born on a {wd}.", noTime: "Without a time of day the page assumes 12:00.",
    unitsH: "Your age in different units", u: { years: "years", months: "months", weeks: "weeks", days: "days", hours: "hours", minutes: "minutes", seconds: "seconds" },
    planetsH: "Your age on other planets", planetsLead: "A year is the time a planet takes to go once around the Sun. The bar shows how far it is to your next birthday on each planet.",
    pYears: "{a} years", pNext: "Turns {n} on {d}", pNextFar: "Turns {n} in {y}", pEarth: "Turns {n} on {d}",
    planets: { mercury: "Mercury", venus: "Venus", earth: "Earth", mars: "Mars", jupiter: "Jupiter", saturn: "Saturn", uranus: "Uranus", neptune: "Neptune", pluto: "Pluto (dwarf planet)" },
    msH: "Round numbers ahead", msLead: "Round numbers of days, weeks, hours, minutes and seconds, and birthdays on other planets. Add them to your calendar so you don't miss day 10,000.",
    pastH: "Round numbers you have already passed", inDays: "in {n} days", today: "today!", tomorrow: "tomorrow", agoDays: "{n} days ago", ics: "Add to calendar",
    ms: { day: "Day {n}", week: "Week {n}", month: "Month {n}", hour: "Hour {n}", minute: "Minute {n}", second: "Second {n}", planet: "{n} years on {p}" }, icsDesc: "A round number in your life, worked out on nqu97.github.io (Life in numbers).",
    bodyH: "Your body (roughly)", bodyHow: "How the page calculates", bodyHowP: "The numbers are estimates based on typical averages for each age. Your own pulse, breathing and sleep can differ a lot.",
    b: { beats: "heartbeats", breaths: "breaths", sleep: "years of sleep", blinks: "blinks", meals: "meals" },
    rateH: { age: "Age", hr: "Pulse/min", br: "Breaths/min", sl: "Sleep h/day", bl: "Blinks/min awake" },
    spaceH: "Your trip through space", spaceNote: "Earth goes around the Sun at about 29.8 km/s, and the solar system goes around the centre of the Milky Way at about 230 km/s.",
    s: { sun: "km around the Sun", galaxy: "km around the centre of the Milky Way", laps: "laps around the Sun", moons: "full moons", spins: "turns of the Earth" },
    worldH: "The world since you were born", world: "When you were born there were about {a} billion people on Earth. Today there are about {b} billion, so {c} billion more.",
    worldSrc: "World population according to UN estimates, rounded. Years between the data points are interpolated.",
    big: { bn: "{n} billion", mn: "{n} million" } }
};

/* orbital periods in Earth days (sidereal) */
const PLANETS = [["mercury", 87.969], ["venus", 224.701], ["earth", 365.2422], ["mars", 686.980], ["jupiter", 4332.59], ["saturn", 10759.22], ["uranus", 30688.5], ["neptune", 60182], ["pluto", 90560]];
const PCOL = { mercury: "#b9b0a3", venus: "#e8c07a", earth: "#4f9bff", mars: "#e2673d", jupiter: "#d9a066", saturn: "#e3cf8e", uranus: "#8fd8e0", neptune: "#5b7cff", pluto: "#c9a98f" };
/* typical averages by age (from - to years): pulse over 24 h, breaths per minute, sleep hours per day, blinks per awake minute */
const RATES = [[0, 1, 120, 40, 14, 3], [1, 3, 110, 30, 12.5, 6], [3, 6, 95, 24, 11, 10], [6, 13, 85, 20, 10, 14], [13, 18, 78, 16, 9, 15], [18, 65, 72, 14, 7.5, 16], [65, 130, 70, 15, 7, 16]];
/* world population, billions (UN World Population Prospects, rounded) */
const POP = [[1900, 1.6], [1910, 1.75], [1920, 1.9], [1930, 2.07], [1940, 2.3], [1950, 2.5], [1960, 3.0], [1970, 3.7], [1980, 4.4], [1990, 5.3], [2000, 6.1], [2010, 7.0], [2020, 7.8], [2025, 8.2], [2030, 8.5]];

const loc = () => KIT.lang === "sv" ? "sv-SE" : "en-GB";
const nf = (n, d = 0) => new Intl.NumberFormat(loc(), { maximumFractionDigits: d, minimumFractionDigits: d }).format(n);
function bigN(n) {
  if (n >= 1e9) return t("big").bn.replace("{n}", nf(n / 1e9, n >= 1e10 ? 0 : 1));
  if (n >= 1e6) return t("big").mn.replace("{n}", nf(n / 1e6, n >= 1e7 ? 0 : 1));
  return nf(n);
}
const fmtDate = (d, opts = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) => new Intl.DateTimeFormat(loc(), opts).format(d);
const wd = d => new Intl.DateTimeFormat(loc(), { weekday: "long" }).format(d);

let birth = null, hasTime = false, timer = 0;

function parseInput() {
  const d = $("#bd").value; if (!d) return null;
  const tm = $("#bt").value; hasTime = !!tm;
  const [y, m, day] = d.split("-").map(Number), [hh, mm] = (tm || "12:00").split(":").map(Number);
  return new Date(y, m - 1, day, hh, mm, 0, 0);
}
function ymd(b, now) {
  let y = now.getFullYear() - b.getFullYear(), m = now.getMonth() - b.getMonth(), d = now.getDate() - b.getDate();
  if (d < 0) { m--; d += new Date(now.getFullYear(), now.getMonth(), 0).getDate(); }
  if (m < 0) { y--; m += 12; }
  return { y, m, d };
}
function nextBirthday(b, now) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let n = new Date(now.getFullYear(), b.getMonth(), b.getDate());
  if (b.getMonth() === 1 && b.getDate() === 29 && n.getMonth() !== 1) n = new Date(now.getFullYear(), 1, 28);
  if (n < today) { n = new Date(now.getFullYear() + 1, b.getMonth(), b.getDate()); if (b.getMonth() === 1 && b.getDate() === 29 && n.getMonth() !== 1) n = new Date(now.getFullYear() + 1, 1, 28); }
  return { date: n, days: Math.round((n - today) / DAY), age: n.getFullYear() - b.getFullYear() };
}
function body(ageDays) {
  let beats = 0, breaths = 0, sleepDays = 0, blinks = 0;
  RATES.forEach(([from, to, hr, br, sl, bl]) => {
    const a = from * 365.2422, z = to * 365.2422, span = Math.max(0, Math.min(ageDays, z) - a); if (!span) return;
    const min = span * 1440, sleepFrac = sl / 24;
    beats += min * hr; breaths += min * br; sleepDays += span * sleepFrac; blinks += min * (1 - sleepFrac) * bl;
  });
  return { beats, breaths, sleepYears: sleepDays / 365.2422, blinks };
}
function popAt(year) {
  if (year <= POP[0][0]) return POP[0][1];
  for (let i = 1; i < POP.length; i++) if (year <= POP[i][0]) { const [y0, p0] = POP[i - 1], [y1, p1] = POP[i]; return p0 + (p1 - p0) * (year - y0) / (y1 - y0); }
  return POP[POP.length - 1][1];
}

/* ---------- milestones ---------- */
function milestones(b) {
  const out = [], end = new Date(b.getTime() + 110 * 365.2422 * DAY);
  const add = (kind, n, date, star, p) => { if (date > b && date < end) out.push({ kind, n, date, star, p }); };
  const rep = n => /^(\d)\1+$/.test(String(n)) || n === 12345 || n === 123456 || n === 1234567 || n === 12345678 || n === 123456789;
  const dayMs = n => new Date(b.getFullYear(), b.getMonth(), b.getDate() + n, b.getHours(), b.getMinutes());
  for (let n = 1000; n <= 40000; n += 1000) add("day", n, dayMs(n), n % 10000 === 0);
  [11111, 22222, 33333, 12345].forEach(n => add("day", n, dayMs(n), true));
  for (let n = 500; n <= 5500; n += 500) add("week", n, dayMs(n * 7), n % 1000 === 0);
  for (let n = 100; n <= 1300; n += 100) add("month", n, new Date(b.getFullYear(), b.getMonth() + n, b.getDate(), b.getHours(), b.getMinutes()), n % 500 === 0);
  for (let n = 100000; n <= 950000; n += 100000) add("hour", n, new Date(b.getTime() + n * 3600e3), n % 500000 === 0);
  [111111, 222222, 333333, 444444, 555555, 666666, 777777, 888888, 123456].forEach(n => add("hour", n, new Date(b.getTime() + n * 3600e3), true));
  for (let n = 5e6; n <= 57e6; n += 5e6) add("minute", n, new Date(b.getTime() + n * 60e3), n % 1e7 === 0);
  [1e6, 11111111, 22222222, 33333333, 44444444, 55555555, 12345678].forEach(n => add("minute", n, new Date(b.getTime() + n * 60e3), true));
  for (let n = 5e8; n <= 3.45e9; n += 2.5e8) add("second", n, new Date(b.getTime() + n * 1e3), n % 1e9 === 0);
  [123456789, 1111111111, 2222222222, 3333333333, 1234567890].forEach(n => add("second", n, new Date(b.getTime() + n * 1e3), true));
  PLANETS.forEach(([p, per]) => {
    if (p === "earth") return;
    const step = p === "mercury" ? 50 : p === "venus" ? 10 : 1;
    for (let k = step; k * per < 110 * 365.2422; k += step) add("planet", k, new Date(b.getTime() + k * per * DAY), p === "mars" ? k % 10 === 0 : p === "jupiter" || p === "saturn" || k % 100 === 0, p);
  });
  return out.sort((a, c) => a.date - c.date);
}
function msLabel(m) { return m.kind === "planet" ? t("ms").planet.replace("{n}", nf(m.n)).replace("{p}", t("planets")[m.p]) : t("ms")[m.kind].replace("{n}", nf(m.n)); }
const exactTime = m => m.kind === "hour" || m.kind === "minute" || m.kind === "second";
function icsFor(m) {
  const d = m.date, pad = x => String(x).padStart(2, "0"), ymdS = x => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}`;
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const esc = s => s.replace(/[\\;,]/g, c => "\\" + c);
  const desc = esc(t("icsDesc") + (exactTime(m) && hasTime ? " " + fmtDate(d, { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : ""));
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//nqu97.github.io//life-numbers//SV", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:${ymdS(d)}-${m.kind}-${m.n}${m.p ? "-" + m.p : ""}@nqu97.github.io`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymdS(d)}`, `DTEND;VALUE=DATE:${ymdS(next)}`,
    `SUMMARY:${esc(msLabel(m))} 🎉`, `DESCRIPTION:${desc}`, "TRANSP:TRANSPARENT", "END:VEVENT", "END:VCALENDAR"].join("\r\n") + "\r\n";
}

/* ---------- render ---------- */
let MS = [];
function render() {
  const b = birth; if (!b) return;
  const now = new Date(), ms = now - b, ageDays = ms / DAY;
  $("#out").hidden = false;
  const a = ymd(b, now), nb = nextBirthday(b, now);
  $("#ageLine").textContent = nb.days === 0 ? t("ageLine0", { y: nb.age }) : t("ageLine", { y: a.y, m: a.m, d: a.d, n: nf(nb.days), wd: wd(nb.date) });
  $("#bornLine").textContent = t("bornLine", { wd: wd(b) }) + (hasTime ? "" : " " + t("noTime"));
  const months = a.y * 12 + a.m + a.d / 30.44;
  const U = t("u");
  $("#units").innerHTML = [["years", nf(ageDays / 365.2422, 2)], ["months", nf(months, 1)], ["weeks", nf(ageDays / 7)], ["days", nf(Math.floor(ageDays))], ["hours", nf(Math.floor(ms / 3600e3))], ["minutes", `<span data-live="min">${nf(Math.floor(ms / 60e3))}</span>`, 1], ["seconds", `<span data-live="sec">${nf(Math.floor(ms / 1e3))}</span>`, 1]]
    .map(([k, v, raw]) => `<div class="unit"><b>${raw ? v : E(v)}</b><span class="muted small">${E(U[k])}</span></div>`).join("");
  $("#planets").innerHTML = PLANETS.map(([p, per]) => {
    const age = ageDays / per, next = Math.floor(age) + 1, frac = age - Math.floor(age), date = new Date(b.getTime() + next * per * DAY);
    const when = date.getFullYear() - now.getFullYear() > 1 ? t("pNextFar", { n: nf(next), y: date.getFullYear() }) : t("pNext", { n: nf(next), d: fmtDate(date, { day: "numeric", month: "long", year: "numeric" }) });
    return `<div class="planet${p === "earth" ? " earth" : ""}"><i class="dot" style="background:${PCOL[p]}"></i><div class="pn"><b>${E(t("planets")[p])}</b><span class="muted small">${E(when)}</span></div>
      <b class="pa">${E(t("pYears", { a: nf(age, age < 10 ? 2 : 1) }))}</b><span class="pb" role="img" aria-label="${E(nf(frac * 100) + " %")}"><span style="width:${(frac * 100).toFixed(1)}%;background:${PCOL[p]}"></span></span></div>`;
  }).join("");
  MS = milestones(b);
  const fut = MS.filter(m => m.date >= new Date(now.getFullYear(), now.getMonth(), now.getDate())).slice(0, 14), past = MS.filter(m => m.date < now).slice(-8).reverse();
  const row = (m, i, isPast) => {
    const dd = Math.round((new Date(m.date.getFullYear(), m.date.getMonth(), m.date.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / DAY);
    const rel = isPast ? t("agoDays", { n: nf(-dd) }) : dd === 0 ? t("today") : dd === 1 ? t("tomorrow") : t("inDays", { n: nf(dd) });
    const dateS = fmtDate(m.date) + (exactTime(m) && hasTime ? " " + new Intl.DateTimeFormat(loc(), { hour: "2-digit", minute: "2-digit" }).format(m.date) : "");
    return `<li class="${m.star ? "star" : ""}"><span class="ml"><b>${m.star ? "★ " : ""}${E(msLabel(m))}</b><span class="muted small">${E(dateS)}</span></span><span class="mr"><span class="small ${dd === 0 ? "ok" : "muted"}">${E(rel)}</span>${isPast ? "" : `<button type="button" class="ics" data-i="${MS.indexOf(m)}" aria-label="${E(t("ics") + ": " + msLabel(m))}">📅 <span class="lbl">${E(t("ics"))}</span></button>`}</span></li>`;
  };
  $("#ms").innerHTML = fut.map((m, i) => row(m, i, false)).join("");
  $("#past").innerHTML = past.map((m, i) => row(m, i, true)).join("");
  const bd = body(ageDays), B = t("b");
  $("#body").innerHTML = [["❤️", bigN(bd.beats), B.beats], ["🫁", bigN(bd.breaths), B.breaths], ["😴", nf(bd.sleepYears, 1), B.sleep], ["👁️", bigN(bd.blinks), B.blinks]]
    .map(([ic, v, l]) => `<div class="unit"><span class="ic" aria-hidden="true">${ic}</span><b>${E(v)}</b><span class="muted small">${E(l)}</span></div>`).join("");
  const H = t("rateH");
  $("#rates").innerHTML = `<thead><tr><th>${E(H.age)}</th><th class="num">${E(H.hr)}</th><th class="num">${E(H.br)}</th><th class="num">${E(H.sl)}</th><th class="num">${E(H.bl)}</th></tr></thead><tbody>${RATES.map(r => `<tr><td>${r[0]}–${r[1] > 100 ? "" : r[1]}</td><td class="num">${r[2]}</td><td class="num">${r[3]}</td><td class="num">${nf(r[4], 1)}</td><td class="num">${r[5]}</td></tr>`).join("")}</tbody>`;
  const S = t("s"), secs = ms / 1e3;
  $("#space").innerHTML = [["☀️", bigN(secs * 29.78), S.sun], ["🌌", bigN(secs * 230), S.galaxy], ["🔄", nf(ageDays / 365.2564, 1), S.laps], ["🌕", nf(Math.floor(ageDays / 29.5306)), S.moons], ["🌍", nf(Math.floor(ageDays * 1.00274)), S.spins]]
    .map(([ic, v, l]) => `<div class="unit"><span class="ic" aria-hidden="true">${ic}</span><b>${E(v)}</b><span class="muted small">${E(l)}</span></div>`).join("");
  const by = b.getFullYear() + b.getMonth() / 12, ny = now.getFullYear() + now.getMonth() / 12, pa = popAt(by), pb = popAt(ny);
  $("#world").textContent = t("world", { a: nf(pa, 1), b: nf(pb, 1), c: nf(Math.max(0, pb - pa), 1) });
  tick();
}
function tick() {
  if (!birth) return;
  const ms = Date.now() - birth;
  $("#days").textContent = nf(Math.floor(ms / DAY));
  $("#secs").textContent = nf(Math.floor(ms / 1e3));
  const s = document.querySelector('[data-live="sec"]'), m = document.querySelector('[data-live="min"]');
  if (s) s.textContent = nf(Math.floor(ms / 1e3)); if (m) m.textContent = nf(Math.floor(ms / 60e3));
}

/* ---------- input ---------- */
function update() {
  const d = parseInput(), err = $("#err");
  err.hidden = true;
  if (!d || isNaN(d)) { birth = null; $("#out").hidden = true; return; }
  if (d > new Date()) { err.textContent = t("future"); err.hidden = false; birth = null; $("#out").hidden = true; return; }
  if (d.getFullYear() < 1900) { err.textContent = t("tooOld"); err.hidden = false; birth = null; $("#out").hidden = true; return; }
  birth = d; save(); render();
  clearInterval(timer); timer = setInterval(tick, 1000);
}
function save() {
  if ($("#remember").checked) KIT.store.set("life-numbers", { d: $("#bd").value, t: $("#bt").value, r: true });
  else { try { localStorage.removeItem("life-numbers"); } catch (e) {} }
}
$("#bd").max = new Date().toISOString().slice(0, 10);
$("#bd").addEventListener("change", update); $("#bd").addEventListener("input", update);
$("#bt").addEventListener("change", update);
$("#remember").addEventListener("change", save);
$("#f").addEventListener("submit", e => { e.preventDefault(); update(); });
$("#ex").addEventListener("click", () => { $("#bd").value = "2000-01-01"; $("#bt").value = "08:30"; update(); });
$("#out").addEventListener("click", e => {
  const b = e.target.closest(".ics"); if (!b) return;
  const m = MS[+b.dataset.i]; if (!m) return;
  const url = URL.createObjectURL(new Blob([icsFor(m)], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = (msLabel(m).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "milestone") + ".ics"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) { clearInterval(timer); if (birth) { render(); timer = setInterval(tick, 1000); } } else clearInterval(timer); });

KIT.i18n(D, () => { if (birth) render(); });
{
  const s = KIT.store.get("life-numbers", null);
  if (s && s.d) { $("#bd").value = s.d; $("#bt").value = s.t || ""; $("#remember").checked = s.r !== false; update(); }
}
