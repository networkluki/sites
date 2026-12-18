/* Hur många heter som du?: SCB name statistics (first names with ≥10 bearers 1999–2020, newborns 1998–2022, mean age, surnames)
   via SCB's open API v1 (POST as text/plain, json-stat2). A code that does not exist makes SCB answer 400, so each gender is asked separately. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const SCB = "https://api.scb.se/OV0104/v1/doris/sv/ssd/BE/BE0001/";
const D = {
  sv: { title: "Hur många heter som du?", h: "Hur många heter som du?", back: "← Alla sidor", h1: "Hur många heter som du?",
    lead: "Skriv ett förnamn, ett efternamn eller båda. Sidan frågar SCB hur många i Sverige som har namnet, hur populärt det har varit bland nyfödda och hur gamla de som heter så är i snitt.",
    firstL: "Förnamn", firstP: "Förnamn, t.ex. Anna", lastL: "Efternamn", lastP: "Efternamn (valfritt)", go: "Visa", loading: "Frågar SCB …", err: "Kunde inte hämta från SCB ({e}).",
    trendLead: "Antal personer med namnet som tilltalsnamn, 1999–2020.", babyLead: "Antal nyfödda som fick namnet som tilltalsnamn, 1998–2022.",
    trendH: "{n} genom åren", babyH: "Nyfödda som fick namnet {n}", women: "kvinnor", men: "män", girls: "flickor", boys: "pojkar",
    firstHit: "{c} {g} har {n} som tilltalsnamn (2020).", firstAge: "Medelåldern är {a} år.", firstNone: "Färre än 10 personer har {n} som tilltalsnamn, eller så stavas det på ett annat sätt.",
    lastHit: "{c} personer heter {n} i efternamn (2020).", lastNone: "Färre än 10 personer heter {n} i efternamn, eller så stavas det på ett annat sätt.",
    peak: "Flest nyfödda fick namnet år {y} ({c} barn).", rare: "Namnet är ovanligt bland nyfödda (färre än 2 per år visas inte).", total: "Sammanlagt {c} personer.",
    howH: "Om siffrorna", how1: "Källa: SCB, namnstatistik via SCB:s öppna API. Tilltalsnamn är det förnamn man kallas. SCB visar bara namn med minst 10 bärare, och för nyfödda visas inte år med mycket få barn. De här tabellerna uppdateras inte längre av SCB, så de senaste åren är 2020 (alla som bor i Sverige) och 2022 (nyfödda)." },
  en: { title: "How many share your name?", h: "How many share your name?", back: "← All sites", h1: "How many share your name?",
    lead: "Type a first name, a surname or both. The page asks Statistics Sweden (SCB) how many people in Sweden have the name, how popular it has been among newborns and how old the people with the name are on average.",
    firstL: "First name", firstP: "First name, e.g. Anna", lastL: "Surname", lastP: "Surname (optional)", go: "Show", loading: "Asking SCB …", err: "Could not fetch from SCB ({e}).",
    trendLead: "Number of people with the name as their first name in use, 1999–2020.", babyLead: "Number of newborns given the name as their first name in use, 1998–2022.",
    trendH: "{n} over the years", babyH: "Newborns named {n}", women: "women", men: "men", girls: "girls", boys: "boys",
    firstHit: "{c} {g} have {n} as the first name they use (2020).", firstAge: "Their average age is {a}.", firstNone: "Fewer than 10 people have {n} as the first name they use, or it is spelled differently.",
    lastHit: "{c} people have the surname {n} (2020).", lastNone: "Fewer than 10 people have the surname {n}, or it is spelled differently.",
    peak: "Most newborns got the name in {y} ({c} children).", rare: "The name is rare among newborns (fewer than 2 a year are not shown).", total: "In total {c} people.",
    howH: "About the numbers", how1: "Source: Statistics Sweden (SCB), name statistics through SCB's open API. The first name in use is the name a person goes by. SCB only shows names with at least 10 bearers, and years with very few newborns are hidden. SCB no longer updates these tables, so the latest years are 2020 (everyone living in Sweden) and 2022 (newborns)." }
};
const EX = ["Anna", "Lars", "Alice", "Noah", "Kim", "Elsa", "Mohammed", "Sven"];
async function scb(table, query) {
  const r = await fetch(SCB + table, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ query, response: { format: "json-stat2" } }), referrerPolicy: "no-referrer" });
  if (r.status === 400 || r.status === 404) return null; // the name is not in the table
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
const item = (code, values) => ({ code, selection: { filter: "item", values } }), all = code => ({ code, selection: { filter: "all", values: ["*"] } });
const years = d => { const c = d.dimension.Tid.category.index; return Object.keys(c).sort((a, b) => c[a] - c[b]); };
const fix = s => s.trim().toLowerCase().replace(/(^|[-\s])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
const nf = n => new Intl.NumberFormat(KIT.lang === "sv" ? "sv-SE" : "en-GB").format(n);
let last = null, run = 0;

async function lookup(first, sur) {
  const my = ++run, out = { first, sur };
  $("#status").textContent = t("loading");
  try {
    if (first) {
      const [k, m, kAge, mAge, baby] = await Promise.all([
        scb("BE0001G/BE0001TNamn10", [item("Tilltalsnamn", [first + "K"]), all("Tid")]),
        scb("BE0001G/BE0001TNamn10", [item("Tilltalsnamn", [first + "M"]), all("Tid")]),
        scb("BE0001G/BE0001T08AR", [item("Tilltalsnamn", [first + "K"]), { code: "Tid", selection: { filter: "top", values: ["1"] } }]),
        scb("BE0001G/BE0001T08AR", [item("Tilltalsnamn", [first + "M"]), { code: "Tid", selection: { filter: "top", values: ["1"] } }]),
        scb("BE0001D/BE0001Nyfodda", [item("Tilltalsnamn", [first]), all("Kon"), all("Tid")])
      ]);
      out.k = k && { years: years(k), v: k.value }; out.m = m && { years: years(m), v: m.value };
      out.kAge = kAge && kAge.value[0]; out.mAge = mAge && mAge.value[0];
      if (baby) { const ys = years(baby), kon = baby.dimension.Kon.category.index, n = ys.length; const gi = kon["2"], bi = kon["1"]; out.baby = { years: ys, girls: baby.value.slice(gi * n, gi * n + n), boys: baby.value.slice(bi * n, bi * n + n) }; }
    }
    if (sur) { const s = await scb("BE0001G/BE0001ENamn10", [item("Efternamn", [sur]), { code: "Tid", selection: { filter: "top", values: ["1"] } }]); out.surCount = s && s.value[0]; }
    if (my !== run) return;
    last = out; $("#status").textContent = ""; render();
  } catch (e) { if (my === run) $("#status").textContent = t("err", { e: e.message }); }
}
function lineChart(series, ys) {
  const W = 520, H = 200, L = 46, B = 24, max = Math.max(1, ...series.flatMap(s => s.v.filter(v => v != null)));
  const x = i => L + i * (W - L - 8) / Math.max(1, ys.length - 1), y = v => H - B - v / max * (H - B - 10);
  const grid = [0, 0.5, 1].map(f => `<line x1="${L}" x2="${W - 8}" y1="${y(max * f)}" y2="${y(max * f)}" class="gl"/><text x="${L - 6}" y="${y(max * f) + 4}" class="ax" text-anchor="end">${nf(Math.round(max * f))}</text>`).join("");
  const xl = ys.map((yr, i) => i % 5 === 0 || i === ys.length - 1 ? `<text x="${x(i)}" y="${H - 6}" class="ax" text-anchor="middle">${yr}</text>` : "").join("");
  const lines = series.map(s => { const pts = s.v.map((v, i) => v == null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`).filter(Boolean); return `<polyline points="${pts.join(" ")}" class="ln ${s.cls}"/>${s.v.map((v, i) => v == null ? "" : `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="5" class="hit ${s.cls}"><title>${ys[i]}: ${nf(v)} ${E(s.label)}</title></circle>`).join("")}`; }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img">${grid}${xl}${lines}</svg>`;
}
function barChart(series, ys) {
  const W = 520, H = 200, L = 40, B = 24, max = Math.max(1, ...ys.map((_, i) => series.reduce((a, s) => a + (s.v[i] || 0), 0)));
  const bw = (W - L - 8) / ys.length, y = v => (H - B) - v / max * (H - B - 10);
  const grid = [0, 0.5, 1].map(f => `<line x1="${L}" x2="${W - 8}" y1="${y(max * f)}" y2="${y(max * f)}" class="gl"/><text x="${L - 6}" y="${y(max * f) + 4}" class="ax" text-anchor="end">${nf(Math.round(max * f))}</text>`).join("");
  let bars = "";
  ys.forEach((yr, i) => { let base = 0; series.forEach(s => { const v = s.v[i] || 0; if (!v) return; const y0 = y(base), y1 = y(base + v); bars += `<rect x="${(L + i * bw + 1).toFixed(1)}" y="${y1.toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${Math.max(0.5, y0 - y1 - 1).toFixed(1)}" rx="2" class="${s.cls}"><title>${yr}: ${nf(v)} ${E(s.label)}</title></rect>`; base += v; }); });
  const xl = ys.map((yr, i) => i % 4 === 0 ? `<text x="${(L + i * bw + bw / 2).toFixed(1)}" y="${H - 6}" class="ax" text-anchor="middle">${yr}</text>` : "").join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img">${grid}${bars}${xl}</svg>`;
}
const lg = series => series.map(s => `<span><i class="${s.cls}"></i>${E(s.label)}</span>`).join("");
function render() {
  const o = last; if (!o) return;
  $("#out").hidden = false;
  const parts = [];
  if (o.first) {
    const lastOf = s => s ? s.v[s.v.length - 1] : null, k = lastOf(o.k), m = lastOf(o.m);
    if (k || m) {
      if (k) parts.push(`<p class="big"><b>${nf(k)}</b> ${E(t("firstHit", { c: "", g: t("women"), n: o.first }).trim())}</p>`);
      if (m) parts.push(`<p class="big"><b>${nf(m)}</b> ${E(t("firstHit", { c: "", g: t("men"), n: o.first }).trim())}</p>`);
      if (k && m) parts.push(`<p class="muted">${E(t("total", { c: nf(k + m) }))}</p>`);
      const ages = [o.kAge, o.mAge].filter(a => a != null);
      if (ages.length) parts.push(`<p>${E(t("firstAge", { a: new Intl.NumberFormat(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: 1 }).format(k && m && o.kAge != null && o.mAge != null ? (o.kAge * k + o.mAge * m) / (k + m) : ages[0]) }))}</p>`);
    } else parts.push(`<p>${E(t("firstNone", { n: o.first }))}</p>`);
    if (o.baby) {
      const sum = o.baby.years.map((y, i) => (o.baby.girls[i] || 0) + (o.baby.boys[i] || 0)), mx = Math.max(...sum);
      parts.push(`<p class="muted">${E(mx ? t("peak", { y: o.baby.years[sum.indexOf(mx)], c: nf(mx) }) : t("rare"))}</p>`);
    }
  }
  if (o.sur) parts.push(o.surCount ? `<p class="big"><b>${nf(o.surCount)}</b> ${E(t("lastHit", { c: "", n: o.sur }).trim())}</p>` : `<p>${E(t("lastNone", { n: o.sur }))}</p>`);
  $("#hero").innerHTML = parts.join("");
  const trend = [o.k && { v: o.k.v, cls: "c1", label: t("women") }, o.m && { v: o.m.v, cls: "c2", label: t("men") }].filter(Boolean);
  $("#trendCard").hidden = !trend.length;
  if (trend.length) { $("#trendH").textContent = t("trendH", { n: o.first }); $("#trend").innerHTML = lineChart(trend, (o.k || o.m).years); $("#trendLg").innerHTML = lg(trend); }
  $("#babyCard").hidden = !o.baby;
  if (o.baby) { const s = [{ v: o.baby.girls, cls: "c1", label: t("girls") }, { v: o.baby.boys, cls: "c2", label: t("boys") }].filter(x => x.v.some(Boolean)); $("#babyH").textContent = t("babyH", { n: o.first }); $("#baby").innerHTML = barChart(s, o.baby.years); $("#babyLg").innerHTML = lg(s); }
}
function go() {
  const f = fix($("#first").value), s = fix($("#last").value);
  if (!f && !s) return;
  history.replaceState(null, "", "#" + new URLSearchParams({ ...(f ? { f } : {}), ...(s ? { s } : {}) }));
  lookup(f, s);
}
$("#f").addEventListener("submit", e => { e.preventDefault(); go(); });
$("#ex").addEventListener("click", e => { const b = e.target.closest("[data-n]"); if (b) { $("#first").value = b.dataset.n; $("#last").value = ""; go(); } });
KIT.i18n(D, () => { $("#ex").innerHTML = EX.map(n => `<button type="button" class="chip" data-n="${n}">${n}</button>`).join(""); render(); });
{ const h = new URLSearchParams(location.hash.slice(1)); if (h.get("f") || h.get("s")) { $("#first").value = h.get("f") || ""; $("#last").value = h.get("s") || ""; go(); } }
