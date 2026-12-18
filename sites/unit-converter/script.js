const $ = s => document.querySelector(s), E = KIT.esc;
// [key, sv, en, factor to base] ; temperature uses functions
const U = {
  length:[["m","meter","metre",1],["km","kilometer","kilometre",1000],["cm","centimeter","centimetre",.01],["mm","millimeter","millimetre",.001],["mil","mil (svensk)","Swedish mile (10 km)",10000],["mi","engelsk mile","mile",1609.344],["yd","yard","yard",.9144],["ft","fot","foot",.3048],["in","tum","inch",.0254],["nmi","nautisk mil","nautical mile",1852],["ly","ljusår","light year",9.4607e15],["au","astronomisk enhet","astronomical unit",1.495978707e11]],
  mass:[["kg","kilogram","kilogram",1],["g","gram","gram",.001],["mg","milligram","milligram",1e-6],["t","ton","tonne",1000],["hg","hekto","hectogram",.1],["lb","pound","pound",.45359237],["oz","ounce","ounce",.028349523],["st","stone","stone",6.35029318]],
  volume:[["l","liter","litre",1],["dl","deciliter","decilitre",.1],["cl","centiliter","centilitre",.01],["ml","milliliter","millilitre",.001],["m3","kubikmeter","cubic metre",1000],["msk","matsked","tablespoon (SE)",.015],["tsk","tesked","teaspoon (SE)",.005],["krm","kryddmått","spice measure",.001],["cup","kopp (US)","cup (US)",.2365882],["gal","gallon (US)","gallon (US)",3.785411784],["floz","fluid ounce (US)","fluid ounce (US)",.0295735]],
  temp:[["c","Celsius","Celsius"],["f","Fahrenheit","Fahrenheit"],["k","Kelvin","Kelvin"]],
  speed:[["kmh","km/h","km/h",1/3.6],["ms","m/s","m/s",1],["mph","mph","mph",.44704],["kn","knop","knot",.514444],["mach","Mach","Mach",343]],
  area:[["m2","kvadratmeter","square metre",1],["km2","kvadratkilometer","square km",1e6],["ha","hektar","hectare",1e4],["a","ar","are",100],["ft2","kvadratfot","square foot",.09290304],["acre","acre","acre",4046.8564224],["fotbollsplan","fotbollsplan","football pitch",7140]],
  data:[["B","byte","byte",1],["kB","kilobyte","kilobyte",1e3],["MB","megabyte","megabyte",1e6],["GB","gigabyte","gigabyte",1e9],["TB","terabyte","terabyte",1e12],["KiB","kibibyte","kibibyte",1024],["MiB","mebibyte","mebibyte",1048576],["GiB","gibibyte","gibibyte",1073741824],["bit","bit","bit",.125],["Mbit","megabit","megabit",125000]],
  time:[["s","sekund","second",1],["min","minut","minute",60],["h","timme","hour",3600],["d","dygn","day",86400],["v","vecka","week",604800],["år","år","year",31557600],["ms","millisekund","millisecond",.001]],
  energy:[["J","joule","joule",1],["kJ","kilojoule","kilojoule",1000],["kcal","kilokalori","kilocalorie",4184],["kWh","kilowattimme","kilowatt hour",3.6e6],["Wh","wattimme","watt hour",3600],["eV","elektronvolt","electron volt",1.602176634e-19]],
  pressure:[["Pa","pascal","pascal",1],["hPa","hektopascal","hectopascal",100],["bar","bar","bar",1e5],["atm","atmosfär","atmosphere",101325],["psi","psi","psi",6894.757],["mmHg","mmHg","mmHg",133.322]],
  currency:[]
};
const D = {
  sv:{title:"Enhetsomvandlaren",h:"Enhetsomvandlaren",back:"← Alla sidor",quickPh:"Skriv t.ex. ”5 mil i km”, ”100 usd i sek”, ”20 c i f” …",allH:"Alla enheter",
    cats:{length:"📏 Längd",mass:"⚖️ Vikt",volume:"🧪 Volym",temp:"🌡️ Temperatur",speed:"🏎️ Fart",area:"🗺️ Yta",data:"💾 Data",time:"⏱️ Tid",energy:"⚡ Energi",pressure:"🎈 Tryck",currency:"💱 Valuta"},
    rates:"Valutakurser från Europeiska centralbanken ({d}).",noRates:"Kunde inte hämta valutakurser.",quickErr:"Förstår inte – prova t.ex. ”3 dl i ml”.",swedishMil:"OBS: en svensk mil är 10 km."},
  en:{title:"Unit converter",h:"Unit converter",back:"← All sites",quickPh:"Type e.g. “5 miles in km”, “100 usd in sek”, “20 c in f” …",allH:"All units",
    cats:{length:"📏 Length",mass:"⚖️ Mass",volume:"🧪 Volume",temp:"🌡️ Temperature",speed:"🏎️ Speed",area:"🗺️ Area",data:"💾 Data",time:"⏱️ Time",energy:"⚡ Energy",pressure:"🎈 Pressure",currency:"💱 Currency"},
    rates:"Currency rates from the European Central Bank ({d}).",noRates:"Could not load currency rates.",quickErr:"Don't understand – try e.g. “300 ml in dl”.",swedishMil:"Note: a Swedish “mil” is 10 km."}
};
const t = (k, v) => KIT.t(k, v), L = () => KIT.lang === "en" ? 2 : 1;
let cat = KIT.store.get("uc-cat", "length"), ratesDate = "";
const toBase = (c, u, v) => c === "temp" ? (u === "c" ? v : u === "f" ? (v - 32) * 5 / 9 : v - 273.15) : v * U[c].find(x => x[0] === u)[3];
const fromBase = (c, u, v) => c === "temp" ? (u === "c" ? v : u === "f" ? v * 9 / 5 + 32 : v + 273.15) : v / U[c].find(x => x[0] === u)[3];
const conv = (c, a, b, v) => fromBase(c, b, toBase(c, a, v));
const nf = v => !isFinite(v) ? "–" : Math.abs(v) >= 1e9 || (Math.abs(v) < 1e-4 && v) ? v.toExponential(4).replace("e", " × 10^") : (+v.toPrecision(8)).toLocaleString(KIT.lang, { maximumFractionDigits:6 });
async function rates(){
  try { const r = await fetch("https://api.frankfurter.dev/v1/latest?base=EUR"); if (!r.ok) throw 0; const j = await r.json(); ratesDate = j.date; const names = new Intl.DisplayNames([KIT.lang], { type:"currency" });
    U.currency = [["EUR", "Euro", "Euro", 1], ...Object.entries(j.rates).map(([k, v]) => [k, k, k, 1 / v])].map(x => { let nm = x[0]; try { nm = names.of(x[0]); } catch (e) {} return [x[0], `${x[0]} – ${nm}`, `${x[0]} – ${nm}`, x[3]]; }); }
  catch (e) { ratesDate = null; }
}
function cats(){ $("#cats").innerHTML = Object.entries(t("cats")).map(([k, v]) => `<button type="button" data-c="${k}" aria-pressed="${k === cat}">${E(v)}</button>`).join(""); }
function selects(keepA, keepB){ const opts = U[cat].map(u => `<option value="${E(u[0])}">${E(u[L()])}${u[L()] !== u[0] && cat !== "currency" ? ` (${E(u[0])})` : ""}</option>`).join(""); $("#ua").innerHTML = opts; $("#ub").innerHTML = opts;
  const def = { length:["mil", "km"], mass:["lb", "kg"], volume:["dl", "ml"], temp:["c", "f"], speed:["kmh", "ms"], area:["ha", "m2"], data:["GB", "GiB"], time:["år", "s"], energy:["kcal", "kJ"], pressure:["bar", "psi"], currency:["EUR", "SEK"] }[cat];
  $("#ua").value = keepA && U[cat].some(u => u[0] === keepA) ? keepA : def[0]; $("#ub").value = keepB && U[cat].some(u => u[0] === keepB) ? keepB : def[1]; calc(); }
function calc(from = "a"){ if (!U[cat].length) { $("#note").textContent = t("noRates"); return; } const a = $("#ua").value, b = $("#ub").value;
  if (from === "a") $("#b").value = +conv(cat, a, b, +$("#a").value).toPrecision(10); else $("#a").value = +conv(cat, b, a, +$("#b").value).toPrecision(10);
  const v = toBase(cat, a, +$("#a").value); $("#all").innerHTML = U[cat].map(u => `<div data-u="${E(u[0])}">${nf(fromBase(cat, u[0], v))} ${E(u[0])}<span>${E(u[L()])}</span></div>`).join("");
  $("#note").textContent = cat === "currency" ? (ratesDate ? t("rates", { d:ratesDate }) : t("noRates")) : cat === "length" && (a === "mil" || b === "mil") ? t("swedishMil") : ""; }
const ALIAS = { mile:"mi", miles:"mi", meter:"m", meters:"m", metre:"m", feet:"ft", foot:"ft", inch:"in", inches:"in", tum:"in", kilo:"kg", kilos:"kg", pounds:"lb", pound:"lb", liter:"l", litre:"l", "°c":"c", celsius:"c", "°f":"f", fahrenheit:"f", kelvin:"k", "km/h":"kmh", kph:"kmh", "m/s":"ms", knop:"kn", knots:"kn", timmar:"h", hours:"h", dagar:"d", days:"d", minuter:"min", minutes:"min", sekunder:"s", seconds:"s" };
function findUnit(s){ s = s.toLowerCase(); s = ALIAS[s] || s; for (const [c, list] of Object.entries(U)) { const u = list.find(x => x[0].toLowerCase() === s || x[1].toLowerCase() === s || x[2].toLowerCase() === s); if (u) return [c, u[0]]; } return null; }
$("#quick").addEventListener("input", () => { const m = $("#quick").value.trim().match(/^(-?[\d.,]+)\s*(.+?)\s+(?:i|in|to|till|=|→)\s+(.+)$/i); if (!m) { $("#qres").textContent = $("#quick").value.trim() ? t("quickErr") : ""; return; }
  const v = +m[1].replace(",", "."), A = findUnit(m[2].trim()), B = findUnit(m[3].trim()); if (!A || !B || A[0] !== B[0]) { $("#qres").textContent = t("quickErr"); return; }
  $("#qres").textContent = `${nf(v)} ${A[1]} = ${nf(conv(A[0], A[1], B[1], v))} ${B[1]}`; });
$("#cats").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; cat = b.dataset.c; KIT.store.set("uc-cat", cat); cats(); selects(); });
$("#a").addEventListener("input", () => calc("a")); $("#b").addEventListener("input", () => calc("b")); $("#ua").onchange = () => calc(); $("#ub").onchange = () => calc();
$("#swap").onclick = () => { const a = $("#ua").value; $("#ua").value = $("#ub").value; $("#ub").value = a; calc(); };
$("#all").addEventListener("click", e => { const d = e.target.closest("[data-u]"); if (d) { $("#ub").value = d.dataset.u; calc(); } });
KIT.i18n(D, () => { cats(); selects($("#ua").value, $("#ub").value); });
rates().then(() => { if (cat === "currency") selects(); });
