"use strict";
const $ = s => document.querySelector(s), t = KIT.t, esc = KIT.esc;
const T = {
 sv:{title:"Elpriset idag",back:"← Alla sidor",h:"Elpriset idag",vat:"Inkl. moms",unit:"Enhet",today:"Idag",tomorrow:"Imorgon",best:"Billigaste perioden",len:"Längd",hours:"timmar",bestNote:"Bra tid för tvätt, disk, laddning av elbil eller annat som kan vänta.",aboutH:"Om priserna",about:"Spotpriset från elbörsen Nord Pool per elområde. Ditt totala pris blir högre: elnätsavgift, energiskatt och elhandlarens påslag tillkommer. Priserna för morgondagen publiceras normalt efter kl 13.",
  now:"Just nu",avg:"Snitt",min:"Lägst",max:"Högst",chartH:"Pris per timme – {a}, {d}",legend:"Grönt = billigast tredjedel, gult = mitten, rött = dyrast. Vit ram = nuvarande timme.",bestT:"{a}–{b} · snitt {p}",noData:"Priserna för imorgon är inte publicerade än (kommer normalt efter kl 13).",fail:"Kunde inte hämta elpriser just nu.",at:"kl {h}",
  areas:{SE1:"SE1 Luleå",SE2:"SE2 Sundsvall",SE3:"SE3 Stockholm",SE4:"SE4 Malmö"}},
 en:{title:"Electricity Prices Sweden",back:"← All sites",h:"Electricity Prices Sweden",vat:"Incl. VAT",unit:"Unit",today:"Today",tomorrow:"Tomorrow",best:"Cheapest period",len:"Length",hours:"hours",bestNote:"A good time for laundry, dishwashing, charging an electric car or anything that can wait.",aboutH:"About the prices",about:"The spot price from the Nord Pool power exchange per price area. Your total price is higher: grid fees, energy tax and the supplier's margin are added. Tomorrow's prices are normally published after 13:00.",
  now:"Right now",avg:"Average",min:"Lowest",max:"Highest",chartH:"Price per hour – {a}, {d}",legend:"Green = cheapest third, yellow = middle, red = most expensive. White outline = current hour.",bestT:"{a}–{b} · average {p}",noData:"Tomorrow's prices aren't published yet (normally after 13:00).",fail:"Couldn't load electricity prices right now.",at:"at {h}",
  areas:{SE1:"SE1 Luleå",SE2:"SE2 Sundsvall",SE3:"SE3 Stockholm",SE4:"SE4 Malmö"}}};
let area = KIT.store.get("el-area", "SE3"), day = 0, hours = null;
const pad = n => String(n).padStart(2, "0");
function ymd(off){ const d = new Date(Date.now() + off * 864e5); const p = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" }).format(d); return p; }
async function load(){
  hours = null; render(); const d = ymd(day), [y, m, dd] = d.split("-"), key = `el-${area}-${d}`;
  try { let j = null; try { const c = JSON.parse(sessionStorage.getItem(key)); if (c && (day === 1 || Date.now() - c.at < 30 * 60e3)) j = c.j; } catch (e) {}
    if (!j) { const r = await fetch(`https://www.elprisetjustnu.se/api/v1/prices/${y}/${m}-${dd}_${area}.json`); if (r.status === 404) { hours = []; render(); return; } if (!r.ok) throw 0; j = await r.json(); try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), j })); } catch (e) {} }
    const h = Array.from({ length: 24 }, () => []); j.forEach(x => { const hh = +new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Stockholm", hour: "2-digit", hourCycle: "h23" }).format(new Date(x.time_start)); h[hh].push(x.SEK_per_kWh); });
    hours = h.map(a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null); render(); } catch (e) { hours = "fail"; render(); } }
const val = v => v * ($("#vat").checked ? 1.25 : 1);
const fmt = v => { const x = val(v); return $("#unit").value === "ore" ? `${(x * 100).toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: 0 })} öre` : `${x.toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kr`; };
function render(){
  $("#areas").innerHTML = Object.entries(T[KIT.lang].areas).map(([k, v]) => `<button type="button" data-a="${k}" aria-pressed="${k === area}">${v}</button>`).join("");
  $("#days").innerHTML = [t("today"), t("tomorrow")].map((x, i) => `<button type="button" data-d="${i}" aria-pressed="${i === day}">${x}</button>`).join("");
  const dl = new Date(ymd(day) + "T12:00:00").toLocaleDateString(KIT.lang === "sv" ? "sv-SE" : "en-GB", { weekday: "long", day: "numeric", month: "long" });
  $("#chartH").textContent = t("chartH", { a: area, d: dl }); $("#legend").textContent = t("legend");
  if (hours === null) { $("#chart").innerHTML = ""; $("#kpis").innerHTML = ""; $("#bestP").textContent = "…"; return; }
  if (hours === "fail" || !hours.length) { $("#chart").innerHTML = `<p class="muted" style="grid-column:1/-1">${hours === "fail" ? t("fail") : t("noData")}</p>`; $("#kpis").innerHTML = ""; $("#bestP").textContent = "–"; $(".hrs") && $(".hrs").remove(); return; }
  const v = hours.filter(x => x != null), mx = Math.max(...v), mn = Math.min(...v), avg = v.reduce((s, x) => s + x, 0) / v.length, sorted = [...v].sort((a, b) => a - b), q1 = sorted[Math.floor(v.length / 3)], q2 = sorted[Math.floor(v.length * 2 / 3)];
  const nowH = +new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Stockholm", hour: "2-digit", hourCycle: "h23" }).format(new Date());
  const len = +$("#len").value; let bi = 0, bs = Infinity; for (let i = 0; i + len <= 24; i++) { if (day === 0 && i + len <= nowH) continue; const w = hours.slice(i, i + len); if (w.some(x => x == null)) continue; const s = w.reduce((a, x) => a + x, 0); if (s < bs) { bs = s; bi = i; } }
  $("#chart").innerHTML = hours.map((x, i) => x == null ? "<div></div>" : `<div class="bar ${x <= q1 ? "lo" : x >= q2 ? "hi" : "mid"}${day === 0 && i === nowH ? " cur" : ""}${i >= bi && i < bi + len && bs < Infinity ? " best" : ""}" style="height:${Math.max(1, (x - Math.min(0, mn)) / ((mx - Math.min(0, mn)) || 1) * 100)}%" title="${pad(i)}:00 – ${esc(fmt(x))}"><span class="v">${esc(fmt(x))}</span></div>`).join("");
  let hr = $(".hrs"); if (!hr) { hr = document.createElement("div"); hr.className = "hrs"; $("#chart").after(hr); } hr.innerHTML = hours.map((_, i) => `<span>${pad(i)}</span>`).join("");
  const iMin = hours.indexOf(mn), iMax = hours.indexOf(mx);
  $("#kpis").innerHTML = [[t("now"), day === 0 && hours[nowH] != null ? fmt(hours[nowH]) : "–", day === 0 ? t("at", { h: pad(nowH) + ":00" }) : "", "now"], [t("avg"), fmt(avg), ""], [t("min"), fmt(mn), t("at", { h: pad(iMin) + ":00" })], [t("max"), fmt(mx), t("at", { h: pad(iMax) + ":00" })]].map(([k, x, s, c]) => `<div class="kpi ${c || ""}"><span>${k}</span><b>${esc(x)}</b><small>${esc(s)}</small></div>`).join("");
  $("#bestP").textContent = bs < Infinity ? t("bestT", { a: pad(bi) + ":00", b: pad(bi + len) + ":00", p: fmt(bs / len) }) : "–";
}
$("#areas").onclick = e => { const b = e.target.closest("[data-a]"); if (b) { area = b.dataset.a; KIT.store.set("el-area", area); load(); } };
$("#days").onclick = e => { const b = e.target.closest("[data-d]"); if (b) { day = +b.dataset.d; load(); } };
["#vat", "#unit", "#len"].forEach(s => $(s).onchange = render);
KIT.i18n(T, render);
load(); setInterval(() => { if (day === 0) render(); }, 60e3);
