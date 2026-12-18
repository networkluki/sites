/* Riksdagskollen: how the parties in the Swedish parliament vote, who votes alike, recent decisions and MP attendance.
   Data: Riksdagens öppna data (data.riksdagen.se), fetched straight from the browser. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const API = "https://data.riksdagen.se/";
const PARTIES = ["S", "SD", "M", "V", "C", "KD", "MP", "L"];
const PC = { S: "#e8112d", SD: "#dddd00", M: "#52bdec", V: "#da291c", C: "#009933", KD: "#000077", MP: "#83cf39", L: "#006ab3", "-": "#8c99b3" };
const D = {
  sv: { title: "Riksdagskollen", h: "Riksdagskollen", back: "← Alla sidor", h1: "Hur röstar riksdagen?",
    lead: "Varje gång riksdagen röstar sparas varje ledamots röst i riksdagens öppna data. Här räknas rösterna ihop: hur partierna röstar, vilka partier som brukar rösta lika, vad som beslutades senast och hur ofta ledamöterna är på plats.",
    rmL: "Riksmöte", rmInfo: "{n} omröstningar", rmCur: "pågår", rmFew: "Riksmötet {rm} har bara {n} omröstningar hittills, så {prev} visas. Byt riksmöte ovan.",
    loadingS: "Laddar …", loading: "Hämtar data från riksdagen …", err: "Kunde inte hämta data från riksdagen ({e}). Försök igen om en stund.",
    partiesH: "Partiernas röster", partiesLead: "Hur partiets ledamöter röstade sammanlagt under riksmötet. ”Vinnande sida” visar hur ofta partiets linje var densamma som utfallet.",
    ja: "Ja", nej: "Nej", av: "Avstår", fr: "Frånvarande", win: "Vinnande sida", winTip: "{p}: partiets linje vann {w} av {n} omröstningar",
    segTip: "{p}: {k} {v} ({s} av alla röster)", votesN: "{n} röster",
    pn: { S: "Socialdemokraterna", SD: "Sverigedemokraterna", M: "Moderaterna", V: "Vänsterpartiet", C: "Centerpartiet", KD: "Kristdemokraterna", MP: "Miljöpartiet", L: "Liberalerna", "-": "Politiska vildar" },
    agreeH: "Vilka partier röstar lika?", agreeLead: "Andel omröstningar där partiernas linjer var desamma (ja, nej eller avstår). Välj ett parti för att se vilka det oftast håller med.",
    agreeWhy: "Oppositionspartier röstar ofta på sina egna motförslag och avstår annars i slutomröstningen. Därför blir siffrorna mellan dem ofta lägre än man kanske tror.", agreeEx: "Räkna inte med omröstningar där något av partierna avstod",
    hmA: "Tabell över hur ofta partierna röstar lika", agreeCell: "{a} och {b} röstade lika i {n} av {m} omröstningar ({p}).",
    agreeMost: "{a} röstar oftast som {b} ({p}) och minst som {c} ({q}).", agreeHint: "Tips: välj ett parti i tabellens vänsterkolumn.",
    decH: "Senaste besluten", decLead: "Betänkanden som riksdagen har röstat om, nyast först. Öppna ett beslut för att se en sammanfattning och hur varje parti röstade.",
    decQL: "Sök beslut", decQP: "Sök på ämne, t.ex. skatt, skola eller försvar", more: "Visa fler", decNone: "Inga beslut matchar sökningen.",
    punkt: "Punkt {n}", jaWon: "Ja vann", nejWon: "Nej vann", tie: "Lika, avgjordes genom lottning", punkter: "{n} omröstningar", punkt1: "1 omröstning",
    special: "Omröstning utan betänkande", specialSub: "Till exempel ett val eller en misstroendeförklaring.", betDate: "Betänkande {d}",
    read: "Läs hela betänkandet hos riksdagen", noSummary: "Ingen sammanfattning finns ännu.", lineSplit: "delat",
    mpH: "Ledamöternas närvaro", mpLead: "Andel av riksmötets omröstningar där ledamoten röstade ja, nej eller avstod.",
    mpNote: "Frånvaro behöver inte betyda skolk. Ledamöter kvittar (en från varje sida stannar borta så att styrkeförhållandet består), är sjuka, föräldralediga eller på uppdrag. Ersättare som bara suttit en kort tid har få omröstningar.",
    mpQL: "Sök ledamot", mpQP: "Sök namn", allParties: "Alla partier", sortL: "Sortering", sortLow: "Lägst närvaro först", sortHigh: "Högst närvaro först", sortName: "Namn A–Ö", sortNo: "Flest nej-röster",
    mpMin: "Minst 50 omröstningar", thName: "Ledamot", thParty: "Parti", thVotes: "Omröstningar", thPres: "Närvaro", mpShown: "Visar {a} av {b} ledamöter.", mpNone: "Ingen ledamot matchar.",
    howH: "Så fungerar det", how1: "Allt hämtas direkt från riksdagens öppna data (data.riksdagen.se) i din webbläsare. Ett partis linje i en omröstning är det som flest av partiets närvarande ledamöter röstade.",
    how2: "Ja betyder oftast ja till utskottets förslag och nej oftast ja till en reservation (ett motförslag). Blir det lika avgörs omröstningen genom lottning.",
    how3: "Siffrorna är uträkningar som ger en överblick. Läs betänkandet för att förstå vad ett beslut handlar om.",
    organ: { AU: "Arbetsmarknadsutskottet", CU: "Civilutskottet", FiU: "Finansutskottet", FöU: "Försvarsutskottet", JuU: "Justitieutskottet", KU: "Konstitutionsutskottet", KrU: "Kulturutskottet", MJU: "Miljö- och jordbruksutskottet", NU: "Näringsutskottet", SkU: "Skatteutskottet", SfU: "Socialförsäkringsutskottet", SoU: "Socialutskottet", TU: "Trafikutskottet", UbU: "Utbildningsutskottet", UU: "Utrikesutskottet", UFöU: "Sammansatta utrikes- och försvarsutskottet", BoU: "Bostadsutskottet" } },
  en: { title: "Riksdag check", h: "Riksdag check", back: "← All sites", h1: "How does the Swedish parliament vote?",
    lead: "Every time the Riksdag votes, each member's vote is stored in the parliament's open data. This page adds the votes up: how the parties vote, which parties tend to vote alike, what was decided recently and how often the members are present.",
    rmL: "Session", rmInfo: "{n} votes", rmCur: "ongoing", rmFew: "The {rm} session has only {n} votes so far, so {prev} is shown. Pick another session above.",
    loadingS: "Loading …", loading: "Fetching data from the Riksdag …", err: "Could not fetch data from the Riksdag ({e}). Try again in a while.",
    partiesH: "How the parties vote", partiesLead: "How each party's members voted in total during the session. “Winning side” shows how often the party line matched the outcome.",
    ja: "Yes", nej: "No", av: "Abstain", fr: "Absent", win: "Winning side", winTip: "{p}: the party line won {w} of {n} votes",
    segTip: "{p}: {k} {v} ({s} of all votes)", votesN: "{n} votes",
    pn: { S: "Social Democrats", SD: "Sweden Democrats", M: "Moderates", V: "Left Party", C: "Centre Party", KD: "Christian Democrats", MP: "Green Party", L: "Liberals", "-": "Independents" },
    agreeH: "Which parties vote alike?", agreeLead: "Share of votes where the party lines were the same (yes, no or abstain). Pick a party to see who it agrees with most.",
    agreeWhy: "Opposition parties often vote for their own counter-proposals and otherwise abstain in the final vote. That is why the numbers between them are often lower than you might expect.", agreeEx: "Leave out votes where either party abstained",
    hmA: "Table of how often the parties vote alike", agreeCell: "{a} and {b} voted alike in {n} of {m} votes ({p}).",
    agreeMost: "{a} votes most like {b} ({p}) and least like {c} ({q}).", agreeHint: "Tip: pick a party in the table's left column.",
    decH: "Latest decisions", decLead: "Committee reports the Riksdag has voted on, newest first. Open a decision to see a summary (in Swedish) and how each party voted.",
    decQL: "Search decisions", decQP: "Search a topic in Swedish, e.g. skatt, skola or försvar", more: "Show more", decNone: "No decisions match the search.",
    punkt: "Item {n}", jaWon: "Yes won", nejWon: "No won", tie: "Tie, decided by drawing lots", punkter: "{n} votes", punkt1: "1 vote",
    special: "Vote without a committee report", specialSub: "For example an election or a vote of no confidence.", betDate: "Report {d}",
    read: "Read the full report at the Riksdag (Swedish)", noSummary: "No summary yet.", lineSplit: "split",
    mpH: "Member attendance", mpLead: "Share of the session's votes where the member voted yes, no or abstained.",
    mpNote: "Absence does not have to mean skipping work. Members pair off (one from each side stays away so the balance is kept), are ill, on parental leave or on assignments. Substitutes who only sat for a short time have few votes.",
    mpQL: "Search member", mpQP: "Search name", allParties: "All parties", sortL: "Sort", sortLow: "Lowest attendance first", sortHigh: "Highest attendance first", sortName: "Name A–Z", sortNo: "Most no votes",
    mpMin: "At least 50 votes", thName: "Member", thParty: "Party", thVotes: "Votes", thPres: "Attendance", mpShown: "Showing {a} of {b} members.", mpNone: "No member matches.",
    howH: "How it works", how1: "Everything is fetched straight from the Riksdag's open data (data.riksdagen.se) in your browser. A party's line in a vote is what most of its present members voted.",
    how2: "Yes usually means yes to the committee's proposal and no usually means yes to a reservation (a counter-proposal). A tie is decided by drawing lots.",
    how3: "The numbers are calculations that give an overview. Read the report to understand what a decision is about.",
    organ: { AU: "Committee on the Labour Market", CU: "Committee on Civil Affairs", FiU: "Committee on Finance", FöU: "Committee on Defence", JuU: "Committee on Justice", KU: "Committee on the Constitution", KrU: "Committee on Cultural Affairs", MJU: "Committee on Environment and Agriculture", NU: "Committee on Industry and Trade", SkU: "Committee on Taxation", SfU: "Committee on Social Insurance", SoU: "Committee on Health and Welfare", TU: "Committee on Transport", UbU: "Committee on Education", UU: "Committee on Foreign Affairs", UFöU: "Joint Committee on Foreign Affairs and Defence", BoU: "Committee on Housing" } }
};

/* ---------- fetching ---------- */
const cache = new Map();
function get(url, kind = "json", ms = 30000) {
  const key = kind + url;
  if (cache.has(key)) return cache.get(key);
  const p = (async () => {
    const c = new AbortController(), tm = setTimeout(() => c.abort(), ms);
    try { const r = await fetch(url, { signal: c.signal, referrerPolicy: "no-referrer" }); if (!r.ok) throw new Error("HTTP " + r.status); return kind === "json" ? await r.json() : await r.text(); }
    finally { clearTimeout(tm); }
  })();
  cache.set(key, p); p.catch(() => cache.delete(key));
  return p;
}
const enc = encodeURIComponent, num = x => +x || 0;
const vl = q => get(`${API}voteringlista/?${q}&utformat=json`).then(d => { const v = d && d.voteringlista && d.voteringlista.votering; return !v ? [] : Array.isArray(v) ? v : [v]; });
const four = r => ({ ja: num(r.Ja), nej: num(r.Nej), av: num(r["Avstår"]), fr: num(r["Frånvarande"]) });
function parseCsv(s) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ";") { row.push(f); f = ""; }
    else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; } else if (c !== "\r") f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

/* ---------- helpers ---------- */
const loc = () => KIT.lang === "sv" ? "sv-SE" : "en-GB";
const nf = n => new Intl.NumberFormat(loc()).format(n);
const pct = (x, d = 0) => new Intl.NumberFormat(loc(), { style: "percent", maximumFractionDigits: d }).format(x);
const pname = p => (t("pn")[p] || p);
const swatch = p => `<i class="sw" style="background:${PC[p] || "#888"}"></i>`;
function rmNow(d = new Date()) { const y = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1; return `${y}/${String((y + 1) % 100).padStart(2, "0")}`; }
const rmPrev = rm => { const y = +rm.slice(0, 4) - 1; return `${y}/${String((y + 1) % 100).padStart(2, "0")}`; };
const status = (k, v) => { $("#status").textContent = k ? t(k, v) : ""; };
/* sequential blue ramp (light -> dark) for the agreement table */
const RAMP = ["#cce3fd", "#b6d5f8", "#9dc8f7", "#84b9f3", "#6aabf1", "#519ced", "#338ced", "#257de0", "#2370cd", "#1b64be", "#1757ac", "#0f4a96", "#0e3d7e"];

/* tooltip: any element with data-tip */
const tip = $("#tip");
function showTip(el, x, y) { tip.textContent = el.dataset.tip; tip.hidden = false; const r = tip.getBoundingClientRect(); tip.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 12)) + "px"; tip.style.top = Math.max(6, y - r.height - 10) + "px"; }
document.addEventListener("pointermove", e => { const el = e.target.closest && e.target.closest("[data-tip]"); if (el) showTip(el, e.clientX, e.clientY); else tip.hidden = true; });
document.addEventListener("focusin", e => { const el = e.target.closest && e.target.closest("[data-tip]"); if (el) { const r = el.getBoundingClientRect(); showTip(el, r.left, r.top); } else tip.hidden = true; });
document.addEventListener("scroll", () => { tip.hidden = true; }, { passive: true });

/* ---------- state ---------- */
let rm = "", run = 0, positionsP = null, data = { parties: [], agree: null, decs: [], mps: [] }, decShown = 15, mpShown = 25;

async function positions(rmv) {
  const [tot, ...per] = await Promise.all([vl(`rm=${enc(rmv)}&sz=5000&gruppering=votering_id`), ...PARTIES.map(P => vl(`rm=${enc(rmv)}&sz=5000&gruppering=votering_id&parti=${P}`))]);
  const total = new Map(tot.map(r => [r.votering_id, four(r)]));
  const pos = {};
  PARTIES.forEach((P, i) => {
    const m = new Map();
    per[i].forEach(r => { const v = four(r), mx = Math.max(v.ja, v.nej, v.av); if (!mx) return; const top = ["ja", "nej", "av"].filter(k => v[k] === mx); m.set(r.votering_id, top.length === 1 ? top[0] : null); });
    pos[P] = m;
  });
  return { total, pos };
}

async function load(rmv, auto) {
  const my = ++run; rm = rmv; $("#rm").value = rm;
  history.replaceState(null, "", "#rm=" + rm);
  status("loading"); $("#rmNote").hidden = true; $("#rmInfo").textContent = "";
  positionsP = positions(rm);
  try {
    const p = await positionsP; if (my !== run) return;
    if (auto && p.total.size < 100) { const prev = rmPrev(rm); $("#rmNote").textContent = t("rmFew", { rm, n: p.total.size, prev }); load(prev); $("#rmNote").hidden = false; return; }
    $("#rmInfo").textContent = t("rmInfo", { n: nf(p.total.size) });
  } catch (e) { if (my === run) status("err", { e: e.message }); return; }
  const jobs = [loadParties(my), loadAgree(my), loadDecisions(my), loadMps(my)];
  const res = await Promise.allSettled(jobs);
  if (my !== run) return;
  const bad = res.find(r => r.status === "rejected");
  bad ? status("err", { e: bad.reason && bad.reason.message }) : status();
}

/* ---------- parties ---------- */
async function loadParties(my) {
  const [rows, p] = await Promise.all([vl(`rm=${enc(rm)}&sz=50&gruppering=parti`), positionsP]);
  if (my !== run) return;
  const winner = new Map(); p.total.forEach((v, id) => winner.set(id, v.ja > v.nej ? "ja" : v.nej > v.ja ? "nej" : null));
  const order = [...PARTIES, "-"];
  data.parties = rows.map(r => {
    const party = r.parti, v = four(r); let w = 0, n = 0;
    if (p.pos[party]) p.pos[party].forEach((ps, id) => { const wv = winner.get(id); if (ps && wv) { n++; if (ps === wv) w++; } });
    return { party, ...v, sum: v.ja + v.nej + v.av + v.fr, w, n };
  }).filter(x => x.sum > 0).sort((a, b) => order.indexOf(a.party) - order.indexOf(b.party));
  renderParties();
}
function renderParties() {
  $("#legend").innerHTML = ["ja", "nej", "av", "fr"].map(k => `<span><i class="sw s-${k}"></i>${E(t(k))}</span>`).join("");
  if (!data.parties.length) return;
  $("#parties").innerHTML = data.parties.map(r => {
    const seg = ["ja", "nej", "av", "fr"].map(k => r[k] ? `<span class="seg s-${k}" style="flex:${r[k]}" tabindex="-1" data-tip="${E(t("segTip", { p: pname(r.party), k: t(k).toLowerCase(), v: nf(r[k]), s: pct(r[k] / r.sum) }))}"></span>` : "").join("");
    const nums = ["ja", "nej", "av", "fr"].map(k => `${E(t(k))} ${pct(r[k] / r.sum)}`).join(" · ");
    const win = r.n ? `<span class="win" data-tip="${E(t("winTip", { p: pname(r.party), w: nf(r.w), n: nf(r.n) }))}" tabindex="0">${E(t("win"))} <b>${pct(r.w / r.n)}</b></span>` : "";
    return `<div class="prow"><div class="plab">${swatch(r.party)}<b>${E(r.party === "-" ? "–" : r.party)}</b> <span class="muted small">${E(pname(r.party))}</span></div>
      <div class="bar" role="img" aria-label="${E(pname(r.party) + ": " + nums)}">${seg}</div>
      <div class="pnums small"><span class="muted">${nums}</span>${win}</div></div>`;
  }).join("");
}

/* ---------- agreement ---------- */
async function loadAgree(my) {
  const p = await positionsP; if (my !== run) return;
  const ex = $("#agreeEx").checked, sel = data.agree && data.agree.sel;
  const parties = PARTIES.filter(P => p.pos[P] && p.pos[P].size);
  const M = {};
  parties.forEach(A => { M[A] = {}; parties.forEach(B => {
    if (A === B) return; let n = 0, same = 0;
    p.pos[A].forEach((a, id) => { const b = p.pos[B].get(id); if (a && b && !(ex && (a === "av" || b === "av"))) { n++; if (a === b) same++; } });
    M[A][B] = { n, same, p: n ? same / n : 0 };
  }); });
  data.agree = { parties, M, sel: sel || null };
  renderAgree();
}
function renderAgree() {
  const A = data.agree; if (!A) return;
  const vals = []; A.parties.forEach(a => A.parties.forEach(b => { if (a !== b) vals.push(A.M[a][b].p); }));
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const col = v => { const i = Math.round((hi > lo ? (v - lo) / (hi - lo) : 1) * (RAMP.length - 1)); return { bg: RAMP[i], fg: i >= 6 ? "#fff" : "#0b1b33" }; };
  const head = `<thead><tr><td></td>${A.parties.map(b => `<th scope="col"><span class="hp">${swatch(b)}${E(b)}</span></th>`).join("")}</tr></thead>`;
  const body = A.parties.map(a => `<tr class="${A.sel === a ? "sel" : ""}"><th scope="row"><button type="button" class="hrow" data-p="${a}" aria-pressed="${A.sel === a}">${swatch(a)}${E(a)}</button></th>${A.parties.map(b => {
    if (a === b) return `<td class="diag">–</td>`;
    const m = A.M[a][b], c = col(m.p), txt = t("agreeCell", { a: pname(a), b: pname(b), n: nf(m.same), m: nf(m.n), p: pct(m.p) });
    return `<td><button type="button" class="cell" style="background:${c.bg};color:${c.fg}" data-a="${a}" data-b="${b}" data-tip="${E(txt)}" aria-label="${E(txt)}">${Math.round(m.p * 100)}</button></td>`;
  }).join("")}</tr>`).join("");
  $("#hm").innerHTML = head + `<tbody>${body}</tbody>`;
  const sel = A.sel;
  if (sel) {
    const others = A.parties.filter(x => x !== sel).sort((x, y) => A.M[sel][y].p - A.M[sel][x].p);
    const b = others[0], c = others[others.length - 1];
    $("#agreeNote").textContent = t("agreeMost", { a: pname(sel), b: pname(b), p: pct(A.M[sel][b].p), c: pname(c), q: pct(A.M[sel][c].p) });
  } else if (!$("#agreeNote").dataset.cell) $("#agreeNote").textContent = t("agreeHint");
}
$("#agreeEx").addEventListener("change", () => { delete $("#agreeNote").dataset.cell; loadAgree(run); });
$("#hm").addEventListener("click", e => {
  const h = e.target.closest(".hrow"), c = e.target.closest(".cell"); if (!data.agree) return;
  if (h) { data.agree.sel = data.agree.sel === h.dataset.p ? null : h.dataset.p; delete $("#agreeNote").dataset.cell; renderAgree(); $(`.hrow[data-p="${h.dataset.p}"]`).focus(); }
  if (c) { $("#agreeNote").dataset.cell = 1; $("#agreeNote").textContent = c.dataset.tip; }
});

/* ---------- decisions ---------- */
async function loadDecisions(my) {
  const [rows, csv] = await Promise.all([vl(`rm=${enc(rm)}&sz=5000&gruppering=bet`), get(`${API}dokumentlista/?doktyp=bet&rm=${enc(rm)}&utformat=csv&sz=1000`, "text").catch(() => "")]);
  if (my !== run) return;
  const docs = new Map(), tab = parseCsv(csv), hd = tab[0] || [];
  const ix = k => hd.indexOf(k);
  tab.slice(1).forEach(r => { if (r.length > 5) docs.set(r[ix("beteckning")], { dok: r[ix("dok_id")], title: r[ix("titel")], date: (r[ix("datum")] || "").slice(0, 10), organ: r[ix("organ")] }); });
  const by = new Map();
  rows.forEach(r => { if (!by.has(r.bet)) by.set(r.bet, { bet: r.bet, points: [], doc: docs.get(r.bet) || null }); by.get(r.bet).points.push({ punkt: num(r.punkt), ...four(r) }); });
  data.decs = [...by.values()].map(d => (d.points.sort((a, b) => a.punkt - b.punkt), d)).sort((a, b) => {
    if (!a.doc !== !b.doc) return a.doc ? -1 : 1;
    return a.doc ? (b.doc.date.localeCompare(a.doc.date) || b.bet.localeCompare(a.bet, "sv", { numeric: true })) : b.bet.localeCompare(a.bet);
  });
  decShown = 15; renderDecs();
}
const fold = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function decFiltered() {
  const q = fold($("#decQ").value.trim()); if (!q) return data.decs;
  const words = q.split(/\s+/);
  return data.decs.filter(d => { const s = fold([d.bet, d.doc ? d.doc.title + " " + d.doc.organ + " " + (t("organ")[d.doc.organ] || "") : t("special")].join(" ")); return words.every(w => s.includes(w)); });
}
function winText(v) { return v.ja > v.nej ? t("jaWon") : v.nej > v.ja ? t("nejWon") : t("tie"); }
function vbar(v) {
  const s = v.ja + v.nej + v.av + v.fr || 1;
  return `<div class="bar thin" role="img" aria-label="${E(`${t("ja")} ${v.ja}, ${t("nej")} ${v.nej}, ${t("av")} ${v.av}, ${t("fr")} ${v.fr}`)}">${["ja", "nej", "av", "fr"].map(k => v[k] ? `<span class="seg s-${k}" style="flex:${v[k]}" data-tip="${E(t(k) + " " + v[k] + " (" + pct(v[k] / s) + ")")}"></span>` : "").join("")}</div>`;
}
function renderDecs() {
  const list = decFiltered(), show = list.slice(0, decShown);
  $("#decs").innerHTML = show.length ? show.map(d => {
    const n = d.points.length, title = d.doc ? d.doc.title : t("special"), main = d.points[0];
    const sub = d.doc ? `<span class="tag" title="${E(t("organ")[d.doc.organ] || d.doc.organ)}">${E(rm + ":" + d.bet)}</span> <span class="muted small">${E(t("betDate", { d: d.doc.date }))} · ${E(n === 1 ? t("punkt1") : t("punkter", { n }))}</span>`
      : `<span class="tag">${E(d.bet)}</span> <span class="muted small">${E(t("specialSub"))}</span>`;
    return `<li><details data-bet="${E(d.bet)}"><summary><span class="dt">${E(title)}</span><span class="dsub">${sub}</span>${n === 1 ? `<span class="dres small"><b>${E(winText(main))}</b> <span class="muted">${main.ja}–${main.nej}</span></span>` : ""}</summary><div class="dbody"><p class="muted small">${E(t("loadingS"))}</p></div></details></li>`;
  }).join("") : `<li class="muted small">${E(t("decNone"))}</li>`;
  $("#decMore").hidden = list.length <= decShown;
}
$("#decQ").addEventListener("input", () => { decShown = 15; renderDecs(); });
$("#decMore").addEventListener("click", () => { decShown += 15; renderDecs(); });
$("#decs").addEventListener("toggle", e => { const d = e.target; if (d.tagName === "DETAILS" && d.open && !d.dataset.done) { d.dataset.done = 1; openDec(d); } }, true);
async function openDec(el) {
  const d = data.decs.find(x => x.bet === el.dataset.bet); if (!d) return;
  const body = el.querySelector(".dbody"), myRm = rm;
  try {
    const [sum, ...parts] = await Promise.all([
      d.doc ? get(`${API}dokumentlista/?doktyp=bet&rm=${enc(myRm)}&bet=${enc(d.bet)}&utformat=json&sz=1`).then(j => { const x = j && j.dokumentlista && j.dokumentlista.dokument; return (Array.isArray(x) ? x[0] : x) || null; }).catch(() => null) : Promise.resolve(null),
      ...d.points.slice(0, 30).map(pt => vl(`rm=${enc(myRm)}&bet=${enc(d.bet)}&punkt=${pt.punkt}&sz=50&gruppering=parti`).catch(() => []))
    ]);
    if (myRm !== rm) return;
    let html = "";
    if (d.doc) {
      const bits = summaryBits(sum && sum.summary);
      html += bits.length ? `<div class="sum">${bits.map(b => b.li ? `<p class="li">• ${E(b.text)}</p>` : `<p>${E(b.text)}</p>`).join("")}</div>` : `<p class="muted small">${E(t("noSummary"))}</p>`;
    }
    html += d.points.slice(0, 30).map((pt, i) => {
      const order = [...PARTIES, "-"], rows = (parts[i] || []).slice().sort((a, b) => order.indexOf(a.parti) - order.indexOf(b.parti));
      const chips = rows.map(r => { const v = four(r), mx = Math.max(v.ja, v.nej, v.av), top = mx ? ["ja", "nej", "av"].filter(k => v[k] === mx) : [];
        const line = !mx ? t("fr") : top.length > 1 ? t("lineSplit") : t(top[0]);
        return `<span class="pp" data-tip="${E(`${pname(r.parti)}: ${t("ja")} ${v.ja}, ${t("nej")} ${v.nej}, ${t("av")} ${v.av}, ${t("fr")} ${v.fr}`)}" tabindex="0">${swatch(r.parti)}${E(r.parti === "-" ? "–" : r.parti)} <b class="pos-${!mx ? "fr" : top.length > 1 ? "split" : top[0]}">${E(line)}</b></span>`; }).join("");
      return `<div class="pt"><div class="pth"><b>${E(t("punkt", { n: pt.punkt || 1 }))}</b> <span>${E(winText(pt))}</span> <span class="muted small">${E(`${t("ja")} ${pt.ja} · ${t("nej")} ${pt.nej} · ${t("av")} ${pt.av} · ${t("fr")} ${pt.fr}`)}</span></div>${vbar(pt)}<div class="pchips">${chips}</div></div>`;
    }).join("");
    if (d.doc && d.doc.dok) html += `<p class="small"><a href="https://data.riksdagen.se/dokument/${enc(d.doc.dok)}.html" target="_blank" rel="noopener">${E(t("read"))} ↗</a></p>`;
    body.innerHTML = html;
  } catch (e) { body.innerHTML = `<p class="bad small">${E(t("err", { e: e.message }))}</p>`; el.dataset.done = ""; }
}
function summaryBits(html) {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(String(html), "text/html"), out = [];
  doc.body.querySelectorAll("p, li").forEach(n => { if (n.tagName === "P" && n.closest("li")) return; const text = n.textContent.replace(/\s+/g, " ").trim(); if (text) out.push({ text, li: n.tagName === "LI" }); });
  if (!out.length) { const text = doc.body.textContent.replace(/\s+/g, " ").trim(); if (text) out.push({ text }); }
  return out.slice(0, 8);
}

/* ---------- members ---------- */
async function loadMps(my) {
  const rows = await vl(`rm=${enc(rm)}&sz=2000&gruppering=namn`); if (my !== run) return;
  data.mps = rows.map(r => {
    const m = /^(.*?),\s*(.*?)\s*\(([^)]*)\)\s*$/.exec(r.namn || "") || [null, r.namn || "", "", ""];
    const v = four(r), tot = v.ja + v.nej + v.av + v.fr;
    return { name: (m[2] ? m[2] + " " : "") + m[1], sortName: m[1] + " " + m[2], party: m[3] || "-", ...v, tot, pres: tot ? (v.ja + v.nej + v.av) / tot : 0 };
  }).filter(x => x.tot > 0);
  mpShown = 25; renderMps();
}
function fillMpControls() {
  const ps = $("#mpParty"), pv = ps.value, ss = $("#mpSort"), sv = ss.value || "name";
  ps.innerHTML = `<option value="">${E(t("allParties"))}</option>` + [...PARTIES, "-"].map(p => `<option value="${p}">${E(pname(p))}</option>`).join(""); ps.value = pv;
  ss.innerHTML = [["name", "sortName"], ["low", "sortLow"], ["high", "sortHigh"], ["no", "sortNo"]].map(([v, k]) => `<option value="${v}">${E(t(k))}</option>`).join(""); ss.value = sv;
}
function renderMps() {
  const q = fold($("#mpQ").value.trim()), party = $("#mpParty").value, sort = $("#mpSort").value, min = $("#mpMin").checked;
  let list = data.mps.filter(m => (!party || m.party === party) && (!min || m.tot >= 50) && (!q || fold(m.name).includes(q)));
  const coll = new Intl.Collator("sv");
  const cmp = { low: (a, b) => a.pres - b.pres || b.tot - a.tot, high: (a, b) => b.pres - a.pres || b.tot - a.tot, name: (a, b) => coll.compare(a.sortName, b.sortName), no: (a, b) => b.nej - a.nej }[sort] || (() => 0);
  list.sort(cmp);
  const show = list.slice(0, mpShown);
  $("#mps").innerHTML = show.length ? show.map(m => `<tr><td>${E(m.name)}</td><td><span class="hp" title="${E(pname(m.party))}">${swatch(m.party)}${E(m.party === "-" ? "–" : m.party)}</span></td><td class="num">${nf(m.tot)}</td>
    <td><div class="pres"><span class="pbar"><span style="width:${(m.pres * 100).toFixed(1)}%"></span></span><b>${pct(m.pres)}</b></div></td>
    <td class="num x">${nf(m.ja)}</td><td class="num x">${nf(m.nej)}</td><td class="num x">${nf(m.av)}</td></tr>`).join("")
    : `<tr><td colspan="7" class="muted small">${E(t("mpNone"))}</td></tr>`;
  $("#mpShown").textContent = list.length ? t("mpShown", { a: nf(show.length), b: nf(list.length) }) : "";
  $("#mpMore").hidden = list.length <= mpShown;
}
["#mpQ", "#mpParty", "#mpSort", "#mpMin"].forEach(s => $(s).addEventListener(s === "#mpQ" ? "input" : "change", () => { mpShown = 25; renderMps(); }));
$("#mpMore").addEventListener("click", () => { mpShown += 25; renderMps(); });

/* ---------- start ---------- */
function fillRm() {
  const cur = rmNow(), sel = $("#rm"), v = sel.value; let r = cur; const opts = [];
  for (let i = 0; i < 5; i++) { opts.push(`<option value="${r}">${r}${i === 0 ? " (" + E(t("rmCur")) + ")" : ""}</option>`); r = rmPrev(r); }
  sel.innerHTML = opts.join(""); if (v) sel.value = v;
}
$("#rm").addEventListener("change", e => load(e.target.value));
KIT.i18n(D, () => {
  fillRm(); fillMpControls(); if (rm) $("#rm").value = rm;
  renderParties(); renderAgree(); if (data.decs.length) renderDecs(); if (data.mps.length) renderMps();
  if (rm && positionsP) positionsP.then(p => { $("#rmInfo").textContent = t("rmInfo", { n: nf(p.total.size) }); }).catch(() => {});
});
fillRm(); fillMpControls();
{
  const h = /rm=(\d{4}\/\d{2})/.exec(decodeURIComponent(location.hash));
  const ok = h && [...$("#rm").options].some(o => o.value === h[1]);
  load(ok ? h[1] : rmNow(), !ok);
}
