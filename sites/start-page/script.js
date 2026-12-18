"use strict";
const $ = s => document.querySelector(s), t = KIT.t, esc = KIT.esc, S = KIT.store;
const T = {
 sv:{engineA: "Sökmotor", title:"Min startsida",back:"← Alla sidor",h:"Min startsida",themeA:"Tema",searchP:"Sök på webben …",go:"Sök",bm:"Bokmärken",nameP:"Namn",save:"Spara",todo:"Att göra",todoP:"Ny uppgift …",clearDone:"Rensa klara",notes:"Anteckningar",notesP:"Skriv vad du vill – sparas automatiskt.",wx:"Väder",backup:"Säkerhetskopia",backupP:"Allt sparas bara i den här webbläsaren. Exportera för att flytta till en annan dator.",exp:"⬇ Exportera",imp:"⬆ Importera",wipe:"Rensa allt",wipeQ:"Radera alla bokmärken, uppgifter och anteckningar?",impOk:"Importerat!",impBad:"Filen kunde inte läsas.",left:"{n} kvar",savedAt:"Sparat {t}",
  g0:"God natt",g1:"God morgon",g2:"God dag",g3:"God kväll",del:"Ta bort",wxFail:"Kunde inte hämta väder.",feels:"känns som",wind:"vind",th:{dark:"Mörkt",ocean:"Hav",sunset:"Solnedgång",forest:"Skog",light:"Ljust"}},
 en:{engineA: "Search engine", title:"My Start Page",back:"← All sites",h:"My Start Page",themeA:"Theme",searchP:"Search the web …",go:"Search",bm:"Bookmarks",nameP:"Name",save:"Save",todo:"To do",todoP:"New task …",clearDone:"Clear done",notes:"Notes",notesP:"Write anything – saved automatically.",wx:"Weather",backup:"Backup",backupP:"Everything is stored only in this browser. Export to move it to another computer.",exp:"⬇ Export",imp:"⬆ Import",wipe:"Clear everything",wipeQ:"Delete all bookmarks, tasks and notes?",impOk:"Imported!",impBad:"The file couldn't be read.",left:"{n} left",savedAt:"Saved {t}",
  g0:"Good night",g1:"Good morning",g2:"Good afternoon",g3:"Good evening",del:"Delete",wxFail:"Couldn't load the weather.",feels:"feels like",wind:"wind",th:{dark:"Dark",ocean:"Ocean",sunset:"Sunset",forest:"Forest",light:"Light"}}};
const SAVED = S.get("sp-data", null);
let D = SAVED || { bm: [["Wikipedia","https://sv.wikipedia.org"],["GitHub","https://github.com"],["SVT Nyheter","https://www.svt.se"],["YouTube","https://www.youtube.com"],["Kartor","https://www.openstreetmap.org"]], todo: [], notes: "", theme: "dark", city: "Stockholm" };
if (!SAVED && document.documentElement.dataset.theme === "light") D.theme = "light";
const save = () => S.set("sp-data", D);
const COL = ["#5ab0ff","#46e0a0","#ff7a85","#b06bff","#ffb35a","#2fd3c7","#ff9ad5"];
const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
/* clock + greeting */
function tick(){ const n = new Date(); $("#clock").textContent = n.toLocaleTimeString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { hour: "2-digit", minute: "2-digit" }); const h = n.getHours(); $("#greet").textContent = `${t(h < 5 ? "g0" : h < 10 ? "g1" : h < 18 ? "g2" : h < 23 ? "g3" : "g0")} · ${n.toLocaleDateString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { weekday: "long", day: "numeric", month: "long" })}`; }
/* search */
const ENG = { ddg: "https://duckduckgo.com/?q=", g: "https://www.google.com/search?q=", wiki: "https://sv.wikipedia.org/w/index.php?search=" };
$("#search").onsubmit = e => { e.preventDefault(); const q = $("#q").value.trim(); if (!q) return; let u = ENG[$("#engine").value]; if ($("#engine").value === "wiki" && KIT.lang === "en") u = u.replace("sv.", "en."); window.open(u + encodeURIComponent(q), "_blank", "noopener"); D.engine = $("#engine").value; save(); };
/* bookmarks */
const safe = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch (e) { return null; } };
function renderBm(){ $("#bms").innerHTML = D.bm.map(([n, u], i) => `<a class="bm" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><span class="av" style="background:${COL[hash(n) % COL.length]}">${esc(n.trim()[0] || "?").toUpperCase()}</span>${esc(n)}<button class="x" type="button" data-i="${i}" aria-label="${t("del")}">×</button></a>`).join(""); }
$("#bms").onclick = e => { const b = e.target.closest(".x"); if (!b) return; e.preventDefault(); D.bm.splice(+b.dataset.i, 1); save(); renderBm(); };
$("#bmAdd").onclick = () => { $("#bmForm").hidden = !$("#bmForm").hidden; if (!$("#bmForm").hidden) $("#bmName").focus(); };
$("#bmForm").onsubmit = e => { e.preventDefault(); const u = safe($("#bmUrl").value.trim()); if (!u) return; D.bm.push([$("#bmName").value.trim().slice(0, 30), u]); save(); renderBm(); e.target.reset(); e.target.hidden = true; };
/* todos */
function renderTodo(){ $("#todos").innerHTML = D.todo.map((x, i) => `<li class="${x.d ? "done" : ""}"><input type="checkbox" data-i="${i}" ${x.d ? "checked" : ""} aria-label="done"><span>${esc(x.t)}</span><button type="button" data-del="${i}" aria-label="${t("del")}">×</button></li>`).join(""); $("#todoN").textContent = t("left", { n: D.todo.filter(x => !x.d).length }); }
$("#todoForm").onsubmit = e => { e.preventDefault(); const v = $("#todoIn").value.trim(); if (!v) return; D.todo.unshift({ t: v.slice(0, 120), d: false }); save(); renderTodo(); $("#todoIn").value = ""; };
$("#todos").onclick = e => { if (e.target.dataset.del != null) { D.todo.splice(+e.target.dataset.del, 1); save(); renderTodo(); } else if (e.target.type === "checkbox") { D.todo[+e.target.dataset.i].d = e.target.checked; save(); renderTodo(); } };
$("#clearDone").onclick = () => { D.todo = D.todo.filter(x => !x.d); save(); renderTodo(); };
/* notes */
let nt = null; $("#notes").oninput = () => { clearTimeout(nt); nt = setTimeout(() => { D.notes = $("#notes").value; save(); $("#saved").textContent = t("savedAt", { t: new Date().toLocaleTimeString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { hour: "2-digit", minute: "2-digit" }) }); }, 400); };
/* weather */
const CITIES = [["Stockholm",59.33,18.07],["Göteborg",57.71,11.97],["Malmö",55.6,13],["Uppsala",59.86,17.64],["Umeå",63.83,20.26],["Luleå",65.58,22.15],["Oslo",59.91,10.75],["Helsingfors",60.17,24.94],["London",51.51,-.13],["New York",40.71,-74.01],["Tokyo",35.68,139.69]];
const WI = c => c === 0 ? "☀️" : c <= 2 ? "⛅" : c === 3 ? "☁️" : c <= 48 ? "🌫️" : c <= 67 ? "🌧️" : c <= 77 ? "🌨️" : c <= 82 ? "🌦️" : c <= 86 ? "❄️" : "⛈️";
async function wx(){ const c = CITIES.find(x => x[0] === D.city) || CITIES[0]; try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c[1]}&longitude=${c[2]}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=4&timezone=auto&wind_speed_unit=ms`); const j = await r.json(), k = j.current;
  $("#wx").innerHTML = `<span class="i">${WI(k.weather_code)}</span><span class="t">${Math.round(k.temperature_2m)}°</span><div><div class="muted small">${t("feels")} ${Math.round(k.apparent_temperature)}° · ${t("wind")} ${Math.round(k.wind_speed_10m)} m/s</div><div class="d">${j.daily.time.slice(1).map((d, i) => `<span>${new Date(d + "T12:00").toLocaleDateString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { weekday: "short" })} ${WI(j.daily.weather_code[i + 1])} ${Math.round(j.daily.temperature_2m_max[i + 1])}°/${Math.round(j.daily.temperature_2m_min[i + 1])}°</span>`).join("")}</div></div>`; } catch (e) { $("#wx").innerHTML = `<span class="muted">${t("wxFail")}</span>`; } }
$("#city").onchange = e => { D.city = e.target.value; save(); wx(); };
/* theme + backup */
function applyTheme(){
  document.body.className = D.theme === "dark" ? "" : "th-" + D.theme;
  /* this page has its own theme picker: keep the shared light/dark switch in step with it */
  if (D.theme === "light") document.documentElement.dataset.theme = "light"; else delete document.documentElement.dataset.theme;
}
$("#theme").onchange = e => { D.theme = e.target.value; save(); applyTheme(); };
$("#exp").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 2)], { type: "application/json" })); a.download = "startsida.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
$("#imp").onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(j.bm) || !Array.isArray(j.todo)) throw 0; D = { bm: j.bm.filter(x => Array.isArray(x) && safe(x[1])).map(x => [String(x[0]).slice(0, 30), safe(x[1])]), todo: j.todo.map(x => ({ t: String(x.t).slice(0, 120), d: !!x.d })), notes: String(j.notes || ""), theme: ["dark","ocean","sunset","forest","light"].includes(j.theme) ? j.theme : "dark", city: String(j.city || "Stockholm") }; save(); init(); alert(t("impOk")); } catch (er) { alert(t("impBad")); } e.target.value = ""; };
$("#wipe").onclick = () => { if (confirm(t("wipeQ"))) { D.bm = []; D.todo = []; D.notes = ""; save(); init(); } };
function init(){ applyTheme(); renderBm(); renderTodo(); $("#notes").value = D.notes; $("#city").innerHTML = CITIES.map(c => `<option>${esc(c[0])}</option>`).join(""); $("#city").value = D.city; if (D.engine) $("#engine").value = D.engine; wx(); }
KIT.i18n(T, () => { $("#theme").innerHTML = Object.entries(T[KIT.lang].th).map(([k, v]) => `<option value="${k}">${v}</option>`).join(""); $("#theme").value = D.theme; tick(); renderTodo(); renderBm(); wx(); });
init(); tick(); setInterval(tick, 10000);
